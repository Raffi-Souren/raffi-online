const seconds = { jump: .11, hit: .14, pickup: .16, out: .38, drop: .1, mix: .27, launch: .21 }
export type MashCue = keyof typeof seconds

// Render each one-shot once. The noise generator is independent of the fight.
function renderCue(ctx: AudioContext, cue: MashCue) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, Math.ceil(seconds[cue] * rate), rate)
  const samples = buffer.getChannelData(0)
  let seed = 705, low = 0, band = 0, phase = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate, u = t / seconds[cue]
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    const noise = seed / 2147483648
    // Sweep a narrow band of noise back and forth like a record under a needle.
    const scratch = Math.abs(Math.cos(2.5 * Math.PI * u))
    const hz = cue === "mix" ? 390 + 2200 * scratch : 550 + 1800 * (cue === "jump" ? u : 1 - u)
    const f = 2 * Math.sin(Math.PI * Math.min(.16, hz / rate))
    low += f * band
    band += f * (noise - low - .55 * band)

    let value: number
    if (cue === "jump" || cue === "launch") {
      const air = Math.sin(Math.PI * u) ** 2
      value = air * band * (cue === "jump" ? .28 : .54) + .12 * noise * Math.exp(-90 * t)
    } else if (cue === "pickup") {
      // A little metallic click with the pitch rising as the disc spins up.
      phase += 2 * Math.PI * (780 + 1300 * u) / rate
      value = (.32 * Math.sin(phase) + .1 * Math.sin(phase * 2.36) + .14 * band) * Math.exp(-18 * t)
    } else if (cue === "out") {
      phase += 2 * Math.PI * (55 + 470 * (1 - u) ** 3) / rate
      value = (.37 * Math.sin(phase) + .33 * low) * (1 - u) ** 2
    } else {
      // A falling kick under a short crack. Mix drags the needle on the tail.
      const mix = cue === "mix", drop = cue === "drop"
      phase += 2 * Math.PI * ((mix ? 65 : drop ? 130 : 96) + 230 * Math.exp(-65 * t)) / rate
      value = (drop ? .32 : .75) * Math.sin(phase) * Math.exp(-(mix ? 14 : 26) * t)
      value += (drop ? .21 : .58) * noise * Math.exp(-77 * t)
      if (mix) value += .54 * band * scratch * (1 - u)
    }
    const fade = Math.min(1, t * 1000, (samples.length - 1 - i) * 160 / rate)
    samples[i] = fade * Math.tanh(value)
  }
  return buffer
}

export function createMashSound() {
  let ctx: AudioContext | undefined, master: GainNode | undefined
  let paused = true, disposed = false
  const bank = new Map<MashCue, AudioBuffer>()
  const last = new Map<MashCue, number>()
  const voices = new Set<AudioBufferSourceNode>()

  function pause() {
    paused = true
    last.clear()
    voices.forEach(source => source.stop())
    voices.clear()
    if (ctx?.state === "running") void ctx.suspend().catch(() => {})
  }

  return {
    unlock() {
      if (disposed || typeof window === "undefined") return
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Audio) return
      try {
        if (!ctx || ctx.state === "closed") {
          ctx = new Audio()
          master = ctx.createGain()
          master.gain.value = .23 // At most four simultaneous voices, even on a double knockout.
          master.connect(ctx.destination)
        }
        if (paused || ctx.state !== "running") void ctx.resume().catch(() => {})
        paused = false
      } catch { /* Keep the cabinet playable without audio. */ }
    },
    play(cue: MashCue) {
      if (paused || !ctx || !master || ctx.state !== "running" || voices.size >= 4) return
      if (ctx.currentTime - (last.get(cue) ?? -1) < .06) return
      let buffer = bank.get(cue)
      if (!buffer) {
        buffer = renderCue(ctx, cue)
        bank.set(cue, buffer)
      }
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(master)
      source.onended = () => voices.delete(source)
      source.start()
      voices.add(source)
      last.set(cue, ctx.currentTime)
    },
    pause,
    dispose() {
      disposed = true
      paused = true
      voices.clear()
      bank.clear()
      master?.disconnect()
      if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {})
      ctx = master = undefined
    },
  }
}
