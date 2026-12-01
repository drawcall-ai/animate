import { finite, isArpabet, parseArpabet, type Phone, type Speech, VOWEL } from "./speech"

/** Mono samples, such as a Web Audio `AudioBuffer`. */
export interface Samples {
  readonly sampleRate: number
  getChannelData(channel: number): Float32Array
}

/**
 * A phone an aligner timed (s from the start of the recording). `arpabet` is its symbol as Montreal Forced Aligner's ARPA models write it
 * (`AA1`, `B`): convert other aligners' output to this, and drop silence labels (`sil`, `sp`, `spn`). A trailing stress digit sets
 * the stress; `stress` (on `Phone.stress`'s scale, not an ARPAbet digit) applies to a symbol without one; with neither, a vowel is
 * unstressed (0.3). `time`, its acoustic centre, is the middle of its span unless given.
 */
export interface TranscriptPhone {
  readonly arpabet: string
  readonly start: number
  readonly end: number
  readonly time?: number
  readonly stress?: number
}

/** A word as an aligner or a speech-to-text service gives it, punctuation and all, and when it is spoken (s), with its phones when an aligner timed them. */
export interface TranscriptWord {
  readonly text: string
  readonly start: number
  readonly end: number
  readonly phones?: readonly TranscriptPhone[]
}

/** what is wrong with `w`, the transcript's word `i`, if anything: its span (finite and in order, starting no earlier than
 * `before`'s) and its phones' */
function misword(w: TranscriptWord, i: number, before: TranscriptWord | undefined): string | undefined {
  const named = `word ${i} ("${w.text}")`
  if (misspan(w)) return `${named} spans ${w.start}…${w.end} s`
  if (before && w.start < before.start) return `${named} starts before the one before it`
  for (const [j, ph] of (w.phones ?? []).entries()) {
    const phone = `${named} has phone ${j} (${ph.arpabet})`
    if (misspan(ph)) return `${phone} that spans ${ph.start}…${ph.end} s`
    if (ph.time !== undefined && !(ph.start <= ph.time && ph.time <= ph.end)) return `${phone} at ${ph.time} s, outside its span`
    if (ph.stress !== undefined && !(ph.stress >= 0 && ph.stress <= 1)) return `${phone} of stress ${ph.stress}, not within 0…1`
  }
}

/** whether a span is not finite and in order */
const misspan = ({ start, end }: { start: number; end: number }) => !(finite(start) && finite(end) && start <= end)

/** A word as written without its punctuation, inner apostrophes, hyphens and single spaces kept, typographic ones (’ ʼ ‘ and — –) read as ' and -; '' when nothing of it is spoken. */
export const spoken = (text: string) =>
  text
    .replace(/[’ʼ‘]/gu, "'")
    .replace(/[—–]/gu, "-")
    .replace(/[^\p{L}\p{N}'\s-]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/^['\s-]+|['\s-]+$/g, "")

/** typical phone lengths in conversational speech (s): a word shorter than their sum is compressed, a longer one drawn out in its vowels */
const LENGTH = { stressed: 0.12, vowel: 0.08, consonant: 0.11 }
/** how much earlier laid-out phones are placed (s): word starts from transcription land a little late, and a mouth ahead of the
 * sound reads as natural where one behind it reads as bad lip sync */
const SHIFT = -0.03
/** a loudness frame (s) */
const FRAME = 0.01

/**
 * A `Speech` from a transcript and, given, its recording, its loudness measured from channel 0; without one (a line timed by
 * hand, or by a speech service's word timings) the speech has none, and a face says it evenly. Words with nothing spoken (a lone
 * dash) are dropped, so `Speech.words`, which phrases index, can be shorter than the transcript. A word's phones are used as given
 * (by `CachedSpeechAlignmentLoader` or another aligner); a word without is looked up in the CMU pronouncing dictionary, loaded only
 * then, and its phones laid out within the word. Throws, naming what is wrong, on a malformed transcript (a span that is not
 * finite and in order, words or phones out of order, an unknown phone) and on a word with no pronunciation (digits: spell numbers out).
 */
export async function createSpeech(transcript: readonly TranscriptWord[], audio?: Samples): Promise<Speech> {
  for (const [i, w] of transcript.entries()) {
    const problem = misword(w, i, transcript[i - 1])
    if (problem) throw new Error(`createSpeech: ${problem}`)
  }
  const samples = audio?.getChannelData(0),
    rate = audio?.sampleRate ?? 0
  const words = transcript.map((w) => ({ ...w, text: spoken(w.text) })).filter((w) => w.text)
  return {
    words: words.map(({ text, start, end }) => ({ text, start, end })),
    phones: await laidOut(words),
    loudness: samples ? loudness(samples, rate) : [],
  }
}

/** the words' phones, those of words without looked up and laid out to fill the word: compressed if it is short, drawn out in its vowels if it is long */
async function laidOut(words: readonly TranscriptWord[]): Promise<Phone[]> {
  const out: Phone[] = []
  let dictionary: typeof import("./pronounce") | undefined
  for (const [i, w] of words.entries()) {
    if (w.phones?.length) {
      out.push(...w.phones.map(aligned))
      continue
    }
    // (the dictionary is 4.5 MB: it loads only once a word needs it)
    dictionary ??= await import("./pronounce")
    const phones = dictionary.pronounce(w.text)
    const start = w.start + SHIFT,
      end = Math.min(w.end, words[i + 1]?.start ?? w.end) + SHIFT
    const want = phones.map((ph) => (ph.stress === 1 ? LENGTH.stressed : VOWEL.test(ph.arpabet) ? LENGTH.vowel : LENGTH.consonant))
    const total = want.reduce((a, b) => a + b, 0),
      spare = end - start - total
    const vowels = want.reduce((sum, d, j) => sum + (VOWEL.test(phones[j].arpabet) ? d : 0), 0)
    const length = (j: number) => {
      if (spare < 0) return (want[j] * (end - start)) / total
      if (vowels === 0) return want[j] + (spare * want[j]) / total
      return want[j] + (VOWEL.test(phones[j].arpabet) ? (spare * want[j]) / vowels : 0)
    }
    let t = start
    for (const [j, ph] of phones.entries()) {
      const d = length(j)
      t += d
      out.push({ ...ph, start: t - d, time: t - d / 2, end: t })
    }
  }
  for (const [i, ph] of out.entries())
    if (i > 0 && ph.time < out[i - 1].time) throw new Error(`createSpeech: phone ${i} (${ph.arpabet}) at ${ph.time} s comes before the one before it`)
  return out
}

/** an aligner's phone as a `Phone`, its stress digit, if any, moved into `stress` */
function aligned({ arpabet: symbol, start, end, time = (start + end) / 2, stress: given }: TranscriptPhone): Phone {
  const { arpabet, stress = given ?? (VOWEL.test(arpabet) ? 0.3 : 0) } = parseArpabet(symbol)
  if (!isArpabet(arpabet)) throw new Error(`createSpeech: unknown phone "${symbol}"; ARPAbet expected, such as AA1 or B`)
  return { arpabet, stress, time, start, end }
}

/** RMS loudness per frame; a frame's samples are rounded from its exact span, so the track stays at 100 a second */
function loudness(x: Float32Array, rate: number): number[] {
  const hop = rate * FRAME,
    out: number[] = []
  for (let i = 0; Math.round((i + 1) * hop) <= x.length; i++) {
    const a = Math.round(i * hop),
      b = Math.round((i + 1) * hop)
    let s = 0
    for (let k = a; k < b; k++) s += x[k] * x[k]
    out.push(Math.sqrt(s / (b - a)))
  }
  return out
}
