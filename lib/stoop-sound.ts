import { STOOP_MOVES, type StoopFighter, type StoopState } from "./stoop-fighter-engine"

// One short bank per cabinet. The noise is local to these samples and never
// consumes random numbers from the game. There is no looping sound.
function makeBank(ctx: AudioContext) {
  const sample = (seconds: number, wave: (t: number, noise: number, low: number) => number) => {
    const buffer = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate)
    const samples = buffer.getChannelData(0)
    let seed = 119, low = 0
    for (let i = 0; i < samples.length; i++) {
      seed = Math.imul(1664525, seed) + 1013904223 | 0
      const noise = seed / 2147483648
      low += (noise - low) * .19
      samples[i] = Math.min(1, i / 64, (samples.length - i) / 256) * wave(i / ctx.sampleRate, noise, low)
    }
    return buffer
  }
  // A short downward pitch bend under the fabric snap.
  const thud = (hz: number, snap: number) => sample(.19, (t, n, low) =>
    .42 * Math.sin(6.283 * (hz*t + 1.6 * (1 - Math.exp(-52*t)))) * Math.exp(-27*t)
    + (n * snap + low * .45) * Math.exp(-64*t))
  return {
    hit: thud(92, .28),
    stomp: thud(66, .08),
    block: sample(.115, (t, n) => (.4 * n + .23 * Math.sin(2560*t)) * Math.exp(-52*t)),
    swoosh: sample(.135, (t, n, low) => (.07*n + .44*low) * Math.sin(23.27*t) ** 2),
    bell: sample(.8, (t, n) =>
      .22 * Math.sin(4930*t) * Math.exp(-6*t) + .13 * Math.sin(8370*t) * Math.exp(-10*t)
      + .08 * Math.sin(13430*t) * Math.exp(-18*t) + .18 * n * Math.exp(-150*t)),
  }
}

export function createStoopSound() {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let bank: ReturnType<typeof makeBank> | null = null
  let muted = false, disposed = false
  let lastFrame = -1, playerAir = false, cpuAir = false

  function play(effect: keyof ReturnType<typeof makeBank>) {
    if (!ctx || !master || !bank || muted || ctx.state !== "running") return
    const source = ctx.createBufferSource()
    source.buffer = bank[effect]
    source.connect(master)
    source.start()
  }

  function movement(f: StoopFighter, wasAirborne: boolean) {
    if (f.actionFrame === 0 && f.action in STOOP_MOVES) play("swoosh")
    if (wasAirborne && !f.height) play("stomp")
    return f.height > 0
  }

  return {
    unlock() {
      if (disposed || muted || typeof window === "undefined") return
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Audio) return
      try {
        if (!ctx) {
          ctx = new Audio()
          master = ctx.createGain()
          master.gain.value = .34
          master.connect(ctx.destination)
          bank = makeBank(ctx)
        }
        if (ctx.state !== "running") void ctx.resume().catch(() => {})
      } catch { /* The ladder stays playable without Web Audio. */ }
    },
    update(state: StoopState) {
      if (disposed || lastFrame === state.frame) return
      lastFrame = state.frame
      if (state.phase === "intro") {
        playerAir = cpuAir = false
        if (state.phaseFrame === 60) play("bell")
        return
      }
      playerAir = movement(state.player, playerAir)
      cpuAir = movement(state.cpu, cpuAir)
      if (state.impact?.age === 0) play(state.impact.blocked ? "block" : "hit")
      if (state.phase !== "fight" && state.phaseFrame === 0) play("bell")
    },
    mute(value: boolean) {
      if (value === muted) return
      muted = value
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : .34, ctx.currentTime, .005)
    },
    dispose() {
      disposed = true
      master?.disconnect()
      if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {})
      ctx = master = bank = null
    },
  }
}
