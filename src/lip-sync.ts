import { CacheEntry, publicFile } from "@drawcall/cache";
import { playback, type LipSync } from "./speech/track.js";
export type { LipSync };

/** Align recorded English dialogue in Node with the @drawcall/cache Vite plugin. Use a literal load, with a public path or absolute URL and the exact spoken text. */
export class CachedLipSyncLoader {
  constructor(private readonly options: { cachePath?: string } = {}) {}
  async loadAsync({
    audio,
    text,
  }: {
    audio: string;
    text: string;
  }): Promise<LipSync> {
    const local = audio.startsWith("/") && !audio.startsWith("//");
    if (!local && !URL.canParse(audio))
      throw Error("Expected a root-absolute audio path or full URL");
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
      dependencies: local ? [{ path: publicFile(audio) }] : [],
    });
    return playback(track);
  }
}
