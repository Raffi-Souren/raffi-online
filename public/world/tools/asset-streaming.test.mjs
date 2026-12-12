import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { createNearCharacters } from '../engine/near-characters.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { data } = await import('../engine/state.js')
const { addUrbanProps } = await import('../engine/urban-assets.js')
const { CollisionWorld, resolveCircle } = await import('../engine/physics.js')
const { createActorBatcher } = await import('../engine/actor-batching.js')
const { makePed } = await import('../gen/peds.js')
const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
const npcs = read('npcs')
const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
const material = new THREE.MeshStandardMaterial({ vertexColors: true })
const state = { seed: 'FIXED', player: { x: 0, z: 0 } }
const flush = () => new Promise(resolve => setImmediate(resolve))

function deferred() {
  let resolve, reject
  const promise = new Promise((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

function actor(id, x) {
  const ped = makePed(npcs, 'commuter', id, material, atlas, {}, { includeShadow: false })
  ped.userData.appearanceId = id
  ped.position.x = x
  return ped
}

function template() {
  const scene = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), material))
  return { scene, animations: [new THREE.AnimationClip('idle', 1, [])] }
}

test('bin colliders and matching stand-ins exist before loading, even with one missing detail level', async () => {
  data.world = read('world')
  const scene = new THREE.Scene(), collision = new CollisionWorld()
  const requests = [], near = deferred()
  const stream = addUrbanProps(scene, collision, { loadAsync: async url => {
    requests.push(url)
    if (url.endsWith('lod1.glb')) throw new Error('missing far asset')
    return near.promise
  } })
  assert.equal(requests.length, 0)
  const bins = data.world.heroProps.filter(p => p.asset === 'metal-trash-can')
  const bodies = [...collision.all]
  assert.deepEqual(bodies.map(p => p.tag), bins.map(p => p.id))
  const arrival = stream()
  assert.equal(requests.length, 2)
  const resolve = () => bins.map(p => resolveCircle(collision, p.x + .1, p.z, .5))
  const before = resolve()
  assert.ok(before.every(p => p.hit))
  const first = scene.getObjectByName('urban-prop:' + bins[0].id)
  assert.ok(first.levels.every(l => l.object.children[0].isMesh))
  const far = first.levels[1].object.children[0]
  const model = template()
  near.resolve(model)
  await arrival
  assert.equal(first.levels[0].object.children[0].children[0].geometry, model.scene.children[0].geometry)
  assert.equal(first.levels[1].object.children[0], far)
  assert.deepEqual(resolve(), before)
  assert.deepEqual(collision.all, bodies)
})

test('visible pedestrians stream nearest-first with collisions and live batches intact on slow or failed files', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(read('population')))
  const scene = new THREE.Scene()
  const [a, b, c, offscreen] = [actor('ari', 2), actor('noah', 3), actor('inez', 4), actor('rosa', 300)]
  scene.add(offscreen, c, b, a)
  const batcher = createActorBatcher(scene)
  const requests = []
  const first = deferred(), second = deferred()
  const cast = await createNearCharacters(scene, { loadTemplate: async (id, lod) => {
    requests.push([id, lod])
    if (lod === 'near') throw new Error('no close detail')
    return id === 'ari' ? first.promise : id === 'noah' ? second.promise : template()
  } })
  assert.equal(requests.length, 0)
  const bodies = () => actorCollisionBodies(scene.children, 0, 0).map(p => [p.source.uuid, p.x, p.z])
  const before = bodies()
  assert.equal(before.length, 3)
  assert.equal(batcher.update().visible, 4)
  cast.update(.016, { ...state, interior: 'shop' })
  assert.equal(requests.length, 0)
  cast.update(.016, state)
  cast.update(.016, state)
  assert.deepEqual(requests, [['ari', 'far'], ['noah', 'far']])
  assert.equal(cast.stats.proxies, 3)
  assert.equal(batcher.update().visible, 4)
  assert.deepEqual(bodies(), before)
  first.resolve(template())
  second.reject(new Error('missing far asset'))
  await flush()
  cast.update(.016, state)
  assert.equal(cast.stats.far, 1)
  assert.equal(batcher.update().visible, 3)
  assert.equal(a.userData.presentationReplaced, true)
  assert.equal(b.userData.presentationReplaced, undefined)
  assert.deepEqual(bodies(), before)
  await flush()
  for (let i = 0; i < 5; i++) {
    cast.update(.016, state)
    await flush()
  }
  assert.equal(cast.stats.far, 2)
  assert.equal(cast.stats.proxies, 1)
  assert.equal(cast.stats.near, 0)
  assert.equal(batcher.update().visible, 2)
  assert.equal(requests.length, 5, 'failed files are not retried each frame and hidden people never fetch')
  assert.equal(requests.some(([id]) => id === 'rosa'), false)
  assert.deepEqual(bodies(), before)
  // Force a material rebind and retirement after the skinned handoff.
  material.needsUpdate = true
  batcher.update()
  scene.remove(a)
  cast.update(.016, state)
  batcher.update()
  assert.equal(a.layers.mask, 1)
  assert.equal(a.userData.presentationReplaced, undefined)
  cast.dispose()
  assert.equal(batcher.update().visible, 3)
  batcher.dispose()
})

test('a rig completing after a save replaces the cast cannot revive a retired actor', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(read('population')))
  const scene = new THREE.Scene(), ped = actor('ari', 1), detail = deferred()
  scene.add(ped)
  const cast = await createNearCharacters(scene, { loadTemplate: async (id, lod) => lod === 'near' ? detail.promise : template() })
  cast.update(.016, state)
  await flush()
  cast.update(.016, state)
  assert.equal(cast.stats.far, 1)
  scene.remove(ped)
  cast.update(.016, state)
  detail.resolve(template())
  await flush()
  assert.equal(scene.getObjectByName('near-characters').children.length, 0)
  assert.equal(ped.layers.mask, 1)
  cast.dispose()
})
