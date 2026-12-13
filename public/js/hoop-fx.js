// 篮筐上的 3D 光效：进球时篮筐和篮板灯带闪光、筐口一圈光环往外扩、
// 金色光柱从篮筐冲上去、筐上迸出往下掉的火星；火热状态时球后面拖着火焰。
// 所有火星和拖尾共用一个 Points（一次绘制），其余光效只在播放时可见。
import { RIM_H, RIM_R } from './shot.js';

function tex(THREE, size, draw) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createHoopFx(THREE, scene, { rimMat, ledMat, net, budget = 420 } = {}) {
  const N = budget;
  const add = THREE.AdditiveBlending;

  // ---------- 贴图 ----------
  const dotTex = tex(THREE, 64, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
  // 一圈亮环：半径 0.3 处最亮（贴合 1.6 米宽的平面上的篮筐）
  const ringTex = tex(THREE, 128, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.15)');
    g.addColorStop(0.3, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
  const beamTex = tex(THREE, 64, (c, s) => {
    const g = c.createLinearGradient(0, s, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    // 横向几道明暗，转起来像光柱里的光束
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i += 1) {
      c.fillStyle = `rgba(0,0,0,${0.25 + (i % 2) * 0.3})`;
      c.fillRect((i * s) / 6, 0, s / 14, s);
    }
  });
  const starTex = tex(THREE, 128, (c, s) => {
    const m = s / 2;
    const g = c.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.15, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    c.globalCompositeOperation = 'lighter';
    c.translate(m, m);
    for (let i = 0; i < 4; i += 1) {
      const lg = c.createLinearGradient(0, 0, m, 0);
      lg.addColorStop(0, 'rgba(255,255,255,1)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = lg;
      c.beginPath();
      c.moveTo(0, -2.5);
      c.lineTo(m, 0);
      c.lineTo(0, 2.5);
      c.fill();
      c.rotate(Math.PI / 2);
    }
  });

  // ---------- 筐口光环 + 往外扩的冲击波 ----------
  const disk = (opacity) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.6),
      new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: add, depthWrite: false, opacity, fog: false, side: THREE.DoubleSide }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, RIM_H + 0.012, 0);
    m.visible = false;
    m.renderOrder = 5;
    scene.add(m);
    return m;
  };
  const glow = disk(1);
  const shock = disk(1);

  // ---------- 光柱：从篮筐往上冲 ----------
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(RIM_R * 1.25, RIM_R * 3.6, 6, 24, 1, true),
    new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: add, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  beam.geometry.translate(0, 3, 0);
  beam.position.set(0, RIM_H, 0);
  beam.visible = false;
  beam.renderOrder = 6;
  scene.add(beam);

  // ---------- 筐上的星芒 ----------
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, blending: add, transparent: true, depthWrite: false, fog: false }));
  flare.position.set(0, RIM_H + 0.05, 0.05);
  flare.visible = false;
  flare.renderOrder = 7;
  scene.add(flare);

  // ---------- 火星 / 拖尾：一个 Points ----------
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const vel = new Float32Array(N * 3);
  const base = new Float32Array(N * 3);
  const life = new Float32Array(N);
  const age = new Float32Array(N);
  const grav = new Float32Array(N);
  const size0 = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const pointsMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: dotTex }, scale: { value: 600 } },
    vertexShader: `
      attribute float size;
      attribute vec3 color;
      varying vec3 vColor;
      uniform float scale;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        if (size <= 0.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 1.0;
          return;
        }
        gl_PointSize = min(220.0, size * scale / max(0.2, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec3 vColor;
      void main() {
        float a = texture2D(map, gl_PointCoord).a;
        gl_FragColor = vec4(vColor * a, a);
      }`,
    blending: add,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, pointsMat);
  points.frustumCulled = false;
  points.renderOrder = 8;
  points.visible = false;
  scene.add(points);
  let cursor = 0;
  let alive = 0;

  function emit(x, y, z, vx, vy, vz, t, s, r, g, b, gravity = -6) {
    let i = cursor;
    cursor = (cursor + 1) % N;
    if (life[i] <= 0) alive += 1;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    base[i * 3] = r; base[i * 3 + 1] = g; base[i * 3 + 2] = b;
    life[i] = t; age[i] = 0; size0[i] = s; size[i] = s; grav[i] = gravity;
    points.visible = true;
  }

  const tmpColor = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  // 进球时从篮筐一圈迸出去、再往下掉的火星
  function sparks(level, hex) {
    const n = Math.round((8 + level * 12) * (N >= 400 ? 1 : 0.6));
    tmpColor.setHex(hex);
    for (let k = 0; k < n; k += 1) {
      const a = Math.random() * Math.PI * 2;
      const out = 0.6 + Math.random() * (0.8 + level * 0.45);
      const c = Math.random() < 0.3 ? white : tmpColor;
      emit(Math.cos(a) * RIM_R, RIM_H, Math.sin(a) * RIM_R,
        Math.cos(a) * out, 0.6 + Math.random() * (1.2 + level * 0.5), Math.sin(a) * out,
        0.6 + Math.random() * 0.7, 0.05 + Math.random() * 0.05, c.r * 1.4, c.g * 1.4, c.b * 1.4, -7.5);
    }
  }

  // 拖尾：每秒约 90 颗，金色（完美出手）或者火焰（火热状态）
  const sample = new THREE.Vector3();
  const jitter = () => (Math.random() - 0.5) * 0.06;
  function trail(slot, kind, dt) {
    const count = dt * (N >= 400 ? 90 : 50);
    let acc = slot.trailAcc + count;
    while (acc >= 1) {
      acc -= 1;
      // 按发射时刻沿飞行轨迹布点，避免慢帧把整串火星挤在球心。
      const p = sample.lerpVectors(slot.previous, slot.mesh.position, 1 - acc / count);
      const j = jitter;
      if (kind === 'fire') {
        const hot = Math.random();
        emit(p.x + j(), p.y + j(), p.z + j(), j() * 4, 0.5 + Math.random() * 0.6, j() * 4,
          0.28 + Math.random() * 0.2, 0.16 + Math.random() * 0.1,
          1.5, 0.45 + hot * 0.5, 0.08 * hot, 0.8);
      } else {
        emit(p.x + j(), p.y + j(), p.z + j(), j() * 3, j() * 3, j() * 3,
          0.3 + Math.random() * 0.25, 0.07 + Math.random() * 0.06, 1.5, 1.15, 0.45, -1.5);
      }
    }
    slot.trailAcc = acc;
  }

  // ---------- 播放 ----------
  const anim = { t: 99, level: 0, color: new THREE.Color(), pillar: false, fade: 1 };
  const rimBase = rimMat ? rimMat.emissive.clone() : null;
  const netBase = net ? net.material.color.clone() : null;
  let ledT = 0;
  function play(hoop) {
    if (!hoop) return;
    anim.t = 0;
    anim.fade = 1;
    anim.level = hoop.level;
    anim.pillar = !!hoop.pillar;
    anim.color.setHex(hoop.color);
    [glow, shock].forEach((m) => {
      m.material.color.copy(anim.color);
      m.visible = true;
    });
    shock.visible = hoop.level >= 2;
    beam.material.color.copy(anim.color);
    beam.visible = anim.pillar;
    flare.material.color.copy(anim.color).lerp(white, 0.35);
    flare.visible = hoop.level >= 2;
    ledT = hoop.level >= 3 ? 1.2 : 0;
    sparks(hoop.level, hoop.color);
  }

  function update(dt, camera, renderer, { buzzing = false } = {}) {
    // 筐口、冲击波、光柱、星芒
    if (anim.t < 2) {
      anim.t += dt;
      // 玩家开始下一球时，光柱、星芒、光环在 0.15 秒内淡掉
      if (anim.fade < 1) {
        anim.fade = Math.max(0, anim.fade - dt / 0.15);
        if (anim.fade <= 0) anim.t = 2;
      }
      const F = anim.fade;
      const t = anim.t;
      const L = anim.level;
      glow.material.opacity = Math.max(0, 1 - t / 0.75) * F;
      glow.scale.setScalar(1 + t * 0.4);
      if (glow.material.opacity <= 0) glow.visible = false;
      if (shock.visible) {
        const u = Math.min(1, t / (0.5 + L * 0.06));
        shock.scale.setScalar(1 + (1 - (1 - u) ** 3) * (2 + L * 1.1));
        shock.material.opacity = (1 - u) * 0.9 * F;
        if (u >= 1) shock.visible = false;
      }
      if (beam.visible) {
        const grow = Math.min(1, t / 0.22);
        beam.scale.set(1 + t * 0.35, 0.15 + 0.85 * (1 - (1 - grow) ** 2), 1 + t * 0.35);
        beam.rotation.y += dt * 1.6;
        beam.material.opacity = (t < 0.15 ? 1 : Math.max(0, 1 - (t - 0.15) / (0.75 + L * 0.12))) * F;
        if (beam.material.opacity <= 0) beam.visible = false;
      }
      if (flare.visible) {
        const u = t / 0.5;
        const s = (u < 0.2 ? u / 0.2 : 1) * (1.4 + L * 0.5);
        flare.scale.set(s * 1.6, s, 1);
        flare.material.rotation += dt * 0.8;
        flare.material.opacity = Math.max(0, u < 0.2 ? 1 : 1 - (u - 0.2) / 0.8) * F;
        if (u >= 1) flare.visible = false;
      }
      if (F <= 0) [glow, shock, beam, flare].forEach((m) => { m.visible = false; });
      if (rimMat) {
        const k = Math.max(0, 1 - t / 0.6) * F;
        rimMat.emissive.copy(rimBase).lerp(anim.color, k * 0.9);
      }
      if (net) {
        const k = Math.max(0, 1 - t / 0.9) * F;
        net.material.color.copy(netBase).lerp(anim.color, k);
      }
    }
    // 篮板灯带闪三下（时间到的红灯优先）
    if (ledT > 0 && ledMat && !buzzing) {
      ledT -= dt;
      const on = ledT > 0 && Math.floor(ledT * 7) % 2 === 0;
      ledMat.color.copy(on ? anim.color : tmpColor.setHex(0x3a0505));
    }
    // 火星
    if (alive > 0) {
      const h = renderer.domElement.height || 800;
      pointsMat.uniforms.scale.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360)) * camera.zoom;
      const k = Math.exp(-1.2 * dt);
      alive = 0;
      for (let i = 0; i < N; i += 1) {
        if (life[i] <= 0) continue;
        age[i] += dt;
        const u = age[i] / life[i];
        if (u >= 1) {
          life[i] = 0;
          size[i] = 0;
          continue;
        }
        alive += 1;
        vel[i * 3] *= k;
        vel[i * 3 + 1] = vel[i * 3 + 1] * k + grav[i] * dt;
        vel[i * 3 + 2] *= k;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        const fade = u < 0.5 ? 1 : (1 - u) * 2;
        col[i * 3] = base[i * 3] * fade;
        col[i * 3 + 1] = base[i * 3 + 1] * fade;
        col[i * 3 + 2] = base[i * 3 + 2] * fade;
        size[i] = size0[i] * (1 - u * 0.6);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.size.needsUpdate = true;
      if (!alive) points.visible = false;
    }
  }

  function reset() {
    life.fill(0);
    size.fill(0);
    alive = 0;
    points.visible = false;
    anim.t = 99;
    [glow, shock, beam, flare].forEach((m) => { m.visible = false; });
    if (rimMat) rimMat.emissive.copy(rimBase);
    if (net) net.material.color.copy(netBase);
    ledT = 0;
  }

  function calm() {
    if (anim.t < 2 && anim.fade >= 1) anim.fade = 0.999;
  }

  return {
    play, trail, update, reset, sparks, calm,
    objects: [glow, shock, beam, flare, points],
    textures: [dotTex, ringTex, beamTex, starTex],
    get alive() { return alive; },
  };
}
