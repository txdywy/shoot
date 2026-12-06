import test from 'node:test';
import assert from 'node:assert/strict';
import { launchVelocity, simulateShot, holdForValue, G, THREE_R } from '../public/js/shot.js';
import { releasePlan, idealJumpHeight, jumpCharge, shotControl } from '../public/js/control.js';
import { SHOOTERS } from '../public/js/shooters.js';
import {
  JUMP_SPOTS, WORLD_ROUTE, jumpShooter, jumpSpot, clockPoints, nextClockSpot, addChart, heatLevel,
  advanceWorld, hangTime, courtSvg, spotDistance, JUMP_G_SCALE,
} from '../public/js/jumpshot.js';

const plan = (s, fill = s.fill) => releasePlan(s, holdForValue(s.target, fill), s.motion.jump, G * (s.jumpGravity ?? 1));

test('点位多、分布在中投、三分和超远，名字和编号不重复', () => {
  assert.ok(JUMP_SPOTS.length >= 14);
  assert.equal(new Set(JUMP_SPOTS.map((s) => s.id)).size, JUMP_SPOTS.length);
  assert.equal(new Set(JUMP_SPOTS.map((s) => s.name)).size, JUMP_SPOTS.length);
  for (const zone of ['mid', 'three', 'deep']) assert.ok(JUMP_SPOTS.some((s) => s.zone === zone), zone);
  for (const s of JUMP_SPOTS) {
    const d = spotDistance(s);
    if (s.zone === 'mid') assert.ok(d > 2.5 && d < 6.7, `${s.id} ${d}`);
    if (s.zone === 'three') assert.ok(d > 6.7 && d < THREE_R + 1, `${s.id} ${d}`);
    if (s.zone === 'deep') assert.ok(d > THREE_R + 1.5, `${s.id} ${d}`);
  }
  // 左右对称
  for (const s of JUMP_SPOTS.filter((x) => x.id.startsWith('r'))) {
    const l = jumpSpot('l' + s.id.slice(1));
    assert.equal(l.x, -s.x);
    assert.equal(l.z, s.z);
    assert.ok(l.name.includes('左'));
  }
  assert.ok(WORLD_ROUTE.every((id) => JUMP_SPOTS.some((s) => s.id === id)));
});

test('跳投版：跳得更高、滞空更久、出手点在顶点附近，站着的高度不变', () => {
  for (const s of SHOOTERS) {
    const j = jumpShooter(s);
    assert.ok(j.motion.jump > s.motion.jump + 0.1, s.id);
    assert.ok(j.motion.dip >= s.motion.dip, s.id);
    const standing = s.release - idealJumpHeight(s, s.motion.jump);
    const standingJ = j.release - idealJumpHeight(j, j.motion.jump);
    assert.ok(Math.abs(standing - standingJ) < 0.002, `${s.id} standing ${standing} vs ${standingJ}`);
    for (const fill of [s.fill * 1.55, s.fill * 1.55 / 1.34]) {
      const p = plan(j, fill);
      const q = plan(s, fill);
      assert.ok(p.takeoff > 0.15, `${s.id} needs time to dip before the jump (${p.takeoff})`);
      // 甜点紧挨着跳到最高
      assert.ok(p.peak - p.ideal < 0.03 && p.peak > p.ideal, `${s.id} apex ${p.peak - p.ideal}`);
      // 比三分大赛的出手滞空更久
      assert.ok(p.land - p.takeoff > q.land - q.takeoff + 0.12, `${s.id} hang`);
      assert.ok(hangTime(p, p.ideal) > 0.25, s.id);
      // 力度条从下到上连续
      let last = -1;
      for (let t = 0; t <= p.peak; t += 0.004) {
        const v = jumpCharge(t, p);
        assert.ok(v >= last - 1e-9, `${s.id} meter goes back at ${t}`);
        last = v;
      }
      assert.ok(Math.abs(jumpCharge(p.ideal, p) - j.sweetPower) < 1e-9);
    }
    assert.ok(j.sweetPower >= 0.82 && j.sweetPower <= 0.9);
    assert.equal(j.jumpGravity, JUMP_G_SCALE);
  }
});

test('每位射手在每个跳投点完美出手都能命中', () => {
  for (const s of SHOOTERS) {
    const j = jumpShooter(s);
    for (const spot of JUMP_SPOTS) {
      const len = spotDistance(spot);
      const from = { x: spot.x - (spot.x / len) * 0.3, y: j.release, z: spot.z - (spot.z / len) * 0.3 };
      const b = simulateShot(from, launchVelocity(from, j.arc, { power: 0, side: 0 }));
      assert.ok(b.made, `${s.id} missed at ${spot.id}`);
    }
  }
});

test('练习不消耗体力，跳投的出手节奏不被加快', () => {
  const s = jumpShooter(SHOOTERS[0]);
  const c = shotControl(s, 0.2, 0.5, 'normal', true);
  assert.equal(c.jumpScale, 1);
  assert.ok(Math.abs(c.fill - s.fill * 1.55) < 1e-9);
});

test('60 秒挑战计分：中投 2、三分 3、Logo 4，顶点 +1，连续顶点再 +1', () => {
  assert.equal(clockPoints(jumpSpot('ft')), 2);
  assert.equal(clockPoints(jumpSpot('top3')), 3);
  assert.equal(clockPoints(jumpSpot('logo')), 4);
  assert.equal(clockPoints(jumpSpot('ft'), { apex: true, apexStreak: 1 }), 3);
  assert.equal(clockPoints(jumpSpot('top3'), { apex: true, apexStreak: 3 }), 5);
  assert.equal(clockPoints(jumpSpot('top3'), { apex: false, apexStreak: 5 }), 3);
  let id = 'ft';
  for (let i = 0; i < 200; i += 1) {
    const next = nextClockSpot(id, Math.random);
    assert.notEqual(next.id, id);
    id = next.id;
  }
  assert.ok(nextClockSpot('ft', () => 0.9999999));
});

test('环游世界：进了往前走，没进原地，走完 10 站结束', () => {
  let st = { stop: 0, shots: 0, done: false };
  st = advanceWorld(st, false);
  assert.deepEqual(st, { stop: 0, shots: 1, done: false });
  for (let i = 0; i < WORLD_ROUTE.length; i += 1) st = advanceWorld(st, true);
  assert.equal(st.stop, WORLD_ROUTE.length);
  assert.equal(st.done, true);
  assert.equal(st.shots, WORLD_ROUTE.length + 1);
});

test('热区图：至少投 3 球才分冷热', () => {
  const chart = {};
  addChart(chart, 'ft', true);
  addChart(chart, 'ft', true);
  assert.equal(heatLevel(chart.ft), 'none');
  addChart(chart, 'ft', false);
  assert.deepEqual(chart.ft, [2, 3]);
  assert.equal(heatLevel(chart.ft), 'hot');
  assert.equal(heatLevel([1, 5]), 'cold');
  assert.equal(heatLevel([2, 5]), 'cool');
  assert.equal(heatLevel([5, 10]), 'warm');
});

test('球场示意图画出每个点', () => {
  const svg = courtSvg(JUMP_SPOTS.map((spot) => ({ spot, fill: '#000' })), { route: WORLD_ROUTE });
  assert.equal(svg.match(/class="spot/g).length, JUMP_SPOTS.length);
  assert.ok(svg.includes('stroke-dasharray'));
});
