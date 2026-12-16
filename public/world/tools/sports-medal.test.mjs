import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SPORT_IDS, emptySportsProgress, settleSportResult, sportChallenge, sportSeed, validateSportsProgress } from '../game/sports-core.js'
import { createTennisMatch, swingTennis, stepTennis, tennisLanding } from '../game/sports-tennis-core.js'
import { createSoccerMatch, passSoccer, stepSoccer } from '../game/sports-soccer-core.js'
import { createBoxingMatch, stepBoxing, boxingCue } from '../game/sports-boxing-core.js'

const session = (extra = {}) => ({ token: 4, generation: 4, opened: true, ended: false, mode: 'match', id: 'tennis', ...extra })
const win = { completed: true, won: true, scoreFor: 3, scoreAgainst: 1, bestMetric: 6 }

test('a completed match win records once and earns the first-win medal', () => {
  const first = settleSportResult(emptySportsProgress(), session(), win)
  assert.deepEqual([first.accept, first.record, first.newMedal], [true, true, true])
  assert.equal(first.state.tennis.wins, 1)
  assert.equal(validateSportsProgress(first.state).ok, true)
  const again = settleSportResult(first.state, session(), win)
  assert.equal(again.newMedal, false, 'the medal is only ever earned once')
  assert.equal(again.state.tennis.wins, 2)
})

test('practice, watching, quitting, stale games and repeated callbacks never record or award', () => {
  const progress = emptySportsProgress()
  const cases = {
    practice: [session({ mode: 'practice' }), win, true],
    watch: [session({ mode: 'watch' }), win, true],
    'a repeated callback': [session({ ended: true }), win, false],
    'a game from before a restart': [session({ token: 3 }), win, false],
    'the park already closed': [session({ opened: false }), win, false],
    'a quit with no result': [session(), undefined, true],
    'an unfinished match': [session(), { ...win, completed: false }, true],
    'a malformed result': [session(), { ...win, won: 'yes' }, true],
    'a broken metric': [session(), { ...win, bestMetric: NaN }, true],
    'an unknown sport': [session({ id: 'darts' }), win, true],
  }
  for (const [name, [state, result, accept]] of Object.entries(cases)) {
    const settled = settleSportResult(progress, state, result)
    assert.equal(settled.accept, accept, name)
    assert.equal(settled.record, false, name)
    assert.equal(settled.newMedal, false, name)
    assert.deepEqual(settled.state, progress, name)
  }
})

test('personal targets can improve in a loss, ties keep the best and only a recorded match changes the seed', () => {
  for (const id of SPORT_IDS) {
    const initial = emptySportsProgress()
    assert.equal(sportSeed(initial[id]), 27183)
    assert.equal(sportChallenge(initial[id]).target, 1)
    const loss = settleSportResult(initial, session({ id }), { ...win, won: false })
    assert.ok(loss.record && !loss.newMedal)
    const saved = validateSportsProgress(JSON.parse(JSON.stringify(loss.state))).state
    assert.deepEqual(saved, loss.state)
    assert.notEqual(sportSeed(saved[id]), sportSeed(initial[id]))
    for (const other of SPORT_IDS.filter(sport => sport !== id)) assert.equal(sportSeed(saved[other]), 27183)
    assert.deepEqual(sportChallenge(saved[id], 7), { current: 7, previous: 6, target: 7, improved: true, next: 8 })
    for (const metric of [0, 6]) {
      const goal = sportChallenge(saved[id], metric)
      assert.ok(!goal.improved && goal.target === 7 && goal.next === 7)
    }
    for (const mode of ['watch', 'practice']) {
      const result = settleSportResult(saved, session({ id, mode }), { ...win, bestMetric: 10 })
      assert.equal(sportSeed(result.state[id]), sportSeed(saved[id]))
      assert.equal(result.state[id].best, 6)
    }
    const firstWin = settleSportResult(saved, session({ id }), { ...win, bestMetric: 3 })
    assert.ok(firstWin.newMedal)
    assert.deepEqual(firstWin.state[id], { played: 2, wins: 1, best: 6, medal: true, lastWon: true })
  }
})

test('rematches change court placement, passing lanes and footwork while preserving the learned cues', () => {
  function opening(seed) {
    const t = createTennisMatch({ seed })
    t.feeds = 0 // sample the first competitive return, after the two beginner feeds
    swingTennis(t)
    for (let i = 0; i < 300 && t.ball?.lastHit === 'player'; i++) stepTennis(t, 1 / 120)
    assert.equal(t.ball.lastHit, 'opponent')
    const s = createSoccerMatch({ seed })
    assert.equal(s.actors[0].x, s.ball.x)
    for (let i = 0; i < 120; i++) stepSoccer(s, 1 / 120)
    assert.ok(passSoccer(s))
    const flank = Math.sign(s.ball.vx)
    for (let i = 0; i < 96; i++) stepSoccer(s, 1 / 120, { move: { x: 0, z: -1 } })
    assert.equal(s.completedPasses, 1)
    const b = createBoxingMatch({ seed }), pattern = [], positions = [], beats = [], cues = [0, 0, 0]
    for (let i = 0; i < 1080; i++) {
      stepBoxing(b, 1 / 120)
      if (b.events.some(e => e.type === 'telegraph')) {
        pattern.push(b.opponent.attack.kind)
        positions.push(b.opponent.x)
        beats.push(i)
      }
      if (boxingCue(b).guardNow) cues[b.turn - 1]++
    }
    assert.deepEqual(pattern, ['jab', 'jab', 'body'])
    return { landing: tennisLanding(t.ball).x, flank, positions, beats, cues }
  }
  const first = opening(sportSeed({ played: 0 })), next = opening(sportSeed({ played: 1 }))
  assert.deepEqual(first, opening())
  assert.deepEqual(next, opening(sportSeed({ played: 1 })))
  assert.notEqual(first.landing, next.landing)
  assert.equal(first.flank, -next.flank)
  assert.notDeepEqual(first.positions, next.positions)
  assert.notDeepEqual(first.beats, next.beats)
  assert.deepEqual(first.cues, next.cues)
})

test('every sport reports a completed match only from its finished state', () => {
  for (const name of ['sports-tennis.js', 'sports-soccer.js', 'sports-boxing.js']) {
    const source = readFileSync(new URL('../game/' + name, import.meta.url), 'utf8')
    const calls = source.match(/finish\(\{[^}]*\}/g) || []
    assert.equal(calls.length, 1, name)
    assert.match(calls[0], /completed: ?true/, name)
    const before = source.slice(0, source.indexOf(calls[0])).slice(-260)
    assert.match(before, /phase ?=== ?'done'/, `${name} reports only once the match is done`)
  }
  const host = readFileSync(new URL('../game/sports.js', import.meta.url), 'utf8')
  assert.match(host, /settleSportResult\(progress,\{token,generation,opened,ended,mode,id\},result\)/)
  assert.doesNotMatch(host, /recordSportResult/, 'the host records only through the gate')
})
