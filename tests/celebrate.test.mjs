import test from 'node:test';
import assert from 'node:assert/strict';
import { planCelebration, rackSweep, SIGNATURES } from '../public/js/celebrate.js';
import { fxTierFor, FX_BUDGET } from '../public/js/fx.js';
import { Round } from '../public/js/contest.js';

test('misses stay quiet', () => {
  assert.equal(planCelebration({ made: false, perfectRelease: true }), null);
});

test('levels climb from a plain make to a buzzer beater', () => {
  const plain = planCelebration({ made: true, type: 'regular', points: 1 });
  assert.equal(plain.level, 1);
  assert.equal(plain.title, 'BUCKET');
  assert.equal(plain.confetti, 0);
  assert.equal(plain.flash, null);
  assert.equal(planCelebration({ made: true, swish: true, points: 1 }).title, 'SWISH');
  assert.equal(planCelebration({ made: true, type: 'money', points: 2 }).level, 2);
  const perfect = planCelebration({ made: true, perfectRelease: true, swish: true, points: 1 });
  assert.equal(perfect.level, 3);
  assert.equal(perfect.title, 'PERFECT');
  assert.match(perfect.sub, /完美空心/);
  assert.ok(perfect.confetti > 0 && perfect.rays && perfect.hoop.pillar);
  assert.equal(planCelebration({ made: true, perfectRelease: true, type: 'money', points: 2 }).level, 4);
  const buzzer = planCelebration({ made: true, buzzer: true, points: 1 });
  assert.equal(buzzer.level, 5);
  assert.equal(buzzer.title, 'BUZZER BEATER');
  assert.equal(buzzer.flash, 'red');
});

test('streak milestones and shooter signatures', () => {
  assert.equal(planCelebration({ made: true, streak: 3 }).title, 'HEATING UP');
  assert.equal(planCelebration({ made: true, streak: 4 }).level, 1);
  const curry = planCelebration({ made: true, streak: 5, shooter: { id: 'curry' } });
  assert.equal(curry.title, SIGNATURES.curry.title);
  assert.equal(curry.motif, 'moon');
  assert.equal(curry.level, 4);
  assert.equal(planCelebration({ made: true, streak: 5 }).title, 'ON FIRE');
  assert.equal(planCelebration({ made: true, streak: 10 }).level, 5);
  assert.equal(planCelebration({ made: true, streak: 12 }).level, 1);
});

test('practice shots show no points', () => {
  const p = planCelebration({ made: true, practice: true, perfectRelease: true, points: 0 });
  assert.doesNotMatch(p.sub, /分/);
});

test('a full rack made is a sweep, a miss in it is not', () => {
  const round = new Round();
  for (let i = 0; i < 5; i += 1) round.resolve(round.take(), true);
  const last = round.results[4];
  assert.equal(rackSweep(round, last), round.spots[0].moneyRack ? 'money' : 'perfect');
  const r2 = new Round();
  r2.resolve(r2.take(), false);
  for (let i = 0; i < 4; i += 1) r2.resolve(r2.take(), true);
  assert.equal(rackSweep(r2, r2.results[4]), null);
  assert.equal(rackSweep(round, { practice: true }), null);
});

test('effect tiers follow device and settings', () => {
  assert.equal(fxTierFor({}), 'high');
  assert.equal(fxTierFor({ reduced: true }), 'min');
  assert.equal(fxTierFor({ coarse: true, cores: 2 }), 'low');
  assert.equal(fxTierFor({ coarse: true, cores: 4, memory: 4 }), 'high');
  assert.equal(fxTierFor({ coarse: true, memory: 2 }), 'low');
  assert.equal(fxTierFor({ coarse: true, cores: 8, memory: 8 }), 'high');
  assert.equal(fxTierFor({ query: '?fx=low' }), 'low');
  assert.equal(FX_BUDGET.min, 0);
});
