// 3D 场景：全明星风格的球馆、半场地板、篮架、篮网、球架和篮球
import * as THREE from '../vendor/three.module.min.js';
import { boxByMaterial, buildArena, mergeChildren, shotClock } from './arena.js';
import { createArms } from './arms.js';
import { createHoopFx } from './hoop-fx.js';
import {
  RIM_H, RIM_R, RIM_TUBE, BALL_R, BOARD_Z, BOARD, THREE_R, CORNER_X, BASELINE_Z,
  spotPosition,
} from './shot.js';

const COURT = { minX: -10.4, maxX: 10.4, minZ: -6.0, maxZ: 14.0 };
const HALF_W = 7.62;
const HALF_LEN = 14.33; // 底线到中线

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 地板 ----------
function floorTexture(maxAniso) {
  const W = COURT.maxX - COURT.minX;
  const D = COURT.maxZ - COURT.minZ;
  const texW = 2048;
  const texH = Math.round((2048 * D) / W);
  const tex = canvasTex(texW, texH, (ctx) => {
    const sx = texW / W;
    const px = (x) => (x - COURT.minX) * sx;
    const pz = (z) => (z - COURT.minZ) * sx;
    // 枫木地板铺满整块（包括边线外的场边区域），木条沿球场纵向
    const x0 = px(-HALF_W);
    const x1 = px(HALF_W);
    const z0 = pz(BASELINE_Z);
    const z1 = pz(BASELINE_Z + HALF_LEN);
    const plank = 0.057 * sx; // 2.25 英寸宽的木条
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    ctx.fillStyle = '#c99a62';
    ctx.fillRect(0, 0, texW, texH);
    for (let x = 0; x < texW; x += plank) {
      let z = -rnd() * 3 * sx;
      while (z < texH) {
        const len = (0.9 + rnd() * 2.2) * sx;
        const l = 57 + rnd() * 9;
        ctx.fillStyle = `hsl(${28 + rnd() * 6}, ${46 + rnd() * 12}%, ${l}%)`;
        ctx.fillRect(x, z, plank, len);
        // 木条内的细纹
        ctx.fillStyle = `rgba(110,60,20,${0.05 + rnd() * 0.06})`;
        for (let k = 0; k < 2; k += 1) ctx.fillRect(x + rnd() * plank, z, 0.8, len);
        // 木条接缝
        ctx.fillStyle = 'rgba(70,38,12,0.35)';
        ctx.fillRect(x, z, plank, 1);
        z += len;
      }
      ctx.fillStyle = 'rgba(70,38,12,0.22)';
      ctx.fillRect(x, 0, 1, texH);
    }
    // 木纹斑点
    ctx.globalAlpha = 0.05;
    for (let i = 0; i < 5000; i += 1) {
      ctx.fillStyle = rnd() > 0.5 ? '#5a3010' : '#fff1d6';
      ctx.fillRect(rnd() * texW, rnd() * texH, 1.5, 6 + rnd() * 30);
    }
    ctx.globalAlpha = 1;

    // 场外区域刷全明星深蓝（木纹隐约透出来），边线内侧留一道金线
    ctx.fillStyle = 'rgba(12,28,70,0.9)';
    ctx.fillRect(0, 0, texW, z0);
    ctx.fillRect(0, z0, x0, texH - z0);
    ctx.fillRect(x1, z0, texW - x1, texH - z0);
    ctx.fillStyle = '#e8b83a';
    const gold = 0.06 * sx;
    ctx.fillRect(x0 - gold * 2.2, z0 - gold * 2.2, x1 - x0 + gold * 4.4, gold);
    ctx.fillRect(x0 - gold * 2.2, z0 - gold * 2.2, gold, texH);
    ctx.fillRect(x1 + gold * 1.2, z0 - gold * 2.2, gold, texH);
    // 底线后面的场边字
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `900 ${0.62 * sx}px "Arial Black", Impact, sans-serif`;
    ctx.fillText('ALL-STAR', px(-5.2), pz(BASELINE_Z - 1.1));
    ctx.fillText('SATURDAY', px(5.2), pz(BASELINE_Z - 1.1));
    ctx.fillStyle = '#e8b83a';
    ctx.font = `900 ${0.3 * sx}px "Arial Black", Impact, sans-serif`;
    ctx.fillText('3-POINT CONTEST', px(-5.2), pz(BASELINE_Z - 0.55));
    ctx.fillText('SHOOT ARENA', px(5.2), pz(BASELINE_Z - 0.55));
    ctx.restore();

    // 油漆区（全明星蓝）和三分线外的渐变
    const keyW = 4.88;
    const ftZ = BASELINE_Z + 5.79;
    ctx.fillStyle = 'rgba(16,40,104,0.93)';
    ctx.fillRect(px(-keyW / 2), z0, keyW * sx, pz(ftZ) - z0);
    // 油漆区里的一颗星（自创图案）
    ctx.save();
    ctx.translate(px(0), pz(ftZ - 1.4));
    ctx.fillStyle = 'rgba(232,184,58,0.85)';
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rr = (i % 2 ? 0.28 : 0.7) * sx;
      const an = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 白线
    const line = 0.05 * sx;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = line;
    ctx.strokeRect(x0 + line / 2, z0 + line / 2, x1 - x0 - line, z1 - z0);
    // 罚球区
    ctx.strokeRect(px(-keyW / 2), z0, keyW * sx, pz(ftZ) - z0);
    // 罚球圈
    ctx.beginPath();
    ctx.arc(px(0), pz(ftZ), 1.8 * sx, 0, Math.PI);
    ctx.stroke();
    ctx.setLineDash([0.3 * sx, 0.3 * sx]);
    ctx.beginPath();
    ctx.arc(px(0), pz(ftZ), 1.8 * sx, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // 合理冲撞区
    ctx.beginPath();
    ctx.arc(px(0), pz(0), 1.22 * sx, 0, Math.PI);
    ctx.stroke();
    // 三分线：底角直线 + 弧线
    const cornerZ = Math.sqrt(THREE_R * THREE_R - CORNER_X * CORNER_X);
    const a0 = Math.atan2(cornerZ, CORNER_X);
    ctx.lineWidth = line * 1.2;
    ctx.beginPath();
    ctx.moveTo(px(-CORNER_X), z0);
    ctx.lineTo(px(-CORNER_X), pz(cornerZ));
    ctx.arc(px(0), pz(0), THREE_R * sx, Math.PI - a0, a0, true);
    ctx.lineTo(px(CORNER_X), z0);
    ctx.stroke();
    // 超远球区域标记（三分线外 6 英尺的两个圆点）
    [-24, 24].forEach((deg) => {
      const r = THREE_R + 1.83;
      const rad = (deg * Math.PI) / 180;
      ctx.fillStyle = 'rgba(120,255,90,0.85)';
      ctx.beginPath();
      ctx.arc(px(Math.sin(rad) * r), pz(Math.cos(rad) * r), 0.42 * sx, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = line * 0.7;
      ctx.stroke();
    });
    // 中圈
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.arc(px(0), z1, 1.8 * sx, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(29,62,138,0.5)';
    ctx.fill();
    // 场上文字
    ctx.save();
    ctx.translate(px(0), pz(9.6));
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.font = `900 ${1.25 * sx}px "Arial Black", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('3-POINT', 0, 0);
    ctx.font = `900 ${0.62 * sx}px "Arial Black", Impact, sans-serif`;
    ctx.fillText('ALL-STAR CONTEST', 0, 0.85 * sx);
    ctx.restore();
    // 场边文字
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `900 ${0.55 * sx}px "Arial Black", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.translate(px(-8.55), pz(5.5));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('SHOOT', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `900 ${0.55 * sx}px "Arial Black", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.translate(px(8.55), pz(5.5));
    ctx.rotate(Math.PI / 2);
    ctx.fillText('SHOOT', 0, 0);
    ctx.restore();
  });
  tex.anisotropy = maxAniso;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// ---------- 篮球贴图 ----------
function ballTexture(kind) {
  return canvasTex(512, 256, (ctx, w, h) => {
    if (kind === 'money') {
      // 红白蓝 ABA 花球
      const cols = ['#d62828', '#f5f5f5', '#1d4ed8'];
      const bands = 6;
      for (let i = 0; i < bands; i += 1) {
        ctx.fillStyle = cols[i % 3];
        ctx.fillRect((i * w) / bands, 0, w / bands + 1, h);
      }
    } else if (kind === 'deep') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#9dff3c');
      g.addColorStop(1, '#2fae1d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#e2742a');
      g.addColorStop(0.5, '#d9621c');
      g.addColorStop(1, '#b84d12');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    // 颗粒
    for (let i = 0; i < 9000; i += 1) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
    }
    // 缝线
    ctx.strokeStyle = kind === 'deep' ? '#ffffff' : '#1b1008';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.moveTo(w * 0.25, 0);
    ctx.lineTo(w * 0.25, h);
    ctx.moveTo(w * 0.75, 0);
    ctx.lineTo(w * 0.75, h);
    ctx.stroke();
    [0, 0.5].forEach((u0) => {
      ctx.beginPath();
      for (let y = 0; y <= h; y += 4) {
        const x = (u0 + 0.11 * Math.sin((y / h) * Math.PI)) * w;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let y = 0; y <= h; y += 4) {
        const x = (u0 - 0.11 * Math.sin((y / h) * Math.PI)) * w;
        if (y === 0) ctx.moveTo(((x % w) + w) % w, y);
        else ctx.lineTo(((x % w) + w) % w, y);
      }
      ctx.stroke();
    });
  });
}

// ---------- 画质：按实际帧率自动调整渲染分辨率 ----------
// Starting DPR is mobile-friendly, but sustained headroom can restore
// resolution after a transient slowdown. CSS/HUD sizing is independent.
export function createQuality(renderer, {
  dpr = window.devicePixelRatio || 1,
  coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
  forced = Number(new URLSearchParams(window.location.search).get('dpr')),
} = {}) {
  const fixed = Number.isFinite(forced) && forced >= 0.5 && forced <= 3;
  const cap = fixed ? forced : Math.min(dpr, 2);
  const min = Math.min(cap, 1);
  let level = fixed ? cap : Math.min(cap, coarse ? 1.5 : cap);
  let elapsed = 0;
  let cost = 0;
  let count = 0;
  let slow = 0;
  let smooth = 0;
  let last = null;
  // A level that already proved too slow needs a longer calm spell before it
  // is tried again (4, 8, 16... windows). Each switch resizes the drawing
  // buffer and costs a visible hitch, so a phone hovering at the edge must
  // not bounce between two sharpness levels every few seconds.
  const strikes = new Map();
  // iOS 低电量模式等会把刷新锁在 30 帧：帧时间稳在 33 毫秒，降清晰度一点用都没有，只会变糊。
  // 从锁帧一路降到最低还是一样慢，就退回原来的清晰度，直到真的出现流畅的一段再重新判断。
  let descent = null;
  let capped = false;
  // 锁帧时偶尔也会掉几帧。连着几段都更慢才算真的吃力，偶尔一段不动清晰度；
  // proven 记住锁帧下证明过没问题的清晰度，万一降下去了，稳一阵就退回来（一次比一次等得久）。
  let proven = 0;
  let rough = 0;
  let calm = 0;
  let calmNeed = 6;
  renderer.setPixelRatio(level);

  function resetWindow() {
    elapsed = cost = count = 0;
  }

  return {
    get level() { return level; },
    // Skip a frame without measuring it (e.g. a short celebration peak): keeps
    // what the window has gathered so far and does not count as a pause.
    skip(at = performance.now()) {
      last = at;
    },
    sample(dt, at = performance.now()) {
      if (fixed || !Number.isFinite(dt) || dt <= 0) return;
      if (dt >= 0.55 || (last !== null && at - last >= 550)) {
        // Resuming from an inactive tab, pause/menu, or severe transient says
        // nothing about GPU throughput, and must not make game art blurry.
        resetWindow();
        slow = smooth = 0;
        last = at;
        return;
      }
      last = at;
      elapsed += dt;
      cost += Math.min(dt, 0.05);
      count += 1;
      if (elapsed < 1.35) return;
      const avg = cost / count;
      resetWindow();
      slow = avg > 1 / 48 ? slow + 1 : 0;
      smooth = avg < 1 / 57 ? smooth + 1 : 0;
      let next = level;
      const locked = avg > 0.032 && avg < 0.0345;
      const restore = (to) => {
        capped = true;
        proven = to;
        slow = rough = calm = 0;
        descent = null;
        if (level === to) return;
        level = to;
        renderer.setPixelRatio(level);
      };
      if (avg < 1 / 48) {
        descent = null;
        capped = false;
        proven = rough = calm = 0;
        calmNeed = 6;
      }
      if (capped) {
        rough = locked ? 0 : rough + 1;
        if (rough < 3) return;
        capped = false;
        rough = 0;
      }
      if (descent && level === min) {
        const useless = locked && avg > descent.avg * 0.94;
        const from = Math.max(descent.level, proven);
        descent = null;
        if (useless) {
          restore(from);
          return;
        }
      }
      if (proven > level) {
        calm = locked ? calm + 1 : 0;
        if (calm >= calmNeed) {
          calmNeed = Math.min(96, calmNeed * 2);
          restore(proven);
          return;
        }
      }
      if (slow >= 2 || avg > 1 / 30) {
        next = Math.max(min, Math.round((level - 0.25) * 100) / 100);
        if (next !== level) {
          if (locked && !descent) descent = { level, avg };
          strikes.set(level, (strikes.get(level) || 0) + 1);
        }
      } else {
        const up = Math.min(cap, Math.round((level + 0.25) * 100) / 100);
        const need = 4 * 2 ** Math.min(4, Math.max(0, (strikes.get(up) || 0) - 1));
        if (smooth >= need) next = up;
      }
      if (next === level) return;
      level = next;
      slow = smooth = 0;
      // In Three this already resizes the drawing buffer to the last CSS size.
      renderer.setPixelRatio(level);
    },
  };
}

// ---------- 篮网 ----------
// 用 Verlet 质点 + 距离约束做的软网：顶圈挂在篮筐上，菱形网眼连着下一圈。
// 球穿过时把网眼往外顶，进球后网会被带下去再弹回来；碰框时整张网会晃。
const NET_STRANDS = 16;
const NET_LEVELS = 7;
const NET_DEPTH = 0.45;
const NET_BOTTOM_R = 0.135;

export function buildNet() {
  const base = [];
  for (let l = 0; l < NET_LEVELS; l += 1) {
    const f = l / (NET_LEVELS - 1);
    const r = RIM_R + 0.004 - f * (RIM_R + 0.004 - NET_BOTTOM_R) * (0.55 + 0.45 * f);
    const y = RIM_H - f * NET_DEPTH;
    for (let i = 0; i < NET_STRANDS; i += 1) {
      const a = ((i + (l % 2) * 0.5) / NET_STRANDS) * Math.PI * 2;
      base.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  const idx = [];
  const links = [];
  const dist = (a, b) => Math.hypot(base[a * 3] - base[b * 3], base[a * 3 + 1] - base[b * 3 + 1], base[a * 3 + 2] - base[b * 3 + 2]);
  for (let l = 0; l < NET_LEVELS - 1; l += 1) {
    for (let i = 0; i < NET_STRANDS; i += 1) {
      const a = l * NET_STRANDS + i;
      const b1 = (l + 1) * NET_STRANDS + i;
      const b2 = (l + 1) * NET_STRANDS + ((i + (l % 2 ? 1 : -1) + NET_STRANDS) % NET_STRANDS);
      idx.push(a, b1, a, b2);
      links.push(a, b1, dist(a, b1), 1, a, b2, dist(a, b2), 1);
    }
  }
  // 每一圈相邻节点之间的弱约束：真网没有横线，但网眼会把形状撑住
  for (let l = 1; l < NET_LEVELS; l += 1) {
    for (let i = 0; i < NET_STRANDS; i += 1) {
      const a = l * NET_STRANDS + i;
      const b = l * NET_STRANDS + ((i + 1) % NET_STRANDS);
      links.push(a, b, dist(a, b), 0.35);
    }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(base);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const net = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
  net.frustumCulled = false;
  net.userData = { base: new Float32Array(base), prev: new Float32Array(base), links: new Float32Array(links), awake: 0, acc: 0 };
  return net;
}

const NET_TOP = NET_STRANDS; // 顶圈节点个数
const NET_STEP = 1 / 120;
// 整段轨迹都在网外才跳过，低帧率下高速穿网也能被检测到。
export function nearNet(a, b) {
  return Math.min(a.y, b.y) <= RIM_H + 0.2 && Math.max(a.y, b.y) >= RIM_H - NET_DEPTH - 0.2
    && Math.min(a.x, b.x) <= 0.5 && Math.max(a.x, b.x) >= -0.5
    && Math.min(a.z, b.z) <= 0.5 && Math.max(a.z, b.z) >= -0.5;
}
export function updateNet(net, dt, balls, rimDy) {
  const u = net.userData;
  if (balls.length || rimDy) u.awake = 2.5;
  if (u.awake <= 0 || dt <= 0) return;
  u.awake = Math.max(0, u.awake - dt);
  const pos = net.geometry.attributes.position.array;
  const { base, prev, links } = u;
  u.acc += Math.min(dt, 0.1);
  // 144 Hz 等非整倍数刷新率，在步长边界消除浮点舍入造成的少算一步。
  const steps = Math.floor((u.acc + 1e-10) / NET_STEP);
  if (!steps && u.awake > 0) return;
  const grav = 7 * NET_STEP * NET_STEP;
  const hit = BALL_R + 0.012;
  for (let step = 0; step < steps; step++) {
    u.acc = Math.max(0, u.acc - NET_STEP);
    for (const slot of balls) {
      slot.contact.lerpVectors(slot.previous, slot.mesh.position, 1 - u.acc / dt);
    }
    // 积分（带阻尼），顶圈固定在篮筐上
    for (let k = 0; k < pos.length; k += 3) {
      if (k < NET_TOP * 3) {
        pos[k] = base[k];
        pos[k + 1] = base[k + 1] + rimDy;
        pos[k + 2] = base[k + 2];
        prev[k] = pos[k];
        prev[k + 1] = pos[k + 1];
        prev[k + 2] = pos[k + 2];
        continue;
      }
      for (let c = 0; c < 3; c += 1) {
        const p = pos[k + c];
        const v = (p - prev[k + c]) * 0.965;
        prev[k + c] = p;
        // 网有“记忆”，会慢慢回到原来的形状
        pos[k + c] = p + v + (base[k + c] - p) * 0.012 - (c === 1 ? grav : 0);
      }
    }
    // 距离约束
    for (let it = 0; it < 4; it += 1) {
      for (let q = 0; q < links.length; q += 4) {
        const a = links[q] * 3;
        const b = links[q + 1] * 3;
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        // 绳子只能拉不能推：比原长短时不管（横向弱约束两边都管）
        const diff = (len - links[q + 2]) / len;
        if (diff < 0 && links[q + 3] === 1) continue;
        const k = diff * 0.5 * links[q + 3];
        const aPinned = a < NET_TOP * 3;
        const wa = aPinned ? 0 : 1;
        const wb = aPinned ? 2 : 1;
        pos[a] += dx * k * wa;
        pos[a + 1] += dy * k * wa;
        pos[a + 2] += dz * k * wa;
        pos[b] -= dx * k * wb;
        pos[b + 1] -= dy * k * wb;
        pos[b + 2] -= dz * k * wb;
      }
      // 球把网眼往外顶
      for (let bi = 0; bi < balls.length; bi += 1) {
        const c = balls[bi].contact;
        for (let k = NET_TOP * 3; k < pos.length; k += 3) {
          const dx = pos[k] - c.x;
          const dy = pos[k + 1] - c.y;
          const dz = pos[k + 2] - c.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < hit * hit && d2 > 1e-8) {
            const d = Math.sqrt(d2);
            const m = (hit - d) / d;
            pos[k] += dx * m;
            pos[k + 1] += dy * m;
            pos[k + 2] += dz * m;
          }
        }
      }
    }
  }
  if (!u.awake) {
    pos.set(base);
    prev.set(base);
    u.acc = 0;
  }
  net.geometry.attributes.position.needsUpdate = true;
}

// 共用的几何体和材质（只建一次，避免每轮重建，也方便开场预编译着色器）
const SHARED = {};
function shared() {
  if (SHARED.ready) return SHARED;
  SHARED.ready = true;
  SHARED.rackMat = new THREE.MeshStandardMaterial({ color: 0xc9ced8, roughness: 0.3, metalness: 0.85 });
  SHARED.rackDark = new THREE.MeshStandardMaterial({ color: 0x1b1f2a, roughness: 0.6, metalness: 0.4 });
  SHARED.tagMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  SHARED.standMat = new THREE.MeshStandardMaterial({ color: 0x3ad61e, roughness: 0.4, emissive: 0x0d3a06 });
  SHARED.railGeo = new THREE.BoxGeometry(0.03, 0.03, 1.45);
  SHARED.legGeo = new THREE.BoxGeometry(0.035, 0.8, 0.035);
  SHARED.tagGeo = new THREE.BoxGeometry(0.3, 0.12, 0.02);
  SHARED.standGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.9, 20);
  return SHARED;
}

// ---------- 世界 ----------
export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  const quality = createQuality(renderer);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03050b);
  scene.fog = new THREE.Fog(0x050a1a, 24, 52);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 90);
  scene.add(camera);

  // 灯光：只用半球光和两盏平行光。点光源要逐像素算衰减，在手机上很贵。
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x4a321c, 1.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(3, 14, 9);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xfff2d8, 1.1);
  fill.position.set(-2, 9, 6);
  scene.add(fill);

  const arena = buildArena(scene, renderer);

  // 地板：Phong + 环境贴图，球场上方的灯和看台的 LED 会在亮漆地板上反出光带
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const W = COURT.maxX - COURT.minX;
  const D = COURT.maxZ - COURT.minZ;
  // 手机上 4 倍各向异性就够清楚，8 倍在大块斜看的地板上很吃显存带宽
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const floorMap = floorTexture(Math.min(coarse ? 4 : 8, maxAniso));
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshPhongMaterial({
      map: floorMap,
      shininess: 60,
      specular: 0x4a3c2c,
      envMap: arena.envMap,
      combine: THREE.AddOperation,
      reflectivity: 0.32,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((COURT.minX + COURT.maxX) / 2, 0, (COURT.minZ + COURT.maxZ) / 2);
  scene.add(floor);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshLambertMaterial({ color: 0x0a0f1e }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.01;
  scene.add(outer);

  // 两点之间放一根方管
  const beam = (mat, w, h, a, b) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dir.length()), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.lookAt(b);
    return m;
  };

  // 篮架：NBA 那种带大护垫的落地式篮架
  const hoop = new THREE.Group();
  const steel = new THREE.MeshPhongMaterial({ color: 0x2c3038, shininess: 40, specular: 0x555a66 });
  const padTex = canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#173a8c');
    g.addColorStop(1, '#0d2563');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 护垫的缝线
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#e8b83a';
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rr = i % 2 ? 22 : 54;
      const an = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(w / 2 + Math.cos(an) * rr, h * 0.42 + Math.sin(an) * rr);
    }
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 40px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOOT', w / 2, h * 0.82);
  });
  const pad = new THREE.MeshLambertMaterial({ color: 0x173a8c });
  const padFace = new THREE.MeshLambertMaterial({ map: padTex });
  // 底座（前面和侧面印图案）
  const baseZ = BASELINE_Z - 2.75;
  const base = boxByMaterial(1.5, 1.15, 2.3, [padFace, padFace, pad, pad, padFace, pad]);
  base.position.set(0, 0.575, baseZ);
  hoop.add(base);
  // 立柱、悬臂和斜撑（外面裹着蓝色护垫）
  const colTop = new THREE.Vector3(0, 3.85, baseZ - 0.7);
  const colBot = new THREE.Vector3(0, 1.1, baseZ - 0.7);
  hoop.add(beam(pad, 0.5, 0.5, colBot, colTop));
  const armEnd = new THREE.Vector3(0, 3.45, BOARD_Z - 0.32);
  hoop.add(beam(pad, 0.46, 0.4, colTop, armEnd));
  hoop.add(beam(steel, 0.14, 0.14, new THREE.Vector3(0, 1.15, baseZ + 0.9), new THREE.Vector3(0, 3.1, BOARD_Z - 1.0)));
  // 篮板背后的钢架
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x16181e });
  const fz = BOARD_Z - 0.09;
  const fy = (BOARD.top + BOARD.bottom) / 2;
  const boardGroup = new THREE.Group();
  hoop.add(boardGroup);
  [[1.5, 0.06, 0, BOARD.top - 0.12], [1.5, 0.06, 0, BOARD.bottom + 0.12], [0.06, 0.82, -0.72, fy], [0.06, 0.82, 0.72, fy], [0.07, 0.82, 0, fy]].forEach(([w, h, x, y]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), frameMat);
    m.position.set(x, y, fz);
    boardGroup.add(m);
  });
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.2), frameMat);
  mount.position.set(0, 3.45, BOARD_Z - 0.2);
  boardGroup.add(mount);

  // 篮板（钢化玻璃）
  const boardH = BOARD.top - BOARD.bottom;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD.halfW * 2, boardH, 0.035),
    new THREE.MeshBasicMaterial({ color: 0xbfd8f0, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  glass.position.set(0, (BOARD.top + BOARD.bottom) / 2, BOARD_Z - 0.018);
  boardGroup.add(glass);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const edge = 0.05;
  const addBar = (w, h, x, y, mat = white) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), mat);
    bar.position.set(x, y, BOARD_Z - 0.01);
    boardGroup.add(bar);
    return bar;
  };
  const midY = (BOARD.top + BOARD.bottom) / 2;
  addBar(BOARD.halfW * 2, edge, 0, BOARD.top - edge / 2);
  addBar(BOARD.halfW * 2, edge, 0, BOARD.bottom + edge / 2);
  addBar(edge, boardH, -BOARD.halfW + edge / 2, midY);
  addBar(edge, boardH, BOARD.halfW - edge / 2, midY);
  // 篮板四周的红色 LED 灯带：时间到时亮起
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x3a0505 });
  const ledIn = 0.035;
  addBar(BOARD.halfW * 2 - 0.1, 0.018, 0, BOARD.top - 0.07, ledMat);
  addBar(BOARD.halfW * 2 - 0.1, 0.018, 0, BOARD.bottom + 0.07, ledMat);
  addBar(0.018, boardH - 0.14, -BOARD.halfW + 0.07 + ledIn * 0, midY, ledMat);
  addBar(0.018, boardH - 0.14, BOARD.halfW - 0.07, midY, ledMat);
  // 小方框
  const sqW = 0.61;
  const sqH = 0.457;
  const sqBottom = RIM_H + 0.01;
  addBar(sqW, 0.04, 0, sqBottom + sqH);
  addBar(sqW, 0.04, 0, sqBottom);
  addBar(0.04, sqH, -sqW / 2, sqBottom + sqH / 2);
  addBar(0.04, sqH, sqW / 2, sqBottom + sqH / 2);
  // 篮板下沿和两侧下半段的护垫
  const bpad = new THREE.Mesh(new THREE.BoxGeometry(BOARD.halfW * 2 + 0.08, 0.1, 0.1), pad);
  bpad.position.set(0, BOARD.bottom - 0.03, BOARD_Z - 0.02);
  boardGroup.add(bpad);
  [-1, 1].forEach((side) => {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.1), pad);
    sp.position.set(side * (BOARD.halfW + 0.02), BOARD.bottom + 0.16, BOARD_Z - 0.02);
    boardGroup.add(sp);
  });
  // 篮板上方的计时器
  const clock = shotClock();
  const clockBox = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.3, 0.26), frameMat);
  clockBox.position.set(0, BOARD.top + 0.2, BOARD_Z - 0.08);
  boardGroup.add(clockBox);
  const clockFace = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.25), new THREE.MeshBasicMaterial({ map: clock.tex }));
  clockFace.position.set(0, BOARD.top + 0.2, BOARD_Z + 0.055);
  boardGroup.add(clockFace);
  const clockStrip = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.03, 0.27), ledMat);
  clockStrip.position.set(0, BOARD.top + 0.36, BOARD_Z - 0.08);
  boardGroup.add(clockStrip);

  // 篮筐：可折弹簧篮筐，后面有固定板和弹簧盒
  const rimMat = new THREE.MeshPhongMaterial({ color: 0xff4a0e, shininess: 70, specular: 0x664433, emissive: 0x2a0600 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM_R + RIM_TUBE, RIM_TUBE * 1.4, 10, 48), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, RIM_H, 0);
  const rimGroup = new THREE.Group();
  hoop.add(rimGroup);
  rimGroup.add(rim);
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.16), rimMat);
  bracket.position.set(0, RIM_H - 0.015, BOARD_Z + 0.085);
  rimGroup.add(bracket);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.03), rimMat);
  plate.position.set(0, RIM_H - 0.06, BOARD_Z + 0.015);
  rimGroup.add(plate);
  const springBox = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.12), rimMat);
  springBox.position.set(0, RIM_H - 0.08, BOARD_Z + 0.08);
  rimGroup.add(springBox);
  // 静止的零件按材质合并：篮架从三十多次绘制降到十次左右。篮板组、篮筐组各自合并，碰框/打板时照样能颤。
  mergeChildren(boardGroup);
  mergeChildren(rimGroup);
  mergeChildren(hoop);
  const net = buildNet();
  hoop.add(net);
  scene.add(hoop);
  const coarsePointer = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const hoopFx = createHoopFx(THREE, scene, { rimMat, ledMat, net, budget: coarsePointer ? 260 : 420 });

  // 篮球
  const textures = { regular: ballTexture('regular'), money: ballTexture('money'), deep: ballTexture('deep') };
  const ballGeo = new THREE.SphereGeometry(BALL_R, 32, 20);
  const ballMats = {};
  // 场馆逆光勾边，暗部保留球皮和缝线。直接在原材质上着色，不增加绘制次数。
  function ballLighting(shader) {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += 0.14 * diffuseColor.rgb
        + vec3(0.48, 0.32, 0.18) * edge * edge * edge;
      #include <opaque_fragment>`);
  }
  Object.entries(textures).forEach(([k, t]) => {
    ballMats[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0 });
    ballMats[k].onBeforeCompile = ballLighting;
  });
  const makeBall = (type) => new THREE.Mesh(ballGeo, ballMats[type] || ballMats.regular);

  // 球的投影（假阴影）
  const shadowTex = canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(BALL_R * 3, BALL_R * 3);

  // 飞行中的球（对象池）
  const flying = [];
  for (let i = 0; i < 7; i += 1) {
    const mesh = makeBall('regular');
    mesh.visible = false;
    // 每个球的影子单独一份材质：影子浓淡跟着各自的高度走（共用一份时最后一个球说了算）
    const shadow = new THREE.Mesh(shadowGeo, i ? shadowMat.clone() : shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.visible = false;
    scene.add(mesh, shadow);
    flying.push({ mesh, shadow, active: false, previous: new THREE.Vector3(), contact: new THREE.Vector3() });
  }

  // 手里的球（挂在相机上）
  const handBall = makeBall('regular');
  handBall.visible = false;
  camera.add(handBall);
  // 第一人称双手
  const arms = createArms(camera);
  const armPose = { hp: { hw: 0.3, hh: 0.3 }, d: 0.62 };

  // 球架：所有球架的横杆、支腿各用一个 InstancedMesh；架上的球按类型各一个 InstancedMesh
  // 只提交镜头内且没被拿走的球。换位时仍然每种材质只画一次。
  // 架上的球比手里的球远，用低一点的面数。
  const racksGroup = new THREE.Group();
  scene.add(racksGroup);
  const S = shared();
  const rackMatrix = new THREE.Matrix4();
  const rackTmp = new THREE.Matrix4();
  const rackQ = new THREE.Quaternion();
  const rackE = new THREE.Euler();
  const rackV = new THREE.Vector3();
  const ONE = new THREE.Vector3(1, 1, 1);
  const rackBallGeo = new THREE.SphereGeometry(BALL_R, 22, 14);
  const instanced = (geo, mat, capacity) => {
    const m = new THREE.InstancedMesh(geo, mat, capacity);
    m.count = 0;
    // Racks spread over the whole three-point arc; one bounding sphere per
    // batch would cull nothing useful and must be refreshed every round.
    m.frustumCulled = false;
    racksGroup.add(m);
    return m;
  };
  const rails = instanced(S.railGeo, S.rackMat, 24);
  const legs = instanced(S.legGeo, S.rackDark, 48);
  const rackBallMeshes = {};
  Object.keys(ballMats).forEach((k) => { rackBallMeshes[k] = instanced(rackBallGeo, ballMats[k], 40); });
  const rackExtras = new THREE.Group();
  racksGroup.add(rackExtras);
  const batches = Object.values(rackBallMeshes);
  let rackBalls = [];

  function frameFor(spot) {
    const p = spotPosition(spot);
    const len = Math.hypot(p.x, p.z) || 1;
    const f = { x: -p.x / len, z: -p.z / len };
    const r = { x: -f.z, z: f.x };
    return { p, f, r };
  }

  function addInstance(mesh, matrix) {
    if (mesh.count >= mesh.instanceMatrix.count) return -1;
    const index = mesh.count++;
    mesh.setMatrixAt(index, matrix);
    return index;
  }

  function rackBall(mesh, matrix) {
    const bounds = new THREE.Sphere(new THREE.Vector3().setFromMatrixPosition(matrix), BALL_R);
    return { mesh, matrix, bounds, taken: false, visible: false };
  }

  function setRacks(spots) {
    while (rackExtras.children.length) rackExtras.remove(rackExtras.children[0]);
    [rails, legs, ...Object.values(rackBallMeshes)].forEach((m) => { m.count = 0; });
    rackBalls = [];
    const group = new THREE.Matrix4();
    spots.forEach((spot) => {
      const { p, f, r } = frameFor(spot);
      const balls = [];
      if (spot.kind === 'rack') {
        const cx = p.x + r.x * 0.62 + f.x * 0.05;
        const cz = p.z + r.z * 0.62 + f.z * 0.05;
        group.compose(rackV.set(cx, 0, cz), rackQ.setFromEuler(rackE.set(0, Math.atan2(f.x, f.z), 0)), ONE);
        // 斜放的球架：靠近球员的一端低
        rackMatrix.makeRotationX(0.09);
        for (const x of [-0.1, 0.1]) addInstance(rails, rackTmp.multiplyMatrices(group, rackMatrix.setPosition(x, 0.78, 0.15)));
        for (const z of [-0.48, 0.78]) {
          for (const x of [-0.12, 0.12]) addInstance(legs, rackTmp.multiplyMatrices(group, rackMatrix.makeTranslation(x, 0.4, z)));
        }
        if (spot.moneyRack) {
          const tag = new THREE.Mesh(S.tagGeo, S.tagMat);
          tag.position.set(0, 0.62, -0.5).applyMatrix4(group);
          tag.rotation.y = Math.atan2(f.x, f.z);
          rackExtras.add(tag);
        }
        spot.balls.forEach((ball, bi) => {
          // 第一个球在靠近球员的一端（-z 是朝篮筐方向）
          const z = 0.62 - bi * 0.25;
          rackMatrix.compose(
            rackV.set(0, 0.78 + BALL_R * 0.8 + (0.62 - z) * 0.09, z),
            rackQ.setFromEuler(rackE.set(Math.random() * 6, Math.random() * 6, 0)),
            ONE,
          );
          const matrix = new THREE.Matrix4().multiplyMatrices(group, rackMatrix);
          balls.push(rackBall(rackBallMeshes[ball.type] || rackBallMeshes.regular, matrix));
        });
      } else {
        // 超远球：单独的展台
        const cx = p.x + r.x * 0.55;
        const cz = p.z + r.z * 0.55;
        const stand = new THREE.Mesh(S.standGeo, S.standMat);
        stand.position.set(cx, 0.45, cz);
        rackExtras.add(stand);
        const matrix = new THREE.Matrix4().compose(
          rackV.set(cx, 0.9 + BALL_R, cz),
          rackQ.setFromEuler(rackE.set(Math.random() * 6, Math.random() * 6, 0)),
          ONE,
        );
        balls.push(rackBall(rackBallMeshes.deep, matrix));
      }
      rackBalls.push(balls);
    });
    [rails, legs, ...Object.values(rackBallMeshes)].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }

  function takeRackBall(si, bi) {
    const b = rackBalls[si]?.[bi];
    if (b) b.taken = true;
  }

  function resetRackBalls() {
    for (const rack of rackBalls) for (const b of rack) b.taken = false;
  }

  function updateRackBalls(view) {
    let changed = false;
    for (const rack of rackBalls) for (const b of rack) {
      const visible = !b.taken && view.intersectsSphere(b.bounds);
      if (b.visible === visible) continue;
      b.visible = visible;
      changed = true;
    }
    if (!changed) return;
    for (const mesh of batches) mesh.count = 0;
    for (const rack of rackBalls) for (const b of rack) {
      if (b.visible) addInstance(b.mesh, b.matrix);
    }
    for (const mesh of batches) if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
  }

  function setHandBall(type) {
    handBall.material = ballMats[type] || ballMats.regular;
  }

  function launch(type, pos) {
    const slot = flying.find((s) => !s.active) || flying[0];
    slot.active = true;
    slot.mesh.material = ballMats[type] || ballMats.regular;
    slot.mesh.visible = true;
    slot.shadow.visible = true;
    slot.mesh.position.set(pos.x, pos.y, pos.z);
    slot.previous.copy(slot.mesh.position);
    slot.trailAcc = 0;
    slot.fade = 1;
    return slot;
  }

  const spinAxis = new THREE.Vector3();
  function placeFlying(slot, p, w, dt) {
    slot.previous.copy(slot.mesh.position);
    slot.mesh.position.set(p.x, p.y, p.z);
    // 按物理里的角速度转：出手时是后旋，碰框、打板后会变
    if (w) {
      const om = Math.hypot(w.x, w.y, w.z);
      if (om > 1e-3) {
        spinAxis.set(w.x / om, w.y / om, w.z / om);
        slot.mesh.rotateOnWorldAxis(spinAxis, om * dt);
      }
    }
    slot.shadow.position.set(p.x, 0.005, p.z);
    const s = Math.max(0.35, 1.4 - p.y * 0.25);
    slot.shadow.scale.set(s, s, s);
    slot.shadow.material.opacity = Math.max(0.15, 1 - p.y * 0.18);
  }

  function release(slot) {
    slot.active = false;
    slot.mesh.visible = false;
    slot.shadow.visible = false;
  }

  // 碰框：篮筐上下颤一下，网跟着晃
  const shake = { rim: 0, rimT: 0, board: 0, boardT: 0 };
  function kickNet(strength, dirX = 0, dirZ = 0) {
    const u = net.userData;
    const pos = net.geometry.attributes.position.array;
    for (let k = NET_STRANDS * 3; k < pos.length; k += 3) {
      const f = k / pos.length;
      u.prev[k] -= dirX * strength * 0.004 * f;
      u.prev[k + 2] -= dirZ * strength * 0.004 * f;
      u.prev[k + 1] += strength * 0.002 * f;
    }
    u.awake = 2.5;
  }
  function hitRim(speed) {
    shake.rim = Math.max(shake.rim * Math.exp(-shake.rimT * 7), Math.min(0.014, 0.0028 * speed));
    shake.rimT = 0;
    net.userData.awake = 2.5;
  }
  function hitBoard(speed) {
    shake.board = Math.max(shake.board, Math.min(0.012, 0.0022 * speed));
    shake.boardT = 0;
  }

  // 闪光灯
  const flashTex = canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  const flashes = [];
  for (let i = 0; i < 12; i += 1) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.scale.set(0.6, 0.6, 0.6);
    sp.visible = false;
    scene.add(sp);
    flashes.push({ sp, life: 0 });
  }
  let flashBoost = 0;
  function burstFlashes(n = 8) {
    flashBoost = Math.max(flashBoost, n);
  }
  const randomStandPoint = arena.standPoint;

  // 时间到：篮板四周和计时器上的红灯亮起
  let buzzT = 0;
  function buzzer() {
    buzzT = 1.6;
  }
  function setClock(text) {
    clock.draw(text);
  }

  const netBalls = [];
  const view = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  function update(dt) {
    // 篮筐和篮板的颤动（约 9 Hz、迅速衰减）
    let rimDy = 0;
    if (shake.rim > 0) {
      shake.rimT += dt;
      const a = shake.rim * Math.exp(-shake.rimT * 7);
      rimDy = a * Math.sin(shake.rimT * Math.PI * 2 * 9);
      if (a < 0.0002) {
        shake.rim = 0;
        rimDy = 0;
      }
    }
    rimGroup.position.y = rimDy;
    if (shake.board > 0) {
      shake.boardT += dt;
      const a = shake.board * Math.exp(-shake.boardT * 9);
      boardGroup.position.z = a * Math.sin(shake.boardT * Math.PI * 2 * 14);
      if (a < 0.0002) {
        shake.board = 0;
        boardGroup.position.z = 0;
      }
    }
    camera.updateWorldMatrix(true, false);
    view.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    updateRackBalls(view);
    arena.update(dt, view);
    hoopFx.update(dt, camera, renderer, { buzzing: buzzT > 0 });
    if (buzzT > 0) {
      buzzT -= dt;
      const on = buzzT > 0 && Math.floor(buzzT * 6) % 2 === 0;
      ledMat.color.setHex(on ? 0xff2a1a : 0x3a0505);
    }
    arms.update(dt, armPose.hp, armPose.d);
    netBalls.length = 0;
    for (const slot of flying) {
      if (slot.active && nearNet(slot.previous, slot.mesh.position)) netBalls.push(slot);
    }
    updateNet(net, dt, netBalls, rimDy);

    const rate = 0.6 + flashBoost * 3;
    flashBoost = Math.max(0, flashBoost - dt * 6);
    for (let i = 0; i < flashes.length; i += 1) {
      const f = flashes[i];
      if (f.life > 0) {
        f.life -= dt;
        f.sp.material.opacity = Math.max(0, f.life / 0.12);
        if (f.life <= 0) f.sp.visible = false;
      } else if (Math.random() < rate * dt * 0.25) {
        randomStandPoint(f.sp.position);
        f.life = 0.12;
        f.sp.visible = true;
        f.sp.material.opacity = 1;
      }
    }
  }

  // 单独 compile 不能触发某些驱动在首次绘制时创建的管线。
  // 在加载页背后用小视口实际画一次，覆盖飞球、阴影、篮网、手臂与火花。
  function warmup() {
    const viewport = renderer.getViewport(new THREE.Vector4());
    const eye = camera.position.clone();
    const rotation = camera.quaternion.clone();
    const objects = [flying[0].mesh, flying[0].shadow, flashes[0].sp, ...hoopFx.objects, arms.root];
    const restore = objects.map(o => [o, o.visible]);
    const counts = racksGroup.children.filter((m) => m.isInstancedMesh).map((m) => [m, m.count]);
    try {
      camera.position.set(0, 2, 8);
      camera.lookAt(0, 2, 0);
      counts.forEach(([m]) => { m.count = Math.max(1, m.count); });
      objects.forEach(o => { o.visible = true; });
      flying[0].mesh.position.set(0, 2, 1);
      [...Object.values(textures), ...arena.textures, ...hoopFx.textures, floorMap, clock.tex].forEach((t) => renderer.initTexture(t));
      renderer.setViewport(0, 0, 48, 48);
      renderer.render(scene, camera);
    } finally {
      renderer.setViewport(viewport);
      camera.position.copy(eye);
      camera.quaternion.copy(rotation);
      flying[0].mesh.position.set(0, 0, 0);
      restore.forEach(([o, v]) => { o.visible = v; });
      counts.forEach(([m, c]) => { m.count = c; });
    }
  }

  function resize(w, h) {
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    // 竖屏时把视野放宽，让篮筐和球架都在画面里
    const hfov = 64;
    let vfov = (2 * Math.atan(Math.tan((hfov * Math.PI) / 360) / aspect) * 180) / Math.PI;
    vfov = Math.max(52, Math.min(70, vfov));
    camera.fov = vfov;
    camera.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, camera);
  }

  return {
    THREE, renderer, scene, camera, handBall,
    setRacks, takeRackBall, resetRackBalls, setHandBall,
    launch, placeFlying, release, kickNet, hitRim, hitBoard, burstFlashes, hoopFx,
    update, resize, render, frameFor, warmup, quality,
    arms, armPose, buzzer, setClock,
    setCheer: arena.setCheer,
    drawBig: arena.drawBig,
  };
}
