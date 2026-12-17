import test from "node:test";
import assert from "node:assert/strict";
import { Bone, Vector3 } from "three";
import { hand } from "@drawcall/animate";

function wrist(side: string) {
  const root = new Bone();
  root.name = side + "Hand";
  for (const finger of ["Thumb", "Index", "Middle", "Ring", "Little"]) {
    let parent = root;
    const joints =
      finger === "Thumb"
        ? ["Metacarpal", "Proximal", "Distal"]
        : ["Proximal", "Intermediate", "Distal"];
    for (const joint of joints) {
      const bone = new Bone();
      bone.name = side + finger + joint;
      parent.add(bone);
      parent = bone;
    }
  }
  function bone(name: string) {
    const joint = root.getObjectByName(side + name);
    assert.ok(joint, side + name);
    return joint;
  }
  return { root, bone };
}

test("mirrored grips respect open fingers, thumb opposition and the bound pose", () => {
  for (const side of ["left", "right"]) {
    const { root, bone } = wrist(side);
    const sign = side === "left" ? 1 : -1;
    const ring = bone("RingProximal");
    const thumb = bone("ThumbMetacarpal");
    const tip = bone("ThumbDistal");
    bone("ThumbProximal").position.set(sign * 0.03, -0.01, 0.023);
    tip.position.set(sign * 0.022, -0.008, 0.017);
    ring.rotation.x = 0.1;
    const rest = ring.quaternion.clone();
    const pose = hand(root);
    pose({ curl: 1, index: { curl: 0 }, thumb: { curl: 0, opposition: 1 } });
    assert.equal(bone("IndexProximal").quaternion.w, 1);
    assert.ok(thumb.rotation.x > 0);
    assert.ok(bone("MiddleIntermediate").rotation.z * sign < 0);
    assert.equal(tip.quaternion.w, 1);
    pose({ curl: 1 });
    const point = tip.localToWorld(new Vector3(sign * 0.019, -0.007, 0.015));
    assert.ok(
      point.y < -0.045 && point.z < 0,
      "thumb crosses outside curled fingers",
    );
    pose({ spread: 1 });
    assert.ok(bone("IndexProximal").rotation.y * sign < 0);
    assert.ok(bone("LittleProximal").rotation.y * sign > 0);
    pose({});
    assert.ok(ring.quaternion.equals(rest));
    assert.equal(bone("ThumbMetacarpal").quaternion.w, 1);
  }
});

test("incomplete hands fail at bind time with the missing joint", () => {
  const { root, bone } = wrist("right");
  bone("ThumbMetacarpal").removeFromParent();
  assert.throws(() => hand(root), /rightThumbMetacarpal/);
});
