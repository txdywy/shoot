import test from 'node:test';
import assert from 'node:assert/strict';
import { AIM_CENTER, aimAt, aimResidual, dragShift, shotControl, staminaAt } from '../public/js/control.js';
import { buildSpots } from '../public/js/contest.js';
import {
  createBall, isDecided, holdForValue, judgeRelease, launchAimedShot, releaseErrors,
  releasePoint, spotPosition, stepBall, RIM_H,
} from '../public/js/shot.js';
import { SHOOTERS, getShooter } from '../public/js/shooters.js';

const ERRORS = { power: 0, side: 0 };
function trace(s, spot, lateral, flat = false) {
  const from = releasePoint(spotPosition(spot), s);
  const { velocity, spin } = launchAimedShot(from, s.arc, ERRORS, lateral);
  const ball = createBall(from, velocity, flat ? { ...spin, y: 0 } : spin);
  const len = Math.hypot(from.x, from.z);
  let cross;
  while (!isDecided(ball) && ball.t < 3.5) {
    const py = ball.p.y;
    stepBall(ball);
    if (cross === undefined && py >= RIM_H + 0.45 && ball.p.y < RIM_H + 0.45) {
      cross = (ball.p.x * from.z - ball.p.z * from.x) / len;
    }
  }
  return { cross, made: ball.made, swish: ball.swish };
}

test('left/right aim bends flight; vertical spin adds displacement beyond launch-angle error', () => {
  const s = getShooter('curry');
  for (const spot of buildSpots(2)) {
    for (const sign of [-1, 1]) {
      const lateral = sign * 0.92;
      const bent = trace(s, spot, lateral);
      const flat = trace(s, spot, lateral, true);
      assert.ok(sign * bent.cross > 0.14, JSON.stringify({ spot, sign, bent }));
      assert.ok(sign * (bent.cross - flat.cross) > 0.01, JSON.stringify({ spot, sign, bent, flat }));
    }
  }
});

test('assisted easy mode never requires manual correction in a full contest', () => {
  for (const s of SHOOTERS) {
    for (let n = 0; n < 27; n++) {
      const ctx = shotControl(s, staminaAt(n, 0, 70), n, 'easy');
      assert.equal(aimResidual(aimAt(ctx.sway, 0)), 0);
    }
  }
});

test('normal fatigue meaningfully narrows and speeds timing; practice remains fresh', () => {
  const s = getShooter('curry');
  const fresh = shotControl(s, 1, 0, 'normal');
  const tired = shotControl(s, 0.2, 26, 'normal');
  assert.ok(tired.zoneScale < 0.55 * fresh.zoneScale);
  assert.ok(tired.fill < 0.8 * fresh.fill);
  assert.ok(tired.jumpScale < 0.85);
  assert.deepEqual(shotControl(s, 0.2, 26, 'hard', true), { fill: s.fill, zoneScale: 1, sway: 0, jumpScale: 1 });
});

test('drag can correct either direction; centered perfect shots still swish from every rack and shooter', () => {
  assert.equal(aimResidual(AIM_CENTER), 0);
  assert.equal(aimResidual(-AIM_CENTER), 0);
  for (const s of SHOOTERS) {
    for (const [i, spot] of buildSpots(2).entries()) {
      const ctx = shotControl(s, 0.2, i + 15, 'hard');
      // 390px touch surface, continuous through the drag deadband.
      const distance = Math.sign(-ctx.sway) * (4 + Math.abs(ctx.sway) * 390 * 0.19);
      const aim = aimResidual(aimAt(ctx.sway, dragShift(distance, 390)));
      const ideal = holdForValue(s.target, ctx.fill);
      assert.equal(aim, 0);
      assert.deepEqual(releaseErrors(judgeRelease(ideal, s, ctx), s), ERRORS);
      const { made, swish } = trace(s, spot, aim);
      assert.ok(made && swish, `${s.id}, spot ${i}`);
    }
  }
});
