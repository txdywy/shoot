import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.min.js';
import { cameraPath } from '../public/js/control.js';
import { createHoopFx } from '../public/js/hoop-fx.js';
import { JUMP_SPOTS } from '../public/js/jumpshot.js';
import { buildNet, nearNet, updateNet } from '../public/js/scene.js';
import { RIM_H } from '../public/js/shot.js';

test('all jump spot transitions stay outside the hoop and end at the requested spot', () => {
  const spots = JUMP_SPOTS.map(p => new THREE.Vector3(p.x, 1.7, p.z));
  const eye = new THREE.Vector3();
  for (const from of spots) for (const to of spots) {
    const min = Math.min(Math.hypot(from.x, from.z), Math.hypot(to.x, to.z));
    for (let i = 0; i <= 60; i++) {
      cameraPath(eye, from, to, i / 60);
      assert.ok(eye.z > 0 && Math.hypot(eye.x, eye.z) >= min - 1e-9);
    }
    assert.ok(eye.distanceTo(to) < 1e-9);
  }
});

test('a sleeping net ignores distant shots but catches a fast crossing between frames', () => {
  const net = buildNet();
  const pos = net.geometry.attributes.position;
  const start = new THREE.Vector3(0.08, RIM_H + 0.3, 0);
  const end = new THREE.Vector3(0.08, RIM_H - 0.7, 0);
  assert.equal(nearNet(start, start), false);
  assert.equal(nearNet(end, end), false);
  assert.equal(nearNet(start, end), true);
  assert.equal(nearNet({x: 4, y: 2, z: 3}, {x: 2, y: 3, z: 2}), false);
  updateNet(net, 0.1, [], 0);
  assert.equal(pos.version, 0);
  updateNet(net, 0.1, [{ previous: start, mesh: { position: end }, contact: new THREE.Vector3() }], 0);
  assert.ok(pos.array.some((x, i) => Math.abs(x - net.userData.base[i]) > 0.01));
  for (let i = 0; i < 160; i++) updateNet(net, 1 / 60, [], 0);
  assert.deepEqual(pos.array, net.userData.base);
  assert.deepEqual(net.userData.prev, net.userData.base);
});

test('net rebound follows the same timeline at 30, 60, 120 and 144 Hz', () => {
  function simulate(hz) {
    const net = buildNet();
    net.userData.awake = 1;
    net.userData.prev[300] += 0.02;
    for (let i = 0; i < hz / 2; i++) updateNet(net, 1 / hz, [], 0);
    return net.geometry.attributes.position.array;
  }
  const baseline = simulate(60);
  for (const hz of [30, 120, 144]) assert.deepEqual(simulate(hz), baseline);
});

test('a 100 ms frame spreads trail particles across the path', () => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const fx = createHoopFx(THREE, new THREE.Scene());
    const slot = { previous: new THREE.Vector3(), mesh: { position: new THREE.Vector3(1, 0, 0) }, trailAcc: 0 };
    fx.trail(slot, 'gold', 0.1);
    const positions = fx.objects.find(o => o.isPoints).geometry.attributes.position;
    assert.equal(fx.alive, 9);
    for (let i = 0; i < fx.alive; i++) {
      assert.ok(Math.abs(positions.getX(i) - (i + 1) / 9) < 0.031);
    }
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
});
