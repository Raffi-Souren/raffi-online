// The shared SoundCloud player can't expose PCM to the page. Each platter
// gets an original, local break for the hand movement between cue points.
type Side = 0 | 1
type Break = { forward: AudioBuffer; reverse: AudioBuffer }

const sampleRate = 24000
const grooveSeconds = .9 // Two repetitions per revolution at 33 1/3 rpm.
const secondsPerRadian = grooveSeconds / Math.PI

function makeBreak(ctx: AudioContext, side: Side): Break {
  const frames = sampleRate * grooveSeconds
  const forward = ctx.createBuffer(1, frames, sampleRate)
  const reverse = ctx.createBuffer(1, frames, sampleRate)
  const pcm = forward.getChannelData(0)
  const tau = Math.PI * 2
  let seed = 1301 + side
  let phase = 0, low = 0, peak = 0

  // Resonances of an open vowel, excited by a slightly falling voiced pulse.
  function formant(hz: number, width: number) {
    const r = Math.exp(-Math.PI * width / sampleRate)
    const a = 2 * r * Math.cos(tau * hz / sampleRate)
    let y1 = 0, y2 = 0
    return (x: number) => {
      const y = (1 - r) * x + a * y1 - r * r * y2
      y2 = y1
      y1 = y
      return y
    }
  }
  const throat = formant(738, 110)
  const mouth = formant(1220, 140)
  const air = formant(2670, 255)
  const chord = [146.83, 220, 261.63, 349.23]
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const noise = seed / 2147483648
    low += .23 * (noise - low)
    const hiss = noise - low
    const beat = t % .3
    const attack = Math.min(1, beat * 350)
    const clap = attack * Math.exp(-beat * 36) * (.28 * hiss + .35 * low)
    let sample = 0
    if (side === 0) {
      phase += (168 - 26 * t + 3 * Math.sin(t * tau * 5)) / sampleRate
      const pulse = Math.pow(1 - phase % 1, 7) + .048 * noise
      const voice = 5 * throat(pulse) + 3 * mouth(pulse) + 1.5 * air(pulse)
      sample = voice * (.8 + .18 * Math.sin(t * tau * 3)) + clap
    } else {
      // Punchy minor-seventh hits with a brighter attack on the offbeat.
      const struck = t >= .45 ? t - .45 : t >= .3 ? t - .3 : t
      const envelope = Math.min(1, struck * 360) * Math.exp(-struck * 8)
      for (const hz of chord) {
        const a = tau * hz * (t + .00013 * Math.sin(tau * t * 6))
        sample += .18 * Math.sin(a) + envelope * (.31 * Math.sin(2 * a) + .14 * Math.sin(3 * a))
      }
      sample = sample * (.47 + envelope) + clap + .17 * envelope * hiss
    }
    const edge = Math.min(1, t * 125, (grooveSeconds - t) * 125)
    pcm[i] = edge * Math.tanh(sample + .017 * hiss)
    peak = Math.max(peak, Math.abs(pcm[i]))
  }
  const backwards = reverse.getChannelData(0)
  for (let i = 0; i < frames; i++) {
    pcm[i] /= peak
    backwards[frames - i - 1] = pcm[i]
  }
  return { forward, reverse }
}

type Voice = {
  source: AudioBufferSourceNode
  gain: GainNode
  direction: number
  last: number
  speed: number
}

export function makeScratch() {
  let ctx: AudioContext | undefined
  const breaks: Partial<Record<Side, Break>> = {}
  const cue = [.126, .063]
  let side: Side = 0
  let level = 0
  let voice: Voice | undefined
  let disposed = false

  function fade() {
    if (!voice || !ctx) return
    const now = ctx.currentTime
    voice.gain.gain.cancelScheduledValues(now)
    voice.gain.gain.setTargetAtTime(0, now, .003)
    voice.source.stop(now + .016)
    voice = undefined
  }

  function release() {
    level = 0
    fade()
  }

  function grab(deck: Side, volume: number) {
    release()
    if (disposed || !(volume > 0)) return
    try {
      // Run inside the original press, including on iOS after an interruption.
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Audio) return
      ctx ??= new Audio({ latencyHint: "interactive" })
      if (ctx.state !== "running") void ctx.resume().catch(() => {})
      breaks[deck] ??= makeBreak(ctx, deck)
      side = deck
      level = Math.min(volume / 100, 1) * .46
    } catch {
      // Unsupported or disallowed audio leaves the physical controls usable.
      release()
    }
  }

  function move(radians: number, dtMs: number) {
    const buffers = breaks[side]
    if (!ctx || !level || !buffers || !Number.isFinite(radians) || !Number.isFinite(dtMs)) return
    if (Math.abs(radians) < .0001) return
    const start = cue[side]
    cue[side] = ((start + radians * secondsPerRadian) % grooveSeconds + grooveSeconds) % grooveSeconds
    if (ctx.state !== "running") return

    const now = ctx.currentTime
    const direction = Math.sign(radians)
    const speed = Math.abs(radians) * secondsPerRadian * 1000 / Math.max(4, dtMs)
    const rate = Math.min(4.5, Math.max(.09, speed))
    if (voice && (voice.direction !== direction || now - voice.last > .065)) fade()
    if (!voice) {
      // WebKit doesn't support negative playback rates. Cue the reversed
      // recording at the reflected playhead and crossfade on a direction flip.
      const source = ctx.createBufferSource()
      source.buffer = direction > 0 ? buffers.forward : buffers.reverse
      source.loop = true
      source.playbackRate.value = rate
      const gain = ctx.createGain()
      gain.gain.value = 0
      source.connect(gain)
      gain.connect(ctx.destination)
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
        if (voice?.source === source) voice = undefined
      }
      source.start(now, direction > 0 ? start : (grooveSeconds - start) % grooveSeconds)
      voice = { source, gain, direction, last: now, speed: rate }
    }
    voice.last = now
    voice.speed += (rate - voice.speed) * Math.min(1, Math.max(.18, dtMs / 21))
    voice.source.playbackRate.setTargetAtTime(voice.speed, now, .005)

    // A stationary hand produces no pointer events. Each movement extends a
    // short envelope on the audio clock, independent of animation frame rate.
    const amplitude = voice.gain.gain
    amplitude.cancelScheduledValues(now)
    amplitude.setTargetAtTime(level * Math.min(1, speed * 2.6), now, .003)
    amplitude.setTargetAtTime(0, now + .038, .009)
    voice.source.stop(now + .09)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    release()
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {})
    ctx = undefined
    delete breaks[0]
    delete breaks[1]
  }

  return { grab, move, release, dispose }
}
