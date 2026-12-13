import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMeter } from '../public/js/meter.js';

function fixture(t) {
  const copies = [];
  const layers = [];
  const canvas = { width: 64, height: 600, getContext: () => ({
    clearRect() {},
    drawImage(source, ...args) { copies.push([layers.indexOf(source), ...args]); },
  }) };
  const original = globalThis.document;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  globalThis.document = { createElement() {
    const c = { marks: [], getContext() { return {
      canvas: c, beginPath() {}, arc() {}, clip() {}, save() {}, restore() {},
      clearRect() { c.marks.length = 0; },
      createLinearGradient: () => ({ addColorStop(stop) { assert.ok(stop >= 0 && stop <= 1); } }),
      fillRect(x, y, w, h) { c.marks.push([this.fillStyle, y, h]); },
    }; } };
    layers.push(c);
    return c;
  } };
  return { meter: createMeter(canvas), copies, layers };
}

test('charging and falling copy just the changed rows, including rounding and reuse', t => {
  const {meter, copies} = fixture(t);
  meter.prepare(.7, .96, .81);
  meter.fill(.5);
  meter.fill(.50001);
  meter.fill(.45);
  meter.fill(0);
  meter.prepare(.7, .96, .81);
  assert.deepEqual(copies.map(([layer,,y,,h]) => [layer, y, h]), [
    [0, 0, 600], [1, 300, 300], [0, 300, 30], [0, 330, 270],
  ]);
  for (const [, ...args] of copies) assert.deepEqual(args.slice(0, 4), args.slice(4));
});

test('both layers keep the exact asymmetric sweet spot and refresh for apex shots', t => {
  const {meter, layers} = fixture(t);
  for (const sweet of [.81, .94]) {
    meter.prepare(.69, 1, sweet);
    for (const layer of layers) {
      const [, y, height] = layer.marks.find(([color]) => color === '#fffbe2');
      assert.ok(Math.abs(y + height / 2 - 600 * (1 - sweet)) < 1e-6);
    }
  }
});
