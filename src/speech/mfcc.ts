import FFT from "fft.js";

export const RATE = 16000;
export const WINDOW = 400;
export const HOP = 160;
const SIZE = 512;
const BANDS = 26;
const CEPSTRA = 13;
export const FEATURES = 3 * CEPSTRA;
const fft = new FFT(SIZE);
const hamming = Float32Array.from(
  { length: WINDOW },
  (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (WINDOW - 1)),
);

// Triangles spaced uniformly on the mel scale from 0 Hz to Nyquist.
const bins = Array.from({ length: BANDS + 2 }, (_, i) => {
  const hz = 700 * ((1 + RATE / 1400) ** (i / (BANDS + 1)) - 1);
  return Math.floor(((SIZE + 1) * hz) / RATE);
});
const filters = Array.from({ length: BANDS }, (_, i) => {
  const left = bins[i],
    peak = bins[i + 1],
    right = bins[i + 2];
  return Float32Array.from({ length: right - left }, (_, j) =>
    Math.min(j / (peak - left), (right - left - j) / (right - peak)),
  );
});
const cosine = Array.from({ length: CEPSTRA }, (_, i) =>
  Array.from({ length: BANDS }, (_, j) =>
    Math.cos((Math.PI * i * (j + 0.5)) / BANDS),
  ),
);

/** 13 cepstra and their first and second differences, normalized per recording. */
export function mfcc(samples: Float32Array) {
  if (samples.length < WINDOW)
    throw Error("Recording shorter than one audio frame");
  const frames = 1 + Math.floor((samples.length - WINDOW) / HOP);
  const input = new Float32Array(SIZE);
  const spectrum = new Float64Array(2 * SIZE);
  const power = new Float32Array(SIZE / 2 + 1);
  const mel = new Float32Array(BANDS);
  const out = new Float32Array(frames * FEATURES);
  for (let t = 0; t < frames; t++) {
    for (let j = 0; j < WINDOW; j++) {
      const i = t * HOP + j;
      input[j] = (samples[i] - 0.97 * (samples[i - 1] ?? 0)) * hamming[j];
    }
    fft.realTransform(spectrum, input);
    for (let i = 0; i < power.length; i++)
      power[i] = spectrum[2 * i] ** 2 + spectrum[2 * i + 1] ** 2;
    for (let i = 0; i < BANDS; i++) {
      const filter = filters[i];
      let sum = 0;
      for (let j = 0; j < filter.length; j++)
        sum += filter[j] * power[bins[i] + j];
      mel[i] = Math.log(sum + 1e-10);
    }
    for (let i = 0; i < CEPSTRA; i++)
      out[t * FEATURES + i] = cosine[i].reduce(
        (sum, c, j) => sum + c * mel[j],
        0,
      );
  }

  // Compute both orders before normalization, repeating edge frames.
  for (let i = 0; i < 2 * CEPSTRA; i++) {
    const at = (t: number) =>
      out[Math.max(0, Math.min(t, frames - 1)) * FEATURES + i];
    for (let t = 0; t < frames; t++)
      out[t * FEATURES + i + CEPSTRA] =
        (at(t + 1) - at(t - 1) + 2 * (at(t + 2) - at(t - 2))) / 10;
  }
  for (let i = 0; i < FEATURES; i++) {
    let sum = 0,
      squares = 0;
    for (let j = i; j < out.length; j += FEATURES) {
      sum += out[j];
      squares += out[j] ** 2;
    }
    const mean = sum / frames;
    const deviation = Math.sqrt(Math.max(1e-10, squares / frames - mean ** 2));
    for (let j = i; j < out.length; j += FEATURES)
      out[j] = (out[j] - mean) / deviation;
  }
  return out;
}
