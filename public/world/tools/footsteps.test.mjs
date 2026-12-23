import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// Exercise both paths into the live mixer. Contacts normally come from the
// rig, but low frame rates and missing animation bones need distance steps.
test('one planted foot makes one sound, even when the animation arrives late', async t => {
  const sources = []
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} })
  function node() {
    return {
      frequency: param(), detune: param(), gain: param(), pan: param(), Q: param(),
      playbackRate: param(), threshold: param(), ratio: param(), connect(next) { this.output = next; return next },
      disconnect() { this.output = null }, start() {}, stop() {}, setPeriodicWave() {}, getFloatTimeDomainData() {},
    }
  }
  class AudioContext {
    state = 'running'
    currentTime = 0
    sampleRate = 44100
    createGain = node
    createAnalyser = node
    createDynamicsCompressor = node
    createOscillator = node
    createStereoPanner = node
    createBiquadFilter = node
    createPeriodicWave() {}
    createBufferSource() { const src = node(); sources.push(src); return src }
    createBuffer(channels, frames, sampleRate) {
      const samples = new Float32Array(frames)
      return { sampleRate, getChannelData: () => samples }
    }
  }
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { AudioContext }
  globalThis.document = { hidden: false }
  t.mock.method(globalThis, 'setInterval', () => 0)
  const { data, state, bus } = await import('../engine/state.js')
  const { unlockAudio, updateAudio, audioSnapshot, setVolume, toggleMute, setFootstepRoads } = await import('../engine/audio.js')
  for (const name of ['vehicles', 'radio']) data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
  await unlockAudio()
  updateAudio()
  const start = sources.length
  const p = state.player
  const step = (foot = 'l') => bus.emit('footfall', { speed: p.speed, foot })
  function advance(dx, dt = .3) {
    state.time += dt
    p.x += dx
    updateAudio()
  }
  step()
  assert.equal(audioSnapshot().steps, 0, 'a stationary pose cannot produce a step')
  p.speed = 3
  for (const move of [{ grounded: false }, { phase: 'vault' }, { sliding: true }, { roll: .3 }]) {
    p.traversal = { grounded: true, phase: 'ground', ...move }
    advance(1)
    step()
  }
  assert.equal(audioSnapshot().steps, 0, 'no walking through air or a roll')
  p.traversal = { grounded: true, phase: 'ground' }
  advance(4)
  assert.equal(audioSnapshot().steps, 0, 'teleport resets the stride')
  advance(2.1, .7)
  advance(.05, .017)
  step('r')
  assert.equal(audioSnapshot().steps, 1, 'a slow frame and late foot contact cannot stack several heels')
  assert.equal(audioSnapshot().footstepSurface, 'concrete')
  p.traversal.surface = 'escape'
  advance(.75)
  step('l')
  assert.equal(audioSnapshot().footstepSurface, 'metal')
  assert.equal(sources.length, start + 2)
  assert.ok(sources.at(-1).output.output.pan.value < 0, 'left heel')
  assert.equal(audioSnapshot().voices, 2)
  for (const src of sources.slice(start)) { src.onended(); assert.equal(src.output, null) }
  assert.equal(audioSnapshot().voices, 0)
  state.interior = { id: 'thrift' }
  advance(.85)
  step('r')
  assert.equal(audioSnapshot().footstepSurface, 'wood')
  assert.ok(sources.at(-1).output.output.pan.value > 0, 'right heel')
  state.interior = { id: 'pitch' }
  advance(.85)
  step()
  assert.equal(audioSnapshot().footstepSurface, 'grass')
  state.mode = 'vehicle'
  advance(2); step()
  state.mode = 'foot'
  state.paused = true
  advance(2); step()
  state.paused = false
  toggleMute()
  advance(2); step()
  toggleMute()
  setVolume(0)
  advance(2); step()
  assert.equal(sources.length, start + 4)
  setVolume(1)
  state.interior = null
  p.traversal.surface = null
  p.z = 5
  setFootstepRoads({ segments: [{ horizontal:true, ax:-100, bx:100, az:5, halfWidth:3 }] })
  advance(.6)
  step('r')
  assert.equal(audioSnapshot().footstepSurface, 'asphalt')
  const tread = sources.at(-1).buffer.getChannelData(0)
  p.z = 8.1
  advance(0)
  step('l')
  assert.equal(audioSnapshot().footstepSurface, 'concrete')
  assert.notDeepEqual(tread, sources.at(-1).buffer.getChannelData(0))
})

test('separate heel and sole, bounded tails and genuinely different takes on each surface', async () => {
  const { renderFootstep, SAMPLE_RATE } = await import('../engine/footsteps.js')
  const rms = samples => Math.sqrt(samples.reduce((n, s) => n + s * s, 0) / samples.length)
  const peaks = []
  for (const surface of ['concrete', 'grass', 'metal', 'wood', 'asphalt']) {
    let walk = 0, run = 0
    for (let take = 0; take < 6; take++) {
      for (const running of [false, true]) {
        const pcm = renderFootstep(surface, take, running)
        assert.deepEqual(pcm, renderFootstep(surface, take, running))
        assert.ok(pcm.length <= SAMPLE_RATE * .24)
        const peak = Math.max(...pcm.map(Math.abs))
        assert.ok(.035 < peak && peak < .25, surface + ' ' + peak)
        assert.equal(pcm[0], 0)
        assert.ok(Math.abs(pcm.at(-1)) < .00001)
        peaks.push(peak)
        assert.ok(rms(pcm.slice(0, SAMPLE_RATE * .025)) > .005, 'heel')
        assert.ok(rms(pcm.slice(SAMPLE_RATE * .035, SAMPLE_RATE * .08)) > .001, 'sole')
        if (running) run += rms(pcm)
        else walk += rms(pcm)
      }
    }
    assert.ok(run > walk, 'shorter, firmer strike at speed on ' + surface)
  }
  assert.equal(new Set(peaks).size, peaks.length)
})
