import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// Observe the Web Audio targets. No audio clock or device is needed.
test('the live pedal opens the engine filter and a single tire voice follows slip, pause and dismount', async t => {
  const nodes = []
  const param = () => ({ value: 0, setTargetAtTime(value) { this.value = value } })
  function node() {
    const n = {
      gain: param(), frequency: param(), detune: param(), Q: param(), threshold: param(), ratio: param(),
      connect(next) { this.output = next; return next }, start() {},
    }
    nodes.push(n)
    return n
  }
  class AudioContext {
    state = 'running'
    currentTime = 0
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
  const { data, state } = await import('../engine/state.js')
  const { unlockAudio, updateAudio } = await import('../engine/audio.js')
  for (const name of ['vehicles', 'radio']) data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
  await unlockAudio()
  const count = nodes.length
  const twin = nodes.find(n => n.detune.value === 11)
  const filter = twin.output.output
  const tire = nodes.find(n => n.type === 'bandpass' && n.Q.value === data.vehicles.player.tireSqueal.noiseQ)
  const vehicle = { kind: 'car', archetypeId: 'coupe-sport', speed: 12, pedal: 0, throttle: 1, slip: .42 }
  state.mode = 'vehicle'
  updateAudio({ vehicle })
  const hz = twin.frequency.value, cutoff = filter.frequency.value
  assert.equal(tire.output.gain.value, 0)
  vehicle.pedal = 1
  vehicle.slip = .8
  updateAudio({ vehicle })
  assert.equal(twin.frequency.value - hz, data.vehicles.archetypes['coupe-sport'].sound.throttleHz)
  assert.equal(filter.frequency.value - cutoff, 180)
  assert.ok(tire.output.gain.value > 0)
  state.paused = true
  updateAudio({ vehicle })
  assert.equal(tire.output.gain.value, 0)
  state.paused = false
  updateAudio({ vehicle })
  assert.ok(tire.output.gain.value > 0)
  state.mode = 'foot'
  updateAudio()
  assert.equal(tire.output.gain.value, 0)
  assert.equal(filter.output.gain.value, 0)
  assert.equal(nodes.length, count)
})
