import { curve } from "../animate.js";
import type { Expression, Mouth } from "../face.js";

interface Word {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

export interface Track {
  keys: number[][];
  energy: number[];
  words: Word[];
}

/** Sample at the audible time in seconds. The returned mouth is reused. Word times are in the same recording. */
export interface LipSync {
  (time: number): Mouth;
  readonly words: readonly Word[];
}

// The two sides of each speech shape share one curve. The last channel holds lip closure.
const channels = [
  "jawOpen",
  "mouthClose",
  "mouthShrugLower",
  "mouthStretchLeft",
  "mouthSmileLeft",
  "mouthFunnel",
  "mouthPucker",
  "mouthPressLeft",
  "mouthRollLower",
  "mouthRollUpper",
  "mouthUpperUpLeft",
  "tongueOut",
] as const;

export function key(time: number, shape: Expression, closure: number) {
  return [time, ...channels.map((name) => shape[name] ?? 0), closure];
}

export function playback({ keys, energy, words }: Track): LipSync {
  if (!energy.length || keys.some((row) => row.length !== channels.length + 2))
    throw Error("Invalid lip sync track");
  const sample = curve(keys);
  const weights: Expression = {};
  const mouth = { weights, closure: 0 };
  const read = (time: number) => {
    if (!Number.isFinite(time)) throw Error("Expected a finite playback time");
    const values = sample(time);
    for (let i = 0; i < channels.length; i++) weights[channels[i]] = values[i];
    mouth.closure = values[channels.length];
    const open = 1 - mouth.closure;
    const level =
      energy[Math.max(0, Math.min(energy.length - 1, Math.round(time * 100)))];
    weights.jawOpen =
      (weights.jawOpen ?? 0) * (0.6 + (0.8 * level) / 255) * open;
    weights.mouthClose = Math.min(weights.jawOpen, weights.mouthClose ?? 0);
    weights.mouthFunnel = (weights.mouthFunnel ?? 0) * open;
    weights.mouthStretchRight = weights.mouthStretchLeft =
      (weights.mouthStretchLeft ?? 0) * open;
    weights.mouthUpperUpRight = weights.mouthUpperUpLeft =
      (weights.mouthUpperUpLeft ?? 0) * open;
    weights.mouthSmileRight = weights.mouthSmileLeft;
    weights.mouthPressRight = weights.mouthPressLeft;
    return mouth;
  };
  return Object.assign(read, { words });
}
