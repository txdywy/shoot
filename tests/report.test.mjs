import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyseShots, paintReport, recentTrend, reportSummary, shotAdvice, stripSvg } from '../public/js/report.js';

const shot = (timing, more = {}) => ({
  timing, grade: Math.abs(timing) <= 0.26 ? 'perfect' : Math.abs(timing) <= 1 ? 'good' : timing < 0 ? 'early' : 'late',
  fall: 0, x: 0, y: 0, centered: true, swipe: false, made: true, ...more,
});
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));

test('counts every release once and names the side it leaned to', () => {
  const a = analyseShots([shot(0), shot(0.6), shot(-1.5), shot(2), shot(0.1, { fall: 0.2 })]);
  assert.deepEqual(a.count, { perfect: 1, good: 1, under: 1, over: 1, fall: 1, timeout: 0 });
  assert.equal(a.total, 5);
  assert.equal(a.inZone, 2);
  assert.equal(reportSummary(a), '完美 1 · 绿区 1 · 偏早 1 · 偏晚 1 · 过顶 1');
});

test('advice follows the biggest problem and speaks of power on touch, timing on keys', () => {
  assert.match(shotAdvice(analyseShots([shot(0)])), /多投几球/);
  assert.match(shotAdvice(analyseShots(many(6, () => shot(-1.4)))), /偏早.*晚一点/);
  assert.match(shotAdvice(analyseShots(many(6, () => shot(1.4)))), /偏晚.*早一点/);
  assert.match(shotAdvice(analyseShots(many(6, () => shot(-1.4, { swipe: true })))), /力道偏小/);
  assert.match(shotAdvice(analyseShots(many(6, () => shot(1.4, { swipe: true })))), /力道偏大/);
  assert.match(shotAdvice(analyseShots(many(6, () => shot(0, { fall: 0.3 })))), /最高点/);
  assert.match(shotAdvice(analyseShots(many(6, () => shot(0, { centered: false, x: -2, y: 0.4 })))), /偏左/);
  assert.match(shotAdvice(analyseShots(many(6, (i) => shot(i % 2 ? 2 : -2)))), /忽快忽慢/);
  assert.match(shotAdvice(analyseShots(many(6, () => shot(0.05)))), /稳/);
});

test('one wild release does not swing the verdict of a steady round', () => {
  const a = analyseShots([...many(9, () => shot(0.1)), shot(-40)]);
  assert.ok(Math.abs(a.bias) < 0.35);
  assert.match(shotAdvice(a), /稳/);
});

test('three perfect balls and one that slipped are not called an early round', () => {
  assert.match(shotAdvice(analyseShots([shot(0), shot(0.1), shot(-0.1), shot(-9)])), /稳/);
});

test('practice only mentions a trend that repeats within the last five balls', () => {
  assert.equal(recentTrend([shot(-2), shot(-2)]), '');
  assert.equal(recentTrend([shot(-2), shot(-2), shot(0.5), shot(-2)]), '最近偏早');
  assert.equal(recentTrend([...many(5, () => shot(-2)), ...many(5, () => shot(0.5))]), '');
  assert.equal(recentTrend(many(4, () => shot(2, { swipe: true }))), '最近力道偏大');
});

test('strip keeps every ball inside the band and an empty round hides the panel', () => {
  const svg = stripSvg([shot(-90), shot(90, { made: false }), ...many(27, () => shot(0))]);
  const xs = [...svg.matchAll(/cx="([\d.]+)" cy="(\d+)"/g)].map((m) => [+m[1], +m[2]]);
  assert.equal(xs.length, 29);
  assert.ok(xs.every(([x, y]) => x >= 6 && x <= 294 && y >= 6 && y <= 32));
  const host = { hidden: false, querySelector() { throw new Error('must not paint'); } };
  paintReport(host, []);
  assert.equal(host.hidden, true);
});

test('a ball held until it expired counts in the round and gets its own advice', () => {
  const lost = { timeout: true, swipe: true, made: false };
  const a = analyseShots([...many(6, () => shot(0, { swipe: true })), lost, lost, lost]);
  assert.equal(a.total, 9);
  assert.equal(a.count.timeout, 3);
  assert.equal(a.bias, 0);
  assert.match(shotAdvice(a), /3 球握太久/);
  assert.match(reportSummary(a), /超时 3/);
  assert.equal([...stripSvg([shot(0), lost]).matchAll(/<circle/g)].length, 1, 'there is no moment to draw');
  assert.equal(recentTrend([lost, lost, lost]), '最近握太久了');
  assert.doesNotMatch(shotAdvice(analyseShots([...many(20, () => shot(0)), lost])), /握太久/);
});

test('misses to both sides are not called a lean to one side', () => {
  const off = (x) => shot(0, { centered: false, x });
  const both = analyseShots([...many(6, () => off(1.5)), ...many(6, () => off(-1.52)), ...many(6, () => shot(0))]);
  assert.match(shotAdvice(both), /方向都不一样/);
  const left = analyseShots([...many(6, () => off(-1.5)), off(0.8), ...many(6, () => shot(0))]);
  assert.match(shotAdvice(left), /偏左/);
});
