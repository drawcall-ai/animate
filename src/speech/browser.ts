export function prepare(audio: string): never {
  throw Error(
    "No cached lip sync for " +
      audio +
      ". Use a literal CachedLipSyncLoader load with the @drawcall/cache Vite plugin.",
  );
}
