import test from 'node:test';
import assert from 'node:assert/strict';
import { startSwipe, moveSwipe, readSwipe } from '../public/js/swipe.js';

function stroke(height, fraction, seconds, diagonal = false) {
  const gesture = startSwipe(80, height * 0.8, 10, height);
  for (let i = 1; i <= 8; i++) moveSwipe(gesture, 80 + (diagonal ? height * 0.07 * i / 8 : 0),
    height * (0.8 - fraction * i / 8), 10 + seconds * i / 8);
  return { gesture, at: 10 + seconds, result: readSwipe(gesture, 10 + seconds) };
}

test('tap/hold and horizontal aim movement build only very slow power and never qualify', () => {
  const state = startSwipe(30, 470, 0, 720);
  assert.ok(readSwipe(state, 0.7).power > 0 && readSwipe(state,0.7).power < .04);
  assert.equal(readSwipe(state, 0.7).deadline, Infinity);
  moveSwipe(state, 180, 470, 0.9);
  assert.equal(readSwipe(state, 0.9).active, false);
  assert.ok(readSwipe(state,0.9).power > 0 && readSwipe(state,0.9).power < .05);
  assert.ok(readSwipe(state,60).power <= .16);
});

test('slow upward reposition has capped creep and too-short flick is not a shot', () => {
  const slow = stroke(720, 0.10, 1.65).result;
  assert.equal(slow.active, false);
  assert.ok(slow.power > 0 && slow.power <= 0.16);
  const tiny = stroke(720, 0.022, 0.045).result;
  assert.equal(tiny.active, false);
  const long = stroke(720, .19, 1.05).result;
  assert.ok(long.active && long.power < .65, JSON.stringify(long));
});

test('deliberate strokes are ordered by lift and velocity, with diagonal metadata', () => {
  const light = stroke(720, 0.07, 0.14).result;
  const heavy = stroke(720, 0.23, 0.16, true).result;
  assert.ok(light.active && heavy.active);
  assert.ok(light.power > 0.16 && heavy.power > light.power);
  assert.ok(heavy.peakForce > light.peakForce);
  assert.ok(heavy.deltaX > 0 && heavy.deltaY > 0);
  const slowerSameLength = stroke(720, 0.15, 0.37).result;
  const fasterSameLength = stroke(720, 0.15, 0.14).result;
  assert.ok(slowerSameLength.active && fasterSameLength.active);
  assert.ok(fasterSameLength.power > slowerSameLength.power);
});

test('viewport-relative gestures give identical results across phone and tablet', () => {
  const small = stroke(540, 0.16, 0.19).result;
  const large = stroke(1080, 0.16, 0.19).result;
  assert.ok(small.active && large.active);
  assert.ok(Math.abs(small.power - large.power) < 1e-9);
  assert.ok(Math.abs(small.peakForce - large.peakForce) < 1e-9);
});

test('duplicate timestamps are ignored, idle move events cannot extend the deadline', () => {
  const { gesture, at, result } = stroke(720, 0.2, 0.18);
  const oldX = gesture.x;
  const oldY = gesture.y;
  moveSwipe(gesture, 990, 12, at);
  moveSwipe(gesture, 990, 12, at - 0.01);
  assert.equal(gesture.x, oldX);
  assert.equal(gesture.y, oldY);
  for (let j = 1; j <= 8; j++) moveSwipe(gesture, oldX, oldY, at + j * 0.2);
  const expired = readSwipe(gesture, at + 1.6);
  assert.equal(expired.deadline, result.deadline);
  assert.equal(expired.expired, true);
  assert.equal(expired.power, 0);
});

test('a brief settle keeps charge, then drains predictably to absolute expiry', () => {
  const { gesture, at, result } = stroke(720, 0.2, 0.18);
  assert.equal(readSwipe(gesture, at + 0.1).power, result.power);
  const falling = readSwipe(gesture, at + 0.5);
  assert.ok(falling.active && falling.fall > 0 && falling.power < result.power);
  assert.equal(readSwipe(gesture, result.deadline).expired, true);
  assert.equal(readSwipe(gesture, result.deadline).active, false);
  assert.equal(readSwipe(gesture, result.deadline).pace, 0);
});

test('a deliberate downward correction cancels charge and a fresh upward movement can recover', () => {
  const { gesture, at } = stroke(720, 0.18, 0.18);
  const x = gesture.x;
  const base = gesture.y + 50;
  moveSwipe(gesture, x, base, at + 0.1);
  assert.equal(readSwipe(gesture, at + 0.1).active, false);
  assert.equal(readSwipe(gesture, at + 0.1).deadline, Infinity);
  moveSwipe(gesture, x, base - 25, at + 0.18);
  moveSwipe(gesture, x, base - 70, at + 0.25);
  assert.equal(readSwipe(gesture, at + 0.25).active, true);
});

test('a vertical flick has the same aim and power at different input sampling rates', () => {
  const results = [30, 60, 90, 120, 240].map(hz => {
    const s = startSwipe(100, 600, 0, 800);
    for (let k = 1; k <= hz / 5; k++) moveSwipe(s, 100, 600 - 800 * k / hz, k / hz);
    assert.ok(s.active);
    const before = s.aimY;
    moveSwipe(s, 100, 440, .32);
    assert.equal(s.aimY, before, 'pausing before releasing must not move the reticle');
    return { y: s.aimY, power: s.power };
  });
  for (const r of results) {
    assert.ok(Math.abs(r.y - results[0].y) < 1e-8);
    assert.ok(Math.abs(r.power - results[0].power) < 1e-8);
  }
});

test('small vertical tremors cannot build up into aim drift', () => {
  const s = startSwipe(20, 580, 0, 800);
  for (let i = 1; i <= 60; i++) moveSwipe(s, 20, 580 - 3 * (i % 2), i / 120);
  assert.equal(s.active, false);
  assert.ok(Math.abs(s.aimY - 580) < 1e-8);
  moveSwipe(s, 20, 603, .8);
  assert.ok(Math.abs(s.aimY - 603) < 1e-8);
});

test('slow adjustment stays precise and a quick flick still registers after an idle hold', () => {
  const s = startSwipe(20, 580, 0, 800);
  moveSwipe(s, 22, 560, .25);
  assert.equal(s.aimY, 560);
  moveSwipe(s, 22, 560, 2.5);
  moveSwipe(s, 22, 545, 2.52);
  moveSwipe(s, 22, 522, 2.55);
  assert.ok(s.active);
  assert.ok(s.aimY > 555);
  const sparse = startSwipe(20, 580, 0, 800);
  moveSwipe(sparse, 20, 540, 2);
  assert.equal(sparse.active, false);
});

