import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { impactDust, drawParticles } from '../engine/impact-particles.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { data, state, bus } = await import('../engine/state.js')
const { CollisionWorld, stepVehicle, moveCircle } = await import('../engine/physics.js')
const { enterVehicle, player, spawnVehicle, updatePlayer } = await import('../game/player.js')
const { feelState, resetFeel, updateFeel } = await import('../game/feel.js')
for (const key of ['vehicles', 'npcs', 'world', 'blocks', 'props']) {
  data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}

const coast = { steer: 0, throttle: 0, brake: 0, handbrake: false }
const coupe = data.vehicles.archetypes['coupe-sport']

test('a 64 mph wall strike rebounds through the north or south, then releases the wall', () => {
  for (const sign of [-1, 1]) {
    const wall = { type: 'box', x: 0, z: 3, hx: 12, hz: .1, tag: 'facade' }
    const road = new CollisionWorld()
    road.add(wall)
    const v = { kind: 'car', speed: 28.61, yaw: sign > 0 ? 0 : Math.PI, angularVel: 0, lateral: 0, x: 0, z: sign > 0 ? 0 : 6, mesh: { userData: coupe.silhouette } }
    for (let i = 0; i < 5 && !v.lastImpact; i++) stepVehicle(v, coupe.handling, coast, 1/60, road)
    assert.equal(v.lastCollider, wall)
    assert.ok(v.lastImpact > 27 && Math.abs(v.speed) < .001)
    assert.equal(v.lastNormalZ, -sign)
    const start = v.z
    stepVehicle(v, coupe.handling, coast, 1/60, road)
    assert.ok(v.speed < -3 && v.speed >= -5.5 && v.recoil === 0)
    for (let i = 0; i < 9; i++) stepVehicle(v, coupe.handling, coast, 1/60, road)
    assert.ok((start - v.z) * sign > .3)
    assert.equal(v.lastCollider, null)
    assert.equal(v.lastImpact, 0)
  }
})

test('a pole touched early in a sweep stays identifiable after the circle slides clear', () => {
  const road = new CollisionWorld()
  const pole = { type: 'circle', x: .35, z: 1, r: .1, tag: 'traffic-light' }
  road.add(pole)
  const contact = moveCircle(road, 0, 0, 0, 3, .4)
  assert.equal(contact.collider, pole)
  assert.ok(contact.z > 2.5 && contact.normalX < 0)
})

test('a driven car sways a pole, and only the hydrant adds a spray sound', () => {
  const scene = new THREE.Scene()
  player.group = new THREE.Group()
  scene.add(player.group)
  const atlas = { uv: () => [0,0,1,1], uvAt: (_,u,v) => [u,v] }
  const v = spawnVehicle(scene, { actor: new THREE.MeshBasicMaterial() }, atlas, 'coupe-sport', 0, 0, 0, 'strike')
  enterVehicle(v)
  const sounds = []
  const off = bus.on('sfx', s => sounds.push(s))
  try {
    for (const tag of ['streetlight-heritage', 'hydrant']) {
      resetFeel()
      const road = new CollisionWorld()
      const prop = { type: 'circle', x: 0, z: (v.collisionRadius || 1.7) + .3, r: .2, tag }
      road.add(prop)
      Object.assign(v, { x: 0, z: 0, speed: 25, yaw: 0 })
      state.time += 1
      updatePlayer(1/60, { ...coast, move: { x: 0, y: 0 } }, road)
      assert.equal(feelState.lastPropEvent?.collider, prop)
      if (tag === 'hydrant') {
        assert.equal(feelState.wobbles.length, 0)
        assert.ok(sounds.includes('bump-thud') && sounds.includes('hydrant-spray'))
      } else {
        assert.deepEqual(sounds, ['pole-tonk'])
        const swing = feelState.wobbles[0]
        updateFeel(.17)
        const degrees = swing.angle * 180 / Math.PI
        assert.ok(swing.dirZ > 0 && degrees > 12 && degrees <= 14.01)
        updateFeel(8)
        assert.equal(feelState.wobbles.length, 0)
      }
    }
  } finally { off() }
})

test('impact bursts use one bounded batch and disappear on expiry or a quality change', () => {
  const scene = new THREE.Scene()
  const v = { x: 1, z: 2, lastImpact: 26, lastNormalX: 1, lastNormalZ: 0 }
  impactDust(v)
  drawParticles(scene, .02, 'performance', true)
  assert.equal(scene.children.length, 0)
  for (let i = 0; i < 5; i++) impactDust(v)
  drawParticles(scene, .5, 'balanced', true)
  const [batch] = scene.children
  assert.equal(batch.count, 64)
  drawParticles(scene, .5, 'balanced', true)
  assert.equal(batch.visible, false)
  impactDust({ ...v, lastCollider: { type: 'circle', x: 1, z: 2, tag: 'hydrant' } })
  drawParticles(scene, .1, 'high', true)
  assert.equal(batch.count, 28)
  drawParticles(scene, .1, 'high', false)
  assert.equal(batch.visible, false)
  assert.equal(scene.children.length, 1)
})
