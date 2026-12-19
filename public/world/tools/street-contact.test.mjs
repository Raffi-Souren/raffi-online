import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { canRunOver, carHitsPeople, carSidestep, overlapsCar, planCarHit, planCarNudge, sweptCarContact } from '../game/car-hit-core.js'
import { createRenderPoses } from '../engine/render-poses.js'
import { KNOCKDOWN, knockdownPose } from '../game/knockdown-core.js'

const car = { x: 0, z: 0, yaw: 0, halfWidth: 1, halfLength: 2 }

test('sweep catches a clipped bumper between steps, but not a near miss around the corner', () => {
  const ped = { x: 1.2, z: 3, r: .4 }
  const end = { ...car, z: 6 }
  assert.equal(overlapsCar(car, ped), false)
  assert.equal(overlapsCar(end, ped), false)
  assert.equal(sweptCarContact(car, end, ped), true)
  assert.equal(sweptCarContact(car, end, { ...ped, x: 1.41 }), false)
  const corner = { x: 1.32, z: 2.32, r: .4 }
  assert.equal(overlapsCar(car, corner), false)
  assert.equal(sweptCarContact(car, { ...car, z: .04 }, corner), false)
  assert.equal(sweptCarContact(car, { ...car, z: .1 }, corner), true)
  assert.equal(sweptCarContact(car, { ...car, yaw: .15 }, { x: 1.5, z: 1.85, r: .4 }), true)
})

test('an existing bumper contact must be closing, including in reverse', () => {
  const ped = { x: 0, z: -2.38, r: .4 }
  assert.equal(sweptCarContact(car, car, ped), false)
  assert.equal(sweptCarContact(car, { ...car, z: .3 }, ped), false)
  assert.equal(sweptCarContact(car, { ...car, x: .3 }, ped), false)
  assert.equal(sweptCarContact(car, { ...car, z: -.2 }, ped), true)
})

test('sideways momentum drives the impact and the shoulder roll ends on the landing beat', () => {
  const ped = { x: -1.3, z: .2, r: .4 }
  assert.equal(carHitsPeople(0, -3), false)
  assert.equal(carHitsPeople(0, -10), true)
  const hit = planCarHit({ ...car, speed: 0, lateral: -10 }, ped, 0)
  assert.ok(hit.bump.dirX < 0 && hit.bump.dirZ > 0)
  const low = planCarHit({ ...car, speed: 4 }, ped, 0)
  const high = planCarHit({ ...car, speed: 60 }, ped, 0)
  assert.ok(low.lift < hit.lift && hit.lift < high.lift && high.lift <= .65)
  const air = knockdownPose({ start: 0, lift: hit.lift }, KNOCKDOWN.land / 2)
  assert.equal(air.lift, hit.lift)
  assert.ok(air.roll > 0)
  assert.deepEqual(knockdownPose({ start: 0, lift: hit.lift }, KNOCKDOWN.land), knockdownPose({ start: 0 }, KNOCKDOWN.land))
})

test('only foot patrols and eligible pedestrians have a controller to recover from a hit', () => {
  const pedestrian = { npcId: 'npc-3', rig: 'biped' }
  assert.equal(canRunOver(pedestrian), true)
  assert.equal(canRunOver({ rig: 'biped', patrolOfficer: true }), true)
  for (const protectedActor of [{ storyCharacter: true }, { conversationCharacter: true }, { rig: 'quadruped' }, { scrap: { ended: false } }, { npcId: 'host' }]) {
    assert.equal(canRunOver({ ...pedestrian, ...protectedActor }), false)
  }
})

globalThis.location ??= { search: '' }
globalThis.matchMedia ??= () => ({ matches: false })
globalThis.window ??= { devicePixelRatio: 1 }
globalThis.screen ??= { width: 1280, height: 720 }
const { data, state, bus } = await import('../engine/state.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { initNpcSim, updateNpcSim, npcActivitySnapshot, resetNpcToStart, disposeNpcSim } = await import('../game/npc-sim.js')
const { player, spawnVehicle, enterVehicle, updatePlayer } = await import('../game/player.js')
const { createActorBatcher } = await import('../engine/actor-batching.js')

for (const key of ['vehicles', 'npcs', 'world', 'blocks']) {
  data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}

test('a driven car clears a simulated resident once, the resident visibly falls, rises and runs', () => {
  const activity = data.npcs.neighborhoodActivities.find((a) => a.id === 'record-friends-a')
  data.npcs.neighborhoodActivities = [activity]
  data.npcs.population.poolSize = 1
  const scene = new THREE.Scene()
  const materials = { actor: new THREE.MeshBasicMaterial() }
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const collision = new CollisionWorld()
  initNpcSim({ scene, materials, atlas, collision, seed: 'street-contact' })
  const resident = scene.children.find((c) => c.userData.npcId === 'npc-0')
  const { x, z } = resident.position
  player.group = new THREE.Group()
  scene.add(player.group)
  const vehicle = spawnVehicle(scene, materials, atlas, 'grand-tourer', x, z - 3, 0, 'street-car')
  enterVehicle(vehicle)
  vehicle.speed = 15
  const impacts = []
  bus.on('knockdown', (event) => impacts.push(event))
  const dt = 1 / 60
  const input = { move: { x: 0, y: 0 }, throttle: 0, brake: 0, handbrake: false }
  function run(frames) {
    for (let i = 0; i < frames; i++) {
      state.time += dt
      updatePlayer(dt, input, collision)
      updateNpcSim(dt)
    }
    return npcActivitySnapshot()[0]
  }
  assert.equal(run(4).verb, 'down')
  assert.ok(resident.userData.knockdown.pose.lift > 0)
  assert.ok(Math.abs(resident.position.x - x) < 1, 'the bumper should not push the body to its edge in a single frame')
  const down = run(60)
  assert.equal(impacts.length, 1)
  assert.ok(impacts[0].heat > 0 && impacts[0].by === 'car')
  assert.ok(vehicle.z > down.z + 4)
  assert.ok(Math.abs(down.x - x) > 2)
  assert.equal(resident.userData.knockdown.pose.phase, 'down')
  const batcher = createActorBatcher(scene)
  batcher.update()
  const batch = scene.children.find((c) => c.isInstancedMesh && c.count && c.name.includes('ped:'))
  const transform = new THREE.Matrix4()
  batch.getMatrixAt(0, transform)
  assert.ok(Math.abs(transform.elements[5]) < .15, 'the distant/streaming model should lie flat')
  assert.equal(run(80).verb, 'down')
  assert.equal(resident.userData.knockdown.pose.phase, 'rise')
  const recovered = run(105)
  assert.equal(recovered.verb, 'flee')
  assert.ok(recovered.speed > 1)
  assert.equal(resident.userData.knockdown, undefined)
  batcher.update()
  batch.getMatrixAt(0, transform)
  assert.equal(transform.elements[5], 1)
  assert.equal(impacts.length, 1)
  resident.userData.knockdown = { start: state.time }
  resetNpcToStart()
  assert.equal(resident.userData.knockdown, undefined)
  batcher.dispose()
  disposeNpcSim()
})

test('the patrol at the driver window cannot move a parked car', async () => {
  const { makeOfficer, disposeOfficer } = await import('../engine/patrol-officer.js')
  const scene = new THREE.Scene()
  player.group = new THREE.Group()
  scene.add(player.group)
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const vehicle = spawnVehicle(scene, { actor: new THREE.MeshBasicMaterial() }, atlas, 'grand-tourer', 0, 0, 0, 'window')
  enterVehicle(vehicle)
  const officer = makeOfficer()
  officer.position.set(vehicle.mesh.userData.width / 2 + .42, 0, .3)
  scene.add(officer)
  const collision = new CollisionWorld()
  const input = { move: { x: 0, y: 0 }, throttle: 0, brake: 0, handbrake: false }
  for (let i = 0; i < 132; i++) updatePlayer(1 / 60, input, collision)
  assert.ok(Math.hypot(vehicle.x, vehicle.z) < .01)
  disposeOfficer(officer)
})

test('the procedural patrol is built from the recorded local sources', async () => {
  const { createHash } = await import('node:crypto')
  const manifest = JSON.parse(readFileSync(new URL('../assets/manifests/foot-patrol.json', import.meta.url)))
  assert.deepEqual(manifest.sources.map(source => source.path), ['engine/patrol-officer.js', 'game/officer-pose-core.js'])
  for (const source of manifest.sources) {
    const bytes = readFileSync(new URL('../' + source.path, import.meta.url))
    assert.equal(bytes.length, source.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256)
  }
})

test('a nudge clears the nearest side equally in forward and reverse, with a lighter touch than a tumble', () => {
  for (const direction of [-1, 1]) {
    for (const lateral of [-.8, 0, .8]) {
      const ped = { x: 2.4 * direction, z: lateral, r: .4 }
      const nudge = planCarNudge({ ...car, yaw: Math.PI / 2 }, ped, 2)
      assert.ok(Math.abs(nudge.dirX) < 1e-8)
      assert.ok(Math.abs(lateral + nudge.distance * nudge.dirZ) > car.halfWidth + ped.r)
      assert.ok(nudge.playerSlow > 0 && nudge.playerSlow < .1)
      assert.ok(nudge.startleUntil > nudge.start + nudge.duration)
    }
  }
})

test('an actor already inside the bumper reacts only when the car moves into them', () => {
  const nose = { x: 0, z: 1.9, r: .4 }
  const door = { x: .98, z: .3, r: .4 }
  assert.equal(sweptCarContact(car, car, nose), false)
  assert.equal(sweptCarContact(car, { ...car, z: -.1 }, nose), false)
  assert.equal(sweptCarContact(car, { ...car, z: .1 }, nose), true)
  assert.equal(sweptCarContact(car, { ...car, z: .1 }, door), false)
  assert.equal(sweptCarContact(car, { ...car, x: .1 }, door), true)
})

test('a host steps out of the path and eases back even if the car slides across the original spot', () => {
  const dt = 1 / 60
  const host = { x: .03, z: 0, r: .4 }
  assert.equal(carSidestep({ ...car, z: -6 }, host, null, dt), null)
  const first = carSidestep({ ...car, z: -3 }, host, null, dt)
  const near = carSidestep({ ...car, x: .1 }, host, first, dt)
  assert.ok(first.x > 0 && first.x < near.x && near.x > 1.4)
  let step = near
  for (let frame = 0; frame < 60 && step; frame++) {
    const previous = step
    step = carSidestep({ ...car, x: 2 }, host, previous, dt)
    assert.ok(Math.abs((step?.x || 0) - previous.x) < .07)
  }
  assert.equal(step, null)
})

function bumperFixture({ model = 'sedan', damage = .65, gap = .02, reverse = false, door = false } = {}) {
  const scene = new THREE.Scene()
  const materials = { actor: new THREE.MeshBasicMaterial() }
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const collision = new CollisionWorld()
  data.npcs.neighborhoodActivities = [data.npcs.neighborhoodActivities.find(a => a.id === 'record-friends-a')]
  data.npcs.population.poolSize = 1
  initNpcSim({ scene, materials, atlas, collision, seed: 'street-contact' })
  const resident = scene.children.find(c => c.userData.npcId === 'npc-0')
  const { x, z } = resident.position
  player.group = new THREE.Group()
  scene.add(player.group)
  const v = spawnVehicle(scene, materials, atlas, model, x, z, 0, 'bumper')
  const halfWidth = v.mesh.userData.width * v.mesh.scale.x / 2
  const halfLength = v.mesh.userData.length * v.mesh.scale.z / 2
  v.x -= door ? halfWidth + .4 + gap : 0
  v.z -= door ? .3 : (halfLength + .4 + gap) * (reverse ? -1 : 1)
  v.mesh.position.set(v.x, 0, v.z)
  v.damage = damage
  enterVehicle(v)
  const input = { move: { x: 0, y: 0 }, throttle: reverse ? 0 : 1, brake: reverse ? 1 : 0, handbrake: false }
  function tick(dt) {
    state.time += dt
    updatePlayer(dt, input, collision)
    updateNpcSim(dt)
  }
  return { resident, v, scene, tick, x, z, halfWidth, halfLength }
}

test('from rest a smoking car nudges a resident once and clears them, in both directions at 30/60/120 Hz', () => {
  for (const hz of [30, 60, 120]) for (const reverse of [false, true]) {
    const { resident, v, x, z, tick, halfWidth, halfLength } = bumperFixture({ reverse })
    const nudges = new Set()
    for (let frame = 1; frame <= hz * 3; frame++) {
      tick(1 / hz)
      if (resident.userData.bump) nudges.add(resident.userData.bump)
      assert.ok(!resident.userData.knockdown)
      if (frame === hz / 2) assert.ok(Math.abs(resident.position.x - x) > halfWidth + .4)
    }
    assert.equal(nudges.size, 1)
    assert.equal([...nudges][0].name, 'car-nudge')
    assert.ok((v.z - z) * (reverse ? -1 : 1) > halfLength + 4)
    assert.equal(v.damage, .65)
    disposeNpcSim()
  }
})

test('accelerating through the threshold during the same nudge cannot add a second hit', () => {
  const { resident, v, tick } = bumperFixture({ model: 'grand-tourer', damage: 0, gap: .25 })
  let nudged = false
  for (let i = 0; i < 90; i++) {
    tick(1 / 60)
    nudged ||= resident.userData.bump?.name === 'car-nudge'
    assert.ok(!resident.userData.knockdown)
  }
  assert.ok(nudged && v.speed > 10)
  disposeNpcSim()
})

test('a resident just outside the door does not move the car sideways or take a hit', () => {
  const { resident, v, tick } = bumperFixture({ door: true })
  const start = v.x
  for (let i = 0; i < 90; i++) {
    tick(1 / 60)
    assert.equal(v.x, start)
    assert.ok(!resident.userData.knockdown && !resident.userData.bump)
  }
  disposeNpcSim()
})

test('a named host gives way visually while their interaction point stays fixed', () => {
  const scene = new THREE.Scene()
  player.group = new THREE.Group()
  const host = new THREE.Group()
  host.userData = { rig: 'biped', npcId: 'race:tess', conversationCharacter: true }
  host.position.set(0, 0, 3)
  scene.add(player.group, host)
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const v = spawnVehicle(scene, { actor: new THREE.MeshBasicMaterial() }, atlas, 'sedan', 0, 0, 0, 'host')
  enterVehicle(v)
  const collision = new CollisionWorld()
  const poses = createRenderPoses()
  const origin = host.position.clone()
  let cleared = false
  for (let frame = 0; frame < 150; frame++) {
    poses.capture(scene)
    state.time += 1 / 60
    updatePlayer(1 / 60, { move: { x: 0, y: 0 }, throttle: 1, brake: 0, handbrake: false }, collision)
    poses.apply(1, player.sidesteps)
    if (Math.abs(v.z - origin.z) < 1) {
      assert.ok(Math.abs(host.position.x) > v.mesh.userData.width / 2 + .4)
      cleared = true
    }
    poses.restore()
    assert.deepEqual(host.position, origin)
  }
  assert.ok(cleared && v.z > origin.z + 5 && !host.userData.knockdown)
  assert.equal(player.sidesteps.size, 0)
})
