import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CachedLipSyncLoader } from "@drawcall/animate/lip-sync";
import { viterbi } from "../dist/speech/ctc.js";
import { prepare } from "../dist/speech/prepare.js";
import { playback } from "../dist/speech/track.js";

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
