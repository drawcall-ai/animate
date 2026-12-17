import { CacheEntry, publicFile } from "@drawcall/cache";
import { playback, type LipSync } from "./speech/track.js";
export type { LipSync };

/** Align recorded English dialogue in Node with the @drawcall/cache Vite plugin. Use a literal load, with a root-absolute public path and the exact spoken text. */
export class CachedLipSyncLoader {
  constructor(
    private readonly options: {
      /** Cache URL including the Vite base, e.g. /app/_cache/ */
      cachePath?: string;
    } = {},
  ) {}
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
      version: "animate/lip-sync@1",
      basePath: this.options.cachePath,
      dependencies: { audio: { value: audio }, text: { value: text } },
    });
    const bytes = await entry.load();
    if (bytes) return playback(JSON.parse(new TextDecoder().decode(bytes)));
    const { prepare } = await import("#prepare");
    const track = await prepare(audio, text);
    await entry.save(new TextEncoder().encode(JSON.stringify(track)), {
      // Node callers outside Vite also need invalidation when a recording changes.
      dependencies: [{ path: publicFile(audio) }],
    });
    return playback(track);
  }
}
