import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { data, state } = await import('../engine/state.js')
const { buildAtlas } = await import('../gen/atlas.js')
const { makeBuilderSet, meshesFrom } = await import('../gen/builder.js')
const { buildLandmarks } = await import('../gen/world.js')
const { makePropObject } = await import('../gen/props.js')
const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { initNpcSim, updateNpcSim, npcActivitySnapshot, disposeNpcSim } = await import('../game/npc-sim.js')
for (const key of ['blocks', 'dialogue', 'missions', 'npcs', 'props', 'world']) {
  data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}
const job = data.missions.missions.find(m => m.id === 'deal-clock')

// Exercise real atlas allocation as well as the scene. A miss silently samples white.
const text = []
const ctx = new Proxy({ getImageData: () => ({ data: [] }), fillText: s => text.push(s) },
  { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) })
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
const atlas = buildAtlas(data.blocks, data.dialogue)
delete globalThis.document
const materials = Object.fromEntries(['opaque', 'alpha', 'emissive', 'actor'].map(k => [k, new THREE.MeshBasicMaterial()]))
const set = makeBuilderSet(data.blocks.vertexLighting, atlas)
const solids = buildLandmarks(set, atlas, data.props, data.world, 'downtown')
const collision = new CollisionWorld()
collision.addAll(solids)
const group = meshesFrom(set, materials)
const hit = (origin, dir, far = 40) =>
  new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir), 0, far).intersectObject(group)

test('Fulton has a dispatch counter, two recessed shopfronts and working lights at street level', () => {
  assert.ok(text.includes('NICO’S DISPATCH') && text.includes('FULTON COFFEE') && text.includes('NIGHT SHIFT PRESS'))
  const booth = solids.find(c => c.tag === 'dispatch')
  assert.ok(booth && Math.hypot(booth.x - job.marker.x, booth.z - job.marker.z) < 14)
  assert.ok(resolveCircle(collision, booth.x, booth.z, .4).hit)
  const front = booth.z + booth.hz
  const counter = hit([booth.x, 1, -250], [0, 0, -1])[0]
  assert.ok(Math.abs(counter.point.z - front) < .05)
  const glass = hit([booth.x, 1.65, -250], [0, 0, -1]).find(h => h.object.material === materials.opaque)
  assert.ok(glass.point.z < front - .3)
  for (const x of [34, 86]) {
    const window = hit([x + 2, 1.5, -247], [0, 0, 1], 6).find(h => h.object.material === materials.opaque)
    assert.ok(window?.point.z > -242.4, 'display has depth behind the glass')
    assert.ok(atlas.lightSources.some(p => p.type === 'shop' && Math.hypot(p.x - x, p.z + 243) < 4))
  }
  assert.ok(atlas.lightSources.some(p => p.type === 'shop' && Math.hypot(p.x - booth.x, p.z - front) < 2))
})

test('the plaza is paved from the Court St approach to the loaner and clear through both lobby doors', () => {
  for (const [x, z] of [[-85, -254], [0, -250], [60, -250], [72, -258], [100, -258], [175, -275]]) {
    const paved = hit([x, .1, z], [0, -1, 0], .1)[0]
    assert.ok(paved && paved.point.y <= .03, 'flush paving at ' + [x, z])
  }
  for (const [a, b, radius] of [
    [job.marker, job.startVehicle.at, .5],
    [job.startVehicle.at, { x: 200, z: -258 }, 1.6],
    [job.startVehicle.at, { x: 200, z: -294 }, 1.6],
    [{ x: 60, z: -194 }, job.marker, 1.6],
    [{ x: 0, z: -250 }, job.marker, 1.6],
    [{ x: 220, z: -250 }, job.marker, 1.6],
  ]) {
    assert.equal(moveCircle(collision, a.x, a.z, b.x - a.x, b.z - a.z, radius).hit, false)
  }
  assert.ok(solids.some(c => c.tag === 'bench') && solids.some(c => c.tag === 'planter-tree'))
})

test('the on-street mission cue leaves eye level clear while the distant beacon handles navigation', () => {
  const mark = makePropObject(atlas, data.props, 'mission-marker', materials, data.blocks.vertexLighting)
  const bounds = new THREE.Box3().setFromObject(mark)
  assert.ok(bounds.max.y < .5 && bounds.max.x >= 1.8, 'no second post over the player')
  assert.notEqual(atlas.uv('gold-record'), atlas.uv('white'))
  assert.equal(mark.children.length, 1)
})

test('the same 16 mobile residents include a delivery stop and an errand inside a Fulton shop', t => {
  t.after(disposeNpcSim)
  Object.assign(state.player, job.marker)
  state.mode = 'foot'
  initNpcSim({ scene: new THREE.Scene(), materials, atlas, collision, seed: 'FIXED' })
  assert.equal(npcActivitySnapshot().length, 16)
  const seen = new Set()
  for (let i = 0; i < 80 * 60; i++) {
    updateNpcSim(1 / 60, { hour: 14 })
    if (i % 12) continue
    const courier = npcActivitySnapshot().find(a => a.activity === 'fulton-shift')
    assert.ok(courier, 'Fulton only has passers-by on desktop')
    assert.equal(courier.recoveries, 0)
    if (courier.verb === 'enter' && !courier.visible) seen.add('inside')
    if (courier.verb === 'talk' && courier.visible) seen.add('counter')
  }
  assert.deepEqual(seen, new Set(['inside', 'counter']))
})

test('the complete downtown landmark set stays within 3,000 triangles using shared city batches', () => {
  assert.ok(set.triangleCount + (atlas.foliageSources?.length ?? 0) * 4 <= 3000)
  assert.ok(group.children.every(m => Object.values(materials).includes(m.material)))
})

test('the record stays on its own landing when Raf jumps or approaches a raised curb', async t => {
  const { initMissions, updateMissions } = await import('../game/missions.js')
  const previous = data.missions.missions
  t.after(() => { data.missions.missions = previous })
  const scene = new THREE.Scene()
  const ground = new CollisionWorld()
  ground.add({ type: 'ramp', x: 10, z: 20, w: 8, d: 5, baseHeight: .22, h: 0, tag: 'pavement' })
  data.missions.missions = [{ ...job, marker: { x: 10, z: 20 } }]
  Object.assign(state.player, { x: 10, z: 30, y: 0 })
  initMissions({ scene, materials, atlas, collision: ground })
  const marker = scene.getObjectByName('active-mission-marker')
  assert.equal(marker.position.y, .26)
  Object.assign(state.player, { z: 20, y: 1.2 })
  updateMissions(1 / 60)
  assert.equal(marker.position.y, .26)
  assert.equal(scene.getObjectByName('mission-beacon-xray').visible, false)
  Object.assign(state.player, { z: 200, y: 0 })
  updateMissions(1 / 60)
  assert.equal(scene.getObjectByName('mission-beacon-xray').visible, true)
})

test('an attendant works the window, points out the record and remembers completed deliveries', async () => {
  const { initRegulars, regularSpot, regularContext, updateRegulars } = await import('../game/regulars.js')
  const { emptyMemory, talkTo } = await import('../game/regulars-core.js')
  data.regulars = JSON.parse(readFileSync(new URL('../data/regulars.json', import.meta.url)))
  Object.assign(state.player, job.marker)
  state.mode = 'foot'
  initRegulars({ scene: new THREE.Scene(), materials, atlas })
  const post = regularSpot('sol')
  assert.ok(post?.ped.visible)
  assert.equal(regularContext(), null, 'no competing action on the record')
  const booth = solids.find(c => c.tag === 'dispatch')
  const front = booth.z + booth.hz
  assert.ok(post.z < front - .4 && post.z > front - .7)
  // Check the approach angle as well as straight on. A mullion in front
  // of the face makes this feel like an empty window on the walk east.
  for (const origin of [[31, 3, -250], [54, 1.7, -253]]) {
    const delta = new THREE.Vector3(post.x, 1.7, post.z).sub(new THREE.Vector3(...origin))
    const far = delta.length()
    assert.equal(hit(origin, delta.normalize().toArray(), far).length, 0)
  }
  Object.assign(state.player, { x: post.x, z: front + 1 })
  updateRegulars(1 / 60)
  assert.equal(regularContext()?.target, 'sol')
  assert.equal(post.ped.userData.animationState, 'talk')
  const sol = data.regulars.people.find(p => p.id === 'sol')
  const first = talkTo(emptyMemory(), sol)
  assert.match(first.line.say.join(' '), /gold record/i)
  const back = talkTo(first.memory, sol, { completed: [job.id] })
  assert.equal(back.line.when.done, job.id)
})

test('the walk past the window and the far service lane have tree shade and lit edges', () => {
  for (const x of [46, 80, 129, 167]) {
    const z = x < 100 ? -250 : -258 - (x - 100) * .255
    const near = p => Math.hypot(p.x - x, p.z - z) < 11
    const tree = solids.find(c => c.tag === 'planter-tree' && near(c))
    assert.ok(tree, 'tree at ' + x)
    assert.ok(atlas.foliageSources.some(near))
    assert.ok(hit([tree.x, .09, tree.z - 1.6], [0, -1, 0], .09).some(h => h.object.material === materials.alpha), 'shade beyond the planter')
  }
  assert.ok(atlas.lightSources.some(p => p.x > 129 && p.type === 'street'))
  for (const x of [114, 149, 182, 204]) {
    const z = -258 - (x - 100) * .255
    for (const off of [-5, 5]) assert.ok(hit([x, .09, z + off], [0, -1, 0], .09).some(h => h.object.material === materials.opaque))
  }
})

test('desktop errands start on the plaza and carry on through both lobby doors', t => {
  t.after(disposeNpcSim)
  Object.assign(state.player, { x: 37, z: -250 })
  state.mode = 'foot'
  initNpcSim({ scene: new THREE.Scene(), materials, atlas, collision, seed: 'FIXED', desktop: true })
  assert.equal(npcActivitySnapshot().length, 32)
  const errands = () => npcActivitySnapshot().filter(a => ['campus-coffee', 'campus-tour'].includes(a.activity))
  assert.equal(errands().filter(a => a.visible && a.x > 37 && a.z < -243).length, 2)
  const lobby = new Set(), shops = new Set()
  for (let i = 0; i < 85 * 60; i++) {
    updateNpcSim(1 / 60, { hour: 14 })
    if (i % 15) continue
    assert.equal(npcActivitySnapshot().find(a => a.activity === 'fulton-shift').recoveries, 0)
    for (const a of errands()) {
      assert.equal(a.recoveries, 0)
      if (a.z > -230) lobby.add(a.activity)
      if (a.verb === 'buy') shops.add(a.activity)
    }
  }
  assert.equal(shops.size, 2)
  assert.deepEqual(lobby, shops)
})

test('the café lights span the plaza above head height without obscuring the record', () => {
  const eye = [31, 3.4, -250]
  const toward = new THREE.Vector3(job.marker.x, .08, job.marker.z).sub(new THREE.Vector3(...eye))
  const far = toward.length()
  assert.equal(hit(eye, toward.normalize().toArray(), far).length, 0)
  const lamps = hit([37, 3.32, -250], [1, 0, 0], 15)
  assert.ok(lamps.some(h => h.object.material === materials.emissive))
})
