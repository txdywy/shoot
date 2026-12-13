// 屏幕特效层：一张盖在 3D 画面上的 2D 画布，粒子全部来自对象池。
// - 光点、火花、光环、星芒用 lighter（相加）混合，叠在一起会越叠越亮，像真的光。
// - 彩带、金币是实心的，单独一遍普通混合先画。
// - 所有光点贴图开场时预先画好，每个粒子每帧只有一次 drawImage。
// - 没有粒子时整张画布不清不画，零开销。
// 档位：high（默认）、low（弱机：粒子数约四成、画布 1 倍分辨率）、min（系统开了“减少动态效果”：不放粒子）。

const TAU = Math.PI * 2;

export const FX_COLORS = {
  gold: '#ffc83d', white: '#ffffff', cyan: '#4ff3ff', ice: '#b8fbff', orange: '#ff7a1a',
  red: '#ff3b4f', blue: '#3d7bff', green: '#45ff9a', lime: '#c6ff4d', purple: '#b45cff',
  pink: '#ff5fc8', amber: '#ffab2e', ember: '#ff5a14', silver: '#dfe7ff',
};

// 选档：网址 ?fx=high|low|min 优先；系统“减少动态效果”→ min；
// 触屏且核数、内存都偏少的手机 → low。
export function fxTierFor({ query = '', reduced = false, coarse = false, cores = 8, memory = 8 } = {}) {
  const forced = new URLSearchParams(query).get('fx');
  if (forced === 'high' || forced === 'low' || forced === 'min') return forced;
  if (reduced) return 'min';
  // 只有明显的低端机一开始就降档；其余手机先给满配，掉帧了再由 setLite 减量
  if (coarse && ((cores && cores <= 2) || (memory && memory <= 3))) return 'low';
  return 'high';
}

export function detectFxTier(win = globalThis) {
  const mm = (q) => typeof win.matchMedia === 'function' && win.matchMedia(q).matches;
  return fxTierFor({
    query: win.location?.search || '',
    reduced: mm('(prefers-reduced-motion: reduce)'),
    coarse: mm('(pointer: coarse)'),
    cores: win.navigator?.hardwareConcurrency || 8,
    memory: win.navigator?.deviceMemory || 8,
  });
}

// 不同档位可同时存在的粒子上限
export const FX_BUDGET = { high: 900, low: 340, min: 0 };

const K_GLOW = 1;
const K_SPARK = 2;
const K_RING = 3;
const K_FLARE = 4;
const K_CONFETTI = 5;
const K_COIN = 6;
const K_SHELL = 7;
const K_EMBER = 8;
const K_RAYS = 9;
const CALM = 0.15;
const K_VIGNETTE = 10;
const K_BOLT = 11;   // 电弧：一条折线，闪一下就灭
const K_SMOKE = 12;  // 烟：普通混合的灰团，慢慢变大变淡
const K_SHARD = 13;  // 冰晶：旋转的小菱形
const K_FLAME = 14;  // 火苗：上尖下圆的泪滴，往上窜、变小
const K_SNOW = 15;   // 雪花：六角，慢慢飘、转
const K_FOG = 16;    // 光雾：很大很淡的一团光，慢慢胀开
const K_METEOR = 17; // 流星：拖着长尾冲向蓄力槽，落点炸一下

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const tint = (c) => FX_COLORS[c] || c;

function hexRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// 预画好的贴图转成 ImageBitmap：手机上 drawImage 它最快（不用每帧再从画布拷一次）
function sprite(w, h, draw) {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  if (typeof c.transferToImageBitmap === 'function') {
    try { return c.transferToImageBitmap(); } catch (e) { /* 退回画布 */ }
  }
  return c;
}

// 屏幕边缘光的几种颜色（中间透明，四周泛光）
const VIGNETTES = {
  gold: [[0.4, '#ffbe3a00'], [0.72, '#ffbe3a55'], [1, '#ff8a0099']],
  fire: [[0.38, '#ff6a1a00'], [0.7, '#ff6a1a66'], [1, '#ff2a00aa']],
  red: [[0, '#ffffff22'], [0.4, '#ff3b3b00'], [0.7, '#ff3b3b66'], [1, '#d0001aaa']],
  white: [[0, '#ffffff55'], [0.4, '#fff3c844'], [0.72, '#ffd23f77'], [1, '#ff9a00aa']],
};

export function createFx(canvas, { tier = 'high', win = globalThis } = {}) {
  const ctx = canvas.getContext('2d');
  const coarse = typeof win.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches;
  const MAX = FX_BUDGET[tier] ?? FX_BUDGET.high;
  // 手机掉帧时（3D 画面已经自动降清晰度）粒子也减量：lite 模式只放四成，上限 340 颗
  let many = tier === 'high' ? 1 : 0.42;
  let cap = MAX;
  let lite = tier !== 'high';
  const pool = [];
  for (let i = 0; i < MAX; i += 1) pool.push({ on: false });
  let cursor = 0;
  let alive = 0;
  let dirty = false;
  let W = 1;
  let H = 1;
  let dpr = 1;
  const later = [];
  let clock = 0;

  // ---------- 预画贴图 ----------
  const glowCache = new Map();
  const streakCache = new Map();
  function glow(color) {
    let s = glowCache.get(color);
    if (s) return s;
    const [r, g, b] = hexRgb(color);
    s = sprite(64, 64, (c) => {
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, `rgba(${Math.min(255, r + 90)},${Math.min(255, g + 90)},${Math.min(255, b + 90)},0.95)`);
    gr.addColorStop(0.4, `rgba(${r},${g},${b},0.42)`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
    });
    glowCache.set(color, s);
    return s;
  }
  // 拉长的火花：右端是白热的头，往左拖出彩色尾巴
  function streak(color) {
    let s = streakCache.get(color);
    if (s) return s;
    const [r, g, b] = hexRgb(color);
    s = sprite(96, 16, (c) => {
    const lg = c.createLinearGradient(0, 0, 96, 0);
    lg.addColorStop(0, `rgba(${r},${g},${b},0)`);
    lg.addColorStop(0.65, `rgba(${r},${g},${b},0.55)`);
    lg.addColorStop(0.9, `rgba(${Math.min(255, r + 120)},${Math.min(255, g + 120)},${Math.min(255, b + 120)},1)`);
    lg.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = lg;
    c.beginPath();
    c.moveTo(0, 8);
    c.quadraticCurveTo(70, 1.5, 96, 8);
    c.quadraticCurveTo(70, 14.5, 0, 8);
    c.fill();
    });
    streakCache.set(color, s);
    return s;
  }
  // 四芒星 + 光晕：完美出手、进球瞬间的“炸金光”
  const flareCache = new Map();
  function flare(color) {
    let s = flareCache.get(color);
    if (s) return s;
    const [r, g, b] = hexRgb(color);
    s = sprite(160, 160, (c) => {
    const halo = c.createRadialGradient(80, 80, 0, 80, 80, 80);
    halo.addColorStop(0, 'rgba(255,255,255,1)');
    halo.addColorStop(0.12, `rgba(${r},${g},${b},0.85)`);
    halo.addColorStop(0.45, `rgba(${r},${g},${b},0.18)`);
    halo.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = halo;
    c.fillRect(0, 0, 160, 160);
    c.globalCompositeOperation = 'lighter';
    [[80, 3.2], [52, 1.8]].forEach(([len, w], k) => {
      c.save();
      c.translate(80, 80);
      c.rotate(k * Math.PI / 4);
      for (let i = 0; i < 4; i += 1) {
        const lg = c.createLinearGradient(0, 0, len, 0);
        lg.addColorStop(0, 'rgba(255,255,255,1)');
        lg.addColorStop(0.35, `rgba(${r},${g},${b},0.8)`);
        lg.addColorStop(1, `rgba(${r},${g},${b},0)`);
        c.fillStyle = lg;
        c.beginPath();
        c.moveTo(0, -w);
        c.lineTo(len, 0);
        c.lineTo(0, w);
        c.fill();
        c.rotate(Math.PI / 2);
      }
      c.restore();
    });
    });
    flareCache.set(color, s);
    return s;
  }
  // 金币：正面一颗星，翻转时横向压扁
  const coinSprite = sprite(56, 56, (c) => {
    const body = c.createRadialGradient(20, 18, 2, 28, 28, 27);
    body.addColorStop(0, '#fff7c2');
    body.addColorStop(0.45, '#ffcf3a');
    body.addColorStop(1, '#b66a06');
    c.fillStyle = body;
    c.beginPath();
    c.arc(28, 28, 26, 0, TAU);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#fff1a6';
    c.beginPath();
    c.arc(28, 28, 20, 0, TAU);
    c.stroke();
    c.fillStyle = '#c47a0c';
    c.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 6 : 13;
      c.lineTo(28 + Math.cos(a) * rr, 28 + Math.sin(a) * rr);
    }
    c.fill();
  });

  // 冰晶：细长菱形，中心白、边上冰蓝
  const shardSprite = sprite(24, 24, (c) => {
    const gr = c.createRadialGradient(12, 12, 0, 12, 12, 12);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.45, 'rgba(170,240,255,0.9)');
    gr.addColorStop(1, 'rgba(60,170,255,0)');
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(12, 0); c.lineTo(17, 12); c.lineTo(12, 24); c.lineTo(7, 12);
    c.closePath();
    c.fill();
  });
  // 烟：两种灰，中间浓、边上散
  function puff(rgb, a) {
    return sprite(48, 48, (c) => {
      const gr = c.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, `rgba(${rgb},${a})`);
      gr.addColorStop(0.5, `rgba(${rgb},${a * 0.55})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = gr;
      c.fillRect(0, 0, 48, 48);
    });
  }
  const smokeDark = puff('92,86,94', 0.85);
  const smokeLight = puff('190,190,200', 0.75);
  // 雪花：六根带小枝的臂，白芯冰蓝边
  const snowSprite = sprite(32, 32, (c) => {
    c.translate(16, 16);
    c.lineCap = 'round';
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, 16);
    halo.addColorStop(0, 'rgba(200,245,255,0.55)');
    halo.addColorStop(1, 'rgba(120,210,255,0)');
    c.fillStyle = halo;
    c.fillRect(-16, -16, 32, 32);
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineWidth = 1.8;
    for (let i = 0; i < 6; i += 1) {
      c.save();
      c.rotate((i * Math.PI) / 3);
      c.beginPath();
      c.moveTo(0, 0); c.lineTo(0, -13);
      c.moveTo(0, -7); c.lineTo(-4, -10);
      c.moveTo(0, -7); c.lineTo(4, -10);
      c.stroke();
      c.restore();
    }
  });
  // 火苗：上尖下圆，底部白热，往外是火色
  const flameCache = new Map();
  function flame(color) {
    let s = flameCache.get(color);
    if (s) return s;
    const [r, g, b] = hexRgb(color);
    s = sprite(32, 48, (c) => {
      c.beginPath();
      c.moveTo(16, 0);
      c.bezierCurveTo(22, 14, 31, 24, 30, 34);
      c.bezierCurveTo(29, 43, 23, 48, 16, 48);
      c.bezierCurveTo(9, 48, 3, 43, 2, 34);
      c.bezierCurveTo(1, 24, 10, 14, 16, 0);
      const gr = c.createRadialGradient(16, 36, 0, 16, 32, 26);
      gr.addColorStop(0, 'rgba(255,255,240,1)');
      gr.addColorStop(0.25, `rgba(${Math.min(255, r + 80)},${Math.min(255, g + 80)},${Math.min(255, b + 60)},0.95)`);
      gr.addColorStop(0.6, `rgba(${r},${g},${b},0.6)`);
      gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      c.fillStyle = gr;
      c.fill();
    });
    flameCache.set(color, s);
    return s;
  }

  // 篮筐后面的旋转光芒：一张预画的放射光（中心亮、往外淡），每帧只画一次
  const raysCache = new Map();
  function raysSprite(color) {
    let s = raysCache.get(color);
    if (s) return s;
    const [r, g, b] = hexRgb(color);
    s = sprite(256, 256, (c) => {
      c.translate(128, 128);
      const n = 24;
      for (let i = 0; i < n; i += 1) {
        const a0 = (i / n) * TAU;
        const a1 = a0 + (TAU / n) * 0.34;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, 128, a0, a1);
        c.closePath();
        c.fillStyle = `rgba(${r},${g},${b},0.42)`;
        c.fill();
      }
      c.globalCompositeOperation = 'destination-in';
      const fade = c.createRadialGradient(0, 0, 0, 0, 0, 128);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(0.08, 'rgba(0,0,0,1)');
      fade.addColorStop(0.42, 'rgba(0,0,0,0.55)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = fade;
      c.fillRect(-128, -128, 256, 256);
    });
    raysCache.set(color, s);
    return s;
  }
  // 屏幕边缘光：小图拉伸铺满全屏（只是柔和渐变，放大不会糊）
  const vignettes = {};
  function vignetteSprite(kind) {
    if (vignettes[kind]) return vignettes[kind];
    const stops = VIGNETTES[kind] || VIGNETTES.gold;
    vignettes[kind] = sprite(128, 128, (c) => {
      const gr = c.createRadialGradient(64, 58, 0, 64, 58, 64);
      stops.forEach(([at, col]) => gr.addColorStop(at, col));
      c.fillStyle = gr;
      c.fillRect(0, 0, 128, 128);
    });
    return vignettes[kind];
  }

  // 开场就把常用颜色的贴图全画好，第一次进球时不再现画
  function prewarm(colors = Object.values(FX_COLORS)) {
    if (!MAX) return;
    colors.forEach((c) => {
      const col = tint(c);
      if (typeof col !== 'string' || col[0] !== '#') return;
      glow(col);
      streak(col);
      flare(col);
      flame(col);
    });
  }

  // ---------- 画布尺寸 ----------
  function resize(w, h) {
    W = Math.max(1, w);
    H = Math.max(1, h);
    // 手机上粒子画布用 1 倍分辨率：光点本来就是柔的，看不出差别，填充量少一半多
    const cap = tier === 'high' && !coarse ? 1.5 : 1;
    dpr = Math.min(cap, win.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    dirty = true;
  }

  // ---------- 粒子池 ----------
  function spawn(kind) {
    if (!MAX) return null;
    // 池满时覆盖最老的一颗：特效再多也不会让帧时间失控
    if (alive < cap) {
      for (let n = 0; n < MAX; n += 1) {
        const p = pool[cursor];
        cursor = (cursor + 1) % MAX;
        if (!p.on) {
          alive += 1;
          return reset(p, kind);
        }
      }
    }
    let p = pool[cursor];
    for (let n = 0; n < MAX && !p.on; n += 1) {
      cursor = (cursor + 1) % MAX;
      p = pool[cursor];
    }
    cursor = (cursor + 1) % MAX;
    if (!p.on) alive += 1;
    return reset(p, kind);
  }
  function reset(p, kind) {
    p.on = true;
    p.kind = kind;
    p.x = 0; p.y = 0; p.vx = 0; p.vy = 0;
    p.g = 0; p.drag = 0; p.t = 0; p.life = 1; p.delay = 0;
    p.size = 10; p.size1 = 10; p.a = 1; p.rot = 0; p.vr = 0;
    p.img = null; p.color = '#fff'; p.shade = '#ccc'; p.flip = 0; p.vf = 0;
    p.w = 1; p.wob = 0; p.fade = 0.3; p.len = 0.03; p.burst = null; p.fo = 0; p.n = 0;
    return p;
  }

  // ---------- 基本形状 ----------
  function burst(x, y, {
    n = 24, colors = ['gold'], speed = [180, 520], life = [0.45, 0.9], size = [2.2, 4.2], g = 520,
    drag = 2.2, dir = 0, spread = TAU, kind = 'spark', delay = 0, len = 0.035,
  } = {}) {
    const count = Math.round(n * many);
    for (let i = 0; i < count; i += 1) {
      const p = spawn(kind === 'glow' ? K_GLOW : K_SPARK);
      if (!p) return;
      const a = dir + (Math.random() - 0.5) * spread;
      const v = rand(speed[0], speed[1]);
      const c = tint(pick(colors));
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.g = g; p.drag = drag; p.life = rand(life[0], life[1]); p.delay = delay + Math.random() * 0.04;
      if (kind === 'glow') {
        p.img = glow(c);
        p.size = rand(size[0], size[1]) * 7;
        p.size1 = p.size * 0.25;
      } else {
        p.img = streak(c);
        p.w = rand(size[0], size[1]);
        p.len = len * rand(0.8, 1.25);
      }
    }
  }

  function ring(x, y, { color = 'gold', r0 = 10, r1 = 140, life = 0.55, width = 8, delay = 0, squash = 1 } = {}) {
    const p = spawn(K_RING);
    if (!p) return;
    p.x = x; p.y = y; p.size = r0; p.size1 = r1; p.life = life; p.w = width; p.delay = delay;
    p.color = FX_COLORS[color] || color; p.flip = squash;
  }

  function star(x, y, { color = 'gold', size = 220, life = 0.5, delay = 0, spin = 1.2, grow = 1.4 } = {}) {
    const p = spawn(K_FLARE);
    if (!p) return;
    p.x = x; p.y = y; p.size = size * 0.35; p.size1 = size * grow; p.life = life; p.delay = delay;
    p.img = flare(FX_COLORS[color] || color); p.vr = spin * (Math.random() < 0.5 ? -1 : 1); p.rot = Math.random();
  }

  // 彩带：从屏幕上方飘落，翻转时一面亮一面暗
  function confetti({ n = 90, colors = ['gold', 'white', 'cyan', 'pink'], x0 = 0, x1 = W, y = -20, delay = 0, pop = false, cx = W / 2, cy = H * 0.35 } = {}) {
    const count = Math.round(n * many);
    for (let i = 0; i < count; i += 1) {
      const p = spawn(K_CONFETTI);
      if (!p) return;
      const c = tint(pick(colors));
      const [r, g, b] = hexRgb(c);
      p.color = c;
      p.shade = `rgb(${(r * 0.55) | 0},${(g * 0.55) | 0},${(b * 0.55) | 0})`;
      if (pop) {
        // 从一个点炸开再飘落
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
        const v = rand(260, 820);
        p.x = cx; p.y = cy; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      } else {
        p.x = rand(x0, x1); p.y = y - Math.random() * 120; p.vx = rand(-40, 40); p.vy = rand(60, 220);
      }
      p.g = 260; p.drag = pop ? 2.6 : 0.9; p.life = rand(1.6, 2.6); p.delay = delay + Math.random() * (pop ? 0.05 : 0.5);
      p.size = rand(6, 11); p.w = rand(0.35, 0.6);
      p.rot = Math.random() * TAU; p.vr = rand(-7, 7); p.flip = Math.random() * TAU; p.vf = rand(6, 14);
      p.wob = rand(0, TAU);
    }
  }

  function coins(x, y, { n = 22, delay = 0 } = {}) {
    const count = Math.round(n * many);
    for (let i = 0; i < count; i += 1) {
      const p = spawn(K_COIN);
      if (!p) return;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = rand(320, 760);
      p.x = x; p.y = y; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.g = 1350; p.drag = 0.6; p.life = rand(1.1, 1.6); p.delay = delay + Math.random() * 0.12;
      p.size = rand(16, 26); p.flip = Math.random() * TAU; p.vf = rand(8, 16); p.rot = rand(-0.4, 0.4);
    }
  }

  // 烟花弹：从底下拖着火星升空，到顶炸成一团彩色火花
  function shell(x, y, tx, ty, { colors = ['gold', 'white'], delay = 0, size = 1 } = {}) {
    const p = spawn(K_SHELL);
    if (!p) return;
    const t = rand(0.55, 0.75);
    p.x = x; p.y = y; p.life = t; p.delay = delay;
    p.vx = (tx - x) / t; p.vy = (ty - y) / t - 0.5 * 420 * t; p.g = 420; p.drag = 0;
    p.img = glow(FX_COLORS[colors[0]] || colors[0]);
    p.burst = { colors, size };
  }
  function shellBurst(x, y, { colors, size }) {
    const s = size * (!lite ? 1 : 0.8);
    burst(x, y, { n: 70 * s, colors, speed: [120 * s, 420 * s], life: [0.9, 1.5], g: 160, drag: 1.6, size: [1.8, 3.2], len: 0.05 });
    burst(x, y, { n: 26 * s, colors: ['white', ...colors], speed: [40, 260 * s], life: [1.0, 1.7], g: 120, drag: 1.4, size: [1.2, 2.4], kind: 'glow' });
    star(x, y, { color: colors[0], size: 260 * s, life: 0.45, grow: 1.2 });
    ring(x, y, { color: colors[0], r0: 6, r1: 120 * s, life: 0.5, width: 5 });
  }

  // 火墙：连中时从屏幕两侧底部往上窜的火星
  function embers({ n = 60, colors = ['ember', 'orange', 'amber', 'gold'], side = 'both', delay = 0, span = 1.2 } = {}) {
    const count = Math.round(n * many);
    for (let i = 0; i < count; i += 1) {
      const p = spawn(K_EMBER);
      if (!p) return;
      const left = side === 'left' || (side === 'both' && i % 2 === 0);
      p.x = left ? rand(-10, W * 0.22) : rand(W * 0.78, W + 10);
      p.y = H + rand(0, 40);
      p.vx = rand(-30, 30) + (left ? 25 : -25); p.vy = -rand(260, 620);
      p.g = -60; p.drag = 0.4; p.life = rand(0.8, 1.5); p.delay = delay + Math.random() * span;
      p.img = glow(tint(pick(colors))); p.size = rand(12, 34); p.size1 = 2; p.wob = rand(0, TAU);
    }
  }

  // 旋转光芒：转一点、放大、淡出
  function rays(x, y, { color = '#ffd76a', life = 1.4, size = Math.max(W, H) * 1.5 } = {}) {
    if (lite) return;
    const p = spawn(K_RAYS);
    if (!p) return;
    p.x = x; p.y = y; p.life = life; p.size = size * 0.25; p.size1 = size;
    p.img = raysSprite(color.slice(0, 7)); p.vr = 0.5; p.rot = Math.random();
  }
  // 屏幕边缘光：先亮后淡（只留一个，新的顶替旧的）
  let vig = null;
  function vignette(kind, life = 0.9) {
    if (!MAX) return;
    if (vig && vig.on && vig.kind === K_VIGNETTE) vig.on = false, alive -= 1;
    const p = spawn(K_VIGNETTE);
    if (!p) return;
    p.life = life; p.img = vignetteSprite(kind); p.color = kind;
    vig = p;
  }

  // 电弧：从 (x0,y0) 到 (x1,y1) 的折线，中段抖得最厉害
  function bolt(x0, y0, x1, y1, { color = '#9fdcff', life = 0.1, width = 3, jag = 0.3, delay = 0 } = {}) {
    const p = spawn(K_BOLT);
    if (!p) return;
    if (!p.pts) p.pts = new Float32Array(20);
    const n = 6 + ((Math.random() * 4) | 0);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 0; i < n; i += 1) {
      const t = i / (n - 1);
      const off = i === 0 || i === n - 1 ? 0 : (Math.random() - 0.5) * 2 * jag * len * (1 - Math.abs(t - 0.5));
      p.pts[i * 2] = x0 + dx * t + nx * off;
      p.pts[i * 2 + 1] = y0 + dy * t + ny * off;
    }
    p.n = n; p.life = life; p.delay = delay; p.w = width; p.color = tint(color);
  }

  function smoke(x, y, { n = 6, dark = false, speed = [20, 80], dir = -Math.PI / 2, spread = 1.4, size = [10, 40], life = [0.7, 1.2], alpha = 0.6, rise = -30, delay = 0 } = {}) {
    const count = Math.max(1, Math.round(n * (lite ? 0.6 : 1)));
    for (let i = 0; i < count; i += 1) {
      const p = spawn(K_SMOKE);
      if (!p) return;
      const a = dir + (Math.random() - 0.5) * spread;
      const v = rand(speed[0], speed[1]);
      p.x = x + rand(-4, 4); p.y = y + rand(-3, 3);
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.g = rise; p.drag = 2.2; p.life = rand(life[0], life[1]); p.delay = delay + Math.random() * 0.05;
      p.size = size[0] * rand(0.8, 1.2); p.size1 = size[1] * rand(0.8, 1.25); p.a = alpha;
      p.img = dark ? smokeDark : smokeLight; p.rot = Math.random() * TAU; p.vr = rand(-1, 1);
    }
  }

  function flames(x, y, { n = 10, colors = ['orange', 'ember', 'amber'], speed = [80, 240], dir = -Math.PI / 2, spread = 0.9, size = [12, 24], life = [0.3, 0.6], g = -160, delay = 0, w = 0 } = {}) {
    const count = Math.round(n * many);
    for (let i = 0; i < count; i += 1) {
      const p = spawn(K_FLAME);
      if (!p) return;
      const a = dir + (Math.random() - 0.5) * spread;
      const v = rand(speed[0], speed[1]);
      p.x = x + rand(-w, w); p.y = y + rand(-2, 2);
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.g = g; p.drag = 1.6; p.life = rand(life[0], life[1]); p.delay = delay + Math.random() * 0.03;
      p.img = flame(tint(pick(colors))); p.size = rand(size[0], size[1]); p.size1 = p.size * 0.2; p.wob = rand(0, TAU);
    }
  }

  function fog(x, y, { color = 'ice', size = [50, 90], life = [0.8, 1.3], a = 0.22, vx = [-12, 12], vy = [-30, -8] } = {}) {
    const p = spawn(K_FOG);
    if (!p) return;
    p.x = x; p.y = y; p.vx = rand(vx[0], vx[1]); p.vy = rand(vy[0], vy[1]); p.drag = 0.6;
    p.life = rand(life[0], life[1]); p.size = size[0] * rand(0.8, 1.2); p.size1 = size[1] * rand(0.9, 1.2);
    p.a = a; p.img = glow(tint(color));
  }

  function meteor(x0, y0, x1, y1, { t = 0.42, color = 'gold', delay = 0 } = {}) {
    const p = spawn(K_METEOR);
    if (!p) return;
    p.x = x0; p.y = y0; p.vx = (x1 - x0) / t; p.vy = (y1 - y0) / t; p.g = 0; p.drag = 0;
    p.life = t; p.delay = delay; p.color = tint(color); p.img = streak(tint(color)); p.burst = glow(tint(color));
  }

  function shatter(x, y, n = 16) {
    const count = Math.round(n * many);
    for (let i = 0; i < count; i += 1) {
      const p = spawn(K_SHARD);
      if (!p) return;
      const a = Math.random() * TAU;
      const v = rand(140, 380);
      p.x = x; p.y = y; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.g = 420; p.drag = 1.6;
      p.life = rand(0.45, 0.8); p.size = rand(10, 18); p.size1 = 3; p.rot = a + Math.PI / 2; p.vr = rand(-6, 6); p.img = shardSprite;
    }
  }

  // 小爆炸：一圈光环 + 火星 + 星芒，可带烟
  function pop(x, y, { colors = ['orange', 'amber', 'white'], r = 30, n = 10, smokeN = 0, size = 70 } = {}) {
    ring(x, y, { color: colors[0], r0: 3, r1: r, life: 0.28, width: 4 });
    star(x, y, { color: colors[0], size, life: 0.22, grow: 1, spin: 3 });
    burst(x, y, { n, colors, speed: [120, 360], life: [0.18, 0.4], g: 500, size: [1.4, 2.6] });
    if (smokeN) smoke(x, y, { n: smokeN, dark: true, speed: [20, 80], spread: TAU, size: [10, 36], life: [0.5, 0.9], alpha: 0.7 });
  }

  // 换段的过场：冰碎雷起、点火、金光流星雨、过热爆开、熄火
  function transition(from, to, x, y, half) {
    if (from === 'ignite' && to === 'gather') {
      shatter(x, y, 16);
      ring(x, y, { color: 'ice', r0: 4, r1: 56, life: 0.32, width: 4 });
      for (let i = 0; i < 3; i += 1) {
        const a = -Math.PI / 2 + (i - 1) * 0.9;
        bolt(x, y, x + Math.cos(a) * 60, y + Math.sin(a) * 60, { color: '#b48cff', width: 3.2, life: 0.14 });
      }
    } else if (from === 'gather' && to === 'surge') {
      star(x, y, { color: 'orange', size: 150, life: 0.3, grow: 1.1, spin: 2 });
      ring(x, y, { color: 'orange', r0: 4, r1: 62, life: 0.34, width: 5 });
      flames(x, y, { n: 16, colors: ['orange', 'ember', 'amber'], speed: [120, 300], spread: TAU, size: [12, 22], life: [0.25, 0.45], g: -180 });
      burst(x, y, { n: 14, colors: ['amber', 'orange', 'white'], speed: [200, 480], life: [0.2, 0.45], g: 500, size: [1.6, 3] });
    } else if (from === 'surge' && to === 'sweet') {
      star(x, y, { color: 'gold', size: 230, life: 0.36, grow: 1.15, spin: 2 });
      ring(x, y, { color: 'gold', r0: 6, r1: 92, life: 0.4, width: 6 });
      ring(x, y, { color: 'white', r0: 3, r1: 58, life: 0.3, width: 3, delay: 0.04 });
      burst(x, y, { n: 26, colors: ['gold', 'white', 'amber'], speed: [220, 620], life: [0.3, 0.6], g: 380, size: [1.8, 3.4] });
      fog(x, y, { color: 'gold', size: [70, 150], life: [0.6, 0.9], a: 0.35 });
      for (let i = 0; i < 5; i += 1) {
        const side = i % 4 === 3 ? 1 : -1;
        meteor(x + side * rand(110, 220), y - rand(150, 280), x + rand(-half, half), y + rand(-6, 20), { t: rand(0.3, 0.42), color: pick(['gold', 'amber', 'white']), delay: i * 0.05 });
      }
    } else if (to === 'over' && (from === 'sweet' || from === 'surge')) {
      pop(x, y, { colors: ['red', 'orange', 'amber'], r: 70, n: 22, smokeN: 4, size: 160 });
    } else if (to === 'fall' && (from === 'surge' || from === 'sweet' || from === 'over')) {
      smoke(x, y, { n: 6, dark: true, speed: [20, 90], spread: 2.4, size: [12, 50], life: [0.7, 1.1], alpha: 0.8 });
      burst(x, y, { n: 6, colors: ['ember', 'orange'], speed: [40, 140], life: [0.3, 0.55], g: 360, kind: 'glow', size: [0.8, 1.2] });
    }
  }

  function after(t, fn) {
    later.push({ at: clock + t, fn });
    dirty = true;
  }

  // ---------- 组合招式 ----------
  // 蓄力时蓄力槽顶端的元素轨迹：冰晶 → 电弧 → 火苗 → 金焰（绿区）；过力爆火冒黑烟，回落熄火冒灰烟。
  // base 带着槽底的位置和半宽，绿区里金焰会沿着整根槽两边往上窜。
  const acc = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0 };
  let lastState = null;
  function tick(key, rate, dt) {
    acc[key] += rate * dt * (lite ? 0.6 : 1);
    const n = acc[key] | 0;
    acc[key] -= n;
    return n;
  }
  // 每段在主轨迹之外的光影：雪花、冰川、冷雾 / 雷霆、紫雾 / 热雾、小爆 / 流星、金雾 / 连环爆 / 灰雾
  function extras(x, y, state, dt, half, bottom) {
    let n;
    if (state === 'ignite') {
      n = tick('e', 9, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_SNOW);
        if (!p) return;
        p.x = x + rand(-half * 3.2, half * 3.2); p.y = y + rand(-70, 20);
        p.vx = rand(-12, 12); p.vy = rand(18, 50); p.g = 0; p.drag = 0.3;
        p.life = rand(1, 1.6); p.size = rand(8, 15); p.size1 = p.size * 0.6;
        p.rot = Math.random() * TAU; p.vr = rand(-1.5, 1.5); p.wob = rand(0, TAU); p.img = snowSprite;
      }
      // 冰川：冰刺沿槽两边长出来、朝外
      n = tick('f', 12, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_SHARD);
        if (!p) return;
        const side = Math.random() < 0.5 ? -1 : 1;
        p.x = x + side * (half + rand(0, 3)); p.y = rand(y, bottom);
        p.vx = side * rand(10, 30); p.vy = 0; p.g = 0; p.drag = 4;
        p.life = rand(0.6, 0.9); p.size = rand(10, 18); p.size1 = 4;
        p.rot = side * Math.PI / 2 + rand(-0.3, 0.3); p.vr = 0; p.img = shardSprite;
      }
      n = tick('g', 2.5, dt);
      for (let i = 0; i < n; i += 1) fog(x + rand(-10, 10), y + rand(-10, 20), { color: 'ice', a: 0.2 });
    } else if (state === 'gather') {
      // 雷霆：一道长雷从上方劈到槽顶，顶端闪一下
      n = tick('e', 1.8, dt);
      for (let i = 0; i < n; i += 1) {
        const sx = x + rand(-40, 40);
        const sy = y - rand(130, 210);
        bolt(sx, sy, x, y, { color: '#c8b8ff', width: 4.2, jag: 0.22, life: 0.17 });
        bolt(sx + rand(-6, 6), sy, x, y, { color: '#8fd8ff', width: 2, jag: 0.3, life: 0.12 });
        const p = spawn(K_GLOW);
        if (p) { p.x = x; p.y = y; p.life = 0.18; p.img = glow(FX_COLORS.purple); p.size = 80; p.size1 = 30; }
        ring(x, y, { color: '#b48cff', r0: 4, r1: 44, life: 0.24, width: 3 });
      }
      n = tick('g', 2.5, dt);
      for (let i = 0; i < n; i += 1) fog(x + rand(-10, 10), y + rand(-10, 10), { color: 'purple', a: 0.2 });
    } else if (state === 'surge') {
      n = tick('e', 2.2, dt);
      for (let i = 0; i < n; i += 1) pop(x + rand(-half, half), y + rand(-14, 8), { r: 26, n: 8, size: 56 });
      n = tick('g', 3, dt);
      for (let i = 0; i < n; i += 1) fog(x + rand(-8, 8), y - rand(0, 20), { color: 'orange', a: 0.22, vy: [-60, -20] });
    } else if (state === 'sweet') {
      n = tick('e', 2.4, dt);
      for (let i = 0; i < n; i += 1) {
        const side = Math.random() < 0.8 ? -1 : 1;
        meteor(x + side * rand(120, 230), y - rand(160, 270), x + rand(-half, half), y + rand(-8, 16), { t: rand(0.32, 0.46), color: pick(['gold', 'amber', 'white']) });
      }
      n = tick('g', 3.2, dt);
      for (let i = 0; i < n; i += 1) fog(x + rand(-10, 10), rand(y - 20, (y + bottom) / 2), { color: 'gold', size: [60, 120], a: 0.26 });
    } else if (state === 'over') {
      n = tick('e', 3.2, dt);
      for (let i = 0; i < n; i += 1) pop(x + rand(-22, 22), y + rand(-26, 12), { colors: ['red', 'orange', 'amber'], r: 36, n: 12, smokeN: 2, size: 80 });
      n = tick('g', 2.5, dt);
      for (let i = 0; i < n; i += 1) fog(x, y, { color: 'red', a: 0.24 });
    }
  }

  function charge(x, y, power, state, dt, base) {
    if (!MAX) return;
    const half = base?.half ?? 13;
    const bottom = base?.bottom ?? y + 120;
    if (state !== lastState) {
      if (lastState) transition(lastState, state, x, y, half);
      lastState = state;
    }
    let n;
    extras(x, y, state, dt, half, bottom);
    if (state === 'ignite') {
      // 冰：冰晶从顶端飘出来，冷气往下沉
      n = tick('a', 24 + power * 30, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_SHARD);
        if (!p) return;
        const side = Math.random() < 0.5 ? -1 : 1;
        p.x = x + side * rand(2, half); p.y = y + rand(-3, 4);
        p.vx = side * rand(20, 70); p.vy = rand(-50, 10); p.g = 90; p.drag = 1.4;
        p.life = rand(0.5, 0.85); p.size = rand(9, 16); p.size1 = 2;
        p.rot = Math.random() * TAU; p.vr = rand(-5, 5); p.img = shardSprite;
      }
      n = tick('b', 10, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_GLOW);
        if (!p) return;
        p.x = x + rand(-half, half); p.y = y + rand(-4, 8);
        p.vx = rand(-25, 25); p.vy = rand(10, 40); p.g = 20; p.drag = 1;
        p.life = rand(0.5, 0.8); p.img = glow(tint(pick(['ice', 'cyan']))); p.size = rand(14, 24); p.size1 = 30;
      }
    } else if (state === 'gather') {
      // 雷：电弧在顶端左右乱窜，偶尔顺着槽边往下爬
      n = tick('a', 24, dt);
      for (let i = 0; i < n; i += 1) {
        const side = Math.random() < 0.5 ? -1 : 1;
        if (Math.random() < 0.3) {
          bolt(x + side * half, y + 2, x + side * (half + rand(-2, 4)), y + rand(34, 80), { color: pick(['#b48cff', '#7fd0ff']), width: 2.8, jag: 0.12, life: rand(0.08, 0.14) });
        } else {
          const a = -Math.PI / 2 + side * rand(0.5, 1.5);
          const L = rand(28, 62);
          const ex = x + Math.cos(a) * L;
          const ey = y + Math.sin(a) * L;
          bolt(x, y, ex, ey, { color: pick(['#b48cff', '#8a7bff', '#7fd8ff']), width: rand(2.6, 3.8), life: rand(0.08, 0.15) });
          if (Math.random() < 0.4) {
            const mx = (x + ex) / 2;
            const my = (y + ey) / 2;
            const b = a + side * rand(0.5, 1);
            bolt(mx, my, mx + Math.cos(b) * L * 0.5, my + Math.sin(b) * L * 0.5, { color: '#b48cff', width: 1.8, life: 0.1 });
          }
        }
      }
      n = tick('b', 18, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_GLOW);
        if (!p) return;
        p.x = x + rand(-half, half); p.y = y + rand(-3, 3);
        p.vx = rand(-90, 90); p.vy = rand(-90, 20); p.g = 0; p.drag = 3;
        p.life = rand(0.15, 0.3); p.img = glow(tint(pick(['purple', 'cyan', 'white']))); p.size = rand(5, 9); p.size1 = 1;
      }
    } else if (state === 'surge') {
      // 火：火苗从顶端整排往上窜，越近绿区越旺
      n = tick('a', 26 + power * 16, dt);
      if (n) flames(x, y, { n: n / many, colors: ['orange', 'ember', 'amber', 'red'], size: [12, 22], life: [0.3, 0.55], w: half * 0.8 });
      n = tick('b', 9, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_GLOW);
        if (!p) return;
        p.x = x + rand(-half, half); p.y = y;
        p.vx = rand(-40, 40); p.vy = -rand(160, 300); p.g = -60; p.drag = 1.2;
        p.life = rand(0.35, 0.6); p.img = glow(tint(pick(['amber', 'gold', 'orange']))); p.size = rand(4, 7); p.size1 = 1;
      }
    } else if (state === 'sweet') {
      // 燃：金白火焰冲顶，两边金焰沿整根槽往上烧，夹着金色电光和星芒
      n = tick('a', 40, dt);
      if (n) flames(x, y, { n: n / many, colors: ['gold', 'amber', 'white', 'gold'], speed: [140, 320], size: [16, 30], life: [0.32, 0.6], g: -220, w: half });
      n = tick('b', 36, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_FLAME);
        if (!p) return;
        const side = i % 2 ? -1 : 1;
        p.x = x + side * (half + rand(-1, 4)); p.y = rand(y, bottom);
        p.vx = side * rand(5, 30); p.vy = -rand(80, 200); p.g = -200; p.drag = 1.4;
        p.life = rand(0.25, 0.45); p.img = flame(tint(pick(['gold', 'amber', 'orange']))); p.size = rand(9, 16); p.size1 = 2; p.wob = rand(0, TAU);
      }
      n = tick('c', 6, dt);
      for (let i = 0; i < n; i += 1) {
        star(x + rand(-half * 2, half * 2), y - rand(0, 40), { color: pick(['gold', 'white']), size: rand(34, 56), life: rand(0.3, 0.45), grow: 1, spin: 2 });
      }
      n = tick('d', 4, dt);
      for (let i = 0; i < n; i += 1) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const a = -Math.PI / 2 + side * rand(0.4, 1.3);
        bolt(x, y, x + Math.cos(a) * rand(28, 54), y + Math.sin(a) * rand(28, 54), { color: '#ffd76a', width: 2.6, life: 0.09 });
      }
    } else if (state === 'over') {
      // 过热：血红火苗乱喷，火星四溅，红色电弧，冒黑烟
      n = tick('a', 30, dt);
      if (n) flames(x, y, { n: n / many, colors: ['red', 'ember', 'red', 'orange'], speed: [100, 280], spread: 1.6, size: [12, 22], life: [0.25, 0.45], w: half });
      n = tick('b', 16, dt);
      if (n) burst(x, y, { n: n / many, colors: ['red', 'orange', 'amber'], speed: [160, 420], life: [0.2, 0.45], g: 700, size: [1.6, 2.8] });
      n = tick('c', 6, dt);
      for (let i = 0; i < n; i += 1) {
        const a = rand(-Math.PI, 0);
        bolt(x, y, x + Math.cos(a) * rand(24, 48), y + Math.sin(a) * rand(24, 48), { color: '#ff3a4a', width: 2.8, life: 0.08 });
      }
      n = tick('d', 7, dt);
      if (n) smoke(x, y - 4, { n, dark: true, size: [14, 50], life: [0.6, 1], alpha: 0.75, speed: [30, 90] });
    } else if (state === 'fall') {
      // 熄火：灰烟往上飘，几颗火星往下掉
      n = tick('a', 18, dt);
      if (n) smoke(x, y - 2, { n, dark: Math.random() < 0.35, size: [12, 46], life: [0.7, 1.2], alpha: 0.8, speed: [15, 60] });
      n = tick('b', 3, dt);
      for (let i = 0; i < n; i += 1) {
        const p = spawn(K_GLOW);
        if (!p) return;
        p.x = x + rand(-half, half); p.y = y;
        p.vx = rand(-30, 30); p.vy = rand(-20, 30); p.g = 260; p.drag = 0.8;
        p.life = rand(0.35, 0.6); p.img = glow(FX_COLORS.ember); p.size = rand(4, 7); p.size1 = 1;
      }
    }
  }

  // 松手瞬间：蓄力槽上炸开。完美金焰冲天；好球一圈火；过力一团爆火 + 黑烟；力道不足 / 下落冒一股灰烟
  function release(x, y, grade) {
    if (!MAX) return;
    lastState = null;
    if (grade === 'perfect') {
      star(x, y, { color: 'gold', size: 210, life: 0.4, grow: 1.1, spin: 2 });
      ring(x, y, { color: 'gold', r0: 8, r1: 105, life: 0.42, width: 6 });
      ring(x, y, { color: 'white', r0: 4, r1: 70, life: 0.3, width: 4, delay: 0.05 });
      burst(x, y, { n: 46, colors: ['gold', 'white', 'amber'], speed: [260, 720], life: [0.35, 0.7], g: 380, size: [2.2, 4] });
      burst(x, y, { n: 16, colors: ['gold', 'white'], speed: [40, 200], life: [0.5, 0.9], g: 120, kind: 'glow', size: [1.6, 3] });
      flames(x, y, { n: 18, colors: ['gold', 'amber', 'white'], speed: [220, 480], spread: 0.7, size: [18, 32], life: [0.35, 0.6], g: -260, w: 8 });
      for (let i = 0; i < 4; i += 1) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.7;
        bolt(x, y, x + Math.cos(a) * 70, y + Math.sin(a) * 70, { color: '#ffd76a', width: 3, life: 0.14, delay: i * 0.02 });
      }
    } else if (grade === 'good') {
      star(x, y, { color: 'amber', size: 160, life: 0.3, grow: 1 });
      ring(x, y, { color: 'amber', r0: 6, r1: 72, life: 0.32, width: 4 });
      burst(x, y, { n: 18, colors: ['amber', 'orange', 'white'], speed: [180, 420], life: [0.25, 0.5], g: 300, size: [1.8, 3] });
      flames(x, y, { n: 10, colors: ['orange', 'amber', 'gold'], speed: [140, 300], spread: 0.9, size: [14, 24], life: [0.3, 0.5], w: 6 });
    } else if (grade === 'over') {
      star(x, y, { color: '#ff6a2a', size: 220, life: 0.35, grow: 1.2, spin: 2.4 });
      ring(x, y, { color: 'red', r0: 6, r1: 120, life: 0.4, width: 9 });
      ring(x, y, { color: 'orange', r0: 4, r1: 78, life: 0.32, width: 5, delay: 0.04 });
      burst(x, y, { n: 44, colors: ['red', 'orange', 'amber', 'white'], speed: [300, 900], life: [0.3, 0.65], g: 700, size: [2, 4] });
      burst(x, y, { n: 12, colors: ['red', 'orange'], speed: [40, 220], life: [0.35, 0.6], g: 100, kind: 'glow', size: [1.8, 3] });
      flames(x, y, { n: 14, colors: ['red', 'ember', 'orange'], speed: [120, 380], spread: TAU, size: [14, 26], life: [0.25, 0.45], g: -120 });
      smoke(x, y, { n: 12, dark: true, speed: [60, 220], spread: TAU, size: [18, 76], life: [0.9, 1.4], alpha: 0.85, rise: -50 });
      for (let i = 0; i < 3; i += 1) {
        const a = rand(0, TAU);
        bolt(x, y, x + Math.cos(a) * 60, y + Math.sin(a) * 60, { color: '#ff3a4a', width: 3, life: 0.12 });
      }
    } else if (grade === 'weak' || grade === 'late' || grade === 'timeout') {
      smoke(x, y, { n: 11, dark: grade !== 'weak', speed: [25, 90], size: [14, 58], life: [0.8, 1.3], alpha: 0.85 });
      burst(x, y, { n: 6, colors: ['ember', 'orange'], speed: [30, 120], life: [0.35, 0.6], g: 320, kind: 'glow', size: [0.8, 1.2] });
    } else {
      burst(x, y, { n: 8, colors: ['silver', 'blue'], speed: [60, 200], life: [0.2, 0.4], g: 200, kind: 'glow', size: [1.2, 2] });
    }
  }

  // 进球：在篮筐的屏幕位置炸开。plan 来自 celebrate.js
  function score(plan, rim) {
    if (!MAX || !plan) return;
    const { x, y, r = 40 } = rim;
    const L = plan.level;
    const main = plan.palette;
    // 1. 篮筐一圈光环（压扁成椭圆，贴合篮筐的透视）
    ring(x, y, { color: main[0], r0: r * 0.8, r1: r * (L >= 3 ? 4.6 : 2.6), life: L >= 3 ? 0.6 : 0.45, width: L >= 3 ? 9 : 6, squash: 0.36 });
    if (L >= 2) ring(x, y, { color: 'white', r0: r * 0.5, r1: r * 2, life: 0.35, width: 4, squash: 0.36, delay: 0.06 });
    // 2. 网下喷出的火花：空心像水花往下溅，碰框进是往四周迸
    if (plan.swish) {
      burst(x, y + r * 0.6, { n: 26 + L * 10, colors: [...main, 'white'], speed: [200, 560], dir: Math.PI / 2, spread: 1.7, life: [0.35, 0.8], g: 900, size: [1.8, 3.4] });
    }
    burst(x, y, { n: 14 + L * 12, colors: [...main, 'white'], speed: [180, 420 + L * 90], life: [0.35, 0.75], g: 620, size: [1.8, 3.6] });
    if (L >= 2) burst(x, y, { n: 10 + L * 4, colors: main, speed: [30, 160], kind: 'glow', life: [0.4, 0.9], g: 60, size: [1.6, 3.2] });
    // 3. 炸金光：中心星芒
    if (L >= 2) star(x, y, { color: main[0], size: 160 + L * 70, life: 0.5 + L * 0.04, grow: 1.3, spin: 1.5 });
    if (L >= 3) {
      star(x, y, { color: 'white', size: 140, life: 0.3, grow: 1.8, spin: -2, delay: 0.03 });
      ring(x, y, { color: main[1] || main[0], r0: r, r1: Math.max(W, H) * 0.6, life: 0.7, width: 14, delay: 0.04 });
    }
    // 4. 彩带、金币、烟花、火墙
    if (plan.confetti) {
      confetti({ n: plan.confetti, colors: plan.confettiColors });
      if (L >= 3) confetti({ n: plan.confetti * 0.45, colors: plan.confettiColors, pop: true, cx: x, cy: y, delay: 0.02 });
    }
    if (plan.coins) coins(x, y, { n: plan.coins });
    const shells = Math.min(plan.shells || 0, lite ? 3 : 12);
    for (let i = 0; i < shells; i += 1) {
      const left = i % 2 === 0;
      const sx = left ? rand(W * 0.05, W * 0.3) : rand(W * 0.7, W * 0.95);
      const tx = sx + rand(-W * 0.08, W * 0.08);
      const ty = rand(H * 0.1, H * 0.32);
      const cols = plan.shellColors[i % plan.shellColors.length];
      shell(sx, H + 10, tx, ty, { colors: cols, delay: 0.1 + i * (plan.level >= 5 ? 0.24 : 0.16), size: plan.level >= 5 ? 1.15 : 1 });
    }
    if (plan.embers) embers({ n: plan.embers, colors: plan.emberColors });
    if (plan.glitter) {
      for (let i = 0; i < 3; i += 1) {
        after(0.35 + i * 0.3, () => burst(W * rand(0.2, 0.8), -10, { n: plan.glitter / 3, colors: ['gold', 'white', 'amber'], speed: [40, 160], dir: Math.PI / 2, spread: 1.2, life: [1.0, 1.6], g: 220, drag: 1, size: [1.2, 2.4], kind: 'glow' }));
      }
    }
    if (plan.motif) motif(plan.motif, x, y);
  }

  // 彩蛋：几位射手的招牌画面
  function motif(kind, x, y) {
    if (kind === 'moon') {
      // 库里“晚安”：一串蓝白色的小星星从篮筐往上飘
      for (let i = 0; i < 14; i += 1) star(x + rand(-W * 0.35, W * 0.35), y - rand(20, H * 0.25), { color: pick(['ice', 'white', 'blue']), size: rand(40, 90), life: rand(0.7, 1.3), delay: rand(0, 0.6), grow: 1, spin: 0.4 });
    } else if (kind === 'splash') {
      // 汤普森“水花”：蓝色水滴从网下溅开
      burst(x, y + 20, { n: 70, colors: ['cyan', 'ice', 'white', 'blue'], speed: [260, 720], dir: -Math.PI / 2, spread: 2.4, life: [0.6, 1.1], g: 1300, size: [2, 3.6], kind: 'glow' });
    } else if (kind === 'crown') {
      for (let i = 0; i < 5; i += 1) star(x + (i - 2) * 46, y - 90 - Math.abs(i - 2) * -14, { color: 'gold', size: 120, life: 0.9, delay: 0.1 + i * 0.05, grow: 1, spin: 0.3 });
    } else if (kind === 'mamba') {
      confetti({ n: 80, colors: ['purple', 'gold'], pop: true, cx: x, cy: y });
    } else if (kind === 'clock') {
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU;
        star(x + Math.cos(a) * 130, y + Math.sin(a) * 130 * 0.6, { color: i % 3 ? 'red' : 'white', size: 70, life: 0.6, delay: i * 0.035, grow: 1, spin: 0.2 });
      }
    } else if (kind === 'bang') {
      ring(x, y, { color: 'white', r0: 20, r1: Math.max(W, H), life: 0.5, width: 24 });
      burst(x, y, { n: 90, colors: ['white', 'gold', 'red'], speed: [400, 1100], life: [0.3, 0.6], g: 0, drag: 3, size: [2.4, 4.4] });
    }
  }

  // ---------- 每帧 ----------
  // 繁忙时快速降档；只在仍有特效且连续多个窗口流畅时恢复，避免空闲误判。
  let slowAcc = 0;
  let slowN = 0;
  let slow = false;
  let smoothWindows = 0;
  function update(dt) {
    clock += dt;
    if (tier === 'high' && dt > 0 && alive > (slow ? 50 : 120)) {
      slowAcc += Math.min(dt, 0.1);
      slowN += 1;
      if (slowN >= 24) {
        const avg = slowAcc / slowN;
        if (avg > 1 / 40) slow = true;
        smoothWindows = slow && avg < 1 / 56 ? smoothWindows + 1 : 0;
        if (smoothWindows >= 8) {
          slow = false;
          smoothWindows = 0;
        }
        slowAcc = 0;
        slowN = 0;
      }
    }
    for (let i = later.length - 1; i >= 0; i -= 1) {
      if (clock >= later[i].at) {
        const { fn } = later[i];
        later.splice(i, 1);
        fn();
      }
    }
    if (!alive) return;
    for (let i = 0; i < MAX; i += 1) {
      const p = pool[i];
      if (!p.on) continue;
      // 粒子在本帧中途出生，只前进出生后经过的时间。
      const step = dt - p.delay;
      p.delay = Math.max(0, -step);
      if (step <= 0) continue;
      p.t += step;
      if (p.fo > 0) {
        p.fo -= step;
        if (p.fo <= 0) p.t = p.life;
      }
      if (p.t >= p.life) {
        // 先记下要用的值再熄灭：后面新生成的粒子可能正好复用这一颗
        const { kind, x, y, burst: pb, color } = p;
        p.on = false;
        alive -= 1;
        if (kind === K_SHELL && pb) shellBurst(x, y, pb);
        else if (kind === K_METEOR) {
          burst(x, y, { n: 8, colors: ['gold', 'white', 'amber'], speed: [80, 260], life: [0.2, 0.4], g: 300, size: [1.4, 2.4] });
          star(x, y, { color, size: 70, life: 0.22, grow: 1, spin: 3 });
        }
        continue;
      }
      const k = Math.exp(-p.drag * step);
      p.vx *= k;
      p.vy = p.vy * k + p.g * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.rot += p.vr * step;
      p.flip += p.vf * step;
      if (p.kind === K_CONFETTI) p.x += Math.sin(p.t * 3 + p.wob) * 30 * step;
      else if (p.kind === K_EMBER) p.x += Math.sin(p.t * 9 + p.wob) * 60 * step;
      else if (p.kind === K_FLAME) p.x += Math.sin(p.t * 14 + p.wob) * 40 * step;
      else if (p.kind === K_SNOW) p.x += Math.sin(p.t * 2.4 + p.wob) * 22 * step;
      else if (p.kind === K_METEOR && (!lite || Math.random() < 0.5)) {
        // 拖尾可能复用流星自己（池满时），所以位置和贴图先取出来
        const mx = p.x, my = p.y, img = p.burst;
        const s = img ? spawn(K_GLOW) : null;
        if (s) {
          s.x = mx; s.y = my; s.vx = rand(-15, 15); s.vy = rand(-15, 15); s.g = 0; s.drag = 2;
          s.life = rand(0.18, 0.32); s.img = img; s.size = rand(8, 14); s.size1 = 1;
        }
      }
      else if (p.kind === K_SHELL && !lite && Math.random() < 0.9) {
        const mx = p.x, my = p.y;
        const s = spawn(K_GLOW);
        if (s) {
          s.x = mx; s.y = my; s.vx = rand(-20, 20); s.vy = rand(10, 60); s.g = 120; s.drag = 1;
          s.life = rand(0.25, 0.45); s.img = glow(FX_COLORS.amber); s.size = rand(6, 12); s.size1 = 1;
        }
      }
    }
    dirty = true;
  }

  function render() {
    if (!dirty) return;
    dirty = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!alive) return;
    // 第一遍：实心的彩带、金币
    for (let i = 0; i < MAX; i += 1) {
      const p = pool[i];
      if (!p.on || p.delay > 0 || (p.kind !== K_CONFETTI && p.kind !== K_COIN && p.kind !== K_SMOKE)) continue;
      const u = p.t / p.life;
      if (p.kind === K_SMOKE) {
        const s = (p.size + (p.size1 - p.size) * (1 - (1 - u) ** 2)) * dpr;
        ctx.globalAlpha = p.a * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85);
        const c = Math.cos(p.rot) * s;
        const si = Math.sin(p.rot) * s;
        ctx.setTransform(c, si, -si, c, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -0.5, -0.5, 1, 1);
        continue;
      }
      ctx.globalAlpha = u > 0.8 ? (1 - u) / 0.2 : 1;
      const f = Math.cos(p.flip);
      const c = Math.cos(p.rot) * dpr;
      const s = Math.sin(p.rot) * dpr;
      if (p.kind === K_CONFETTI) {
        ctx.setTransform(c, s, -s * f, c * f, p.x * dpr, p.y * dpr);
        ctx.fillStyle = f > 0 ? p.color : p.shade;
        ctx.fillRect(-p.size / 2, -p.size * p.w / 2, p.size, p.size * p.w);
      } else {
        ctx.setTransform(c * f, s * f, -s, c, p.x * dpr, p.y * dpr);
        ctx.drawImage(coinSprite, -p.size / 2, -p.size / 2, p.size, p.size);
      }
    }
    // 第二遍：相加混合的光
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MAX; i += 1) {
      const p = pool[i];
      if (!p.on || p.delay > 0 || p.kind === K_CONFETTI || p.kind === K_COIN || p.kind === K_SMOKE) continue;
      const u = p.t / p.life;
      if (p.kind === K_BOLT) {
        // 外面一层粗的彩色辉光，里面一条细白芯，随机闪
        const fl = (0.55 + Math.random() * 0.45) * (1 - u);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(p.pts[0], p.pts[1]);
        for (let j = 1; j < p.n; j += 1) ctx.lineTo(p.pts[j * 2], p.pts[j * 2 + 1]);
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.45 * fl;
        ctx.lineWidth = p.w * 2.4;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = fl;
        ctx.lineWidth = p.w * 0.55;
        ctx.stroke();
      } else if (p.kind === K_SNOW) {
        const s = (p.size + (p.size1 - p.size) * u) * dpr;
        const c = Math.cos(p.rot) * s;
        const si = Math.sin(p.rot) * s;
        ctx.globalAlpha = u < 0.15 ? u / 0.15 : u < 0.7 ? 1 : (1 - u) / 0.3;
        ctx.setTransform(c, si, -si, c, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -0.5, -0.5, 1, 1);
      } else if (p.kind === K_FOG) {
        const s = (p.size + (p.size1 - p.size) * u) * dpr;
        ctx.globalAlpha = p.a * (u < 0.25 ? u / 0.25 : (1 - u) / 0.75);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(p.img, p.x * dpr - s / 2, p.y * dpr - s / 2, s, s);
      } else if (p.kind === K_METEOR) {
        // 流星：沿速度方向拉长的光痕 + 亮头
        const sp = Math.hypot(p.vx, p.vy) || 1;
        const len = 90 * dpr;
        const w = 6 * dpr;
        const ca = p.vx / sp;
        const sa = p.vy / sp;
        ctx.globalAlpha = 1;
        ctx.setTransform(ca * len, sa * len, -sa * w, ca * w, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -1, -0.5, 1, 1);
        const h = 22 * dpr;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(p.burst, p.x * dpr - h / 2, p.y * dpr - h / 2, h, h);
      } else if (p.kind === K_SHARD) {
        const s = (p.size + (p.size1 - p.size) * u) * dpr;
        const c = Math.cos(p.rot) * s;
        const si = Math.sin(p.rot) * s;
        ctx.globalAlpha = u < 0.6 ? 1 : (1 - u) / 0.4;
        ctx.setTransform(c, si, -si * 0.55, c * 0.55, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -0.5, -0.5, 1, 1);
      } else if (p.kind === K_FLAME) {
        // 火苗：越往上越小，最后 40% 淡出；朝运动方向略微倾斜
        const s = (p.size + (p.size1 - p.size) * u) * dpr;
        const tilt = Math.max(-0.5, Math.min(0.5, p.vx / 400));
        ctx.globalAlpha = u < 0.6 ? 1 : (1 - u) / 0.4;
        ctx.setTransform(s, 0, tilt * s, s * 1.4, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -0.5, -0.7, 1, 1);
      } else if (p.kind === K_SPARK) {
        const sp = Math.hypot(p.vx, p.vy);
        const len = Math.max(6, sp * p.len) * dpr;
        const ca = p.vx / (sp || 1);
        const sa = p.vy / (sp || 1);
        const w = p.w * dpr * (1 - u * 0.5);
        ctx.globalAlpha = u < 0.7 ? 1 : (1 - u) / 0.3;
        ctx.setTransform(ca * len, sa * len, -sa * w, ca * w, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -1, -0.5, 1, 1);
      } else if (p.kind === K_RING) {
        const e = 1 - (1 - u) ** 3;
        const r = (p.size + (p.size1 - p.size) * e) * dpr;
        ctx.setTransform(1, 0, 0, p.flip || 1, p.x * dpr, p.y * dpr);
        ctx.globalAlpha = (1 - u) * 0.9 * (p.fo > 0 ? p.fo / CALM : 1);
        ctx.lineWidth = p.w * (1 - u * 0.7) * dpr;
        ctx.strokeStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.stroke();
      } else if (p.kind === K_VIGNETTE) {
        ctx.globalAlpha = (u < 0.12 ? u / 0.12 : 1 - (u - 0.12) / 0.88) * (p.fo > 0 ? p.fo / CALM : 1);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(p.img, 0, 0, canvas.width, canvas.height);
      } else if (p.kind === K_RAYS) {
        const e = 1 - (1 - Math.min(1, u * 1.6)) ** 2;
        const s = (p.size + (p.size1 - p.size) * e) * dpr;
        const c = Math.cos(p.rot);
        const si = Math.sin(p.rot);
        ctx.globalAlpha = (u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82) * (p.fo > 0 ? p.fo / CALM : 1);
        ctx.setTransform(c * s, si * s, -si * s, c * s, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -0.5, -0.5, 1, 1);
      } else if (p.kind === K_FLARE) {
        const e = u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82;
        const s = (p.size + (p.size1 - p.size) * Math.min(1, u * 2.2)) * dpr;
        const c = Math.cos(p.rot);
        const si = Math.sin(p.rot);
        ctx.globalAlpha = Math.max(0, e) * (p.fo > 0 ? p.fo / CALM : 1);
        ctx.setTransform(c * s, si * s, -si * s, c * s, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.img, -0.5, -0.5, 1, 1);
      } else {
        // 光点 / 火星 / 烟花弹头
        const s = (p.size + (p.size1 - p.size) * u) * dpr;
        ctx.globalAlpha = p.kind === K_SHELL ? 1 : u < 0.6 ? 1 : (1 - u) / 0.4;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(p.img, p.x * dpr - s / 2, p.y * dpr - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // 玩家开始下一球：挡在篮筐前的光芒、星芒、光环、边缘光在 0.15 秒内收掉；彩带金币火星照常飘落
  function calm() {
    for (let i = 0; i < MAX; i += 1) {
      const p = pool[i];
      if (!p.on) continue;
      if (p.kind !== K_RAYS && p.kind !== K_VIGNETTE && p.kind !== K_FLARE && p.kind !== K_RING) continue;
      if (p.delay > 0) {
        p.on = false;
        alive -= 1;
        continue;
      }
      if (!p.fo) p.fo = CALM;
    }
    dirty = true;
  }

  function clear() {
    for (let i = 0; i < MAX; i += 1) pool[i].on = false;
    alive = 0;
    later.length = 0;
    for (const k in acc) acc[k] = 0;
    lastState = null;
    dirty = true;
  }

  if (MAX) {
    prewarm();
    Object.keys(VIGNETTES).forEach(vignetteSprite);
    if (tier === 'high') ['#ffd76a', '#7ff4ff', '#ff6a8a', '#8dff6e', '#ff7a2a', '#d59bff', '#ff4a4a'].forEach(raysSprite);
  }

  return {
    tier, resize, update, render, clear, charge, release, score, burst, ring, star, confetti, coins, shell, embers,
    rays, vignette, prewarm, calm,
    get alive() { return alive; },
    get slow() { return slow; },
    get flash() { return vig && vig.on && vig.kind === K_VIGNETTE ? vig.color : null; },
    get budget() { return MAX; },
    get lite() { return lite; },
    setLite(on) {
      on = on || slow;
      if (tier !== 'high' || on === lite) return;
      lite = on;
      many = on ? 0.42 : 1;
      cap = on ? FX_BUDGET.low : MAX;
    },
  };
}
