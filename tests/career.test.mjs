import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGES, badgeCard, badgeStrip, createCareer, nextBadge } from '../public/js/career.js';
import { createRecords } from '../public/js/records.js';

function memory(initial = {}) {
  const raw = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    raw,
    get: (k, d) => (raw.has(k) ? JSON.parse(raw.get(k)) : d),
    set: (k, v) => raw.set(k, JSON.stringify(v)),
  };
}
const ids = (list) => list.map((b) => b.id);
const on = (career) => career.summary().list.filter((b) => b.unlocked).map((b) => b.id);

test('badges unlock once, on the save after the feat, and survive a reload', () => {
  const store = memory();
  const c = createCareer(store);
  assert.deepEqual(on(c), []);
  c.shot({ made: false });
  assert.deepEqual(c.save(), []);
  c.shot({ made: true, perfect: true, streak: 1 });
  assert.deepEqual(ids(c.save()), ['first']);
  assert.deepEqual(c.save(), []);
  const again = createCareer(store);
  const s = again.summary();
  assert.deepEqual([s.shots, s.made, s.perfect, s.accuracy], [2, 1, 1, 50]);
  assert.equal(s.list.find((b) => b.id === 'first').fresh, true);
  again.seen(['first']);
  assert.equal(again.summary().list.find((b) => b.id === 'first').fresh, false);
});

test('every badge can be reached through real play events', () => {
  const store = memory();
  const c = createCareer(store);
  for (let i = 1; i <= 1000; i += 1) c.shot({ made: true, perfect: true, streak: i, sweep: i === 5, clutch: i === 9, logo: i <= 10, apexStreak: Math.min(i, 3) });
  for (let i = 0; i < 10; i += 1) c.round({ id: `p${i}`, score: 31, perfects: 12 });
  c.world();
  c.daily(7);
  for (let i = 0; i < 3; i += 1) c.title('curry', i ? 'easy' : 'hard');
  assert.deepEqual(ids(c.save()).sort(), ids(BADGES).sort());
  assert.deepEqual(c.summary().champions, [['curry', 3]]);
  assert.equal(nextBadge(c.summary().list), null);
});

test('scores from before the honours room count, quietly', () => {
  const store = memory({
    bests: { bird: 26 }, jumpBest: { world: { kobe: 80 } }, titles: { curry: 2, dirk: 1 },
    jumpChart: { curry: { ft: [8, 10], logo: [3, 9] }, bad: null },
  });
  createRecords(store);
  const c = createCareer(store);
  const s = c.summary();
  assert.deepEqual([s.made, s.shots, s.logos, s.roundBest, s.worlds, s.titles], [11, 19, 3, 26, 1, 3]);
  assert.deepEqual(on(c).sort(), ['champ', 'dynasty', 'first', 'score20', 'world'].sort());
  assert.equal(s.list.some((b) => b.fresh), false);
  assert.deepEqual(c.save(), []);
});

test('two tabs add up instead of overwriting each other', () => {
  const store = memory();
  const a = createCareer(store);
  const b = createCareer(store);
  a.shot({ made: true, streak: 4 });
  b.shot({ made: true, streak: 2 });
  a.save();
  b.save();
  const s = createCareer(store).summary();
  assert.deepEqual([s.made, s.streak], [2, 4]);
});

test('a damaged or missing store never breaks the page', () => {
  for (const bad of ['oops', 7, [], { made: 'x', used: 'curry', badges: ['nope', 'first', 'first'] }]) {
    const c = createCareer(memory({ career: bad, titles: 'x' }));
    assert.equal(c.summary().list.length, BADGES.length);
  }
  const c = createCareer({ get: (k, d) => d, set() {} });
  c.shot({ made: true });
  assert.doesNotThrow(() => c.save());
});

test('the nearest badge is suggested and cards show progress', () => {
  const c = createCareer(memory());
  for (let i = 0; i < 90; i += 1) c.shot({ made: true, streak: 1 });
  c.save();
  const { list } = c.summary();
  assert.equal(nextBadge(list).id, 'hundred');
  assert.match(badgeCard(list.find((b) => b.id === 'hundred')), /90\/100/);
  assert.match(badgeStrip([BADGES[0]]), /开张/);
});
