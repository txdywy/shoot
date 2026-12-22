import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../public/js/records.js';

function memory(initial = {}) {
  const raw = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    raw,
    get: (k, d) => (raw.has(k) ? JSON.parse(raw.get(k)) : d),
    set: (k, v) => raw.set(k, JSON.stringify(v)),
  };
}

test('each difficulty keeps its own best and survives a reload', () => {
  const store = memory();
  const r = createRecords(store);
  assert.equal(r.any(), false);
  assert.equal(r.save('easy', 'contest', 'curry', 24), true);
  assert.equal(r.save('hard', 'contest', 'curry', 11), true, 'a high easy score does not hide the hard one');
  assert.equal(r.save('hard', 'contest', 'curry', 11), false, 'a tie is not a record');
  assert.equal(r.save('hard', 'contest', 'bird', 15), true);
  const again = createRecords(store);
  assert.equal(again.get('easy', 'contest', 'curry'), 24);
  assert.equal(again.get('hard', 'contest', 'curry'), 11);
  assert.equal(again.get('normal', 'contest', 'curry'), 0);
  assert.deepEqual(again.top('hard'), { id: 'bird', score: 15 });
  assert.equal(again.top('normal'), null);
  assert.equal(again.any(), true);
});

test('world tour keeps the fastest time, the clock keeps the highest score', () => {
  const r = createRecords(memory());
  assert.equal(r.save('normal', 'world', 'kobe', 80.2), true);
  assert.equal(r.save('normal', 'world', 'kobe', 85), false);
  assert.equal(r.save('normal', 'world', 'kobe', 71.4), true);
  assert.equal(r.get('normal', 'world', 'kobe'), 71.4);
  assert.equal(r.save('normal', 'clock', 'kobe', 30), true);
  assert.equal(r.save('normal', 'clock', 'kobe', 29), false);
  assert.equal(r.save('normal', 'clock', 'dirk', 0), false, 'zero is not a record');
});

test('old scores move to easy once, and the old keys stay untouched', () => {
  const old = {
    bests: { curry: 20, dirk: 17 }, best: { id: 'lebron', score: 22 },
    jumpBest: { world: { kobe: 90.5 }, clock: { kobe: 41 } },
  };
  const store = memory(old);
  const r = createRecords(store);
  assert.deepEqual(r.top('easy'), { id: 'lebron', score: 22 });
  assert.equal(r.get('easy', 'contest', 'dirk'), 17);
  assert.equal(r.get('easy', 'world', 'kobe'), 90.5);
  assert.equal(r.get('easy', 'clock', 'kobe'), 41);
  assert.equal(r.get('hard', 'contest', 'curry'), 0);
  for (const [k, v] of Object.entries(old)) assert.deepEqual(store.get(k), v);
  r.save('easy', 'contest', 'curry', 25);
  assert.equal(createRecords(store).get('easy', 'contest', 'curry'), 25, 'migration does not run twice');
});

test('broken or partial saves do not crash the game', () => {
  for (const records of [5, 'x', [], { easy: null }, { hard: { contest: { curry: 'abc', bird: 12 } } }]) {
    const r = createRecords(memory({ records, bests: null, best: 7, jumpBest: 'no' }));
    assert.equal(r.get('hard', 'contest', 'curry'), 0);
    assert.equal(r.save('hard', 'contest', 'curry', 9), true);
  }
});

test('two open tabs keep each other\'s records', () => {
  const store = memory();
  const a = createRecords(store);
  const b = createRecords(store);
  a.save('easy', 'contest', 'curry', 30);
  assert.equal(b.save('hard', 'contest', 'bird', 12), true);
  assert.equal(b.save('easy', 'contest', 'curry', 28), false, 'the other tab already did better');
  const later = createRecords(store);
  assert.equal(later.get('easy', 'contest', 'curry'), 30);
  assert.equal(later.get('hard', 'contest', 'bird'), 12);
});
