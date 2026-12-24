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
  for (const key of ['missions', 'blocks', 'props', 'world', 'dialogue', 'radio', 'field-notes', 'life', 'npcs']) {
    data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
  }
  const text = { textContent: '' }
  initDialogue({ text })
  initMissions({
    scene: new THREE.Scene(), vehicles: [], spawnVehicle: () => null,
    materials: { alpha: new THREE.MeshBasicMaterial() },
    atlas: { uv: () => ({}), uvAt: (_, u, v) => [u, v] },
  })
  const line = () => { updateDialogue(10); return text.textContent }
  const mission = data.missions.missions.find(m => m.id === 'crate-dig')
  const saved = { completed: ['deal-clock'], activeMission: mission.id }
  restoreMissionProgress(saved)
  const original = line()
  assert.match(original, /^Six pressings, one song/)
  assert.doesNotMatch(original, /Subway Warmth/)
  restoreMissionProgress(saved, { restart: false })
  let checkpoint
  bus.on('mission-checkpoint', () => { checkpoint = missionSnapshot() })
  completeCrateQuest(mission)
  const fresh = line()
  for (const title of ['Subway Warmth', 'Docks After Dark', 'Last Train Home', 'Six pressings']) {
    assert.ok(fresh.includes(title), fresh)
  }
  assert.equal(checkpoint.active, mission.id)
  assert.equal(checkpoint.status, 'briefing')
  assert.deepEqual(checkpoint.completed, ['deal-clock', 'crate-quest'])
  const reload = { completed: checkpoint.completed, activeMission: checkpoint.active }
  restoreMissionProgress(reload)
  assert.equal(line(), fresh)
  window.parent = window
  restoreMissionProgress(reload)
  assert.equal(line(), original)
})
