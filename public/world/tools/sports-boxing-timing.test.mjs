import test from 'node:test'
import assert from 'node:assert/strict'
import { boxingCue, boxingWatchInput, createBoxingMatch, stepBoxing } from '../game/sports-boxing-core.js'

function round() {
  const m = createBoxingMatch()
  m.phase = 'round'
  m.player.z = .55
  m.opponent.z = -.55
  return m
}

function play(m, frames, input = {}) {
  for (let i = 0; i < frames; i++) stepBoxing(m, 1 / 120, input)
}

test('the guard cue lines up with scoring and a late counter tap still earns two', () => {
  const m = round()
  do { play(m, 1) } while (!boxingCue(m).guardNow && m.time < 1)
  assert.ok(boxingCue(m).guardNow)
  play(m, 42, { guardHeld: true })
  assert.equal(m.perfectGuards, 1)
  play(m, 89)
  assert.ok(boxingCue(m).counter)
  play(m, 1, { secondaryPressed: true })
  assert.equal(boxingCue(m).counter, false)
  play(m, 32)
  assert.equal(m.score.player, 2)
  assert.equal(m.counters, 1)
})

test('a touch or an early block cannot award the timed-guard bonus', () => {
  for (const guardHeld of [true, false]) {
    const m = round()
    play(m, 90, { guardHeld })
    assert.equal(m.score.opponent, guardHeld ? 0 : 1)
    assert.equal(boxingCue(m).counter, false)
    play(m, 1, { secondaryPressed: true })
    play(m, 32)
    assert.equal(m.score.player, 1)
    assert.equal(m.counters, 0)
  }
})

test('a late sidestep opens a counter even inside normal reach', () => {
  const m = round()
  play(m, 60)
  play(m, 27, { move: { x: 1 } })
  assert.ok(boxingCue(m).close)
  assert.equal(m.score.opponent, 0)
  assert.equal(m.defenses, 1)
  assert.ok(boxingCue(m).counter)
})

test('taps buffer at the end of recovery and expire while holding guard', () => {
  for (const guardHeld of [false, true]) {
    const m = round()
    m.opponent.cooldown = 4
    m.player.cooldown = .1
    play(m, 1, { primaryPressed: true, guardHeld })
    play(m, 20, { guardHeld })
    play(m, 85, { primaryHeld: true })
    assert.equal(m.score.player, guardHeld ? 0 : 1)
  }
})

test('the watch round demonstrates different defenses across rendering rates', () => {
  for (const rate of [24, 30, 60, 120]) {
    const m = createBoxingMatch({ mode: 'watch' })
    const types = new Set()
    for (let i = 0; i < rate * 60 && m.phase !== 'done'; i++) {
      stepBoxing(m, 1 / rate, boxingWatchInput(m))
      for (const e of m.events) types.add(e.type)
    }
    assert.ok(types.has('evade') && types.has('guard'))
    assert.ok(m.counters > 0 && m.perfectGuards > 0)
    assert.equal(m.phase, 'done')
  }
})
