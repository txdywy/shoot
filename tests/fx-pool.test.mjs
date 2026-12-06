import test from 'node:test';
import assert from 'node:assert/strict';
import { createFx } from '../public/js/fx.js';

// 最小的 2D 画布替身：drawImage 拿到空贴图就报错，和浏览器一样
function fakeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'drawImage') return (img) => { if (!img) throw new TypeError('drawImage: null image'); };
      if (key.startsWith?.('create')) return () => grad;
      if (key === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
}

globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: fakeCtx }) };

test('particles that die or trail while the pool is full never leave a null sprite', () => {
  const canvas = { width: 0, height: 0, style: {}, getContext: fakeCtx };
  const fx = createFx(canvas, { tier: 'low', win: { matchMedia: () => ({ matches: true }) } });
  fx.resize?.(400, 800, 1);
  const real = Math.random;
  let seed = 7;
  Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  try {
    for (let i = 0; i < 1500; i += 1) {
      const state = i % 300 < 250 ? 'sweet' : ['surge', 'over'][i % 2];
      fx.charge(200, 400, (i % 200) / 200, state, 1 / 60, { bottom: 520, half: 13 });
      fx.burst(200, 300, { n: 200, colors: ['gold'], speed: [80, 260], life: [0.2, 0.5] });
      if (i % 90 === 0) fx.shell?.(200, 600, 200, 200, { color: 'gold' });
      fx.update(1 / 60);
      fx.render();
    }
  } finally {
    Math.random = real;
  }
  assert.ok(fx.alive <= fx.budget);
});
