import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_MODES, createDaily, dailyHint, dailySpec, dailyVerdict, dayKey, dayNumber, goalsFor, starsFor,
} from '../public/js/daily.js';
import { SHOOTERS } from '../public/js/shooters.js';

const ids = SHOOTERS.map((s) => s.id);
function memory(initial = {}) {
  const raw = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return { get: (k, d) => (raw.has(k) ? JSON.parse(raw.get(k)) : d), set: (k, v) => raw.set(k, JSON.stringify(v)) };
}

test('the day turns over at midnight in Beijing', () => {
  assert.equal(dayKey(dayNumber(Date.UTC(2026, 11, 23, 15, 59, 59))), '2026-12-23');
  assert.equal(dayKey(dayNumber(Date.UTC(2026, 11, 23, 16, 0, 0))), '2026-12-24');
});

test('a day has one fixed task, nobody repeats inside a cycle, and neighbours differ', () => {
  const start = dayNumber(Date.UTC(2026, 11, 23));
  assert.deepEqual(dailySpec(start, ids), dailySpec(start, ids));
  const first = Math.ceil(start / ids.length) * ids.length;
  assert.equal(new Set(Array.from({ length: ids.length }, (_, i) => dailySpec(first + i, ids).shooter)).size, ids.length);
  const modes = new Set();
  for (let i = 0; i < 400; i += 1) {
    const a = dailySpec(start + i, ids);
    modes.add(a.mode);
    assert.notEqual(a.shooter, dailySpec(start + i + 1, ids).shooter);
    assert.ok(DAILY_MODES[a.mode] && a.moneyRack >= 0 && a.moneyRack < 5);
  }
  assert.equal(modes.size, 4);
  assert.equal(dailySpec(dayNumber(Date.UTC(2026, 11, 21, 4)), ids).mode, 'contest', 'Monday');
});

test('goals rise with stars and ease with difficulty', () => {
  for (const [mode, { less }] of Object.entries(DAILY_MODES)) {
    for (const d of ['easy', 'normal', 'hard']) {
      const [a, b, c] = goalsFor(mode, d);
      assert.ok(less ? a > b && b > c : a < b && b < c, `${mode} ${d}`);
      assert.deepEqual([a, b, c].map((g) => starsFor(mode, d, g)), [1, 2, 3]);
      assert.equal(starsFor(mode, d, less ? a + 0.1 : a - 1), 0);
    }
    assert.ok(less ? goalsFor(mode, 'hard')[0] > goalsFor(mode, 'easy')[0] : goalsFor(mode, 'hard')[0] < goalsFor(mode, 'easy')[0]);
  }
  assert.equal(starsFor('world', 'easy', 0), 0, 'an unfinished tour earns nothing');
});

test('clearing days in a row builds the streak, a retry does not, and a gap restarts it', () => {
  const store = memory();
  const d = createDaily(store);
  const spec = (day) => ({ day, key: dayKey(day), mode: 'contest' });
  assert.equal(d.finish(spec(100), 'easy', 9).stars, 0);
  assert.equal(d.status(100).streak, 0);
  assert.deepEqual([d.finish(spec(100), 'easy', 17).streak, d.finish(spec(100), 'easy', 25).streak], [1, 1]);
  assert.equal(d.finish(spec(100), 'easy', 16).best.best, 25, 'the best try stays');
  assert.deepEqual([d.status(100).stars, d.status(100).tries], [2, 4]);
  assert.equal(d.status(101).streak, 1, 'still alive the next day');
  assert.equal(d.finish(spec(101), 'hard', 11).streak, 2);
  assert.equal(d.status(103).streak, 0);
  assert.equal(d.finish(spec(103), 'easy', 40).streak, 1);
  assert.equal(createDaily(store).status(103).bestStreak, 2);
  assert.deepEqual(d.week(103).map((x) => x.stars), [0, 0, 0, 2, 1, 0, 3]);
  // 跨零点打完昨天的题：不会把连续天数弄乱
  assert.equal(d.finish(spec(102), 'easy', 20).streak, 1);
});

test('faster is better on the tour, and old or damaged data is harmless', () => {
  const d = createDaily(memory());
  const spec = { day: 5, key: dayKey(5), mode: 'world' };
  d.finish(spec, 'easy', 60.2);
  assert.equal(d.finish(spec, 'easy', 55.1).best.best, 55.1);
  assert.equal(d.finish(spec, 'easy', 70).best.best, 55.1);
  for (const bad of ['x', 3, { days: 4 }, { days: { nope: 1, '2026-01-01': null }, streak: -2 }]) {
    assert.equal(createDaily(memory({ daily: bad })).status(9).streak, 0);
  }
  const store = memory();
  const many = createDaily(store);
  for (let i = 1; i <= 90; i += 1) many.finish({ day: i, key: dayKey(i), mode: 'contest' }, 'easy', 20);
  assert.equal(Object.keys(store.get('daily').days).length, 60);
  assert.equal(many.status(90).streak, 90);
});

test('the lines say what is still needed', () => {
  assert.equal(dailyHint('contest', 'easy', 0), '再得 16 分 ★');
  assert.equal(dailyHint('contest', 'easy', 20), '再得 4 分 ★★');
  assert.equal(dailyHint('contest', 'easy', 33), '★★★ 到手');
  assert.equal(dailyHint('world', 'easy', 41), '52 秒内 ★★');
  assert.equal(dailyHint('world', 'easy', 99), '先走完一圈');
  assert.match(dailyVerdict('contest', 'easy', 12, { stars: 0 }), /多 4 分就过关/);
  assert.match(dailyVerdict('world', 'easy', 60, { stars: 1, streak: 3 }), /连续 3 天.*快 8.0 秒/);
});
