export function prepare(audio: string): never {
  throw Error(
    "No cached lip sync for " +
      audio +
      ". Check the Vite log for @drawcall/cache warming errors, the literal load and cachePath.",
  );
}
