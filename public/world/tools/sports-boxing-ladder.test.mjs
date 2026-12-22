import test from 'node:test'
import assert from 'node:assert/strict'
import { BOXERS, COMBOS, PUNCHES, boxingCue, boxingWatchInput, createBoxingMatch, stepBoxing } from '../game/sports-boxing-core.js'
import { boxingLadder, emptySportsProgress, knownCombos, recordSportResult, validateSportsProgress } from '../game/sports-core.js'

const dt = 1 / 120
const idle = (m, seconds, input = {}) => { for (let i = 0; i < Math.round(seconds / dt); i++) stepBoxing(m, dt, input) }
/** In range, mid-round, with the partner about to throw `kind`. */
function facing(rung, kind) {
  const m = createBoxingMatch({ rung, mode: 'match', target: 99, duration: 300 })
  m.phase = 'round'
  Object.assign(m.player, { z: .55 }); Object.assign(m.opponent, { z: -.55, cooldown: 0 })
  const at = BOXERS[rung].pattern.findIndex(([punch]) => punch === kind)
  m.turn = at + BOXERS[rung].pattern.length
  stepBoxing(m, dt)
  assert.equal(m.opponent.attack?.kind, kind)
  return m
}
const until = (m, wind, input = {}) => { while (boxingCue(m).wind > wind) stepBoxing(m, dt, input) }
/** An open partner, nothing on its way. */
function opened() {
  const m = createBoxingMatch({ mode: 'practice' })
  m.phase = 'round'
  Object.assign(m.player, { z: .5, openUntil: 5, counterUntil: 5 }); Object.assign(m.opponent, { z: -.5, cooldown: 3 })
  return m
}
const BUTTON = { j: 'primaryPressed', b: 'specialPressed', c: 'secondaryPressed' }
/** Press each punch as the one before it lands. */
function combine(m, keys) {
  for (const key of keys) {
    stepBoxing(m, dt, { [BUTTON[key]]: true })
    for (let i = 0; i < 60 && !m.player.attack?.resolved; i++) stepBoxing(m, dt)
  }
  return m
}

test('every combination can be thrown, is worth more than its punches, and is remembered once', () => {
  for (const combo of COMBOS) {
    const m = combine(opened(), combo.keys)
    assert.deepEqual(m.combos, [combo.id], combo.name)
    const crosses = combo.keys.startsWith('c') ? 1 : combo.keys.endsWith('c') && combo.keys.indexOf('c') === combo.keys.length - 1 ? 1 : 0
    assert.equal(m.score.player, combo.keys.length + crosses + combo.bonus, combo.name)
  }
  assert.equal(new Set(COMBOS.map(combo => combo.keys)).size, COMBOS.length)
})

test('mashing rushes the next punch, so it never flows', () => {
  const m = opened()
  for (let i = 0; i < 40; i++) stepBoxing(m, dt, { primaryPressed: i % 5 === 0 })
  assert.equal(m.clean, 1)
  assert.equal(m.combos.length, 0)
})

test('nothing combines against a partner who has not been opened up', () => {
  const m = opened()
  Object.assign(m.player, { openUntil: 0, counterUntil: 0 })
  combine(m, 'jc')
  assert.equal(m.combos.length, 0)
  assert.equal(m.score.player, 1)
})

test('the big one goes through a guard, and slipping it leaves him wide open', () => {
  const guarded = facing(3, 'big')
  until(guarded, .2); stepBoxing(guarded, dt, { guardHeld: true }); idle(guarded, .3, { guardHeld: true })
  assert.equal(guarded.score.opponent, PUNCHES.big.points)
  const slipped = facing(3, 'big')
  until(slipped, .4)
  assert.equal(boxingCue(slipped).slipNow, true)
  assert.equal(boxingCue(slipped).guardNow, false)
  while (slipped.opponent.attack && !slipped.opponent.attack.resolved) stepBoxing(slipped, dt, { move: { x: 1, z: 0 } })
  assert.equal(slipped.score.opponent, 0)
  assert.equal(slipped.slips, 1)
  assert.ok(slipped.player.openUntil - slipped.time > 1.4)
})

test('a hook swings round a sidestep but not a timed guard', () => {
  const side = facing(1, 'hook')
  until(side, .3)
  while (side.opponent.attack && !side.opponent.attack.resolved) stepBoxing(side, dt, { move: { x: 1, z: 0 } })
  assert.equal(side.score.opponent, 1)
  const guard = facing(1, 'hook')
  until(guard, .2); idle(guard, .3, { guardHeld: true })
  assert.equal(guard.score.opponent, 0)
  assert.equal(guard.perfectGuards, 1)
})

test('a fake never lands and never asks for a guard', () => {
  const m = facing(3, 'feint')
  let asked = false, seen = false
  for (let i = 0; i < 100; i++) { stepBoxing(m, dt, { guardHeld: true }); asked ||= m.opponent.attack?.kind === 'feint' && boxingCue(m).guardNow; seen ||= m.events.some(e => e.type === 'feint' && e.bit) }
  assert.equal(asked, false)
  assert.equal(seen, true)
})

test('Nico answers a punch at his guard, and a body shot brings his hands down', () => {
  const high = createBoxingMatch({ rung: 1 })
  high.phase = 'round'; Object.assign(high.player, { z: .5 }); Object.assign(high.opponent, { z: -.5, cooldown: 1.5 })
  stepBoxing(high, dt); assert.equal(high.opponent.guarding, true)
  stepBoxing(high, dt, { primaryPressed: true }); idle(high, .35)
  assert.equal(high.score.player, 0)
  assert.equal(high.opponent.attack?.kind, 'hook')
  const low = createBoxingMatch({ rung: 1 })
  low.phase = 'round'; Object.assign(low.player, { z: .5 }); Object.assign(low.opponent, { z: -.5, cooldown: 1.5 })
  stepBoxing(low, dt); stepBoxing(low, dt, { specialPressed: true }); idle(low, .25)
  assert.equal(low.score.player, 1)
  assert.ok(low.player.openUntil > low.time)
})

test('Rosa sends back whatever has been getting through', () => {
  const m = createBoxingMatch({ rung: 4, target: 99, duration: 300 })
  m.phase = 'round'; m.turn = 3; m.taken = { hook: 3, jab: 1 }
  Object.assign(m.player, { z: .55 }); Object.assign(m.opponent, { z: -.55, cooldown: 0 })
  stepBoxing(m, dt)
  assert.equal(m.opponent.attack.kind, 'hook')
})

test('every partner can be watched to the end, the same at any frame rate and from any seed', () => {
  for (let rung = 0; rung < BOXERS.length; rung++) for (const seed of [1, 27183, 4000000000]) {
    const finals = [30, 60].map(hz => {
      const m = createBoxingMatch({ mode: 'watch', rung, seed })
      for (let i = 0; i < 70 * hz && m.phase !== 'done'; i++) stepBoxing(m, 1 / hz, boxingWatchInput(m))
      assert.equal(m.phase, 'done', `${BOXERS[rung].name} at ${hz}`)
      assert.ok(Number.isFinite(m.player.x) && Math.abs(m.player.x) <= 2.7)
      return m
    })
    const again = createBoxingMatch({ mode: 'watch', rung, seed })
    for (let i = 0; i < 70 * 60 && again.phase !== 'done'; i++) stepBoxing(again, 1 / 60, boxingWatchInput(again))
    assert.deepEqual(again, finals[1])
  }
})

test('the ladder and the combination book are saved, and older saves keep their win', () => {
  let progress = emptySportsProgress()
  assert.equal(boxingLadder(progress.boxing), 0)
  assert.deepEqual(Object.keys(progress.boxing), ['played', 'wins', 'best', 'medal', 'lastWon'])
  progress = recordSportResult(progress, 'boxing', { won: false, bestMetric: 2, rung: 0, combos: ['one-two'] }).state
  assert.equal(boxingLadder(progress.boxing), 0)
  assert.deepEqual(knownCombos(progress.boxing), ['one-two'])
  for (let rung = 0; rung < BOXERS.length; rung++) progress = recordSportResult(progress, 'boxing', { won: true, bestMetric: 3, rung, combos: ['fire-escape', 'one-two'] }).state
  progress = recordSportResult(progress, 'boxing', { won: true, bestMetric: 3, rung: 0 }).state
  assert.equal(boxingLadder(progress.boxing), BOXERS.length)
  assert.deepEqual(knownCombos(progress.boxing), ['one-two', 'fire-escape'])
  assert.deepEqual(validateSportsProgress(JSON.parse(JSON.stringify(progress))), { ok: true, state: progress })
  // From before there was a ladder.
  const old = { ...emptySportsProgress(), boxing: { played: 4, wins: 1, best: 6, medal: true, lastWon: false } }
  assert.deepEqual(validateSportsProgress(old).state, old)
  assert.equal(boxingLadder(old.boxing), 1)
  assert.equal(boxingLadder(recordSportResult(old, 'boxing', { won: true, bestMetric: 1, rung: 0 }).state.boxing), 1)
  // Nonsense in the new fields is dropped, never a reason to lose the save.
  const odd = { ...emptySportsProgress(), boxing: { played: 2, wins: 1, best: 6, medal: true, lastWon: true, ladder: 99, combos: ['nope', 'one-two', 'one-two'] } }
  assert.deepEqual(validateSportsProgress(odd).state.boxing, { played: 2, wins: 1, best: 6, medal: true, lastWon: true, ladder: BOXERS.length, combos: ['one-two'] })
})
