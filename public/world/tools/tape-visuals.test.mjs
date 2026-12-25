import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.window = { devicePixelRatio: 1, parent: {} }
globalThis.matchMedia = () => ({ matches: false })
globalThis.screen = { width: 1280, height: 720 }
const { data, state } = await import('../engine/state.js')
const { cutPower, restorePower } = await import('../engine/city-power.js')
const { audioBeat } = await import('../engine/audio.js')
const { receiveHostAudio, sceneryBeat } = await import('../game/scenery-beat.js')
const { GARAGE } = await import('../gen/downtown.js')
const { initDowntown, downtownSnapshot, stepDowntown } = await import('../game/downtown.js')
const { SILOS } = await import('../gen/red-hook.js')
const { initHarborMeter, harborMeterSnapshot, stepHarborMeter } = await import('../game/harbor-meter.js')

for (const file of readdirSync(new URL('../data/', import.meta.url))) {
  if (file.endsWith('.json')) data[file.slice(0, -5)] = JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url)))
}
const stationIndex = data.radio.stations.findIndex(s => s.hostMixes)
const status = { type: 'raffi-world:host-audio', playing: true, tapePlaying: true }

test('only confirmed World tape playback fills in a missing local beat for scenery', () => {
  Object.assign(state.radio, { stationIndex, on: true, bar: 8, beat: 2, beatPhase: 0.25 })
  assert.equal(receiveHostAudio({ ...status, tapePlaying: 'true' }), false)
  assert.equal(receiveHostAudio({ ...status, extra: true }), false)
  assert.equal(receiveHostAudio({ ...status, type: 'other' }), false)
  assert.equal(sceneryBeat(), null)
  assert.equal(receiveHostAudio(status), true)
  assert.equal(sceneryBeat(), 34.25)
  assert.equal(audioBeat(), null, 'no change to local audio timing')
  state.radio.stationIndex = 0
  assert.equal(sceneryBeat(), null)
  state.radio.stationIndex = stationIndex
  state.radio.on = false
  assert.equal(sceneryBeat(), null)
  state.radio.on = true
  state.radio.blackout = true
  assert.equal(sceneryBeat(), null)
  state.radio.blackout = false
  state.storyPlayingMusic = true
  assert.equal(sceneryBeat(), null)
  state.storyPlayingMusic = false
  for (const msg of [{ ...status, playing: false }, { ...status, tapePlaying: false }, { type: status.type, playing: true }]) {
    receiveHostAudio(status)
    assert.equal(receiveHostAudio(msg), true)
    assert.equal(sceneryBeat(), null)
  }
})

test('the cassette turns and the silos pulse with hosted tapes, staying calm with reduced motion', t => {
  const ctx = new Proxy({}, { get: (_, key) => key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {} })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => { delete globalThis.document })
  let calm = false
  const root = new THREE.Group(), reducedMotion = () => calm
  initDowntown({ root, small: true, materials: { emissive: { color: new THREE.Color() } }, reducedMotion })
  initHarborMeter({ root, reducedMotion })
  const spools = () => {
    Object.assign(state.player, { x: GARAGE.x, z: GARAGE.z })
    stepDowntown(1)
    return downtownSnapshot().turn
  }
  const peak = phase => {
    Object.assign(state.player, { x: SILOS.x, z: SILOS.z })
    state.radio.beatPhase = phase
    stepHarborMeter()
    return harborMeterSnapshot().levels[0]
  }
  Object.assign(state.radio, { stationIndex, on: true })
  receiveHostAudio(status)
  assert.equal(spools(), 1)
  assert.ok(peak(0) > peak(0.9) + 0.3)
  calm = true
  assert.equal(spools(), 1)
  assert.equal(peak(0), peak(0.9))
  calm = false
  cutPower(root, new THREE.MeshBasicMaterial(), [])
  assert.equal(spools(), 1)
  assert.equal(peak(0), 0)
  restorePower()
  receiveHostAudio({ ...status, playing: false })
  assert.equal(spools(), 1)
  assert.equal(peak(0), peak(0.9))
})
