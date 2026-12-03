import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpots, maxScore, totalBalls, Round, qualify, finalOrder, champion, makeRng, simulateRound,
  ROUND_SECONDS, TIEBREAK_SECONDS, POINTS,
} from '../public/js/contest.js';
import { SHOOTERS } from '../public/js/shooters.js';

test('赛制：5 架球 + 2 个超远球，共 27 球，满分 40', () => {
  for (let m = 0; m < 5; m += 1) {
    const spots = buildSpots(m);
    assert.equal(spots.length, 7);
    assert.equal(spots.filter((s) => s.kind === 'rack').length, 5);
    assert.equal(spots.filter((s) => s.kind === 'deep').length, 2);
    assert.equal(totalBalls(spots), 27);
    assert.equal(maxScore(spots), 40);
  }
  assert.equal(ROUND_SECONDS, 70);
  assert.deepEqual(TIEBREAK_SECONDS, { qualifying: 30, final: 60 });
  assert.deepEqual(POINTS, { regular: 1, money: 2, deep: 3 });
});

test('普通架：前 4 个 1 分，第 5 个花球 2 分；花球架 5 个都是 2 分', () => {
  const spots = buildSpots(3);
  const racks = spots.filter((s) => s.kind === 'rack');
  racks.forEach((r) => {
    if (r.station === 3) {
      assert.ok(r.moneyRack);
      assert.deepEqual(r.balls.map((b) => b.points), [2, 2, 2, 2, 2]);
    } else {
      assert.ok(!r.moneyRack);
      assert.deepEqual(r.balls.map((b) => b.points), [1, 1, 1, 1, 2]);
    }
  });
});

test('超远球在 2、3 号点之间和 3、4 号点之间，每球 3 分', () => {
  const spots = buildSpots(0);
  assert.equal(spots[2].kind, 'deep');
  assert.equal(spots[4].kind, 'deep');
  assert.deepEqual([spots[1].station, spots[3].station, spots[5].station], [1, 2, 3]);
  assert.equal(spots[2].balls[0].points, 3);
});

test('一轮比赛计分：全中 40 分，时间到就结束', () => {
  const r = new Round({ moneyRack: 1 });
  let n = 0;
  while (!r.allTaken) {
    const shot = r.take();
    r.resolve(shot, true);
    n += 1;
  }
  assert.equal(n, 27);
  assert.equal(r.score, 40);
  assert.equal(r.made, 27);
  assert.equal(r.take(), null);

  const r2 = new Round();
  r2.tick(69.5);
  assert.equal(r2.over, false);
  r2.tick(1);
  assert.equal(r2.over, true);
  assert.equal(r2.timeLeft, 0);
  assert.equal(r2.take(), null);
});

test('出手后按顺序前进，换架时 rackFinished 为真', () => {
  const r = new Round({ moneyRack: 4 });
  for (let i = 0; i < 4; i += 1) {
    r.take();
    assert.equal(r.rackFinished, false);
  }
  r.take();
  assert.equal(r.rackFinished, true);
  assert.equal(r.currentSpot.station, 1);
  r.take();
  assert.equal(r.rackFinished, false);
  assert.equal(r.ballsLeft, 27 - 6);
});

test('同一球不能重复计分', () => {
  const r = new Round();
  const s = r.take();
  r.resolve(s, true);
  r.resolve(s, true);
  assert.equal(r.score, 1);
});

test('首轮前三名晋级；第三名并列时要加赛', () => {
  const e = (id, score) => ({ id, score });
  const clear = qualify([e('a', 20), e('b', 25), e('c', 18), e('d', 22), e('e', 10)]);
  assert.equal(clear.tie, null);
  assert.deepEqual(clear.finalists.map((x) => x.id), ['b', 'd', 'a']);

  const tied = qualify([e('a', 20), e('b', 25), e('c', 20), e('d', 22), e('e', 10)]);
  assert.ok(tied.tie);
  assert.deepEqual(tied.finalists.map((x) => x.id), ['b', 'd']);
  assert.equal(tied.tie.spots, 1);
  assert.deepEqual(tied.tie.players.map((x) => x.id).sort(), ['a', 'c']);
});

test('决赛按首轮分数从低到高出场；冠军并列返回 tie', () => {
  const order = finalOrder([{ id: 'a', score: 25 }, { id: 'b', score: 19 }, { id: 'c', score: 22 }]);
  assert.deepEqual(order.map((x) => x.id), ['b', 'c', 'a']);
  assert.equal(champion([{ id: 'a', score: 20 }, { id: 'b', score: 24 }]).winner.id, 'b');
  const t = champion([{ id: 'a', score: 24 }, { id: 'b', score: 24 }, { id: 'c', score: 3 }]);
  assert.equal(t.winner, null);
  assert.equal(t.tie.length, 2);
});

test('电脑模拟成绩合理：在 0~40 之间，强射手平均分更高', () => {
  const rng = makeRng(42);
  const avg = (id) => {
    const s = SHOOTERS.find((x) => x.id === id);
    let sum = 0;
    for (let i = 0; i < 400; i += 1) {
      const r = simulateRound(s, rng);
      assert.ok(r.score >= 0 && r.score <= 40);
      assert.ok(r.attempts <= 27);
      sum += r.score;
    }
    return sum / 400;
  };
  const curry = avg('curry');
  const jordan = avg('jordan');
  assert.ok(curry > jordan, `curry ${curry} jordan ${jordan}`);
  assert.ok(curry > 18 && curry < 34, `curry avg ${curry}`);
  assert.ok(jordan > 10 && jordan < 26, `jordan avg ${jordan}`);
});

test('随机数可复现', () => {
  const a = makeRng(7);
  const b = makeRng(7);
  for (let i = 0; i < 5; i += 1) assert.equal(a(), b());
});
