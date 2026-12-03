import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARGE_SCALE, shotControl } from '../public/js/control.js';
import { getShooter } from '../public/js/shooters.js';

test('normal fatigue meaningfully narrows and speeds timing; practice remains fresh', () => {
  const s = getShooter('curry');
  const fresh = shotControl(s, 1, 0, 'normal');
  const tired = shotControl(s, 0.2, 26, 'normal');
  assert.ok(tired.zoneScale < 0.55 * fresh.zoneScale);
  assert.ok(tired.fill < 0.8 * fresh.fill);
  assert.ok(tired.jumpScale < 0.85);
  assert.deepEqual(shotControl(s, 0.2, 0.73, 'hard', true), {...shotControl(s, 1, 0.73, 'hard'), fill: s.fill * CHARGE_SCALE, zoneScale: 1, jumpScale: 1});
});
