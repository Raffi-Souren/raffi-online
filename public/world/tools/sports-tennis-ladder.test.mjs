import test from 'node:test'
import assert from 'node:assert/strict'
import { emptySportsProgress, settleSportResult, validateSportsProgress } from '../game/sports-core.js'
import { canFace, tennisLadder, TENNIS_RIVALS } from '../game/sports-tennis-ladder-core.js'
import {
  createTennisMatch, stepTennis, swingTennis, tennisCoach, tennisLanding, tennisRead, tennisReach, tennisSetup,
} from '../game/sports-tennis-core.js'

const session = { id: 'tennis', token: 6, generation: 6, opened: true, ended: false, mode: 'match' }
const win = (rung, against = 0) => ({ completed: true, won: true, rung, scoreFor: 3, scoreAgainst: against, bestMetric: 5 })
const reload = row => validateSportsProgress(JSON.parse(JSON.stringify(row))).state

test('an old park winner has beaten Jules once, however many wins the old card shows', () => {
  const old = emptySportsProgress()
  Object.assign(old.tennis, { played: 11, wins: 8, best: 12, medal: true, lastWon: false })
  assert.deepEqual(reload(old), old)
  assert.equal(tennisLadder(old.tennis), 1)
  assert.equal(canFace(old.tennis, 1), true)
  assert.equal(canFace(old.tennis, 2), false)
  const next = settleSportResult(old, session, win(1, 2))
  assert.equal(next.newMedal, false)
  assert.equal(next.state.tennis.best, 12)
  assert.equal(next.state.tennis.ladder, 2)
  assert.deepEqual(reload(next.state), next.state)
  assert.equal(old.tennis.ladder, undefined)
})

test('only a new partner beaten in a finished match moves you up, sweeps can be earned in a rematch', () => {
  let card = emptySportsProgress()
  for (const rung of [-1, 1, 1.5, 5, '0', null]) {
    assert.equal(settleSportResult(card, session, win(rung)).record, false)
  }
  for (const mode of ['practice', 'watch']) {
    assert.equal(settleSportResult(card, { ...session, mode }, win(0)).record, false)
  }
  for (const result of [{ ...win(0), completed: false }, { ...win(0), won: false }]) {
    const { state } = settleSportResult(card, session, result)
    assert.equal(tennisLadder(state.tennis), 0)
    assert.equal(state.tennis.sweeps, undefined)
  }
  for (const [rung, rival] of TENNIS_RIVALS.entries()) {
    assert.equal(canFace(card.tennis, rung), true)
    assert.equal(canFace(card.tennis, rung + 1), false)
    const won = settleSportResult(card, session, win(rung, 2))
    assert.equal(won.newMedal, rung === 0)
    assert.equal(won.state.tennis.ladder, rung + 1)
    assert.equal(won.state.tennis.sweeps?.includes(rival.id) || false, false)
    card = reload(won.state)
    for (let repeat = 0; repeat < 2; repeat++) card = reload(settleSportResult(card, session, win(rung)).state)
    assert.equal(card.tennis.ladder, rung + 1)
    assert.deepEqual(card.tennis.sweeps, TENNIS_RIVALS.slice(0, rung + 1).map(item => item.id))
    assert.equal(tennisLadder(card.boxing), 0)
  }
  assert.equal(card.tennis.played, 15)
  assert.equal(canFace(card.tennis, 5), false)
})

test('invalid ladder extras cannot manufacture a win, duplicate a sweep or unlock a future rival', () => {
  const forged = emptySportsProgress()
  Object.assign(forged.tennis, { played: 2, wins: 1, lastWon: true, medal: true, ladder: 5, sweeps: ['jules', 'jules', 'rosa', 'ghost'] })
  assert.equal(reload(forged).tennis.ladder, 1)
  assert.deepEqual(reload(forged).tennis.sweeps, ['jules'])
  forged.tennis.ladder = 1.5
  assert.equal(reload(forged).tennis.ladder, undefined)
  assert.equal(tennisLadder(reload(forged).tennis), 1)
})

function receive(rung, aim = .4, mode = 'match') {
  const s = createTennisMatch({ rung, mode })
  swingTennis(s, { aim })
  for (let i = 0; i < 180 && s.ball?.lastHit === 'player'; i++) stepTennis(s, 1 / 60)
  assert.equal(s.ball?.lastHit, 'opponent')
  return s
}

test('Nico recovers across the court, leaving a visible opening behind him on both sides', () => {
  for (const side of [-1, 1]) {
    const s = receive(1, side * .5)
    assert.equal(s.ball.shot, 'cross')
    assert.equal(Math.sign(tennisLanding(s.ball).x), -side)
    for (let i = 0; i < 75; i++) stepTennis(s, 1 / 60)
    assert.equal(tennisRead(s).open, side)
  }
})

test('Imani’s drop dies before the baseline, the suggested shoes lead to a playable reply and a lob', () => {
  const s = receive(2)
  assert.equal(s.ball.shot, 'drop')
  const shoes = tennisSetup(s)
  assert.ok(shoes.z < 5)
  const waiting = structuredClone(s)
  while (waiting.ball) {
    assert.equal(tennisReach(waiting), null)
    stepTennis(waiting, 1 / 60)
  }
  assert.equal(waiting.score.opponent, 1)
  assert.match(tennisCoach(waiting), /Move up/)
  Object.assign(s.player, shoes)
  for (let i = 0; i < 180 && tennisReach(s) !== 'drive'; i++) stepTennis(s, 1 / 60)
  assert.equal(tennisReach(s), 'drive')
  swingTennis(s, { aim: 0 })
  for (let i = 0; i < 180 && s.ball?.lastHit === 'player'; i++) stepTennis(s, 1 / 60)
  assert.equal(s.ball.shot, 'lob')
  assert.ok(tennisLanding(s.ball).z > 7)
})

test('Mateo gets to a flat return before the bounce, a lob over him lands for a winner', () => {
  const s = receive(3)
  assert.equal(s.ball.shot, 'approach')
  Object.assign(s.player, tennisSetup(s))
  for (let i = 0; i < 180 && tennisReach(s) !== 'drive'; i++) stepTennis(s, 1 / 60)
  assert.ok(s.opponent.z > -4)
  const high = structuredClone(s)
  assert.ok(swingTennis(s, { aim: 0 }))
  assert.ok(swingTennis(high, { aim: 0, lob: true }))
  for (let i = 0; i < 120 && s.ball?.lastHit === 'player'; i++) stepTennis(s, 1 / 60)
  assert.equal(s.ball?.shot, 'volley')
  for (let i = 0; i < 180 && high.phase === 'rally'; i++) stepTennis(high, 1 / 60)
  assert.equal(high.score.player, 1)
  assert.equal(high.winners, 1)
})

test('Rosa reads repeated lanes only after the second shot is played, changing aim alone never fools her', () => {
  const s = receive(4, .6)
  assert.equal(s.ball.shot, 'rally')
  Object.assign(s.player, tennisSetup(s))
  for (let i = 0; i < 180 && tennisReach(s) !== 'drive'; i++) stepTennis(s, 1 / 60, { pointerAim: { x: -1 } })
  assert.equal(s.repeated, false)
  assert.ok(swingTennis(s, { aim: .7 }))
  for (let i = 0; i < 180 && s.ball?.lastHit === 'player'; i++) stepTennis(s, 1 / 60)
  assert.equal(s.ball.shot, 'attack')
  assert.equal(tennisRead(s).open, -1)
  assert.equal(s.opponent.cover, 2.55)
})

test('the coach picks the last actionable mistake, then falls back to the partner’s tell', () => {
  const s = createTennisMatch({ rung: 3 })
  assert.equal(tennisCoach(s), TENNIS_RIVALS[3].tip)
  s.late++
  assert.match(tennisCoach(s), /Late shots/)
  for (const [lastMiss, cue] of [['net', /over the net/], ['serve', /bounce/], ['lob', /Back up/], ['drop', /Move up/]]) {
    assert.match(tennisCoach({ ...s, lastMiss }), cue)
  }
  assert.match(tennisCoach({ ...s, clean: 2, lastMiss: 'out' }), /float wide/)
  for (const rung of [-1, 2.5, 5, '1', null]) assert.equal(createTennisMatch({ rung }).rival, 'jules')
})

// A player guided by the visible setup shoes, timing and open-lane cues.
// No edits to score or positions. Every movement uses the normal stick range.
function play(rung, hz) {
  const s = createTennisMatch({ rung })
  let shoes = null
  for (let i = 0; i < 80 * hz && s.phase !== 'done'; i++) {
    shoes = s.ball?.lastHit === 'opponent' ? tennisSetup(s) || shoes : null
    const dx = (shoes?.x ?? 0) - s.player.x, dz = (shoes?.z ?? 8.2) - s.player.z
    const scale = Math.max(.25, Math.hypot(dx, dz))
    const input = { move: { x: dx / scale, z: dz / scale } }
    if (s.phase === 'serve' && s.server === 'player') Object.assign(input, { primaryPressed: true, pointerAim: { x: .35 } })
    if (tennisReach(s) === 'drive') {
      input.pointerAim = { x: tennisRead(s).open || -(Math.sign(s.opponent.x) || 1) }
      if (s.opponent.rushing) input.secondaryPressed = true
      else input.primaryPressed = true
    }
    stepTennis(s, 1 / hz, input)
  }
  return s
}

test('reading the court beats all five at 30, 60 and 120 Hz, and each fixed-step rematch reproduces', () => {
  for (const [rung, rival] of TENNIS_RIVALS.entries()) {
    const run = play(rung, 60)
    assert.equal(run.winner, 'player', rival.name)
    assert.ok(run.clean > 0)
    assert.deepEqual(play(rung, 60), run)
    for (const hz of [30, 120]) assert.deepEqual(play(rung, hz).score, run.score)
  }
})
