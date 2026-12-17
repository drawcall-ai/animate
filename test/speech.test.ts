import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CachedLipSyncLoader } from "@drawcall/animate/lip-sync";
import { viterbi } from "../dist/speech/ctc.js";
import { prepare } from "../dist/speech/prepare.js";
import { key, playback } from "../dist/speech/track.js";

test("the bundled aligner separates both M closures in Mama", async () => {
  // eSpeak NG 1.52, default English voice, resampled to 16 kHz.
  const audio = readFileSync(new URL("mama.flac", import.meta.url));
  const track = await prepare(
    "data:audio/flac;base64," + audio.toString("base64"),
    "Mama",
  );
  const say = playback(track);
  assert.ok(say(0.04).closure > 0.9);
  assert.ok(say(0.11).closure < 0.1);
  assert.ok(say(0.2).closure > 0.9);
  assert.ok(say(0.3).closure < 0.1);
});

test("invalid cached weights fail before interpolation", () => {
  const rest = { weights: {}, closure: 0 };
  const keys: unknown[][] = [key(0, rest), key(1, rest)];
  keys[0][1] = null;
  assert.throws(
    () => playback({ keys, energy: [0], words: [] }),
    /Invalid lip sync track/,
  );
});

test("repeated phones need a blank frame between them", () => {
  const heard = Float32Array.of(0, 9, 0, 9, 9, 0, 0, 9, 0, 9);
  assert.deepEqual(viterbi(heard, 5, 2, [1, 1], 0), [
    [0, 1],
    [3, 4],
  ]);
  assert.throws(() => viterbi(heard, 2, 2, [1, 1], 0), /too short/);
});

test("relative audio paths are ambiguous during cache warming", async () => {
  await assert.rejects(
    new CachedLipSyncLoader().loadAsync({ audio: "line.mp3", text: "Hi" }),
    /root-absolute/,
  );
});
