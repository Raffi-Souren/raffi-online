import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { BOOTH } from '../game/block-party-core.js'

globalThis.location = { search: '' }
globalThis.window = new EventTarget()
globalThis.matchMedia = () => ({ matches: false })
globalThis.screen = { width: 390, height: 844 }
const { initParty, openParty, endParty, stepParty, resetParty, partyContext, partyPeople, partySnapshot, partyView } = await import('../game/block-party.js')
const { initRegulars, regularSpot, updateRegulars } = await import('../game/regulars.js')
const { createActorBatcher } = await import('../engine/actor-batching.js')
const { actorCollisionBodies } = await import('../engine/actor-collisions.js')
const { state, data } = await import('../engine/state.js')
const { makePed } = await import('../gen/peds.js')

for (const name of ['npcs', 'regulars', 'world', 'blocks', 'vehicles', 'missions']) {
  data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}

function start() {
  const scene = new THREE.Scene()
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const materials = { actor: new THREE.MeshBasicMaterial() }
  const options = { scene, atlas, materials }
  initRegulars(options)
  initParty(options)
  resetParty(false)
  Object.assign(state.player, BOOTH)
  state.grade.current = 'night'
  return options
}

test('the five friends and regulars join the block, the bus and truck stop traffic, and teardown releases them', t => {
  const { scene, atlas, materials } = start()
  const batcher = createActorBatcher(scene)
  t.after(() => { resetParty(false); batcher.dispose() })
  const job = data.missions.missions.find(m => m.id === 'blackout')
  const points = job.objectives.find(o => o.kind === 'goto').points
  const stop = points.find(p => p.station === 'block-party')
  assert.deepEqual({ x: stop.x, z: stop.z }, BOOTH)
  const cast = points.filter(p => p.relay).map(({ who }) => {
    const ped = makePed(data.npcs, who.archetype, who.id, materials.actor, atlas, data.blocks.vertexLighting)
    scene.add(ped)
    return { ped }
  })
  openParty()
  partyPeople(cast)
  partyPeople(cast)
  stepParty(1 / 60)
  assert.deepEqual(partySnapshot(), { held: true, open: false, recurring: false, friends: 5, regulars: 5, dancers: 14, rides: 2 })
  assert.equal(partyContext(), null)
  const bodies = actorCollisionBodies(scene.children, BOOTH.x, 102, null, 16)
  assert.equal(bodies.filter(b => b.tag === 'vehicle').length, 2)
  const crowd = scene.children.filter(child => child.userData.clubPose)
  assert.equal(crowd.length, 24)
  assert.ok(crowd.every(ped => ped.userData.storyCharacter || cast.some(friend => friend.ped === ped)))
  const hands = Array.from(regularSpot('bea').ped.userData.instancePose)
  updateRegulars(1 / 60)
  assert.deepEqual(Array.from(regularSpot('bea').ped.userData.instancePose), hands, 'street idle overwrote the dance')
  const props = scene.getObjectByName('Bedford Street · string lights')
  assert.equal(props.children.length, 4)
  const triangles = props.children.filter(mesh => mesh.isMesh).reduce((sum, { geometry }) =>
    sum + (geometry.index?.count ?? geometry.attributes.position.count) / 3, 0)
  assert.ok(triangles < 2500)
  const poses = crowd.map(ped => ped.position.clone())
  for (const aspect of [390 / 844, 1280 / 800]) {
    const view = partyView({ beat: 2, energy: .9, cheer: true }, aspect)
    view.updateMatrixWorld()
    batcher.update(view)
    const face = poses.map(p => p.clone().add(new THREE.Vector3(0, 1.6, 0)).project(view))
    const visible = face.filter(v => Math.abs(v.x) < 1 && v.y > .22 && v.y < .85 && v.z < 1)
    assert.ok(visible.length >= (aspect < 1 ? 6 : 16), visible.length + ' faces above the lanes')
    assert.ok(batcher.stats.batches <= 16 && batcher.stats.triangles < 45000)
  }
  assert.deepEqual(crowd.map(ped => ped.position), poses)
  const regular = regularSpot('bea').ped
  let released = 0
  for (const { ped } of cast) ped.geometry.addEventListener('dispose', () => released++)
  endParty(false)
  assert.equal(released, 5)
  assert.ok(cast.every(({ ped }) => !ped.parent))
  assert.equal(regular.userData.clubPose, undefined)
  assert.equal(partySnapshot().recurring, false)
  assert.ok(!scene.children.some(m => m.userData.clubPose || m.userData.archetype))
})

test('at night a win or an old completed save brings six dancers back, leaving the shop door and street clear', t => {
  start()
  t.after(() => resetParty(false))
  for (const restore of [() => endParty(true), () => resetParty(true)]) {
    restore()
    stepParty()
    assert.equal(partySnapshot().dancers, 6)
    assert.equal(partySnapshot().rides, 0)
    assert.equal(partyContext(), null)
    state.player.z = 110.6
    assert.equal(partyContext().kind, 'party-encore')
    state.mode = 'vehicle'
    assert.equal(partyContext(), null)
    state.mode = 'foot'
    state.grade.current = 'haze'
    stepParty()
    assert.equal(partySnapshot().dancers, 0)
    state.grade.current = 'night'
    resetParty(false)
    stepParty()
    assert.equal(partySnapshot().dancers, 0)
    Object.assign(state.player, BOOTH)
  }
})

test('the six guests leave a path between loose groups and keep dancing across radio bar lines', t => {
  const { scene } = start()
  const before = { ...state.radio }
  t.after(() => { resetParty(false); Object.assign(state.radio, before) })
  resetParty(true)
  Object.assign(state.radio, { on: true, bar: 0, beat: 3, beatPhase: .99 })
  stepParty()
  const guests = scene.children.filter(o => o.userData.clubPose)
  assert.equal(guests.length, 6)
  const poses = guests.map(o => o.userData.clubPose)
  const steps = poses.map(p => p.step)
  const spots = guests.map(o => o.position.clone())
  Object.assign(state.radio, { bar: 1, beat: 0, beatPhase: .01 })
  stepParty()
  for (const [i, pose] of poses.entries()) {
    const delta = pose.step - steps[i]
    assert.ok(delta > 0 && delta < .08, 'guest ' + i + ' snapped by ' + delta + ' radians')
    const { x, z } = spots[i]
    assert.ok(Math.abs(x - BOOTH.x) > 1 && z > 106.2 && z < 110)
    assert.ok(spots.slice(i + 1).every(other => other.distanceTo(spots[i]) > 1))
  }
  assert.deepEqual(guests.map(o => o.position), spots)
  const depths = spots.map(p => p.z)
  assert.ok(Math.max(...depths) - Math.min(...depths) > 1, 'guests stand in a straight line')
  assert.ok(new Set(poses.map(p => p.energy)).size >= 3, 'every guest moves at full strength together')
})

test('the suppressed radio gives way to the band, then the decks. A walk-off keeps the set open for a retry', async t => {
  const { scene } = start()
  const audio = await import('../engine/audio.js')
  const { PARTY_STATION, isPartySet } = await import('../game/block-party.js')
  const { initSetTime, debugPlaySetTime, setTimeSnapshot, liveFloor } = await import('../game/set-time.js')
  class Element extends EventTarget {
    classList = { add() {}, remove() {}, toggle() {} }
    style = { setProperty() {} }
    dataset = {}
    setAttribute() {}
    removeAttribute() {}
    focus() {}
    append() {}
    querySelectorAll() { return [] }
    getContext() { return null }
  }
  const elements = new Map()
  const el = id => {
    if (!elements.has(id)) elements.set(id, new Element())
    return elements.get(id)
  }
  globalThis.document = Object.assign(new EventTarget(), { getElementById: el, createElement: () => new Element() })
  globalThis.requestAnimationFrame = fn => fn()
  window.parent = window
  t.after(() => {
    resetParty(false)
    audio.stopLoop()
    delete globalThis.requestAnimationFrame
    delete globalThis.document
    state.radio.on = state.radio.blackout = false
  })
  let page = 10
  t.mock.method(performance, 'now', () => page * 1000)
  initSetTime()
  openParty()
  state.radio.blackout = state.radio.on = true
  state.radio.beat = 13
  audio.startLoop({ bpm: 120, beats: 16, instruments: {}, lead: 0 })
  audio.setLoopPart('night:drums', [{ beat: 0, part: 'kick' }])
  page += .25
  stepParty()
  const dancer = scene.children.find(child => child.userData.clubPose?.index === 10)
  const pose = dancer.userData.clubPose.step
  page += .5
  stepParty()
  assert.ok(Math.abs(dancer.userData.clubPose.step - pose - Math.PI / 2) < .001)
  const results = []
  const begin = () => PARTY_STATION.open({}, result => results.push(result))
  begin()
  assert.ok(isPartySet() && liveFloor())
  assert.equal(audio.loopParts(), null)
  assert.equal(setTimeSnapshot().length, 64)
  el('st-back').dispatchEvent(new Event('click'))
  assert.deepEqual(results, [null])
  for (const how of ['empty', 'clean']) {
    begin()
    debugPlaySetTime(how)
    el('st-continue').dispatchEvent(new Event('click'))
    assert.equal(results.at(-1).clean, how === 'clean')
    assert.equal(isPartySet(), false)
  }
  begin()
  PARTY_STATION.close()
  assert.equal(results.length, 3)
  assert.equal(state.radio.on, true)
  assert.equal(setTimeSnapshot().open, false)
})
