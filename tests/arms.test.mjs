import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.min.js';
import { createArms } from '../public/js/arms.js';
import { crowdHead } from '../public/js/arena.js';

const shooter = {
  team: 'TEST',
  colors: { base: '#6430a0', accent: '#f1c241', text: '#ffffff' },
  look: { skin: '#975b3f', band: 'left-high', sleeve: 'right', tattoo: { left: 'forearm' } },
};
const r = 0.038;
const dt = 1 / 60;
const mirror = (v) => new THREE.Vector3(-v.x, v.y, v.z);
const near = (a, b) => assert.ok(a.distanceTo(b) < 1e-9, `${a.toArray()} != ${b.toArray()}`);

function rig(s) {
  const oldDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      getContext: () => new Proxy({}, { get: () => () => {} }),
    }),
  };
  try {
    const arms = createArms(new THREE.PerspectiveCamera());
    arms.setShooter(s);
    const [rightUpper, , rightElbow, rightHand, rightBand, leftUpper, , leftElbow, leftHand, leftBand] = arms.root.children;
    return { arms, right: [rightUpper, rightElbow, rightHand, rightBand], left: [leftUpper, leftElbow, leftHand, leftBand] };
  } finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  }
}

function checkMirrored(side, otherSide) {
  for (let i = 0; i < 3; i += 1) near(side[i].position, mirror(otherSide[i].position));
  for (const axis of [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]) {
    near(axis.clone().applyQuaternion(side[2].quaternion), mirror(axis.clone().applyQuaternion(otherSide[2].quaternion)));
  }
}

test('indexed palms preserve mirrored triangle winding and share vertices', () => {
  const {right, left} = rig(shooter);
  const a = right[2].geometry;
  const b = left[2].geometry;
  assert.ok(a.attributes.position.count < a.index.count / 3);
  assert.equal(a.index.count, b.index.count);
  for (let i = 0; i < a.index.count; i += 3) {
    for (const k of [0, 1, 2]) {
      const p = a.index.getX(i + k);
      const q = b.index.getX(i + (k ? 3 - k : 0));
      assert.equal(p, q);
      assert.ok(a.attributes.position.getX(p) === -b.attributes.position.getX(q));
    }
  }
});

test('left shooter mirrors the anatomical hold, grip, elbow and follow-through, with equipment on its original side', () => {
  for (const wide of [false, true]) {
    const h = { hh: 0.32, hw: wide ? 0.57 : 0.148 };
    const rRig = rig({ ...shooter, shootHand: 'right' });
    const lRig = rig({ ...shooter, shootHand: 'left' });
    assert.equal(lRig.right[0].material.map.image.width, 128); // right sleeve remains right
    assert.equal(lRig.left[0].material.map.image.width, 256);
    assert.equal(lRig.right[3].visible, false); // left band remains left
    assert.equal(lRig.left[3].visible, true);
    const compare = () => {
      assert.equal(rRig.arms.root.visible, lRig.arms.root.visible);
      assert.equal(rRig.arms.busy(), lRig.arms.busy());
      checkMirrored(rRig.right, lRig.left);
      checkMirrored(rRig.left, lRig.right);
    };
    for (let i = 0; i < 45; i += 1) {
      const p = i / 44;
      const ball = new THREE.Vector3(h.hw * (0.3 - p * 0.17), h.hh * (-0.62 + p * 1.04), -0.62 - 0.05 * p);
      rRig.arms.hold(ball, r, p);
      lRig.arms.hold(mirror(ball), r, p);
      rRig.arms.update(dt, h, 0.62);
      lRig.arms.update(dt, h, 0.62);
      compare();
    }
    rRig.arms.release();
    lRig.arms.release();
    assert.equal(lRig.arms.busy(), true);
    const leftHeight = lRig.left[2].position.y;
    for (let i = 0; i < 150; i += 1) {
      rRig.arms.update(dt, h, 0.62);
      lRig.arms.update(dt, h, 0.62);
      compare();
      if (i === 8) assert.ok(lRig.left[2].position.y > leftHeight);
    }
    assert.equal(lRig.arms.root.visible, false);
  }
});

test('missing handedness retains the explicit right-handed pose', () => {
  const fallback = rig(shooter);
  const right = rig({ ...shooter, shootHand: 'right' });
  const ball = new THREE.Vector3(0.05, 0.07, -0.65);
  for (const { arms } of [fallback, right]) {
    arms.hold(ball, r, 0.8);
    arms.update(dt, { hh: 0.35, hw: 0.5 }, 0.62);
  }
  for (const side of ['left', 'right']) for (let i = 0; i < 4; i += 1) {
    near(fallback[side][i].position, right[side][i].position);
    assert.ok(fallback[side][i].quaternion.equals(right[side][i].quaternion));
  }
});

test('crowd heads are round on top, face outwards and cost 15 triangles', () => {
  const g = crowdHead();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  assert.equal(g.index.count / 3, 15);
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < g.index.count; i += 3) {
    const [ia, ib, ic] = [0, 1, 2].map((k) => g.index.getX(i + k));
    a.fromBufferAttribute(p, ia); b.fromBufferAttribute(p, ib); c.fromBufferAttribute(p, ic);
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    const out = new THREE.Vector3().fromBufferAttribute(n, ia).add(new THREE.Vector3().fromBufferAttribute(n, ib)).add(new THREE.Vector3().fromBufferAttribute(n, ic));
    assert.ok(face.length() > 1e-6 && face.dot(out) > 0, `triangle ${i / 3} faces outwards`);
  }
});
