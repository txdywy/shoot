import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coachNext, coachStart, COACH_SHOTS } from '../public/js/coach.js';

const shot = (timing, more = {}) => ({
  type: 'shot', timing, grade: Math.abs(timing) <= 0.26 ? 'perfect' : Math.abs(timing) <= 1 ? 'good' : timing < 0 ? 'early' : 'late',
  fall: 0, centered: true, x: 0, y: 0, made: false, ...more,
});

test('each miss names the one thing to change, in touch or key words', () => {
  const touch = coachStart(true);
  assert.match(touch.line, /往上划/);
  assert.match(coachNext(touch, { type: 'tap' }).line, /不会出球/);
  assert.equal(coachNext(touch, { type: 'tap' }).shots, 0, 'a tap costs no ball');
  assert.match(coachNext(touch, shot(-2)).line, /力道小了/);
  assert.match(coachNext(touch, shot(2)).line, /力道大了/);
  assert.match(coachNext(touch, shot(0, { fall: 0.3 })).line, /停住/);
  assert.match(coachNext(touch, shot(0, { centered: false })).line, /圆圈偏了/);
  assert.match(coachNext(touch, { type: 'timeout' }).line, /握太久/);
  const keys = coachStart(false);
  assert.match(keys.line, /鼠标或空格/);
  assert.match(coachNext(keys, shot(-2)).line, /松早了/);
  assert.match(coachNext(keys, shot(2)).line, /松晚了/);
});

test('two makes end the warm-up, and nobody is kept longer than six balls', () => {
  let s = coachNext(coachStart(true), shot(0, { made: true }));
  assert.equal(s.done, false);
  s = coachNext(s, shot(0, { made: true }));
  assert.deepEqual([s.done, s.makes], [true, 2]);
  let slow = coachStart(false);
  for (let i = 0; i < COACH_SHOTS; i += 1) { assert.equal(slow.done, false); slow = coachNext(slow, shot(-3)); }
  assert.equal(slow.done, true);
});
