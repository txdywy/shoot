// Timing and aim are pure so touch/keyboard and tests use the same rules.
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const RULES = {
  easy: { fatigue: 0.55, lean: [0.42, 0.64], center: 0.20, cpu: -0.18 },
  normal: { fatigue: 1, lean: [0.53, 0.80], center: 0.14, cpu: -0.08 },
  hard: { fatigue: 1.15, lean: [0.61, 0.89], center: 0.11, cpu: 0 },
};
export const CHARGE_SCALE = 1.55;
export const GRAB_SEC = 0.42;
export const MOVE_SEC = 1.0;
export const MOVE_LEAD_SEC = 0.18;

// 场内投篮点都在篮筐前方。沿极角和距离平滑换位，跨底角时也留在场内。
export function cameraPath(out, from, to, t) {
  const u = clamp(t);
  const e = u * u * u * (10 + u * (6 * u - 15));
  const start = Math.atan2(from.x, from.z);
  const angle = start + (Math.atan2(to.x, to.z) - start) * e;
  const radius = Math.hypot(from.x, from.z) * (1 - e) + Math.hypot(to.x, to.z) * e;
  out.x = radius * Math.sin(angle);
  out.y = from.y + (to.y - from.y) * e;
  out.z = radius * Math.cos(angle);
  return out;
}

const rulesFor = (difficulty) => RULES[difficulty] || RULES.normal;

// A game owns one sample until the ball is released; cancellation is not a reroll.
export function drawBias(game, rng = Math.random) {
  return game.biasSample ??= rng();
}

export function cpuShooter(shooter, difficulty) {
  return { ...shooter, ai: clamp(shooter.ai + rulesFor(difficulty).cpu, 0.05, 0.95) };
}

export function shotHandSign(shooter) {
  return shooter.shootHand === 'left' ? -1 : 1;
}

// Find the camera eye height whose hand is at the rated release height at apex.
export function baseEyeHeight(release, jump, basketY, distance, handY, forward) {
  let eye = release - handY;
  for (let i = 0; i < 7; i += 1) {
    const pitch = Math.atan2(basketY - eye, distance);
    eye = release - handY * Math.cos(pitch) - forward * Math.sin(pitch);
  }
  return eye - jump;
}

export function jumpTiming(target, jump, gravity) {
  const v0 = Math.sqrt(2 * gravity * jump);
  const tUp = v0 / gravity;
  return { v0, tUp, takeoff: target - tUp, air: 2 * tUp };
}

export function staminaAt(attempts, timeLeft, duration, isPractice = false) {
  if (isPractice) return 1;
  const exertion = 0.64 * clamp(attempts / 27);
  const elapsed = 0.16 * clamp(1 - timeLeft / duration);
  return clamp(1 - exertion - elapsed, 0.2);
}

export function shotControl(shooter, stamina, sample, difficulty, practice = false) {
  const rules = rulesFor(difficulty);
  const resilience = shooter.trait.type === 'mamba' ? 0.66 : 1;
  const burden = practice ? 0 : (1 - clamp(stamina)) * resilience * rules.fatigue;
  const speed = 1 + 0.34 * burden;
  const width = 1 - 0.43 * burden;
  const [lo, hi] = rules.lean;
  const draw = clamp(sample);
  const sign = draw < 0.5 ? -1 : 1;
  const magnitude = lo + (hi - lo) * (draw < 0.5 ? draw * 2 : (draw - 0.5) * 2);
  return {
    fill: shooter.fill * CHARGE_SCALE / speed,
    zoneScale: width / speed,
    sway: sign * Math.min(0.96, magnitude),
    driftY: Math.sin(draw * Math.PI * 6) * 0.78,
    aimTolerance: rules.center * 3.2,
    jumpScale: 1 - 0.23 * burden,
  };
}

// One press clock drives the lift, each player's green band, and landing.
const CHARGE_EASE = 1.25;
export const DESCENT_SCALE = 1.35;
export function releasePlan(shooter, ideal, jump, gravity) {
  const up = Math.sqrt(2 * jump / gravity);
  const liftTime = up * (shooter.releasePhase ?? 0.86);
  const peak = ideal + up - liftTime;
  // descent: how much slower the fall is drawn than the rise (the jump-shot mode floats longer).
  const descent = shooter.descent ?? DESCENT_SCALE;
  // turn: when the power stops rising and starts to fade. It is the apex for a swipe.
  return { ...jumpTiming(peak, jump, gravity), ideal, peak, turn: peak, liftTime, g: gravity, descent,
    sweetPower: shooter.sweetPower ?? 0.82, land: peak + up * descent };
}
// 鼠标和空格是靠时机松手的。有的射手最佳点离最高点只有 7 毫秒，晚一帧就算下落出手，早松却有几十毫秒的余地。
// 这里让力道在最高点多停一会儿，每个人至少有库里那样的余地（绿区半宽的六成），之后才开始回落。身体动作不变。
const LATE_ROOM = 0.6;
export function hangForPress(plan, zoneMs) {
  const late = plan.ideal + LATE_ROOM * zoneMs / 2000;
  plan.turn = Math.max(plan.peak, Math.min(late, (plan.peak + plan.land) / 2));
  return plan;
}
export function idealJumpHeight(shooter, jump) {
  const u = shooter.releasePhase ?? 0.86;
  return jump * u * (2 - u);
}
export function jumpCharge(hold, plan) {
  const { ideal, turn, land, sweetPower: sweet } = plan;
  if (hold >= turn) return 1 - fallFraction(hold, turn, land);
  if (hold <= ideal) return sweet * clamp(hold / ideal) ** CHARGE_EASE;
  return sweet + (1 - sweet) * ((hold - ideal) / (turn - ideal));
}
export function risingTimeAtPower(power, {ideal, turn, sweetPower: sweet}) {
  const p = clamp(power);
  return p <= sweet ? ideal * (p / sweet) ** (1 / CHARGE_EASE)
    : ideal + (turn - ideal) * (p - sweet) / (1 - sweet);
}
export function fallFraction(hold, turn, land) {
  return clamp((hold - turn) / (land - turn));
}

// Start 2–5 inches below the hoop, with a subtle sideways spread. Both
// offsets are expressed in projected rim radii, just like drag input.
export function reticleStart(sample, rimRadius) {
  const draw = clamp(sample);
  return {
    x: (2 * draw - 1) * 0.0254 / rimRadius,
    y: -(2 + 3 * ((draw * 7) % 1)) * 0.0254 / rimRadius,
  };
}

// A relative drag can reach both screen edges from anywhere the thumb
// started. There is no aiming boundary around the hoop (or inside the view).
export function aimDrag(start, origin, point, size) {
  const delta = point - origin;
  if (!delta) return start;
  const travel = delta > 0 ? size - origin : origin;
  const available = delta > 0 ? size - start : start;
  return start + delta * available / Math.max(1, travel);
}
// 小幅横向晃动降低增益，超过 8 CSS 像素后完全保留原有斜划距离。
export function touchAimX(origin, x) {
  const dx = x - origin;
  const t = Math.min(1, Math.abs(dx) / 8);
  return origin + dx * (0.35 + 0.65 * t * t * (3 - 2 * t));
}

// 方向键轻按微调，持续按住在 160ms 内加速到原来的移速。
// 用累计位移之差，避免依赖系统按键重复频率或显示器刷新率。
function keyTravel(t) {
  const ramp = Math.min(t, 0.16);
  return 2 * ramp + 4.5 * ramp * ramp / 0.16 + 11 * (t - ramp);
}
export function aimCorrection(start, direction, seconds, initial = false, held = 0) {
  return start + direction * ((initial ? 0.22 : 0) + keyTravel(held + seconds) - keyTravel(held));
}

// Camera looks at the hoop axis, slightly below the actual rim center.
// Project its vertical offset without DOM measures or a matrix refresh.
export function hoopProjection(eyeY, distance, lookY, rimY, rimRadius, focal, height) {
  const rise = lookY - eyeY;
  const sight = Math.hypot(rise, distance);
  const diff = rimY - lookY;
  const depth = sight + diff * rise / sight;
  return { y: height / 2 - focal * diff * distance / (sight * depth), radius: focal * rimRadius / depth };
}
