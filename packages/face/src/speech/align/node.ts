import decode from "@audio/decode"
import resample from "@audio/resample-sinc"
import { publicURL } from "@drawcall/cache"
import { AutoModelForCTC, AutoProcessor, Tensor } from "@huggingface/transformers"
import { spoken, type TranscriptWord } from "../create"
import { pronounce } from "../pronounce"
import { logSoftmax, spanned, viterbi } from "./ctc"

// CTC forced alignment: a wav2vec2 model that hears IPA phones gives each 20 ms frame of the recording a probability per phone, and
// the most likely path through the text's dictionary phones, in order, times each of them.

const MODEL = "onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX"
/** the model's commit whose vocabulary `TOKEN` holds */
const REVISION = "c69750f5043e5e1f8a71ab95dd3b98338c280c92"
/** the model's sample rate (Hz) */
const RATE = 16000
/** the model's blank token */
const BLANK = 0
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
}

// (one model for every load the cache plugin runs at once; a failed load is forgotten, so the next call tries again)
let loaded: Promise<[Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>, Awaited<ReturnType<typeof AutoModelForCTC.from_pretrained>>]> | undefined
const model = () =>
  (loaded ??= Promise.all([
    AutoProcessor.from_pretrained(MODEL, { revision: REVISION }),
    AutoModelForCTC.from_pretrained(MODEL, { revision: REVISION, dtype: "q8" }),
  ]).catch((error: unknown) => {
    loaded = undefined
    throw error
  }))

/** `text`'s words and phones timed in the recording at `audio` (a public path or URL). */
export async function align(audio: string, text: string): Promise<TranscriptWord[]> {
  const words = text
    .split(/\s+/)
    .map(spoken)
    .filter(Boolean)
    .map((word) => ({ word, phones: pronounce(word) }))
  if (words.length === 0) throw new Error(`Nothing to align in the text for ${audio}: "${text}"`)
  const response = await fetch(publicURL(audio))
  if (!response.ok) throw new Error(`Could not load ${audio} (${response.status})`)
  const [processor, ctc] = await model()
  const phones = words.flatMap(({ phones }, w) => phones.map((ph) => ({ ...ph, w })))
  const target = phones.map(({ arpabet, stress }) => TOKEN[stress === 1 && TOKEN[`${arpabet}1`] ? `${arpabet}1` : arpabet])

  const decoded = await decode(new Uint8Array(await response.arrayBuffer()))
  const samples = resample(decoded.channelData[0], { from: decoded.sampleRate, to: RATE })
  const { logits }: { logits: unknown } = await ctc(await processor(samples))
  if (!(logits instanceof Tensor) || !(logits.data instanceof Float32Array)) throw new Error(`${MODEL} gave no float32 logits`)
  const [, frames, tokens] = logits.dims
  const spans = viterbi(logSoftmax(logits.data, frames, tokens), frames, tokens, target, BLANK)
  const frame = samples.length / RATE / frames

  const timed = spanned(phones.map(({ arpabet, stress }, k) => ({ arpabet, stress, time: ((spans[k][0] + spans[k][1] + 1) / 2) * frame })))
  return words.map(({ word }, w) => {
    const own = timed.filter((_, k) => phones[k].w === w)
    return { text: word, start: own[0].start, end: own[own.length - 1].end, phones: own }
  })
}
