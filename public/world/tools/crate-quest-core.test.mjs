import assert from 'node:assert/strict'
import test from 'node:test'
import { CRATE_QUEST_MESSAGE, crateQuestContext, isCrateQuestReturn } from '../game/crate-quest-core.js'

const playerState = () => ({ mode: 'foot', interior: null, mission: { active: null } })
const point = { x: -60, z: 112 }

test('crate discovery uses the authored shop arrival and does not replace active missions', () => {
  assert.deepEqual(crateQuestContext(playerState(), point, false, false), {
    ...point, radius: 5, label: 'DIG', prompt: 'DIG THE BACK-ROOM CRATES', kind: 'crate-quest',
  })
  for (const state of [
    { ...playerState(), mode: 'vehicle' },
    { ...playerState(), interior: { id: 'club' } },
    { ...playerState(), mission: { active: 'crate-dig' } },
  ]) assert.equal(crateQuestContext(state, point, false, false), null)
  assert.equal(crateQuestContext(playerState(), point, true, false), null)
  assert.equal(crateQuestContext(playerState(), point, false, true), null)
  assert.equal(crateQuestContext(playerState(), null, false, false), null)
})

test('the shop yields its shared marker to Crate Dig and returns after the mission', () => {
  const shop = (available) => crateQuestContext(playerState(), point, false, false, available)
  assert.equal(shop(['deal-clock']).kind, 'crate-quest')
  assert.equal(shop(['crate-dig']), null)
  assert.equal(shop(['set-time']).kind, 'crate-quest')
  assert.equal(crateQuestContext(playerState(), point, false, true, ['set-time']), null)
})

test('only the same-origin parent may return from the currently open quest', () => {
  const parent = {}
  const origin = 'https://raffi.computer'
  const event = { source: parent, origin, data: { type: CRATE_QUEST_MESSAGE, action: 'complete' } }
  assert.equal(isCrateQuestReturn(event, parent, origin, true), true)
  assert.equal(isCrateQuestReturn({ ...event, data: { ...event.data, action: 'exit' } }, parent, origin, true), true)
  assert.equal(isCrateQuestReturn(event, parent, origin, false), false)
  assert.equal(isCrateQuestReturn({ ...event, source: {} }, parent, origin, true), false)
  assert.equal(isCrateQuestReturn({ ...event, origin: 'https://elsewhere.example' }, parent, origin, true), false)
  for (const data of [null, [], {}, { ...event.data, action: 'open' }, { ...event.data, score: 999 }, { ...event.data, type: 'other' }]) {
    assert.equal(isCrateQuestReturn({ ...event, data }, parent, origin, true), false)
  }
})

test('first Crate Dig starts in pixels but resumed, completed and standalone jobs keep their 3D entrance', async () => {
  const { firstCrateDig } = await import('../game/crate-quest-core.js')
  const ask = (completed, id = 'crate-dig', host = true) => firstCrateDig(id, new Set(completed), host)
  assert.equal(ask(['deal-clock']), true)
  assert.equal(ask(['deal-clock', 'crate-quest']), false)
  assert.equal(ask(['deal-clock', 'crate-dig']), false, 'older saves might have skipped the hunt')
  assert.equal(ask(['deal-clock'], 'crate-dig', false), false, 'no React host in standalone mode')
  assert.equal(ask([], 'deal-clock'), false)
})

test('Bea remembers Mara’s set at the handoff and on Continue, only in the hosted hunt', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1, parent: {} }
  globalThis.screen = { width: 375, height: 507 }
  globalThis.document = { getElementById: () => null }
  const { readFileSync } = await import('node:fs')
  const THREE = await import('three')
  const { data, bus } = await import('../engine/state.js')
  const { initDialogue, updateDialogue } = await import('../game/dialogue.js')
  const { initMissions, completeCrateQuest, missionSnapshot, restoreMissionProgress } = await import('../game/missions.js')
  const { spawnVehicle } = await import('../game/player.js')
  const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
  const { makeBuilderSet } = await import('../gen/builder.js')
  const { buildMusicVenue } = await import('../gen/brooklyn.js')
  for (const key of ['missions', 'blocks', 'props', 'world', 'dialogue', 'radio', 'field-notes', 'life', 'npcs', 'vehicles']) {
    data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
  }
  const text = { textContent: '' }
  initDialogue({ text })
  const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
  const vehicles = [], collision = new CollisionWorld()
  const shop = data.world.landmarks.find(l => l.id === 'record-store')
  const builders = makeBuilderSet({}, atlas)
  collision.addAll(buildMusicVenue(builders, atlas, data.props, shop))
  const paving = new THREE.Mesh(builders.opaque.build(), new THREE.MeshBasicMaterial())
  initMissions({
    scene: new THREE.Scene(), vehicles, collision, spawnVehicle, atlas,
    materials: { alpha: new THREE.MeshBasicMaterial(), actor: new THREE.MeshBasicMaterial() },
  })
  function checkLoaner() {
    assert.equal(vehicles.length, 1)
    const [ride] = vehicles
    assert.equal(ride.kind, 'scooter')
    const { mesh } = ride
    for (const { pivot } of mesh.userData.wheels) {
      const hub = mesh.localToWorld(new THREE.Vector3().copy(pivot))
      const bottom = hub.y - mesh.userData.wheelRadius
      const ground = new THREE.Raycaster(hub, new THREE.Vector3(0, -1, 0)).intersectObject(paving)[0].point.y
      assert.ok(Math.abs(bottom - ground) < 1e-6, `Arc 22 tire at ${bottom} m before mounting on B-Side's ${ground} m paving`)
    }
    stepVehicle(ride, ride.handling, { throttle: 0, brake: 0, steer: 0 }, 1 / 60, collision)
    assert.equal(mesh.position.y, ride.y, 'the first physics step must not lift the scooter')
  }
  const line = () => { updateDialogue(10); return text.textContent }
  const mission = data.missions.missions.find(m => m.id === 'crate-dig')
  const saved = { completed: ['deal-clock'], activeMission: mission.id }
  restoreMissionProgress(saved)
  const original = line()
  assert.match(original, /^Six pressings, one song/)
  assert.doesNotMatch(original, /Loran’s Dance|Al Elnim|Dolphin Dream|Subway Warmth/)
  restoreMissionProgress(saved, { restart: false })
  let checkpoint
  bus.on('mission-checkpoint', () => { checkpoint = missionSnapshot() })
  completeCrateQuest(mission)
  checkLoaner()
  const fresh = line()
  for (const title of ['Loran’s Dance', 'Al Elnim', 'Dolphin Dream', 'Six pressings']) {
    assert.ok(fresh.includes(title), fresh)
  }
  assert.equal(checkpoint.active, mission.id)
  assert.equal(checkpoint.status, 'briefing')
  assert.deepEqual(checkpoint.completed, ['deal-clock', 'crate-quest'])
  const reload = { completed: checkpoint.completed, activeMission: checkpoint.active }
  restoreMissionProgress(reload)
  checkLoaner()
  assert.equal(line(), fresh)
  window.parent = window
  restoreMissionProgress(reload)
  assert.equal(line(), original)
})
