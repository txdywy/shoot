import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staminaAt, shotControl, dragShift, aimAt } from '../public/js/control.js';
import { judgeRelease, holdForValue } from '../public/js/shot.js';
import { SHOOTERS, getShooter } from '../public/js/shooters.js';

test('fatigue decreases gradually with round time and shots and resets per round', () => {
  assert.equal(staminaAt(0, 70, 70), 1);
  assert.ok(staminaAt(0, 35, 70) < 1);
  assert.ok(staminaAt(14, 35, 70) < staminaAt(0, 35, 70));
  assert.equal(staminaAt(27, 0, 70), 0.2);
  assert.equal(staminaAt(27, 0, Infinity, true), 1);
  assert.ok(shotControl(getShooter('kobe'), 0.2, 1, 'normal').zoneScale >
    shotControl(getShooter('curry'), 0.2, 1, 'normal').zoneScale);
  for (const shooter of SHOOTERS) {
    const fresh = shotControl(shooter, 1, 1, 'normal');
    const tired = shotControl(shooter, 0.2, 1, 'normal');
    assert.equal(fresh.fill, shooter.fill);
    assert.ok(tired.fill < fresh.fill && tired.zoneScale < fresh.zoneScale);
    assert.ok(Math.abs(tired.sway) > Math.abs(fresh.sway));
    const ideal = holdForValue(shooter.target, tired.fill);
    assert.equal(judgeRelease(ideal, shooter, tired).grade, 'perfect');
    assert.ok(judgeRelease(ideal, shooter, tired).zoneMs < judgeRelease(ideal, shooter, fresh).zoneMs);
  }
});

test('left and right movement corrects shot aim without requiring a drag', () => {
  assert.equal(dragShift(2, 390), 0);
  assert.ok(dragShift(-30, 390) < 0);
  assert.ok(dragShift(30, 390) > 0);
  assert.equal(aimAt(0.4, -0.4, false), 0);
  assert.ok(aimAt(0.4, 0, true) < aimAt(0.4, 0, false));
  assert.equal(aimAt(0.99, 1.65, false), 1);
  assert.equal(aimAt(-0.99, -1.65, false), -1);
});
