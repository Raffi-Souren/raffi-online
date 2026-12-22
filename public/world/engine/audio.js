/** Original Web Audio instruments, driven by the six authored radio patterns.
 * The audio clock schedules ahead of rendering. No downloaded recordings.
 */
import { data, state, bus, clamp } from './state.js'
import { createStreetVoices } from './street-audio.js'
import { crashSound, placeSound, hostPlaysStation, normalizeVolume, skateContactSound, smoothClock, stepFootsteps, stepVariation, tireSqueal, vehicleMotorSignature } from './audio-core.js'
import { createTransport, loopHits } from './loop-core.js'

let context, master, music, engine, ambience, filter, analyser, noise
let motor, motorGain, motorFilter, windGain, hum, humGain
let motorTwin, squealGain, squealFilter
let stationId = null, step = 0, nextStep = 0, beatOrigin = 0
let active = true, muted = false, timer = null, hostMusicPlaying = false
let voices = 0
let streetVoices = null, ear = null
let volume = 1, settingsLoaded = false, footstepState = null, lastSurface = null
// Steps come from the animated feet ('footfall'); distance stepping covers the gaps.
let footfalls = 0, lastFootfallAt = -Infinity
// SET TIME's band while it plays (see startTrack), and the smoothed listening clock.
let track = null, heard = null
// A loop whose parts come and go while it plays (see startLoop).
let loop = null
const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], minorPentatonic: [0, 3, 5, 7, 10], hijaz: [0, 1, 4, 5, 7, 8, 10] }

function loadVolume() {
  if (settingsLoaded) return
  settingsLoaded = true
  try { volume = normalizeVolume(localStorage.getItem('raffi-world-volume'), 1) } catch {}
}
export function getVolume() { loadVolume(); return volume }
/** The same gain applies to a mix played by the desktop host. */
export function getOutputVolume() { return muted ? 0 : getVolume() }
export function setVolume(value) {
  loadVolume(); volume = normalizeVolume(value, volume)
  try { localStorage.setItem('raffi-world-volume', String(volume)) } catch {}
  if (context) updateAudio()
  bus.emit('audio-volume-changed', volume)
  return volume
}

export async function unlockAudio() {
  loadVolume()
  if (state.storyPlayingMusic) active = true
  if (!context) {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return false
    context = new Audio({ latencyHint: 'interactive' })
    master = context.createGain()
    master.gain.value = 0
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.ratio.value = 8
    analyser = context.createAnalyser()
    analyser.fftSize = 256
    master.connect(limiter).connect(analyser).connect(context.destination)
    music = context.createGain()
    filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    music.connect(filter).connect(master)
    engine = context.createGain()
    engine.connect(master)
    ambience = context.createGain()
    ambience.connect(master)
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const samples = noise.getChannelData(0)
    // Seeded noise gives stable spectrum without any external sound assets.
    let seed = 71
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      samples[i] = (seed / 0xffffffff) * 2 - 1
    }
    motor = context.createOscillator()
    motor.type = 'sawtooth'
    motorGain = context.createGain()
    motorGain.gain.value = 0
    motorFilter = context.createBiquadFilter()
    motorFilter.frequency.value = 280
    motor.connect(motorFilter).connect(motorGain).connect(engine)
    motor.start()
    // Mix the pair 3:1 so their slow beat never cancels the main voice.
    motorTwin = context.createOscillator()
    motorTwin.type = motor.type
    motorTwin.detune.value = 11
    const twinGain = context.createGain()
    twinGain.gain.value = 1 / 3
    motorTwin.connect(twinGain).connect(motorFilter)
    motorTwin.start()
    const squeal = context.createBufferSource()
    squeal.buffer = noise
    squeal.loop = true
    squealFilter = context.createBiquadFilter()
    squealFilter.type = 'bandpass'
    squealFilter.Q.value = data.vehicles?.player?.tireSqueal?.noiseQ ?? 7.5
    squealGain = context.createGain()
    squealGain.gain.value = 0
    squeal.connect(squealFilter).connect(squealGain).connect(engine)
    squeal.start()
    const wind = context.createBufferSource()
    wind.buffer = noise
    wind.loop = true
    const windFilter = context.createBiquadFilter()
    windFilter.frequency.value = 430
    windGain = context.createGain()
    windGain.gain.value = 0
    wind.connect(windFilter).connect(windGain).connect(ambience)
    wind.start()
    hum = context.createOscillator()
    hum.type = 'sine'
    humGain = context.createGain()
    humGain.gain.value = 0
    hum.connect(humGain).connect(ambience)
    hum.start()
    streetVoices = createStreetVoices(context, noise, engine)
    try { muted = localStorage.getItem('raffi-world-muted') === '1' } catch {}
    // An id, or { id, rate, gain, pan } for a pitched or placed one (a siren).
    bus.on('sfx', (event) => typeof event === 'string' ? playSfx(event) : playSfx(event?.id, event || {}))
    bus.on('footfall', (event) => {
      lastFootfallAt = state.time
      // A landed foot is a step: distance stepping starts counting afresh from here.
      if (footstepState) footstepState = { ...footstepState, distance: 0 }
      playFootstep(event?.speed, event?.foot)
    })
    bus.on('impact', playImpact)
    // Something down the street: a crash that isn't yours, a hubcap, a horn.
    bus.on('street-sfx', (event) => playInStreet(event.id, event, event.reach, event))
    bus.on('crash', (event) => {
      if (event.yours) return
      const sound = crashSound(event.speed)
      if (!sound) return
      playInStreet(sound.id, event, 60 + event.speed * 5, { gain: sound.gain, rate: .92 + Math.random() * .16 })
      if (event.speed > 11) playInStreet('glass', event, 70, { gain: .7 })
    })
    bus.on('mission-complete', () => playSfx('compliance-clear'))
    timer = setInterval(() => { schedule(); scheduleTrack(); scheduleLoop() }, Math.max(20, (data.radio.clock.lookaheadMs || 120) / 4))
  }
  if (active && context.state === 'suspended') await context.resume().catch(() => {})
  return context.state === 'running'
}

function voice(config, hz, when, output, scale = 1, { rate = 1, bright = 1, pan = 0 } = {}) {
  if (!context || voices >= 80) return
  const duration = Math.max(0.02, Math.min(3, config.decay || 0.15))
  const source = config.type === 'noise' ? context.createBufferSource() : context.createOscillator()
  if (config.type === 'noise') {
    source.buffer = noise
    source.playbackRate.value = rate
  } else {
    source.type = ['sine', 'square', 'sawtooth', 'triangle'].includes(config.type) ? config.type : 'sine'
    hz *= rate
    source.frequency.setValueAtTime(hz * (config.pitchEnv || 1), when)
    if (config.pitchEnv) source.frequency.exponentialRampToValueAtTime(Math.max(20, hz), when + Math.min(0.1, duration))
    if (config.slideTo) source.frequency.exponentialRampToValueAtTime(config.slideTo * rate, when + duration * 0.8)
  }
  // A noise burst starts at a random point in the buffer, so no two hits share a grain.
  const offset = config.type === 'noise' ? Math.random() * 1.5 : 0
  const envelope = context.createGain()
  const level = Math.min(0.22, (config.gain || 0.15) * 0.12 * scale)
  envelope.gain.setValueAtTime(0.0001, when)
  envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), when + 0.004)
  envelope.gain.exponentialRampToValueAtTime(0.0001, when + duration)
  let tone = null
  if (config.lpf || config.hpf || config.bpf) {
    tone = context.createBiquadFilter()
    tone.type = config.hpf ? 'highpass' : config.bpf ? 'bandpass' : 'lowpass'
    tone.frequency.value = Math.min(16000, (config.hpf || config.bpf || config.lpf) * bright)
    tone.Q.value = config.q || 0.7
    source.connect(tone).connect(envelope)
  } else source.connect(envelope)
  let panner = null
  if (pan && context.createStereoPanner) { panner = context.createStereoPanner(); panner.pan.value = clamp(pan, -1, 1); envelope.connect(panner).connect(output) }
  else envelope.connect(output)
  voices++
  source.onended = () => { voices--; source.disconnect(); envelope.disconnect(); tone?.disconnect(); panner?.disconnect() }
  source.start(when, offset)
  source.stop(when + duration + 0.02)
}

function currentStation() {
  return state.storyPlayingMusic ? data.radio.stations.find(station => station.id === state.storyMusic?.station) || data.radio.stations[0] : data.radio.stations[state.radio.stationIndex]
}
function schedule() {
  if (!context || context.state !== 'running' || !active || muted || volume === 0 || (!state.radio.on && !state.storyPlayingMusic) || (state.paused && !state.storyPlayingMusic)) return
  // A song on the decks has the room; the station waits.
  if (track || loop) return
  const station = currentStation()
  if (!station) return
  // BADCO FM is the desktop's real mix when there is a desktop; the synth is only its standalone fallback.
  if (hostPlaysStation(station, { hosted: window.parent !== window, storyPlayingMusic: state.storyPlayingMusic })) return
  if (stationId !== station.id) {
    stationId = station.id
    step = 0
    nextStep = context.currentTime + 0.03
    beatOrigin = nextStep
  }
  const interval = 60 / (state.storyPlayingMusic ? state.storyMusic.bpm : station.bpm) / 4
  // Back after a pause: pick up on the station's own step grid, so the music
  // and the beat clock (audioBeat) keep agreeing about where the beat is.
  if (nextStep < context.currentTime - 0.1) {
    step = Math.ceil((context.currentTime + 0.02 - beatOrigin) / interval)
    nextStep = beatOrigin + step * interval
  }
  const horizon = context.currentTime + (data.radio.clock.scheduleAheadSec || 0.22)
  while (nextStep < horizon) {
    for (const [name, part] of Object.entries(station.synth || {})) {
      if (!part?.steps || part.steps[step % part.steps.length] !== '1') continue
      const root = (NOTES[station.key] || 0) + ((part.octave ?? 2) + 1) * 12
      const scale = SCALES[station.scale] || SCALES.minor
      const noteIndex = part.notes?.[Math.floor(step / 4) % part.notes.length] ?? 0
      const notes = part.voicing || [scale[noteIndex % scale.length] + Math.floor(noteIndex / scale.length) * 12]
      for (const note of notes) {
        const hz = part.hz || 440 * 2 ** ((root + note - 69) / 12)
        voice(part, hz, nextStep, music, name === 'chord' ? 1 / Math.sqrt(notes.length) : 1)
      }
    }
    nextStep += interval
    step++
  }
}

export function setHostMusicPlaying(playing) { hostMusicPlaying = !!playing }
export function requestMusicFocus() {
  if (window.parent !== window) window.parent.postMessage({ type: 'raffi-world:audio-focus', action: 'radio' }, location.origin)
}
export function resetAudioTransport() { stationId = null; step = 0; beatOrigin = 0; nextStep = 0 }

export function audioBeat() {
  if (track && context?.state === 'running') return (context.currentTime - track.origin) * track.spec.bpm / 60
  if (loop) return loopBeat()
  if (state.storyPlayingMusic || !context || context.state !== 'running' || !state.radio.on || stationId !== data.radio.stations[state.radio.stationIndex]?.id) return null
  return Math.max(0, context.currentTime - beatOrigin) * state.radio.bpm / 60
}

/** Seconds between the audio clock and the speaker (0 when the browser can't say). */
export function audioOutputLatency() {
  const latency = (context?.outputLatency || 0) + (context?.baseLatency || 0)
  return Number.isFinite(latency) ? Math.min(0.3, Math.max(0, latency)) : 0
}

/** The audio clock's time now, or null before there is sound. */
export function audioTime() {
  return context && context.state === 'running' ? context.currentTime : null
}

/**
 * The audio clock as the listener hears it: the moment of the sound coming
 * out of the speaker now, smooth from frame to frame. The browser says so
 * directly where it can (getOutputTimestamp); elsewhere it is the clock less
 * the latency the browser reports. null before there is sound.
 */
export function audioHeardTime() {
  if (!context || context.state !== 'running') return null
  const now = performance.now() / 1000
  let reported = context.currentTime - audioOutputLatency()
  const stamp = typeof context.getOutputTimestamp === 'function' ? context.getOutputTimestamp() : null
  if (stamp && stamp.contextTime > 0 && stamp.performanceTime > 0) {
    const out = stamp.contextTime + (now - stamp.performanceTime / 1000)
    // Trust it only when it is sane: never ahead of the clock, never far behind.
    if (out <= context.currentTime + 0.005 && out > context.currentTime - 0.5) reported = out
  }
  heard = smoothClock(heard?.anchor, reported, now)
  return heard.time
}

// ----------------------------------------------------------- a song ---

/**
 * SET TIME's band: a song on the audio clock, on its own bus straight to the
 * speakers (no radio muffle), with a gain per deck so a missed record drops
 * that deck's part until the next hit. `spec` is { bpm, firstBar, lastBar,
 * lanes, instruments, events(bar) }, where events are { beat, part, lane,
 * gain, hz[] } and beat 0 (the first downbeat) falls at context time `origin`.
 * Returns false when there is no sound to play it on.
 */
export function startTrack(spec, origin) {
  if (!context || context.state !== 'running') return false
  stopTrack(0.05)
  const bus = context.createGain()
  bus.connect(master)
  const lanes = Array.from({ length: spec.lanes || 3 }, () => { const gain = context.createGain(); gain.connect(bus); return gain })
  track = { spec, origin, bus, lanes, bar: spec.firstBar, queue: [], held: false }
  scheduleTrack()
  return true
}

function scheduleTrack() {
  if (!track || track.held || !context || context.state !== 'running') return
  const spb = 60 / track.spec.bpm
  const horizon = context.currentTime + (data.radio.clock.scheduleAheadSec || 0.22)
  while (track.bar <= track.spec.lastBar && track.origin + track.bar * 4 * spb < horizon) {
    track.queue.push(...track.spec.events(track.bar))
    track.bar++
  }
  while (track.queue.length) {
    const event = track.queue[0]
    const when = track.origin + event.beat * spb
    if (when >= horizon) break
    track.queue.shift()
    // A sound that can't start on time is left out rather than played late.
    if (when >= context.currentTime - 0.005) playTrackEvent(event, when)
  }
}

function playTrackEvent(event, when) {
  const instrument = track.spec.instruments[event.part]
  const out = event.lane === null || event.lane === undefined ? track.bus : track.lanes[event.lane]
  playInstrument(instrument, event, when, out)
}

/** A pickup can play a few notes from the set without taking over the radio or deck transport. */
export function playTrackPreview(events, instruments, bpm) {
  if (!audioAudible() || state.paused || track || loop || hostMusicPlaying) return
  const preview = context.createGain()
  preview.gain.value = 0.7
  preview.connect(master)
  const start = context.currentTime + 0.02
  for (const event of events) {
    playInstrument(instruments[event.part], event, start + event.beat * 60 / bpm, preview)
  }
  return () => {
    preview.gain.setTargetAtTime(0, context.currentTime, 0.01)
    setTimeout(() => preview.disconnect(), 100)
  }
}

function playInstrument(instrument, event, when, out) {
  if (!instrument) return
  const chord = 1 / Math.sqrt(event.hz.length)
  const shape = { pan: instrument.pan || 0, rate: event.rate || 1, bright: event.bright || 1 }
  for (const layer of instrument.layers || [instrument]) {
    for (const hz of event.hz) voice(layer, layer.hz || hz || 220, when + (layer.delay || 0), out, event.gain * chord, shape)
  }
}

// ----------------------------------------------------------- a loop ---

/**
 * A loop you can change while it plays: records tried over a groove, or a song
 * that gains a part as the lights come back. Every part has its own gain, so
 * one can come in, drop out or be swapped with the beat never stopping.
 * `beats` is its length. With no sound it still keeps time (loopBeat), so
 * whatever is drawn or tapped to it works muted. One plays at a time.
 */
export function startLoop({ bpm, beats, instruments, gain = 1, lead = 0.12 }) {
  stopLoop(0.05)
  const own = performance.now() / 1000
  const playing = audioHeardTime() !== null
  loop = {
    bpm, beats, instruments, gain, parts: new Map(), bus: null,
    transport: createTransport(own + lead, playing ? context.currentTime + lead : null),
  }
  scheduleLoop()
}

/** Beats since the loop's first downbeat, as heard now: under zero during its short lead-in. 0 with no loop. */
export function loopBeat() {
  if (!loop) return 0
  return loop.transport.seconds(performance.now() / 1000, audioHeardTime()) * loop.bpm / 60
}

/** Whether a loop is playing, and which parts are in it. */
export function loopParts() { return loop ? [...loop.parts.keys()] : null }

/**
 * Puts a part into the loop at once, in place of whatever it was playing, or
 * takes it out with `events` null. `events` are { beat, part, gain, hz[] }
 * with beats inside the loop; `instruments` overrides the loop's own.
 */
export function setLoopPart(id, events, { gain = 1, instruments = null } = {}) {
  if (!loop) return
  const old = loop.parts.get(id)
  if (old?.out) hushLoopPart(old)
  if (!events?.length) { loop.parts.delete(id); return }
  loop.parts.set(id, { events, gain, instruments, out: null, next: Math.max(0, loopBeat()) })
  scheduleLoop()
}

/** Leans on one part's level without touching its notes. */
export function setLoopLevel(id, gain) {
  const part = loop?.parts.get(id)
  if (!part) return
  part.gain = gain
  part.out?.gain.setTargetAtTime(gain, context.currentTime, 0.03)
}

/** One sound from the loop's instruments, now: a pad, a scratch, a tile on the table. */
export function hitLoop(event, instruments = loop?.instruments) {
  if (!audioAudible() || state.paused || !instruments) return
  playInstrument(instruments[event.part], { gain: 1, hz: [null], ...event }, context.currentTime + 0.003, loop?.bus || master)
}

export function stopLoop(fade = 0.25) {
  if (!loop) return
  const { bus } = loop
  loop = null
  if (!context || !bus) return
  bus.gain.cancelScheduledValues(context.currentTime)
  bus.gain.setTargetAtTime(0, context.currentTime, Math.max(0.005, fade / 3))
  setTimeout(() => bus.disconnect(), fade * 1000 + 800)
}

function hushLoopPart(part) {
  const { out } = part
  out.gain.cancelScheduledValues(context.currentTime)
  out.gain.setTargetAtTime(0, context.currentTime, 0.006)
  setTimeout(() => out.disconnect(), 200)
}

function scheduleLoop() {
  if (!loop || !context || context.state !== 'running' || state.paused) return
  const { transport, beats } = loop
  transport.seconds(performance.now() / 1000, audioHeardTime())
  if (!loop.bus) {
    loop.bus = context.createGain()
    loop.bus.gain.value = loop.gain
    loop.bus.connect(master)
  }
  const spb = 60 / loop.bpm
  const now = (context.currentTime - transport.origin) / spb
  const horizon = now + (data.radio.clock.scheduleAheadSec || 0.22) / spb
  for (const part of loop.parts.values()) {
    if (!part.out) {
      part.out = context.createGain()
      part.out.gain.value = part.gain
      part.out.connect(loop.bus)
    }
    // A hit that can't start on time is left out rather than played late.
    const from = Math.max(part.next, now - 0.005 / spb)
    for (const { event, beat } of loopHits(part.events, beats, from, horizon)) {
      playInstrument((part.instruments || loop.instruments)[event.part], event, transport.origin + beat * spb, part.out)
    }
    part.next = Math.max(part.next, horizon)
  }
}

/**
 * A held chord you can lean on while it sounds: two of them a few cents apart
 * beat against each other, and lock when they agree. Returns { bend(cents),
 * level(0..1), stop() }, which do nothing when there is no sound.
 */
export function startDrone(hz, { type = 'triangle', gain = 0.05, lpf = 1800, pan = 0 } = {}) {
  if (!audioAudible()) return { bend() {}, level() {}, stop() {} }
  const out = context.createGain()
  const tone = context.createBiquadFilter()
  tone.frequency.value = lpf
  out.gain.value = 0
  let end = tone.connect(out)
  if (pan && context.createStereoPanner) { const side = context.createStereoPanner(); side.pan.value = pan; end = end.connect(side) }
  end.connect(master)
  const reeds = hz.map((note) => {
    const reed = context.createOscillator()
    reed.type = type
    reed.frequency.value = note
    reed.connect(tone)
    reed.start()
    return reed
  })
  const full = gain / Math.sqrt(hz.length)
  out.gain.setTargetAtTime(full, context.currentTime, 0.08)
  return {
    bend(cents) { for (const reed of reeds) reed.detune.setTargetAtTime(cents, context.currentTime, 0.02) },
    level(value) { out.gain.setTargetAtTime(full * clamp(value, 0, 1), context.currentTime, 0.05) },
    stop() {
      out.gain.cancelScheduledValues(context.currentTime)
      out.gain.setTargetAtTime(0, context.currentTime, 0.04)
      for (const reed of reeds) reed.stop(context.currentTime + 0.4)
      setTimeout(() => end.disconnect(), 700)
    },
  }
}

/** A deck's part into or out of the mix, from context time `at` (or now, if that has passed). */
export function setTrackLane(lane, live, at = 0) {
  const gain = track?.lanes[lane]?.gain
  if (!gain) return
  const when = Math.max(context.currentTime, at)
  gain.cancelScheduledValues(when)
  gain.setTargetAtTime(live ? 1 : 0, when, live ? 0.004 : 0.03)
}

/** Stops the band where it is: silence now, nothing more until resumeTrack. */
export function holdTrack() {
  if (!track || !context) return
  track.held = true
  track.bus.gain.cancelScheduledValues(context.currentTime)
  track.bus.gain.setTargetAtTime(0, context.currentTime, 0.02)
}

/** Back in, with beat 0 now at context time `origin`: it picks up at the next sound still to come. */
export function resumeTrack(origin) {
  if (!track || !context) return
  track.origin = origin
  track.held = false
  track.queue = []
  const bar = Math.floor((context.currentTime - origin) / (60 / track.spec.bpm) / 4)
  track.bar = Math.max(track.spec.firstBar, bar)
  track.bus.gain.cancelScheduledValues(context.currentTime)
  track.bus.gain.setTargetAtTime(1, context.currentTime, 0.01)
  scheduleTrack()
}

/** Ends the song, fading over `fade` seconds; the station picks up again after. */
export function stopTrack(fade = 0.3) {
  if (!track) return
  const { bus } = track
  track = null
  if (!context) return
  bus.gain.cancelScheduledValues(context.currentTime)
  bus.gain.setTargetAtTime(0, context.currentTime, Math.max(0.005, fade / 3))
  setTimeout(() => bus.disconnect(), fade * 1000 + 800)
}

/** Whether the music is audible at all (sound on, not muted, the context running). */
export function audioAudible() {
  return !!context && context.state === 'running' && active && !muted && volume > 0
}

export function setAudioActive(on) {
  active = !!on
  if (!context) return
  if (!active && context.state === 'running') void context.suspend().catch(() => {})
  else if (active && context.state === 'suspended') void context.resume().catch(() => {})
}

export function updateAudio({ dialogue = false, vehicle = null, street = null } = {}) {
  if (!context) return
  ear = street?.ear || null
  // The animated feet own the steps. Each landing resets distance stepping, which then
  // only speaks after a longer stretch than a stride: it fills a landing the frames
  // were too sparse to catch, or every step while the character is still loading.
  const steps = data.radio.footsteps
  const listening = state.time - lastFootfallAt < 2
  const cadence = listening ? { ...steps, walkStride: steps.walkStride * 1.35, runStride: steps.runStride * 1.35 } : steps
  const footsteps = stepFootsteps(footstepState, state.player, active && !state.paused && !document.hidden && state.mode === 'foot', cadence)
  footstepState = footsteps.state
  for (let i = 0; i < footsteps.count; i++) playFootstep(state.player.speed)
  const now = context.currentTime
  master.gain.setTargetAtTime(muted || !active || (state.paused && !state.storyPlayingMusic && !state.sportsPlayingSound) ? 0 : (data.radio.mix.masterGain || 0.55) * volume, now, 0.045)
  const quiet = state.paused ? 0 : 1
  const bed = data.radio.ambient[state.interior?.id || state.district] || data.radio.ambient.heights
  windGain.gain.setTargetAtTime((bed.wind + bed.traffic) * 0.12 * quiet, now, 0.5)
  humGain.gain.setTargetAtTime(bed.hum * 0.055 * quiet, now, 0.5)
  hum.frequency.setTargetAtTime(bed.tone, now, 0.5)
  const riding = !state.paused && state.mode === 'vehicle' && !!vehicle
  const mounted = riding && vehicle.kind !== 'skateboard'
  const profile = data.vehicles?.archetypes[vehicle?.archetypeId]?.sound
  const signature = vehicleMotorSignature(profile, vehicle?.speed ?? state.player.speed, vehicle?.pedal ?? vehicle?.throttle ?? 0, vehicle)
  if (motor.type !== signature.wave) motor.type = motorTwin.type = signature.wave
  motorGain.gain.setTargetAtTime(mounted ? .75 * signature.gain : 0, now, .04)
  motor.frequency.setTargetAtTime(signature.hz, now, .035)
  motorTwin.frequency.setTargetAtTime(signature.hz, now, .035)
  motorFilter.frequency.setTargetAtTime(signature.cutoff, now, .045)
  // One contact voice serves both the tires and board. Close it quickly
  // on takeoff so the tail pop sounds clear of the pavement.
  const board = vehicle?.kind === 'skateboard'
  const contact = board ? skateContactSound(data.radio.sfx, vehicle) : tireSqueal(data.vehicles?.player?.tireSqueal, vehicle?.slip)
  squealFilter.frequency.setTargetAtTime(contact.hz, now, .04)
  squealFilter.Q.setTargetAtTime(contact.q, now, .025)
  squealGain.gain.setTargetAtTime(riding && vehicle.kind !== 'scooter' ? contact.gain : 0, now, board ? .012 : .035)
  streetVoices(street, { vehicle: riding ? vehicle : null, dialogue, time: state.time, now, level: quiet })
  filter.frequency.setTargetAtTime(mounted ? 11000 : data.radio.mix.outOfVehicleMuffle.hz, now, 0.2)
  music.gain.setTargetAtTime((state.storyPlayingMusic || (!state.paused && state.radio.on && !state.radio.blackout)) && !hostMusicPlaying && !loop ? (dialogue ? data.radio.mix.duckUnderDialogue : 1) : 0, now, dialogue ? 0.08 : 0.3)
}

export function playSfx(id, { gain = 1, rate = 1, bright = 1, pan = 0 } = {}) {
  const config = data.radio?.sfx?.[id]
  if (!context || context.state !== 'running' || !active || muted || !config) return
  const now = context.currentTime + 0.005
  const shape = { rate, bright, pan }
  // A layered sound (a heel and its scuff, a crunch over a thump) plays each part at its offset.
  if (config.layers) {
    for (const layer of config.layers) voice(layer, layer.hz || 220, now + (layer.delay || 0), master, 1.3 * gain * (layer.level ?? 1), shape)
    return
  }
  for (const [i, note] of (config.arp || [0]).entries()) voice(config, (config.hz || 220) * 2 ** (note / 12), now + i * 0.08, master, 1.3 * gain, shape)
}

/** One step: the surface underfoot, walking or running, never twice the same. */
function playFootstep(speed, foot) {
  const steps = data.radio.footsteps
  const surface = steps.surfaces[state.interior?.id] || steps.defaultSurface
  const variation = stepVariation(footfalls++, { speed: speed ?? state.player.speed, foot, runSpeed: steps.runSpeed })
  const id = variation.run > 0.5 && data.radio.sfx['footstep-' + surface + '-run'] ? 'footstep-' + surface + '-run' : 'footstep-' + surface
  playSfx(id, variation)
  lastSurface = surface
}

/** Plays a sound where it happened: nearer is louder, clearer and to its own side. */
function playInStreet(id, at, reach = 80, { gain = 1, rate = 1 } = {}) {
  const place = placeSound(at, ear || state.player, reach)
  if (place) playSfx(id, { gain: gain * place.gain, rate, bright: place.bright, pan: place.pan })
}

/** A car into something: a thump, then the panel, then glass on a big one, louder the harder. */
function playImpact(event) {
  const speed = Number(event?.speed) || 0
  if (!(speed > 2)) return
  const gain = clamp(0.55 + speed / 14, 0.55, 1.6)
  const variation = { gain, rate: 0.92 + Math.random() * 0.16, bright: 0.9 + Math.random() * 0.25, pan: (Math.random() - 0.5) * 0.3 }
  playSfx(crashSound(speed)?.id || 'car-hit', variation)
  if (speed > 13) playSfx('glass', { gain: clamp(speed / 18, 0.6, 1.2), rate: 0.9 + Math.random() * 0.2 })
}

export function toggleMute() {
  muted = !muted
  try { localStorage.setItem('raffi-world-muted', muted ? '1' : '0') } catch {}
  updateAudio()
  return muted
}

export function audioSnapshot() {
  let rms = 0
  if (analyser) {
    const sample = new Float32Array(analyser.fftSize)
    analyser.getFloatTimeDomainData(sample)
    rms = Math.sqrt(sample.reduce((sum, value) => sum + value * value, 0) / sample.length)
  }
  return { supported: !!(window.AudioContext || window.webkitAudioContext), state: context?.state || 'locked', muted, volume: getVolume(), footsteps: footstepState?.total || 0, steps: footfalls, footstepSurface: lastSurface, hostMusicPlaying, station: stationId, step, voices, rms: clamp(rms, 0, 1), scheduled: timer !== null, track: track ? { bar: track.bar, held: track.held, lanes: track.lanes.map((lane) => +lane.gain.value.toFixed(2)) } : null, loop: loopParts() }
}
