// 3D 场景：全明星风格的球馆、半场地板、篮架、篮网、球架和篮球
import * as THREE from '../vendor/three.module.min.js';
import {
  RIM_H, RIM_R, RIM_TUBE, BALL_R, BOARD_Z, BOARD, THREE_R, CORNER_X, BASELINE_Z,
  spotPosition,
} from './shot.js';

const COURT = { minX: -9.5, maxX: 9.5, minZ: -3.2, maxZ: 13.6 };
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
    // 场外区域
    ctx.fillStyle = '#0e2149';
    ctx.fillRect(0, 0, texW, texH);
    // 木地板：沿球场纵向的木条
    const x0 = px(-HALF_W);
    const x1 = px(HALF_W);
    const z0 = pz(BASELINE_Z);
    const z1 = pz(BASELINE_Z + HALF_LEN);
    const plank = 0.075 * sx;
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let x = x0; x < x1; x += plank) {
      let z = z0 - rnd() * 3 * sx;
      while (z < z1) {
        const len = (1.2 + rnd() * 2.4) * sx;
        const l = 58 + rnd() * 10;
        ctx.fillStyle = `hsl(${29 + rnd() * 5}, ${52 + rnd() * 10}%, ${l}%)`;
        ctx.fillRect(x, Math.max(z, z0), plank - 1, Math.min(len, z1 - z) - 1);
        z += len;
      }
    }
    // 木纹
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < 3500; i += 1) {
      ctx.fillStyle = rnd() > 0.5 ? '#5a3010' : '#fff1d6';
      ctx.fillRect(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0), 1.5, 6 + rnd() * 30);
    }
    ctx.globalAlpha = 1;

    // 油漆区（全明星蓝）和三分线外的渐变
    const keyW = 4.88;
    const ftZ = BASELINE_Z + 5.79;
    ctx.fillStyle = 'rgba(29,62,138,0.92)';
    ctx.fillRect(px(-keyW / 2), z0, keyW * sx, pz(ftZ) - z0);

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

// ---------- 观众席 ----------
function buildCrowd(scene) {
  const fanGeo = new THREE.BoxGeometry(0.42, 0.62, 0.32);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const positions = [];
  // 底线后方看台
  for (let row = 0; row < 14; row += 1) {
    const z = -6.2 - row * 0.85;
    const y = 0.6 + row * 0.55;
    for (let x = -13; x <= 13; x += 0.55) positions.push([x + (row % 2) * 0.27, y, z, 0]);
  }
  // 两侧看台
  [-1, 1].forEach((side) => {
    for (let row = 0; row < 12; row += 1) {
      const x = side * (11.2 + row * 0.85);
      const y = 0.6 + row * 0.55;
      for (let z = -5; z <= 15; z += 0.55) positions.push([x, y, z + (row % 2) * 0.27, side]);
    }
  });
  const mesh = new THREE.InstancedMesh(fanGeo, mat, positions.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const palette = ['#e63946', '#f1faee', '#a8dadc', '#457b9d', '#1d3557', '#ffb703', '#fb8500', '#2a9d8f', '#9b5de5', '#f15bb5', '#222222', '#ffffff'];
  const color = new THREE.Color();
  positions.forEach((p, i) => {
    const s = 0.85 + Math.random() * 0.3;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p[3] ? (p[3] * Math.PI) / 2 : 0);
    m.compose(new THREE.Vector3(p[0], p[1] + Math.random() * 0.08, p[2]), q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, m);
    color.set(palette[Math.floor(Math.random() * palette.length)]);
    color.multiplyScalar(0.6 + Math.random() * 0.4);
    mesh.setColorAt(i, color);
  });
  scene.add(mesh);

  // 看台台阶
  const standMat = new THREE.MeshLambertMaterial({ color: 0x0b1530 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(30, 9, 13), standMat);
  back.position.set(0, 4.2 - 0.6, -12.5);
  back.rotation.x = -0.57;
  scene.add(back);
  [-1, 1].forEach((side) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(11, 8, 26), standMat);
    s.position.set(side * 16.4, 3.0, 5);
    s.rotation.z = side * 0.57;
    scene.add(s);
  });
  return mesh;
}

function bannerTexture() {
  return canvasTex(1024, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#0b1a3d');
    g.addColorStop(0.5, '#1d3e8a');
    g.addColorStop(1, '#0b1a3d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillRect(0, 0, w, 6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 92px "Arial Black", Impact, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('3-POINT CONTEST', w / 2, h / 2 - 8);
    ctx.font = '900 30px "Arial Black", Impact, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('ALL-STAR SATURDAY NIGHT · SHOOT', w / 2, h - 34);
  });
}

// ---------- 篮网 ----------
const NET_STRANDS = 14;
const NET_LEVELS = 6;
const NET_DEPTH = 0.44;

function buildNet() {
  const base = [];
  for (let l = 0; l < NET_LEVELS; l += 1) {
    const f = l / (NET_LEVELS - 1);
    const r = RIM_R + 0.005 - f * (RIM_R - 0.13);
    const y = RIM_H - f * NET_DEPTH;
    for (let i = 0; i < NET_STRANDS; i += 1) {
      const a = ((i + (l % 2) * 0.5) / NET_STRANDS) * Math.PI * 2;
      base.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  const idx = [];
  for (let l = 0; l < NET_LEVELS - 1; l += 1) {
    for (let i = 0; i < NET_STRANDS; i += 1) {
      const a = l * NET_STRANDS + i;
      const b1 = (l + 1) * NET_STRANDS + i;
      const b2 = (l + 1) * NET_STRANDS + ((i + (l % 2 ? 1 : -1) + NET_STRANDS) % NET_STRANDS);
      idx.push(a, b1, a, b2);
    }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(base);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const net = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 }));
  net.userData = { base: new Float32Array(base), pull: 0, pullV: 0, swayX: 0, swayZ: 0, swayVX: 0, swayVZ: 0 };
  return net;
}

function updateNet(net, dt) {
  const u = net.userData;
  // 弹簧阻尼
  const k = 90;
  const c = 9;
  u.pullV += (-k * u.pull - c * u.pullV) * dt;
  u.pull += u.pullV * dt;
  u.swayVX += (-60 * u.swayX - 6 * u.swayVX) * dt;
  u.swayX += u.swayVX * dt;
  u.swayVZ += (-60 * u.swayZ - 6 * u.swayVZ) * dt;
  u.swayZ += u.swayVZ * dt;
  const pos = net.geometry.attributes.position.array;
  const b = u.base;
  for (let l = 0; l < NET_LEVELS; l += 1) {
    const f = l / (NET_LEVELS - 1);
    for (let i = 0; i < NET_STRANDS; i += 1) {
      const j = (l * NET_STRANDS + i) * 3;
      const squeeze = 1 - Math.max(0, u.pull) * f * 0.5;
      pos[j] = b[j] * squeeze + u.swayX * f;
      pos[j + 1] = b[j + 1] - u.pull * f * 0.32;
      pos[j + 2] = b[j + 2] * squeeze + u.swayZ * f;
    }
  }
  net.geometry.attributes.position.needsUpdate = true;
}

// ---------- 世界 ----------
export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070d1f);
  scene.fog = new THREE.Fog(0x0a1530, 20, 46);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
  scene.add(camera);

  // 灯光
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x4a321c, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(3, 14, 9);
  scene.add(key);
  const rimLight = new THREE.PointLight(0xfff2d8, 18, 12, 1.4);
  rimLight.position.set(0, 7, 2.5);
  scene.add(rimLight);

  // 地板
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const W = COURT.maxX - COURT.minX;
  const D = COURT.maxZ - COURT.minZ;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: floorTexture(maxAniso), roughness: 0.42, metalness: 0.0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((COURT.minX + COURT.maxX) / 2, 0, (COURT.minZ + COURT.maxZ) / 2);
  scene.add(floor);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({ color: 0x081127 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.01;
  scene.add(outer);

  buildCrowd(scene);

  // 底线后方的大横幅
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.25), new THREE.MeshBasicMaterial({ map: bannerTexture() }));
  banner.position.set(0, 7.6, -10.5);
  banner.rotation.x = 0.12;
  scene.add(banner);
  // 场边广告板
  const boardAd = new THREE.Mesh(new THREE.BoxGeometry(18, 0.9, 0.2), new THREE.MeshBasicMaterial({ map: bannerTexture() }));
  boardAd.position.set(0, 0.45, BASELINE_Z - 3.4);
  scene.add(boardAd);

  // 球馆后墙和顶部灯带
  const wallTex = canvasTex(512, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#04070f');
    g.addColorStop(0.55, '#0c1a3a');
    g.addColorStop(1, '#142a5a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i += 1) {
      ctx.fillStyle = 'rgba(255,240,210,0.55)';
      ctx.fillRect(18 + i * 35, 22, 16, 5);
    }
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 26), new THREE.MeshBasicMaterial({ map: wallTex, fog: false }));
  wall.position.set(0, 12, -24);
  scene.add(wall);
  [-1, 1].forEach((side) => {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(60, 26), new THREE.MeshBasicMaterial({ map: wallTex, fog: false }));
    sw.position.set(side * 26, 12, 6);
    sw.rotation.y = -side * Math.PI / 2;
    scene.add(sw);
  });

  // 篮架
  const hoop = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.5, metalness: 0.6 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x1d3e8a, roughness: 0.8 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 2.2), pad);
  base.position.set(0, 0.55, BASELINE_Z - 2.6);
  hoop.add(base);
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 0.28), steel);
  pole.position.set(0, 2.6, BASELINE_Z - 2.4);
  hoop.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.3), steel);
  arm.position.set(0, 3.9, BASELINE_Z - 1.2);
  arm.rotation.x = -0.25;
  hoop.add(arm);
  const armPad = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.4), pad);
  armPad.position.set(0, 3.3, BOARD_Z - 0.35);
  hoop.add(armPad);

  // 篮板（钢化玻璃）
  const boardH = BOARD.top - BOARD.bottom;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD.halfW * 2, boardH, 0.035),
    new THREE.MeshPhysicalMaterial({ color: 0xdfefff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  );
  glass.position.set(0, (BOARD.top + BOARD.bottom) / 2, BOARD_Z - 0.018);
  hoop.add(glass);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const edge = 0.05;
  const addBar = (w, h, x, y, mat = white) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), mat);
    bar.position.set(x, y, BOARD_Z - 0.01);
    hoop.add(bar);
  };
  const midY = (BOARD.top + BOARD.bottom) / 2;
  addBar(BOARD.halfW * 2, edge, 0, BOARD.top - edge / 2);
  addBar(BOARD.halfW * 2, edge, 0, BOARD.bottom + edge / 2);
  addBar(edge, boardH, -BOARD.halfW + edge / 2, midY);
  addBar(edge, boardH, BOARD.halfW - edge / 2, midY);
  // 小方框
  const sqW = 0.61;
  const sqH = 0.457;
  const sqBottom = RIM_H + 0.01;
  addBar(sqW, 0.04, 0, sqBottom + sqH);
  addBar(sqW, 0.04, 0, sqBottom);
  addBar(0.04, sqH, -sqW / 2, sqBottom + sqH / 2);
  addBar(0.04, sqH, sqW / 2, sqBottom + sqH / 2);
  // 篮板下沿护垫
  const bpad = new THREE.Mesh(new THREE.BoxGeometry(BOARD.halfW * 2 + 0.06, 0.08, 0.08), pad);
  bpad.position.set(0, BOARD.bottom - 0.02, BOARD_Z - 0.02);
  hoop.add(bpad);

  // 篮筐
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xff4f12, roughness: 0.35, metalness: 0.5, emissive: 0x330800 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM_R + RIM_TUBE, RIM_TUBE * 1.4, 10, 48), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, RIM_H, 0);
  hoop.add(rim);
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.16), rimMat);
  bracket.position.set(0, RIM_H - 0.02, BOARD_Z + 0.07);
  hoop.add(bracket);
  const net = buildNet();
  hoop.add(net);
  scene.add(hoop);

  // 篮球
  const textures = { regular: ballTexture('regular'), money: ballTexture('money'), deep: ballTexture('deep') };
  const ballGeo = new THREE.SphereGeometry(BALL_R, 32, 20);
  const ballMats = {};
  Object.entries(textures).forEach(([k, t]) => {
    ballMats[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0 });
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
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.visible = false;
    scene.add(mesh, shadow);
    flying.push({ mesh, shadow, active: false });
  }

  // 手里的球（挂在相机上）
  const handBall = makeBall('regular');
  handBall.visible = false;
  camera.add(handBall);

  // 球架
  const racksGroup = new THREE.Group();
  scene.add(racksGroup);
  let rackBalls = []; // [spotIndex][ballIndex] => mesh
  const rackMat = new THREE.MeshStandardMaterial({ color: 0xc9ced8, roughness: 0.3, metalness: 0.85 });
  const rackDark = new THREE.MeshStandardMaterial({ color: 0x1b1f2a, roughness: 0.6, metalness: 0.4 });

  function frameFor(spot) {
    const p = spotPosition(spot);
    const len = Math.hypot(p.x, p.z) || 1;
    const f = { x: -p.x / len, z: -p.z / len };
    const r = { x: -f.z, z: f.x };
    return { p, f, r };
  }

  function setRacks(spots) {
    while (racksGroup.children.length) racksGroup.remove(racksGroup.children[0]);
    rackBalls = [];
    spots.forEach((spot, si) => {
      const { p, f, r } = frameFor(spot);
      const g = new THREE.Group();
      const balls = [];
      if (spot.kind === 'rack') {
        const cx = p.x + r.x * 0.62 + f.x * 0.05;
        const cz = p.z + r.z * 0.62 + f.z * 0.05;
        g.position.set(cx, 0, cz);
        g.rotation.y = Math.atan2(f.x, f.z);
        // 斜放的球架：靠近球员的一端低
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.45), rackMat);
        railL.position.set(-0.1, 0.78, 0.15);
        railL.rotation.x = 0.09;
        const railR = railL.clone();
        railR.position.x = 0.1;
        g.add(railL, railR);
        [-0.48, 0.78].forEach((z) => {
          [-0.12, 0.12].forEach((x) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.8, 0.035), rackDark);
            leg.position.set(x, 0.4, z);
            g.add(leg);
          });
        });
        if (spot.moneyRack) {
          const tag = new THREE.Mesh(
            new THREE.BoxGeometry(0.3, 0.12, 0.02),
            new THREE.MeshBasicMaterial({ color: 0xffd23f }),
          );
          tag.position.set(0, 0.62, -0.5);
          g.add(tag);
        }
        spot.balls.forEach((ball, bi) => {
          const m = makeBall(ball.type);
          // 第一个球在靠近球员的一端（-z 是朝篮筐方向）
          const z = 0.62 - bi * 0.25;
          m.position.set(0, 0.78 + BALL_R * 0.8 + (0.62 - z) * 0.09, z);
          m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
          g.add(m);
          balls.push(m);
        });
      } else {
        // 超远球：单独的展台
        const cx = p.x + r.x * 0.55;
        const cz = p.z + r.z * 0.55;
        g.position.set(cx, 0, cz);
        const stand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.22, 0.9, 20),
          new THREE.MeshStandardMaterial({ color: 0x3ad61e, roughness: 0.4, emissive: 0x0d3a06 }),
        );
        stand.position.y = 0.45;
        g.add(stand);
        const m = makeBall('deep');
        m.position.y = 0.9 + BALL_R;
        g.add(m);
        balls.push(m);
      }
      racksGroup.add(g);
      rackBalls.push(balls);
    });
  }

  function takeRackBall(si, bi) {
    const m = rackBalls[si] && rackBalls[si][bi];
    if (m) m.visible = false;
  }

  function resetRackBalls() {
    rackBalls.forEach((arr) => arr.forEach((m) => {
      m.visible = true;
    }));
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
    slot.fade = 1;
    return slot;
  }

  function placeFlying(slot, p, v, dt, spin = 1) {
    slot.mesh.position.set(p.x, p.y, p.z);
    // 后旋：绕着与速度垂直的水平轴转
    const h = Math.hypot(v.x, v.z);
    if (h > 0.05) {
      const axis = new THREE.Vector3(v.z / h, 0, -v.x / h);
      slot.mesh.rotateOnWorldAxis(axis, -13 * dt * spin);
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

  function kickNet(strength, dirX = 0, dirZ = 0) {
    const u = net.userData;
    u.pullV += strength * 6;
    u.swayVX += dirX * strength;
    u.swayVZ += dirZ * strength;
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
    scene.add(sp);
    flashes.push({ sp, life: 0 });
  }
  let flashBoost = 0;
  function burstFlashes(n = 8) {
    flashBoost = Math.max(flashBoost, n);
  }
  function randomStandPoint() {
    if (Math.random() < 0.55) {
      const row = Math.floor(Math.random() * 14);
      return new THREE.Vector3(-12 + Math.random() * 24, 1.2 + row * 0.55, -6.2 - row * 0.85);
    }
    const side = Math.random() < 0.5 ? -1 : 1;
    const row = Math.floor(Math.random() * 12);
    return new THREE.Vector3(side * (11.2 + row * 0.85), 1.2 + row * 0.55, -4 + Math.random() * 18);
  }

  function update(dt) {
    updateNet(net, Math.min(dt, 1 / 30));
    const rate = 0.6 + flashBoost * 3;
    flashBoost = Math.max(0, flashBoost - dt * 6);
    flashes.forEach((f) => {
      if (f.life > 0) {
        f.life -= dt;
        f.sp.material.opacity = Math.max(0, f.life / 0.12);
      } else if (Math.random() < rate * dt * 0.25) {
        f.sp.position.copy(randomStandPoint());
        f.life = 0.12;
      } else {
        f.sp.material.opacity = 0;
      }
    });
  }

  function resize(w, h) {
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
    launch, placeFlying, release, kickNet, burstFlashes,
    update, resize, render, frameFor,
  };
}
