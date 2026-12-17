import test from "node:test";
import assert from "node:assert/strict";
import { Group, Mesh } from "three";
import { face } from "@drawcall/animate";
import { articulate } from "../dist/speech/articulation.js";
import { playback } from "../dist/speech/track.js";

test("a lip seal suppresses jaw opening while preserving a smile and blink on every mesh", () => {
  const model = new Group();
  function part() {
    const mesh = new Mesh();
    mesh.morphTargetDictionary = {
      jawOpen: 0,
      mouthSmileLeft: 1,
      eyeBlinkRight: 2,
      custom: 3,
    };
    mesh.morphTargetInfluences = [0, 0, 0, 0.4];
    model.add(mesh);
    return mesh.morphTargetInfluences;
  }
  const skin = part(),
    teeth = part(),
    act = face(model);
  const keys = articulate(
    ["AA", "M", "AA"].map((arpabet, i) => ({
      arpabet,
      start: i * 0.2,
      time: i * 0.2 + 0.1,
      end: i * 0.2 + 0.2,
      stress: 1,
    })),
  );
  const say = playback({ keys, energy: [255], words: [] });
  act({ jawOpen: 0.25, mouthSmileLeft: 0.8, eyeBlinkRight: 1 }, say(0.25));
  assert.deepEqual(skin, [0, 0.8, 1, 0.4]);
  assert.deepEqual(teeth, skin);
  act({}, say(0.09));
  assert.ok(skin[0] > 0.4);
  assert.equal(skin[2], 0);
  act({});
  assert.deepEqual(teeth, [0, 0, 0, 0.4]);
});
