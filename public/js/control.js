// Timing and aim are pure so touch/keyboard and tests use the same rules.
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const RULES = {
  easy: { fatigue: 0.55, sway: 0.10 },
  normal: { fatigue: 1, sway: 0.57 },
  hard: { fatigue: 1.15, sway: 0.91 },
};
export const AIM_CENTER = 0.14;

export function staminaAt(attempts, timeLeft, duration, isPractice = false) {
  if (isPractice) return 1;
  const exertion = 0.64 * clamp(attempts / 27);
  const elapsed = 0.16 * clamp(1 - timeLeft / duration);
  return clamp(1 - exertion - elapsed, 0.2);
}

export function shotControl(shooter, stamina, number, difficulty, practice = false) {
  const rules = RULES[difficulty] || RULES.normal;
  const resilience = shooter.trait.type === 'mamba' ? 0.66 : 1;
  const burden = practice ? 0 : (1 - clamp(stamina)) * resilience * rules.fatigue;
  const speed = 1 + 0.34 * burden;
  const width = 1 - 0.43 * burden;
  // Fixed while charging: readable, learnable and correctable every time.
  const direction = Math.sin(number * 2.399 + 0.72) * 0.68 + Math.sin(number * 1.17) * 0.26;
  const sway = practice ? 0 : direction * rules.sway * (0.65 + 0.70 * burden);
  return { fill: shooter.fill / speed, zoneScale: width / speed, sway, jumpScale: 1 - 0.23 * burden };
}

export function aimAt(sway, shift, assisted = false) {
  return clamp(sway * (assisted ? 0.32 : 1) + shift, -1, 1);
}

export function aimResidual(aim) {
  const amount = Math.abs(aim);
  return amount <= AIM_CENTER ? 0 : Math.sign(aim) * (amount - AIM_CENTER) / (1 - AIM_CENTER);
}

export function dragShift(dx, width) {
  const active = Math.max(0, Math.abs(dx) - 4);
  return clamp(Math.sign(dx) * active / clamp(width * 0.19, 55, 110), -1.65, 1.65);
}
