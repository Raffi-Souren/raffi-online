import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { makeOfficer, animateOfficer, disposeOfficer } from '../engine/patrol-officer.js'
import { officerExits, officerStance, officerStride, ANKLE, HIP } from '../game/officer-pose-core.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { knockdownPose, startKnockdown, knockdownEnds } from '../game/knockdown-core.js'
import { planCarHit } from '../game/car-hit-core.js'

test('walking and running plant the boot against the ground as the pelvis advances', () => {
  for (const speed of [1.5, 2, 3.5]) {
    const stride = officerStride(speed)
    let previous
    for (let frame = 0; frame <= 100; frame++) {
      const phase = frame / 100
      const { hip, legs } = officerStance(phase, stride, 1)
      const { thigh, knee } = legs[0]
      const length = (HIP - ANKLE) / 2
      const y = hip - length * (Math.cos(thigh) + Math.cos(thigh + knee))
      assert.ok(y >= ANKLE - 1e-6)
      if (phase < stride.stance) {
        const z = phase * stride.length - length * (Math.sin(thigh) + Math.sin(thigh + knee))
        assert.ok(Math.abs(y - ANKLE) < 1e-6)
        if (previous !== undefined) assert.ok(Math.abs(z - previous) < 1e-6)
        previous = z
      }
    }
  }
})

test('near door first for a sideways patrol, with the far door available when blocked', () => {
  const exits = officerExits({ x: 4, z: 1, yaw: Math.PI / 2 }, 2, { x: 4, z: 4 })
  assert.ok(exits[0].z > 2.4 && exits[1].z < -.4)
  assert.ok(exits.every(exit => Math.abs(exit.x - 4.3) < 1e-6))
})

test('one lit patrol skin, one collision body, an open stop gesture and no vertex rewrites', () => {
  const mesh = makeOfficer()
  assert.equal(mesh.isSkinnedMesh, true)
  assert.equal(mesh.geometry.groups.length, 0)
  assert.ok(mesh.geometry.index.count / 3 <= 2600)
  assert.equal(actorCollisionBodies([mesh], 0, 0)[0].source, mesh)
  const position = mesh.geometry.attributes.position
  const original = position.array.slice()
  for (let i = 0; i < 30; i++) animateOfficer(mesh, { dt: 1 / 60, reach: 1 })
  const wrist = mesh.getObjectByName('hand_r').getWorldPosition(new THREE.Vector3())
  assert.ok(wrist.z > .5 && wrist.y > 1.2)
  assert.deepEqual(original, position.array)
  disposeOfficer(mesh)
})

test('patrol uniforms fit the person at rest and the raised hand still opens clear of the vest', () => {
  for (const index of [0, 1]) {
    const mesh = makeOfficer(index)
    const { position, skinIndex } = mesh.geometry.attributes
    const point = new THREE.Vector3()
    function bounds(select) {
      mesh.updateMatrixWorld(true)
      const box = new THREE.Box3()
      for (let i = 0; i < position.count; i++) {
        mesh.getVertexPosition(i, point)
        if (select(mesh.skeleton.bones[skinIndex.getX(i)].name, point.y)) box.expandByPoint(point)
      }
      return box
    }
    const width = box => box.max.x - box.min.x
    const shoulders = bounds((_, y) => y > 1.32 && y < 1.46)
    assert.ok(width(shoulders) > .5 && width(shoulders) < .58)
    assert.ok(width(bounds(name => name === 'head')) < .22, 'including the visor')
    assert.ok(width(bounds(name => name === 'foot_l')) < .14, 'including the outsole')
    for (let i = 0; i < 30; i++) animateOfficer(mesh, { dt: 1 / 60, reach: 1 })
    const stop = bounds(name => name === 'hand_r')
    assert.ok(stop.min.z > .5 && width(stop) > .09 && stop.max.y - stop.min.y > .16)
    disposeOfficer(mesh)
  }
})

test('the officer falls about the hips, both knees stay up, then the pool resets upright', () => {
  const mesh = makeOfficer()
  const bone = name => mesh.getObjectByName(name).getWorldPosition(new THREE.Vector3())
  const down = startKnockdown(0, 0, 0, 0, 2)
  down.lift = .5
  for (const reducedMotion of [false, true]) {
    animateOfficer(mesh, { dt: .05, fall: knockdownPose(down, .34), reducedMotion })
    assert.equal(bone('pelvis').y > 1, !reducedMotion)
    animateOfficer(mesh, { dt: .05, fall: knockdownPose(down, 1.25), reducedMotion })
    assert.ok(bone('head').y < .32)
    for (const side of ['l', 'r']) assert.ok(bone('calf_' + side).y > .12)
    animateOfficer(mesh)
    assert.ok(bone('head').y > 1.5)
    assert.ok(Math.abs(bone('foot_r').y - ANKLE) < 1e-6)
  }
  disposeOfficer(mesh)
})

globalThis.location = { search: '' }
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 390, height: 844 }
globalThis.matchMedia = () => ({ matches: false })
const { data, state } = await import('../engine/state.js')
const { CollisionWorld, resolveCircle } = await import('../engine/physics.js')
const { player, enterVehicle, spawnVehicle, updatePlayer } = await import('../game/player.js')
const { initPursuit, updatePursuit, debugPullPursuersToPlayer, pursuitSnapshot, cancelPursuit } = await import('../game/pursuit.js')
for (const key of ['world', 'vehicles', 'blocks', 'npcs', 'traffic']) {
  data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}
data.dialogue = { lines: {} }

function chase(tier) {
  const scene = new THREE.Scene(), collision = new CollisionWorld()
  const atlas = { uv: () => ({}), uvAt: (_, u, v) => [u, v] }
  const graph = { nodes: new Map(), segments: [], edges: [] }
  const materials = { actor: new THREE.MeshStandardMaterial() }
  initPursuit({ scene, graph, collision, atlas, materials })
  state.time = 0
  state.mode = 'foot'
  player.vehicle = null
  Object.assign(state.player, { x: 0, y: 0, z: 0, yaw: 0, speed: 0 })
  state.compliance.tier = tier
  updatePursuit(.01)
  debugPullPursuersToPlayer()
  return { scene, collision, materials, atlas }
}

test('a hit breaks the contact hold, stops at a wall, and clears on recovery and reuse', () => {
  const { scene, collision } = chase(2)
  const mesh = scene.children.find(o => o.visible && o.userData.patrolOfficer)
  updatePursuit(.1)
  assert.ok(pursuitSnapshot().contact.hold > 0)
  const hit = planCarHit({ x: 0, z: 0, yaw: Math.PI / 2, speed: 12 }, mesh.position, state.time)
  const down = startKnockdown(state.time, mesh.position.x, mesh.position.z, hit.fromX, hit.fromZ)
  mesh.userData.knockdown = down
  mesh.userData.bump = hit.bump
  collision.add({ type: 'box', x: 1.85, z: 0, hx: .1, hz: 10 })
  for (let i = 0; i < 25; i++) {
    state.time += .05
    updatePursuit(.05)
    assert.equal(pursuitSnapshot().contact.hold, 0)
    assert.equal(pursuitSnapshot().active[0].canCatch, false)
    assert.ok(mesh.position.x <= 1.351)
  }
  assert.ok(mesh.position.x > 1)
  state.time = knockdownEnds(down) + .01
  updatePursuit(.05)
  assert.equal(pursuitSnapshot().active[0].canCatch, true)
  mesh.userData.knockdown = down
  cancelPursuit()
  assert.equal(mesh.userData.knockdown, undefined)
  assert.equal(mesh.visible, false)
})

test('the foot patrol approaches a stopped driver at the outside of the door', () => {
  const { scene } = chase(2)
  const officer = scene.children.find(o => o.visible && o.userData.patrolOfficer)
  const mesh = new THREE.Object3D()
  mesh.userData = { width: 2, length: 4 }
  scene.add(mesh)
  player.vehicle = { x: 0, z: 0, yaw: 0, speed: 0, mesh }
  state.mode = 'vehicle'
  updatePursuit(.05)
  assert.ok(officer.position.x >= 1.419)
  assert.ok(pursuitSnapshot().contact.inContact)
  cancelPursuit()
})

test('a sideways slide cannot start an arrest hold', () => {
  chase(2)
  player.vehicle = { speed: 0, lateral: -7, mesh: null }
  state.mode = 'vehicle'
  updatePursuit(.05)
  assert.equal(pursuitSnapshot().contact.hold, 0)
  cancelPursuit()
})

test('a wreck at Heat 3 followed by Heat 4 keeps its nine-second delay without a fourth cruiser', () => {
  const { scene } = chase(3)
  const cruiser = scene.children.find(o => o.visible && o.name === 'vehicle:compliance-sedan')
  cruiser.userData.driver.damage = 1
  cruiser.userData.struck({ push: { x: 0, z: 0 }, spin: 0 })
  assert.equal(pursuitSnapshot().active.length, 0)
  state.compliance.tier = 4
  state.time = 9 - 1 / 60
  updatePursuit(1 / 60)
  const before = pursuitSnapshot().active.length
  state.time = 9
  updatePursuit(1 / 60)
  const cars = pursuitSnapshot().active
  assert.deepEqual([before, cars.length], [2, 3], 'two more cars now, one replacement at nine seconds')
  assert.equal(new Set(cars.map(car => car.key)).size, 3)
  assert.ok(cars.every(car => car.behaviour === 'box-in'), 'the replacement takes its current assignment')
  cancelPursuit()
})

test('a car arrest has one visible officer without adding to the pursuing roster', () => {
  const { scene } = chase(3)
  for (let i = 0; i < 100 && pursuitSnapshot().phase !== 'catching'; i++) {
    debugPullPursuersToPlayer()
    updatePursuit(.05)
  }
  assert.equal(pursuitSnapshot().phase, 'catching')
  assert.equal(pursuitSnapshot().active.length, 1)
  assert.equal(scene.children.filter(o => o.visible && o.userData.patrolOfficer).length, 1)
  updatePursuit(.05)
  cancelPursuit('repaint', { leave: true })
  assert.equal(scene.children.filter(o => o.visible && o.userData.patrolOfficer).length, 0)
})

test('beside a stopped Grand Tourer the far-side officer clears the bonnet and signals to the driver', () => {
  const { scene, collision, materials, atlas } = chase(3)
  player.group = new THREE.Group()
  scene.add(player.group)
  const car = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'crime-run-over')
  enterVehicle(car)
  const input = { move: { x: 0, y: 0 }, throttle: 0, brake: 0, handbrake: false }
  const tick = () => {
    state.time += 1 / 60
    updatePlayer(1 / 60, input, collision)
    updatePursuit(1 / 60)
  }
  for (let frame = 0; frame < 180 && pursuitSnapshot().phase !== 'catching'; frame++) tick()
  assert.equal(pursuitSnapshot().phase, 'catching')
  const patrol = scene.children.find(o => o.visible && o.name === 'vehicle:compliance-sedan')
  const officer = scene.children.find(o => o.visible && o.userData.patrolOfficer)
  assert.ok(officer.position.x > patrol.position.x, 'the gap between the cars cannot fit an officer')
  const bodies = actorCollisionBodies([car.mesh, patrol], car.x, car.z)
  for (let frame = 0; frame < 92; frame++) {
    tick()
    const { x, z } = officer.position
    assert.equal(resolveCircle(collision, x, z, .33, 2, bodies).hit, false, 'no shortcuts through either car')
  }
  assert.equal(pursuitSnapshot().phase, 'catching')
  assert.ok(officer.position.x < patrol.position.x && officer.position.z > patrol.userData.length / 2)
  const towardDriver = car.mesh.position.clone().sub(officer.position).normalize()
  assert.ok(officer.getWorldDirection(new THREE.Vector3()).dot(towardDriver) > .95)
  const wrist = officer.worldToLocal(officer.getObjectByName('hand_r').getWorldPosition(new THREE.Vector3()))
  assert.ok(wrist.z > .5 && wrist.y > 1.2)
  cancelPursuit()
})

// A stopped car in a street walled off at both kerbs, with a row of traffic
// between it and the patrol. Gaps in the row fit a person, never a car.
function boxedIn() {
  const set = chase(3)
  const block = (x, z) => {
    const mesh = new THREE.Object3D()
    mesh.userData = { width: 1.9, length: 4.4 }
    mesh.position.set(x, 0, z)
    set.scene.add(mesh)
    return mesh
  }
  const traffic = [-5.6, 0, 5.6].map(z => block(6, z))
  for (const z of [-9.4, 9.4]) set.collision.add({ type: 'box', x: 10, z, hx: 14, hz: .5 })
  const ride = block(0, 0)
  player.vehicle = { x: 0, z: 0, yaw: 0, speed: 0, lateral: 0, mesh: ride, kind: 'car' }
  state.mode = 'vehicle'
  const patrol = set.scene.children.find(o => o.visible && o.name === 'vehicle:compliance-sedan')
  Object.assign(patrol.userData.driver, { x: 16, z: 1, yaw: -Math.PI / 2, speed: 0, drive: null })
  const officer = () => set.scene.children.find(o => o.visible && o.userData.patrolOfficer)
  const run = (seconds, each = () => {}) => {
    for (let i = 0; i < seconds * 60; i++) { state.time += 1 / 60; updatePursuit(1 / 60); if (each() === false) return true }
    return false
  }
  return { ...set, traffic, ride, patrol, officer, run }
}

test('boxed in where no car can reach you, an officer gets out, walks round the traffic and makes the arrest', () => {
  const { collision, traffic, ride, patrol, officer, run } = boxedIn()
  assert.equal(run(3, () => !officer()), false, 'they try to drive up first')
  let path = 0, last = null, held = null
  const caught = run(25, () => {
    const mesh = officer()
    if (mesh) {
      const { x, z } = mesh.position
      if (last) {
        const step = Math.hypot(x - last.x, z - last.z)
        assert.ok(step < .08, `a step of ${step.toFixed(2)} m in one frame`)
        path += step
      }
      last = { x, z }
      assert.equal(resolveCircle(collision, x, z, .3, 2, actorCollisionBodies([...traffic, ride, patrol], x, z)).hit, false, `walks through a car at ${x.toFixed(1)}, ${z.toFixed(1)}`)
      held ??= patrol.position.clone()
      if (pursuitSnapshot().phase === 'idle') assert.ok(held.distanceTo(patrol.position) < .1, 'their car waits for them')
    }
    return pursuitSnapshot().phase !== 'catching'
  })
  assert.ok(caught, 'nobody made the arrest')
  assert.ok(path > 8 && path < 30, `walked ${path.toFixed(1)} m`)
  assert.ok(Math.hypot(last.x, last.z) < 3.1, 'beside your car when the cuffs go on')
  cancelPursuit()
  assert.equal(officer(), undefined)
})

test('get moving again and the officer on foot is called off, while the car comes after you', () => {
  const { patrol, officer, run } = boxedIn()
  run(20, () => !officer())
  assert.ok(officer(), 'somebody got out')
  player.vehicle.speed = 12
  const at = patrol.position.clone()
  run(4)
  assert.equal(pursuitSnapshot().active.filter(unit => unit.kind === 'foot').length, 0)
  assert.equal(pursuitSnapshot().leaving.filter(unit => unit.kind === 'foot').length, 1, 'walks off, never vanishes in front of you')
  assert.ok(at.distanceTo(patrol.position) > .5, 'the driver is off again')
  cancelPursuit()
})

test('on foot you can still slip away between the cars: nobody gets out after you', () => {
  const { officer, run } = boxedIn()
  player.vehicle = null
  state.mode = 'foot'
  Object.assign(state.player, { x: -2, z: 6 })
  run(9)
  assert.equal(officer(), undefined)
  cancelPursuit()
})
