import { Bone, Group, Skeleton, SkinnedMesh, Vector3 } from "three"
import { expect, test } from "vitest"
import { ArkitFace, type Eyes } from "../src"
import { shaped } from "./faced"

const AHEAD: Eyes = { left: { yaw: 0, pitch: 0 }, right: { yaw: 0, pitch: 0 } }
const LOOKS = ["eyeLookOutLeft", "eyeLookInLeft", "eyeLookUpLeft", "eyeLookDownLeft", "eyeLookOutRight", "eyeLookInRight", "eyeLookUpRight", "eyeLookDownRight"]

test("sets every ARKit shape on every mesh carrying it, 0 where left out, and leaves morph targets of other names alone", () => {
  const model = new Group()
  const face = shaped(["jawOpen", "mouthSmileLeft", "freckles", "eyeBlink_L"]),
    teeth = shaped(["jawOpen"])
  model.add(face, teeth)
  face.morphTargetInfluences?.fill(0.3)
  new ArkitFace(model).set({ jawOpen: 0.4 }, AHEAD)
  expect(face.morphTargetInfluences).toEqual([0.4, 0, 0.3, 0.3])
  expect(teeth.morphTargetInfluences).toEqual([0.4])
  expect(() => new ArkitFace(shaped(["freckles"]))).toThrow("no ARKit face")
})

test("turns the eyes by their eyeLook shapes, weight 1 at its look range", () => {
  const mesh = shaped(LOOKS)
  const eyes: Eyes = { left: { yaw: 0.25, pitch: -0.1 }, right: { yaw: 0.25, pitch: 0.6 } }
  new ArkitFace(mesh).set({}, eyes)
  // toward the character's left: the left eye out, the right one in; down past the range stays at 1
  expect(mesh.morphTargetInfluences).toEqual([0.5, 0, 0.2, 0, 0, 0.5, 0, 1].map((v) => expect.closeTo(v)))
  new ArkitFace(mesh, { lookRange: 0.25 }).set({}, eyes)
  expect(mesh.morphTargetInfluences?.[0]).toBeCloseTo(1)
})

test("looks from its eye bones, ahead along the model's +Z however they rest, finding those a humanoid holds elsewhere", () => {
  const model = new Group(),
    elsewhere = new Group()
  model.rotation.y = 0.7
  const eye = Object.assign(new Bone(), { name: "LeftEye" })
  eye.position.set(0.03, 1.6, 0.1)
  eye.quaternion.setFromAxisAngle(new Vector3(1, 2, -0.5).normalize(), 1.1)
  elsewhere.add(eye)
  elsewhere.rotation.y = 0.7
  const mesh = new SkinnedMesh(shaped(["jawOpen"]).geometry)
  mesh.bind(new Skeleton([eye]))
  model.add(mesh)
  const face = new ArkitFace(model)
  // a point ahead of the model and up a little from the eye, and a right eye without a bone, which looks ahead
  const at = eye.getWorldPosition(new Vector3()).add(new Vector3(0, 0.5, 1).applyQuaternion(model.quaternion))
  const { left, right } = face.lookAt(at)
  expect(left.yaw).toBeCloseTo(0)
  expect(left.pitch).toBeCloseTo(-Math.atan2(0.5, 1))
  expect(right).toEqual({ yaw: 0, pitch: 0 })
  // turned with the head that carries it, the eye keeps looking from its new frame
  elsewhere.rotation.y += 0.3
  elsewhere.updateMatrixWorld(true)
  expect(face.lookAt(at).left.yaw).toBeCloseTo(-0.3, 1)
})
