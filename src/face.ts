import { Mesh, type Object3D } from "three";
// ARKit's 52 blendshapes, the standard a face is driven by.

const SIDED = [
  "eyeBlink",
  "eyeLookDown",
  "eyeLookIn",
  "eyeLookOut",
  "eyeLookUp",
  "eyeSquint",
  "eyeWide",
  "mouthSmile",
  "mouthFrown",
  "mouthDimple",
  "mouthStretch",
  "mouthPress",
  "mouthLowerDown",
  "mouthUpperUp",
  "browDown",
  "browOuterUp",
  "cheekSquint",
  "noseSneer",
] as const;
const CENTRAL = [
  "jawForward",
  "jawLeft",
  "jawRight",
  "jawOpen",
  "mouthClose",
  "mouthFunnel",
  "mouthPucker",
  "mouthLeft",
  "mouthRight",
  "mouthRollLower",
  "mouthRollUpper",
  "mouthShrugLower",
  "mouthShrugUpper",
  "browInnerUp",
  "cheekPuff",
  "tongueOut",
] as const;

type SidedShape = (typeof SIDED)[number];
/** An ARKit blendshape; `Left` and `Right` are the character's own. */
type BlendShape = `${SidedShape}${"Left" | "Right"}` | (typeof CENTRAL)[number];

const BLEND_SHAPES: readonly BlendShape[] = [
  ...SIDED.flatMap((shape) => [
    `${shape}Left` as const,
    `${shape}Right` as const,
  ]),
  ...CENTRAL,
];

/** Blendshape weights, ARKit's range being 0…1; a shape left out is at 0. */
export type Expression = Partial<Record<BlendShape, number>>;

export interface Mouth {
  readonly weights: Expression;
  /** 0…1. At 1, suppress jaw opening, its paired mouthClose and shapes that part the lips. Keep the mouth corners expressive. */
  readonly closure: number;
}

/** Bind ARKit targets across the head, eyes, teeth and tongue. Each call replaces the expression, leaving unrelated morphs alone. */
export function face(model: Object3D) {
  const targets: {
    values: number[];
    index: number;
    name: BlendShape;
    yields: boolean;
  }[] = [];
  model.traverse((mesh) => {
    if (
      !(mesh instanceof Mesh) ||
      !mesh.morphTargetInfluences ||
      !mesh.morphTargetDictionary
    )
      return;
    for (const name of BLEND_SHAPES) {
      const index = mesh.morphTargetDictionary[name];
      if (index === undefined) continue;
      targets.push({
        values: mesh.morphTargetInfluences,
        index,
        name,
        yields:
          /^(jawOpen|mouthClose|mouthFunnel|mouthLowerDown|mouthUpperUp|tongueOut)/.test(
            name,
          ),
      });
    }
  });
  if (!targets.length) throw Error("Missing ARKit face targets");
  return (expression: Expression, mouth?: Mouth) => {
    for (const { values, index, name, yields } of targets) {
      const amount =
        (expression[name] ?? 0) * (mouth && yields ? 1 - mouth.closure : 1);
      values[index] = Math.min(
        1,
        Math.max(0, amount + (mouth?.weights[name] ?? 0)),
      );
    }
  };
}
