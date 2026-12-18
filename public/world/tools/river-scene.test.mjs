import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { createBoat, createCruise, createFishing } from '../game/river-core.js'
import { makeRiverScene } from '../game/river-scene.js'

test('river art is original, documented and pinned to its file contents', () => {
  const manifest = JSON.parse(readFileSync(new URL('../assets/manifests/east-river.json', import.meta.url)))
  for (const path of ['banks', 'water', 'launch', 'fish', 'scene']) {
    assert.ok(manifest.sources.some(s => s.path === 'game/river-' + path + '.js'))
  }
  for (const file of manifest.sources) {
    const bytes = readFileSync(new URL('../' + file.path, import.meta.url))
    assert.equal(file.license, 'CC0-1.0')
    assert.equal(bytes.length, file.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256)
  }
})

test('the complete Performance scene frames boat then float and returns within budget', () => {
  for (const [aspect, reduced] of [[1280 / 800, false], [390 / 844, true]]) {
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(55, aspect)
    const view = makeRiverScene(T, scene, camera, { tier: 'performance', hour: 18, reduced })
    const boat = createBoat()
    for (const fish of [null, createFishing(boat), null]) {
      for (let i = 0; i < (reduced ? 1 : 21); i++) {
        view.update({ boat, fish, time: i / 30, dt: 1 / 30 })
      }
      camera.updateMatrixWorld()
      const point = new T.Vector3(fish ? 2 : 0, fish ? 0 : 1, boat.z + (fish ? 8 : 0)).project(camera)
      assert.ok(Math.abs(point.x) < .1 && Math.abs(point.y) < .6 && Math.abs(point.z) < 1)
      let draws = 0, tris = 0
      scene.traverseVisible(o => {
        if (!o.isMesh) return
        const count = o.geometry.index?.count ?? o.geometry.attributes.position.count
        tris += count / 3 * (o.isInstancedMesh ? o.count : 1)
        draws += Array.isArray(o.material) ? o.material.length : 1
      })
      assert.ok(draws > 0 && draws <= 250)
      assert.ok(tris > 0 && tris <= 150000)
    }
    view.dispose()
    assert.equal(scene.children.length, 0)
  }
})

test('sightseeing and fishing leave the water clear and the timed run shows the next two gates', () => {
  const scene = new T.Scene()
  const view = makeRiverScene(T, scene, new T.PerspectiveCamera(), { tier: 'performance', hour: 18, reduced: true })
  function visible(boat, fish = null) {
    view.update({ boat, fish, time: 0, dt: 0 })
    let meshes = 0
    scene.traverseVisible(o => { if (o.isMesh) meshes++ })
    return meshes
  }
  const cruise = createCruise(), race = createBoat()
  assert.equal(visible(race) - visible(cruise), 8)
  assert.equal(visible(race, createFishing(race)), visible(cruise, createFishing(cruise)))
  assert.equal(visible({ ...race, gate: 6 }), visible(cruise))
  view.dispose()
})
