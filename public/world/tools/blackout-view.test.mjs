import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.window = new EventTarget()
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })

const { makeRelayLamps, showWave, waveFrame, waveOpen } = await import('../game/blackout-view.js')
const { cutPower, feedDistrict, updateCityPower, powerAt, restorePower, powerSnapshot, addStreetPower } = await import('../engine/city-power.js')
const { cam } = await import('../engine/camera.js')
const { lensAt, updatePanel, closePanel, panelOpen } = await import('../game/panel.js')
const { makePropObject } = await import('../gen/props.js')

const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url)))
const mission = read('missions').missions.find(m => m.id === 'blackout')
const stops = mission.objectives.find(o => o.kind === 'goto').points.filter(p => p.relay)
const districts = read('world').districts
const feeds = stops.map(({ relay, x, z }) => ({ ...districts.find(d => d.id === relay), x, z }))

test('a battery beacon at each cabinet in one draw, amber until restored, steady in reduced motion', t => {
  t.after(() => { cam.reducedMotion = false })
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const box = makePropObject(atlas, read('props'), 'relay-cabinet', { opaque: new THREE.MeshBasicMaterial() }, read('blocks').vertexLighting)
  assert.equal(box.children.length, 1)
  assert.ok(box.children[0].geometry.index.count / 3 < 200)
  const lamps = makeRelayLamps(stops)
  const { group } = lamps
  new THREE.Scene().add(group)
  assert.ok(group.isInstancedMesh)
  assert.equal(group.count, 5)
  const matrix = new THREE.Matrix4()
  const high = new THREE.Box3().setFromObject(box).max.y
  stops.forEach(({ cabinet }, i) => {
    group.getMatrixAt(i, matrix)
    assert.equal(matrix.elements[12], cabinet.x)
    assert.equal(matrix.elements[14], cabinet.z)
    assert.ok(matrix.elements[13] > high && matrix.elements[13] - high < 0.2)
  })
  cam.reducedMotion = true
  const night = { relays: stops.map(({ relay }) => ({ id: relay })), lit: [stops[0].relay, stops[1].relay], watched: [stops[1].relay] }
  lamps.update(0, night)
  const first = group.instanceColor.array.slice()
  assert.ok(first[1] > first[0], 'green where it is safe')
  assert.ok(first[3] > first[4] * 3, 'red where they are watching')
  assert.ok(first[6] > first[7] && first[6] < first[7] * 3, 'amber until it is restored')
  lamps.update(1, night)
  assert.deepEqual(group.instanceColor.array, first)
  const disposed = []
  for (const resource of [group, group.geometry, group.material]) resource.addEventListener('dispose', () => disposed.push(resource))
  lamps.dispose()
  assert.equal(group.parent, null)
  assert.equal(disposed.length, 3)
})

test('the camera clears the road, keeping both the relay and its sidewalk lamp on screen', () => {
  for (const [i, stop] of stops.entries()) {
    const shot = (time, still) => waveFrame(stop, feeds[i].bounds, time, still)
    assert.deepEqual(shot(0, true), shot(3.4, true))
    assert.ok(shot(0)[1] < shot(3.4)[1])
    for (const aspect of [390 / 844, 1280 / 800]) {
      for (const time of [0, 0.85, 1.7, 2.55, 3.4]) {
        const camera = lensAt(shot(time), aspect)
        for (const p of [stop, stop.cabinet]) {
          const screen = new THREE.Vector3(p.x, 1.96, p.z).project(camera)
          assert.ok(Math.abs(screen.x) < 0.95 && Math.abs(screen.y) < 0.8 && screen.z < 1, stop.relay + ' at ' + time + 's')
        }
      }
    }
  }
})

test('a relay cutaway brings back the street chunks hidden by the previous camera', async t => {
  const { gfx } = await import('../engine/render.js')
  const { updateOpaqueFogCull } = await import('../engine/cull-opaque.js')
  const before = gfx.scene
  const scene = gfx.scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0, 30, 200)
  const box = new THREE.BoxGeometry(8, 1, 8)
  const road = new THREE.Mesh(box, new THREE.MeshBasicMaterial())
  t.after(() => { gfx.scene = before; box.dispose(); road.material.dispose() })
  road.userData.opaqueChunk = true
  scene.add(road)
  for (const [i, stop] of stops.entries()) {
    box.computeBoundingSphere()
    box.boundingSphere.center.set(stop.x, 0, stop.z)
    updateOpaqueFogCull(lensAt([stop.x, 2, stop.z + 350, stop.x, 0, stop.z], 1), scene)
    assert.equal(road.visible, false)
    for (const time of [0, 1.7, 3.4]) {
      updateOpaqueFogCull(lensAt(waveFrame(stop, feeds[i].bounds, time, false), 1), scene)
      assert.ok(road.visible, stop.relay + ' at ' + time)
    }
  }
})

test('one grid powers street and windows, spares headlights, settles on skip and restores the source', t => {
  t.after(restorePower)
  const scene = new THREE.Scene()
  const source = new THREE.MeshBasicMaterial()
  const windows = new THREE.Mesh(new THREE.BoxGeometry(), source)
  const headlights = windows.clone()
  headlights.name = 'headlights'
  scene.add(windows, headlights)
  const street = new THREE.MeshBasicMaterial()
  addStreetPower(street)
  cutPower(scene, source, feeds)
  assert.equal(headlights.material, source)
  assert.equal(powerSnapshot().meshes, 1)
  assert.notEqual(windows.material, source)
  const shader = material => {
    const params = { ...THREE.ShaderLib.basic, uniforms: {} }
    material.onBeforeCompile(params)
    return params
  }
  const lamps = shader(windows.material)
  const tiles = shader(street)
  assert.match(lamps.vertexShader, /instanceMatrix \* lampAt/)
  assert.equal(lamps.uniforms.uFeeds, tiles.uniforms.uFeeds)
  assert.equal(tiles.uniforms.uCut.value, 1)
  const [here, other] = feeds
  assert.equal(powerAt(here.x, here.z), 0)
  feedDistrict(here.id)
  updateCityPower(0.4, here, 0.2)
  assert.equal(tiles.uniforms.uPulse.value, 1.2)
  assert.ok(powerAt(here.x, here.z) > 1)
  assert.equal(powerAt(here.x, here.z + 100), 0)
  feedDistrict(here.id, true)
  assert.equal(powerAt(here.x, here.z + 100), 1)
  assert.equal(powerAt(other.x, other.z), 0)
  restorePower()
  assert.equal(windows.material, source)
  assert.equal(tiles.uniforms.uCut.value, 0)
  assert.equal(tiles.uniforms.uPulse.value, 1)
  assert.equal(powerSnapshot(), null)
  assert.equal(powerAt(other.x, other.z), 1)
})

test('the wave gives the keys back exactly once on skip or timeout, and reduced motion skips the strikes', t => {
  class Element extends EventTarget {
    classList = { add() {} }
    querySelector() { return new Element() }
    setAttribute() {}
    focus() {}
    append() {}
    remove() {}
  }
  globalThis.document = { createElement: () => new Element(), body: new Element() }
  t.after(() => { closePanel(); restorePower(); cam.reducedMotion = false; delete globalThis.document })
  let done = 0, music = 0
  const start = (i) => {
    const { id, bounds, name } = feeds[i]
    feedDistrict(id)
    showWave({ stop: stops[i], district: bounds, name, count: (i + 1) + ' of 5', part: 'Drums', song() { music++ }, onDone() { done++ } })
  }
  cutPower(new THREE.Scene(), new THREE.MeshBasicMaterial(), feeds)
  start(0)
  assert.ok(waveOpen() && panelOpen())
  updatePanel(0.04)
  assert.equal(music, 1)
  closePanel()
  closePanel()
  assert.equal(done, 1)
  assert.equal(powerAt(feeds[0].x, feeds[0].z), 1)
  cam.reducedMotion = true
  start(1)
  assert.equal(powerAt(feeds[1].x, feeds[1].z), 1)
  updatePanel(3.39)
  assert.ok(waveOpen())
  updatePanel(0.02)
  assert.equal(waveOpen(), false)
  assert.equal(panelOpen(), false)
  assert.equal(done, 2)
})
