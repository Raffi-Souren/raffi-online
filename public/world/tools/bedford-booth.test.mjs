import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { BOOTH } from '../game/block-party-core.js'
import { cameraBoomFraction } from '../engine/camera-obstruction.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = new EventTarget()
globalThis.screen = { width: 390, height: 844 }

const { data, state } = await import('../engine/state.js')
const { cam } = await import('../engine/camera.js')
const { CollisionWorld, penetrationDepth, slideCircle } = await import('../engine/physics.js')
const { buildDistrict } = await import('../gen/world.js')
const { buildRoadGraph } = await import('../gen/roads.js')
const { initParty, openParty, endParty, stepParty, resetParty, partyContext } = await import('../game/block-party.js')
const { interiorDoorContext } = await import('../game/interiors.js')
const { initPlayer, teleportPlayer, updatePlayer } = await import('../game/player.js')
const { initRegulars } = await import('../game/regulars.js')
const { findStreetVault } = await import('../game/traversal-core.js')

for (const key of ['world', 'blocks', 'props', 'movement', 'npcs', 'vehicles', 'regulars']) {
  data[key] = JSON.parse(fs.readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}

const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v], shopCount: 8 }
const material = new THREE.MeshBasicMaterial()
const materials = new Proxy({}, { get: () => material })
const strip = data.world.districts.find(d => d.id === 'strip')
const { colliders } = buildDistrict(strip, { data, atlas, graph: buildRoadGraph(data.world), materials })
const { x, z } = BOOTH
const radius = .45

function setup(t) {
  const collision = new CollisionWorld()
  collision.addAll(colliders)
  const scene = new THREE.Scene()
  const deps = { scene, materials, atlas, collision }
  state.mode = 'foot'
  state.grade.current = 'night'
  initParty(deps)
  initRegulars(deps)
  initPlayer(scene, materials, atlas)
  cam.camera = new THREE.PerspectiveCamera()
  teleportPlayer(x, z - 2.6, 0)
  t.after(() => resetParty(false))
  return collision
}

test('the mixer and speakers block both approaches in Blackout and the encore, only while on Bedford', t => {
  const world = setup(t)
  const baseline = world.query(x, z, 3)
  for (const start of [openParty, () => endParty(true), () => resetParty(true)]) {
    start()
    stepParty()
    for (const dx of [0, -.8, .8, -1.96, 1.96]) {
      const front = slideCircle(world, x + dx, z - 2.6, 0, 4, radius)
      const back = slideCircle(world, x + dx, z + 1.2, 0, -4, radius)
      assert.ok(front.hit && Math.abs(front.z - 111.51) < .04, 'walked through from street at ' + dx)
      assert.ok(back.hit && Math.abs(back.z - 113.29) < .04, 'walked through from shop at ' + dx)
    }
    for (const side of [-1, 1]) {
      const end = slideCircle(world, x + 3 * side, z - .8, -3 * side, 0, radius)
      assert.ok(Math.abs(end.x - x - side * (2.385 + radius)) < .01, 'side of stack')
      const around = slideCircle(world, x + side * 3, z - 2.6, 0, 3.2, radius)
      assert.equal(around.hit, false, 'walk around to B-Side')
      assert.equal(slideCircle(world, around.x, around.z, -side * 3, 0, radius).hit, false)
      // A night save or time change can put you between a stack and the table.
      const freed = slideCircle(world, x + side * 1.5, z - .8, 0, 0, radius)
      assert.equal(freed.stuck, true)
      assert.ok(penetrationDepth(world, freed.x, freed.z, radius) < 1e-6)
    }
    endParty(false)
    assert.deepEqual(world.query(x, z, 3), baseline)
    assert.equal(world.all.length, colliders.length)
    assert.equal(slideCircle(world, x, z - 2.6, 0, 4, radius).hit, false)
  }
})

test('a sprint and jump meet the booth at the DJ prompt and the shop still opens behind it', t => {
  const world = setup(t)
  resetParty(true)
  stepParty()
  const p = state.player
  const dt = 1 / 60
  const go = jump => updatePlayer(dt, { move: { x: 0, y: -1 }, jump, jumpPressed: jump, run: true }, world, 0)
  for (let i = 0; i < 60; i++) go(false)
  assert.ok(Math.abs(p.z - 111.51) < .01)
  assert.equal(partyContext()?.kind, 'party-encore')
  assert.equal(interiorDoorContext(), null)
  assert.equal(findStreetVault(world, p, 0, 1), null)
  const pavement = p.y
  go(true)
  let peak = p.y
  for (let i = 0; i < 60; i++) {
    go(false)
    peak = Math.max(p.y, peak)
    assert.ok(p.z <= 111.52)
  }
  assert.ok(peak > pavement + .2, 'a normal jump still leaves the ground')
  const door = data.world.interiors.find(room => room.id === 'b-side').exit
  teleportPlayer(door.x, door.z)
  assert.equal(interiorDoorContext()?.target, 'b-side')
  assert.equal(partyContext(), null)
  assert.equal(penetrationDepth(world, door.x, door.z, radius), 0)
  assert.equal(penetrationDepth(world, door.x, door.z - door.clear, radius), 0)
  state.grade.current = 'day'
  stepParty()
  assert.equal(partyContext(), null)
  assert.equal(slideCircle(world, x, z - 2.6, 0, 4, radius).hit, false)
})

test('a shoulder camera clears the decks but stops at either speaker', t => {
  const world = setup(t)
  openParty()
  const ray = x => cameraBoomFraction({ x, y: 1.75, z: z - 2.6 }, { x, y: 1.75, z: z + .6 }, world.query(x, z, 3))
  assert.equal(ray(x), 1)
  for (const side of [-1, 1]) assert.ok(ray(x + side * 1.96) < 1)
  endParty(false)
  for (const side of [-1, 1]) assert.equal(ray(x + side * 1.96), 1)
})
