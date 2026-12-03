import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staminaAt, shotControl, dragShift, aimAt, aimResidual, drawBias, cpuShooter, shotHandSign, baseEyeHeight, jumpTiming, CHARGE_SCALE, GRAB_SEC, MOVE_SEC, MOVE_LEAD_SEC, AIM_SEC, beginGesture, chargeElapsed, chargeDeadline, updateGesture, keyboardAimShift } from '../public/js/control.js';
import { makeRng, simulateRound } from '../public/js/contest.js';
import { judgeRelease, holdForValue, G } from '../public/js/shot.js';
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
    assert.equal(fresh.fill, shooter.fill * CHARGE_SCALE);
    assert.ok(tired.fill < fresh.fill && tired.zoneScale < fresh.zoneScale);
    assert.equal(tired.sway, fresh.sway);
    const ideal = holdForValue(shooter.target, tired.fill);
    assert.equal(judgeRelease(ideal, shooter, tired).grade, 'perfect');
    assert.ok(judgeRelease(ideal, shooter, tired).zoneMs < judgeRelease(ideal, shooter, fresh).zoneMs);
  }
});

test('left and right movement corrects a shot bias', () => {
  assert.equal(dragShift(2, 390), 0);
  assert.ok(dragShift(-30, 390) < 0);
  assert.ok(dragShift(30, 390) > 0);
  assert.equal(aimAt(0.4, -0.4, false), 0);
  assert.equal(aimAt(0.99, 1.65, false), 1);
  assert.equal(aimAt(-0.99, -1.65, false), -1);
});

test('every difficulty and practice starts well outside center, and cancel never rerolls', () => {
  const g = {};
  const pre = drawBias(g, () => 0.18);
  assert.equal(drawBias(g, () => 0.77), pre);
  g.biasSample = null;
  assert.equal(drawBias(g, () => 0.77), 0.77);
  for (const difficulty of ['easy','normal','hard']) {
    for (const practice of [false, true]) {
      for (const sample of [0, 0.23, 0.49, 0.5, 0.71, 0.999]) {
        const c = shotControl(SHOOTERS[0], 0.6, sample, difficulty, practice);
        assert.ok(Math.abs(c.sway) >= 0.42 && Math.abs(c.sway) > c.aimCenter);
        assert.equal(Math.sign(c.sway), sample < 0.5 ? -1 : 1);
        assert.notEqual(aimResidual(aimAt(c.sway, 0), c.aimCenter), 0);
        assert.equal(aimResidual(aimAt(c.sway, Math.round(-c.sway / 0.13) * 0.13), c.aimCenter), 0);
      }
    }
  }
});

test('entire 27-shot round fits 70 seconds across shooters, including six moves, 20 pickups and a 500ms aim phase and 250ms extra per shot', () => {
  for (const s of SHOOTERS) {
    let t = 0.15;
    for (let n = 0; n < 27; n++) {
      const ctx = shotControl(s, 1, n / 27, 'normal');
      // Fresh pace throughout is the conservative case; fatigue speeds up the meter.
      t += AIM_SEC + holdForValue(s.target, ctx.fill) + 0.25;
      if ([4,9,10,15,16,21].includes(n)) t += MOVE_LEAD_SEC + MOVE_SEC;
      else if (n < 26) t += GRAB_SEC;
    }
    assert.ok(t < 66, `${s.id}: ${t.toFixed(2)}s`);
  }
});

test('apex matches the timing target and fresh release height at both corner and deep distances', () => {
  for (const shooter of SHOOTERS) {
    for (const distance of [7.3, 9.6]) {
      const target = holdForValue(shooter.target, shooter.fill * CHARGE_SCALE);
      const jump = shooter.motion.jump;
      const plan = jumpTiming(target, jump, G);
      assert.ok(plan.takeoff > 0);
      assert.ok(Math.abs(plan.takeoff + plan.tUp - target) < 1e-10);
      const y = baseEyeHeight(shooter.release, jump, 2.95, distance, 0.18, 0.67) + jump;
      const a = Math.atan2(2.95 - y, distance);
      assert.ok(Math.abs(y + 0.18 * Math.cos(a) + 0.67 * Math.sin(a) - shooter.release) < 1e-6);
    }
  }
  assert.equal(shotHandSign({shootHand:'left'}), -1);
  assert.equal(shotHandSign({shootHand:'right'}), 1);
});

test('CPU difficulty lowers casual pressure while preserving baseline hard competition', () => {
  const s = getShooter('curry');
  const mean = (difficulty) => Array.from({length: 300}, (_, n) => simulateRound(cpuShooter(s, difficulty), makeRng(n)).score).reduce((a,b) => a+b,0)/300;
  assert.ok(mean('easy') + 2 < mean('normal'));
  assert.ok(mean('normal') + 1 < mean('hard'));
  assert.equal(cpuShooter(s, 'hard').ai, s.ai);
});

test('aim lock freezes once and power time uses the deadline even under a late frame', () => {
  const h = beginGesture(10);
  assert.equal(h.chargeAt, 10.5);
  assert.equal(chargeElapsed(h, 10.499), 0);
  assert.equal(chargeElapsed(h, 10.5), 0);
  assert.equal(updateGesture(h, 10.499, -0.4), false);
  assert.equal(h.lockedAim, null);
  assert.equal(updateGesture(h, 10.65, 0.08), true);
  assert.ok(Math.abs(chargeElapsed(h, 10.65) - 0.15) < 1e-9);
  assert.equal(updateGesture(h, 10.8, -0.82), false);
  assert.equal(h.lockedAim, 0.08);
  assert.equal(chargeDeadline(h, 1.05), 11.55);
});

test('keyboard can correct the most offset hard-mode ball within the aiming window', () => {
  for (const sign of [-1, 1]) {
    const sway = sign * 0.89;
    const nudge = keyboardAimShift(sway, 0, -sign, 0, true);
    const move = keyboardAimShift(sway, nudge, -sign, 0.25);
    assert.equal(aimAt(sway, move), 0);
    assert.equal(keyboardAimShift(sway, move, -sign, 0.25), move);
  }
});
