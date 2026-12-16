import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeFishing } from '../game/river-fish.js'
import { species, strike } from '../game/river-core.js'

const fish = species.map((name, spot) =>
  strike({ phase: 'aim', species: name, spot, power: .75 }))

function setup() {
  const scene = new T.Scene()
  const rig = makeFishing(T, scene)
  const object = name => scene.getObjectByName('east-river:' + name)
  function update(phase, args = {}) {
    rig.update({ active: true, x: 0, z: 0, yaw: 0, time: .7, waterHeight: () => 0, phase, ...args })
    scene.updateMatrixWorld(true)
  }
  return { scene, object, update, rig }
}

test('line follows the tilted float through a cast and bite in world-space waves', () => {
  const { object, update, rig } = setup()
  assert.ok(!object('fishing').visible)
  const float = object('float')
  const pos = object('line').geometry.attributes.position
  const waterHeight = (x, z, t) => .08 * Math.sin(x + 2 * z + t)
  for (const phase of ['aim', 'cast', 'wait', 'bite']) {
    update(phase, { x: -32, z: 180, yaw: Math.PI / 2, cast: .5, time: 6, waterHeight })
    const end = new T.Vector3().fromBufferAttribute(pos, pos.count - 1)
    assert.ok(end.distanceTo(new T.Vector3(0, .287, 0).applyMatrix4(float.matrix)) < 1e-5)
    if (phase === 'cast') assert.ok(float.position.y > 1)
    if (phase === 'wait' || phase === 'bite') {
      const p = float.getWorldPosition(new T.Vector3())
      assert.ok(Math.abs(p.x + 24) < 1e-5 && Math.abs(p.z - 178) < 1e-5)
      const gap = p.y - waterHeight(p.x, p.z, 6)
      assert.ok(phase === 'wait' ? Math.abs(gap - .037) < 1e-5 : gap < -.1)
    }
  }
  update('away')
  assert.ok(!float.visible && !object('line').visible)
  rig.dispose()
})

test('a hooked fish pulls on the tip and swims, reduced motion holds geometry steady without spray', () => {
  const { object, update, rig } = setup()
  const catchMesh = object('Bluefish')
  const rod = object('rod').geometry.attributes.position
  const tail = catchMesh.geometry.attributes.position
  const options = { species: 'Bluefish', age: .6, progress: .6 }
  update('fight', options)
  assert.ok(catchMesh.visible && object('splash').visible)
  const unloaded = rod.array.slice(), start = tail.array.slice()
  update('fight', { ...options, time: 1, tension: .8 })
  assert.notDeepEqual(rod.array, unloaded)
  assert.notDeepEqual(tail.array, start)
  update('fight', { ...options, reduced: true })
  const still = tail.array.slice(), school = object('shoal').instanceMatrix.array.slice()
  update('fight', { ...options, reduced: true, time: 3 })
  assert.ok(!object('splash').visible)
  assert.deepEqual(tail.array, still)
  assert.deepEqual(object('shoal').instanceMatrix.array, school)
  rig.dispose()
})

function projected(mesh, camera) {
  const p = mesh.geometry.attributes.position
  return Array.from({ length: p.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).project(camera))
}

test('even maximum catches fit beside the rod at the stern camera on phones and desktop', () => {
  const { object, update, rig } = setup()
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
    const camera = new T.PerspectiveCamera(width < height ? 68 : 54, width / height, .045, 1650)
    camera.position.set(.85, 2, 1.2)
    camera.lookAt(2, .04, 8)
    camera.updateMatrixWorld(true)
    for (const { species: name, length } of fish) {
      for (const time of [0, .4, .8, 1.2]) {
        update('caught', { species: name, length, time })
        assert.deepEqual(species.filter(s => object(s).visible), [name])
        const body = projected(object(name), camera)
        assert.ok(body.every(p => Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1))
        const bottom = Math.min(...body.map(p => p.y))
        const pole = projected(object('rod'), camera).filter(p => p.y >= bottom)
        assert.ok(pole.length && Math.max(...pole.map(p => p.x)) < Math.min(...body.map(p => p.x)))
      }
    }
  }
  rig.dispose()
})

test('all fights fit the rig budget, hide when leaving and release every GPU resource', () => {
  const { scene, object, update, rig } = setup()
  const resources = new Set()
  for (const { species: name, length } of fish) {
    update('fight', { species: name, length, tension: 1, pull: 1, progress: 1, age: .5 })
    let draws = 0, triangles = 0
    scene.traverseVisible(obj => {
      const { material, geometry } = obj
      if (!geometry) return
      resources.add(material).add(geometry)
      if (obj.isInstancedMesh) {
        assert.ok(obj.instanceMatrix.array.every(Number.isFinite))
        resources.add(obj)
      }
      assert.ok(geometry.attributes.position.array.every(Number.isFinite))
      draws += material.transparent && material.side === T.DoubleSide && !material.forceSinglePass ? 2 : 1
      if (obj.isMesh) triangles += geometry.index.count / 3 * (obj.count ?? 1)
    })
    assert.ok(draws > 0 && draws < 20 && triangles > 0 && triangles < 10000)
  }
  update('away', { active: false })
  assert.ok(!object('fishing').visible)
  for (const item of resources) item.addEventListener('dispose', () => resources.delete(item))
  rig.dispose()
  assert.equal(resources.size, 0)
  assert.equal(scene.children.length, 0)
})
