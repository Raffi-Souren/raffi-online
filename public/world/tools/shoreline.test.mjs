import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { riverArrival, riverLanding } from '../game/landing-core.js'
import { partitionOpaqueGeometry } from '../gen/chunk-opaque.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 390, height: 844 }
const { data, state } = await import('../engine/state.js')
const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { cam, initCamera, setCameraMode, updateCamera } = await import('../engine/camera.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildWorld, buildLandmarks, landBasePatches } = await import('../gen/world.js')
const { buildWaterfront, hicksTurnaround } = await import('../gen/shoreline.js')
for (const name of ['world', 'props', 'blocks']) {
  data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const { world } = data
const promenade = world.landmarks.find(l => l.id === 'promenade')
const { minX, maxX, minZ: edge } = promenade.keepout
const stop = riverLanding(world)
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
const scene = new THREE.Scene()
const city = buildWorld({ data, atlas, scene, materials: {}, grade: 'dusk' })
scene.updateMatrixWorld(true)
const collision = new CollisionWorld()
collision.addAll(city.collision)

test('only the strip behind the rail becomes water, including under the bridge approach', () => {
  const base = landBasePatches(world)
  const area = patches => patches.reduce((a, p) => a + (p.maxX - p.minX) * (p.maxZ - p.minZ), 0)
  const before = landBasePatches({ ...world, landmarks: [] })
  assert.equal(area(before) - area(base), (maxX - minX) * (edge - world.bounds.minZ))
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const surface = (x, z) => {
    down.ray.origin.set(x, 1, z)
    return down.intersectObject(scene)[0]?.object.name
  }
  for (const x of [minX + 1, -420, stop.x + 2, maxX - 1]) {
    assert.equal(surface(x, edge - 1), 'water')
    assert.notEqual(surface(x, edge + 2), 'water')
  }
  for (const [x, district] of [[minX - 2, 'heights'], [maxX + 2, 'downtown']]) {
    assert.ok(surface(x, edge - 5).startsWith('district:' + district + ':opaque'))
    assert.ok(down.intersectObject(scene).some(hit => hit.object.name.includes('land-base')))
  }
})

test('both flanks keep walkers and vehicles on land and an old save can resolve to dry ground', () => {
  const z = edge - 8
  for (const radius of [.45, 1.7]) {
    const west = moveCircle(collision, minX - 4, z, 12, 0, radius)
    const east = moveCircle(collision, maxX + 4, z, -12, 0, radius)
    assert.ok(west.hit && west.x <= minX - radius)
    assert.ok(east.hit && east.x >= maxX + radius)
    for (const oldZ of [z, world.bounds.minZ]) {
      const old = resolveCircle(collision, stop.x, oldZ, radius)
      assert.ok(old.hit && old.z >= edge + radius)
    }
  }
  const start = riverArrival(world, { fromRiver: true }, [])
  assert.equal(resolveCircle(collision, start.x, start.z, .55).hit, false)
})

test('the jetty is visible beside the sign from the actual phone and desktop arrival cameras', () => {
  for (const aspect of [320 / 568, 390 / 844, 1280 / 800]) {
    const p = Object.assign(state.player, riverArrival(world, { fromRiver: true }, []), { y: 0, speed: 0, traversal: { phase: 'ground' } })
    initCamera(aspect)
    setCameraMode('chase')
    cam.aimY = null
    cam.target.set(p.x, 1.45, p.z)
    updateCamera(1 / 60, p, { x: 0, z: 0 }, aspect, collision)
    cam.camera.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    for (const target of [
      new THREE.Vector3(stop.x - 3.3, .3, edge - 7),
      new THREE.Vector3(stop.x, 2.26, edge + .67),
    ]) {
      const screen = target.clone().project(cam.camera)
      assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1)
      ray.setFromCamera(screen, cam.camera)
      const hit = ray.intersectObject(scene)[0]
      assert.ok(hit?.point.distanceTo(target) < .01, JSON.stringify({ aspect, target, hit: hit?.point }))
    }
  }
})

test('the shoreline fits the old triangle count and stays in the seven existing opaque cells', () => {
  const set = makeBuilderSet({}, atlas)
  buildLandmarks(set, atlas, data.props, { ...world, landmarks: [promenade] }, 'heights')
  const b = set.opaque
  assert.ok([b.pos, b.normals, b.uvs, b.col].every(values => values.every(Number.isFinite)))
  assert.ok(set.triangleCount + 2 * landBasePatches(world).length <= 1166 + 8)
  assert.equal(partitionOpaqueGeometry(b.pos, b.uvs, b.col, b.idx).chunks.length, 7)
})

test('the only single-ended arterial leads to a paved, unobstructed turning circle', () => {
  const { x, z, startZ, radius } = hicksTurnaround(world)
  const ends = [...city.graph.nodes.values()].filter(n => n.edges.length === 1 && !n.edges[0].local)
  assert.deepEqual(ends.map(n => [n.x, n.z]), [[x, startZ]])
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const paved = (px, pz) => {
    down.ray.origin.set(px, .5, pz)
    const y = down.intersectObject(scene)[0]?.point.y
    assert.ok(y >= .019 && y < .031, JSON.stringify({ px, pz, y }))
  }
  for (let pz = startZ; pz < z; pz += 1.7) paved(x - 2, pz)
  assert.equal(moveCircle(collision, x, startZ - 12, 0, z - startZ + 12, 1.7).hit, false)
  for (let i = 0; i < 36; i++) {
    const angle = i / 36 * Math.PI * 2
    const px = x + (radius - 2) * Math.sin(angle), pz = z + (radius - 2) * Math.cos(angle)
    paved(px, pz)
    assert.equal(resolveCircle(collision, px, pz, 1.7).hit, false)
  }
  for (const side of [-1, 1]) {
    const walk = resolveCircle(collision, x + side * 7, startZ + 35, .45)
    assert.equal(walk.hit, false)
    assert.equal(walk.y, .22)
  }
  // Keep the west shoulder clear for the mural.
  assert.equal(resolveCircle(collision, x - 19.6, z - 6, .55).hit, false)
})

test('the end boards face the approach and leave open water visible between them', () => {
  const { x, z, startZ, radius } = hicksTurnaround(world)
  const prior = state.mode
  state.mode = 'vehicle'
  try {
    for (const aspect of [390 / 844, 1280 / 800]) {
      for (const distance of [startZ, z]) {
        const p = Object.assign(state.player, { x, z: distance, y: 0, yaw: 0, speed: 0 })
        initCamera(aspect)
        setCameraMode('chase')
        updateCamera(1 / 60, p, { x: 0, z: 0 }, aspect, collision)
        cam.camera.updateMatrixWorld(true)
        const ray = new THREE.Raycaster()
        const visible = target => {
          const screen = target.clone().project(cam.camera)
          assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1)
          ray.setFromCamera(screen, cam.camera)
          return ray.intersectObject(scene)[0]
        }
        for (const side of [-1, 1]) {
          const stripe = new THREE.Vector3(x + 5 * side, 1.55, z + radius + 1.185)
          const hit = visible(stripe)
          assert.ok(hit.point.distanceTo(stripe) < .002)
          assert.ok(hit.face.normal.z < -.999)
        }
        if (distance === z) {
          assert.equal(visible(new THREE.Vector3(x, world.seaLevel, world.bounds.maxZ + 27)).object.name, 'water')
        }
      }
    }
  } finally {
    state.mode = prior
  }
})

test('all southbound avenues meeting Prospect have a supported, signed opposite curb', () => {
  const { x: hicks, startZ } = hicksTurnaround(world)
  const turns = world.roadGraph.arterials.xs.filter(x => x !== hicks && city.graph.nodes.has(x + '|' + startZ))
  assert.equal(turns.length, 6)
  for (const x of turns) {
    const walk = resolveCircle(collision, x + 2, startZ + 7, .45)
    assert.equal(walk.hit, false)
    assert.equal(walk.y, .22)
    assert.ok(city.collision.some(c => c.tag === 'chevron' && c.x === x && c.z > startZ && c.z < startZ + 9))
    assert.equal(moveCircle(collision, x, startZ - 9, 0, 9, 1.7).hit, false)
  }
})

test('a visible wall stops every shoreline approach, including the two harbor cuts', () => {
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  for (const [x, z, dx, dz] of [
    [-560, 413.52, 0, 1], [-633.52, 8, -1, 0], [673.52, 113, 1, 0], [42, -453.52, 0, -1],
    [-633.52, -449, -1, 0], [339.52, -210, 1, 0], [490, -109.52, 0, -1],
    [-599.52, -130, -1, 0], [-626, -300.48, 0, 1], [-626, -59.52, 0, -1],
  ]) {
    for (const r of [.45, 1.7]) {
      const stop = moveCircle(collision, x - dx * 6, z - dz * 6, dx * 18, dz * 18, r)
      assert.ok(stop.hit && Math.abs(Math.hypot(stop.x - x, stop.z - z) - r) < .001, JSON.stringify({ x, z, r, stop }))
    }
    down.ray.origin.set(x + dx * .2, 1, z + dz * .2)
    assert.ok(down.intersectObject(scene)[0].point.y > .5)
    down.ray.origin.set(x + dx * 8, 1, z + dz * 8)
    assert.equal(down.intersectObject(scene)[0].object.name, 'water')
  }
})

test('quays and signs stay in local opaque cells, with no geometry in the global spill', () => {
  let triangles = 0
  for (const district of world.districts) {
    const b = makeBuilderSet({}, atlas).opaque
    buildWaterfront(b, atlas, world, district, city.graph)
    assert.ok([b.pos, b.normals, b.uvs, b.col].every(values => values.every(Number.isFinite)))
    const { chunks, spill } = partitionOpaqueGeometry(b.pos, b.uvs, b.col, b.idx)
    assert.equal(spill, null)
    for (const cell of chunks) {
      assert.ok(cell.cz < 6, 'no offshore draw at z=420')
      assert.ok(cell.indices.length / 3 <= 150)
    }
    triangles += b.triangleCount
  }
  assert.ok(triangles > 0 && triangles <= 1600, String(triangles))
})
