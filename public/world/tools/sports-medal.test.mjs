import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { emptySportsProgress, settleSportResult, validateSportsProgress } from '../game/sports-core.js'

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
