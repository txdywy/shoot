// Pure touch gesture state. Positions are CSS pixels, timestamps monotonic seconds.
const WINDOW = 0.12;
const MIN_DT = 0.016;
const ACTIVATE_SPEED = 0.29; // viewport heights per second
const LONG_RISE = 0.15; // a long, mostly vertical slow swipe can still toss weakly
const ACTIVATE_RISE = 0.035; // viewport fraction
const REVERSAL = 0.052;
const GRACE = 0.17;
const TIMEOUT = 1.08;
const clamp = (value, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value));

export function startSwipe(x, y, at, height) {
  const viewport = Number.isFinite(height) && height > 0 ? height : 720;
  const first = { x, y, at };
  return {
    x, y, at, pressedAt: at, height: clamp(viewport, 240, 2000), points: [first],
    restX: x, restY: y, anchorX: x, anchorY: y, topY: y, launchX: null, launchY: null,
    active: false, power: 0, peakForce: 0, recentSpeed: 0,
    lastFast: -Infinity, lastLift: -Infinity,
  };
}

export function moveSwipe(state, x, y, at) {
  if (![x, y, at].every(Number.isFinite) || at <= state.at) return state;
  const previousX = state.x;
  const previousY = state.y;
  const previousAt = state.at;
  const { height, points } = state;
  const newLift = previousY - y > height * 0.0008;
  if (state.active && ((at - state.lastLift >= TIMEOUT && newLift) || y - state.topY >= REVERSAL * height)) {
    state.active = false;
    state.power = 0;
    state.peakForce = 0;
    state.launchX = null;
    state.launchY = null;
    state.restX = previousX;
    state.restY = previousY;
    state.anchorY = previousY;
    points.splice(0, points.length - 1);
  }

  state.x = x;
  state.y = y;
  state.at = at;
  points.push({ x, y, at });
  while (points.length > 2 && points[1].at <= at - WINDOW) points.shift();

  // Include the preceding known position for sparse input, not an invented
  // 60-fps sample. Stationary events contribute no upward travel.
  const reference = points[0];
  const dt = Math.max(MIN_DT, at - reference.at);
  const speed = Math.max(0, (reference.y - y) / (height * dt));
  const lifted = newLift;
  state.recentSpeed = speed;
  if (previousAt + GRACE < at && !lifted && !state.active) {
    state.restX = x;
    state.restY = y;
    state.launchY = null;
  }

  if (!state.active) {
    if (lifted && speed >= ACTIVATE_SPEED) {
      if (state.launchY === null || at - state.lastFast > WINDOW) {
        state.launchX = reference.x;
        state.launchY = reference.y;
      }
      state.lastFast = at;
      if ((state.launchY - y) / height >= ACTIVATE_RISE) {
        state.active = true;
        state.anchorX = state.launchX;
        state.anchorY = state.launchY;
        state.topY = y;
        state.lastLift = at;
      }
    } else if (at - state.lastFast > GRACE) {
      state.launchY = null;
      state.anchorX = x;
      state.anchorY = y;
    }
    if (!state.active) {
      const rise = state.restY - y;
      if (lifted && rise / height >= LONG_RISE && speed >= .10 && Math.abs(x - state.restX) <= 1.05 * rise) {
        state.active = true;
        state.anchorX = state.restX;
        state.anchorY = state.restY;
        state.topY = y;
        state.lastLift = at;
      } else {
        state.power = clamp(rise / height * 1.15, 0, 0.16);
        return state;
      }
    }
  }

  // Only meaningful upward motion renews the charge. A stalled finger or
  // same-coordinate events must not keep a shot alive indefinitely.
  if (lifted && speed >= .10) {
    state.lastLift = at;
    state.topY = Math.min(state.topY, y);
    const distance = clamp((state.anchorY - state.topY) / height / 0.235);
    const force = clamp((speed - 0.20) / 1.18);
    state.peakForce = Math.max(state.peakForce, force);
    state.power = clamp(0.14 + 0.58 * distance + 0.36 * state.peakForce);
  }
  return state;
}

export function readSwipe(state, at) {
  const clock = Number.isFinite(at) ? Math.max(at, state.at) : state.at;
  const deadline = state.active ? state.lastLift + TIMEOUT : Infinity;
  const expired = state.active && clock >= deadline;
  const fall = state.active ? clamp((clock - state.lastLift - GRACE) / (TIMEOUT - GRACE)) : 0;
  const paceDecay = clamp(1 - (clock - state.at) / GRACE);
  const pace = state.active && !expired ? clamp(state.recentSpeed / 1.2) * paceDecay : 0;
  // A stationary hand creeps up gently and never qualifies the shot.
  const creep = 0.16 * (1 - Math.exp(-(clock - state.pressedAt) / 3.7));
  return {
    active: state.active && !expired,
    power: expired ? 0 : state.active ? state.power * (1 - Math.pow(fall, 1.28)) : Math.max(state.power, creep),
    chargedPower: state.power,
    peakForce: state.peakForce,
    fall,
    expired,
    anchorY: state.anchorY,
    deltaX: state.x - state.anchorX,
    deltaY: state.anchorY - state.y,
    pace,
    deadline,
  };
}

