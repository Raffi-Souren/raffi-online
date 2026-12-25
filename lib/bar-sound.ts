// Small sounds for the arcade bar: glass, taps, corks. Each cue is worked out
// sample by sample, so there are no audio files and a test can listen to it.
// They follow the site's volume and sit under whatever is playing.

export type BarCue = "glass" | "set" | "slide" | "pour" | "wine" | "pop" | "sip"

export const BAR_CUES: Record<BarCue, number> = {
  glass: 0.22, set: 0.26, slide: 1.02, pour: 2.55, wine: 1.9, pop: 0.8, sip: 0.52,
}

export function isBarCue(value: unknown): value is BarCue {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BAR_CUES, value)
}

/** A resonator: noise in, a pitched, glassy or watery ring out. */
function resonator(rate: number) {
  let low = 0
  let band = 0
  return (input: number, hz: number, damping: number) => {
    const f = 2 * Math.sin(Math.PI * Math.min(0.16, hz / rate))
    low += f * band
    band += f * (input - low - damping * band)
    return band
  }
}

export function barSamples(cue: BarCue, rate = 44100): Float32Array {
  const seconds = BAR_CUES[cue]
  const out = new Float32Array(Math.floor(seconds * rate))
  let seed = 4021
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const body = resonator(rate)
  const air = resonator(rate)
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const u = t / seconds
    const n = noise()
    let v = 0
    if (cue === "glass" || cue === "set") {
      // A set-down is wood first and glass second. A clink is the reverse.
      const ring = cue === "glass" ? 0.3 : 0.1
      v = Math.exp(-t * 60) * body(n, cue === "glass" ? 900 : 260, 0.5) * (cue === "glass" ? 0.5 : 1.3)
      for (const [hz, fall] of [[2310, 26], [3890, 38], [5630, 55]]) v += ring * Math.exp(-t * fall) * Math.sin(2 * Math.PI * hz * t) * 0.5
    } else if (cue === "slide") {
      const speed = (1 - u) ** 2
      v = speed * Math.min(1, t * 30) * (body(n, 500 + 900 * speed, 0.6) * 0.8 + air(n, 2600, 0.9) * 0.14)
    } else if (cue === "pour" || cue === "wine") {
      // The note climbs as the glass fills. Wine comes out in gulps.
      const gulp = cue === "wine" ? 0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * (4.6 + 1.6 * u) * t)) ** 1.6 : 0.82 + 0.18 * Math.sin(2 * Math.PI * 11 * t)
      const edge = Math.min(1, t * 22) * Math.min(1, (seconds - t) * 12)
      const pitch = cue === "wine" ? 380 + 420 * u : 560 + 980 * u * u
      v = edge * (gulp * body(n, pitch * (1 + 0.08 * Math.sin(2 * Math.PI * 7.3 * t)), 0.16) * 0.42 + air(n, 4200, 1.1) * (cue === "pour" ? 0.13 + 0.09 * u : 0.05))
    } else if (cue === "pop") {
      phase += (2 * Math.PI * (170 + 620 * Math.exp(-t * 70))) / rate
      v = Math.min(1, t * 1400) * Math.exp(-t * 48) * (0.7 * Math.sin(phase) + 0.22 * n) + 0.13 * air(n, 5200, 1) * Math.min(1, t * 40) * Math.exp(-t * 4.5)
    } else {
      const draw = Math.sin(Math.PI * Math.min(1, t / 0.26)) * (t < 0.26 ? 1 : 0)
      phase += (2 * Math.PI * (150 - 40 * u)) / rate
      v = draw * body(n, 900 + 1500 * (t / 0.26), 0.5) * 0.34 + (t > 0.34 ? 0.32 * Math.exp(-(t - 0.34) * 34) * Math.sin(phase) : 0)
    }
    // Fade the last few milliseconds, so no cue ends on a click.
    out[i] = Math.max(-1, Math.min(1, v * Math.min(1, (seconds - t) * 120)))
  }
  return out
}

export function makeBarSound() {
  let ctx: AudioContext | undefined
  const buffers = new Map<BarCue, AudioBuffer>()
  return {
    /** Call from a tap or key press: browsers only start audio after one. */
    unlock() {
      if (typeof window === "undefined" || !window.AudioContext) return
      try {
        ctx ??= new AudioContext()
        if (ctx.state === "suspended") void ctx.resume().catch(() => {})
      } catch {
        /* The bar is just as good quiet. */
      }
    },
    play(cue: BarCue, volume: number) {
      if (!volume) return
      this.unlock()
      if (!ctx) return
      try {
        let buffer = buffers.get(cue)
        if (!buffer) {
          const samples = barSamples(cue, ctx.sampleRate)
          buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
          buffer.copyToChannel(samples, 0)
          buffers.set(cue, buffer)
        }
        const source = ctx.createBufferSource()
        const gain = ctx.createGain()
        source.buffer = buffer
        gain.gain.value = 0.003 * Math.min(100, volume)
        source.connect(gain).connect(ctx.destination)
        source.start()
      } catch {
        /* Silent on devices without Web Audio. */
      }
    },
    dispose() {
      void ctx?.close().catch(() => {})
      ctx = undefined
      buffers.clear()
    },
  }
}
