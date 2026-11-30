import { Humanoid } from "@drawcall/humanoid"
import { posture, solve } from "@drawcall/ik"
import type { Speech } from "../src/speech/speech"
import { Bone, BufferAttribute, BufferGeometry, Mesh, Quaternion, Vector3 } from "three"
import { ArkitFace, type BlendShape, type Demeanor, FacePlanner } from "../src"

/** a mesh with a morph target of each name (the shapes themselves are nothing: what is tested is their weights) */
export function shaped(names: readonly string[]): Mesh {
  const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(9), 3))
  geometry.morphAttributes.position = names.map((name) => Object.assign(new BufferAttribute(new Float32Array(9).fill(0.01), 3), { name }))
  const mesh = new Mesh(geometry)
  mesh.updateMorphTargets()
  return mesh
}

const SHAPES = [
  "jawOpen",
  "mouthClose",
  "mouthPressLeft",
  "mouthSmileLeft",
  "mouthFunnel",
  "eyeBlinkLeft",
  "browInnerUp",
  "cheekSquintLeft",
  "eyeWideLeft",
  ...(["Left", "Right"] as const).flatMap((side) => (["In", "Out", "Up", "Down"] as const).map((way) => `eyeLook${way}${side}` as const)),
] as const

/** The procedural humanoid with a face on its head: a mesh with some ARKit shapes and one of another name, and eye bones resting turned by `eyeRest`. */
export function faced({ eyeRest = new Quaternion() } = {}) {
  const body = new Humanoid()
  const head = body.get("head")
  const eyes = (["LeftEye", "RightEye"] as const).map((name, i) => {
    const eye = Object.assign(new Bone(), { name })
    eye.position.set(i ? -0.032 : 0.032, 0.1, 0.08)
    eye.quaternion.copy(eyeRest)
    head.add(eye)
    return eye
  })
  const mesh = shaped([...SHAPES, "freckles"])
  head.add(mesh)
  body.root.updateMatrixWorld(true)
  // each eye's ahead as `ArkitFace` takes it: the model's frame, carried by the eye bone
  const ahead = eyes.map((eye) => eye.getWorldQuaternion(new Quaternion()).invert().multiply(body.root.quaternion))
  const face = new ArkitFace(body.root)
  const planner = new FacePlanner(face, body)
  const weight = (name: BlendShape | "freckles") => {
    const index = mesh.morphTargetDictionary?.[name]
    if (index === undefined || !mesh.morphTargetInfluences) throw new Error(`no shape ${name}`)
    return mesh.morphTargetInfluences[index]
  }
  /** where an eye looks (world), as its eyeLook weights turn it at ArkitFace's default range */
  const looking = (side: "left" | "right") => {
    const sided = side === "left" ? "Left" : "Right",
      eye = eyes[side === "left" ? 0 : 1]
    const out = weight(`eyeLookOut${sided}`) - weight(`eyeLookIn${sided}`)
    const yaw = 0.5 * (side === "left" ? out : -out),
      pitch = 0.5 * (weight(`eyeLookDown${sided}`) - weight(`eyeLookUp${sided}`))
    const way = new Vector3(Math.cos(pitch) * Math.sin(yaw), -Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw))
    return {
      from: eye.getWorldPosition(new Vector3()),
      way: way.applyQuaternion(eye.getWorldQuaternion(new Quaternion()).multiply(ahead[side === "left" ? 0 : 1])),
    }
  }
  /** a frame: the planner's goals solved with the body standing upright */
  const frame = (dt: number, demeanor?: Demeanor) => solve(body, [posture(body, body.uprightPose), ...planner.update(dt, demeanor)], dt)
  return { body, head, face, planner, mesh, weight, looking, frame }
}

/** "ah, ma": an open vowel, the lips shut on m, and another */
export const AH_MA: Speech = {
  words: [
    { text: "ah", start: 0.1, end: 0.4 },
    { text: "ma", start: 0.45, end: 0.8 },
  ],
  phones: [
    { arpabet: "AA", stress: 1, time: 0.25, start: 0.1, end: 0.4 },
    { arpabet: "M", stress: 0, time: 0.5, start: 0.45, end: 0.55 },
    { arpabet: "AA", stress: 1, time: 0.675, start: 0.55, end: 0.8 },
  ],
  energy: Array(100).fill(0.1),
  pitch: Array(100).fill(120),
}
