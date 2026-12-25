import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { LIFE_KEY, emptyProfile, recordGig } from '../game/life-core.js'
import { SAVE_PREFIX } from '../game/save-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
globalThis.document = { getElementById: () => null, querySelector: () => null }

const { state, data, bus } = await import('../engine/state.js')
for (const name of ['life', 'tapes', 'world', 'missions', 'vehicles', 'radio', 'conversations']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const store = new Map()
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value),
} })

// Two copies of the runtime, one storage area. Deliberately defer storage
// events: a background tab can write before the queued event arrives.
const job = await import('../game/life.js?job')
const driver = await import('../game/life.js?driver')
const profile = () => JSON.parse(store.get(LIFE_KEY))
function start() {
  store.clear()
  store.set(LIFE_KEY, JSON.stringify({ ...emptyProfile(), cash: 195, earned: 210 }))
  job.initLife()
  driver.initLife()
}

test('a driving XP flush cannot roll back the other window’s Blackout payout', () => {
  start()
  driver.gainSkill('wheels', 12)
  job.gainSkill('wheels', 3)
  job.earn(40)
  state.time = 10
  driver.updateLife(1 / 60, 'car')
  assert.equal(profile().cash, 235)
  assert.equal(profile().earned, 250)
  assert.equal(profile().xp.wheels, 15)
  driver.markDirty()
  job.markDirty()
  assert.deepEqual(job.lifeProfile(), profile())
  assert.equal(profile().xp.wheels, 15, 'no duplicate XP on a second flush')
})

test('wallet changes include spending and check the shared balance before a sale or fine', () => {
  start()
  job.pay(180, 'Clothes')
  assert.equal(driver.pay(20, 'Ride'), false)
  assert.equal(driver.payFine(25), 15)
  job.earn(40)
  driver.earn(8)
  assert.equal(profile().cash, 48)
  assert.equal(profile().earned, 258)
  assert.equal(job.pay(45, 'Clothes'), true)
  assert.equal(profile().cash, 3)
})

test('shared records retain both gigs, the best time, tips, read receipts and skate carry', () => {
  start()
  const gig = data.life.gigs[0]
  recordGig(driver.lifeProfile(), gig, { status: 'done', elapsed: 42 }, 20)
  recordGig(job.lifeProfile(), gig, { status: 'done', elapsed: 38 }, 25)
  job.lifeEvent({ type: 'start' })
  job.markTextsRead()
  job.noteTapeTip('bc-1')
  job.notePhoto()
  driver.notePhoto()
  driver.noteTapeTip('bc-2')
  job.bankTrick(70)
  driver.bankTrick(50)
  const saved = profile()
  assert.equal(saved.cash, 241)
  assert.equal(saved.skatePoints, 120)
  assert.equal(saved.photos, 2)
  assert.deepEqual(saved.gigs[gig.id], { runs: 2, wins: 2, best: 38 })
  assert.deepEqual(saved.tips, ['bc-1', 'bc-2'])
  assert.ok(saved.read.includes('welcome'))
})

function prepareCity() {
  store.clear()
  state.ready = true
  state.paused = false
  state.seed = 'port-vantage-v1'
  Object.assign(state.player, { x: -450, z: -151, yaw: 0 })
}

test('a sedan saved before the pub went up can drive away after restoring either slot', async () => {
  prepareCity()
  const { makeBuilderSet } = await import('../gen/builder.js')
  const { buildRoadGraph } = await import('../gen/roads.js')
  const { buildMatchDay } = await import('../gen/match-day.js')
  const { CollisionWorld, resolveCircle, stepVehicle } = await import('../engine/physics.js')
  const { initSaves, captureSave, restoreSavedPose } = await import('../game/saves.js')
  const { validateSaveRecord } = await import('../game/save-core.js')
  const read = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
  const atlas = { uv: name => ({ name }), uvAt: (_, x, y) => [x, y], lightSources: [], signSources: [], signLabels: {}, foliageSources: [], shopCount: 10 }
  const collision = new CollisionWorld()
  collision.addAll(buildMatchDay(makeBuilderSet(read('blocks').vertexLighting, atlas), atlas, read('props')))
  const vehicles = []
  initSaves({ collision, world: { graph: buildRoadGraph(data.world) }, vehicles })
  // A pre-construction save on the patch of grass south of Bergen Street.
  const saved = { ...captureSave().save, player: { x: -454, z: 34.028, yaw: 0 }, vehicle: { archetype: 'sedan', sourceId: 'old-sedan' } }
  const clear = { x: -460, z: 20, yaw: .25 }
  assert.deepEqual(restoreSavedPose({ ...saved, player: clear }), clear)
  for (const slot of ['slot-1', 'auto']) {
    const raw = JSON.stringify(saved)
    store.set(SAVE_PREFIX + slot, raw)
    const { save } = validateSaveRecord(store.get(SAVE_PREFIX + slot), data)
    const pose = restoreSavedPose(save)
    assert.ok(Math.hypot(pose.x - saved.player.x, pose.z - saved.player.z) < 25)
    assert.equal(resolveCircle(collision, pose.x, pose.z, 1.99, 1).hit, false, 'still wedged in the beer garden')
    const car = { ...pose, kind: 'car', driven: true, width: 1.82, length: 4.5, speed: 0, lateral: 0, angularVel: 0 }
    for (let i = 0; i < 120; i++) stepVehicle(car, data.vehicles.archetypes.sedan.handling, { throttle: 1, steer: 0, brake: 0 }, 1 / 60, collision)
    assert.ok(Math.hypot(car.x - pose.x, car.z - pose.z) > 8, 'the car has room to leave')
    assert.equal(store.get(SAVE_PREFIX + slot), raw)
    assert.ok(vehicles.every(v => Math.hypot(v.x - pose.x, v.z - pose.z) > 5), 'avoid an occupied recovery spot')
    const ride = { ...pose, id: 'old-sedan', archetypeId: 'sedan' }
    vehicles.push(ride)
    assert.deepEqual(restoreSavedPose(save), pose, 'loading the same car again keeps the same safe spot')
    ride.id = 'other-car'
  }
})

test('someone saved on foot behind the stadium wall wakes up where they can walk away', async () => {
  prepareCity()
  const THREE = await import('three')
  const { buildRoadGraph } = await import('../gen/roads.js')
  const { buildDistrict } = await import('../gen/world.js')
  const { CollisionWorld, moveCircle } = await import('../engine/physics.js')
  const { initSaves, restoreSavedPose } = await import('../game/saves.js')
  const read = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
  for (const name of ['blocks', 'props']) data[name] = read(name)
  const atlas = { uv: name => ({ name }), uvAt: (_, x, y) => [x, y], lightSources: [], signSources: [], signLabels: {}, foliageSources: [], shopCount: 10 }
  const graph = buildRoadGraph(data.world), collision = new CollisionWorld()
  const materials = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() })
  collision.addAll(buildDistrict(data.world.districts.find(d => d.id === 'bowl'), { data, atlas, graph, materials }).colliders)
  initSaves({ collision, world: { graph }, vehicles: [] })
  /** Every way out on foot, with the game's own walking. */
  const leaves = from => {
    const seen = new Set(), todo = [from]
    while (todo.length) {
      const p = todo.pop()
      if (Math.hypot(p.x - from.x, p.z - from.z) > 25) return true
      for (let i = 0; i < 8; i++) {
        const next = moveCircle(collision, p.x, p.z, Math.cos(i * Math.PI / 4) * .4, Math.sin(i * Math.PI / 4) * .4, .45)
        const key = Math.round(next.x / .4) + ',' + Math.round(next.z / .4)
        if (!seen.has(key)) { seen.add(key); todo.push(next) }
      }
    }
    return false
  }
  // The wall used to have a gap at every corner. The new ribs close them all.
  for (const [x, z] of [[-435, 129], [-507, 173], [-519, 201], [-435, 333], [-334, 174]]) {
    assert.ok(!leaves({ x, z }), 'the gap at ' + x + ', ' + z + ' is open again')
    const pose = restoreSavedPose({ player: { x, z, yaw: 1 }, vehicle: null })
    assert.ok(leaves(pose), 'still walled in at ' + pose.x + ', ' + pose.z)
  }
  // Anyone who can already walk away stays exactly where they were.
  for (const [x, z] of [[-420, 112], [-400, 60], [-500, 90], [-300, 340], [-452, 52]]) {
    const pose = { x, z, yaw: 1 }
    if (moveCircle(collision, x, z, 0, 0, .45).hit) continue
    assert.deepEqual(restoreSavedPose({ player: pose, vehicle: null }), pose)
  }
})

test('an externally advanced autosave survives repeated stale writes while explicit slots stay writable', async () => {
  prepareCity()
  const saves = await import('../game/saves.js')
  saves.initSaves()
  const auto = SAVE_PREFIX + 'auto'
  const fresh = saves.captureSave()
  assert.ok(fresh.ok, fresh.error)
  const completed = data.missions.missions.map(m => m.id)
  const other = JSON.stringify({ ...fresh.save, completed })
  store.set(auto, other)
  for (let i = 0; i < 2; i++) {
    saves.updateSaves(60)
    assert.deepEqual(JSON.parse(store.get(auto)).completed, completed)
  }
  assert.ok(saves.saveGame('slot-1').ok)
  bus.emit('mission-checkpoint')
  assert.equal(store.get(auto), other)
  assert.deepEqual(JSON.parse(store.get(SAVE_PREFIX + 'slot-1')).completed, [])
  assert.ok(saves.saveGame('auto').ok)
  assert.deepEqual(JSON.parse(store.get(auto)).completed, [])
})

test('the guard only applies to another writer advancing the checkpoint', async () => {
  prepareCity()
  const saves = await import('../game/saves.js')
  const auto = SAVE_PREFIX + 'auto'
  const { save } = saves.captureSave()
  store.set(auto, JSON.stringify({ ...save, completed: ['deal-clock'] }))
  saves.initSaves()
  // The player started a new game here. The auto at startup is unchanged.
  saves.updateSaves(60)
  assert.deepEqual(JSON.parse(store.get(auto)).completed, [])
  const other = JSON.stringify({ ...save, activeMission: 'deal-clock' })
  store.set(auto, other)
  bus.emit('sports-checkpoint')
  assert.equal(store.get(auto), other)
  // Only changing position in a second tab does not freeze autosaves.
  store.set(auto, JSON.stringify({ ...save, player: { ...save.player, x: -400 } }))
  saves.updateSaves(60)
  assert.equal(JSON.parse(store.get(auto)).player.x, state.player.x)
})

test('two finished matches can have equal counts but different medals, bests, ladders or discoveries', async t => {
  prepareCity()
  const saves = await import('../game/saves.js')
  const { restoreSportsProgress } = await import('../game/sports.js')
  saves.initSaves()
  const auto = SAVE_PREFIX + 'auto'
  const { save } = saves.captureSave()
  t.after(() => restoreSportsProgress(save.sports))
  const win = { played: 1, wins: 1, best: 5, medal: true, lastWon: true }
  const loss = { played: 1, wins: 0, best: 5, medal: false, lastWon: false }
  for (const [sport, other, local] of [
    ['boxing', { ...win, ladder: 1 }, loss],
    ['soccer', { ...loss, best: 9 }, loss],
    ['boxing', { ...win, wins: 2, played: 2, ladder: 2 }, { ...win, wins: 2, played: 2, ladder: 1 }],
    ['boxing', { ...loss, combos: ['one-two'] }, { ...win, combos: ['local-express'] }],
    ['tennis', { ...win, ladder: 1, sweeps: ['jules'] }, { ...win, ladder: 1 }],
  ]) {
    const before = JSON.stringify({ ...save, sports: { ...save.sports, [sport]: other } })
    store.set(auto, before)
    assert.ok(restoreSportsProgress({ ...save.sports, [sport]: local }))
    bus.emit('sports-checkpoint')
    assert.equal(store.get(auto), before, sport + ' lost an achievement')
  }
  // A better record that keeps all of the other window's progress is valid.
  const tennis = { ...win, played: 2, ladder: 1, sweeps: ['jules'], best: 12, lastWon: false }
  assert.ok(restoreSportsProgress({ ...save.sports, tennis }))
  bus.emit('sports-checkpoint')
  assert.deepEqual(JSON.parse(store.get(auto)).sports.tennis, tennis)
})

test('print checkpoints preserve distinct editions and allow the 32-print history to roll over', async t => {
  prepareCity()
  const saves = await import('../game/saves.js')
  const { restorePrintProgress } = await import('../game/print-studio.js')
  const { createPrintJob, recordPrint } = await import('../game/print-core.js')
  saves.initSaves()
  const auto = SAVE_PREFIX + 'auto'
  const { save } = saves.captureSave()
  t.after(() => restorePrintProgress(save.printing))
  function print(collection, id) {
    const layer = { coverage: Array(48).fill(1), offset: { x: 0, y: 0 } }
    return recordPrint(collection, { ...createPrintJob({}, id), phase: 'done', layers: [layer, layer] }).state
  }
  const other = print(save.printing, 'poster-a')
  const before = JSON.stringify({ ...save, printing: other })
  store.set(auto, before)
  const local = print(save.printing, 'poster-b')
  assert.ok(restorePrintProgress(local))
  bus.emit('print-checkpoint')
  assert.equal(store.get(auto), before, 'different edition with the same count')
  assert.ok(restorePrintProgress(print(local, 'poster-c')))
  bus.emit('print-checkpoint')
  assert.equal(store.get(auto), before, 'a second unrelated print cannot retire the first edition')
  assert.ok(saves.saveGame('slot-1').ok)
  assert.equal(JSON.parse(store.get(SAVE_PREFIX + 'slot-1')).printing.last.id, 'poster-c')
  let full = other
  for (let i = 1; i < 32; i++) full = print(full, 'poster-' + i)
  store.set(auto, JSON.stringify({ ...save, printing: full }))
  const next = print(full, 'poster-32')
  assert.ok(restorePrintProgress(next))
  bus.emit('print-checkpoint')
  assert.deepEqual(JSON.parse(store.get(auto)).printing, next)
})
