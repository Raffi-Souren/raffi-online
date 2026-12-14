// Short, gesture-triggered sounds only. The SoundCloud player
// keeps its own mix, playback position and volume across the whole visit.
export function makeFoley() {
  let ctx: AudioContext | undefined
  let purr: AudioBufferSourceNode | undefined
  return {
    quiet() {
      purr?.stop()
      purr = undefined
    },
    tap(kind: "sleeve" | "latch" | "switch" | "purr", pan: number, volume: number) {
      if (!volume || !window.AudioContext) return
      try {
        ctx ??= new AudioContext()
        const audio = ctx
        if (audio.state === "suspended") void audio.resume().catch(() => {})
        const seconds = kind === "purr" ? 1.95 : kind === "sleeve" ? 0.23 : kind === "latch" ? 0.34 : 0.07
        const noise = audio.createBuffer(1, Math.floor(audio.sampleRate * seconds), audio.sampleRate)
        const samples = noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) {
          const t = i / samples.length
          if (kind === "purr") {
            const phase = 2 * Math.PI * 25 * seconds * t + 0.8 * Math.sin(9 * t)
            const breath = Math.sin(t * Math.PI) ** 0.6 * (0.63 + 0.32 * Math.sin(11 * t))
            const pulse = (0.5 + 0.5 * Math.sin(phase)) ** 3
            samples[i] = breath * pulse * (Math.sin(phase * 4) * 0.43 + Math.random() - 0.5)
            continue
          }
          const envelope =
            kind === "sleeve" ? Math.sin(Math.PI * t) * 0.22 : Math.exp(-t * 31) + (t > 0.38 ? 0.6 * Math.exp(-31 * (t - 0.38)) : 0)
          samples[i] = (Math.random() - 0.5) * envelope
        }
        const source = audio.createBufferSource()
        source.buffer = noise
        const filter = audio.createBiquadFilter()
        filter.type = "bandpass"
        if (kind === "purr") {
          this.quiet()
          purr = source
          filter.frequency.value = 135
        } else {
          filter.frequency.value = kind === "sleeve" ? 2300 : kind === "latch" ? 410 : 900
          filter.frequency.exponentialRampToValueAtTime(filter.frequency.value * 0.48, audio.currentTime + seconds)
        }
        const stereo = audio.createStereoPanner()
        stereo.pan.value = pan
        const gain = audio.createGain()
        gain.gain.value = 0.0025 * volume
        source.connect(filter).connect(stereo).connect(gain).connect(audio.destination)
        source.start()
      } catch {
        /* Silent controls on devices without Web Audio. */
      }
    },
    dispose() {
      this.quiet()
      void ctx?.close()
      ctx = undefined
    },
  }
}
