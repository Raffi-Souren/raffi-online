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
  for (const key of ['profile', 'controls', 'crown', 'poster']) {
    assert.equal(new Set(catalog.projects.map(p => p[key])).size, 6, key)
  }
  for (const p of catalog.projects) {
    assert.equal(p.local, true)
    assert.equal(p.poster, '/arcade/screens/' + p.id + '.webp')
  }
  assert.deepEqual(catalog.projects.filter(p => p.clip).map(p => p.id), ['borough-gp'])
})

test('room surfaces and game previews have local provenance, licenses and matching content hashes', () => {
  const root = new URL('../../', import.meta.url)
  const manifest = JSON.parse(readFileSync(new URL('world/assets/manifests/willow-arcade.json', root)))
  const paths = new Set(manifest.sources.map(source => source.path))
  for (const file of manifest.licenses) assert.ok(readFileSync(new URL(file, root)).length)
  for (const p of catalog.projects) {
    assert.ok(paths.has(p.poster.slice(1)))
    if (p.clip) assert.ok(paths.has(p.clip.slice(1)))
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
