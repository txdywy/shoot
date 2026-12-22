import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createQuality} from '../public/js/scene.js';

function simulate(config = {}) {
  const changes = [];
  const q = createQuality({setPixelRatio: (v) => changes.push(v)}, {dpr: 3, coarse: true, forced: 0, ...config});
  let elapsed = 0;
  const frames = (count, seconds) => {
    for (let i = 0; i < count; i += 1) {
      elapsed += seconds * 1000;
      q.sample(seconds, elapsed);
    }
  };
  return {q, changes, frames};
}

test('sustained slowdown can reduce render size and real headroom restores original sharpness', () => {
  const {q, changes, frames} = simulate();
  frames(95, .03);
  assert.equal(q.level, 1.25);
  frames(600, 1/60);
  assert.equal(q.level, 1.5);
  assert.deepEqual(changes.slice(0, 3), [1.5, 1.25, 1.5]);
  frames(600, 1/60);
  assert.equal(q.level, 2);
});

test('isolated main-thread spike, hidden gap, and sustained load respect the 1x sharpness floor', () => {
  const {q, changes, frames} = simulate();
  frames(60, 1/60); frames(1, .1); frames(60, 1/60);
  frames(1, 3);
  frames(60, 1/60);
  assert.deepEqual(changes, [1.5]);
  frames(280, .035);
  assert.equal(q.level, 1);
  assert.deepEqual(changes, [1.5, 1.25, 1]);
});

test('manual DPR and a display below 1x stay fixed', () => {
  for (const cfg of [{forced:.85},{dpr:.9}]) {
    const {q, changes, frames} = simulate(cfg);
    frames(380,.04);frames(480,1/60);
    assert.deepEqual(changes,[cfg.forced??cfg.dpr]);
    assert.equal(q.level,cfg.forced??cfg.dpr);
  }
});

test('severe foreground stutter downshifts quickly instead of treating every spike as tab wake', () => {
  const {q, changes, frames} = simulate();
  for (let i = 0; i < 24; i += 1) {
    frames(2, .065);
    frames(1, .24);
  }
  assert.equal(q.level, 1);
  assert.deepEqual(changes, [1.5, 1.25, 1]);
});

test('a level that keeps proving too slow is retried less and less often', () => {
  const {q, changes, frames} = simulate({coarse: false, dpr: 2});
  // Start at 2x. Every time 2x is reached it is too slow again.
  const cycle = () => { frames(200, .025); frames(1200, 1/60); };
  cycle(); cycle(); cycle();
  const ups = changes.filter((v, i) => i && v > changes[i - 1]).length;
  const downs = changes.filter((v, i) => i && v < changes[i - 1]).length;
  assert.ok(downs >= 2);
  // Without back-off each 20 s calm spell would climb straight back to 2x.
  const before = changes.length;
  frames(200, .025);
  frames(4 * 82, 1/60); // ~5.5 s: enough for a fresh level, not a struck one
  assert.ok(q.level < 2);
  assert.ok(ups <= downs);
  assert.ok(changes.length >= before);
});

test('skipped celebration frames keep the slow-device measurement instead of resetting it', () => {
  const changes = [];
  const q = createQuality({setPixelRatio: (v) => changes.push(v)}, {dpr: 3, coarse: true, forced: 0});
  let at = 0;
  // 一直 30ms 一帧，每 2.4 秒进一球，其中 1.2 秒在庆祝
  for (let cycle = 0; cycle < 20; cycle += 1) {
    for (let i = 0; i < 40; i += 1) { at += 30; q.sample(.03, at); }
    for (let i = 0; i < 40; i += 1) { at += 30; q.skip(at); }
  }
  assert.ok(q.level < 1.5, `level stayed at ${q.level}`);
});

test('a 30 fps cap (iOS low power mode) gives sharpness back instead of leaving the picture blurry', () => {
  const {q, changes, frames} = simulate();
  frames(330, 1/30);
  assert.deepEqual(changes, [1.5, 1.25, 1, 1.5]);
  frames(900, 1/30);
  assert.equal(q.level, 1.5, 'and it does not keep trying');
  assert.equal(changes.length, 4);
  // 关掉低电量模式后照常工作：流畅时能升，真的吃力时还能降
  frames(700, 1/60);
  assert.equal(q.level, 2);
  frames(200, .045);
  assert.ok(q.level < 2);
});

test('a phone that gains from lower resolution keeps the lower resolution', () => {
  const {q, frames} = simulate();
  while (q.level > 1) frames(41, 1/30);
  frames(300, 1/45);
  assert.equal(q.level, 1);
});

test('a capped phone that drops a few frames now and then stays sharp', () => {
  const {q, changes, frames} = simulate();
  frames(330, 1/30);
  assert.equal(q.level, 1.5);
  for (let i = 0; i < 9; i += 1) { frames(3, 1/15); frames(597, 1/30); }
  assert.equal(q.level, 1.5);
  assert.equal(changes.length, 4, 'no visible resolution switches either');
});

test('after a genuinely heavy spell a capped phone climbs back to the sharpness it had proven', () => {
  const {q, frames} = simulate();
  frames(330, 1/30);
  frames(200, .05);
  assert.ok(q.level < 1.5);
  frames(700, 1/30);
  assert.equal(q.level, 1.5);
  // 真的一直吃力就不再硬撑
  frames(600, .05);
  assert.equal(q.level, 1);
});
