import assert from 'node:assert/strict';
import test from 'node:test';
import { Round, ROUND_SECONDS, buildSpots } from '../public/js/contest.js';
import { deepPosition, stationPosition } from '../public/js/shot.js';
import { paintResult, resultDecoration, summarizeRound } from '../public/js/result.js';

test('round receipt preserves scoring, signed gap, groups, unused balls and release-order streak', () => {
  const round = new Round({ moneyRack: 0 });
  const shots = Array.from({ length: 6 }, () => round.take());
  [4, 1, 3, 5, 2, 0].forEach(i => round.resolve(shots[i], i !== 2));
  round.timeLeft = 53.2;
  const report = summarizeRound({ round, seconds: ROUND_SECONDS, target: 10, previousBest: 6 });
  assert.equal(report.score, 9);
  assert.equal(report.maximum, 40);
  assert.equal(report.accuracy, 83);
  assert.equal(report.bestStreak, 3);
  assert.equal(report.outcome, '落后 1 分');
  assert.equal(report.mood, 'record', 'record and target gap are independent messages');
  assert.equal(report.duration, 17);
  assert.equal(report.remaining, 21);
  assert.deepEqual(report.racks[0], { label: '1号架 · 花球', made: 4, total: 5, points: 8 });
  assert.deepEqual(report.racks[1], { label: '2号架', made: 1, total: 5, points: 1 });
  assert.equal(report.racks.filter(rack => rack.label.endsWith('超远')).length, 2);
});

test('empty, tied and leading rounds never invent records or undefined statistics', () => {
  const round = new Round();
  const render = (target, previousBest) => summarizeRound({ round, seconds: ROUND_SECONDS, target, previousBest });
  assert.equal(render(null, 0).accuracy, null);
  assert.equal(render(null, 0).bestStreak, 0);
  assert.equal(render(null, 0).record, false);
  assert.equal(render(null, 0).mood, 'close');
  round.resolve(round.take(), true);
  assert.equal(render(1, 1).mood, 'tie');
  assert.equal(render(0, 1).mood, 'lead');
});

test('champion, record and defeat have distinct decorative vector art; dynamic text stays text', () => {
  const looks = ['champion', 'record', 'advance', 'close', 'podium', 'round', 'tie', 'lead'].map(mood => resultDecoration(mood));
  assert.ok(looks.every(look => look.art.includes('aria-hidden="true"')));
  assert.equal(new Set(looks.map(look => look.heading)).size, looks.length);
  assert.notEqual(looks[0].art, looks[3].art);
  const nodes = new Map();
  const host = { dataset: {}, hidden: true, querySelector(key) {
    if (!nodes.has(key)) nodes.set(key, {});
    return nodes.get(key);
  } };
  paintResult(host, 'champion', { caption: '<i>record</i>' });
  assert.equal(host.hidden, false);
  assert.equal(host.dataset.mood, 'champion');
  assert.equal(nodes.get('[data-result-caption]').textContent, '<i>record</i>');
  assert.ok(!nodes.get('[data-result-art]').innerHTML.includes('<i>record</i>'));
});

test('the deep ball between spots 2 and 3 is on the right, like the corner the round starts from', () => {
  const report = summarizeRound({ round: new Round(), seconds: ROUND_SECONDS, target: null });
  const deep = buildSpots().map((spot, i) => ({ spot, label: report.racks[i].label })).filter(({ spot }) => spot.kind === 'deep');
  for (const { spot, label } of deep) assert.equal(label, deepPosition(spot.side).x > 0 ? '右超远' : '左超远');
  assert.ok(stationPosition(0).x > 0);
});
