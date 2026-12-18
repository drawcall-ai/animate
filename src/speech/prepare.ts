/// <reference types="node" />
import decode from "@audio/decode";
import resample from "@audio/resample-sinc";
import { readFileSync } from "node:fs";
import { mfcc, FEATURES, RATE, HOP, WINDOW } from "./mfcc.js";
import { viterbi } from "./ctc.js";
import { articulate } from "./articulation.js";
import { ENERGY_RATE, type Track } from "./track.js";
import { pronounce } from "./pronounce.js";

// The aligner emits one score per ARPAbet phone followed by the CTC blank.
const PHONES =
  "AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH".split(
    " ",
  );
const model = new WebAssembly.Module(
  readFileSync(new URL("../../aligner/english.wasm", import.meta.url)),
);

function predict(features: Float32Array, frames: number) {
  const { memory, input, run } = new WebAssembly.Instance(model).exports;
  if (
    !(memory instanceof WebAssembly.Memory) ||
    typeof input !== "function" ||
    typeof run !== "function"
  )
    throw Error("Invalid English aligner");
  const start = input(frames);
  if (!start) throw Error("Recording too large for the English aligner");
  new Float32Array(memory.buffer, start, features.length).set(features);
  return new Float32Array(
    memory.buffer,
    run(frames),
    frames * (PHONES.length + 1),
  );
}

function measureEnergy(samples: Float32Array) {
  const step = RATE / ENERGY_RATE;
  const rms: number[] = [];
  for (let i = 0; i < samples.length; i += step) {
    const frame = samples.subarray(i, i + step);
    rms.push(Math.sqrt(frame.reduce((s, x) => s + x * x, 0) / frame.length));
  }
  const smooth = rms.map((_, i) => {
    const window = rms.slice(Math.max(0, i - 3), i + 4);
    return window.reduce((a, b) => a + b) / window.length;
  });
  const peak = smooth.reduce((a, b) => Math.max(a, b), 0);
  if (!peak) throw Error("Silent recording");
  return smooth.map((v) => Math.round((v / peak) * 255));
}

export async function prepare(audio: Uint8Array, text: string): Promise<Track> {
  const words = text
    .replaceAll("’", "'")
    .match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu);
  if (!words) throw Error("No words to align");
  const phones = words.flatMap((word, w) =>
    pronounce(word).map((p) => ({ ...p, w })),
  );
  const target = phones.map(({ arpabet }) => {
    const token = PHONES.indexOf(arpabet);
    if (token < 0) throw Error("Unknown phone " + arpabet);
    return token;
  });
  const decoded = await decode(audio);
  const samples = resample(decoded.channelData[0], {
    from: decoded.sampleRate,
    to: RATE,
  });
  const energy = measureEnergy(samples);
  const features = mfcc(samples);
  const frames = features.length / FEATURES;
  const spans = viterbi(
    predict(features, frames),
    frames,
    PHONES.length + 1,
    target,
    PHONES.length,
  );
  // A frame is centred half a window after its first sample.
  const centers = spans.map(([a, b]) => ((a + b) * HOP + WINDOW) / (2 * RATE));
  const timed = phones.map((p, i) => {
    const time = centers[i];
    const start = i
      ? Math.max(time - 0.15, (centers[i - 1] + time) / 2)
      : time - 0.08;
    const end =
      i + 1 < phones.length
        ? Math.min(time + 0.15, (centers[i + 1] + time) / 2)
        : time + 0.1;
    return { ...p, start, time, end };
  });
  const timings = words.map((text, w) => {
    const own = timed.filter((p) => p.w === w);
    return {
      text,
      start: Math.max(0, own[0].start),
      end: own[own.length - 1].end,
    };
  });
  return { keys: articulate(timed), energy, words: timings };
}
