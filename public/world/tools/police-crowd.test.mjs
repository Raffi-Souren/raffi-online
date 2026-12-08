import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

import { POLICE_THREAT, policeThreatReach, nearestPoliceThreat } from '../game/pursuit-core.js'
import { MAKE_ROOM, roomFrom, stepAside } from '../game/npc-navigation.js'

const unit = (fields) => ({ active: true, leaving: false, kind: 'vehicle', x: 0, z: 0, yaw: 0, speed: 0, ...fields })
const openGround = (_from, to) => ({ x: to.x, z: to.z })

test('who people make room for: officers and stopped cars in full, a passing car only up close, never a drone', () => {
  assert.equal(policeThreatReach('foot', 3.5, 7), 7)
  assert.equal(policeThreatReach('vehicle', 0, 7), 7, 'pulled up')
  assert.equal(policeThreatReach('vehicle', POLICE_THREAT.crawl, 7), 7, 'crawling')
  assert.equal(policeThreatReach('vehicle', 20, 7), POLICE_THREAT.passing, 'driving past')
  assert.equal(policeThreatReach('vehicle', -20, 7), POLICE_THREAT.passing, 'reversing counts by speed')
  const slowing = policeThreatReach('vehicle', (POLICE_THREAT.crawl + POLICE_THREAT.cruise) / 2, 7)
  assert.ok(slowing > POLICE_THREAT.passing && slowing < 7, 'a car slowing down eases in: ' + slowing)
  assert.equal(policeThreatReach('vehicle', 20, 2), 2, 'never more than their own radius')
  assert.equal(policeThreatReach('drone', 0, 7), 0)
})

test('the nearest unit still chasing is the threat; units heading off, put away or overhead are not', () => {
  const units = [
    unit({ kind: 'drone', x: 0.5, z: 0 }),
    unit({ x: 3, z: 0, leaving: true }),
    unit({ x: 2, z: 0, active: false }),
    unit({ kind: 'foot', x: 0, z: 5, yaw: 1.2, speed: 3.5 }),
    unit({ x: 4, z: 0, yaw: 0.3 }),
  ]
  const near = nearestPoliceThreat(units, 0, 0, 7)
  assert.equal(near.kind, 'vehicle')
  assert.deepEqual({ x: near.x, z: near.z, yaw: near.yaw, speed: near.speed, distance: near.distance, reach: near.reach }, { x: 4, z: 0, yaw: 0.3, speed: 0, distance: 4, reach: 7 })
  assert.equal(nearestPoliceThreat(units, 0, 0, 3.9), null, 'outside everyone\'s reach')
  assert.equal(nearestPoliceThreat([unit({ x: 5, z: 0, speed: 18 })], 0, 0, 7), null, 'a car driving past five metres off')
  assert.equal(nearestPoliceThreat([unit({ x: 2.5, z: 0, speed: 18 })], 0, 0, 7)?.reach, POLICE_THREAT.passing, 'one brushing the kerb')
  assert.equal(nearestPoliceThreat([], 0, 0, 7), null)
})

test('making room: straight away from a unit standing still, out of the path of one on the move', () => {
  const parked = { x: 0, z: 0, yaw: 0, speed: 0, reach: 7 }
  const back = stepAside({ x: 3, z: 4 }, parked, openGround)
  assert.ok(Math.abs(Math.hypot(back.x, back.z) - (7 + MAKE_ROOM.margin)) < 1e-9, 'just past its reach')
  assert.ok(Math.abs(Math.atan2(back.z, back.x) - Math.atan2(4, 3)) < 1e-9, 'straight away from it')
  assert.equal(roomFrom(back, parked).clear >= roomFrom(back, parked).want - 1e-9, true)

  // Heading +z (yaw 0) at walking pace; someone ahead of it, a metre off its line to -x.
  const officer = { x: 0, z: 0, yaw: 0, speed: 3.5, reach: 7 }
  const aside = stepAside({ x: -1, z: 4 }, officer, openGround)
  assert.ok(Math.abs(aside.z - 4) < 1e-9, 'square to its path, not on ahead of it')
  assert.ok(Math.abs(aside.x + MAKE_ROOM.path) < 1e-9, 'on the side they were already on, path-width clear: ' + JSON.stringify(aside))
  assert.equal(roomFrom({ x: -4, z: 9 }, officer).clear >= MAKE_ROOM.path, true, 'already clear of the path: nothing to do')
})

test('making room against a wall turns along it, and never back toward the unit', () => {
  // A facade at z = -1: the way straight back from a car at z = +2 is shut.
  const wall = (from, to) => ({ x: to.x, z: Math.max(-1, to.z) })
  const car = { x: 0, z: 2, yaw: Math.PI / 2, speed: 0, reach: 7 }
  const goal = stepAside({ x: 0, z: 0 }, car, wall)
  assert.ok(goal.z >= -1, 'never inside the wall')
  assert.ok(Math.abs(goal.x) > 2, 'slides along it: ' + JSON.stringify(goal))
  assert.ok(Math.hypot(goal.x - car.x, goal.z - car.z) > 2, 'further from the car than they were')
  // Boxed in all round: they stay where they are rather than walk at it.
  const stuck = stepAside({ x: 0, z: 0 }, car, (from) => ({ x: from.x, z: from.z }))
  assert.deepEqual(stuck, { x: 0, z: 0 })
})

globalThis.location ??= { search: '' }; globalThis.matchMedia ??= () => ({ matches: false }); globalThis.window ??= { devicePixelRatio: 1 }; globalThis.screen ??= { width: 1280, height: 720 }

test('a patrol car pulled up on Willow: the people beside it step back and watch, the rest of the block carries on', async () => {
  const { state, data } = await import('../engine/state.js')
  const { CollisionWorld } = await import('../engine/physics.js')
  const { buildLandmarks } = await import('../gen/world.js')
  const { initNpcSim, updateNpcSim, npcActivitySnapshot, disposeNpcSim } = await import('../game/npc-sim.js')
  for (const key of ['world', 'npcs', 'blocks', 'props']) data[key] = JSON.parse(fs.readFileSync(new URL(`../data/${key}.json`, import.meta.url), 'utf8'))
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_r, u, v) => [u, v] }, materials = { actor: new THREE.MeshBasicMaterial() }
  const noop = { quad() {}, box() {}, plane() {}, billboard() {}, cylinder() {}, cone() {}, sphere() {}, wedge() {} }, set = { opaque: noop, emissive: noop, alpha: noop }
  const scene = new THREE.Scene(), collision = new CollisionWorld()
  for (const d of data.world.districts) collision.addAll(buildLandmarks(set, atlas, data.props, data.world, d.id))
  Object.assign(state.player, { x: 0, z: -380 }); state.mode = 'foot'; state.interior = null
  initNpcSim({ scene, materials, atlas, collision, seed: 'FIXED' })
  try {
    const step = (seconds, threatNear) => { for (let i = 0; i < seconds * 60; i++) updateNpcSim(1 / 60, { hour: 14, threatNear }) }
    step(6)
    const block = (p) => p.x > -480 && p.x < -395 && p.z > -160 && p.z < -132
    const before = new Map(npcActivitySnapshot().filter(block).map((p) => [p.id, p]))
    // A patrol car, its body as a scene object like the real one, pulled up at the kerb beside the most people.
    const people = [...before.values()].filter((p) => p.z < -150)
    const spot = people.reduce((best, p) => {
      const count = people.filter((o) => Math.abs(o.x - p.x) < 6).length
      return count > best.count ? { count, x: p.x } : best
    }, { count: 0, x: -436 })
    const car = unit({ x: spot.x, z: -148.6, yaw: Math.PI / 2 })
    const body = new THREE.Object3D(); body.userData = { width: 1.9, length: 4.6 }; body.position.set(car.x, 0, car.z); body.rotation.y = car.yaw; scene.add(body)
    const units = [car]
    const threatNear = (x, z, r) => nearestPoliceThreat(units, x, z, r)
    const near = (p) => Math.hypot(p.x - car.x, p.z - car.z)
    // Inside everyone's flee radius (a suit's is the smallest on Willow, 6 m).
    const startedNear = [...before.values()].filter((p) => near(p) < 5.5).map((p) => p.id)
    assert.ok(startedNear.length >= 1, 'someone was beside the car: ' + JSON.stringify([...before.values()].map((p) => [p.id, near(p).toFixed(1)])))

    let reacted = new Set(), furthest = 0
    for (let k = 0; k < 8 * 4; k++) {
      step(0.25, threatNear)
      for (const p of npcActivitySnapshot().filter((p) => before.has(p.id))) {
        if (p.target === 'police') {
          reacted.add(p.id)
          furthest = Math.max(furthest, Math.hypot(p.x - before.get(p.id).x, p.z - before.get(p.id).z))
        }
      }
    }
    const during = new Map(npcActivitySnapshot().map((p) => [p.id, p]))
    for (const id of startedNear) {
      const p = during.get(id)
      assert.equal(p.target, 'police', id + ' never made room: ' + JSON.stringify(p))
      assert.equal(p.verb, 'idle', id + ' still on the move 8 s on: ' + JSON.stringify(p))
      assert.ok(near(p) > near(before.get(id)) + 0.5, id + ' did not step back: ' + near(before.get(id)).toFixed(2) + ' → ' + near(p).toFixed(2))
      assert.ok(near(p) > 6, id + ' is still beside the car: ' + near(p).toFixed(2))
    }
    assert.ok(furthest < 10, 'a few metres, not off down the block: ' + furthest.toFixed(2))
    for (const id of reacted) assert.ok(near(during.get(id)) < 7 * 1.5 + 2, id + ' kept going: ' + near(during.get(id)).toFixed(2))
    const layout = JSON.stringify([...before.values()].map((p) => [p.id, near(p).toFixed(1), reacted.has(p.id)]))
    const farSide = [...before.values()].filter((p) => p.z > -142)
    assert.ok(farSide.length >= 1 && farSide.every((p) => !reacted.has(p.id)), 'the far sidewalk carries on: ' + layout)
    assert.ok([...before.values()].filter((p) => !reacted.has(p.id)).length >= 3, 'the rest of the block carries on: ' + layout)

    // Gone: back to their day at once.
    units.length = 0; scene.remove(body)
    step(2, threatNear)
    const after = new Map(npcActivitySnapshot().map((p) => [p.id, p]))
    for (const id of reacted) assert.notEqual(after.get(id).target, 'police', id + ' still watching an empty street')
  } finally {
    disposeNpcSim()
  }
})
