import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { parkColliders } from '../game/park-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { data, state } = await import('../engine/state.js')
const { buildSkateRails } = await import('../gen/skate-park.js')
const { CollisionWorld, moveCircle } = await import('../engine/physics.js')
const { player, enterVehicle, exitVehicle, teleportPlayer, updatePlayer } = await import('../game/player.js')
const { initLife } = await import('../game/life.js')
for (const name of ['world', 'life', 'vehicles']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const { board, ground } = data.world.skatePark
const collision = new CollisionWorld()
collision.addAll(parkColliders())
// Only the lettering needs a canvas. Use the actual ramps, rails and colliders.
globalThis.document = {
  createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }),
  getElementById: () => null,
  querySelector: () => null,
}
const scene = new THREE.Scene()
buildSkateRails(scene, {}, { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }, {}, collision, data.world.skatePark)
player.group = new THREE.Group()
initLife()

test('the board is a clear walk from the tennis and soccer entrances', () => {
  for (const x of [-350, -310]) {
    const walk = moveCircle(collision, x, -408, board.x - x, board.z + 408, .55)
    assert.equal(walk.hit, false, 'blocked from entrance at ' + x)
    assert.ok(Math.hypot(board.x - walk.x, board.z - walk.z) < .01)
  }
})

test('the waterfront sign leaves headroom on the first push', () => {
  const sign = new THREE.Box3().setFromObject(scene.getObjectByName('skate-line-sign'))
  const path = new THREE.Box3(
    new THREE.Vector3(board.x - .45, ground.height, board.z - 4),
    new THREE.Vector3(board.x + .45, ground.height + 2, board.z),
  )
  assert.equal(sign.intersectsBox(path), false)
})

function ride(flipFrame = -1) {
  teleportPlayer(board.x, board.z)
  const v = {
    ...data.vehicles.archetypes.skateboard, archetypeId: 'skateboard', ...board, y: ground.height,
    mesh: new THREE.Group(), speed: 0, lateral: 0, angularVel: 0,
  }
  const score = player.trickScore
  let outbound = false, returned = false, launched = false
  assert.ok(enterVehicle(v))
  try {
    for (let frame = 0; frame < 900; frame++) {
      state.time += 1 / 60
      state.frame++
      updatePlayer(1 / 60, {
        move: { x: 0, y: 1 }, throttle: 1, brake: 0, board: { flip: frame === flipFrame },
      }, collision)
      assert.equal(player.vehicle, v)
      assert.ok(!player.skateLanding?.bail, 'wipeout on frame ' + frame)
      if (player.trick?.ramp && v.y > ground.height + 1.5) launched = true
      if (player.grind?.rail.id === 'waterfront-flatbar' && player.grind.distance > 2) {
        if (launched) returned = true
        else outbound = true
      }
      if (v.z > -405) break
    }
    assert.ok(launched, 'launch from the quarter')
    assert.ok(returned, 'catch the flatbar on the way back')
    assert.ok(v.z > -405 && v.speed > 0, 'roll out through the gate')
    assert.ok(player.trickScore > score, 'bank the line before reaching the street')
    return { outbound, points: player.trickScore - score }
  } finally {
    exitVehicle()
  }
}

test('holding forward from the parked board lands a rail and rolls out clear of the bench', () => {
  ride()
})

test('a flip on the approach links both directions of the rail for a bigger score', () => {
  const line = ride(70)
  assert.ok(line.outbound)
  assert.ok(line.points > ride().points)
})
