/** The first and last frame of each target token on the most likely CTC path: the states alternate blank and target tokens, and a
 * path stays, steps to the next state, or skips a blank between two different tokens. `scores`: raw logits, `tokens` a frame */
export function viterbi(
  scores: Float32Array,
  frames: number,
  tokens: number,
  target: number[],
  blank: number,
): [number, number][] {
  if (!frames) throw Error("No audio frames to align");
  if (target.length === 0) throw new Error("Nothing to align: no tokens");
  const states = 2 * target.length + 1;
  const tokenOf = (s: number) => (s % 2 ? target[(s - 1) / 2] : blank);
  const score = new Float32Array(frames * states).fill(-Infinity),
    back = new Int8Array(frames * states);
  score[0] = scores[blank];
  score[1] = scores[target[0]];
  for (let t = 1; t < frames; t++)
    for (let s = 0; s < states; s++) {
      const at = (d: number) => score[(t - 1) * states + s - d];
      let best = at(0),
        from = 0;
      if (s > 0 && at(1) > best) [best, from] = [at(1), 1];
      if (s > 1 && s % 2 && tokenOf(s) !== tokenOf(s - 2) && at(2) > best)
        [best, from] = [at(2), 2];
      score[t * states + s] = best + scores[t * tokens + tokenOf(s)];
      back[t * states + s] = from;
    }
  const end = (frames - 1) * states;
  if (Math.max(score[end + states - 1], score[end + states - 2]) === -Infinity)
    throw new Error("The recording is too short for its text");
  let s =
    score[end + states - 1] > score[end + states - 2] ? states - 1 : states - 2;
  const spans: [number, number][] = target.map(() => [-1, -1]);
  for (let t = frames - 1; t >= 0; t--) {
    if (s % 2) {
      const span = spans[(s - 1) / 2];
      if (span[1] < 0) span[1] = t;
      span[0] = t;
    }
    s -= back[t * states + s];
  }
  return spans;
}
