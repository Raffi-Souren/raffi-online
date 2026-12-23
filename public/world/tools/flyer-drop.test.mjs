import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'

globalThis.location = { search: '?hour=12' }
globalThis.window = { devicePixelRatio: 1 }
globalThis.matchMedia = () => ({ matches: false })
globalThis.screen = { width: 1280, height: 720 }

const { data, state } = await import('../engine/state.js')
const { CollisionWorld, resolveCircle } = await import('../engine/physics.js')
const { buildRoadGraph } = await import('../gen/roads.js')
const { buildDistrict } = await import('../gen/world.js')
const { HENRY_WALL } = await import('../game/flyer-drop.js')
const { initGigs, startGig, dropGig, updateGigs, gigSnapshot, flyerSnapshot } = await import('../game/gigs.js')
const { initRegulars, regularContext, regularMemory, takeOffer, talkToRegular } = await import('../game/regulars.js')
const { advanceDialogue } = await import('../game/dialogue.js')
const { initLife, lifeProfile } = await import('../game/life.js')
const { LIFE_KEY } = await import('../game/life-core.js')
const { getWaypoint, setWaypoint } = await import('../game/hud.js')
for (const key of ['world', 'blocks', 'props', 'dialogue', 'life', 'npcs', 'regulars']) {
  data[key] = JSON.parse(fs.readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}
const gig = data.life.gigs.find(({ id }) => id === 'flyer-drop')
const corner = gig.stops.at(-1)
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v], shopCount: 8 }
const material = new THREE.MeshBasicMaterial()
const materials = new Proxy({}, { get: () => material })

test('Mae’s final delivery hangs a numbered bill, leads to a real DJ set and remembers the headline after reload', () => {
  const stored = new Map(), printed = []
  const context = new Proxy({ fillText: text => printed.push(text) }, { get: (o, key) => o[key] ?? (() => {}) })
  globalThis.document = { getElementById: () => null, querySelector: () => null, createElement: () => ({ getContext: () => context }) }
  globalThis.localStorage = { setItem: (k, v) => stored.set(k, v), getItem: k => stored.get(k) }
  let sets = 0
  function load() {
    initLife()
    const scene = new THREE.Scene()
    initGigs({ scene, cityRoot: scene, freeToRoute: () => !state.mission.active && !gigSnapshot(), patioSets: () => sets })
    initRegulars({ scene, atlas, materials, facts: () => ({ patioSets: sets }) })
    return scene
  }
  function stop(at, dt = 1 / 60) {
    Object.assign(state.player, at)
    state.time += dt
    updateGigs(dt)
  }
  function talk() {
    assert.equal(regularContext().target, 'nell')
    talkToRegular('nell')
    while (advanceDialogue()) {}
    return regularMemory('nell').heard.at(-1)
  }
  const scene = load()
  stop(corner)
  assert.equal(talk(), 'hello')
  assert.equal(regularContext().label, 'TALK', 'there is no venue offer before delivery')
  assert.equal(startGig(gig.id), null)
  for (const spot of gig.stops.slice(0, 4)) stop(spot)
  assert.equal(gigSnapshot().step, 4)
  assert.match(getWaypoint().label, /NELL/)
  dropGig()
  startGig(gig.id)
  stop(gig.start, gig.seconds)
  assert.equal(gigSnapshot(), null)
  assert.equal(lifeProfile().cash, 0)
  assert.equal(flyerSnapshot().visible, false)
  assert.equal(printed.length, 0)

  const deliver = () => {
    assert.equal(startGig(gig.id), null)
    for (const spot of gig.stops) stop(spot)
    assert.equal(gigSnapshot(), null)
  }
  deliver()
  const first = scene.getObjectByName('henry-st-flyer')
  assert.ok(first?.visible && first.material.map.isCanvasTexture)
  assert.ok(printed.includes('OPEN DECKS'))
  assert.equal(flyerSnapshot().edition, 1)
  assert.equal(lifeProfile().cash, 65)
  assert.equal(JSON.parse(stored.get(LIFE_KEY)).gigs[gig.id].wins, 1)
  load()
  assert.equal(flyerSnapshot().edition, 1)
  assert.equal(talk(), 'first-edition')
  const action = regularContext()
  assert.equal(action.label, 'ROUTE')
  state.mission.active = 'crate-dig'
  setWaypoint({ x: -1, z: 1 }, 'CRATE DIG')
  takeOffer(action.target)
  assert.equal(getWaypoint().label, 'CRATE DIG', 'a stale offer cannot take over an active mission')
  state.mission.active = null
  takeOffer(action.target)
  const { x, z } = data.world.interiors.find(({ id }) => id === 'venue').exit
  assert.deepEqual(getWaypoint(), { x, z, label: 'CASA ESTRELLA', source: 'map' })

  sets = 1
  state.frame = 120
  stop(corner)
  assert.equal(flyerSnapshot().headliner, true, 'the patio credit appears without a reload')
  const reloaded = load()
  assert.ok(printed.includes('RAF'))
  assert.equal(talk(), 'patio')
  const poster = reloaded.getObjectByName('henry-st-flyer')
  deliver()
  assert.equal(flyerSnapshot().edition, 2)
  assert.equal(reloaded.getObjectByName('henry-st-flyer'), poster, 'reuses the paper and texture')
  assert.equal(talk(), 'second-edition')
  load()
  assert.equal(flyerSnapshot().edition, 2)
  assert.equal(lifeProfile().cash, 130)
  assert.equal(regularContext().label, 'ROUTE')
})

test('Nell stands on clear paving at the final stop and the flyer sits just off the actual apartment wall', () => {
  const { group, colliders } = buildDistrict(data.world.districts.find(d => d.id === 'heights'), {
    data, atlas, materials, graph: buildRoadGraph(data.world),
  })
  const street = new CollisionWorld()
  street.addAll(colliders)
  const post = data.regulars.people.find(p => p.id === 'nell').posts[0]
  const p = resolveCircle(street, post.x, post.z, .45)
  assert.equal(p.hit, false)
  assert.equal(p.y, post.y)
  assert.ok(Math.hypot(post.x - corner.x, post.z - corner.z) < data.regulars.talkRadius)
  group.updateMatrixWorld(true)
  const { x, z } = HENRY_WALL
  for (const dz of [-.85, .85]) for (const y of [.5, 2.8]) {
    const cast = new THREE.Raycaster(new THREE.Vector3(-406, y, z + dz), new THREE.Vector3(-1, 0, 0))
    const wall = cast.intersectObject(group)[0]
    assert.ok(wall && x > wall.point.x && x - wall.point.x < .06)
  }
})
