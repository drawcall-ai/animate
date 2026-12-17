import { key } from "./track.js";
import { type Phone, VOWEL } from "./phone.js";
import type { Expression } from "../face.js";
/** a target of the mouth: its shape, and how shut the lips are (0…1), which the face holds against whatever else would part them */
type Target = { shape: Expression; shut: number };

const target = (shape: Expression, shut = 0): Target => ({ shape, shut });
/** the jaw opens the mouth, the lower lip riding up with the lower teeth */
const jaw = (open: number, extra: Expression = {}): Target =>
  target({
    jawOpen: open,
    mouthClose: 0.2 * open,
    mouthShrugLower: 0.5 * open,
    ...extra,
  });
const spread = (open: number, k: number): Target =>
  jaw(open, { mouthStretchLeft: k, mouthSmileLeft: 0.4 * k });
/** rounding pushes the lips forward; funnel and pucker also drop the lower lip, which `mouthClose` lifts back over the teeth */
const round = (open: number, funnel: number, pucker: number): Target =>
  jaw(open, {
    mouthFunnel: funnel,
    mouthPucker: pucker,
    mouthClose: 0.2 * open + 0.1 * (funnel + pucker),
  });
/** the lips shut, held through the phone's span: pressed and rolled a little in, which keeps them together under a frown */
const CLOSED = target(
  { mouthPressLeft: 0.3, mouthRollLower: 0.3, mouthRollUpper: 0.2 },
  1,
);
/** the lower lip up under the upper teeth */
const LABIODENTAL = target({
  jawOpen: 0.06,
  mouthShrugLower: 0.4,
  mouthClose: 0.3,
  mouthRollLower: 0.5,
  mouthUpperUpLeft: 0.45,
});

/** targets per ARPAbet phone: the jaw opens most for a and o, little for ee and oo; the lips spread for ee and i, round for o, oo,
 * w and r, flare for sh. A diphthong glides through two. */
const TARGETS: Record<string, readonly Target[]> = {
  IY: [spread(0.06, 0.75)],
  IH: [spread(0.13, 0.45)],
  EY: [spread(0.17, 0.35), spread(0.07, 0.6)],
  EH: [spread(0.22, 0.35)],
  AE: [spread(0.34, 0.25)],
  AA: [round(0.42, 0.25, 0.1)],
  AH: [round(0.28, 0.1, 0.05)],
  AO: [round(0.34, 0.5, 0.25)],
  AY: [round(0.38, 0.15, 0.05), spread(0.08, 0.6)],
  AW: [round(0.38, 0.15, 0.05), round(0.08, 0.5, 0.8)],
  OY: [round(0.28, 0.5, 0.3), spread(0.08, 0.55)],
  OW: [round(0.24, 0.7, 0.4), round(0.1, 0.5, 0.8)],
  UW: [round(0.08, 0.5, 0.8)],
  UH: [round(0.13, 0.45, 0.5)],
  ER: [round(0.14, 0.5, 0.4)],
  W: [round(0.07, 0.5, 0.8)],
  R: [round(0.08, 0.4, 0.5)],
  SH: [round(0.1, 0.8, 0.3)],
  ZH: [round(0.1, 0.8, 0.3)],
  CH: [round(0.1, 0.7, 0.3)],
  JH: [round(0.1, 0.7, 0.3)],
  P: [CLOSED],
  B: [CLOSED],
  M: [CLOSED],
  F: [LABIODENTAL],
  V: [LABIODENTAL],
  S: [spread(0.04, 0.3)],
  Z: [spread(0.04, 0.3)],
  T: [jaw(0.05)],
  D: [jaw(0.05)],
  N: [jaw(0.05)],
  L: [jaw(0.1)],
  TH: [jaw(0.08, { tongueOut: 0.2 })],
  DH: [jaw(0.07, { tongueOut: 0.17 })],
  K: [jaw(0.06)],
  G: [jaw(0.06)],
  NG: [jaw(0.05)],
  HH: [jaw(0.12)],
  Y: [spread(0.06, 0.5)],
};

/** the consonants that leave the lips free, which round ahead for the vowel after them ("soon", "zoo"), by about this much of its rounding */
const ROUNDS_AHEAD = new Set("S Z T D N L K G Y HH".split(" "));
const AHEAD = 0.6;

/** where each gesture peaks against its phone's acoustic centre (s): stops and taps make contact before their release */
const OFFSET: Record<string, number> = {
  T: -0.06,
  D: -0.06,
  N: -0.03,
  L: -0.03,
  TH: -0.04,
  DH: -0.04,
  S: -0.02,
  Z: -0.02,
  SH: -0.03,
  CH: -0.06,
  JH: -0.06,
  W: -0.04,
  R: -0.02,
};
/** how far mouth shapes lead the sound (s) */
const LEAD = 0.02;
/** how long after a phone, followed by a pause or by nothing, the mouth is back at rest (s) */
const REST = 0.1;
/** the shortest gap between two phones' spans that the mouth rests in (s): a perceptible pause, not a stop's closure */
const PAUSE = 0.12;
/** the least time between one phone's first key and the next's (s): whatever their anticipation, phones keep their order */
const APART = 0.02;
/** a vowel with more room than this (s) holds its target, from `HOLD_IN` into its room until `HOLD_OUT` before its end */
const LONG = 0.2,
  HOLD_IN = 0.08,
  HOLD_OUT = 0.03;

/** when a phone's gesture would peak by itself (s): the lips shut as its span begins, other gestures about its acoustic centre */
const anticipated = (ph: Phone) =>
  TARGETS[ph.arpabet][0] === CLOSED
    ? ph.start
    : ph.time + (OFFSET[ph.arpabet] ?? (VOWEL.test(ph.arpabet) ? 0.01 : -0.02));

const scaled = ({ shape, shut }: Target, k: number): Target =>
  target(
    Object.fromEntries(
      Object.entries(shape).map(([name, value]) => [name, value * k]),
    ),
    shut,
  );
/** the vowel the phones after the `i`th come to before any pause */
function vowelAfter(phones: readonly Phone[], i: number): Phone | undefined {
  for (let j = i + 1; j < phones.length; j++) {
    if (phones[j].start - phones[j - 1].end > PAUSE) return;
    if (VOWEL.test(phones[j].arpabet)) return phones[j];
  }
}

/** a consonant's target rounded ahead for `vowel`'s: its funnel and pucker by `AHEAD`, the lips' spread giving way to them */
function roundedFor({ shape, shut }: Target, vowel: Target): Target {
  const funnel = AHEAD * (vowel.shape.mouthFunnel ?? 0),
    pucker = AHEAD * (vowel.shape.mouthPucker ?? 0),
    spread = 1 - Math.min(1, funnel + pucker);

  return target(
    {
      ...shape,
      mouthFunnel: funnel,
      mouthPucker: pucker,
      mouthClose: (shape.mouthClose ?? 0) + 0.1 * (funnel + pucker),
      mouthStretchLeft: (shape.mouthStretchLeft ?? 0) * spread,
      mouthSmileLeft: (shape.mouthSmileLeft ?? 0) * spread,
    },
    shut,
  );
}

export function articulate(phones: readonly Phone[]) {
  const keys: number[][] = [];
  const add = (t: number, target: Target) =>
    keys.push(key(t - LEAD, target.shape, target.shut));
  const long = phones.map(
    (ph, i) => VOWEL.test(ph.arpabet) && ph.end - ph.start > LONG,
  );
  // each phone's first key within its span and after the one before's: its anticipation kept where there is room for it
  const first: number[] = [];
  for (const [i, ph] of phones.entries()) {
    const own = long[i]
      ? ph.start + HOLD_IN
      : Math.min(ph.end, Math.max(ph.start, anticipated(ph)));
    first.push(i === 0 ? own : Math.max(first[i - 1] + APART, own));
  }
  const rest = target({});
  // the mouth rests before the first phone and in pauses
  if (phones.length) add(phones[0].start - REST, rest);
  for (const [i, ph] of phones.entries()) {
    const targets = TARGETS[ph.arpabet],
      k = VOWEL.test(ph.arpabet) ? 0.55 + 0.45 * ph.stress : 1,
      t0 = first[i],
      next = phones[i + 1];
    const vowel = ROUNDS_AHEAD.has(ph.arpabet)
      ? vowelAfter(phones, i)
      : undefined;
    const closed = targets[0] === CLOSED,
      own = scaled(targets[0], k),
      start = closed
        ? CLOSED
        : vowel
          ? roundedFor(own, TARGETS[vowel.arpabet][0])
          : own;
    add(t0, start);
    // a later key, held or gliding to: before the next phone's first, else none
    const later = (t: number, to: Target) => {
      const at = Math.min(t, (first[i + 1] ?? Infinity) - APART);
      if (at > t0 + 0.01) add(at, to);
    };
    const end = targets[1] ? scaled(targets[1], k) : start;
    // the lips held shut through the span, a long vowel held through its room, gliding to a diphthong's second target; a short
    // diphthong glides from its first target at the centre to its second near the end of its span
    if (closed) later(Math.max(ph.start + 0.02, ph.end - 0.01), CLOSED);
    else if (long[i]) later(ph.end - HOLD_OUT, end);
    else if (targets[1]) later(t0 + 0.75 * (ph.end - t0), end);
    // at rest in a gap between spans, back before the next phone's gesture begins
    if (!next) add(Math.max(ph.end, t0) + REST, rest);
    else if (next.start - ph.end > PAUSE) {
      const at = Math.min(ph.end + REST, first[i + 1] - REST / 2);
      if (at > t0 + APART && at < first[i + 1] - APART) add(at, rest);
    }
  }

  return keys;
}
