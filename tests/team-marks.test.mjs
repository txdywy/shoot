import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTeamMark } from '../public/js/team-marks.js';
import { portraitMarkup } from '../public/js/portraits.js';
import { SHOOTERS } from '../public/js/shooters.js';

const internals = node => JSON.stringify(node.children);
const doc = { createElementNS(ns, tag) {
  assert.equal(ns, 'http://www.w3.org/2000/svg');
  return { tag, attrs: {}, children: [], setAttribute(key, value) { this.attrs[key] = value; },
    appendChild(node) { this.children.push(node); return node; } };
} };
const team = (name, opts) => createTeamMark(name, { doc, ...opts });
const eraCodes = ('GSW SEA IND BOS DAL POR CHI LAL SAC UTA MIA ORL CLE WSB DEN PHX TOR MIN SAS HOU BKN NJN ATL LAC OKC').split(' ');

test('original pennants cover every roster code and are visually distinct', () => {
  assert.equal(new Set(eraCodes.map(code => internals(team(code)))).size, eraCodes.length);
  const fallback = internals(team('not-a-team'));
  for (const shooter of SHOOTERS) {
    assert.notEqual(internals(team(shooter.teamCode || shooter.team)), fallback, shooter.id);
  }
  for (const [alias, code] of [['Seattle SuperSonics', 'SEA'], ['Utah Jazz', 'UTA'],
    ['portland trail blazers', 'POR'], ['Golden State Warriors', 'GSW']]) {
    assert.equal(internals(team(alias)), internals(team(code)));
  }
});

test('team marks are decorative, self-contained, and do not interpolate team data', () => {
  const mark = team('"><image href="https://untrusted.invalid', { className: 'custom-mark' });
  assert.equal(mark.attrs.class, 'custom-mark');
  assert.equal(mark.attrs['aria-hidden'], 'true');
  assert.equal(mark.attrs.focusable, 'false');
  assert.equal(internals(mark), internals(team(null)));
  assert.doesNotMatch(JSON.stringify(mark), /untrusted|href|image|foreignobject/i);
});

test('historical portrait silhouettes differ, fallback is deterministic with varied features', () => {
  const curated = 'peja hornacek scott horry terry durant harden'.split(' ');
  const ready = id => portraitMarkup({ id });
  assert.equal(new Set(curated.map(ready)).size, curated.length);
  const future = Array.from({ length: 30 }, (_, n) => 'future-player-' + n);
  const art = future.map(ready);
  assert.deepEqual(future.map(ready), art);
  assert.equal(new Set(art).size, future.length);
  art.forEach(frame => assert.notEqual(frame, ready('curry')));
});

test('throwback variants use their year palette without changing the emblem', () => {
  const early = team('HOU', { year: 1994 });
  const late = team('HOU', { year: 2018 });
  assert.notEqual(early.children[0].attrs.fill, late.children[0].attrs.fill);
  assert.equal(JSON.stringify(early.children.slice(2)), JSON.stringify(late.children.slice(2)));
});
