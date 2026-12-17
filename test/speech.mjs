import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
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
