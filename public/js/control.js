// Timing and aim are pure so touch/keyboard and tests use the same rules.
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const AIM_SPEED = { easy: 0.42, normal: 0.66, hard: 0.9 };

export function staminaAt(attempts, timeLeft, duration, isPractice = false) {
  if (isPractice) return 1;
  const exertion = 0.55 * clamp(attempts / 27);
  const elapsed = 0.25 * clamp(1 - timeLeft / duration);
  return clamp(1 - exertion - elapsed, 0.2);
}

export function shotControl(shooter, stamina, number, difficulty, practice = false) {
  const fatigue = 1 - clamp(stamina);
  const resilience = shooter.trait.type === 'mamba' ? 0.66 : 1;
  const burden = fatigue * resilience;
  const speed = 1 + 0.29 * burden;
  const width = 1 - 0.33 * burden;
  const sway = practice ? 0 : (Math.sin(number * 2.399 + 0.72) * 0.62 +
    Math.sin(number * 1.17) * 0.32) * (AIM_SPEED[difficulty] ?? AIM_SPEED.normal) * (0.65 + 0.8 * burden);
  return { fill: shooter.fill / speed, zoneScale: width / speed, sway };
}

export function aimAt(sway, shift, assisted) {
  return clamp(sway * (assisted ? 0.32 : 1) + shift, -1, 1);
}

export function dragShift(dx, width) {
  if (Math.abs(dx) < 4) return 0;
  return clamp(dx / clamp(width * 0.19, 55, 110), -1.65, 1.65);
}
