// 投篮手感与物理：力度条判定 → 出手速度/方向 → 篮球飞行、碰框、打板、入网
// 坐标：篮筐中心在 (0, RIM_H, 0)，篮板在篮筐后方（-z），球场朝 +z 延伸，单位米。

export const G = 9.81;
export const RIM_H = 3.048;
export const RIM_R = 0.2286; // 内径 18 英寸
export const RIM_TUBE = 0.011;
export const BALL_R = 0.119;
export const BOARD_Z = -0.381; // 篮板前表面（篮筐中心到篮板 15 英寸）
export const BOARD = { halfW: 0.915, bottom: 2.898, top: 3.968, thick: 0.05 };
export const THREE_R = 7.24; // 三分线弧顶距离
export const CORNER_X = 6.71; // 底角三分线到中线距离
export const BASELINE_Z = -1.575; // 底线（篮筐中心距底线 5 英尺 3 英寸）

// 5 个投篮点（球员站位，略在三分线外）+ 2 个超远球点（三分线外约 6 英尺）
// 角度 0 指向正前方（+z）。站在弧顶面向篮筐时右手边是 +x，从右侧底角投到左侧底角
const STATION_ANGLES = [88, 45, 0, -45, -88];
export function stationPosition(index) {
  const deg = STATION_ANGLES[index];
  const rad = (deg * Math.PI) / 180;
  if (Math.abs(deg) >= 80) {
    // 底角：三分线是直线，x = ±6.71
    const x = Math.sign(deg) * (CORNER_X + 0.28);
    return { x, z: 0.55 };
  }
  const r = THREE_R + 0.28;
  return { x: Math.sin(rad) * r, z: Math.cos(rad) * r };
}

export function deepPosition(side) {
  const rad = ((side === 0 ? 24 : -24) * Math.PI) / 180;
  const r = THREE_R + 1.83 + 0.2;
  return { x: Math.sin(rad) * r, z: Math.cos(rad) * r };
}

export function spotPosition(spot) {
  return spot.kind === 'deep' ? deepPosition(spot.side) : stationPosition(spot.station);
}

// ---------- 力度条 ----------
// 按住后力度条按 v(τ) = (τ / fill)^EASE 上升，越接近出手越快，像真实投篮的发力。
// 超过顶点继续冲到 OVER 自动出手（出手太晚）。
export const EASE = 1.25;
export const OVER = 1.12;
export const DIFFICULTY = { easy: 1.45, normal: 1.0, hard: 0.7 };

export function meterValue(holdSec, fill) {
  return Math.pow(Math.max(0, holdSec) / fill, EASE);
}

export function holdForValue(value, fill) {
  return fill * Math.pow(Math.max(0, value), 1 / EASE);
}

export function overTime(fill) {
  return holdForValue(OVER, fill);
}

// 结合球员特性、比赛局面，算出这一球的判定窗口（毫秒）
export function zoneFor(shooter, ctx = {}) {
  let zone = shooter.zoneMs * (DIFFICULTY[ctx.difficulty] || 1);
  const t = shooter.trait.type;
  const deep = ctx.ballType === 'deep';
  if (deep) {
    if (t === 'deep') zone *= 1.15;
    else if (t === 'logo') zone *= 1.35;
    else if (t !== 'power') zone *= 0.78;
  }
  if (ctx.station === shooter.hotSpot && !deep) zone *= 1.12;
  if (t === 'heat' && (ctx.streak || 0) >= 3) zone *= 1.25;
  if (t === 'streak' && (ctx.streak || 0) >= 4) zone *= 1.35;
  if (t === 'money' && ctx.ballType === 'money') zone *= 1.3;
  if (t === 'killer' && ctx.missedLast) zone *= 1.3;
  if (t === 'clutch' && ctx.timeLeft !== undefined && ctx.timeLeft <= 15) zone *= 1.3;
  // 疲劳：越往后的点窗口越小（科比不受影响）
  if (t !== 'mamba' && ctx.spotIndex) zone *= 1 - Math.min(6, ctx.spotIndex) * 0.018;
  return zone;
}

// 判定一次出手。holdSec 是按住的时长。返回 timing（单位：半个窗口，0 最准，负数偏早）
export function judgeRelease(holdSec, shooter, ctx = {}) {
  const targetSec = holdForValue(shooter.target, shooter.fill);
  const zone = zoneFor(shooter, ctx);
  const errMs = (holdSec - targetSec) * 1000;
  const timing = errMs / (zone / 2);
  const abs = Math.abs(timing);
  const perfectBand = shooter.trait.type === 'pure' ? 0.34 : 0.26;
  let grade;
  if (abs <= perfectBand) grade = 'perfect';
  else if (abs <= 1) grade = 'good';
  else if (abs <= 2.2) grade = timing < 0 ? 'early' : 'late';
  else grade = timing < 0 ? 'veryEarly' : 'veryLate';
  return { timing, grade, zoneMs: zone, targetSec, errMs };
}

export const GRADE_TEXT = {
  perfect: '完美出手',
  good: '好球',
  early: '出手偏早',
  late: '出手偏晚',
  veryEarly: '太早了',
  veryLate: '太晚了',
};

// 正态随机
function gauss(rng) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// 把判定转成力量误差和左右误差
// 力量误差：偏早 → 投短，偏晚 → 投长。窗口内误差很小，窗口外迅速变大。
export function releaseErrors(judge, shooter, rng = Math.random) {
  const t = judge.timing;
  const abs = Math.abs(t);
  if (judge.grade === 'perfect') return { power: 0, side: 0 };
  const shaped = abs <= 1 ? abs * 0.0045 : 0.0045 + (abs - 1) * 0.0062;
  const power = Math.sign(t) * shaped + gauss(rng) * 0.0012 * shooter.noise;
  const sideScale = abs <= 1 ? 0.35 : 0.35 + (abs - 1) * 0.5;
  const side = gauss(rng) * sideScale * shooter.noise; // 度
  return { power, side };
}

// ---------- 出手 ----------
// 从出手点打到篮筐中心偏后一点（瞄准点），给定出手角度，求初速度
export const AIM_BACK = 0.05;

export function releasePoint(spotPos, shooter) {
  // 出手点在站位前方 0.3 米
  const dx = -spotPos.x;
  const dz = -spotPos.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: spotPos.x + (dx / len) * 0.3,
    y: shooter.release,
    z: spotPos.z + (dz / len) * 0.3,
  };
}

export function launchVelocity(from, arcDeg, errors = { power: 0, side: 0 }) {
  // 瞄准点：沿出手方向在篮筐中心后面一点
  const l0 = Math.hypot(from.x, from.z) || 1;
  const tx = (-from.x / l0) * AIM_BACK;
  const tz = (-from.z / l0) * AIM_BACK;
  let dx = tx - from.x;
  let dz = tz - from.z;
  const d = Math.hypot(dx, dz);
  const dy = RIM_H - from.y;
  const th = (arcDeg * Math.PI) / 180;
  const denom = 2 * Math.cos(th) ** 2 * (d * Math.tan(th) - dy);
  const v = Math.sqrt((G * d * d) / denom) * (1 + errors.power);
  // 左右偏差：绕竖直轴旋转
  const yaw = Math.atan2(dx, dz) + (errors.side * Math.PI) / 180;
  dx = Math.sin(yaw);
  dz = Math.cos(yaw);
  const vh = v * Math.cos(th);
  return { x: dx * vh, y: v * Math.sin(th), z: dz * vh };
}

// ---------- 飞行模拟 ----------
export function createBall(pos, vel) {
  return {
    p: { ...pos },
    v: { ...vel },
    t: 0,
    made: false,
    swish: true,
    touchedRim: false,
    touchedBoard: false,
    done: false,
    belowRim: false,
    wasAbove: false,
    events: [],
  };
}

const RIM_E = 0.58;
const BOARD_E = 0.55;
const FLOOR_E = 0.72;

// 一个固定步长的物理步；外部用累加器以 STEP 调用，保证网页和测试结果一致
export const STEP = 1 / 480;

export function stepBall(b) {
  if (b.done) return;
  const dt = STEP;
  const prevY = b.p.y;
  b.v.y -= G * dt;
  b.p.x += b.v.x * dt;
  b.p.y += b.v.y * dt;
  b.p.z += b.v.z * dt;
  b.t += dt;

  // 篮筐：把圆环看成一圈细管，求球心到圆环最近点
  const hx = b.p.x;
  const hz = b.p.z;
  const hd = Math.hypot(hx, hz);
  if (Math.abs(b.p.y - RIM_H) < BALL_R + RIM_TUBE + 0.02 && Math.abs(hd - RIM_R) < BALL_R + RIM_TUBE + 0.02) {
    const kx = hd > 1e-6 ? (hx / hd) * RIM_R : RIM_R;
    const kz = hd > 1e-6 ? (hz / hd) * RIM_R : 0;
    const nx = b.p.x - kx;
    const ny = b.p.y - RIM_H;
    const nz = b.p.z - kz;
    const dist = Math.hypot(nx, ny, nz);
    const minD = BALL_R + RIM_TUBE;
    if (dist < minD && dist > 1e-6) {
      const ux = nx / dist;
      const uy = ny / dist;
      const uz = nz / dist;
      const push = minD - dist;
      b.p.x += ux * push;
      b.p.y += uy * push;
      b.p.z += uz * push;
      const vn = b.v.x * ux + b.v.y * uy + b.v.z * uz;
      if (vn < 0) {
        b.v.x -= (1 + RIM_E) * vn * ux;
        b.v.y -= (1 + RIM_E) * vn * uy;
        b.v.z -= (1 + RIM_E) * vn * uz;
        // 切向摩擦
        b.v.x *= 0.93;
        b.v.z *= 0.93;
        if (!b.touchedRim || -vn > 0.6) b.events.push({ type: 'rim', t: b.t, speed: -vn });
        b.touchedRim = true;
        b.swish = false;
      }
    }
  }

  // 篮板前表面
  const front = BOARD_Z;
  if (
    b.p.z - BALL_R < front &&
    b.p.z > front - BOARD.thick &&
    b.v.z < 0 &&
    Math.abs(b.p.x) < BOARD.halfW + BALL_R * 0.5 &&
    b.p.y > BOARD.bottom - BALL_R * 0.5 &&
    b.p.y < BOARD.top + BALL_R * 0.5
  ) {
    b.p.z = front + BALL_R;
    b.events.push({ type: 'board', t: b.t, speed: -b.v.z });
    b.v.z = -b.v.z * BOARD_E;
    b.v.x *= 0.9;
    b.v.y *= 0.92;
    b.touchedBoard = true;
    b.swish = false;
  }

  // 进球判定：球心从上往下穿过篮圈平面，且在篮圈内
  if (!b.made && prevY >= RIM_H && b.p.y < RIM_H && b.v.y < 0) {
    if (Math.hypot(b.p.x, b.p.z) < RIM_R - 0.01) {
      b.made = true;
      b.madeAt = b.t;
      b.events.push({ type: 'net', t: b.t });
    }
  }

  // 篮网：球在网里时减速并往中间收
  if (b.made && b.p.y < RIM_H && b.p.y > RIM_H - 0.42) {
    const damp = 1 - 2.6 * dt;
    b.v.x *= damp;
    b.v.z *= damp;
    b.v.y *= 1 - 1.2 * dt;
    b.v.x -= b.p.x * 6 * dt;
    b.v.z -= b.p.z * 6 * dt;
  }

  // 地板
  if (b.p.y < BALL_R) {
    b.p.y = BALL_R;
    if (b.v.y < -0.4) b.events.push({ type: 'floor', t: b.t, speed: -b.v.y });
    b.v.y = -b.v.y * FLOOR_E;
    b.v.x *= 0.86;
    b.v.z *= 0.86;
    if (Math.abs(b.v.y) < 0.25) b.v.y = 0;
  }

  if (b.p.y > RIM_H + 0.05) b.wasAbove = true;
  if (b.wasAbove && b.v.y < 0 && b.p.y < RIM_H - 0.5) b.belowRim = true;
  if (b.t > 4.5) b.done = true;
}

// 结果是否已经确定（进了，或者已经掉到篮筐下方/飞出篮筐区域）
export function isDecided(b) {
  if (b.made) return true;
  if (b.done) return true;
  if (b.belowRim) return true;
  return false;
}

// 一次完整的模拟：返回是否命中
export function simulateShot(from, vel, maxT = 4) {
  const b = createBall(from, vel);
  const steps = Math.ceil(maxT / STEP);
  for (let i = 0; i < steps && !isDecided(b); i += 1) stepBall(b);
  return b;
}
