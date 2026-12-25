import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { raceFormat, nearestMeet, canLineUp } from '../game/street-meet-core.js'
import { createStreetMeet } from '../game/street-meet.js'
import { phoneRaceLine } from '../game/hicks-core.js'

const events = [
  { name: 'Heights Sprint', at: { x: 0, z: 0, yaw: 0 }, cars: 3, laps: 1, prize: 36 },
  { name: 'Waterfront Circuit', at: { x: 150, z: 0, yaw: 1.57 }, cars: 5, laps: 2, prize: 96 },
]
const car = { kind: 'car', damage: .2 }
test('see a flare down the block, join at the line on foot or in a running car only', () => {
  assert.equal(nearestMeet(events, { x: 330, z: 0 }), null)
  assert.equal(nearestMeet(events, { x: 100, z: 0 }), events[1])
  assert.equal(raceFormat(events[1]), '5 cars · 2 laps · $96')
  assert.equal(raceFormat(events[0]), '3 cars · Sprint · $36')
  assert.equal(canLineUp(40, car, car), false)
  assert.equal(canLineUp(22, car, car), true)
  assert.equal(canLineUp(22, null, car), false)
  assert.equal(canLineUp(8, null, car), true)
  assert.equal(canLineUp(8, null, null), false)
  assert.equal(canLineUp(8, null, { ...car, occupied: true }), false)
  for (const v of [{kind: 'scooter'}, {kind:'board'}, {...car, damage:1}, {...car, missionId:'a'}])
    assert.equal(canLineUp(2, v, car), false)
})

test('one pooled flare, explicit opt-in, and a stale tap cannot start a race after a job begins or leaving the line', () => {
  class Button extends EventTarget {
    setAttribute() {}
    querySelector() { return {} }
  }
  const scene = new THREE.Scene(), button = new Button(), keys = new EventTarget()
  let free = true, calls = 0
  const p = { x: 50, z: 0 }
  const meet = createStreetMeet({
    scene, button, keys, events: events.map(e => ({...e, start: () => { calls++; return true }})),
    position: p, current: () => null, defaultCar: () => car, available: () => free,
  })
  meet.update(.1, false)
  assert.equal(scene.children.length, 1)
  const smoke = scene.children[0]
  assert.equal(smoke.visible, true)
  assert.equal(smoke.geometry.index.count, 12)
  assert.equal(smoke.material.forceSinglePass, true)
  assert.equal(button.hidden, true)
  p.x = 145
  meet.update(.1, true)
  assert.equal(button.hidden, false)
  assert.equal(smoke.position.x, 150)
  assert.equal(calls, 0)
  const tap = () => button.dispatchEvent(new Event('click'))
  free = false
  tap()
  assert.equal(calls, 0)
  meet.update(.1)
  assert.equal(smoke.visible, false)
  free = true
  meet.update(.1)
  p.x = 0
  tap()
  assert.equal(calls, 0)
  meet.update(.1)
  tap()
  tap()
  assert.equal(calls, 1)
  assert.equal(button.hidden, true)
  assert.equal(smoke.visible, false)
  assert.equal(scene.children.length, 1)
})

test('small race HUD retains field, lap, time, braking and turn cues', () => {
  const race = {cars:'5', laps:'2', stage:'ready', lap:'1', gate:'0', gates:'18', place:'3'}
  assert.equal(phoneRaceLine('', 0, '', race), '5 cars · 2 laps · Gas to go')
  race.stage = 'racing'
  assert.equal(phoneRaceLine('', 71, 'Brake · Right → now', race), '3/5 · L1/2 · 1:11 · Brake →')
  assert.equal(phoneRaceLine('', 15, '↑ Straight 44 m', {...race, laps:'1'}), '3/5 · 0/18 · 0:15 · ↑ 44m')
})
