import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { buildDistrict } = await import('../gen/world.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildDistrictBuildings } = await import('../gen/buildings.js')
const { buildBrownstoneRow } = await import('../gen/brooklyn.js')
const { buildRoadGraph, buildRoadGeometry } = await import('../gen/roads.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const { CollisionWorld, resolveCircle, moveCircle, stepVehicle } = await import('../engine/physics.js')
const { surfaceHeight, settleChassis } = await import('../engine/ground-support.js')
const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url)))
const data = { world: read('world'), blocks: read('blocks'), props: read('props') }
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v], shopCount: 8 }
const material = new THREE.MeshBasicMaterial()
const graph = buildRoadGraph(data.world)
const vehicles = read('vehicles')
const gt = makeVehicle(vehicles, 'grand-tourer', 17, material, atlas, {})
const heights = data.world.districts.find(d => d.id === 'heights')
const { group, colliders } = buildDistrict(heights, { data, atlas, graph, materials: new Proxy({}, { get: () => material }) })
group.updateMatrixWorld(true)
const streets = new CollisionWorld()
streets.addAll(colliders)
const stairsAt = (x, z) => streets.query(x, z, .1).find(c => c.tag === 'stoop' && Math.hypot(c.x - x, c.z - z) < .01)
const henry = stairsAt(-387.55, -165.679)
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-5, `${actual} ≠ ${expected}`)
const handling = vehicles.archetypes['grand-tourer'].handling
const gas = { throttle: 1, brake: 0, steer: 0, handbrake: false }
const reverse = { ...gas, throttle: 0, brake: 1 }
const car = () => ({ mesh: gt, kind: 'car', x: 0, z: -9, yaw: 0, y: 0, speed: 0, lateral: 0, angularVel: 0 })

function checkSteps(scene, c, expected) {
  assert.equal(c.type, 'ramp')
  assert.equal(c.steps, expected.length)
  const ray = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0)
  for (let i = 0; i < expected.length; i++) {
    // Cast at the exposed front of each tread, clear of the raised door sill.
    const along = c.d * (.5 - (i + .08) / c.steps)
    const x = c.x - along * Math.sin(c.ry)
    const z = c.z + along * Math.cos(c.ry)
    ray.set(new THREE.Vector3(x, 1.3, z), down)
    close(ray.intersectObject(scene, true)[0]?.point.y, expected[i])
    close(surfaceHeight(c, x, z), expected[i])
  }
  const offset = c.w / 2 + .01
  assert.equal(surfaceHeight(c, c.x + offset * Math.cos(c.ry), c.z + offset * Math.sin(c.ry)), 0)
}

test('the actual Henry Street flight rises to its facade and the apartment stairs are open between rails', () => {
  const world = streets
  checkSteps(group, henry, [.22, .44, .66, .88, 1.1])
  const climb = moveCircle(world, -389.2, henry.z, 2.42, 0, .4)
  assert.equal(climb.hit, false)
  close(climb.y, .88)
  assert.equal(moveCircle(world, climb.x, climb.z, 1, 0, .4).hit, true)
  const home = stairsAt(-454.828, -155.8)
  checkSteps(group, home, [.38, .54, .70, .86, 1.02, 1.18])
  const walk = moveCircle(world, home.x, -154, 0, -2.5, .42)
  assert.equal(walk.hit, false)
  close(walk.y, 1.02)
  assert.equal(moveCircle(world, home.x, -154, 0, -2.5, 1.1).hit, true)
  assert.equal(resolveCircle(world, home.x, -152.8, .42).hit, false)
  close(resolveCircle(world, home.x, -152.8, .42).y, .221)
})

test('round tires meet the next riser early and clear the diagonal outside its corner', () => {
  const stair = { x: 0, z: 0, w: 2, d: 2, h: .8, steps: 4, baseHeight: .1, ry: 0 }
  const radius = .35
  close(surfaceHeight(stair, 0, .65), .3)
  close(surfaceHeight(stair, 0, .65, radius), .5 - radius + Math.sqrt(radius ** 2 - .15 ** 2))
  close(surfaceHeight(stair, 1.2, 1.2, radius), .3 - radius + Math.sqrt(radius ** 2 - 2 * .2 ** 2))
  close(surfaceHeight(stair, 1.3, 1.3, radius), 0)
  close(surfaceHeight(stair, 0, -1), .9)
  // Smooth skate ramps retain their continuous slope.
  const ramp = { ...stair, steps: undefined }
  close(surfaceHeight(ramp, 0, .75), .2)
  close(surfaceHeight(ramp, 0, .25, radius), .4)
  close(surfaceHeight(ramp, 1.1, .25, radius), 0)
})

test('the GT climbs Henry Street steps, stops, reverses and settles back onto the road across frame rates', () => {
  for (const hz of [24, 30, 60, 120]) {
    const v = { ...car(), x: -395.55, z: henry.z, yaw: Math.PI / 2 }
    for (let i = 0; i < 2 * hz; i++) stepVehicle(v, handling, gas, 1 / hz, streets)
    close(v.speed, 0)
    close(v.x + gt.userData.length / 2, henry.x + henry.d / 2)
    assert.ok(v.y > .32 && v.y < .7)
    assert.ok(v.groundPitch < -.14 && v.groundPitch > -.5)
    close(v.groundRoll, 0)
    const rotation = new THREE.Euler(v.groundPitch, v.yaw, v.groundRoll, 'YXZ')
    for (const { pivot } of gt.userData.wheels) {
      const tire = new THREE.Vector3().copy(pivot).applyEuler(rotation).add(v)
      const ground = surfaceHeight(henry, tire.x, tire.z, pivot.y)
      assert.ok(Math.abs(tire.y - pivot.y - ground) < .02, 'settled tire follows the step within 2 cm')
    }
    for (let i = 0; i < 2.5 * hz; i++) stepVehicle(v, handling, reverse, 1 / hz, streets)
    assert.ok(v.x < -397 && v.speed < 0)
    close(v.y, 0)
    close(v.groundPitch, 0)
    close(v.groundRoll, 0)
  }
})

test('bumper sweeps catch a thin rail in either gear and let the driver steer away', () => {
  const fence = new CollisionWorld()
  fence.add({ type: 'box', tag: 'stoop-rail', x: 0, z: .0325, hx: .0325, hz: 1.085, ry: Math.PI / 2 })
  for (const direction of [1, -1]) {
    const v = { ...car(), yaw: direction > 0 ? 0 : Math.PI, speed: direction > 0 ? 44 : -7 }
    const input = direction > 0 ? gas : reverse
    for (let i = 0; i < 40; i++) stepVehicle(v, handling, input, 1 / 20, fence)
    close(v.z + gt.userData.length / 2, 0)
    close(v.speed, 0)
    close(v.impactFace, direction)
    const out = { ...(direction > 0 ? reverse : gas), steer: 1 }
    for (let i = 0; i < 30; i++) stepVehicle(v, handling, out, 1 / 20, fence)
    assert.ok(v.z < -5 && Math.abs(v.x) > .2)
    assert.equal(v.stuckFrames, 0)
  }
})

test('a clear gate preserves the same line and speed as an empty road', () => {
  const gate = new CollisionWorld(), open = new CollisionWorld()
  for (const side of [-1, 1]) gate.add({ type: 'box', tag: 'railing', x: side * 2, z: 0, hx: .12, hz: 2 })
  const pass = { ...car(), yaw: .01, speed: 14 }, baseline = { ...pass }
  for (let i = 0; i < 60; i++) {
    stepVehicle(pass, handling, gas, 1 / 60, gate)
    stepVehicle(baseline, handling, gas, 1 / 60, open)
  }
  assert.ok(pass.z > 7)
  for (const key of ['x', 'z', 'speed', 'yaw', 'stuckFrames']) close(pass[key], baseline[key])
})

test('the last solid correction clears stale tread height regardless of insertion order', () => {
  const world = new CollisionWorld()
  world.add({ type: 'ramp', tag: 'stoop', x: 0, z: 0, w: 2, d: 2, h: 1, steps: 5 })
  world.add({ type: 'box', x: 0, z: 0, hx: 1, hz: 1 })
  const p = resolveCircle(world, .9, 0, .4, 1)
  close(p.x, 1.4)
  close(p.y, 0)
})

test('one-sided approaches mirror body roll, and a rear-first approach reverses pitch', () => {
  const sample = (offset, yaw) => {
    const v = { mesh: gt, x: -389.5, z: henry.z + offset, yaw }
    settleChassis(v, streets, 1 / 60)
    return v
  }
  const left = sample(1.4, Math.PI / 2), right = sample(-1.4, Math.PI / 2)
  assert.ok(left.groundRoll > .1 && left.groundPitch < 0)
  close(left.groundRoll, -right.groundRoll)
  close(left.y, right.y)
  close(left.groundPitch, right.groundPitch)
  const backwards = sample(1.4, -Math.PI / 2)
  close(backwards.groundPitch, -left.groundPitch)
  close(backwards.groundRoll, -left.groundRoll)
  close(backwards.y, left.y)
})

test('every generated four-wheel chassis settles level on paving, including at the end of a long span', () => {
  const flat = new CollisionWorld()
  flat.add({ type: 'ramp', tag: 'pavement', x: 0, z: 0, w: 270, d: 14, baseHeight: .22, h: 0, ry: 0 })
  for (const [id, arch] of Object.entries(vehicles.archetypes)) {
    if (arch.riderVisible) continue
    const mesh = makeVehicle(vehicles, id, 17, material, atlas, {})
    const v = { mesh, x: 127, z: 0, y: 0, yaw: 1.23 }
    settleChassis(v, flat, 1 / 60)
    assert.ok(v.y > 0 && v.y < .22, id)
    for (let i = 0; i < 30; i++) settleChassis(v, flat, 1 / 60)
    close(v.y, .22)
    close(v.groundPitch, 0)
    close(v.groundRoll, 0)
    const climb = { ...car(), mesh, x: -395.55, z: henry.z, yaw: Math.PI / 2, speed: 12 }
    for (let i = 0; i < 90; i++) stepVehicle(climb, arch.handling, gas, 1 / 60, streets)
    close(climb.x + mesh.userData.length / 2, henry.x + henry.d / 2)
    assert.ok(climb.y > 0 && climb.groundPitch < 0, id)
  }
})

test('both generated stair profiles follow the mesh rotation and omitted stairs leave no support', () => {
  const blocks = structuredClone(data.blocks)
  const lot = { id: 'test', district: 'heights', archetype: 'brownstone', x: 0, z: 0, w: 12, d: 16, seed: 7 }
  blocks.archetypes.brownstone.stoop.chance = 1
  for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2, .47]) {
    const set = makeBuilderSet({}, atlas)
    const { colliders } = buildDistrictBuildings(set, atlas, [{ ...lot, ry }], blocks, {})
    const row = buildBrownstoneRow(set, atlas, { count: 1, x: 30, z: 0, yaw: ry })
    const mesh = new THREE.Mesh(set.opaque.build(), material)
    checkSteps(mesh, colliders.find(c => c.tag === 'stoop'), [.22, .44, .66, .88, 1.1])
    checkSteps(mesh, row.find(c => c.tag === 'stoop'), [.38, .54, .70, .86, 1.02, 1.18])
  }
  blocks.archetypes.brownstone.stoop.chance = 0
  const absent = buildDistrictBuildings(makeBuilderSet({}, atlas), atlas, [{ ...lot, ry: 0 }], blocks, {})
  assert.deepEqual(absent.colliders.map(c => c.tag), ['building'])
})

test('curb lips support both sides of each road without filling garage cuts, junctions or travel lanes', () => {
  const world = new CollisionWorld()
  world.addAll(buildRoadGeometry(makeBuilderSet({}, atlas), atlas, graph, data.world))
  const height = (x, z) => resolveCircle(world, x, z, .35).y
  close(height(-472, -150), 0)
  close(height(-460, -150), .22)
  close(height(-460, -148.50), .22)
  close(height(-460, -148.45), 0)
  close(height(-460, -141.5), .22)
  close(height(-400, -145), 0)
  const henry = graph.segments.find(s => !s.horizontal && s.ax === -400 && Math.min(s.az,s.bz) < -165 && Math.max(s.az,s.bz) > -165)
  for (const side of [-1, 1]) {
    close(height(-400 + side * (henry.halfWidth - .1), -165), .22)
    close(height(-400 + side * (henry.halfWidth - .15), -165), 0)
  }
})
