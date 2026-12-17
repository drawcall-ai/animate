import { curve } from "../animate.js";
import type { Expression, Mouth } from "../face.js";

interface Word {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

export const ENERGY_RATE = 100;

export interface Track {
  keys: number[][];
  /** Relative energy from 0 to 255, sampled at ENERGY_RATE Hz. */
  energy: number[];
  words: Word[];
}

/** Sample at the audible time in seconds. The returned mouth is reused. Word times are in the same recording. */
export interface LipSync {
  (time: number): Mouth;
  readonly words: readonly Word[];
}

// Author only Left for paired shapes. Playback mirrors it to Right. The last channel holds lip closure.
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

export function key(time: number, { weights, closure }: Mouth) {
  return [time, ...channels.map((name) => weights[name] ?? 0), closure];
}

function isTrack(track: unknown): track is Track {
  if (
    !track ||
    typeof track !== "object" ||
    !("keys" in track) ||
    !("energy" in track) ||
    !("words" in track)
  )
    return false;
  const { keys, energy, words } = track;
  return (
    Array.isArray(energy) &&
    energy.length > 0 &&
    energy.every(Number.isFinite) &&
    Array.isArray(keys) &&
    keys.every(
      (row: unknown) =>
        Array.isArray(row) &&
        row.length === channels.length + 2 &&
        row.every(Number.isFinite),
    ) &&
    Array.isArray(words) &&
    words.every(
      (word: unknown) =>
        word !== null &&
        typeof word === "object" &&
        "text" in word &&
        typeof word.text === "string" &&
        "start" in word &&
        Number.isFinite(word.start) &&
        "end" in word &&
        Number.isFinite(word.end),
    )
  );
}

export function playback(track: unknown): LipSync {
  if (!isTrack(track)) throw Error("Invalid lip sync track");
  const { keys, energy, words } = track;
  const sample = curve(keys);
  const weights: Expression = {};
  const mouth = { weights, closure: 0 };
  const read = (time: number) => {
    if (!Number.isFinite(time)) throw Error("Expected a finite playback time");
    const values = sample(time);
    for (let i = 0; i < channels.length; i++) weights[channels[i]] = values[i];
    mouth.closure = values[channels.length];
    const open = 1 - mouth.closure;
    const frame = Math.max(
      0,
      Math.min(energy.length - 1, Math.round(time * ENERGY_RATE)),
    );
    weights.jawOpen =
      (weights.jawOpen ?? 0) * (0.6 + (0.8 * energy[frame]) / 255) * open;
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
