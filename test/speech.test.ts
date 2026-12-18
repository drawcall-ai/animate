import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { CachedLipSyncLoader } from "@drawcall/animate/lip-sync";
import { viterbi } from "../dist/speech/ctc.js";
import { key, playback } from "../dist/speech/track.js";

test("the loader aligns both M closures and rechecks the recording on a cache hit", async (t) => {
  const cwd = process.cwd();
  const root = mkdtempSync(join(tmpdir(), "animate-"));
  t.after(() => {
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  });
  process.chdir(root);
  mkdirSync("public");
  // eSpeak NG 1.52, default English voice, resampled to 16 kHz.
  copyFileSync(new URL("mama.flac", import.meta.url), "public/mama.flac");
  const loader = new CachedLipSyncLoader();
  const line = { audio: "/mama.flac", text: "Mama" };
  const say = await loader.loadAsync(line);
  assert.ok(say(0.04).closure > 0.9);
  assert.ok(say(0.11).closure < 0.1);
  assert.ok(say(0.2).closure > 0.9);
  assert.ok(say(0.3).closure < 0.1);
  const cached = await loader.loadAsync(line);
  assert.deepEqual(cached.words, say.words);
  unlinkSync("public/mama.flac");
  await assert.rejects(loader.loadAsync(line), /mama.flac/);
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
