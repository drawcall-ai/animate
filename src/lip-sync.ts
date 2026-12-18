import { CacheEntry, resolvePublicURL } from "@drawcall/cache";
import { playback, type LipSync } from "./speech/track.js";
export type { LipSync };

/** Align recorded English dialogue in Node with the @drawcall/cache Vite plugin. Use a literal load, with a root-absolute public path and the exact spoken text. */
export class CachedLipSyncLoader {
  async loadAsync({
    audio,
    text,
  }: {
    audio: string;
    text: string;
  }): Promise<LipSync> {
    if (!audio.startsWith("/") || audio.startsWith("//"))
      throw Error("Expected a root-absolute public audio path");
    const entry = new CacheEntry({
      version: "animate/lip-sync@3",
      inputs: { audio, text },
      async resolve({ audio }) {
        const response = await fetch(resolvePublicURL(audio));
        if (!response.ok) throw Error("Could not load " + audio);
        return new Uint8Array(await response.arrayBuffer());
      },
      async compute({ text }, recording) {
        const { prepare } = await import("./speech/prepare.js");
        const track = await prepare(recording, text);
        return {
          "track.json": new TextEncoder().encode(JSON.stringify(track)),
        };
      },
    });
    const bytes = await entry.load("track.json");
    return playback(JSON.parse(new TextDecoder().decode(bytes)));
  }
}
