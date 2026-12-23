import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '?hour=12' }
globalThis.window = new EventTarget()
globalThis.matchMedia = () => ({ matches: false })
globalThis.screen = { width: 1280, height: 720 }
const paper = new Proxy({}, { get: () => () => {}, set: () => true })
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) }

const { OPEN, SHUT, SWAP_AT, blockAt, distanceTo, maySwap, sameBlock } = await import('../game/odettes-core.js')
const { initOdettes, odettesSnapshot, stepOdettes } = await import('../game/odettes.js')
const { actorCollisionBodies } = await import('../engine/actor-collisions.js')
const { CollisionWorld, moveCircle } = await import('../engine/physics.js')
const { bus, data, query, state } = await import('../engine/state.js')
for (const key of ['npcs', 'world', 'blocks', 'vehicles']) data[key] = JSON.parse(readFileSync(new URL(`../data/${key}.json`, import.meta.url)))
const { yard } = data.world.landmarks.find(({ id }) => id === 'odettes').frontage

test('open from six to seven by the clock, and Crate Dig is the only job that changes it', () => {
  const hours = Array.from({ length: 24 }, (_, hour) => blockAt(hour).when)
  assert.deepEqual(hours.map((when, hour) => when === 'day' ? hour : null).filter(hour => hour !== null), Array.from({ length: SHUT - OPEN }, (_, i) => OPEN + i))
  assert.deepEqual([OPEN, SHUT], [6, 19])
  assert.equal(blockAt(12, ['deal-clock', 'set-time', 'blackout']).repainted, false)
  assert.equal(blockAt(2, ['deal-clock', 'crate-dig']).repainted, true)
  assert.ok(sameBlock(blockAt(7, ['crate-dig']), blockAt(18, ['crate-dig'])))
  assert.ok(!sameBlock(null, blockAt(7)) && !sameBlock(blockAt(7), blockAt(20)) && !sameBlock(blockAt(7), blockAt(7, ['crate-dig'])))
})

test('nothing on the street changes in front of you', () => {
  const box = { minX: -10, maxX: 10, minZ: -5, maxZ: 5 }
  assert.equal(distanceTo(box, { x: 3, z: 1 }), 0)
  assert.equal(distanceTo(box, { x: 13, z: 9 }), 5)
  assert.equal(maySwap({ distance: SWAP_AT - 1 }), false)
  assert.equal(maySwap({ distance: SWAP_AT + 1 }), true)
  assert.equal(maySwap({ distance: 0, indoors: true }), true)
  assert.equal(maySwap({ distance: 0, fresh: true }), true)
})

function street(hour, done = []) {
  const scene = new THREE.Scene(), root = new THREE.Group()
  scene.add(root)
  query.hour = hour
  state.interior = null
  Object.assign(state.player, { x: -46, z: 96, y: 0 })
  const completed = [...done]
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const materials = { opaque: new THREE.MeshBasicMaterial(), actor: new THREE.MeshBasicMaterial() }
  initOdettes({ scene, root, atlas, materials, small: true, completed: () => completed })
  return { scene, root, completed, wait: (steps = 30) => { for (let i = 0; i < steps; i++) stepOdettes() } }
}

test('evening waits until you have left, and the truck goes home with the light', () => {
  const { scene, root, wait } = street(12)
  wait()
  assert.deepEqual(odettesSnapshot(), { when: 'day', repainted: false, truck: true, meshes: ['bedford-paint', 'bedford-day'] })
  const noon = root.getObjectByName('bedford-day')
  let dropped = 0
  noon.geometry.addEventListener('dispose', () => dropped++)
  query.hour = 21
  wait(120)
  assert.equal(odettesSnapshot().when, 'day', 'you are standing in the yard')
  state.player.x = 60
  wait()
  assert.deepEqual(odettesSnapshot(), { when: 'night', repainted: false, truck: false, meshes: ['bedford-paint', 'bedford-night'] })
  assert.equal(dropped, 1)
  assert.equal(root.children.length, 2)
  assert.equal(scene.children.length, 1, 'no truck left behind')
  // And morning, from behind B-Side's door.
  state.player.x = -46
  query.hour = 7
  wait()
  assert.equal(odettesSnapshot().when, 'night')
  state.interior = { id: 'b-side' }
  wait()
  assert.equal(odettesSnapshot().when, 'day')
  assert.ok(odettesSnapshot().truck)
})

test('the sign is fresh on the way out of Crate Dig, after a reload, and faded in an older save', () => {
  const played = street(21)
  played.wait()
  assert.equal(odettesSnapshot().repainted, false)
  played.completed.push('crate-dig')
  played.wait()
  assert.equal(odettesSnapshot().repainted, false, 'the wall does not change while you look at it')
  state.interior = { id: 'b-side' }
  played.wait()
  state.interior = null
  assert.equal(odettesSnapshot().repainted, true)
  // The same save, a new page.
  const again = street(21, ['deal-clock', 'crate-dig'])
  assert.equal(odettesSnapshot().repainted, true, 'before the first frame')
  // An older one, loaded while standing in front of it.
  again.completed.length = 0
  bus.emit('save-loaded', { slot: 'manual-1' })
  again.wait(1)
  assert.equal(odettesSnapshot().repainted, false)
})

test('the parked truck keeps people out of itself and leaves the walk, the pallet and the yard open', () => {
  const { scene, wait } = street(12)
  wait()
  const bodies = actorCollisionBodies(scene.children, yard.truck.x, yard.truck.z, null, 12)
  assert.equal(bodies.length, 1)
  assert.equal(bodies[0].tag, 'vehicle')
  const collision = new CollisionWorld()
  collision.addAll([{ ...bodies[0], height: 3 }, { type: 'box', ...yard.pallet, height: 0.9 }])
  const clear = (x, z, dx, dz) => assert.equal(moveCircle(collision, x, z, dx, dz, 0.45).hit, false, `${x}, ${z}`)
  clear(-20, 95.4, -60, 0)
  // Around the tail, where the crates come off.
  clear(yard.pallet.x, 91.5, 0, -1.6)
  assert.equal(moveCircle(collision, yard.truck.x, 95, 0, -6, 0.45).hit, true)
  // The whole truck is on the apron, behind the sidewalk and in front of the loading door.
  const { hx, hz } = bodies[0], { apron } = yard
  assert.ok(yard.truck.x - hz > apron.x - apron.w / 2 && yard.truck.x + hz < apron.x + apron.w / 2, 'length')
  assert.ok(yard.truck.z - hx > apron.z - apron.d / 2 && yard.truck.z + hx < apron.z + apron.d / 2, 'width')
})
