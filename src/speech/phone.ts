/** A phone as spoken: `arpabet` its ARPAbet symbol without the stress digit (`AA`, `B`), `time` its acoustic centre within its span, `stress` 1 primary, 0.6 secondary, 0.3 unstressed, 0 for a consonant. */
export interface Phone {
  readonly arpabet: string;
  readonly stress: number;
  readonly time: number;
  readonly start: number;
  readonly end: number;
}

/** `Phone.stress` for each ARPAbet stress digit */
const STRESS: Record<string, number> = { 1: 1, 2: 0.6, 0: 0.3 };

/** An ARPAbet symbol as dictionaries and aligners write it (`AA1`): the phone and, with a digit, its stress. */
export function parseArpabet(symbol: string): {
  arpabet: string;
  stress: number;
} {
  const match = /^(\D+)([012])$/.exec(symbol);
  return match
    ? { arpabet: match[1], stress: STRESS[match[2]] }
    : { arpabet: symbol, stress: 0 };
}

export const VOWEL = /^(AA|AE|AH|AO|AW|AY|EH|ER|EY|IH|IY|OW|OY|UH|UW)$/;
