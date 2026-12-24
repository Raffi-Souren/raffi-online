import assert from 'node:assert/strict'
import test from 'node:test'

import * as THREE from 'three'

// engine/state.js reads the browser shell at module evaluation time.
globalThis.location = { search: '' }
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
globalThis.matchMedia = () => ({ matches: false })

const {
  captureGradeState,
  hideExteriorEntities,
  restoreExteriorEntities,
  restoreGradeState,
} = await import('../game/interiors.js')

test('interior visibility excludes the player and preserves inactive pools', () => {
  const scene = new THREE.Scene()
  const playerRoot = new THREE.Group()
  playerRoot.name = 'player'
  const playerPed = new THREE.Object3D()
  playerPed.name = 'ped:commuter'
  playerRoot.add(playerPed)
  scene.add(playerRoot)

  const ambientPed = new THREE.Object3D()
  ambientPed.name = 'ped:raver'
  const inactivePursuer = new THREE.Object3D()
  inactivePursuer.name = 'ped:suit'
  inactivePursuer.visible = false
  const parkedVehicle = new THREE.Object3D()
  parkedVehicle.name = 'vehicle:compact'
  const pursuitDrone = new THREE.Object3D()
  pursuitDrone.name = 'pursuer-drone'
  const water = new THREE.Object3D()
  water.name = 'water'
  const staticProp = new THREE.Object3D()
  staticProp.name = 'mission-marker'
  scene.add(ambientPed, inactivePursuer, parkedVehicle, pursuitDrone, water, staticProp)

  const hidden = hideExteriorEntities(scene, playerRoot)

  assert.equal(playerPed.visible, true)
  assert.equal(ambientPed.visible, false)
  assert.equal(inactivePursuer.visible, false)
  assert.equal(parkedVehicle.visible, false)
  assert.equal(pursuitDrone.visible, false)
  assert.equal(water.visible, false)
  assert.equal(staticProp.visible, true)

  restoreExteriorEntities(hidden)
  assert.equal(playerPed.visible, true)
  assert.equal(ambientPed.visible, true)
  assert.equal(inactivePursuer.visible, false)
  assert.equal(parkedVehicle.visible, true)
  assert.equal(pursuitDrone.visible, true)
  assert.equal(water.visible, true)
  assert.equal(staticProp.visible, true)
  assert.equal(hidden.size, 0)
})

test('interior grade round-trip preserves an in-flight automatic transition', () => {
  const grade = {
    current: 'haze',
    target: 'night',
    blend: 0.37,
    next: 'dusk',
    forced: null,
  }
  const saved = captureGradeState(grade)

  Object.assign(grade, {
    current: 'mainframe',
    target: 'mainframe',
    blend: 1,
    next: null,
    forced: 'night',
  })
  restoreGradeState(grade, saved)

  assert.deepEqual(grade, {
    current: 'haze',
    target: 'night',
    blend: 0.37,
    next: 'dusk',
    forced: null,
  })
})

test('every room has its way out in reach where you arrive, and turns you to face the room', async () => {
  const { readFileSync } = await import('node:fs')
  const { frontDoor } = await import('../game/room-core.js')
  const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)))
  const spare = (room, job) => {
    const door = frontDoor(room, job)
    return door.radius - Math.hypot(door.x - room.spawn.x, door.z - room.spawn.z)
  }
  for (const room of world.interiors) {
    assert.ok(spare(room) >= 0, `${room.id}: the way out is ${-spare(room)} m out of reach on arrival`)
    const facing = Math.cos(room.spawn.yaw) * (frontDoor(room).z - room.spawn.z)
    assert.ok(facing < 0 || Math.cos(room.spawn.yaw) < -.99, `${room.id}: you arrive facing the door instead of the room`)
  }
  // Leaving ends a job held in the room, so during one you step up to the door first.
  const vault = world.interiors.find(room => room.id === 'mainframe')
  assert.ok(spare(vault, { interior: 'mainframe' }) < 0)
  assert.ok(spare(vault, { interior: 'club-floor' }) >= 0)
})
