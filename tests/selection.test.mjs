import assert from 'node:assert/strict';
import test from 'node:test';
import { rosterMatches, pickContestOpponents } from '../public/js/selection.js';
import { SHOOTERS } from '../public/js/shooters.js';

const shooters = [
  { id: 'peja', nameCn: '佩贾·斯托贾科维奇', nameEn: 'Peja Stojaković', teamCode: 'SAC', number: '16', era: '2000s', contestTitles: [2002, 2003], aliases: ['斯杜加科维奇'] },
  { id: 'hornacek', nameCn: '杰夫·霍纳塞克', nameEn: 'Jeff Hornacek', teamCode: 'UTA', era: 'classic', contestTitles: [1998, 2000] },
  { id: 'miller', nameCn: '雷吉·米勒', nameEn: 'Reggie Miller', teamCode: 'IND', era: 'classic', contestTitles: [] },
];
const ids = opts => rosterMatches(shooters, opts).map(s => s.id);

test('roster recognizes accents, alternative Chinese names, numbers and team codes', () => {
  for (const query of ['Stojakovic', 'STOJAKOVIĆ', '斯杜加科维奇', '佩贾 SAC', '16 SAC']) assert.deepEqual(ids({ query }), ['peja']);
  assert.deepEqual(ids({ query: 'Jeff Hor' }), ['hornacek']);
  assert.deepEqual(ids({ query: '米勒    ' }), ['miller']);
});
test('era and championship filters intersect without rearranging the original picks', () => {
  assert.deepEqual(ids({ era: 'classic', champions: true }), ['hornacek']);
  assert.deepEqual(ids({ era: '2000s', query: 'UTA' }), []);
  assert.deepEqual(ids({ era: 'all' }), ['peja', 'hornacek', 'miller']);
});

test('even a repeated random seed makes a seven-opponent field from four eras, without the player', () => {
  for (const { id } of SHOOTERS) {
    const opponents = pickContestOpponents(SHOOTERS, id, () => .24);
    assert.equal(opponents.length, 7);
    assert.equal(new Set(opponents.map(opp => opp.id)).size, 7);
    assert.ok(opponents.every(opp => opp.id !== id));
    assert.equal(new Set(opponents.map(opp => opp.era)).size, 4);
  }
});
