import {
  Euler,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";

const parentRotation = new Quaternion();

/** Set an absolute world orientation, including under a rotated parent. */
export function orient(bone: Object3D, world: Quaternion) {
  if (!bone.parent) return bone.quaternion.copy(world);
  bone.parent.getWorldQuaternion(parentRotation);
  return bone.quaternion.multiplyQuaternions(parentRotation.invert(), world);
}

function basis() {
  const x = new Vector3(),
    y = new Vector3(),
    z = new Vector3();
  const matrix = new Matrix4(),
    rotation = new Quaternion();
  return (segment: Vector3, normal: Vector3) => {
    x.copy(segment).normalize();
    z.copy(normal).normalize();
    return rotation.setFromRotationMatrix(
      matrix.makeBasis(x, y.crossVectors(z, x), z),
    );
  };
}

function bind(segment: Vector3, bend: Vector3) {
  const normal = new Vector3().crossVectors(segment, bend);
  if (!(normal.lengthSq() > 1e-12))
    throw Error("Bend direction must be transverse to a nonzero segment");
  return basis()(segment, normal).invert();
}

/** A bare quaternion is world space. Roll twists the lower segment about its axis toward the end, in radians. A local pose follows the roll, a world pose stays fixed. */
export type Orientation =
  | Quaternion
  | { roll: number; local: Quaternion }
  | { roll: number; world: Quaternion };

/** World target and bend direction. Returns the remaining distance to the target.
 * Softness eases the last stretch in world units, up to twice the shorter bone length.
 * Leave it at zero for contact. */
export type Reach = (
  target: Vector3,
  pole: Vector3,
  orientation: Orientation,
  softness?: number,
) => number;

/** Bind a direct two-bone chain ending at a wrist or ankle. Supply the positive bend direction in each segment's local frame. Requires unit scale. */
export function limb(end: Object3D, bend: Vector3): Reach {
  const lower = end.parent,
    upper = lower?.parent;
  if (!upper || !lower) throw Error("Missing limb parents for " + end.name);
  const a = lower.position.length(),
    b = end.position.length();
  const first = bind(lower.position, bend),
    second = bind(end.position, bend);
  const frame = basis(),
    normal = new Vector3();
  const axis = new Vector3(),
    offset = new Vector3(),
    segment = new Vector3();
  const rollAxis = end.position.clone().normalize();
  return (target, pole, orientation, softness = 0) => {
    axis.subVectors(target, upper.getWorldPosition(segment));
    const distance = axis.length();
    if (!(distance > 0 && Number.isFinite(distance)))
      throw Error("Indeterminate target for " + end.name);
    axis.divideScalar(distance);
    normal.crossVectors(axis, pole);
    if (!(normal.lengthSq() > 1e-12))
      throw Error("Pole parallel to target for " + end.name);
    offset.crossVectors(normal, axis).normalize();
    if (!(softness >= 0 && softness <= 2 * Math.min(a, b)))
      throw Error("Invalid reach softness");
    const start = a + b - softness;
    const r =
      softness > 0 && distance > start
        ? start - softness * Math.expm1((start - distance) / softness)
        : Math.min(a + b, Math.max(Math.abs(a - b), distance));
    const along = (a * a - b * b + r * r) / (2 * r);
    const height = Math.sqrt(Math.max(0, a * a - along * along));
    // The plane normal stays fixed even when a deeply bent segment passes the pole.
    segment.copy(axis).multiplyScalar(along).addScaledVector(offset, height);
    orient(upper, frame(segment, normal).multiply(first));
    segment.negate().addScaledVector(axis, r);
    orient(lower, frame(segment, normal).multiply(second));
    if ("roll" in orientation) lower.rotateOnAxis(rollAxis, orientation.roll);
    if ("local" in orientation) end.quaternion.copy(orientation.local);
    else orient(end, "world" in orientation ? orientation.world : orientation);
    return Math.abs(distance - r);
  };
}

/** Bind one live bend plane. Use one frame for reach and preferred pole. Swivel is limited relative to that frame in radians per step. Start with a transverse pole and rebind after a seek. The result can be transformed and is reused on the next call. */
export function swivel() {
  const axis = new Vector3(),
    last = new Vector3(),
    pole = new Vector3();
  const turn = new Quaternion(),
    desired = new Vector3(),
    result = new Vector3();
  return (reach: Vector3, preferred: Vector3, maxAngle: number) => {
    const length = reach.lengthSq();
    if (
      !Number.isFinite(length + preferred.lengthSq()) ||
      !length ||
      !(maxAngle >= 0)
    )
      throw Error("Expected a reach direction and nonnegative swivel limit");
    axis.copy(reach).normalize();
    desired.copy(preferred).normalize().projectOnPlane(axis);
    const defined = desired.lengthSq() > 1e-12;
    if (last.lengthSq() === 0) {
      if (!defined) throw Error("Initial pole parallel to reach");
      last.copy(axis);
      pole.copy(desired).normalize();
      return result.copy(pole);
    }
    pole
      .applyQuaternion(turn.setFromUnitVectors(last, axis))
      .projectOnPlane(axis)
      .normalize();
    last.copy(axis);
    if (!defined) return result.copy(pole);
    const angle = Math.atan2(
      axis.dot(result.crossVectors(pole, desired)),
      pole.dot(desired),
    );
    pole.applyAxisAngle(axis, Math.max(-maxAngle, Math.min(maxAngle, angle)));
    return result.copy(pole);
  };
}

/** Sample rows of [time, ...channels] with monotone cubic interpolation, holding the first and last values. The output array is reused. */
export function curve(rows: readonly (readonly number[])[]) {
  const width = rows[0]?.length;
  if (rows.length < 2 || width < 2)
    throw Error("Expected at least two timed values");
  rows.forEach((row, i) => {
    if (
      row.length !== width ||
      !row.every(Number.isFinite) ||
      (i && row[0] <= rows[i - 1][0])
    )
      throw Error("Invalid curve row " + i);
  });
  const slopes = rows.map((row, i) =>
    row.map((v, j) => {
      if (!i || i === rows.length - 1) return 0;
      const prev = rows[i - 1],
        next = rows[i + 1];
      const a = (v - prev[j]) / (row[0] - prev[0]),
        b = (next[j] - v) / (next[0] - row[0]);
      return a * b > 0 ? (2 * a * b) / (a + b) : 0;
    }),
  );
  const values = new Array<number>(width - 1);
  return (time: number) => {
    let i = 0;
    while (i < rows.length - 2 && time > rows[i + 1][0]) i++;
    const a = rows[i],
      b = rows[i + 1],
      dt = b[0] - a[0];
    const u = Math.max(0, Math.min(1, (time - a[0]) / dt));
    for (let j = 1; j < width; j++) {
      const tangent = (1 - u) * slopes[i][j] - u * slopes[i + 1][j];
      values[j - 1] =
        a[j] + (b[j] - a[j]) * u * u * (3 - 2 * u) + dt * u * (1 - u) * tangent;
    }
    return values;
  };
}

/** Select mesh vertices once in world space. After updating the rig's world matrices, sample their minimum distance to a world surface. Use a Plane or Sphere for signed gaps. Only vertices are sampled. */
export function clearance(
  root: Object3D,
  select: (point: Vector3, mesh: Mesh) => boolean,
) {
  const point = new Vector3();
  const groups: { mesh: Mesh; indices: number[] }[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const indices: number[] = [];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      if (select(point, mesh)) indices.push(i);
    }
    if (indices.length) groups.push({ mesh, indices });
  });
  if (!groups.length) throw Error("No contact vertices selected");
  return (surface: { distanceToPoint(point: Vector3): number }) => {
    let min = Infinity;
    for (const { mesh, indices } of groups) {
      for (const i of indices) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
        min = Math.min(min, surface.distanceToPoint(point));
      }
    }
    return min;
  };
}

type Finger = { curl?: number; spread?: number };

/** Curl and thumb opposition run from 0 to 1. Spread from -1 to 1 closes or fans the fingers. Per-finger values override the shared values. */
export type HandPose = Finger & {
  index?: Finger;
  middle?: Finger;
  ring?: Finger;
  little?: Finger;
  thumb?: { curl?: number; opposition?: number };
};

/** Bind an open leftHand or rightHand with VRM 1 bone names and normalized T-pose axes (+X left, palms down, thumbs toward +Z). Each pose starts from the bound rotations. */
export function hand(wrist: Object3D) {
  const side =
    wrist.name === "leftHand" ? 1 : wrist.name === "rightHand" ? -1 : 0;
  if (!side) throw Error("Expected leftHand or rightHand, got " + wrist.name);
  const prefix = side === 1 ? "left" : "right";
  const delta = new Euler(0, 0, 0, "YXZ");
  function joint(name: string) {
    const bone = wrist.getObjectByName(prefix + name);
    if (!bone) throw Error("Missing joint " + prefix + name);
    const rest = bone.quaternion.clone();
    return (x: number, y: number, z: number) => {
      delta.set(x, side * y, side * z);
      bone.quaternion.setFromEuler(delta).premultiply(rest);
    };
  }
  function finger(name: string, fan: number) {
    const base = joint(name + "Proximal");
    const middle = joint(name + "Intermediate");
    const tip = joint(name + "Distal");
    return (pose: Finger | undefined, curl: number, spread: number) => {
      const bend = pose?.curl ?? curl;
      base(0, -fan * (pose?.spread ?? spread), -1.32 * bend);
      middle(0, 0, -1.72 * bend);
      tip(0, 0, -1.05 * bend);
    };
  }
  const index = finger("Index", 0.3);
  const middle = finger("Middle", 0.05);
  const ring = finger("Ring", -0.16);
  const little = finger("Little", -0.36);
  const base = joint("ThumbMetacarpal");
  const knuckle = joint("ThumbProximal");
  const tip = joint("ThumbDistal");
  return (pose: HandPose) => {
    const { curl = 0, spread = 0, thumb } = pose;
    index(pose.index, curl, spread);
    middle(pose.middle, curl, spread);
    ring(pose.ring, curl, spread);
    little(pose.little, curl, spread);
    const oppose = thumb?.opposition ?? curl;
    const bend = thumb?.curl ?? curl;
    base(0.62 * oppose, 0.19 * oppose, -0.56 * oppose);
    knuckle(0, 0.54 * bend, 0);
    tip(0, 0.56 * bend, 0);
  };
}
export { face, type Expression, type Mouth } from "./face.js";
