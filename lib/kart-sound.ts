import { DRAFT_TIME, SPRINT_COUNTDOWN, type RaceState, type SprintState } from "./kart-race"

// Small synthesized sound for the waterfront sprint: engine, tires, wind and a
// handful of cues. It runs on its own audio context at a low level, so the
// site's music player and RAF RADIO keep playing underneath, untouched.

const MUTE_KEY = "raffi-borough-sprint-sound:v1"

export function readSprintSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "off"
  } catch {
    return false
  }
}

export function storeSprintSoundMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? "off" : "on")
  } catch {
    /* Sound preference is optional. */
  }
}

export interface KartSound {
  /** Call from a tap or key press: browsers only start audio after one. */
  unlock(): void
  update(race: SprintState | RaceState, active: boolean): void
  setMuted(muted: boolean): void
  dispose(): void
}

type Voice = { gain: GainNode; filter: BiquadFilterNode }

export function createKartSound(): KartSound {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let engine: (Voice & { osc: OscillatorNode }) | null = null
  let tires: Voice | null = null
  let wind: Voice | null = null
  let tow: { osc: OscillatorNode; gain: GainNode } | null = null
  let noise: AudioBuffer | null = null
  let muted = readSprintSoundMuted()
  let lastTick = 0
  let hadDrop = false
  let disposed = false

  function build() {
    if (ctx || disposed || typeof window === "undefined") return
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Context) return
    try {
      ctx = new Context()
    } catch {
      return
    }
    const audio = ctx
    master = audio.createGain()
    master.gain.value = 0
    master.connect(audio.destination)
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const loop = (type: BiquadFilterType, frequency: number, q = 0.7): Voice => {
      const source = audio.createBufferSource()
      source.buffer = noise
      source.loop = true
      const filter = audio.createBiquadFilter()
      filter.type = type
      filter.frequency.value = frequency
      filter.Q.value = q
      const gain = audio.createGain()
      gain.gain.value = 0
      source.connect(filter).connect(gain).connect(master!)
      source.start()
      return { gain, filter }
    }
    const osc = audio.createOscillator()
    osc.type = "sawtooth"
    osc.frequency.value = 55
    const engineFilter = audio.createBiquadFilter()
    engineFilter.type = "lowpass"
    engineFilter.frequency.value = 380
    const engineGain = audio.createGain()
    engineGain.gain.value = 0
    osc.connect(engineFilter).connect(engineGain).connect(master)
    osc.start()
    engine = { osc, filter: engineFilter, gain: engineGain }
    tires = loop("bandpass", 900, 1.4)
    wind = loop("lowpass", 700)
    const towOsc = audio.createOscillator()
    towOsc.type = "sine"
    const towGain = audio.createGain()
    towGain.gain.value = 0
    towOsc.connect(towGain).connect(master)
    towOsc.start()
    tow = { osc: towOsc, gain: towGain }
  }

  const set = (param: AudioParam, value: number, time = 0.05) => {
    if (ctx) param.setTargetAtTime(value, ctx.currentTime, time)
  }

  function tone(frequency: number, duration: number, type: OscillatorType = "sine", level = 0.12, slide?: number, delay = 0) {
    if (!ctx || !master) return
    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(frequency, start)
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, start + duration)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(level, start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain).connect(master)
    osc.start(start)
    osc.stop(start + duration + 0.05)
  }

  function burst(type: BiquadFilterType, from: number, to: number, duration: number, level = 0.16) {
    if (!ctx || !master || !noise) return
    const start = ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = 1.1
    filter.frequency.setValueAtTime(from, start)
    filter.frequency.exponentialRampToValueAtTime(to, start + duration)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(level, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    source.connect(filter).connect(gain).connect(master)
    source.start(start, Math.random())
    source.stop(start + duration + 0.05)
  }

  function cue(event: string) {
    switch (event) {
      case "go": tone(988, 0.28, "square", 0.07); break
      case "drift-boost":
      case "slingshot": burst("bandpass", 380, 2600, 0.45); break
      case "vinyl": burst("bandpass", 420, 2200, 0.4); tone(320, 0.18, "sawtooth", 0.05, 900); break
      case "scrape": burst("highpass", 2400, 1200, 0.16, 0.2); tone(72, 0.14, "sine", 0.2, 50); break
      case "bump": tone(90, 0.16, "sine", 0.18, 55); break
      case "clean-exit": tone(659, 0.16, "triangle", 0.1); tone(988, 0.3, "triangle", 0.1, undefined, 0.1); break
      case "pass": tone(520, 0.22, "triangle", 0.09, 1040); break
      case "passed": tone(620, 0.24, "triangle", 0.07, 330); break
      case "draft-ready": tone(1320, 0.14, "sine", 0.08); tone(1760, 0.18, "sine", 0.06, undefined, 0.09); break
      case "draft-lost": tone(440, 0.25, "sine", 0.06, 220); break
      case "drift-fizzle": tone(140, 0.12, "sine", 0.1, 90); break
      case "finish": [523, 659, 784].forEach((f, i) => tone(f, 0.7, "triangle", 0.07, undefined, i * 0.07)); break
    }
  }

  return {
    unlock() {
      build()
      if (ctx?.state === "suspended") void ctx.resume().catch(() => undefined)
    },
    update(race, active) {
      if (!ctx || !master || !engine || !tires || !wind || !tow) return
      const live = active && !muted && (race.status === "racing" || race.status === "countdown")
      set(master.gain, live ? 0.55 : 0, live ? 0.05 : 0.08)
      if (!live) return
      const sprint = "events" in race
      if (race.status === "countdown") {
        const tick = Math.ceil(race.countdown / (sprint ? SPRINT_COUNTDOWN / 3 : 1))
        if (tick !== lastTick && tick > 0) tone(494, 0.16, "square", 0.05)
        lastTick = tick
      } else {
        if (!sprint && lastTick) tone(880, 0.21, "sine", 0.09)
        lastTick = 0
      }
      if (sprint) {
        for (const event of race.events) cue(event)
      } else {
        if (race.cup?.held && !hadDrop) tone(740, 0.12, "triangle", 0.09)
        if (race.cup?.pulse && hadDrop) tone(86, 0.3, "triangle", 0.17)
        hadDrop = !!race.cup?.held
      }
      const speed = race.speed
      const boosting = race.boost > 0
      set(engine.osc.frequency, 52 + speed * 2.5 + (boosting ? 26 : 0))
      set(engine.filter.frequency, 320 + speed * 26 + (boosting ? 500 : 0))
      set(engine.gain.gain, race.status === "racing" ? 0.05 + speed / 900 : 0.035)
      // Tires sing as the kart slides; a drift screams a little higher.
      const slip = Math.min(1, Math.abs(race.lateralSpeed) / 7)
      set(tires.gain.gain, race.wasDrifting ? 0.09 + slip * 0.05 : slip * slip * 0.06)
      set(tires.filter.frequency, race.wasDrifting ? 1500 + race.driftCharge * 500 : 800)
      // The wind drops out behind Tess: that hush is the slipstream.
      const rush = (speed / 63) ** 2 * 0.09
      const ready = sprint && race.draftReady
      const inWake = sprint ? race.inWake : race.draftTarget >= 0
      set(wind.gain.gain, inWake || ready ? rush * 0.25 : rush, 0.12)
      set(wind.filter.frequency, 500 + speed * 18)
      const charging = race.draftCharge > 0 && !ready
      set(tow.gain.gain, ready ? 0.03 + 0.02 * Math.sin(race.elapsed * 18) : charging ? 0.022 : 0, 0.03)
      set(tow.osc.frequency, ready ? 1180 : 620 + (race.draftCharge / DRAFT_TIME) * 480)
    },
    setMuted(value) {
      muted = value
      if (master) set(master.gain, 0, 0.03)
    },
    dispose() {
      disposed = true
      const closing = ctx
      ctx = master = null
      engine = tires = wind = tow = null
      void closing?.close().catch(() => undefined)
    },
  }
}
