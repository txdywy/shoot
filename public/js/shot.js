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
// 达到 OVER 即超时，输入层会换球而不是自动出手。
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
  return zone * (ctx.zoneScale ?? 1);
}

// 判定一次出手。holdSec 是按住的时长。返回 timing（单位：半个窗口，0 最准，负数偏早）
export function judgeRelease(holdSec, shooter, ctx = {}) {
  const targetSec = holdForValue(shooter.target, ctx.fill ?? shooter.fill);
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

// 触屏是用上划的力道投篮，不看按了多久：同一个判定换成力道的说法。
export const SWIPE_TEXT = {
  perfect: '完美出手',
  good: '好球',
  early: '力道小了一点',
  late: '力道大了一点',
  veryEarly: '力道太小',
  veryLate: '力道太大',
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
  const power = Math.sign(t) * shaped + (rng ? gauss(rng) * 0.0012 * shooter.noise : 0);
  const sideScale = abs <= 1 ? 0.35 : 0.35 + (abs - 1) * 0.5;
  const side = rng ? gauss(rng) * sideScale * shooter.noise : 0; // 度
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

// ---------- 空气和旋转 ----------
// 篮球质量约 0.62 kg、半径 0.119 m。空气阻力 F = ½ρCdAv²，Cd ≈ 0.54；
// 后旋带来马格努斯升力 F ≈ ½ρAR(ω × v)。三分球出手约 9 m/s，阻力约 0.2g，升力约 0.08g，
// 所以真实的弧线下落段比上升段更陡、更短。
const AIR = 1.2;
const AREA = Math.PI * BALL_R * BALL_R;
const MASS = 0.62;
export const DRAG_K = (0.5 * AIR * 0.54 * AREA) / MASS;
export const MAGNUS_K = (0.5 * AIR * AREA * BALL_R) / MASS;
// 出手后旋：职业射手大约每秒 2.5 圈
export const BACKSPIN = 2.5 * 2 * Math.PI;

// 后旋的角速度：绕“水平前进方向 × 竖直向上”的轴，顶部往后转
export function backspinFor(vel, revPerSec = BACKSPIN / (2 * Math.PI)) {
  const h = Math.hypot(vel.x, vel.z) || 1;
  const w = revPerSec * 2 * Math.PI;
  // d × up = (dx,0,dz) × (0,1,0) = (-dz, 0, dx)
  return { x: (-vel.z / h) * w, y: 0, z: (vel.x / h) * w };
}

function airAccel(v, w, out) {
  const sp = Math.hypot(v.x, v.y, v.z);
  out.x = -DRAG_K * sp * v.x + MAGNUS_K * (w.y * v.z - w.z * v.y);
  out.y = -DRAG_K * sp * v.y + MAGNUS_K * (w.z * v.x - w.x * v.z) - G;
  out.z = -DRAG_K * sp * v.z + MAGNUS_K * (w.x * v.y - w.y * v.x);
}

// 求初速时只有纯后旋，阻力和马格努斯力都在投篮平面内。
// 在该平面用同样的 480 Hz 步长求射程，实际碰撞仍走三维 stepBall。
function flightReach(y, vx, vy) {
  let x = 0;
  const lift = MAGNUS_K * BACKSPIN;
  for (let i = 0; i < 4000; i += 1) {
    const drag = DRAG_K * Math.sqrt(vx * vx + vy * vy);
    const ax = -drag * vx - lift * vy;
    vy += (-drag * vy + lift * vx - G) * STEP;
    vx += ax * STEP;
    const py = y;
    y += vy * STEP;
    if (vy < 0 && y < RIM_H) return py < RIM_H ? 0 : x + vx * (py - RIM_H) / -vy;
    x += vx * STEP;
  }
  return 0;
}

// 从出手点打到瞄准点（篮筐中心沿出手方向往后 AIM_BACK），给定出手角度，
// 考虑空气阻力和后旋，用二分法求出手速度
export function launchVelocity(from, arcDeg, errors = { power: 0, side: 0 }, target = null) {
  const l0 = Math.hypot(from.x, from.z) || 1;
  const tx = target?.x ?? (-from.x / l0) * AIM_BACK;
  const tz = target?.z ?? (-from.z / l0) * AIM_BACK;
  let dx = tx - from.x;
  let dz = tz - from.z;
  const distance = Math.hypot(dx, dz);
  const d = Math.max(0.08, distance);
  const th = (arcDeg * Math.PI) / 180;
  const horizontal = Math.cos(th) * (distance / d);
  const vertical = Math.sin(th);
  let lo = 2;
  let hi = 25;
  for (let i = 0, steps = target ? 14 : 24; i < steps; i += 1) {
    const mid = (lo + hi) / 2;
    if (flightReach(from.y, mid * horizontal, mid * vertical) < d) lo = mid;
    else hi = mid;
  }
  const v = ((lo + hi) / 2) * (1 + errors.power);
  // 左右偏差：绕竖直轴旋转
  const yaw = Math.atan2(dx, dz) + (errors.side * Math.PI) / 180;
  dx = Math.sin(yaw);
  dz = Math.cos(yaw);
  const vh = v * Math.cos(th);
  return { x: dx * vh, y: v * Math.sin(th), z: dz * vh };
}

// Convert offsets in projected rim radii to a landing point in meters.
export function reticleTarget(from, x, y, fall = 0) {
  const distance = Math.hypot(from.x, from.z) || 1;
  const dx = -from.x / distance;
  const dz = -from.z / distance;
  // Fine control inside the rim; outside it the shot keeps following the
  // visible aim, opening to a one-to-one court offset instead of capping.
  const wide = (offset) => Math.min(1, Math.abs(offset) / 8);
  const side = x * RIM_R * (0.54 + 0.46 * wide(x) + 0.28 * fall);
  const forward = AIM_BACK + y * RIM_R * (0.9 + 0.1 * wide(y) + 0.37 * fall);
  return { x: dx * forward - dz * side, z: dz * forward + dx * side };
}

export function launchReticleShot(from, arc, errors, x, y, fall) {
  const velocity = launchVelocity(from, arc, errors, reticleTarget(from, x, y, fall));
  const spin = backspinFor(velocity);
  spin.y = -0.35 * Math.max(-3, Math.min(3, x)); // bound spin, not direction
  return { velocity, spin };
}

// 时机完美、准星也在允许范围内才叫“完美出手”，这一球就该进。轻松难度的准星允许范围比篮筐
// 实际能容下的偏差大，压着边放手会出现“完美出手”却弹出来。这里把完美球的偏差收到一定能进的
// 半径里（单位和准星一样，是篮筐半径）；跳投离得近，能容下的前后偏差更小。
export const PERFECT_REACH = 0.42;
export const PERFECT_REACH_JUMP = 0.24;
export function perfectAim(x, y, reach = PERFECT_REACH) {
  const r = Math.hypot(x, y);
  return r <= reach ? { x, y } : { x: (x / r) * reach, y: (y / r) * reach };
}

export function jumpReleaseErrors(judge, shooter, fall, rng = Math.random) {
  const errors = releaseErrors(judge, shooter, rng);
  // The same displayed power is less effective on descent. It can still
  // be compensated for with slightly higher power, especially near apex.
  if (fall > 0) {
    errors.power -= 0.006 + 0.024 * fall;
    if (rng) errors.side += (rng() * 2 - 1) * (0.16 + 0.4 * fall) * shooter.noise;
  }
  return errors;
}

// ---------- 飞行模拟 ----------
export function createBall(pos, vel, spin = backspinFor(vel)) {
  return {
    p: { ...pos },
    v: { ...vel },
    w: { ...spin },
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

// 恢复系数和摩擦系数：篮筐是钢的、篮板是玻璃、地板是木头
const RIM_E = 0.6;
const RIM_MU = 0.45;
const BOARD_E = 0.58;
const BOARD_MU = 0.22;
const FLOOR_E = 0.76;
const FLOOR_MU = 0.55;
// 篮球近似空心球壳：转动惯量 I = ⅔mR²
const INV_I = 1.5 / (BALL_R * BALL_R);

// 一个固定步长的物理步；外部用累加器以 STEP 调用，保证网页和测试结果一致
export const STEP = 1 / 480;

// 球和一个表面接触：法向反弹 + 接触点的滑动摩擦（会改变旋转，也会被旋转带偏）
// n 是从表面指向球心的单位法向量。返回法向撞击速度（没撞上返回 0）
function contact(b, nx, ny, nz, e, mu) {
  const v = b.v;
  const w = b.w;
  const vn = v.x * nx + v.y * ny + v.z * nz;
  if (vn >= 0) return 0;
  // 接触点相对球心 r = -R n；接触点速度 = v + ω × r
  const rx = -BALL_R * nx;
  const ry = -BALL_R * ny;
  const rz = -BALL_R * nz;
  const cx = v.x + (w.y * rz - w.z * ry);
  const cy = v.y + (w.z * rx - w.x * rz);
  const cz = v.z + (w.x * ry - w.y * rx);
  const cn = cx * nx + cy * ny + cz * nz;
  let tx = cx - cn * nx;
  let ty = cy - cn * ny;
  let tz = cz - cn * nz;
  const vt = Math.hypot(tx, ty, tz);
  const jn = -(1 + e) * vn;
  v.x += jn * nx;
  v.y += jn * ny;
  v.z += jn * nz;
  if (vt > 1e-6) {
    tx /= vt;
    ty /= vt;
    tz /= vt;
    // 让接触点停止滑动所需的冲量：Δv_接触 = j(1 + mR²/I) = 2.5 j
    const jt = Math.min(mu * jn, vt / 2.5);
    v.x -= jt * tx;
    v.y -= jt * ty;
    v.z -= jt * tz;
    // Δω = r × (-jt t) · m/I
    const fx = -jt * tx;
    const fy = -jt * ty;
    const fz = -jt * tz;
    w.x += (ry * fz - rz * fy) * INV_I;
    w.y += (rz * fx - rx * fz) * INV_I;
    w.z += (rx * fy - ry * fx) * INV_I;
  }
  return -vn;
}

const acc = { x: 0, y: 0, z: 0 };
export function stepBall(b) {
  if (b.done) return;
  const dt = STEP;
  const prevY = b.p.y;
  airAccel(b.v, b.w, acc);
  b.v.x += acc.x * dt;
  b.v.y += acc.y * dt;
  b.v.z += acc.z * dt;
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
      const hit = contact(b, ux, uy, uz, RIM_E, RIM_MU);
      if (hit > 0) {
        if (!b.touchedRim || hit > 0.6) b.events.push({ type: 'rim', t: b.t, speed: hit });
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
    const hit = contact(b, 0, 0, 1, BOARD_E, BOARD_MU);
    b.events.push({ type: 'board', t: b.t, speed: hit });
    b.touchedBoard = true;
    b.swish = false;
  }

  // 进球判定：球心从上往下穿过篮圈平面，且在篮圈内
  if (!b.made && prevY >= RIM_H && b.p.y < RIM_H && b.v.y < 0) {
    if (Math.hypot(b.p.x, b.p.z) < RIM_R - 0.01) {
      b.made = true;
      b.madeAt = b.t;
      b.events.push({ type: 'net', t: b.t, speed: -b.v.y });
    }
  }

  // 篮网：球在网里时被网兜住减速、往中间收，旋转也被网磨掉
  if (b.made && b.p.y < RIM_H && b.p.y > RIM_H - 0.45) {
    const damp = 1 - 3.2 * dt;
    b.v.x *= damp;
    b.v.z *= damp;
    b.v.y *= 1 - 1.6 * dt;
    b.v.x -= b.p.x * 6 * dt;
    b.v.z -= b.p.z * 6 * dt;
    const wd = 1 - 4 * dt;
    b.w.x *= wd;
    b.w.y *= wd;
    b.w.z *= wd;
  }

  // 地板
  if (b.p.y < BALL_R) {
    b.p.y = BALL_R;
    const hit = contact(b, 0, 1, 0, FLOOR_E, FLOOR_MU);
    if (hit > 0.4) b.events.push({ type: 'floor', t: b.t, speed: hit });
    if (Math.abs(b.v.y) < 0.25) b.v.y = 0;
    // 滚动阻力
    b.v.x *= 1 - 0.6 * dt;
    b.v.z *= 1 - 0.6 * dt;
  }

  if (b.p.y > RIM_H + 0.05) b.wasAbove = true;
  if (b.wasAbove && b.v.y < 0 && b.p.y < RIM_H - 0.5) b.belowRim = true;
  if (b.t > 4.5) b.done = true;
}

// 结果是否已经确定（进了，或者已经掉到篮筐下方/飞出篮筐区域）
// Follow the same fixed-step physics as the launched ball. Mark the
// approach, not a prediction of the bounce or the final score.
export function traceAimArc(from, arc, errors, x, y, fall, visit) {
  const { velocity, spin } = launchReticleShot(from, arc, errors, x, y, fall);
  const ball = createBall(from, velocity, spin);
  visit(ball.p);
  for (let i = 1; i <= 1440; i++) {
    stepBall(ball);
    const end = ball.events.length > 0 || ball.done ||
      (ball.wasAbove && ball.v.y < 0 && ball.p.y <= RIM_H);
    if (i % 12 === 0 || end) visit(ball.p);
    if (end) break;
  }
}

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
