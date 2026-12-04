import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOOTERS, getShooter, ratings } from '../public/js/shooters.js';
import { buildSpots, makeRng, simulateRound } from '../public/js/contest.js';
import { cpuShooter, releasePlan, shotControl, GRAB_SEC, MOVE_SEC, MOVE_LEAD_SEC } from '../public/js/control.js';
import { G, holdForValue, judgeRelease, launchReticleShot, createBall, isDecided, stepBall, releasePoint, spotPosition } from '../public/js/shot.js';

test('the historical catalogue retains all original shooter IDs and one player per official winning identity', () => {
  assert.deepEqual(SHOOTERS.slice(0,10).map(s => s.id), ['curry','klay','allen','miller','bird','dirk','lillard','jordan','kobe','lebron']);
  assert.equal(new Set(SHOOTERS.map(s => s.id)).size, SHOOTERS.length);
  assert.equal(SHOOTERS.length, 43);
  const expected = [
    'bird','bird','bird','ellis','hodges','hodges','hodges','price','price','rice',
    'legler','kerr','hornacek',null,'hornacek','allen','peja','peja','lenard','richardson',
    'dirk','kapono','kapono','cook','pierce','jones','love','kyrie','belinelli','curry',
    'klay','gordon','booker','harris','hield','curry','towns','lillard','lillard','herro','lillard',
  ];
  const byYear = new Map();
  for (const s of SHOOTERS) {
    assert.ok(['classic','2000s','2010s','2020s'].includes(s.era), s.id);
    assert.equal(s.role, s.contestTitles.length ? 'champion' : 'legend', s.id);
    for (const year of s.contestTitles) {
      assert.equal(byYear.has(year), false, String(year));
      byYear.set(year, s.id);
      assert.match(s.contestWinTeams[year], /^[A-Z]{3}$/);
    }
  }
  assert.equal(byYear.size, 40);
  assert.equal(SHOOTERS.filter(s => s.role === 'champion').length, 29);
  assert.deepEqual(expected.map((_, i) => byYear.get(1986+i) ?? null), expected);
});

test('requested legends have correct title years and appearances, independent of chosen jersey for other players', () => {
  const peja = getShooter('peja');
  const hornacek = getShooter('hornacek');
  assert.deepEqual([peja.teamCode,peja.number,peja.contestTitles], ['SAC','16',[2002,2003]]);
  assert.deepEqual([hornacek.teamCode,hornacek.number,hornacek.contestTitles], ['UTA','14',[1998,2000]]);
  assert.ok(peja.aliases.includes('斯杜加科维奇'));
  assert.equal(getShooter('allen').contestWinTeams[2001], 'MIL');
  assert.equal(getShooter('lillard').contestWinTeams[2024], 'MIL');
  assert.equal(getShooter('kapono').contestWinTeams[2007], 'MIA');
  assert.equal(getShooter('legler').teamCode, 'WSB');
  assert.equal(getShooter('mullin').shootHand, 'left');
  assert.equal(getShooter('harden').shootHand, 'left');
  for (const id of ['scott','horry','terry','durant','harden']) assert.equal(getShooter(id).id, id);
});

test('every roster entry can run shot animation, competitive CPU, and a fresh 27-ball clock', () => {
  for (const s of SHOOTERS) {
    assert.match(s.number, /^\d{1,2}$/);
    assert.match(s.teamCode, /^[A-Z]{3}$/);
    assert.ok(s.heightCm >= 180 && s.heightCm <= 220 && s.release > s.heightCm/100, s.id);
    assert.ok(Object.values(ratings(s)).every(x => Number.isFinite(x) && x >= 10 && x <= 99), s.id);
    assert.ok(Object.values(s.colors).every(x => /^#[\da-f]{6}$/i.test(x)), s.id);
    for (const difficulty of ['easy','normal','hard']) {
      const ctx = {...shotControl(s, 1, .42, difficulty), difficulty};
      const ideal = holdForValue(s.target, ctx.fill);
      const plan = releasePlan(s, ideal, s.motion.jump, G);
      assert.ok(plan.takeoff > 0 && plan.land > plan.peak, s.id);
      assert.equal(judgeRelease(plan.ideal, s, ctx).grade, 'perfect', s.id);
      // Deliberately conservative: full fresh power + a quarter-second operator
      // overhead per release, six transitions, and 20 pickups.
      const budget = 0.15 + 27 * (ideal + .25) + 6 * (MOVE_SEC+MOVE_LEAD_SEC) + 20 * GRAB_SEC;
      assert.ok(budget < 55, `${s.id}: ${budget.toFixed(2)}s`);
      const ai = simulateRound(cpuShooter(s,difficulty),makeRng(49612));
      assert.ok(ai.score >= 0 && ai.score <= 40 && ai.attempts <= 27);
    }
    for (const spot of buildSpots(s.hotSpot)) {
      const from = releasePoint(spotPosition(spot), s);
      const {velocity,spin} = launchReticleShot(from,s.arc,{power:0,side:0},0,0,0);
      const ball = createBall(from,velocity,spin);
      while (!isDecided(ball)) stepBall(ball);
      assert.equal(ball.made, true, s.id);
    }
  }
});
