import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { skidSound } from '../engine/audio-core.js'

test('a sliding tire needs ground speed and changes tone with grip and surface', () => {
  const wheel = Object.freeze({ speed: 22, slip: .88 })
  const road = skidSound({}, wheel, 0)
  const sidewalk = skidSound({}, wheel, 0, 1)
  const scrub = skidSound({}, { ...wheel, slip: .48 }, 0)
  for (const car of [{ speed: 0, slip: 1 }, { speed: 28, slip: .42 }]) {
    const quiet = skidSound({}, car, 0)
    assert.equal(quiet.gain + quiet.toneGain, 0)
  }
  assert.ok(skidSound({}, { speed: 0, lateral: -6, slip: 1 }, 0).gain > 0, 'sideways speed counts')
  assert.ok(road.gain > scrub.gain && road.toneGain > scrub.toneGain && road.toneHz > scrub.toneHz)
  assert.ok(road.toneGain > sidewalk.toneGain && road.hz < sidewalk.hz, 'rougher concrete, less ringing')
  assert.ok(road.toneHz < road.hz && road.toneHz !== skidSound({}, wheel, .1).toneHz)
  assert.deepEqual(road, skidSound({}, { ...wheel, speed: -22 }, 0))
})

// Observe the Web Audio targets. No audio clock or device is needed.
test('the live pedal opens the engine filter and one contact voice follows the tires and board', async t => {
  const nodes = []
  const param = () => ({
    value: 0, setTargetAtTime(value) { assert.ok(Number.isFinite(value)); this.value = value },
    setValueAtTime(value) { this.value = value }, exponentialRampToValueAtTime(value) { this.value = value },
  })
  function node() {
    const n = {
      gain: param(), frequency: param(), detune: param(), Q: param(), threshold: param(), ratio: param(),
      playbackRate: param(), connect(next) { this.output = next; return next },
      start(time) { this.startAt = time }, stop(time) { this.stopAt = time },
      setPeriodicWave(wave) { this.wave = wave },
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
    createPeriodicWave(real, imag) { return { real, imag } }
    createBuffer(channels, frames) { return { getChannelData: () => new Float32Array(frames) } }
  }
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { AudioContext }
  globalThis.document = { hidden: false }
  t.mock.method(globalThis, 'setInterval', () => 0)
  const { data, state, bus } = await import('../engine/state.js')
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
  const resonance = nodes.find(n => n.type === 'bandpass' && n.Q.value > 30)
  assert.ok(resonance.output.gain.value > 0 && resonance.frequency.value < tire.frequency.value)
  const crank = nodes.find(n => n.wave)
  const exhaust = crank.output.output.gain
  assert.ok(crank.wave.real.some(v => v !== 0))
  assert.equal(crank.wave.real[0], 0)
  const open = exhaust.value
  assert.ok(open > 0)
  updateAudio({ vehicle, dialogue: true })
  assert.ok(exhaust.value > 0 && exhaust.value < open * .6)
  state.paused = true
  updateAudio({ vehicle })
  assert.equal(tire.output.gain.value, 0)
  assert.equal(exhaust.value, 0)
  assert.equal(resonance.output.gain.value, 0)
  state.paused = false
  updateAudio({ vehicle })
  assert.ok(tire.output.gain.value > 0)
  state.mode = 'foot'
  updateAudio()
  assert.equal(tire.output.gain.value, 0)
  assert.equal(filter.output.gain.value, 0)
  assert.equal(nodes.length, count)

  // Reuse the same graph and the same authored wave for each family.
  const waves = new Set()
  for (const [archetypeId, spec] of Object.entries(data.vehicles.archetypes)) {
    if (spec.kind && spec.kind !== 'car') continue
    state.mode = 'vehicle'
    const car = { ...vehicle, archetypeId, handling: spec.handling, speed: 26, rpm: .9, boosting: true }
    updateAudio({ vehicle: car })
    waves.add(crank.wave)
    assert.ok(exhaust.value > 0)
    car.damage = 1
    updateAudio({ vehicle: car })
    assert.equal(exhaust.value, 0)
  }
  assert.equal(waves.size, 5)
  assert.equal(nodes.length, count)

  // The board uses that same contact voice, leaving both oscillators silent.
  const board = { kind: 'skateboard', speed: 9 }
  state.mode = 'vehicle'
  updateAudio({ vehicle: board })
  assert.equal(filter.output.gain.value, 0)
  assert.equal(tire.frequency.value, 380)
  assert.equal(resonance.output.gain.value, 0)
  assert.ok(tire.output.gain.value > 0)
  board.boardAirborne = true
  updateAudio({ vehicle: board })
  assert.equal(tire.output.gain.value, 0)
  board.boardAirborne = false
  board.grinding = true
  updateAudio({ vehicle: board })
  assert.ok(tire.output.gain.value > 0)
  assert.equal(tire.Q.value, data.radio.sfx['skate-grind'].q)
  state.paused = true
  updateAudio({ vehicle: board })
  assert.equal(tire.output.gain.value, 0)
  state.paused = false
  updateAudio({ vehicle })
  assert.equal(tire.Q.value, data.vehicles.player.tireSqueal.noiseQ)
  assert.equal(nodes.length, count)

  for (const id of ['skate-pop', 'skate-land', 'skate-slide']) {
    const before = nodes.length
    bus.emit('sfx', id)
    const strikes = nodes.slice(before).filter(n => n.startAt != null)
    assert.equal(strikes.length, id === 'skate-slide' ? 1 : 3)
    assert.ok(strikes.every(n => n.stopAt > n.startAt && n.stopAt - n.startAt < .2))
  }
})
