import test from 'node:test'
import assert from 'node:assert/strict'
import { ROUNDS, cypherBar, cypherStep, flipPad } from '../game/cypher-core.js'

test('a pad toggles one sound without changing the rival or the clock', () => {
  const round = ROUNDS[0]
  const edited = flipPad(round.loop, 2, 3)
  assert.deepEqual(edited, [17, 68, 41])
  assert.deepEqual(round.loop, [17, 68, 33])
  assert.deepEqual(flipPad(edited, 2, 3), round.loop)
  assert.equal(cypherStep(-.02), -1)
  assert.equal(cypherStep(4.55), 0)
  assert.equal(cypherStep(4.565), 1)
  assert.equal(cypherStep(8), 0)
})

test('each challenge needs a flip, allows different solutions and rejects a wall of sound', () => {
  const answers = [
    [[33, 68, 136], [49, 34, 137]],
    [[21, 10, 21], [137, 160, 137]],
    [[21, 42, 192], [148, 41, 66]],
  ]
  for (const [i, round] of ROUNDS.entries()) {
    for (const loop of [round.loop, [0, 0, 0], [255, 255, 255]]) assert.ok(!round.judge(loop).every(Boolean))
    for (const loop of answers[i]) assert.deepEqual(round.judge(loop), [true, true, true])
  }
  assert.deepEqual(ROUNDS[1].judge([21, 17, 19]), [true, false, false])
  assert.deepEqual(ROUNDS[2].judge([21, 21, 3]), [true, false, false])
})

test('the audible loop matches each swung pad and leaves silent pads empty', () => {
  for (const round of ROUNDS) {
    const empty = cypherBar(round, [0, 0, 0], 2)
    assert.ok(empty.every(e => e.part === 'hat'))
    const notes = cypherBar(round, [1, 2, 132], 2).filter(e => e.part !== 'hat')
    assert.deepEqual(notes.map(e => e.part), ['kick', 'clap', 'sub', 'sub'])
    assert.deepEqual(notes.map(e => cypherStep(e.beat)), [0, 1, 2, 7])
    assert.notEqual(notes[2].hz[0], notes[3].hz[0])
    assert.ok(notes.every(e => e.beat >= 8 && e.beat < 12))
  }
})
