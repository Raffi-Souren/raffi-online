/**
 * What the silos in Red Hook show. With the radio on they are ten bars of
 * whatever is playing, kick at one end and hi-hats at the other. With it off
 * they show the tide, slowly. Pure: the beat and the clock in, ten heights out.
 */
export const BARS = 10
const frac = v => v - Math.floor(v)
const hash = (a, b) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453)

/** `beat` is the radio's own beat count, or null. Heights run 0 to 1. */
export function harborLevels(beat, time, out = new Float32Array(BARS), { calm = false } = {}) {
  for (let i = 0; i < BARS; i++) {
    const tide = 0.3 + 0.13 * Math.sin(time * 0.42 - i * 0.55) + 0.05 * Math.sin(time * 0.9 + i)
    if (beat === null || calm) { out[i] = beat === null ? tide : tide + 0.18; continue }
    // Low bars jump on every beat, the middle on two and four, the top on eighths.
    const low = Math.max(0, 1 - i / 3.4), high = Math.max(0, (i - 5) / 4), mid = Math.max(0, 1 - Math.abs(i - 4.4) / 2.8)
    const at = Math.floor(beat), kick = Math.exp(-3.6 * frac(beat)), snare = at % 2 ? Math.exp(-4.2 * frac(beat)) : 0.18, hat = Math.exp(-5 * frac(beat * 2))
    const own = 0.72 + 0.28 * hash(i, Math.floor(beat * (i > 5 ? 2 : 1)))
    out[i] = Math.min(1, 0.16 + own * (0.84 * low * kick + 0.8 * mid * snare + 0.66 * high * hat) + 0.1 * tide)
  }
  return out
}
