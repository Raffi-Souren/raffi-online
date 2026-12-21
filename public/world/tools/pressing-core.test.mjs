import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { pressingAt } from '../game/pressing-core.js'
import { barEvents, INSTRUMENTS, SONG } from '../game/set-time-song.js'

test('Crate Dig locations preview six distinct playable parts of the next set in any order', () => {
  const { missions } = JSON.parse(readFileSync(new URL('../data/missions.json', import.meta.url)))
  const { points } = missions.find(m => m.id === 'crate-dig').objectives.find(o => o.kind === 'collect')
  const cuts = points.map((_, index) => pressingAt(index))
  assert.equal(cuts.length, 6)
  assert.equal(new Set(cuts.map(cut => cut.title)).size, cuts.length)
  assert.equal(new Set(cuts.map(cut => cut.events[0].part)).size, cuts.length)
  const full = Array.from({ length: 32 }, (_, bar) => barEvents(bar)).flat()
  for (const cut of cuts) {
    assert.equal(cut.track, SONG.title)
    assert.equal(cut.bpm, SONG.bpm)
    assert.ok(cut.events.length > 0)
    for (const hit of cut.events) {
      assert.ok(hit.beat >= 0 && hit.beat < 2)
      assert.ok(INSTRUMENTS[hit.part])
      assert.ok(full.some(e => e.part === hit.part && e.step === hit.step && String(e.hz) === String(hit.hz)))
    }
  }
  assert.deepEqual(pressingAt(1), cuts[1])
  assert.equal(pressingAt(-1), null)
  assert.equal(pressingAt(points.length), null)
})

test('the preview schedules on the existing audio clock and respects silence and deck ownership', async t => {
  const starts = []
  const param = () => ({ value: 0, cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} })
  const node = () => ({
    gain: param(), frequency: param(), detune: param(), Q: param(), threshold: param(), ratio: param(),
    playbackRate: param(), connect: next => next, disconnect() {}, start: when => starts.push(when), stop() {},
  })
  class AudioContext {
    state = 'running'
    currentTime = 10
    sampleRate = 44100
    createGain = node
    createAnalyser = node
    createDynamicsCompressor = node
    createOscillator = node
    createBufferSource = node
    createBiquadFilter = node
    createBuffer(channels, frames) { return { getChannelData: () => new Float32Array(frames) } }
  }
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { AudioContext }
  globalThis.document = { hidden: false }
  t.mock.method(globalThis, 'setInterval', () => 0)
  t.mock.method(globalThis, 'setTimeout', cb => { cb(); return 0 })
  const { data, state } = await import('../engine/state.js')
  const audio = await import('../engine/audio.js')
  for (const file of ['radio', 'vehicles']) {
    data[file] = JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url)))
  }
  const cut = pressingAt(0)
  const preview = () => audio.playTrackPreview(cut.events, INSTRUMENTS, cut.bpm)
  assert.equal(preview(), undefined)
  await audio.unlockAudio()
  starts.length = 0
  audio.toggleMute()
  assert.equal(preview(), undefined)
  audio.toggleMute()
  state.paused = true
  assert.equal(preview(), undefined)
  state.paused = false
  audio.setHostMusicPlaying(true)
  assert.equal(preview(), undefined)
  audio.setHostMusicPlaying(false)
  assert.equal(starts.length, 0)
  const stop = preview()
  assert.deepEqual(starts, cut.events.map(hit => 10.02 + hit.beat * 60 / cut.bpm))
  stop()
  audio.startTrack({ bpm: cut.bpm, firstBar: 0, lastBar: 0, events: () => [] }, 11)
  assert.equal(preview(), undefined)
  audio.stopTrack()
})
