import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimOffset, aimCorrection, jumpCharge, fallFraction, hoopProjection, PEAK_DELAY } from '../public/js/control.js';
import { RIM_R, RIM_H, createBall, stepBall, isDecided, launchReticleShot, jumpReleaseErrors, releasePoint, spotPosition, judgeRelease, holdForValue } from '../public/js/shot.js';
import { SHOOTERS } from '../public/js/shooters.js';
import { buildSpots } from '../public/js/contest.js';

test('two-axis correction corresponds to the projected size of the physical rim', () => {
  for (const [height, focal] of [[568,406],[844,603],[768,780]]) {
    const spot = hoopProjection(2.8, 7.5, 2.95, RIM_H, RIM_R, focal, height);
    assert.ok(spot.y < height/2 && spot.y > height/2 - 20);
    assert.ok(spot.radius > 10 && spot.radius < 30);
    const x = 1.3, y = -0.66;
    assert.ok(Math.abs(aimOffset(x, -x*spot.radius/0.88, spot.radius)) < 1e-9);
    assert.ok(Math.abs(aimOffset(y, -y*spot.radius/0.88, spot.radius)) < 1e-9);
  }
  assert.ok(aimCorrection(0, -1, .04, true) < 0);
  assert.ok(aimCorrection(0, 1, .04, true) > 0);
});

test('power visits the same green band on rise and descent before expiring at landing', () => {
  const ideal = .94, peak = ideal / PEAK_DELAY, land = 1.28;
  const green = jumpCharge(ideal,peak,land);
  const second = peak+(1-green)*(land-peak);
  assert.equal(jumpCharge(0,peak,land),0);
  assert.equal(jumpCharge(peak,peak,land),1);
  assert.ok(Math.abs(jumpCharge(second,peak,land)-green)<1e-9);
  assert.ok(second > peak && second < land);
  assert.ok(fallFraction(second,peak,land)>0);
  assert.equal(jumpCharge(land,peak,land),0);
  assert.equal(jumpCharge(1.6,peak,land),0);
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
