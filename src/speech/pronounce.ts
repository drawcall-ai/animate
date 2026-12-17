// How words are pronounced, from the CMU pronouncing dictionary.

import { dictionary } from "cmu-pronouncing-dictionary";
import { parseArpabet, VOWEL } from "./phone.js";

/** a rough guess for words missing from the dictionary, a phone for each letter a…z, keeping the lips' closures on b, m and p */
const LETTER: Record<string, string> = Object.fromEntries(
  "AE B K D EH F G HH IH JH K L M N AA P K R S T AH V W K Y Z"
    .split(" ")
    .map((p, i) => [String.fromCharCode(97 + i), p]),
);

export function pronounce(word: string) {
  const part = word.toLowerCase();
  if (!/^[a-z']+$/.test(part))
    throw Error("Expected English words with numbers spelled out: " + word);
  if (Object.hasOwn(dictionary, part))
    return dictionary[part].split(" ").map(parseArpabet);
  console.warn("Approximating pronunciation for unknown word: " + word);
  return [...part]
    .filter((c) => c !== "'")
    .map((c) => ({
      arpabet: LETTER[c],
      stress: VOWEL.test(LETTER[c]) ? 0.6 : 0,
    }));
}
