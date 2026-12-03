import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stationPosition, deepPosition, spotPosition, releasePoint, launchVelocity, simulateShot,
  judgeRelease, releaseErrors, holdForValue, meterValue, zoneFor, THREE_R, RIM_R, BALL_R,
} from '../public/js/shot.js';
import { buildSpots, makeRng } from '../public/js/contest.js';
import { SHOOTERS, ratings, getShooter } from '../public/js/shooters.js';

const shot = (s, spot, errors) => {
  const from = releasePoint(spotPosition(spot), s);
  return simulateShot(from, launchVelocity(from, s.arc, errors));
};

test('投篮点都在三分线外，超远球离三分线约 6 英尺', () => {
  for (let i = 0; i < 5; i += 1) {
    const p = stationPosition(i);
    const d = Math.hypot(p.x, p.z);
    assert.ok(d > 6.71, `station ${i} at ${d}`);
  }
  // 0 号位在右侧（站在弧顶面向篮筐时的右手边 = +x）
  assert.ok(stationPosition(0).x > 0);
  assert.ok(stationPosition(4).x < 0);
  [0, 1].forEach((side) => {
    const p = deepPosition(side);
    const d = Math.hypot(p.x, p.z);
    assert.ok(d - THREE_R > 1.8 && d - THREE_R < 2.2, `deep ${d}`);
  });
});

test('每位球员在每个点完美出手都能空心入网', () => {
  SHOOTERS.forEach((s) => {
    buildSpots(2).forEach((spot) => {
      const b = shot(s, spot, { power: 0, side: 0 });
      assert.ok(b.made, `${s.id} missed at ${spot.kind} ${spot.station ?? spot.side}`);
      assert.ok(b.swish, `${s.id} not swish at ${spot.kind}`);
    });
  });
});

test('力量偏差太大一定不进：短 3% 打前框，长 3% 打后框或篮板', () => {
  const s = getShooter('curry');
  buildSpots(2).forEach((spot) => {
    assert.equal(shot(s, spot, { power: -0.03, side: 0 }).made, false);
    assert.equal(shot(s, spot, { power: 0.03, side: 0 }).made, false);
    assert.equal(shot(s, spot, { power: 0, side: 3 }).made, false);
  });
});

test('偏差小时会碰框，并且记录碰框事件', () => {
  const s = getShooter('allen');
  const spot = buildSpots(2)[3];
  let rimEvents = 0;
  for (let pe = -0.012; pe <= 0.012; pe += 0.001) {
    const b = shot(s, spot, { power: pe, side: 0 });
    rimEvents += b.events.filter((e) => e.type === 'rim').length;
  }
  assert.ok(rimEvents > 0);
});

test('判定：在目标时间松手是完美出手，越偏越差，偏早/偏晚分得清', () => {
  const s = getShooter('curry');
  const t = holdForValue(s.target, s.fill);
  assert.equal(judgeRelease(t, s).grade, 'perfect');
  const half = zoneFor(s, {}) / 2000;
  assert.equal(judgeRelease(t + half * 0.8, s).grade, 'good');
  assert.equal(judgeRelease(t - half * 1.5, s).grade, 'early');
  assert.equal(judgeRelease(t + half * 1.5, s).grade, 'late');
  assert.equal(judgeRelease(t - half * 3, s).grade, 'veryEarly');
  assert.equal(judgeRelease(t + half * 3, s).grade, 'veryLate');
});

test('力度条曲线单调递增，目标点能反算', () => {
  const s = getShooter('dirk');
  let prev = -1;
  for (let i = 0; i <= 20; i += 1) {
    const v = meterValue((i / 20) * s.fill, s.fill);
    assert.ok(v > prev);
    prev = v;
  }
  assert.ok(Math.abs(meterValue(holdForValue(0.7, s.fill), s.fill) - 0.7) < 1e-9);
});

test('手感：完美出手全中，窗口中间大多能进，窗口外大多不进', () => {
  const rng = makeRng(3);
  SHOOTERS.forEach((s) => {
    const spots = buildSpots(2);
    const rate = (timing) => {
      let made = 0;
      const n = 140;
      for (let i = 0; i < n; i += 1) {
        const tm = i % 2 ? timing : -timing;
        const grade = Math.abs(tm) <= 0.26 ? 'perfect' : Math.abs(tm) <= 1 ? 'good' : 'early';
        const e = releaseErrors({ timing: tm, grade }, s, rng);
        if (shot(s, spots[i % spots.length], e).made) made += 1;
      }
      return made / n;
    };
    assert.equal(rate(0), 1, s.id);
    assert.ok(rate(0.5) > 0.85, `${s.id} mid zone ${rate(0.5)}`);
    assert.ok(rate(2.5) < 0.2, `${s.id} far outside ${rate(2.5)}`);
  });
});

test('球员特性会改变判定窗口', () => {
  const curry = getShooter('curry');
  assert.ok(zoneFor(curry, { streak: 3 }) > zoneFor(curry, { streak: 0 }));
  const bird = getShooter('bird');
  assert.ok(zoneFor(bird, { ballType: 'money' }) > zoneFor(bird, { ballType: 'regular' }));
  const dame = getShooter('lillard');
  const klay = getShooter('klay');
  assert.ok(zoneFor(dame, { ballType: 'deep' }) > dame.zoneMs);
  assert.ok(zoneFor(klay, { ballType: 'deep' }) < klay.zoneMs);
  const kobe = getShooter('kobe');
  assert.equal(zoneFor(kobe, { spotIndex: 6 }), zoneFor(kobe, { spotIndex: 0 }));
  assert.ok(zoneFor(curry, { spotIndex: 6 }) < zoneFor(curry, { spotIndex: 0 }));
  assert.ok(zoneFor(curry, { difficulty: 'easy' }) > zoneFor(curry, { difficulty: 'hard' }));
});

test('球员数据完整', () => {
  assert.equal(SHOOTERS.length, 10);
  const ids = new Set();
  SHOOTERS.forEach((s) => {
    assert.ok(!ids.has(s.id));
    ids.add(s.id);
    assert.ok(s.nameCn && s.nameEn && s.team && s.number !== undefined);
    assert.ok(s.fill >= 0.45 && s.fill <= 0.85, s.id);
    assert.ok(s.target > 0.7 && s.target < 1, s.id);
    assert.ok(s.zoneMs >= 80 && s.zoneMs <= 140, s.id);
    assert.ok(s.arc >= 42 && s.arc <= 52, s.id);
    assert.ok(s.release >= 2.2 && s.release <= 3.1, s.id);
    assert.ok(s.hotSpot >= 0 && s.hotSpot <= 4, s.id);
    const r = ratings(s);
    Object.values(r).forEach((v) => assert.ok(v >= 10 && v <= 99));
  });
  assert.ok(RIM_R > BALL_R * 1.8);
});
