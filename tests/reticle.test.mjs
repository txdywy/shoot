import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimDrag, aimCorrection, touchAimX, jumpCharge, fallFraction, hoopProjection, releasePlan, risingTimeAtPower, idealJumpHeight, reticleStart, hangForPress, shotControl } from '../public/js/control.js';
import { G, RIM_R, RIM_H, reticleTarget, createBall, stepBall, isDecided, launchReticleShot, jumpReleaseErrors, releasePoint, spotPosition, judgeRelease, holdForValue, zoneFor, traceAimArc } from '../public/js/shot.js';
import { SHOOTERS } from '../public/js/shooters.js';
import { jumpShooter } from '../public/js/jumpshot.js';
import { buildSpots } from '../public/js/contest.js';

test('thumb jitter is damped symmetrically without restricting deliberate horizontal travel', () => {
  assert.ok(touchAimX(100, 102) > 100 && touchAimX(100, 102) < 101);
  assert.equal(touchAimX(100, 98) + touchAimX(100, 102), 200);
  for (const x of [0, 92, 100, 108, 320]) assert.equal(touchAimX(100, x), x);
});

test('short arrow taps make fine adjustments, sustained movement is frame independent', () => {
  const tap = aimCorrection(0, 1, .05, true);
  assert.ok(tap > .22 && tap < .45);
  const one = aimCorrection(0, 1, .5, true);
  for (const fps of [30, 60, 120, 144]) {
    let aim = 0;
    for (let i = 0; i < fps / 2; i++) aim = aimCorrection(aim, 1, 1 / fps, i === 0, i / fps);
    assert.ok(Math.abs(aim - one) < 1e-9);
  }
  assert.ok(Math.abs(aimCorrection(0, -1, .1, false, .3) + 1.1) < 1e-9);
});

test('two-axis correction corresponds to the projected size of the physical rim', () => {
  for (const [height, focal] of [[568,406],[844,603],[768,780]]) {
    const spot = hoopProjection(2.8, 7.5, 2.95, RIM_H, RIM_R, focal, height);
    assert.ok(spot.y < height/2 && spot.y > height/2 - 20);
    assert.ok(spot.radius > 10 && spot.radius < 30);
    assert.equal(aimDrag(spot.y, 440, 440, height), spot.y);
    assert.equal(aimDrag(spot.y, 440, 0, height), 0);
    assert.equal(aimDrag(spot.y, 440, height, height), height);
  }
  assert.equal(aimDrag(140, 310, 320, 320), 320);
  assert.equal(aimDrag(140, 310, 330, 320), 500, 'pointer capture can continue past the view');
  assert.ok(aimCorrection(0, -1, .04, true) < 0);
  assert.ok(aimCorrection(0, 1, .04, true) > 0);
});

test('power visits the same green band on rise and descent before expiring at landing', () => {
  const positions = new Set();
  for (const player of SHOOTERS) {
    const ideal = holdForValue(player.target, player.fill * 1.55);
    const plan = releasePlan(player,ideal,player.motion.jump,G);
    const {peak,land} = plan;
    const green = jumpCharge(ideal,plan);
    positions.add(green);
    assert.equal(green,player.sweetPower);
    const second = peak+(1-green)*(land-peak);
    assert.equal(jumpCharge(0,plan),0);
    assert.equal(jumpCharge(peak,plan),1);
    assert.ok(Math.abs(jumpCharge(second,plan)-green)<1e-9);
    assert.ok(Math.abs(risingTimeAtPower(jumpCharge(second,plan),plan) - ideal)<1e-9);
    assert.ok(second > peak && second < land);
    assert.ok(fallFraction(second,peak,land)>0);
    assert.equal(jumpCharge(land,plan),0);
    assert.equal(jumpCharge(1.6,plan),0);
    assert.ok(plan.takeoff<ideal&&plan.liftTime<plan.tUp);
    assert.ok(idealJumpHeight(player,player.motion.jump)>0);
    for (const pct of [.12,.55,.68,.82,.92,.99]) {
      assert.ok(Math.abs(jumpCharge(risingTimeAtPower(pct, plan), plan) - pct)<1e-9);
    }
  }
  assert.equal(positions.size,SHOOTERS.length);
  const [curry,lebron,dirk]=['curry','lebron','dirk'].map(id=>SHOOTERS.find(s=>s.id===id));
  assert.ok(curry.sweetPower<lebron.sweetPower && lebron.sweetPower<dirk.sweetPower);
  assert.ok(curry.release<lebron.release && lebron.release<dirk.release);
  assert.ok(curry.fill<lebron.fill && lebron.fill<dirk.fill);
});

test('a mouse or key press keeps its power for a moment past the apex; a swipe plan is untouched', () => {
  for (const base of SHOOTERS) for (const player of [base, jumpShooter(base)]) for (const difficulty of ['easy','normal','hard']) for (const stamina of [1, .2]) {
    const ctx = { difficulty, ...shotControl(player, stamina, .5, difficulty) };
    const zone = zoneFor(player, ctx);
    const make = () => releasePlan(player, holdForValue(player.target, ctx.fill), player.motion.jump * ctx.jumpScale, G);
    const swipe = make();
    assert.equal(swipe.turn, swipe.peak);
    const plan = hangForPress(make(), zone);
    const name = `${player.id} ${difficulty} ${stamina}`;
    for (const key of ['ideal','peak','land','takeoff']) assert.equal(plan[key], swipe[key], name + ' body motion');
    assert.ok(plan.turn >= plan.peak && plan.turn < plan.land - .04, name);
    const room = (plan.turn - plan.ideal) * 1000;
    assert.ok(room >= Math.min(zone * .3, (plan.peak + plan.land) / 2 * 1000 - plan.ideal * 1000) - 1e-6, `${name}: ${room.toFixed(0)} ms after the best moment`);
    // the meter climbs to the top without a jump, then fades
    let last = -1;
    for (let t = 0; t <= plan.turn; t += .002) { const p = jumpCharge(t, plan); assert.ok(p >= last - 1e-9 && p <= 1); last = p; }
    assert.ok(Math.abs(jumpCharge(plan.turn, plan) - 1) < 1e-9);
    assert.ok(jumpCharge(plan.turn + .02, plan) < 1);
    assert.equal(fallFraction(plan.turn, plan.turn, plan.land), 0);
    assert.ok(Math.abs(risingTimeAtPower(jumpCharge(plan.turn - .003, plan), plan) - (plan.turn - .003)) < 1e-9);
    // inside that room a late release is judged as late, never as falling or very late
    assert.ok(['perfect','good'].includes(judgeRelease(Math.min(plan.turn, plan.ideal + zone * .0003), player, ctx).grade), name);
  }
});

const calm = {power:0,side:0};
function trace(s, spot, x=0, y=0, fall=0, err=calm) {
  const from = releasePoint(spotPosition(spot), s);
  const {velocity,spin} = launchReticleShot(from,s.arc,err,x,y,fall);
  const ball=createBall(from,velocity,spin);
  const d = Math.hypot(from.x,from.z);
  let point;
  while (!isDecided(ball) && ball.t < 3.5) {
    const py=ball.p.y;
    stepBall(ball);
    if (!point && py>RIM_H+0.55 && ball.p.y<=RIM_H+0.55) {
      point={side:(ball.p.x*from.z-ball.p.z*from.x)/d,depth:-(ball.p.x*from.x+ball.p.z*from.z)/d};
    }
  }
  return {point,made:ball.made,swish:ball.swish};
}

test('centering the reticle yields swishes from all racks; aiming up/down and left/right changes the trajectory', () => {
  for (const s of SHOOTERS) {
    for (const spot of buildSpots(2)) {
      const center = trace(s, spot);
      assert.ok(center.made && center.swish, s.nameEn);
      const lowLeft = trace(s,spot,-1.25,-1);
      const highRight = trace(s,spot,1.25,1);
      assert.ok(lowLeft.point.side < center.point.side - .10);
      assert.ok(highRight.point.side > center.point.side + .10);
      assert.ok(lowLeft.point.depth < center.point.depth - .12);
      assert.ok(highRight.point.depth > center.point.depth + .12);
    }
  }
});

test('at the same power descending trades reach and accuracy but can still score close to apex', () => {
  const s=SHOOTERS[0], spot=buildSpots(2)[0];
  const judge=judgeRelease(holdForValue(s.target,s.fill),s);
  const late=jumpReleaseErrors(judge,s,.08,()=>.9);
  const exhausted=jumpReleaseErrors(judge,s,.75,()=>.9);
  assert.ok(late.power<0 && exhausted.power<late.power);
  assert.ok(Math.abs(late.side)>0 && Math.abs(exhausted.side)>Math.abs(late.side));
  const normal=trace(s,spot);
  const second=trace(s,spot,0,0,.08,late);
  assert.ok(second.point.depth < normal.point.depth);
  assert.ok(second.made, JSON.stringify(second));
});

test('aim beyond either side of the backboard stays free and sends the ball outside', () => {
  const s = SHOOTERS[0];
  for (const spot of buildSpots(2)) {
    const from = releasePoint(spotPosition(spot), s);
    const mid=reticleTarget(from,0,0);
    for(const sign of [-1,1]){
      const wide = reticleTarget(from,sign*12,0);
      const wider = reticleTarget(from,sign*20,0);
      assert.ok(Math.hypot(wider.x-mid.x,wider.z-mid.z)>4.3);
      assert.ok(Math.hypot(wide.x-mid.x,wide.z-mid.z)>2.6);
      const shot = trace(s, spot,sign*12,0);
      assert.notEqual(shot.made,true);
      assert.ok(sign*shot.point.side>2, JSON.stringify(shot));
    }
  }
});

test('new balls aim a varied two to five inches below the center of the rim', () => {
  const heights = new Set();
  for (let i = 0; i < 100; i++) {
    const point = reticleStart(i / 100, RIM_R);
    assert.ok(Math.abs(point.x * RIM_R) <= .0254 + 1e-12);
    const depth = -point.y * RIM_R;
    assert.ok(depth >= .0508 - 1e-12 && depth < .127);
    heights.add(depth.toFixed(4));
  }
  assert.ok(heights.size >= 95);
});

test('flight hint follows the actual pre-contact trajectory and responds to both aim and power', () => {
  const s = SHOOTERS[0];
  const from = releasePoint(spotPosition(buildSpots(2)[2]), s);
  function guide(x, y, power) {
    const points = [];
    traceAimArc(from, s.arc, {power, side:0}, x, y, 0, p => points.push({...p}));
    return points;
  }
  const centered = guide(0, 0, 0);
  const centerLaunch = launchReticleShot(from, s.arc, calm, 0, 0, 0);
  const liveBall = createBall(from, centerLaunch.velocity, centerLaunch.spin);
  assert.deepEqual(centered[0], from);
  assert.ok(centered.length > 20 && centered.length < 122);
  for (const p of centered.slice(1,-1)) {
    for (let i=0; i<12; i++) stepBall(liveBall);
    assert.deepEqual(p, liveBall.p);
  }
  assert.ok(Math.max(...centered.map(p=>p.y)) > RIM_H + .4);
  assert.ok(Math.abs(centered.at(-1).y - RIM_H) < .03);
  const left = guide(-1.5, -.5, 0);
  const weak = guide(0, 0, -.15);
  const cross = p => (p.x * from.z - p.z * from.x) / Math.hypot(from.x, from.z);
  assert.ok(cross(left.at(-1)) - cross(centered.at(-1)) < -.15);
  assert.ok(Math.hypot(weak.at(-1).x-centered.at(-1).x, weak.at(-1).z-centered.at(-1).z) > .5);
  const early = judgeRelease(.1, s);
  const nominal = jumpReleaseErrors(early, s, .2, null);
  assert.equal(nominal.side, 0);
  assert.ok(nominal.power < 0);
  assert.deepEqual(nominal, jumpReleaseErrors(early, s, .2, null));
});
