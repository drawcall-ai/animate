import decode from "@audio/decode";
import resample from "@audio/resample-sinc";
import { publicURL } from "@drawcall/cache";
import {
  AutoModelForCTC,
  AutoProcessor,
  Tensor,
} from "@huggingface/transformers";
import { viterbi } from "./ctc.js";
import { articulate } from "./articulation.js";
import type { Track } from "./track.js";
import { pronounce } from "./pronounce.js";

// CTC forced alignment: a wav2vec2 model that hears IPA phones gives each 20 ms frame of the recording a probability per phone, and
// the most likely path through the text's dictionary phones, in order, times each of them.

const MODEL = "onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX";
/** the model's commit whose vocabulary `TOKEN` holds */
const REVISION = "c69750f5043e5e1f8a71ab95dd3b98338c280c92";
/** the model's sample rate (Hz) */
const RATE = 16000;
/** the model's blank token */
const BLANK = 0;
/** the model's token for each ARPAbet phone, by its IPA: stressed AH and ER sound other than unstressed ones */
const TOKEN: Record<string, number> = {
  AA: 41, // ɑː
  AE: 36, // æ
  AH1: 33, // ʌ
  AH: 7, // ə
  AO: 67, // ɔː
  AW: 53, // aʊ
  AY: 37, // aɪ
  EH: 14, // ɛ
  ER1: 63, // ɜː
  ER: 43, // ɚ
  EY: 44, // eɪ
  IH: 17, // ɪ
  IY: 30, // iː
  OW: 49, // oʊ
  OY: 100, // ɔɪ
  UH: 29, // ʊ
  UW: 46, // uː
  B: 26,
  CH: 66, // tʃ
  D: 12,
  DH: 22, // ð
  F: 23,
  G: 35, // ɡ
  HH: 39, // h
  JH: 60, // dʒ
  K: 11,
  L: 8,
  M: 13,
  N: 4,
  NG: 42, // ŋ
  P: 18,
  R: 27, // ɹ
  S: 5,
  SH: 38, // ʃ
  T: 6,
  TH: 52, // θ
  V: 25,
  W: 32,
  Y: 24, // j
  Z: 21,
  ZH: 65, // ʒ
};

function loadModel() {
  return Promise.all([
    AutoProcessor.from_pretrained(MODEL, { revision: REVISION }),
    AutoModelForCTC.from_pretrained(MODEL, { revision: REVISION, dtype: "q8" }),
  ]);
}

let loaded: ReturnType<typeof loadModel> | undefined;
function model() {
  return (loaded ??= loadModel().catch((error: unknown) => {
    loaded = undefined;
    throw error;
  }));
}

function loudness(samples: Float32Array) {
  const rms: number[] = [];
  for (let i = 0; i < samples.length; i += 160) {
    const frame = samples.subarray(i, i + 160);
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

export async function prepare(audio: string, text: string): Promise<Track> {
  const words = text
    .replaceAll("’", "'")
    .match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu);
  if (!words) throw Error("No words to align");
  const phones = words.flatMap((word, w) =>
    pronounce(word).map((p) => ({ ...p, w })),
  );
  const target = phones.map(({ arpabet, stress }) => {
    const token =
      (stress === 1 ? TOKEN[arpabet + "1"] : undefined) ?? TOKEN[arpabet];
    if (token === undefined) throw Error("Unknown phone " + arpabet);
    return token;
  });
  const response = await fetch(publicURL(audio));
  if (!response.ok)
    throw Error("Could not load " + audio + " (" + response.status + ")");

  const decoded = await decode(new Uint8Array(await response.arrayBuffer()));
  const samples = resample(decoded.channelData[0], {
    from: decoded.sampleRate,
    to: RATE,
  });
  const energy = loudness(samples);
  const [processor, ctc] = await model();
  const { logits }: { logits: unknown } = await ctc(await processor(samples));
  if (!(logits instanceof Tensor) || !(logits.data instanceof Float32Array))
    throw new Error(`${MODEL} gave no float32 logits`);
  const [, frames, tokens] = logits.dims;

  const spans = viterbi(logits.data, frames, tokens, target, BLANK);
  const frame = samples.length / RATE / frames;
  const centers = spans.map(([a, b]) => ((a + b + 1) * frame) / 2);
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
