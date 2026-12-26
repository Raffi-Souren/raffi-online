import test from 'node:test'
import assert from 'node:assert/strict'
import { LOOP, partLoop, readCut, cutLoop, cutStep } from '../game/dig-core.js'

test('a cut starts with Ray’s bass in order, then moves whole beats with their swing', () => {
  const cut = readCut(null)
  const original = partLoop(0)
  const notes = events => events.map(e => [Math.round(e.beat * 1000), e.hz, e.gain])
  assert.deepEqual(notes(cutLoop(cut, 0)), notes(original))
  cut.bass = [3, 3, 0, 1]
  const loop = cutLoop(cut, 0)
  for (const bar of [0, 4, 8, 12]) {
    const slice = original.filter(e => Math.floor(e.beat) === bar + 3)
    for (const target of [0, 1]) {
      assert.deepEqual(notes(loop.filter(e => Math.floor(e.beat) === bar + target)),
        notes(slice.map(e => ({ ...e, beat: e.beat - 3 + target }))))
    }
  }
  assert.deepEqual(partLoop(0), original, 'the source record is unchanged')
})

test('the eight pad steps follow the loop clock, even muted, across every bar', () => {
  const cut = readCut(null)
  cut.kick = '10000001'
  cut.snare = '00000000'
  cut.hat = '00001000'
  const events = cutLoop(cut, 2)
  assert.equal(events.length, 12)
  assert.deepEqual(events.filter(e => e.part === 'kick').map(e => e.beat), [0, 3.5, 4, 7.5, 8, 11.5, 12, 15.5])
  assert.ok(events.every(e => e.beat >= 0 && e.beat < LOOP.beats && e.gain > 0))
  assert.deepEqual(events.map(e => cutStep(e.beat)), [0, 4, 7, 0, 4, 7, 0, 4, 7, 0, 4, 7])
  assert.equal(cutStep(-0.1), -1)
  assert.equal(cutStep(16), 0)
  cut.kick = cut.hat = '00000000'
  assert.deepEqual(cutLoop(cut, 2), [])
})

test('a saved desk pattern reopens intact and never overwrites the horn reply or other parts', () => {
  const cut = readCut(null)
  cut.bass[2] = 1
  cut.kick = '10011001'
  const saved = readCut(JSON.stringify(cut))
  assert.deepEqual(saved, cut)
  const answer = [[0, 2], [4, 1], [8, 2]]
  for (const i of [1, 3, 4, 5]) assert.deepEqual(cutLoop(saved, i, answer), partLoop(i, answer))
  for (const bad of ['{', 'null', '{}', '0'.repeat(500), ...[{ bass: [0, 1, 2, 4] }, { bass: [0] }, { snare: 11111111 }, { hat: '1111111X' }, { kick: '1' }].map(change => JSON.stringify({ ...cut, ...change }))]) {
    assert.deepEqual(readCut(bad), readCut(null))
  }
})
