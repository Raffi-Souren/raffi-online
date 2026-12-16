import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { cityGrade, blueHour, outdoorLight, districtLook } from '../engine/atmosphere-core.js'
import { setAerial, aerialUniforms } from '../engine/atmosphere-post.js'
import { cinematicQuality } from '../engine/quality-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { skylinePixels } = await import('../engine/river-sky.js')

test('the active tier gates effects, including a governor downgrade and early boot', () => {
  for (const [tier, details] of [['high', 2], ['ultra', 3], ['balanced', 1], ['performance', 0], ['auto', 0], [undefined, 0]]) {
    assert.deepEqual(cinematicQuality(tier), {
      details, atmosphere: details > 0, lens: details > 1, reflections: details > 1,
    })
  }
})

test('the three outdoor palettes preserve game grades, fog ranges and other post settings', () => {
  const base = Object.freeze({ fogFar: 310, post: Object.freeze({ vignette: 0.4 }) })
  const day = cityGrade(base, 'haze'), night = cityGrade(base, 'night')
  const gold = cityGrade(base, 'dusk'), blue = cityGrade(base, 'dusk', true)
  for (const grade of [day, gold, blue, night]) {
    assert.equal(grade.fogFar, base.fogFar)
    assert.equal(grade.post.vignette, base.post.vignette)
    assert.ok(grade.post.bloomStrength > 0)
  }
  assert.ok(gold.lighting.sun > day.lighting.sun && day.lighting.sun > blue.lighting.sun && blue.lighting.sun > night.lighting.sun)
  assert.ok(Math.abs(blue.keyDir.y) < Math.abs(gold.keyDir.y))
  assert.equal(cityGrade(base, 'mainframe'), base)
  assert.equal(cityGrade(base, 'unknown'), base)
})

test('sunset changes smoothly within dusk and leaves the night grade at 20:00', () => {
  assert.equal(blueHour(17, 59), 0)
  assert.equal(blueHour(18, 24), 0)
  assert.ok(Math.abs(blueHour(18, 42) - .5) < 1e-8)
  assert.equal(blueHour(19), 1)
  assert.equal(blueHour(19, 59), 1)
  assert.equal(blueHour(20, 0, true), 1)
  assert.equal(blueHour(18, 0, true), 0)
  assert.equal(blueHour(19.25), 1)
  assert.equal(blueHour(20), 0)
})

test('rain fades in after the street lights and stays off when the city effects are off', () => {
  const half = outdoorLight('night', 'dusk', .5, .5, true)
  assert.deepEqual(half, { golden: .25, blue: .25, night: .5, rain: .25, lamps: .8275 })
  assert.equal(outdoorLight('night', null, 1, 0, true).rain, 1)
  assert.equal(outdoorLight('haze', 'night', 1, 0, true).rain, 0)
  assert.equal(outdoorLight('mainframe', null, 1, 0, false).lamps, 1)
  assert.deepEqual(outdoorLight('night', 'dusk', .5, .5, false), {
    golden: 0, blue: 0, night: 0, rain: 0, lamps: .75,
  })
})

test('the five district tints meet at neutral boundaries', () => {
  const b = { minX: 0, maxX: 80, minZ: 0, maxZ: 80 }
  const neutral = [0, 0, 0]
  const looks = ['heights', 'downtown', 'strip', 'yards', 'bowl'].map(id => {
    const full = districtLook(id, b, 40, 40)
    assert.deepEqual(districtLook(id, b, 8, 40), full.map(c => c / 2))
    assert.deepEqual(districtLook(id, b, 40, 80), neutral)
    assert.deepEqual(districtLook(id, b, 40, -1), neutral)
    return full
  })
  assert.ok(looks[0][0] > 0 && looks[1][0] < 0 && looks[2][1] < 0 && looks[3][2] < 0 && looks[4][1] > 0)
  assert.deepEqual(districtLook('other', b, 40, 40), neutral)
  assert.deepEqual(districtLook('heights', undefined, 40, 40), neutral)
})

test('shaft projection only reaches an on-screen sunset in an exterior perspective view', () => {
  const camera = new THREE.PerspectiveCamera(70, 1.6)
  camera.position.set(0, 12, 0)
  camera.updateMatrixWorld()
  const u = aerialUniforms()
  const options = { atmosphere: true, tint: [1, 2, 3], haze: new THREE.Color(), golden: .6, sun: new THREE.Vector3(0, 0, -1) }
  setAerial(u, options, camera)
  assert.deepEqual(u.uAirSun.value.toArray(), [.5, .5, .6])
  assert.equal(u.uAirHeight.value.w, 12)
  assert.deepEqual(u.uAirMode.value.toArray(), [1, 1.6])
  for (const direction of [[0, 0, 1], [4, 0, -1]]) {
    options.sun.set(...direction)
    setAerial(u, options, camera)
    assert.equal(u.uAirSun.value.z, 0)
  }
  setAerial(u, { ...options, interior: true }, camera)
  assert.equal(u.uAirMode.value.x, 0)
  setAerial(u, options, new THREE.OrthographicCamera())
  assert.equal(u.uAirMode.value.x, 0)
})

test('the waterfront panorama is deterministic with clear sky, both building layers, windows and beacons', () => {
  const { width, height, data } = skylinePixels()
  assert.equal(data.length, width * height * 4)
  assert.deepEqual(data, skylinePixels().data)
  assert.ok(data.subarray((height - 1) * width * 4).every(n => !n))
  assert.ok(data.some((v, i) => i % 4 === 0 && v > 0 && v < 135))
  assert.ok(data.some((v, i) => i % 4 === 0 && v > 150))
  assert.ok(data.some((v, i) => i % 4 === 1 && v > 0))
  assert.ok(data.some((v, i) => i % 4 === 2 && v > 0))
})

test('procedural city art has recorded provenance and matches its source hashes', () => {
  const manifest = JSON.parse(readFileSync(new URL('../assets/manifests/cinematic-city.json', import.meta.url)))
  assert.equal(manifest.license, 'CC0-1.0')
  assert.ok(manifest.provenance && manifest.author)
  assert.equal(new Set(manifest.sources.map(s => s.path)).size, 15)
  for (const source of manifest.sources) {
    const bytes = readFileSync(new URL('../' + source.path, import.meta.url))
    assert.ok(source.art)
    assert.equal(source.bytes, bytes.length, source.path)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256, source.path)
  }
})
