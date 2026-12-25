import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, DirectionalLight, Group, Matrix4, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Sphere, Vector3 } from 'three'
import { GROUND, behindWall, cascadeBoxVisible, cityFrustum, shadowCanReach, shadowEnvelope, staticChunkBox } from '../engine/city-visibility-core.js'
import { partitionOpaqueGeometry } from '../gen/chunk-opaque.js'

const boxAt = (x, y, z) => new Box3().setFromCenterAndSize(new Vector3(x, y, z), new Vector3(2, 2, 2))
const testSun = new Vector3(1, 0, 0)

test('an offscreen box is kept if its shadow sweeps across the picture, including cascade fades', () => {
  const camera = new PerspectiveCamera(60, 1, 0.12, 500)
  const box = boxAt(90, 0, -10)
  const view = cityFrustum(camera)
  assert.equal(view.intersectsBox(box), false)
  assert.equal(shadowCanReach(box, view.planes, testSun, 0, 20), true)
  assert.equal(shadowCanReach(box, view.planes, testSun.clone().negate(), 0, 20), false)
  assert.equal(shadowCanReach(box, view.planes, testSun, 20, 60), false)
  const chunk = new Mesh()
  chunk.userData.opaqueChunk = true
  chunk.geometry.boundingBox = boxAt(0, 0, -121)
  assert.equal(cascadeBoxVisible(chunk, view, camera, testSun, 0, 0.5, 230), true)
  chunk.geometry.boundingBox = boxAt(0, 0, -140)
  assert.equal(cascadeBoxVisible(chunk, view, camera, testSun, 0, 0.5, 230), false)
})

test('no rotated camera or portrait crop loses casters on visible edge receivers', () => {
  const camera = new PerspectiveCamera(45, 1.6, 0.12, 500)
  for (const aspect of [1.6, 390 / 844]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    for (const x of [-440, 72]) {
      camera.position.set(x, 11, -45)
      camera.lookAt(-454, 8, 20)
      camera.updateMatrixWorld(true)
      const frustum = cityFrustum(camera)
      for (const sx of [-0.99, 0.99]) for (const sy of [-0.99, 0.99]) {
        const ray = new Vector3(sx, sy, 0).unproject(camera).sub(camera.position)
        const forward = camera.getWorldDirection(new Vector3())
        const receiver = ray.multiplyScalar(90 / ray.dot(forward)).add(camera.position)
        assert.ok(frustum.containsPoint(receiver))
        for (const sun of [new Vector3(-1, 1, -1), new Vector3(1, 0.2, 1), testSun]) {
          const caster = receiver.clone().addScaledVector(sun, 220)
          assert.ok(shadowCanReach(boxAt(...caster), frustum.planes, sun, 89, 91))
        }
      }
    }
  }
})

test('only baked world-space boxes use the tighter light-frustum test', () => {
  const camera = new PerspectiveCamera()
  const object = { userData: {}, matrixWorld: new Matrix4(), geometry: { boundingBox: boxAt(2, 0, 65) } }
  const visible = () => cascadeBoxVisible(object, cityFrustum(camera), camera, testSun)
  assert.equal(staticChunkBox(object), null)
  assert.equal(visible(), true)
  object.userData.opaqueChunk = true
  assert.equal(visible(), false)
  object.matrixWorld.makeTranslation(0, 0, -110)
  assert.equal(staticChunkBox(object), null)
  assert.equal(visible(), true)
})

const quad = [-8, 0, -10, 8, 0, -10, 8, 12, -10, -8, 12, -10]
const quadIndex = [0, 1, 2, 0, 2, 3]
function partition(vertices, indices = quadIndex) {
  return partitionOpaqueGeometry(vertices, Array(8).fill(0), Array(12).fill(1), indices)
    .chunks.flatMap(chunk => chunk.walls || [])
}

test('a wall needs both intact triangles in the same chunk, with consistent winding', () => {
  assert.deepEqual(partition(quad), [], 'triangles split across cells')
  const sameCell = quad.map((n, i) => i % 3 ? n : n + 10)
  assert.equal(partition(sameCell).length, 1)
  assert.deepEqual(partition(sameCell, [0, 1, 2]), [])
  assert.deepEqual(partition(sameCell, [0, 1, 2, 0, 3, 2]), [])
  for (const coord of [1, 4, 6, 7, 9, 11]) assert.deepEqual(partition(sameCell.with(coord, sameCell[coord] + 0.1)), [])
})

test('the full box must fit behind a front-facing wall, clear of top and side seams', () => {
  const eye = new Vector3(10, 4, 0)
  const [wall] = partition(quad.map((n, i) => i % 3 ? n : n + 10))
  assert.equal(behindWall(eye, boxAt(10, 3, -80), wall), true)
  assert.equal(behindWall(eye, boxAt(10, 3, -10), wall), false)
  assert.equal(behindWall(eye, boxAt(10, 3, -5), wall), false)
  assert.equal(behindWall(eye, boxAt(10, 67, -80), wall), false)
  assert.equal(behindWall(eye, boxAt(72, 3, -80), wall), false)
  assert.equal(behindWall(new Vector3(10, 4, -20), boxAt(10, 4, 80), wall), false)
  const [west] = partition([10, 0, 2, 10, 0, 18, 10, 12, 18, 10, 12, 2])
  assert.equal(behindWall(new Vector3(0, 4, 10), boxAt(80, 3, 10), west), true)
})

test('a hidden building stays if its shadow can escape under or around the wall', () => {
  const eye = new Vector3(10, 4, 0)
  const [wall] = partition(quad.map((n, i) => i % 3 ? n : n + 10))
  const box = boxAt(10, 6, -150)
  const bounds = new Box3()
  assert.equal(behindWall(eye, box, wall), true)
  assert.equal(behindWall(eye, shadowEnvelope(box, new Vector3(0, 1, 0), -24, bounds), wall), true)
  assert.equal(behindWall(eye, shadowEnvelope(box, new Vector3(1, 0.1, 0), -24, bounds), wall), false)
  assert.equal(behindWall(eye, shadowEnvelope(box, new Vector3(0, 1, 0), -100, bounds), wall), false)
  for (const y of [-1, 0, 0.01]) assert.equal(shadowEnvelope(box, new Vector3(1, y, 0), -24, bounds), null)
  assert.equal(shadowEnvelope(box, new Vector3(0, 1, 0), 4, bounds), null, 'never clip a source or the filter margin')
  for (const sun of [new Vector3(1, 1, -1), new Vector3(-1, 1, 1)]) {
    shadowEnvelope(box, sun, -24, bounds)
    assert.ok(bounds.containsBox(box))
    for (const point of [box.min, box.max]) {
      assert.ok(bounds.containsPoint(point.clone().addScaledVector(sun, -(point.y + 24))))
    }
  }
})

// The start of the game at golden hour, looking down Henry with the sun behind.
const GOLDEN = new Vector3(-.84, .27, -.47).normalize()
function henry() {
  const camera = new PerspectiveCamera(50, 1.6, .12, 260)
  camera.position.set(-456, 3.1, -150)
  camera.lookAt(-358, -18, -158)
  camera.updateMatrixWorld(true)
  return camera
}
const houseUpSun = distance => {
  const x = -456 + GOLDEN.x * distance, z = -150 + GOLDEN.z * distance
  return new Box3(new Vector3(x - 8, 0, z - 8), new Vector3(x + 8, 20, z + 8))
}

test('a shadow ends at the ground: a house far up the sun is not drawn for one that stops short', () => {
  const { planes } = cityFrustum(henry())
  assert.equal(shadowCanReach(houseUpSun(45), planes, GOLDEN, 0, Infinity, GROUND), true, 'its shadow crosses the street in view')
  assert.equal(shadowCanReach(houseUpSun(150), planes, GOLDEN, 0, Infinity, GROUND), false, 'its shadow is 71 m long')
  assert.equal(shadowCanReach(houseUpSun(150), planes, testSun.clone().negate(), 0, Infinity, GROUND), true, 'a level sun has no end to measure')
})

test('every shadow that lands in view keeps its caster, at any hour and through any camera', () => {
  let seed = 7
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const above = new OrthographicCamera(-40, 40, 25, -25, .1, 400)
  above.position.set(-400, 120, -90)
  above.lookAt(-450, 0, -151)
  above.updateMatrixWorld(true)
  const suns = [GOLDEN, new Vector3(-.88, .115, -.46), new Vector3(.3, .9, -.31), new Vector3(-.35, .85, .39)]
  let landed = 0
  for (const camera of [henry(), above]) for (const sun of suns.map(s => s.clone().normalize())) {
    const { planes } = cityFrustum(camera)
    for (let i = 0; i < 1500; i++) {
      const lit = new Vector3(2 * random() - 1, 2 * random() - 1, 2 * random() - 1).unproject(camera)
      if (lit.y < GROUND) continue
      const from = lit.clone().addScaledVector(sun, 320 * random())
      const caster = new Box3().setFromCenterAndSize(from, new Vector3(9 * random(), 9 * random(), 9 * random()))
      assert.ok(shadowCanReach(caster, planes, sun, 0, Infinity, GROUND), 'lost the caster at ' + from.toArray())
      landed++
    }
  }
  assert.ok(landed > 3000)
})

test('the single shadow map leaves out the streets whose shadows end out of sight', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.screen = { width: 1280, height: 720 }
  const { restrictSunCasters, sunDirection } = await import('../engine/render.js')
  const before = sunDirection.clone(), camera = henry(), sun = new DirectionalLight()
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 650 })
  sun.shadow.camera.updateProjectionMatrix()
  const mesh = (box, chunk = true) => {
    const object = new Mesh()
    object.geometry.boundingBox = box
    object.geometry.boundingSphere = box.getBoundingSphere(new Sphere())
    object.userData.opaqueChunk = chunk
    return object
  }
  try {
    sunDirection.copy(GOLDEN)
    sun.target.position.set(-450, 8, -151)
    sun.position.copy(sun.target.position).addScaledVector(GOLDEN, 280)
    sun.updateMatrixWorld(true); sun.target.updateMatrixWorld(true)
    let view = null
    const casts = object => { sun.shadow.updateMatrices(sun); return sun.shadow.getFrustum().intersectsObject(object) }
    const near = mesh(houseUpSun(45)), far = mesh(houseUpSun(150)), actor = mesh(houseUpSun(150), false)
    assert.equal(casts(far), true, 'a low sun stretches the map over the whole street')
    restrictSunCasters(sun, () => view)
    assert.equal(casts(far), true, 'nothing is dropped before there is a picture to judge by')
    view = camera
    assert.equal(casts(far), false)
    assert.equal(casts(near), true)
    assert.equal(casts(actor), true, 'only the fixed city has exact bounds')
  } finally { sunDirection.copy(before) }
})

test('only the detailed tiers hide a distant street, and visible casters survive', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.screen = { width: 1280, height: 720 }
  const { gfx, sunDirection } = await import('../engine/render.js')
  const { updateOpaqueFogCull } = await import('../engine/cull-opaque.js')
  const camera = new PerspectiveCamera(58, 1.6, 0.12, 500)
  camera.position.set(10, 4, 0)
  camera.updateMatrixWorld()
  const root = new Group()
  const material = new MeshBasicMaterial()
  const before = { scene: gfx.scene, quality: gfx.quality, materials: gfx.materials }
  const originalSun = sunDirection.clone()
  function chunk(z) {
    const mesh = new Mesh(undefined, material)
    mesh.userData.opaqueChunk = true
    mesh.geometry.boundingBox = boxAt(10, 4, z)
    mesh.geometry.computeBoundingSphere()
    mesh.geometry.boundingBox.getBoundingSphere(mesh.geometry.boundingSphere)
    root.add(mesh)
    return mesh
  }
  const wall = chunk(-10), caster = chunk(-80), distant = chunk(-400)
  wall.userData.walls = partition(quad.map((n, i) => i % 3 ? n : n + 10))
  const update = () => updateOpaqueFogCull(camera, root)
  try {
    gfx.scene = { fog: { far: 520 } }
    gfx.materials = { opaque: material }
    gfx.quality = { csm: true }
    sunDirection.copy(testSun)
    update()
    assert.equal(caster.visible, true)
    assert.equal(distant.visible, false)
    gfx.quality.csm = false
    update()
    assert.equal(distant.visible, true)
    gfx.quality.csm = true
    camera.position.set(55, 4, 0)
    camera.updateMatrixWorld()
    update()
    assert.equal(distant.visible, true)
  } finally {
    sunDirection.copy(originalSun)
    Object.assign(gfx, before)
    material.dispose()
    root.children.forEach(o => o.geometry.dispose())
  }
})
