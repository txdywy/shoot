// 第一人称双手：惯用手托球和出手，另一只手扶球，然后放下。
// 手臂用两段骨骼的 IK：肩膀在画面下方角落，手腕跟着球走，手肘自然弯曲。
// 每位球员的出手点、手肘外张、随球停留时间不同；肤色、纹身、护腕、护臂也不同（只用球队配色，不用队标）。
// 全部挂在相机上，坐标是相机空间（x 右、y 上、-z 前）。
import * as THREE from '../vendor/three.module.min.js';

// 保留球和胶囊体的顶点索引，手指相邻三角形共用位置和法线。
function merge(geos) {
  const n = geos.reduce((a, g) => a + g.attributes.position.count, 0);
  const index = [];
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  geos.forEach((g) => {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    for (const i of g.index.array) index.push(i + o);
    o += g.attributes.position.count;
  });
  const out = new THREE.BufferGeometry();
  out.setIndex(index);
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// 手：手指沿 +Y，掌心朝 +Z，宽度沿 X，原点在手腕；单位是球的半径
function handGeometry() {
  const g = [];
  // 手掌：压扁的球，边缘圆润
  const palm = new THREE.SphereGeometry(1, 12, 8);
  palm.scale(0.435, 0.46, 0.184);
  palm.translate(0, 0.44, 0);
  g.push(palm);
  // 手腕到手掌的过渡
  const heel = new THREE.SphereGeometry(1, 10, 6);
  heel.scale(0.308, 0.255, 0.166);
  heel.translate(0, 0.10, 0);
  g.push(heel);
  // 手腕关节：和前臂末端一样粗的球，手掌怎么折都盖住前臂的切口
  g.push(new THREE.SphereGeometry(0.302, 12, 8));
  // 四根手指，两节，微微弯向掌心（托着球）；指尖是圆的
  const fx = [-0.29, -0.10, 0.10, 0.29];
  const fl = [0.41, 0.54, 0.57, 0.50];
  const fr = [0.084, 0.096, 0.096, 0.089];
  fx.forEach((x, i) => {
    const l1 = fl[i] * 0.55;
    const l2 = fl[i] * 0.5;
    const a = new THREE.CapsuleGeometry(fr[i], l1, 2, 6);
    a.translate(0, l1 / 2, 0);
    a.rotateX(-0.25);
    a.translate(x * 1.05, 0.82, 0.01);
    g.push(a);
    const b = new THREE.CapsuleGeometry(fr[i] * 0.92, l2, 2, 6);
    b.translate(0, l2 / 2, 0);
    b.rotateX(-0.6);
    b.translate(x * 1.08, 0.82 + Math.cos(0.25) * l1, 0.01 + Math.sin(0.25) * l1);
    g.push(b);
  });
  // 大拇指：根部肉垫 + 两节
  const pad = new THREE.SphereGeometry(1, 10, 8);
  pad.scale(0.172, 0.25, 0.15);
  pad.rotateZ(0.5);
  pad.translate(-0.3, 0.3, 0.05);
  g.push(pad);
  const t = new THREE.CapsuleGeometry(0.113, 0.335, 3, 8);
  t.translate(0, 0.1675, 0);
  t.rotateZ(0.85);
  t.rotateY(-0.5);
  t.translate(-0.38, 0.3, 0.08);
  g.push(t);
  return merge(g);
}

function mirroredHand(right) {
  const geo = right.clone().scale(-1, 1, 1);
  const idx = geo.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const b = idx[i + 1];
    idx[i + 1] = idx[i + 2];
    idx[i + 2] = b;
  }
  return geo;
}

// 皮肤着色：场馆灯很亮，直接按朗伯反射画会发白，看着像木头。这里压低一点亮度，
// 暗面偏暖红（光在皮肤里散开），再加一层很薄的汗光。只改片元着色，不多画一次。
// 护臂和皮肤共用网格，uSkin 为 0 时按布料原样显示。
function skinShade(material) {
  const uSkin = { value: 1 };
  material.userData.uSkin = uSkin;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSkin = uSkin;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSkin;')
      .replace('#include <opaque_fragment>', `
        vec3 skinBase = max(diffuseColor.rgb, vec3(0.004));
        float skinLit = dot(outgoingLight / skinBase, vec3(0.2126, 0.7152, 0.0722));
        vec3 skinTone = mix(vec3(1.14, 0.84, 0.76), vec3(1.0, 0.98, 0.95), smoothstep(0.3, 1.1, skinLit));
        vec3 toEye = normalize(vViewPosition);
        vec3 lamp = normalize((viewMatrix * vec4(0.12, 0.92, 0.36, 0.0)).xyz);
        float sweat = pow(saturate(dot(normal, normalize(toEye + lamp))), 24.0) * 0.10
          + pow(1.0 - saturate(dot(normal, toEye)), 4.0) * 0.07;
        vec3 skinOut = skinBase * skinTone * skinLit * 0.68 + sweat * vec3(1.0, 0.92, 0.84);
        outgoingLight = mix(outgoingLight, skinOut, uSkin);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'skin-1';
  return material;
}

// 纵向截面从近端到远端。用真正的轮廓塑造圆润的肌腹和手腕，
// 不用突出的肘部球体去连接两根直管。
const UPPER_PROFILE = [
  [0.94, -0.51], [1, -0.37], [0.99, -0.23], [0.93, -0.08],
  [0.84, 0.13], [0.77, 0.31], [0.72, 0.47], [0.66, 0.55],
];
const FORE_PROFILE = [
  [0.67, -0.55], [0.75, -0.43], [0.85, -0.26], [0.82, -0.12],
  [0.70, 0.07], [0.58, 0.27], [0.49, 0.39], [0.45, 0.51],
];
function armGeometry(profile) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16);
}
function foreRadius(t) {
  const y = t - 0.5;
  for (let i = 1; i < FORE_PROFILE.length; i += 1) {
    const [r1, y1] = FORE_PROFILE[i];
    if (y <= y1) {
      const [r0, y0] = FORE_PROFILE[i - 1];
      return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
    }
  }
  return FORE_PROFILE[FORE_PROFILE.length - 1][0];
}

// 手臂贴图：肤色、纹身（自创的花纹，不照搬真人）、护臂
// u 绕手臂一圈，v 从手肘（下）到手腕（上）
function armTexture(look, kind, side) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Three.js 统一计算手、肘、手臂的光照，避免同一肤色出现硬接缝。
  ctx.fillStyle = look.skin;
  ctx.fillRect(0, 0, 256, 256);
  const ink = 'rgba(25,25,35,0.62)';
  const t = look.tattoo && look.tattoo[side];
  let seed = side === 'right' ? 3 : 9;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const script = (x, y, w, size) => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = size * 0.12;
    ctx.beginPath();
    let px = x;
    ctx.moveTo(px, y);
    while (px < x + w) {
      const step = size * (0.3 + rnd() * 0.4);
      ctx.bezierCurveTo(px + step * 0.3, y - size * (0.4 + rnd() * 0.6), px + step * 0.7, y + size * 0.3, px + step, y);
      px += step;
    }
    ctx.stroke();
  };
  const star = (x, y, rr) => {
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r2 = i % 2 ? rr * 0.42 : rr;
      const an = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(x + Math.cos(an) * r2, y + Math.sin(an) * r2);
    }
    ctx.fill();
  };
  const band = (y, h) => {
    ctx.fillStyle = ink;
    ctx.fillRect(0, y, 256, h * 0.25);
    ctx.fillRect(0, y + h * 0.75, 256, h * 0.25);
    for (let x = 0; x < 256; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.25);
      ctx.lineTo(x + 8, y + h * 0.75);
      ctx.lineTo(x + 16, y + h * 0.25);
      ctx.fill();
    }
  };
  if (kind === 'fore') {
    if (t === 'wrist') script(96, 214, 64, 18);
    if (t === 'forearm' || t === 'sleeve') {
      script(60, 170, 130, 26);
      script(70, 120, 110, 22);
      star(128, 70, 22);
    }
    if (t === 'sleeve') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.arc(40 + rnd() * 180, 30 + rnd() * 200, 10 + rnd() * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else {
    if (t === 'sleeve' || t === 'upper') {
      band(40, 34);
      script(70, 150, 120, 28);
      star(80, 210, 18);
      star(176, 210, 18);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function sleeveTexture(colors) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colors.base;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = colors.accent;
  ctx.fillRect(0, 8, 128, 10);
  ctx.fillRect(0, 238, 128, 10);
  // 针织纹理
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 256; y += 3) ctx.fillRect(0, y, 128, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function bandTexture(colors, team) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colors.base;
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = colors.accent;
  ctx.fillRect(0, 0, 256, 7);
  ctx.fillRect(0, 57, 256, 7);
  ctx.fillStyle = colors.text;
  ctx.font = '900 30px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(team.slice(0, 3), 64, 33);
  ctx.fillText(team.slice(0, 3), 192, 33);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < 256; x += 3) ctx.fillRect(x, 0, 1, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const DEFAULT_FORM = { setX: 0.06, setY: 1, elbow: 0.2, oneMotion: false, follow: 0.4, push: 0.15 };
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function createArms(camera) {
  const root = new THREE.Group();
  camera.add(root);
  root.visible = false;
  const upperGeo = armGeometry(UPPER_PROFILE);
  const foreGeo = armGeometry(FORE_PROFILE);
  const cuffGeo = new THREE.CylinderGeometry(0.9, 1, 1, 16, 1, true);
  const handGeoR = handGeometry();
  const handGeoL = mirroredHand(handGeoR);
  const jointGeo = new THREE.SphereGeometry(1, 12, 8);

  const mk = () => skinShade(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const side = (name) => {
    const s = {
      name,
      upperMat: mk(),
      foreMat: mk(),
      skinMat: mk(),
      bandMat: new THREE.MeshLambertMaterial({ color: 0xffffff }),
    };
    s.upper = new THREE.Mesh(upperGeo, s.upperMat);
    s.fore = new THREE.Mesh(foreGeo, s.foreMat);
    s.elbow = new THREE.Mesh(jointGeo, mk());
    s.hand = new THREE.Mesh(name === 'right' ? handGeoR : handGeoL, s.skinMat);
    s.band = new THREE.Mesh(cuffGeo, s.bandMat);
    s.band.visible = false;
    [s.upper, s.fore, s.elbow, s.hand, s.band].forEach((m) => {
      m.frustumCulled = false;
      m.renderOrder = 2;
      root.add(m);
    });
    s.W = new THREE.Vector3(); // 手腕
    s.S = new THREE.Vector3(); // 肩
    s.E = new THREE.Vector3(); // 肘
    s.fingers = new THREE.Vector3(0, 1, 0);
    s.palm = new THREE.Vector3(0, 0, -1);
    return s;
  };
  const R = side('right');
  const L = side('left');
  // R/L 始终是身体两侧。只交换投篮角色，不镜像手掌网格、纹身或护腕文字。
  let shooting = R;
  let guide = L;
  let handSign = 1;
  let form = DEFAULT_FORM;
  let bandKind = null;
  const owned = [];

  function setShooter(s) {
    form = s.form || DEFAULT_FORM;
    const nextSign = s.shootHand === 'left' ? -1 : 1;
    if (handSign !== nextSign) {
      handSign = nextSign;
      shooting = handSign === 1 ? R : L;
      guide = handSign === 1 ? L : R;
      R.init = false;
      L.init = false;
    }
    const look = s.look || { skin: '#a0673c', tattoo: {}, band: null, sleeve: null };
    owned.forEach((t) => t.dispose());
    owned.length = 0;
    [R, L].forEach((a) => {
      const sleeve = look.sleeve === a.name;
      const foreTex = sleeve ? sleeveTexture(s.colors) : armTexture(look, 'fore', a.name);
      const upTex = sleeve ? foreTex : armTexture(look, 'upper', a.name);
      owned.push(foreTex);
      if (upTex !== foreTex) owned.push(upTex);
      a.foreMat.map = foreTex;
      a.upperMat.map = upTex;
      for (const m of [a.foreMat, a.upperMat, a.elbow.material]) m.userData.uSkin.value = sleeve ? 0 : 1;
      a.foreMat.needsUpdate = true;
      a.upperMat.needsUpdate = true;
      a.skinMat.color.set(look.skin);
      a.elbow.material.color.set(sleeve ? s.colors.base : look.skin);
      const bt = bandTexture(s.colors, s.team || '');
      owned.push(bt);
      a.bandMat.map = bt;
      a.bandMat.needsUpdate = true;
    });
    bandKind = look.band;
    R.band.visible = bandKind === 'both' || bandKind === 'right';
    L.band.visible = bandKind === 'both' || bandKind === 'left' || bandKind === 'left-high';
  }

  // 状态：hold 拿着球（每帧由外面给球的位置），follow 出手后随球，down 放下
  const st = { mode: 'down', t: 0, ballR: 0.03, hp: null };
  const B = new THREE.Vector3();
  const relW = new THREE.Vector3();
  const relB = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const mat = new THREE.Matrix4();
  const xAxis = new THREE.Vector3();
  let lift = 0;
  let shown = 0; // 0~1，手臂从画面下方伸出来的程度

  // 外面每帧调用：球在相机空间的位置、半径、举球进度（0 胸前 ~ 1 出手点）
  function hold(ballPos, r, liftAmt) {
    if (st.mode !== 'hold') {
      st.mode = 'hold';
      st.t = 0;
    }
    B.copy(ballPos);
    st.ballR = r;
    lift = liftAmt;
  }
  function gripAt(out, l, r) {
    out.set(B.x + handSign * r * (1.05 - 0.9 * l), B.y - r * (0.45 + 0.8 * l), B.z + r * (0.35 + 0.35 * l));
  }
  function release() {
    if (st.mode !== 'hold') return;
    st.mode = 'follow';
    st.t = 0;
    relB.copy(B);
    // 快划时最后一次输入可能晚于已绘制的手腕位置。
    gripAt(relW, smooth(lift), st.ballR);
  }
  function hide() {
    // 随球动作自己会收尾，不打断
    if (st.mode !== 'follow') st.mode = 'down';
  }

  // 离开比赛：立刻收起，不等动画
  function reset() {
    st.mode = 'down';
    shown = 0;
    root.visible = false;
  }

  // 两段骨骼 IK：肩 S、目标 T、骨长 a b、肘部朝 pole 方向弯
  function solve(a, la, lb, poleDir) {
    const d0 = tmp.subVectors(a.W, a.S);
    let d = d0.length();
    const maxD = (la + lb) * 0.999;
    if (d > maxD) {
      a.W.copy(a.S).addScaledVector(d0, maxD / d);
      d = maxD;
    }
    d = Math.max(d, Math.abs(la - lb) + 1e-4);
    const u = tmp.subVectors(a.W, a.S).normalize();
    const x = (la * la - lb * lb + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, la * la - x * x));
    pole.copy(poleDir).addScaledVector(u, -poleDir.dot(u)).normalize();
    a.E.copy(a.S).addScaledVector(u, x).addScaledVector(pole, h);
  }

  function placeSeg(mesh, from, to, rad, depth = 1) {
    tmp2.subVectors(to, from);
    const len = tmp2.length();
    mesh.position.copy(from).addScaledVector(tmp2, 0.5);
    mesh.quaternion.setFromUnitVectors(up, tmp2.divideScalar(len || 1));
    mesh.scale.set(rad, len, rad * depth);
  }

  function placeHand(a, r) {
    // 掌心 palm、手指方向 fingers（先正交化）
    const z = a.palm.normalize();
    const y = a.fingers.addScaledVector(z, -a.fingers.dot(z)).normalize();
    xAxis.crossVectors(y, z);
    mat.makeBasis(xAxis, y, z);
    a.hand.quaternion.setFromRotationMatrix(mat);
    a.hand.position.copy(a.W);
    a.hand.scale.setScalar(r * 1.12);
  }

  // hp：handPose()（hh、hw 是 HAND_D 处半屏高宽），handD：球离相机的距离
  function update(dt, hp, handD) {
    st.t += dt;
    const r = st.ballR;
    const target = st.mode === 'down' ? 0 : 1;
    shown += (target - shown) * (1 - Math.exp(-dt * (target ? 16 : 5.2)));
    if (shown < 0.01 && st.mode === 'down') {
      root.visible = false;
      return;
    }
    root.visible = true;
    // 肩膀放在画面下方两个角外面一点
    const zs = handD * 0.42;
    const k = zs / handD;
    const sx = hp.hw * k * 0.95 + r * 1.2;
    const sy = -hp.hh * k * 1.25 - r * 0.6;
    R.S.set(sx, sy, -zs);
    L.S.set(-sx, sy, -zs);
    const drop = (1 - shown) * hp.hh * 0.9;

    if (st.mode === 'hold') {
      const l = smooth(lift);
      // 惯用手逐渐转到球的下后方托住；辅助扶球手留在另一侧
      gripAt(shooting.W, l, r);
      shooting.palm.set(B.x - shooting.W.x, B.y - shooting.W.y, B.z - shooting.W.z);
      shooting.fingers.set(-handSign * 0.15 * (1 - l), 0.55 + 0.25 * l, -0.8);
      guide.W.set(B.x - handSign * r * 1.12, B.y - r * 0.3, B.z + r * 0.25);
      guide.palm.set(handSign, 0.1, -0.1);
      guide.fingers.set(handSign * 0.1, 0.85, -0.5);
    } else if (st.mode === 'follow') {
      // 出手：投篮手向篮筐方向伸直，手腕下压（"鹅颈"），停住一会儿再放下
      const p = smooth(st.t / 0.14);
      const hold = form.follow;
      const down = smooth((st.t - 0.14 - hold) / 0.35);
      shooting.W.copy(relW);
      shooting.W.y += r * (2.0 * p) - down * hp.hh * 1.2;
      shooting.W.z -= r * (1.6 + form.push * 2) * p;
      shooting.W.x -= handSign * r * 0.15 * p;
      // 掌心从朝篮筐转到朝下，手指从朝上压到朝前下方（掌心和手指方向不能平行）
      shooting.palm.set(0, 0.3 - 1.3 * p, -1 + 1.3 * p);
      shooting.fingers.set(0, 1 - 1.5 * p, -0.2 - 0.8 * p);
      // 辅助扶球手停在原处、张开，然后放下
      guide.W.set(relB.x - handSign * r * 1.15, relB.y - r * 0.3 - down * hp.hh * 1.2 - p * r * 0.2, relB.z + r * 0.25);
      guide.palm.set(handSign, 0.3 * p, -0.1);
      guide.fingers.set(handSign * (0.1 + 0.2 * p), 0.85, -0.5);
      if (st.t > 0.14 + hold + 0.4) st.mode = 'down';
    } else {
      R.W.y -= dt * hp.hh * 3;
      L.W.y -= dt * hp.hh * 3;
    }
    // 收手时 W 已是上一帧的位置，不能再次累加整个下沉量。
    if (st.mode !== 'down') {
      R.W.y -= drop;
      L.W.y -= drop;
    }
    // 换动作的前 0.2 秒平滑过渡，免得手臂瞬移
    const kb = st.mode === 'down' ? 1 : 1 - Math.exp(-dt * 20) * (1 - smooth(st.t / 0.2));
    [R, L].forEach((a) => {
      if (!a.init) {
        a.Wp = a.W.clone();
        a.init = true;
      }
      a.W.lerpVectors(a.Wp, a.W, kb);
      a.Wp.copy(a.W);
    });

    // 骨长：让伸直的手臂刚好够到出手点上方
    const la = handD * 0.62;
    const lb = handD * 0.58;
    const flare = form.elbow;
    solve(shooting, la, lb, pole.set(handSign * (0.3 + flare * 1.3), -1, 0.25));
    solve(guide, la, lb, tmp2.set(-handSign * 0.9, -1, 0.2));
    [R, L].forEach((a) => {
      placeSeg(a.upper, a.S, a.E, r * 0.78, 0.90);
      a.elbow.position.copy(a.E);
      a.elbow.scale.set(r * 0.531, r * 0.537, r * 0.484);
      placeSeg(a.fore, a.E, a.W, r * 0.75, 0.90);
      placeHand(a, r);
    });
    // 护腕：贴着手腕；乔丹那种戴在前臂上半段
    [R, L].forEach((a) => {
      if (!a.band.visible) return;
      const high = a === L && bandKind === 'left-high';
      const t0 = high ? 0.38 : 0.82;
      const t1 = high ? 0.55 : 0.97;
      tmp.copy(a.E).lerp(a.W, t0);
      tmp2.copy(a.E).lerp(a.W, t1);
      placeSeg(a.band, tmp, tmp2, r * (foreRadius(t0) * 0.75 + 0.05), 0.94);
    });
  }

  // 出手后的随球动作还没做完
  const busy = () => st.mode === 'follow' && st.t < 0.14 + Math.min(form.follow, 0.22);
  return { root, setShooter, hold, release, hide, reset, update, busy, form: () => form };
}
