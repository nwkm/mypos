/** Linear-interpolation resampler: converts PCM `samples` at `fromRate` Hz
 * to `toRate` Hz. Good enough for feeding speech into whisper.cpp (which
 * expects 16kHz mono) — no need for a full sinc-based resampling library. */
export function resampleTo(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return samples;

  const ratio = fromRate / toRate;
  const outLength = Math.round(samples.length / ratio);
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const srcIndex = Math.floor(srcPos);
    const frac = srcPos - srcIndex;
    const a = samples[srcIndex] ?? 0;
    const b = samples[srcIndex + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }

  return out;
}
