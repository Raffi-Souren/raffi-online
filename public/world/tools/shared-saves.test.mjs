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
