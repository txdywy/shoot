import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOOTERS } from '../public/js/shooters.js';
import { buildSpots } from '../public/js/contest.js';
import { JUMP_SPOTS, jumpShooter } from '../public/js/jumpshot.js';
import { shotControl } from '../public/js/control.js';
import {
  PERFECT_REACH, PERFECT_REACH_JUMP, createBall, isDecided, launchReticleShot, perfectAim, releasePoint, spotPosition, stepBall,
} from '../public/js/shot.js';

const NONE = { power: 0, side: 0 };
function makes(shooter, spot, x, y) {
  const from = releasePoint(spot, shooter);
  const { velocity, spin } = launchReticleShot(from, shooter.arc, NONE, x, y, 0);
  const ball = createBall(from, velocity, spin);
  while (!isDecided(ball)) stepBall(ball);
  return ball.made;
}

// 准星压在“对准了”的最外圈，绕一圈 8 个方向
function edge(difficulty, k) {
  const r = shotControl(SHOOTERS[0], 1, 0.5, difficulty).aimTolerance;
  return [r * Math.cos((k * Math.PI) / 4), r * Math.sin((k * Math.PI) / 4)];
}

test('a perfect release always goes in: every shooter, contest spot, difficulty and aim the game calls centred', () => {
  let rescued = 0;
  for (const s of SHOOTERS) {
    for (const spot of buildSpots().map(spotPosition)) {
      for (let k = 0; k < 8; k += 1) {
        for (const difficulty of ['easy', 'normal', 'hard']) {
          const [x, y] = edge(difficulty, k);
          const aim = perfectAim(x, y, PERFECT_REACH);
          assert.ok(makes(s, spot, aim.x, aim.y), `${s.id} ${difficulty} ${k}`);
        }
        rescued += !makes(s, spot, ...edge('easy', k));
      }
    }
  }
  assert.ok(rescued > 0, 'without the clamp the easy tolerance really does miss');
});

test('the same promise holds for apex jump shots from all 16 spots', () => {
  for (const s of SHOOTERS.map(jumpShooter)) {
    for (const spot of JUMP_SPOTS) {
      for (let k = 0; k < 8; k += 1) {
        const aim = perfectAim(...edge('easy', k), PERFECT_REACH_JUMP);
        assert.ok(makes(s, spot, aim.x, aim.y), `${s.id} ${spot.id} ${k}`);
      }
    }
  }
});

test('aim inside the safe radius is left exactly where the player put it', () => {
  assert.deepEqual(perfectAim(0.1, -0.2), { x: 0.1, y: -0.2 });
  const far = perfectAim(3, 4, 0.5);
  assert.ok(Math.abs(Math.hypot(far.x, far.y) - 0.5) < 1e-12 && Math.abs(far.x / far.y - 0.75) < 1e-9);
});
