import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createTransport, loopHits } from '../engine/loop-core.js'

const hits = [{ beat: 0, part: 'kick' }, { beat: 1.5, part: 'snare' }, { beat: 7.75, part: 'kick' }]

test('a loop hands out every hit exactly once however the scheduler slices time', () => {
  const whole = loopHits(hits, 8, 0, 80)
  assert.equal(whole.length, 30)
  assert.deepEqual(whole.slice(0, 4).map(hit => hit.beat), [0, 1.5, 7.75, 8])
  for (const step of [0.01, 0.13, 0.41, 3, 11]) {
    const sliced = []
    for (let i = 0; i * step < 80; i++) sliced.push(...loopHits(hits, 8, i * step, Math.min(80, (i + 1) * step)))
    assert.deepEqual(sliced.map(hit => hit.beat), whole.map(hit => hit.beat), step + ' beats at a time')
  }
  assert.deepEqual(loopHits(hits, 8, 5, 5), [])
  assert.deepEqual(loopHits(null, 8, 0, 5), [])
  assert.deepEqual(loopHits(hits, 0, 0, 5), [])
})

test('the beat carries over when sound arrives late, stops, and comes back', () => {
  const clock = createTransport(100)
  assert.equal(clock.audio, false)
  assert.equal(clock.seconds(102), 2)
  // The browser unlocks sound two seconds in, on a clock of its own.
  assert.equal(clock.seconds(102, 0.5), 2)
  assert.equal(clock.audio, true)
  assert.equal(clock.seconds(103, 1.5), 3)
  assert.equal(clock.origin, -1.5)
  // A phone call takes the speaker, then hands it back.
  assert.equal(clock.seconds(103), 3)
  assert.equal(clock.seconds(104.25), 4.25)
  assert.equal(clock.seconds(104.25, 9), 4.25)
  assert.equal(clock.seconds(104.75, 9.5), 4.75)
  // A lead-in counts up to the first downbeat.
  assert.equal(createTransport(10.1, 5.1).seconds(10, 5).toFixed(2), '-0.10')
})

test('the audio engine swaps one part of a loop without losing the beat, and keeps time with no sound', async t => {
  const voices = []
  const param = () => ({ value: 0, targets: [], cancelScheduledValues() {}, setTargetAtTime(value) { this.targets.push(value) }, setValueAtTime() {}, exponentialRampToValueAtTime() {} })
  const node = () => {
    const made = { gain: param(), frequency: param(), detune: param(), Q: param(), threshold: param(), ratio: param(), pan: param(), playbackRate: param(),
      to: null, connect(next) { made.to = next; return next }, disconnect() {}, start(when) { voices.push({ when, node: made }) }, stop() {} }
    return made
  }
  let now = 10, page = 50
  class AudioContext {
    state = 'running'
    get currentTime() { return now }
    sampleRate = 44100
    createGain = node; createAnalyser = node; createDynamicsCompressor = node; createOscillator = node
    createBufferSource = node; createBiquadFilter = node; createStereoPanner = node
    createBuffer(channels, frames) { return { getChannelData: () => new Float32Array(frames) } }
  }
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { AudioContext }
  globalThis.document = { hidden: false }
  let tick
  t.mock.method(globalThis, 'setInterval', run => { tick = run; return 0 })
  t.mock.method(globalThis, 'setTimeout', () => 0)
  t.mock.method(performance, 'now', () => page * 1000)
  const { data, state } = await import('../engine/state.js')
  const audio = await import('../engine/audio.js')
  for (const file of ['radio', 'vehicles']) data[file] = JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url)))
  const instruments = { kick: { type: 'sine', hz: 55, decay: .1, gain: 1 }, bass: { type: 'sawtooth', decay: .1, gain: 1 } }
  const beats = part => [0, 1, 2, 3].map(beat => ({ beat, part, gain: 1, hz: [part === 'kick' ? null : 82] }))
  const run = seconds => { for (let i = 0; i < Math.round(seconds / .03); i++) { now += .03; page += .03; tick() } }
  const heardAt = () => voices.map(voice => +((voice.when - 10.12) / .5).toFixed(3))

  // Muted by circumstance: no audio yet, but the beat runs.
  audio.startLoop({ bpm: 120, beats: 4, instruments })
  page += 1.12
  assert.equal(audio.loopBeat().toFixed(3), '2.000')
  audio.stopLoop()
  assert.equal(audio.loopBeat(), 0)

  await audio.unlockAudio()
  voices.length = 0
  audio.startLoop({ bpm: 120, beats: 4, instruments })
  audio.setLoopPart('drums', beats('kick'))
  assert.deepEqual(audio.loopParts(), ['drums'])
  run(2.2)
  assert.deepEqual(heardAt(), [0, 1, 2, 3, 4], 'four on the floor, once each, on the grid')
  // A part put in mid-bar joins at the next beat. Nothing already played repeats.
  voices.length = 0
  audio.setLoopPart('bass', beats('bass'))
  run(1)
  assert.deepEqual(heardAt(), [5, 5, 6, 6])
  // Swapping mutes the old record at once: its own gain closes.
  const old = voices.at(-1).node.to.to
  audio.setLoopPart('bass', beats('bass').slice(0, 1))
  assert.equal(old.gain.targets.at(-1), 0)
  audio.setLoopPart('bass', null)
  assert.deepEqual(audio.loopParts(), ['drums'])
  // The radio and pickup previews wait for the loop, as they do for a set.
  assert.equal(audio.playTrackPreview(beats('kick'), instruments, 120), undefined)
  assert.ok(Math.abs(audio.audioBeat() - audio.loopBeat()) < 1e-9)
  // Pads sound only when there is sound to hear.
  voices.length = 0
  audio.hitLoop({ part: 'kick' })
  assert.equal(voices.length, 1)
  state.paused = true
  audio.hitLoop({ part: 'kick' })
  assert.equal(voices.length, 1)
  state.paused = false
  const drone = audio.startDrone([220, 330])
  drone.bend(12); drone.level(.5); drone.stop()
  audio.stopLoop()
  assert.equal(audio.loopParts(), null)
})
