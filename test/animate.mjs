import test from "node:test";
import assert from "node:assert/strict";
import {
  Mesh,
  BoxGeometry,
  Plane,
  Sphere,
  Object3D,
  Vector3,
  Quaternion,
} from "three";
import { clearance, limb, curve, swivel } from "../dist/animate.js";

test("reach under a turned parent through deep flexion and beyond both limits", () => {
  const root = new Object3D(),
    hip = new Object3D(),
    knee = new Object3D(),
    foot = new Object3D();
  root.add(hip);
  hip.add(knee);
  knee.add(foot);
  root.rotation.y = 1;
  root.position.x = 2;
  knee.position.y = -0.4;
  foot.position.y = -0.5;
  const forward = new Vector3(0, 0, 1),
    turn = new Quaternion().setFromAxisAngle(forward, 0.4);
  const solve = limb(foot, forward);
  for (const d of [0.7, 0.3, 0.2, 1.1, 0.05, 0.6]) {
    const target = new Vector3(2, -d, 0);
    const miss = solve(target, forward, turn);
    assert.ok(Math.abs(miss - Math.max(0, d - 0.9, 0.1 - d)) < 1e-8);
    assert.ok(
      Math.abs(foot.getWorldPosition(new Vector3()).distanceTo(target) - miss) <
        1e-8,
    );
    assert.ok(foot.getWorldQuaternion(new Quaternion()).angleTo(turn) < 1e-6);
    if (!miss) assert.ok(knee.getWorldPosition(new Vector3()).z > 0);
  }
  assert.throws(() => solve(new Vector3(2, 0, 1), forward, turn), /Pole/);
});
test("soft reach eases only the last stretch and reports the actual miss", () => {
  const shoulder = new Object3D(),
    elbow = new Object3D(),
    wrist = new Object3D();
  shoulder.add(elbow);
  elbow.add(wrist);
  elbow.position.x = wrist.position.x = 0.5;
  const pole = new Vector3(0, -1, 0),
    pose = new Quaternion();
  const reach = limb(wrist, pole);
  const target = new Vector3(0.9, 0, 0);
  assert.equal(reach(target, pole, pose, 0.1), 0);
  target.x = 1;
  const miss = reach(target, pole, pose, 0.1);
  assert.ok(miss > 0 && miss < 0.1);
  assert.ok(
    Math.abs(wrist.getWorldPosition(new Vector3()).distanceTo(target) - miss) <
      1e-8,
  );
  assert.equal(reach(target, pole, pose), 0);
  assert.throws(() => reach(target, pole, pose, -1), /softness/);
  assert.throws(() => reach(target, pole, pose, 1.1), /softness/);
});

test("unequal timing preserves contact holds and permits seeking", () => {
  const sample = curve([
    [0, 0],
    [0.1, 1],
    [2, 1],
    [3, -1],
  ]);
  for (const t of [2, 0.1, 0.9]) assert.equal(sample(t)[0], 1);
  assert.equal(sample(2.5)[0], 0);
  assert.throws(
    () =>
      curve([
        [0, 0],
        [0, 2],
      ]),
    /row/,
  );
});

test("contact follows the originally selected surface across a turn", () => {
  const box = new Mesh(new BoxGeometry(2, 2, 2));
  const floor = new Plane(new Vector3(0, 1, 0), 0);
  const gap = clearance(box, (p) => p.y < 0);
  assert.equal(gap(floor), -1);
  box.rotation.z = Math.PI;
  box.position.y = 0.2;
  box.updateMatrixWorld();
  assert.ok(Math.abs(gap(floor) - 1.2) < 1e-8);
  const prop = new Sphere(new Vector3(1, 1, 1), 0.3);
  assert.ok(Math.abs(gap(prop) + 0.1) < 1e-8);
  prop.center.y = 2;
  assert.ok(Math.abs(gap(prop) - 0.5) < 1e-8);
  assert.throws(() => clearance(box, (p) => p.y > 4), /No contact/);
});

test("forearm roll turns the palm without moving the wrist or accumulating bend", () => {
  const shoulder = new Object3D(),
    elbow = new Object3D(),
    hand = new Object3D();
  shoulder.add(elbow);
  elbow.add(hand);
  elbow.position.x = -0.3;
  hand.position.x = -0.25;
  const pole = new Vector3(0, 0, -1),
    target = new Vector3(-0.2, 0.3, 0.2);
  const reach = limb(hand, pole);
  const local = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.2);
  reach(target, pole, { roll: 0, local });
  const start = hand.getWorldQuaternion(new Quaternion());
  for (const roll of [1, 0.5, -0.4, 0]) {
    reach(target, pole, { roll, local });
    assert.ok(hand.getWorldPosition(new Vector3()).distanceTo(target) < 1e-8);
    assert.ok(hand.quaternion.angleTo(local) < 1e-7);
    assert.ok(
      Math.abs(
        start.angleTo(hand.getWorldQuaternion(new Quaternion())) -
          Math.abs(roll),
      ) < 1e-7,
    );
    const forearm = elbow.quaternion.clone();
    reach(target, pole, { roll, world: start });
    assert.ok(elbow.quaternion.angleTo(forearm) < 1e-7);
    assert.ok(hand.getWorldQuaternion(new Quaternion()).angleTo(start) < 1e-7);
    assert.ok(hand.getWorldPosition(new Vector3()).distanceTo(target) < 1e-8);
  }
});

test("a live pole follows a turning reach through parallel targets at a bounded rate", () => {
  for (const sign of [-1, 1])
    for (const hz of [30, 90]) {
      const follow = swivel();
      const pole = new Vector3(0, 0, -1);
      const target = new Vector3(sign * 0.001, 0, -0.5);
      const step = 3 / hz;
      const result = follow(target, pole, step);
      const before = result.clone();
      result.applyAxisAngle(new Vector3(0, 0, 1), 1);
      assert.throws(
        () => follow(new Vector3(Infinity, 0, 0), pole, step),
        /reach/,
      );
      target.x = 0;
      const center = follow(target, pole, step).clone();
      assert.ok(before.angleTo(center) < 0.003);
      target.x = -sign * 0.001;
      for (let i = 0; i < hz / 3; i++) follow(target, pole, step);
      assert.ok(Math.abs(center.angleTo(follow(target, pole, 0)) - 1) < 1e-5);
      const rotated = follow(new Vector3(0, 1, 0), pole, 0);
      assert.ok(Math.abs(rotated.y) < 1e-9);
      assert.throws(() => swivel()(pole, pole, step), /parallel/);
    }
});
