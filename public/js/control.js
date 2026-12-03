// Timing and aim are pure so touch/keyboard and tests use the same rules.
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const RULES = {
  easy: { fatigue: 0.55, lean: [0.42, 0.64], center: 0.20, cpu: -0.18 },
  normal: { fatigue: 1, lean: [0.53, 0.80], center: 0.14, cpu: -0.08 },
  hard: { fatigue: 1.15, lean: [0.61, 0.89], center: 0.11, cpu: 0 },
};
export const AIM_CENTER = RULES.normal.center;
export const CHARGE_SCALE = 1.55;
export const AIM_SEC = 0.50;
export const GRAB_SEC = 0.42;
export const MOVE_SEC = 1.0;
export const MOVE_LEAD_SEC = 0.18;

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
    aimCenter: rules.center,
    jumpScale: 1 - 0.23 * burden,
  };
}

// The charge starts at a fixed deadline, never the frame that notices it.
export function beginGesture(start) {
  return { chargeAt: start + AIM_SEC, lockedAim: null };
}

export function updateGesture(gesture, at, aim) {
  if (gesture.lockedAim !== null || at < gesture.chargeAt) return false;
  gesture.lockedAim = aim;
  return true;
}

export function chargeDeadline(gesture, limit) {
  return gesture.chargeAt + limit;
}

export function chargeElapsed(gesture, at) {
  return Math.max(0, at - gesture.chargeAt);
}

// Keyboard correction has an instant nudge and continuous movement while held.
export function keyboardAimShift(sway, shift, direction, seconds, initial = false) {
  const delta = direction * ((initial ? 0.13 : 0) + seconds * 3.2);
  const current = sway + shift;
  if (current === 0) return shift;
  if (Math.sign(current) !== direction && Math.abs(delta) >= Math.abs(current)) return -sway;
  return clamp(shift + delta, -1.65, 1.65);
}

export function aimAt(sway, shift) {
  return clamp(sway + shift, -1, 1);
}

export function aimResidual(aim, center = AIM_CENTER) {
  const amount = Math.abs(aim);
  return amount <= center ? 0 : Math.sign(aim) * (amount - center) / (1 - center);
}

export function dragShift(dx, width) {
  const active = Math.max(0, Math.abs(dx) - 4);
  return clamp(Math.sign(dx) * active / clamp(width * 0.19, 55, 110), -1.65, 1.65);
}
