import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { catalog } from '../../arcade/catalog.js'
import { ARCADE } from '../game/arcade-core.js'
import '../../arcade/kit/stage.js'

test('counter and neon sign are tappable without attracting ceiling, poster or floor taps', () => {
  const hit = (x, y, z) => globalThis.hitsWillowBar({
    origin: { x: 0, y: 1.4, z: 4.02 }, direction: { x, y, z },
  }, 2.68)
  assert.equal(hit(0, 0, -1), true)
  assert.equal(hit(0, .1, -1), true)
  assert.equal(hit(.09, -.08, -1), true)
  assert.equal(hit(.4, .2, -1), false)
  assert.equal(hit(0, 1, -1), false)
  assert.equal(hit(0, -.3, -1), false)
  assert.equal(hit(-.6, 0, -1), false)
  assert.equal(hit(0, 0, 0), false)
  assert.equal(hit(0, 0, 1), false)
})

test('the room offers every city game exactly once on its own hardware', () => {
  assert.deepEqual(catalog.projects.map(p => p.id), ARCADE.map(stop => stop.id))
  for (const key of ['profile', 'controls', 'crown', 'poster', 'clip']) {
    assert.equal(new Set(catalog.projects.map(p => p[key])).size, 6, key)
  }
  for (const p of catalog.projects) {
    assert.equal(p.local, true)
    assert.equal(p.poster, '/arcade/screens/' + p.id + '.webp')
    assert.equal(p.clip, '/arcade/screens/' + p.id + '.mp4')
  }
  assert.deepEqual(catalog.projects.filter(p => p.clip).map(p => p.id), [
    'borough-gp', 'overtime', 'block-party-brawl', 'dockyard', 'signal-lost', 'dead-wax',
  ])
})

test('room surfaces and game previews have local provenance, licenses and matching content hashes', () => {
  const root = new URL('../../', import.meta.url)
  const manifest = JSON.parse(readFileSync(new URL('world/assets/manifests/willow-arcade.json', root)))
  const paths = new Set(manifest.sources.map(source => source.path))
  for (const file of manifest.licenses) assert.ok(readFileSync(new URL(file, root)).length)
  for (const p of catalog.projects) {
    assert.ok(paths.has(p.poster.slice(1)))
    assert.ok(paths.has(p.clip.slice(1)))
  }
  for (const key of catalog.decor.posters) assert.ok(paths.has('arcade/surfaces/' + key + '.webp'))
  for (const source of manifest.sources) {
    assert.ok(source.author && source.notes)
    assert.ok(['MIT', 'CC0-1.0'].includes(source.license))
    const bytes = readFileSync(new URL(source.path, root))
    assert.equal(bytes.length, source.bytes, source.path)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256, source.path)
  }
})

test('the last frame faces straight into the CRT on phones and widescreens', () => {
  for (const angle of [-1.025, 1.145]) {
    for (const [ratio, fov] of [[390 / 844, 95], [1280 / 800, 54], [21 / 9, 54]]) {
      const spot = { x: 2, z: -3, angle }
      const eye = globalThis.willowShot(spot, ratio, fov)
      const depth = Math.hypot(eye.x - spot.x, eye.z - spot.z)
      assert.ok(depth > .45 && depth < .94)
      assert.equal(eye.yaw, angle)
      assert.ok(Math.abs(eye.x - spot.x - depth * Math.sin(angle)) < 1e-6)
      const half = Math.tan(fov * Math.PI / 360) * (eye.focus + .04)
      assert.ok(half < .28 && half * ratio < .389)
    }
  }
})

test('the camera takes the short turn and squares up before the final push', () => {
  const a = { x: 1, z: -3, y: 1.4, yaw: Math.PI - .1, pitch: 0, focus: 3 }
  const b = { x: 0, z: -1, y: 1.3, yaw: -Math.PI, pitch: -.064, focus: .4 }
  const move = t => globalThis.willowMove(a, b, t, true)
  assert.ok(Math.abs(move(0).x - 1) < 1e-7)
  assert.ok(Math.abs(move(.5).x - .25) < 1e-7)
  assert.ok(Math.abs(move(.5).z + 2) < 1e-7)
  assert.ok(move(.5).yaw > 3.1)
  assert.equal(move(1).z, -1)
  assert.equal(move(1).x, 0)
})
