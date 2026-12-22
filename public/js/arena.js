// 球馆：看台和观众、LED 广告带、场边摄影师、顶棚灯、端区大屏、地板反光用的环境贴图。
// 广告牌上的品牌全是虚构的，图案都是代码画的。
// 为了手机流畅：观众用 InstancedMesh（一个网格画上千人），跳动放在顶点着色器里；
// 远处的上层看台只是一张画满彩点的贴图；滚动广告只改贴图偏移，不重画。
import * as THREE from '../vendor/three.module.min.js';

// Three submits each BoxGeometry face separately for material arrays, even
// when most faces share a material. Reorder only the indices so each material
// submits once. Face normals, UVs, and winding are unchanged.
export function boxByMaterial(w, h, d, faces) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const source = geometry.index.array;
  const combined = new source.constructor(source.length);
  const buckets = new Map();
  for (const group of geometry.groups) {
    const material = faces[group.materialIndex];
    if (!buckets.has(material)) buckets.set(material, []);
    buckets.get(material).push(group);
  }
  geometry.clearGroups();
  let offset = 0;
  const materials = [];
  for (const [material, groups] of buckets) {
    const start = offset;
    for (const group of groups) {
      combined.set(source.subarray(group.start, group.start + group.count), offset);
      offset += group.count;
    }
    geometry.addGroup(start, offset - start, materials.length);
    materials.push(material);
  }
  geometry.setIndex(new THREE.BufferAttribute(combined, 1));
  return new THREE.Mesh(geometry, materials);
}

// Bake the static single-material meshes that are direct children of `group`
// into one mesh per material (positions/normals/uvs pre-transformed into the
// group's space). The group itself keeps its own transform, so shaking a
// group still moves everything in it; a shared material (e.g. an LED colour
// that flashes) still drives every merged part.
export function mergeChildren(group) {
  const buckets = new Map();
  for (const child of group.children) {
    if (!child.isMesh || child.isInstancedMesh || child.isSkinnedMesh || Array.isArray(child.material) || child.children.length) continue;
    const g = child.geometry;
    if (!g.index || !g.attributes.position || !g.attributes.normal || !g.attributes.uv) continue;
    if (!buckets.has(child.material)) buckets.set(child.material, []);
    buckets.get(child.material).push(child);
  }
  for (const [material, meshes] of buckets) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((m) => {
      m.updateMatrix();
      return m.geometry.clone().applyMatrix4(m.matrix);
    });
    const vertices = parts.reduce((n, p) => n + p.attributes.position.count, 0);
    const indices = parts.reduce((n, p) => n + p.index.count, 0);
    const pos = new Float32Array(vertices * 3);
    const nor = new Float32Array(vertices * 3);
    const uv = new Float32Array(vertices * 2);
    const idx = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    let v = 0;
    let i = 0;
    for (const p of parts) {
      pos.set(p.attributes.position.array, v * 3);
      nor.set(p.attributes.normal.array, v * 3);
      uv.set(p.attributes.uv.array, v * 2);
      const src = p.index.array;
      for (let k = 0; k < src.length; k += 1) idx[i + k] = src[k] + v;
      v += p.attributes.position.count;
      i += src.length;
      p.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(new THREE.BufferAttribute(idx, 1));
    geometry.computeBoundingSphere();
    const merged = new THREE.Mesh(geometry, material);
    merged.renderOrder = meshes[0].renderOrder;
    meshes.forEach((m) => {
      group.remove(m);
      m.geometry.dispose();
    });
    group.add(merged);
  }
  return group;
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const FONT = '"Arial Black", "Helvetica Neue", Impact, sans-serif';

// ---------- 虚构品牌的广告 ----------
// 每块广告画在 w×h 的区域里
const ADS = [
  (ctx, w, h) => {
    // HOOPSY COLA：红底白字加一道波浪
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = h * 0.06;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * 0.78 + Math.sin(x / (w / 7)) * h * 0.08);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `italic 900 ${h * 0.5}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Hoopsy Cola', w / 2, h * 0.42);
  },
  (ctx, w, h) => {
    // SKYLINE AIR：深蓝渐变，白字 + 金色飞行轨迹
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#061a40');
    g.addColorStop(1, '#0a4d9c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffc94a';
    ctx.lineWidth = h * 0.07;
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.8);
    ctx.quadraticCurveTo(w * 0.18, h * 0.1, w * 0.3, h * 0.35);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${h * 0.42}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SKYLINE AIR', w * 0.34, h * 0.52);
  },
  (ctx, w, h) => {
    // NOVA：紫色渐变的手机品牌
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#3a0ca3');
    g.addColorStop(1, '#f72585');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(w * 0.2, h * 0.5, h * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a0ca3';
    ctx.beginPath();
    ctx.arc(w * 0.22, h * 0.45, h * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${h * 0.5}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('NOVA', w * 0.36, h * 0.52);
    ctx.font = `700 ${h * 0.16}px ${FONT}`;
    ctx.fillText('ULTRA 9', w * 0.37, h * 0.85);
  },
  (ctx, w, h) => {
    // RIMSHOT ENERGY：黑底荧光绿
    ctx.fillStyle = '#0b0b0b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7cff2e';
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.12);
    ctx.lineTo(w * 0.06, h * 0.56);
    ctx.lineTo(w * 0.12, h * 0.56);
    ctx.lineTo(w * 0.08, h * 0.9);
    ctx.lineTo(w * 0.2, h * 0.4);
    ctx.lineTo(w * 0.14, h * 0.4);
    ctx.lineTo(w * 0.19, h * 0.12);
    ctx.fill();
    ctx.font = `italic 900 ${h * 0.44}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('RIMSHOT', w * 0.25, h * 0.42);
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${h * 0.18}px ${FONT}`;
    ctx.fillText('ENERGY DRINK', w * 0.26, h * 0.8);
  },
  (ctx, w, h) => {
    // SWISH BANK：海军蓝 + 金色
    ctx.fillStyle = '#0c1f3f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = h * 0.05;
    ctx.strokeRect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8);
    ctx.fillStyle = '#d4a017';
    ctx.font = `900 ${h * 0.44}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SWISH BANK', w / 2, h * 0.53);
  },
  (ctx, w, h) => {
    // 赛事口号
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#ff7a00');
    g.addColorStop(1, '#ffd23f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#10204a';
    ctx.font = `900 ${h * 0.46}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('3-POINT CONTEST', w / 2, h * 0.53);
  },
  (ctx, w, h) => {
    // CLUTCH 手表
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = h * 0.06;
    ctx.beginPath();
    ctx.arc(w * 0.16, h * 0.5, h * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.5);
    ctx.lineTo(w * 0.16, h * 0.28);
    ctx.moveTo(w * 0.16, h * 0.5);
    ctx.lineTo(w * 0.22, h * 0.56);
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.font = `900 ${h * 0.46}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLUTCH', w * 0.3, h * 0.47);
    ctx.font = `700 ${h * 0.15}px ${FONT}`;
    ctx.fillText('WATCHES · SINCE 1987', w * 0.31, h * 0.82);
  },
];

// 一条连续滚动的 LED 广告带：n 块广告首尾相接，贴图横向重复
// 每块广告按 512 宽来画，但横向压到 448 像素：9 块一共 4032 像素，不超过部分手机 4096 的贴图上限
// （超了 three 会在主线程重新缩放一遍）。贴图本来就是横向拉伸贴上去的，看起来和原来一样。
function ledStrip(order, segW = 512, h = 96) {
  const px = 448;
  const tex = canvasTex(px * order.length, h, (ctx) => {
    order.forEach((idx, i) => {
      ctx.save();
      ctx.translate(i * px, 0);
      ctx.beginPath();
      ctx.rect(0, 0, px, h);
      ctx.clip();
      ctx.scale(px / segW, 1);
      ADS[idx % ADS.length](ctx, segW, h);
      ctx.restore();
    });
    // LED 像素网格
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, px * order.length, 1);
    for (let x = 0; x < px * order.length; x += 4) ctx.fillRect(x, 0, 1, h);
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// 远处看台上的人群：深色底上撒满彩色小点
function crowdDotsTexture() {
  return canvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0a1024';
    ctx.fillRect(0, 0, w, h);
    const r = rng(11);
    const cols = ['#e63946', '#f1faee', '#a8dadc', '#457b9d', '#ffb703', '#fb8500', '#2a9d8f', '#9b5de5', '#f15bb5', '#d9d9d9', '#3d5a80'];
    for (let row = 0; row < 32; row += 1) {
      const y = row * 8 + 3;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, y + 4, w, 2);
      for (let x = 0; x < w; x += 5) {
        if (r() < 0.12) continue;
        ctx.fillStyle = cols[Math.floor(r() * cols.length)];
        ctx.globalAlpha = 0.35 + r() * 0.4;
        ctx.fillRect(x + r() * 2, y, 3, 4);
        ctx.fillStyle = '#e0b48c';
        ctx.fillRect(x + r() * 2 + 0.5, y - 2, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  });
}

// 地板反光用的环境贴图：天花板上一排排灯、看台上的 LED 广告带
function arenaEnvMap() {
  const S = 128;
  const side = (ledColor) => {
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#05070e';
    ctx.fillRect(0, 0, S, S);
    // 看台（暗）+ LED 带（亮）
    ctx.fillStyle = '#0e1630';
    ctx.fillRect(0, S * 0.36, S, S * 0.22);
    ctx.fillStyle = ledColor;
    ctx.fillRect(0, S * 0.5, S, S * 0.05);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.7;
    for (let x = 6; x < S; x += 22) ctx.fillRect(x, S * 0.1, 8, 3);
    ctx.globalAlpha = 1;
    return c;
  };
  const top = document.createElement('canvas');
  top.width = S;
  top.height = S;
  const t = top.getContext('2d');
  t.fillStyle = '#04060c';
  t.fillRect(0, 0, S, S);
  // 球场正上方的灯阵
  const g = t.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S * 0.5);
  g.addColorStop(0, 'rgba(255,248,230,0.35)');
  g.addColorStop(1, 'rgba(255,248,230,0)');
  t.fillStyle = g;
  t.fillRect(0, 0, S, S);
  t.fillStyle = '#fffaf0';
  for (let i = 0; i < 4; i += 1) for (let j = 0; j < 5; j += 1) t.fillRect(24 + i * 24, 18 + j * 22, 10, 4);
  const bottom = document.createElement('canvas');
  bottom.width = S;
  bottom.height = S;
  const b = bottom.getContext('2d');
  b.fillStyle = '#1a120a';
  b.fillRect(0, 0, S, S);
  const cube = new THREE.CubeTexture([side('#ff6a2a'), side('#2a8bff'), top, bottom, side('#ffd23f'), side('#e33a4c')]);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
}

// 端区大屏和篮板上方计时器的贴图（只在内容变化时重画）
function screenCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { c, ctx: c.getContext('2d'), tex };
}

// 观众：身体用方块、头用低面数的球，跳动写在顶点着色器里（cheer 越大跳得越高）
function crowdMaterial(color, uniforms, twoTone = false) {
  const m = new THREE.MeshLambertMaterial({ color });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uCheer = uniforms.uCheer;
    shader.uniforms.uBeat = uniforms.uBeat;
    let vs = shader.vertexShader;
    if (twoTone) {
      // 身体和头合成一个网格：头部顶点（aHead=1）用每个人自己的肤色 aSkin，身体用衣服颜色
      vs = vs
        .replace('#include <common>', '#include <common>\nattribute float aHead;\nattribute vec3 aSkin;')
        .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          // aHead：0 衣服，1 脸，2 头发。大约五分之一的人戴和球衣同色的帽子
          float who = fract(instanceMatrix[3].x * 3.17 + instanceMatrix[3].z * 5.73);
          vec3 hair = who > 0.8 ? vColor.xyz * 1.5 : aSkin * mix(0.08, 0.4, who * who);
          vColor.xyz = mix(mix(vColor.xyz, aSkin, min(aHead, 1.0)), hair, clamp(aHead - 1.0, 0.0, 1.0));
        #endif`);
    }
    shader.vertexShader = vs
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uCheer;\nuniform float uBeat;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 1.73 + instanceMatrix[3].z * 2.31;
          float sp = 2.2 + fract(ph * 0.37) * 2.0;
          float amp = 0.012 + uCheer * (0.06 + fract(ph * 0.71) * 0.16);
          float jump = max(0.0, sin(uTime * sp + ph + uBeat));
          transformed.y += amp * jump * jump / max(0.001, length(instanceMatrix[1].xyz));
        #endif`,
      );
  };
  m.customProgramCacheKey = () => `crowd-${color}-${twoTone}`;
  return m;
}

// 观众和摄影师的头：下巴窄、额头宽、圆顶，11 个顶点 15 个三角形
export function crowdHead() {
  const pos = [];
  const nor = [];
  const v = new THREE.Vector3();
  const add = (x, y, z, ny) => {
    pos.push(x, y, z);
    v.set(x, ny, z).normalize();
    nor.push(v.x, v.y, v.z);
  };
  [[0.6, 0.074, -0.02], [0.735, 0.1, 0.05]].forEach(([y, r, ny]) => {
    for (let i = 0; i < 5; i += 1) {
      const a = ((i + 0.5) / 5) * Math.PI * 2;
      add(Math.sin(a) * r, y, Math.cos(a) * r, ny);
    }
  });
  add(0, 0.795, 0, 1);
  const idx = [];
  for (let i = 0; i < 5; i += 1) {
    const n = (i + 1) % 5;
    idx.push(i, n, 5 + i, n, 5 + n, 5 + i, 5 + i, 5 + n, 10);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// 看台座位的排列：底线后方和两侧，同一套坐标给观众、闪光灯用
function standRows() {
  const seats = [];
  // 场边两排（底线后方，摄影师和 LED 板后面）
  for (let row = 0; row < 2; row += 1) {
    const z = -6.9 - row * 0.7;
    for (let x = -10.5; x <= 10.5; x += 0.62) if (Math.abs(x) > 1.1) seats.push([x, 0, z, 0, true]);
  }
  // 下层看台
  for (let row = 0; row < 15; row += 1) {
    const z = -8.6 - row * 0.82;
    const y = 0.75 + row * 0.47;
    for (let x = -14.5; x <= 14.5; x += 0.56) seats.push([x + (row % 2) * 0.28, y, z, 0]);
  }
  [-1, 1].forEach((side) => {
    // 场边座位
    for (let z = -4.5; z <= 14; z += 0.62) seats.push([side * 10.4, 0, z, side, true]);
    for (let row = 0; row < 13; row += 1) {
      const x = side * (12.0 + row * 0.82);
      const y = 0.75 + row * 0.47;
      for (let z = -7.5; z <= 16; z += 0.56) seats.push([x, y, z + (row % 2) * 0.28, side]);
    }
  });
  return seats;
}

export function buildArena(scene, renderer) {
  const uniforms = { uTime: { value: 0 }, uCheer: { value: 0 }, uBeat: { value: 0 } };
  const r = rng(5);
  const seats = standRows();
  const tmpV = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);

  // ---- 看台台阶 ----
  // 台阶刷成座椅的暗红：观众之间的缝隙看起来就是一排排红色座椅
  const standMat = new THREE.MeshLambertMaterial({ color: 0x4a0f1c });
  const stepGeo = new THREE.BoxGeometry(1, 1, 1);
  const steps = [];
  for (let row = 0; row < 15; row += 1) steps.push([0, 0.75 + row * 0.47 - 0.6, -8.6 - row * 0.82, 31, 0.47 * row + 0.4, 0.82]);
  [-1, 1].forEach((side) => {
    for (let row = 0; row < 13; row += 1) steps.push([side * (12.0 + row * 0.82), 0.75 + row * 0.47 - 0.6, 4.2, 0.82, 0.47 * row + 0.4, 24]);
  });
  const stepMesh = new THREE.InstancedMesh(stepGeo, standMat, steps.length);
  steps.forEach((s, i) => {
    tmpM.compose(tmpV.set(s[0], s[1] - (s[4] - 0.4) / 2 + 0.2, s[2]), tmpQ.identity(), tmpS.set(s[3], s[4], s[5]));
    stepMesh.setMatrixAt(i, tmpM);
  });
  scene.add(stepMesh);

  // ---- 观众（约 92% 上座率）和空座位 ----
  // 坐了人的座位被人挡住，只给空位画椅背（一个面），省下两千个实例
  const fans = [];
  const empty = [];
  seats.forEach((s) => (r() < 0.92 ? fans : empty).push(s));
  const seatGeo = new THREE.PlaneGeometry(0.46, 0.42);
  const seatMesh = new THREE.InstancedMesh(seatGeo, new THREE.MeshLambertMaterial({ color: 0x8a1628 }), empty.length);
  empty.forEach((s, i) => {
    tmpQ.setFromAxisAngle(up, s[3] ? (-s[3] * Math.PI) / 2 : 0);
    const back = s[3] ? [s[3] * 0.24, 0] : [0, -0.24];
    tmpM.compose(tmpV.set(s[0] + back[0], s[1] + 0.45, s[2] + back[1]), tmpQ, tmpS.set(1, 1, 1));
    seatMesh.setMatrixAt(i, tmpM);
  });
  scene.add(seatMesh);
  // 身体是五棱台（肩宽腰窄，不封口，从正面看不出来），头是上宽下窄的五棱柱加一个圆顶；
  // 两者合成一个网格，一次画完。以前的头是八面体，顶上一个尖，远看像一排铅笔
  const bodyGeo = new THREE.CylinderGeometry(0.2, 0.15, 0.56, 5, 1, true);
  bodyGeo.rotateY(Math.PI / 5);
  bodyGeo.scale(1, 1, 0.7);
  bodyGeo.translate(0, 0.28, 0);
  const headGeo = crowdHead();
  const fanGeo = (() => {
    // 每名观众 23 个顶点、25 个三角形；头部前后共用顶点，法线朝外，看起来是圆的。
    const pos = Array.from(bodyGeo.attributes.position.array);
    const nor = Array.from(bodyGeo.attributes.normal.array);
    const idx = Array.from(bodyGeo.index.array);
    const isHead = new Array(pos.length / 3).fill(0);
    const first = pos.length / 3;
    pos.push(...headGeo.attributes.position.array);
    nor.push(...headGeo.attributes.normal.array);
    // 下巴一圈是脸，额头一圈开始过渡到头发，头顶全是头发
    for (let i = 0; i < 11; i += 1) isHead.push(i < 5 ? 1 : i < 10 ? 1.55 : 2);
    for (const i of headGeo.index.array) idx.push(first + i);
    const out = new THREE.BufferGeometry();
    out.setIndex(idx);
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('aHead', new THREE.Float32BufferAttribute(isHead, 1));
    return out;
  })();
  // One mesh per stand section (3 behind the baseline, 4 down each side) so
  // the renderer can still skip sections off camera without paying ~30 draw
  // calls for 7 m tiles. Keep the original fan order for RNG (colors, scale
  // and flashes stay identical).
  const tileKey = (s) => (s[3]
    ? `${s[3]}:${Math.max(0, Math.min(3, Math.floor((s[2] + 8) / 6.2)))}`
    : `b:${Math.max(0, Math.min(2, Math.floor((s[0] + 15) / 10)))}`);
  const tiles = new Map();
  for (const seat of fans) {
    const key = tileKey(seat);
    tiles.set(key, (tiles.get(key) || 0) + 1);
  }
  const fanMat = crowdMaterial(0x9a9a9a, uniforms, true);
  for (const [key, count] of tiles) {
    // Static vertex attributes are shared. Skin colors and matrices are per tile.
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(fanGeo.index);
    for (const [name, attribute] of Object.entries(fanGeo.attributes)) geometry.setAttribute(name, attribute);
    const skins = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    geometry.setAttribute('aSkin', skins);
    tiles.set(key, {mesh: new THREE.InstancedMesh(geometry, fanMat, count), skins, next: 0});
  }
  const shirt = ['#c8102e', '#f4f4f4', '#1d428a', '#fdb927', '#552583', '#007a33', '#ce1141', '#0e2240', '#f58426', '#00788c', '#222222', '#98002e', '#5a2d81', '#e56020'];
  const skin = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0673c'];
  const col = new THREE.Color();
  fans.forEach((s) => {
    const tile = tiles.get(tileKey(s));
    const i = tile.next++;
    const sc = 0.88 + r() * 0.24;
    tmpQ.setFromAxisAngle(up, s[3] ? (-s[3] * Math.PI) / 2 : 0);
    tmpM.compose(tmpV.set(s[0] + (r() - 0.5) * 0.05, s[1] + 0.2, s[2]), tmpQ, tmpS.set(sc, sc, sc));
    tile.mesh.setMatrixAt(i, tmpM);
    // 越往后越暗
    const dim = Math.max(0.35, 1 - Math.max(0, -s[2] - 7) * 0.035 - Math.max(0, Math.abs(s[0]) - 11) * 0.035);
    col.set(shirt[Math.floor(r() * shirt.length)]).multiplyScalar((0.45 + r() * 0.3) * dim);
    tile.mesh.setColorAt(i, col);
    // 肤色是线性空间的值，直接写进实例属性
    col.set(skin[Math.floor(r() * skin.length)]).multiplyScalar((0.55 + r() * 0.25) * dim);
    tile.skins.setXYZ(i, col.r, col.g, col.b);
  });
  for (const {mesh} of tiles.values()) {
    // 长条形看台用包围球会多绘制侧后方整片观众。固定世界坐标包围盒只算一次。
    mesh.computeBoundingBox();
    mesh.boundingBox.max.y += 0.25;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  // ---- 下层看台顶上的 LED 环形广告带 ----
  const ribbonTex = ledStrip([0, 5, 1, 3, 5, 2, 4, 5, 6], 512, 64);
  ribbonTex.repeat.set(2, 1);
  const ribbonMat = new THREE.MeshBasicMaterial({ map: ribbonTex });
  const ribbonBack = new THREE.Mesh(new THREE.PlaneGeometry(31, 0.8), ribbonMat);
  ribbonBack.position.set(0, 7.85, -21.0);
  scene.add(ribbonBack);
  const sideRibbonTex = ribbonTex.clone();
  sideRibbonTex.repeat.set(1.6, 1);
  const sideRibbonMat = new THREE.MeshBasicMaterial({ map: sideRibbonTex });
  [-1, 1].forEach((side) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.8), sideRibbonMat);
    m.position.set(side * 22.6, 7.1, 4.2);
    m.rotation.y = (-side * Math.PI) / 2;
    scene.add(m);
  });

  // ---- 上层看台：斜面 + 彩点人群贴图 ----
  const dots = crowdDotsTexture();
  dots.wrapS = THREE.RepeatWrapping;
  dots.wrapT = THREE.RepeatWrapping;
  dots.repeat.set(4, 2);
  const upperMat = new THREE.MeshBasicMaterial({ map: dots, color: 0x4a5370 });
  const upper = new THREE.Group();
  const upperBack = new THREE.Mesh(new THREE.PlaneGeometry(44, 13), upperMat);
  upperBack.position.set(0, 13.4, -25.6);
  upperBack.rotation.x = -0.62;
  upper.add(upperBack);
  [-1, 1].forEach((side) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(34, 13), upperMat);
    m.position.set(side * 27.2, 12.8, 4);
    m.rotation.order = 'YXZ';
    m.rotation.y = (-side * Math.PI) / 2;
    m.rotation.x = -0.62;
    upper.add(m);
  });
  scene.add(mergeChildren(upper));

  // ---- 端区大屏（篮筐后面高处） ----
  const big = screenCanvas(512, 256);
  const bigScreen = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: big.tex, fog: false }));
  bigScreen.position.set(0, 15.8, -22.4);
  bigScreen.rotation.x = 0.16;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(9.4, 4.9, 0.3), new THREE.MeshLambertMaterial({ color: 0x050608 }));
  frame.position.set(0, 15.8, -22.6);
  frame.rotation.x = 0.16;
  scene.add(frame, bigScreen);
  let bigKey = '';
  function drawBig(title, line2, line3) {
    const key = `${title}|${line2}|${line3}`;
    if (key === bigKey) return;
    bigKey = key;
    const { ctx, c, tex } = big;
    const g = ctx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, '#0a1d4d');
    g.addColorStop(1, '#03091c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(0, 0, c.width, 8);
    ctx.fillRect(0, c.height - 8, c.width, 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = `900 50px ${FONT}`;
    ctx.fillText(title, c.width / 2, 70);
    ctx.fillStyle = '#ffd23f';
    ctx.font = `900 76px ${FONT}`;
    ctx.fillText(line2, c.width / 2, 150);
    ctx.fillStyle = '#9fb3e0';
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(line3, c.width / 2, 214);
    tex.needsUpdate = true;
  }
  drawBig('3-POINT CONTEST', 'SHOOT', 'ALL-STAR SATURDAY NIGHT');

  // ---- 顶棚：灯架和灯 ----
  const truss = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.3, 0.3), new THREE.MeshLambertMaterial({ color: 0x14161c }), 6);
  for (let i = 0; i < 6; i += 1) {
    tmpM.compose(tmpV.set(0, 19.5, -12 + i * 6), tmpQ.identity(), tmpS.set(34, 1, 1));
    truss.setMatrixAt(i, tmpM);
  }
  scene.add(truss);
  const glowTex = canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,246,225,0.85)');
    g.addColorStop(0.5, 'rgba(255,236,200,0.18)');
    g.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  const lampPos = [];
  for (let i = 0; i < 6; i += 1) for (let x = -12; x <= 12; x += 3) lampPos.push(x, 19.2, -12 + i * 6);
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
  const lamps = new THREE.Points(
    lampGeo,
    new THREE.PointsMaterial({ map: glowTex, size: 2.4, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
  );
  scene.add(lamps);

  // ---- 底线后的场边 LED 广告板（最显眼的一块） ----
  const courtTex = ledStrip([5, 0, 2, 5, 4, 1, 5, 3, 6], 512, 96);
  courtTex.repeat.set(2.4, 1);
  const ledFront = new THREE.MeshBasicMaterial({ map: courtTex });
  const ledBody = new THREE.MeshLambertMaterial({ color: 0x0a0c12 });
  const baseLed = boxByMaterial(21, 0.9, 0.3, [ledBody, ledBody, ledBody, ledBody, ledFront, ledBody]);
  baseLed.position.set(0, 0.45, -6.15);
  scene.add(baseLed);
  // 两侧边线外的场边广告板
  const sideTex = courtTex.clone();
  sideTex.repeat.set(1.8, 1);
  const sideFront = new THREE.MeshBasicMaterial({ map: sideTex });
  [-1, 1].forEach((side) => {
    const m = boxByMaterial(17, 0.8, 0.25, [ledBody, ledBody, ledBody, ledBody, sideFront, ledBody]);
    m.position.set(side * 9.7, 0.4, 5.5);
    m.rotation.y = (-side * Math.PI) / 2;
    scene.add(m);
  });

  // ---- 记分台（左侧边线外） ----
  const table = boxByMaterial(6, 0.8, 0.7,
    [ledBody, ledBody, new THREE.MeshLambertMaterial({ color: 0x1a1f2b }), ledBody, sideFront, ledBody],
  );
  table.position.set(-8.95, 0.4, 12.2);
  table.rotation.y = Math.PI / 2;
  scene.add(table);

  // ---- 篮下的摄影师 ----
  const phot = [];
  [-1, 1].forEach((side) => {
    for (let x = 2.0; x <= 6.2; x += 1.4) phot.push([side * x + (r() - 0.5) * 0.3, -3.7 - r() * 0.3]);
  });
  // 坐在地上的摄影师：矮一些
  const photGeo = new THREE.CylinderGeometry(0.19, 0.24, 0.5, 6);
  const photBody = new THREE.InstancedMesh(photGeo, new THREE.MeshLambertMaterial({ color: 0x2a2f3a }), phot.length);
  const photCam = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.13, 0.32), new THREE.MeshLambertMaterial({ color: 0x050505 }), phot.length);
  const photHead = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), phot.length);
  phot.forEach((p, i) => {
    tmpM.compose(tmpV.set(p[0], 0.25, p[1]), tmpQ.setFromAxisAngle(up, (r() - 0.5) * 0.5), tmpS.set(1, 1, 1));
    photBody.setMatrixAt(i, tmpM);
    tmpM.compose(tmpV.set(p[0], 0.62, p[1] + 0.2), tmpQ, tmpS.set(1, 1, 1));
    photCam.setMatrixAt(i, tmpM);
    tmpM.compose(tmpV.set(p[0], -0.14, p[1]), tmpQ, tmpS.set(1, 1, 1));
    photHead.setMatrixAt(i, tmpM);
    col.set(skin[Math.floor(r() * skin.length)]).multiplyScalar(0.8);
    photHead.setColorAt(i, col);
  });
  scene.add(photBody, photCam, photHead);

  // ---- 球馆墙面（最外圈，很暗） ----
  const wallMat = new THREE.MeshBasicMaterial({ color: 0x03050b, fog: false });
  const shell = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(70, 30), wallMat);
  wall.position.set(0, 15, -31);
  shell.add(wall);
  [-1, 1].forEach((side) => {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(70, 30), wallMat);
    sw.position.set(side * 32, 15, 6);
    sw.rotation.y = (-side * Math.PI) / 2;
    shell.add(sw);
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), wallMat);
  ceiling.position.set(0, 21, 4);
  ceiling.rotation.x = Math.PI / 2;
  shell.add(ceiling);
  scene.add(mergeChildren(shell));

  // 闪光灯随机出现在有人的位置
  function standPoint(v) {
    const s = fans[Math.floor(Math.random() * fans.length)];
    return v.set(s[0], s[1] + 1.0, s[2]);
  }

  let cheer = 0;
  let cheerTarget = 0;
  let t = 0;
  function update(dt, view) {
    for (const {mesh} of tiles.values()) mesh.visible = view.intersectsBox(mesh.boundingBox);
    t += dt;
    uniforms.uTime.value = t;
    cheer += (cheerTarget - cheer) * (1 - Math.exp(-dt * (cheerTarget > cheer ? 6 : 1.2)));
    cheerTarget = Math.max(0, cheerTarget - dt * 0.45);
    uniforms.uCheer.value = cheer;
    // 累积相位，避免比赛越久，每次欢呼时观众跳得越快。
    uniforms.uBeat.value = (uniforms.uBeat.value + dt * cheer * 4) % (2 * Math.PI);
    // LED 广告带缓慢滚动
    ribbonTex.offset.x = (t * 0.012) % 1;
    sideRibbonTex.offset.x = (t * 0.012) % 1;
    courtTex.offset.x = (t * 0.02) % 1;
    sideTex.offset.x = (t * 0.02) % 1;
  }

  return {
    envMap: arenaEnvMap(),
    update,
    standPoint,
    setCheer(v) {
      cheerTarget = Math.max(cheerTarget, v);
    },
    drawBig,
    textures: [ribbonTex, courtTex, dots, glowTex, big.tex],
  };
}

// 篮板上方的计时器（NBA 的进攻计时器位置），这里显示本轮剩余时间
export function shotClock() {
  const sc = screenCanvas(256, 96);
  let key = null;
  function draw(text, red = true) {
    if (text === key) return;
    key = text;
    const { ctx, c, tex } = sc;
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 76px "Courier New", ${FONT}`;
    // 没点亮的数码管
    ctx.fillStyle = 'rgba(255,40,30,0.08)';
    ctx.fillText('88.8', c.width / 2, c.height / 2 + 4);
    // 最后 10 秒每 0.1 秒重画一次：发光用两层半透明描边代替 shadowBlur（模糊在手机 CPU 上贵得多）
    const glow = red ? '255,42,31' : '255,210,63';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(${glow},0.12)`;
    ctx.lineWidth = 14;
    ctx.strokeText(text, c.width / 2, c.height / 2 + 4);
    ctx.strokeStyle = `rgba(${glow},0.22)`;
    ctx.lineWidth = 6;
    ctx.strokeText(text, c.width / 2, c.height / 2 + 4);
    ctx.fillStyle = `rgb(${glow})`;
    ctx.fillText(text, c.width / 2, c.height / 2 + 4);
    tex.needsUpdate = true;
  }
  draw('');
  return { tex: sc.tex, draw };
}
