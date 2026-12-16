import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import {
  LAST_RECORD_KEY, RACE_RESULT, TESS_CRATE, FLYER_BOARD, TAG_SPOT, TESS_SPOT, RACE_STOP, TAG_POINT_LIMIT, TAG_STROKE_LIMIT, canStartTagStroke,
  emptyLastRecord, validateLastRecord, loadLastRecord, storeLastRecord, createChallenge, raceChallengePrompt,
  checkRaceResult, applyRaceResult, raceSessionNews, flyerGain, hangFlyer, tagFlyer, chooseStake, tagPaintPercent, tagPointCount,
} from '../game/last-record-core.js'
import { SAVE_SLOTS, SAVE_PREFIX, SAVE_VERSION, validateSaveRecord } from '../game/save-core.js'
import { arcadeContext } from '../game/arcade-core.js'

const parent = { name: 'host' }
const origin = 'https://raffi.test'
const challengeId = 'c-0123456789ab'
const splits = [9840, 13020, 4310, 4250]
const tess = [10120, 12960, 4480, 4380]
const sum = values => values.reduce((a, b) => a + b, 0)

function result(overrides = {}) {
  return {
    kind: 'borough-sprint', v: 1, challenge: challengeId, race: 'r-' + Math.random().toString(16).slice(2, 14).padEnd(12, '0'),
    stake: TESS_CRATE[0].id, won: true, time: sum(splits), rival: sum(tess), splits: [...splits], rivalSplits: [...tess],
    verdict: 'Gained 0.3s on Tess at the pier.', sector: 0, best: true, ...overrides,
  }
}
const message = (value, from = parent, at = origin) => ({ source: from, origin: at, data: { type: RACE_RESULT, result: value } })
const pendingFor = memory => createChallenge(memory, true, challengeId)

class MemoryStorage {
  constructor() { this.map = new Map() }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null }
  setItem(key, value) { this.map.set(key, String(value)) }
}

const layers = () => [0, 1].map(i => ({ offset: { x: i ? -2 : 3, y: 1 }, coverage: Array(48).fill(.94) }))

test('the last dot in a short stroke counts toward the same paint percentage on reload', () => {
  const tags = [{ c: 5, s: 0, p: Array(138).fill(100) }]
  const remaining = strokes => tagPaintPercent(tagPointCount(strokes))
  assert.equal(remaining([]), 100)
  assert.equal(remaining(tags), 96)
  tags.push({ c: 5, s: 0, p: [90, 110] })
  assert.equal(remaining(tags), 95)
  assert.equal(remaining(JSON.parse(JSON.stringify(tags))), 95)
  assert.equal(tagPaintPercent(TAG_POINT_LIMIT - 1), 1)
  assert.equal(tagPaintPercent(TAG_POINT_LIMIT), 0)
})

test('Tess races for three playable records from the featured crate, never the grail', () => {
  const audio = fs.readFileSync(new URL('../../../data/audio-library.ts', import.meta.url), 'utf8')
  const library = fs.readFileSync(new URL('../../../data/crates-tracks.ts', import.meta.url), 'utf8')
  const featured = audio.slice(audio.indexOf('FEATURED_TRACK_IDS'), audio.indexOf('] as const'))
  assert.equal(TESS_CRATE.length, 3)
  for (const record of TESS_CRATE) {
    assert.ok(featured.includes(`"${record.id}"`), record.id + ' is in the featured crate')
    assert.ok(library.includes(`id: "${record.id}"`), record.id + ' has a playable track')
    assert.notEqual(record.id, 'bc-iloveraffi')
  }
  const memory = emptyLastRecord()
  assert.deepEqual(validateLastRecord(memory), memory)
  assert.equal(raceChallengePrompt(memory), 'RACE TESS · FOR INSECT NEAR PIHA BEACH')
})

test('a challenge carries a fresh id, the chosen stake and what Tess has left', () => {
  const memory = chooseStake(emptyLastRecord(), TESS_CRATE[2].id)
  assert.deepEqual(createChallenge(memory, true, challengeId), { id: challengeId, start: true, stake: TESS_CRATE[2].id, crate: TESS_CRATE.map(r => r.id) })
  assert.equal(createChallenge(memory, false, 'bad id'), null)
  assert.equal(chooseStake(memory, 'bc-iloveraffi'), memory)
})

test('only the host, at our origin, for the open challenge, with consistent times, can report a race', () => {
  const memory = emptyLastRecord()
  const pending = pendingFor(memory)
  assert.equal(checkRaceResult(message(result()), parent, origin, pending, memory).ok, true)
  const refused = [
    [message(result(), { name: 'other' }), 'sender'],
    [message(result(), parent, 'https://elsewhere.test'), 'sender'],
    [{ source: parent, origin, data: { type: RACE_RESULT, result: result(), extra: 1 } }, 'shape'],
    [message({ ...result(), medal: 'gold' }), 'shape'],
    [message(result({ challenge: 'c-ffffffffffff' })), 'challenge'],
    [message(result({ time: sum(splits) + 1 })), 'times'],
    [message(result({ splits: [9840, 13020, 4310, 0] })), 'times'],
    [message(result({ won: true, time: sum(tess) + 5, splits: [10125, 12960, 4480, 4380] })), 'times'],
    [message(result({ time: 14000, splits: [3500, 3500, 3500, 3500] })), 'times'],
    [message(result({ stake: 'bc-iloveraffi' })), 'stake'],
    [message(result({ verdict: 'x'.repeat(121) })), 'shape'],
    [message(result({ sector: 7 })), 'shape'],
  ]
  for (const [event, reason] of refused) assert.equal(checkRaceResult(event, parent, origin, pending, memory).reason, reason)
  assert.equal(checkRaceResult(message(result()), parent, origin, null, memory).reason, 'challenge')
})

test('a win moves one record and leaves one flyer to pull; the same race never pays twice', () => {
  let memory = emptyLastRecord()
  const pending = pendingFor(memory)
  const win = result()
  const check = checkRaceResult(message(win), parent, origin, pending, memory)
  const applied = applyRaceResult(memory, check.result)
  assert.equal(applied.outcome, 'record')
  memory = applied.memory
  assert.deepEqual(memory.crate, TESS_CRATE.slice(1).map(r => r.id))
  assert.deepEqual(memory.won.map(entry => entry.id), [TESS_CRATE[0].id])
  assert.equal(memory.flyer.race, win.race)
  assert.equal(memory.stake, TESS_CRATE[1].id)
  assert.equal(memory.wins, 1)
  // The same message again, after a reload, or replayed by hand: refused.
  assert.equal(checkRaceResult(message(win), parent, origin, pending, memory).reason, 'repeat')
  assert.equal(checkRaceResult(message(win), parent, origin, pending, validateLastRecord(JSON.parse(JSON.stringify(memory)))).reason, 'repeat')
  // A record already won cannot be won again, even with a new race id.
  assert.equal(checkRaceResult(message(result()), parent, origin, pending, memory).reason, 'stake')
  assert.deepEqual(flyerGain(memory.flyer), { sector: 'the pier', ms: 280, margin: sum(tess) - sum(splits) })
})

test('a loss pins a rematch card and keeps the stake; the next win clears it', () => {
  let memory = emptyLastRecord()
  const pending = pendingFor(memory)
  const lostSplits = [10520, 13020, 4310, 4250]
  const loss = result({ won: false, time: sum(lostSplits), splits: lostSplits, verdict: 'Lost 0.4s at the pier.', best: false, stake: TESS_CRATE[1].id })
  memory = applyRaceResult(memory, checkRaceResult(message(loss), parent, origin, pending, memory).result).memory
  assert.deepEqual(memory.rematch, { race: loss.race, record: TESS_CRATE[1].id, time: loss.time, rival: loss.rival, verdict: 'Lost 0.4s at the pier.', sector: 0 })
  assert.equal(memory.flyer, null)
  assert.equal(memory.crate.length, 3)
  assert.equal(memory.stake, TESS_CRATE[1].id)
  assert.equal(raceChallengePrompt(memory), 'REMATCH TESS · FOR HABIBI FUNK BEIRUT')
  const win = result({ stake: TESS_CRATE[1].id })
  memory = applyRaceResult(memory, checkRaceResult(message(win), parent, origin, pending, memory).result).memory
  assert.equal(memory.rematch, null)
  assert.ok(memory.flyer)
  assert.equal(memory.races, 2)
  assert.equal(memory.wins, 1)
})

test('a queued flyer survives a loss without announcing the old win again', () => {
  const win = result()
  const won = applyRaceResult(emptyLastRecord(), win)
  const first = { outcome: won.outcome, result: win }
  assert.ok(raceSessionNews(won.memory, [first]).includes(TESS_CRATE[0].title))
  const lost = [10520, 13020, 4310, 4250]
  const loss = result({ stake: won.memory.stake, won: false, time: sum(lost), splits: lost, verdict: 'Lost 0.4s at the pier.', best: false })
  const after = applyRaceResult(won.memory, loss)
  const last = { outcome: after.outcome, result: loss }
  const storage = new MemoryStorage()
  assert.ok(storeLastRecord(storage, after.memory))
  const saved = loadLastRecord(storage)
  assert.deepEqual(saved.flyer, won.memory.flyer)
  assert.equal(saved.rematch.race, loss.race)
  for (const session of [[last], [first, last]]) {
    const news = raceSessionNews(saved, session)
    assert.ok(news.includes(loss.verdict))
    assert.match(news, /Rematch\?.*Mae/)
    assert.doesNotMatch(news, /You beat Tess/)
  }
  assert.equal(raceSessionNews(saved, []), null)
})

test('three wins empty the crate; after that a win is for the time and a new flyer only', () => {
  let memory = emptyLastRecord()
  const pending = pendingFor(memory)
  for (const record of TESS_CRATE) {
    const check = checkRaceResult(message(result({ stake: record.id })), parent, origin, pending, memory)
    memory = applyRaceResult(memory, check.result).memory
  }
  assert.deepEqual(memory.crate, [])
  assert.equal(memory.stake, null)
  assert.equal(raceChallengePrompt(memory), 'RACE TESS · FOR THE TIME')
  const free = applyRaceResult(memory, checkRaceResult(message(result({ stake: null })), parent, origin, pending, memory).result)
  assert.equal(free.outcome, 'won')
  assert.equal(free.memory.won.length, 3)
  assert.equal(free.memory.flyer.record, null)
})

test('pulling the flyer hangs it; tags stay inside a fixed paint budget', () => {
  let memory = applyRaceResult(emptyLastRecord(), result()).memory
  assert.equal(hangFlyer(memory, [layers()[0]]).hung, false)
  assert.equal(hangFlyer(memory, [{ offset: { x: 40, y: 0 }, coverage: Array(48).fill(1) }, layers()[1]]).hung, false)
  const hung = hangFlyer(memory, layers())
  assert.equal(hung.hung, true)
  memory = hung.memory
  assert.equal(memory.flyer, null)
  assert.deepEqual(memory.hung.tags, [])
  assert.equal(hangFlyer(memory, layers()).hung, false)
  const stroke = { c: 2, s: 1, p: [100, 100, 220, 180, 330, 260] }
  const tagged = tagFlyer(memory, [stroke])
  assert.equal(tagged.tagged, true)
  assert.deepEqual(tagged.memory.hung.tags, [stroke])
  const huge = [{ c: 0, s: 2, p: Array.from({ length: (TAG_POINT_LIMIT + 1) * 2 }, (_, i) => i % 1000) }]
  for (const tags of [huge, [{ c: 9, s: 0, p: [1, 1] }], [{ c: 0, s: 0, p: [1, 1001] }], [{ c: 0, s: 0, p: [1] }], [{ ...stroke, x: 1 }]]) {
    assert.equal(tagFlyer(memory, tags).tagged, false)
  }
  assert.ok(JSON.stringify(tagFlyer(memory, [{ c: 0, s: 2, p: Array.from({ length: TAG_POINT_LIMIT * 2 }, () => 999) }]).memory).length < 24000)
})

test('the tag editor stops accepting strokes while the entire drawing still fits in storage', () => {
  const win = applyRaceResult(emptyLastRecord(), result()).memory
  const hung = hangFlyer(win, layers()).memory
  const taps = []
  for (let i = 0; i < TAG_STROKE_LIMIT + 1; i++) {
    if (canStartTagStroke(taps)) taps.push({ c: 0, s: 1, p: [i, 500] })
  }
  assert.equal(taps.length, TAG_STROKE_LIMIT)
  assert.equal(canStartTagStroke(taps), false)
  assert.equal(canStartTagStroke(taps.slice(1)), true)
  const full = [{ c: 0, s: 1, p: Array(TAG_POINT_LIMIT * 2).fill(1000) }]
  assert.equal(canStartTagStroke(full), false)
  for (const strokes of [taps, full]) {
    const storage = new MemoryStorage()
    const tagged = tagFlyer(hung, strokes)
    assert.ok(tagged.tagged)
    assert.ok(storeLastRecord(storage, tagged.memory))
    assert.deepEqual(loadLastRecord(storage).hung.tags, strokes)
  }
})

test('race memory lives in its own key: damaged or edited copies start the block over', () => {
  const storage = new MemoryStorage()
  assert.deepEqual(loadLastRecord(storage), emptyLastRecord())
  const memory = applyRaceResult(emptyLastRecord(), result()).memory
  assert.equal(storeLastRecord(storage, memory), true)
  assert.deepEqual(loadLastRecord(storage), memory)
  assert.deepEqual([...storage.map.keys()], [LAST_RECORD_KEY])
  const edits = [
    { ...memory, crate: [...memory.crate, TESS_CRATE[0].id] },
    { ...memory, crate: [...memory.crate, 'bc-iloveraffi'] },
    { ...memory, wins: 0 },
    { ...memory, won: [] },
    { ...memory, v: 2 },
    { ...memory, extra: true },
    { ...memory, flyer: { ...memory.flyer, time: memory.flyer.rival + 10 } },
  ]
  for (const edit of edits) {
    assert.equal(validateLastRecord(edit), null)
    storage.setItem(LAST_RECORD_KEY, JSON.stringify(edit))
    assert.deepEqual(loadLastRecord(storage), emptyLastRecord())
  }
  storage.setItem(LAST_RECORD_KEY, '{')
  assert.deepEqual(loadLastRecord(storage), emptyLastRecord())
  storage.setItem(LAST_RECORD_KEY, 'x'.repeat(30000))
  assert.deepEqual(loadLastRecord(storage), emptyLastRecord())
  assert.equal(loadLastRecord({ getItem() { throw new Error('blocked') } }).crate.length, 3)
  assert.equal(storeLastRecord(null, memory), false)
  assert.equal(storeLastRecord({ setItem() { throw new Error('full') } }, memory), false)
})

test('version 1 saves, the autosave and three slots load as before, untouched by the race', () => {
  const catalog = Object.fromEntries(['world', 'missions', 'vehicles', 'radio', 'conversations'].map(name =>
    [name, JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))]))
  const storage = new MemoryStorage()
  // Disposable fixtures written the way a version 1 game wrote them, near the cabinet.
  const fixture = slot => ({
    version: SAVE_VERSION, seed: 'fixture-' + slot, savedAt: 1_800_000_000_000, playSeconds: 300,
    player: { x: RACE_STOP.x, z: RACE_STOP.z, yaw: 0 }, completed: [], activeMission: null,
    radio: { on: true, station: 'WGRD' }, grade: 'dusk', vehicle: null,
    printing: { printed: 1, invited: true, recent: ['p-1'], last: { id: 'p-1', design: { format: 'poster', motif: 'city-grid', palette: 'court-side', title: 'BLOCK' }, layers: layers() } },
  })
  for (const slot of SAVE_SLOTS) storage.setItem(SAVE_PREFIX + slot, JSON.stringify(fixture(slot)))
  const before = new Map(storage.map)
  let memory = emptyLastRecord()
  memory = applyRaceResult(memory, checkRaceResult(message(result()), parent, origin, pendingFor(memory), memory).result).memory
  memory = hangFlyer(memory, layers()).memory
  storeLastRecord(storage, memory)
  for (const slot of SAVE_SLOTS) {
    assert.equal(storage.getItem(SAVE_PREFIX + slot), before.get(SAVE_PREFIX + slot))
    const loaded = validateSaveRecord(storage.getItem(SAVE_PREFIX + slot), catalog)
    assert.equal(loaded.ok, true, slot)
    assert.deepEqual(loaded.save.player, { x: RACE_STOP.x, z: RACE_STOP.z, yaw: 0 })
    assert.equal(loaded.save.printing.printed, 1)
  }
  assert.equal(storage.map.size, SAVE_SLOTS.length + 1)
})

test('Tess, her board and the tag spot fit beside the cabinet without blocking it', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.screen = { width: 1280, height: 720 }
  const { CollisionWorld, resolveCircle, moveCircle } = await import('../engine/physics.js')
  const { buildDistrict } = await import('../gen/world.js')
  const { buildRoadGraph } = await import('../gen/roads.js')
  const { planRoute, openGround } = await import('../game/route.js')
  const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'))
  const world = read('world')
  const graph = buildRoadGraph(world)
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_r, u, v) => [u, v], shopCount: 8 }
  const material = new THREE.MeshBasicMaterial()
  const district = buildDistrict(world.districts.find(d => d.id === 'heights'), {
    data: { world, blocks: read('blocks'), props: read('props') }, atlas, materials: new Proxy({}, { get: () => material }), graph, grade: 'dusk',
  })
  const collision = new CollisionWorld()
  collision.addAll(district.colliders)
  for (const bin of world.heroProps) collision.add({ type: 'circle', x: bin.x, z: bin.z, r: .36 })
  // The board's footprint and Tess's spot are open ground before anything is added.
  for (const dx of [-FLYER_BOARD.hx, 0, FLYER_BOARD.hx]) assert.equal(resolveCircle(collision, FLYER_BOARD.x + dx, FLYER_BOARD.z, .1).hit, false, 'board at ' + dx)
  assert.equal(resolveCircle(collision, TESS_SPOT.x, TESS_SPOT.z, .3).hit, false, 'Tess')
  collision.add({ type: 'box', x: FLYER_BOARD.x, z: FLYER_BOARD.z - .03, hx: FLYER_BOARD.hx, hz: FLYER_BOARD.hz, tag: 'flyer-board' })
  collision.add({ type: 'box', x: RACE_STOP.x, z: RACE_STOP.z - 1.2, hx: .52, hz: .36, tag: 'arcade' })
  for (const goal of [TAG_SPOT, RACE_STOP]) {
    const route = planRoute(graph, world.spawn, goal, { clear: (a, b) => openGround(collision, a, b) })
    let point = world.spawn
    for (const leg of route.slice(1)) point = moveCircle(collision, point.x, point.z, leg.x - point.x, leg.z - point.z, .45)
    assert.ok(Math.hypot(goal.x - point.x, goal.z - point.z) < .05, 'reach ' + goal.x)
  }
  // Standing at the cabinet still offers the race, not the tag.
  const walking = player => ({ player, mode: 'foot', mission: { active: false } })
  assert.equal(arcadeContext(walking(RACE_STOP), true).target, 'borough-gp')
  assert.ok(Math.hypot(RACE_STOP.x - TAG_SPOT.x, RACE_STOP.z - TAG_SPOT.z) > TAG_SPOT.radius)
})
