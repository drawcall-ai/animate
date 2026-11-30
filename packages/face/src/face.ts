import { Mesh, type Object3D, Quaternion, SkinnedMesh, Vector3 } from "three"
import { type BlendShape, type Expression, isBlendShape } from "./blendshapes"

/** Where an eye looks, turned from looking ahead (rad): `yaw` + toward the character's left, `pitch` + down. */
export interface Look {
  yaw: number
  pitch: number
}

/** Where each eye looks; `left` is the character's own. */
export interface Eyes {
  left: Look
  right: Look
}

/** A face as a `FacePlanner` acts it. `ArkitFace` reads one from a model that follows the ARKit standard; implement it for a face that follows another. */
export interface Face {
  /** Sets every blendshape to its weight in `expression`, 0 where left out, and turns the eyes to `eyes`. */
  set(expression: Readonly<Expression>, eyes: Readonly<Eyes>): void
  /** How each eye would turn to look at `point` (world), from where the face is now. */
  lookAt(point: Readonly<Vector3>): Eyes
}

export interface ArkitFaceOptions {
  /** How far an eye turns (rad) at weight 1 of an `eyeLook` shape, which ARKit leaves open. Default: 0.5, about as far as Ready Player Me avatars' turn. */
  readonly lookRange?: number
}

type Side = keyof Eyes
/** an eye: the object at its centre, and the turn from that object's frame to the model's, in which the eye looks ahead along +Z */
type Eye = { center: Object3D; ahead: Quaternion }

/**
 * A model's face as the ARKit standard has it: the 52 blendshapes as morph targets with Apple's names, on whichever meshes they
 * move (a face, eyeballs, teeth, a tongue); morph targets of other names are left alone. The eyes turn by their `eyeLook`
 * shapes, which move the eyeballs and the lids, and look from the `LeftEye` and `RightEye` objects at their centres (Ready
 * Player Me's and Mixamo's bones), found in the model or, once a `Humanoid` has taken its bones, in its skeletons. Make it while
 * the head faces the way the model does: each eye's ahead is the model's +Z then. An eye without its object looks ahead.
 */
export class ArkitFace implements Face {
  readonly #meshes: { mesh: Mesh; shapes: [index: number, name: BlendShape][] }[] = []
  readonly #eyes: Partial<Record<Side, Eye>> = {}
  readonly #lookRange: number

  /** Throws for a model with no ARKit blendshape. */
  constructor(model: Object3D, { lookRange = 0.5 }: ArkitFaceOptions = {}) {
    this.#lookRange = lookRange
    model.updateWorldMatrix(true, true)
    const bones: Object3D[] = []
    model.traverse((node) => {
      if (node instanceof SkinnedMesh) bones.push(...node.skeleton.bones)
      if (!(node instanceof Mesh) || !node.morphTargetDictionary) return
      const shapes = Object.entries(node.morphTargetDictionary).flatMap(([name, index]): [number, BlendShape][] => (isBlendShape(name) ? [[index, name]] : []))
      if (shapes.length) this.#meshes.push({ mesh: node, shapes })
    })
    if (!this.#meshes.length) throw new Error("the model has no ARKit face: no morph target named as an ARKit blendshape")
    const facing = model.getWorldQuaternion(new Quaternion())
    for (const [side, name] of [
      ["left", "LeftEye"],
      ["right", "RightEye"],
    ] as const) {
      const center = bones.find((b) => b.name === name) ?? model.getObjectByName(name)
      if (center) this.#eyes[side] = { center, ahead: center.getWorldQuaternion(new Quaternion()).invert().multiply(facing) }
    }
  }

  set(expression: Readonly<Expression>, eyes: Readonly<Eyes>): void {
    const w: Expression = { ...expression }
    for (const side of ["left", "right"] as const) {
      const sided = side === "left" ? "Left" : "Right"
      const { yaw, pitch } = eyes[side]
      // toward the character's left the left eye looks out and the right one in
      const look = (way: "In" | "Out" | "Up" | "Down", angle: number) => {
        const name = `eyeLook${way}${sided}` as const
        w[name] = Math.min(1, (w[name] ?? 0) + Math.max(0, angle) / this.#lookRange)
      }
      look(side === "left" ? "Out" : "In", yaw)
      look(side === "left" ? "In" : "Out", -yaw)
      look("Down", pitch)
      look("Up", -pitch)
    }
    for (const { mesh, shapes } of this.#meshes) {
      const influences = mesh.morphTargetInfluences
      if (!influences) throw new Error(`the mesh "${mesh.name}" has morph targets but no influences`)
      for (const [index, name] of shapes) influences[index] = w[name] ?? 0
    }
  }

  lookAt(point: Readonly<Vector3>): Eyes {
    const look = (eye: Eye | undefined): Look => {
      if (!eye) return { yaw: 0, pitch: 0 }
      const frame = eye.center.getWorldQuaternion(_q).multiply(eye.ahead).invert()
      const d = _d.copy(point).sub(eye.center.getWorldPosition(_p)).applyQuaternion(frame)
      return { yaw: Math.atan2(d.x, d.z), pitch: Math.atan2(-d.y, Math.hypot(d.x, d.z)) }
    }
    return { left: look(this.#eyes.left), right: look(this.#eyes.right) }
  }
}

const _q = new Quaternion(),
  _d = new Vector3(),
  _p = new Vector3()
