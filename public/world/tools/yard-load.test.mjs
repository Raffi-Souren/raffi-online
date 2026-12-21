import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFixedClock } from '../engine/fixed-step.js'
import { CASES, DECK_Y, createLoad, dropCase, stepLoad, yardPose, loadQuality } from '../game/yard-load-core.js'

function until(state, ready, limit = 800) {
  for (let i = 0; i < limit; i++) {
    if (ready(state)) return state
    state = stepLoad(state)
  }
  assert.fail('Never reached the expected load state from ' + JSON.stringify(state))
}

const swinging = s => s.phase === 'swing'
const perfect = s => Math.abs(yardPose(s).offset) < 3

test('Three different cases swing clear of the ground, settle into distinct slots and finish once', () => {
  let state = createLoad()
  assert.equal(loadQuality(state), 0)
  assert.equal(new Set(CASES.map(c => c.bay)).size, 3)
  for (const [i, cargo] of CASES.entries()) {
    assert.equal(state.loaded, i)
    for (let tick = 0; tick < cargo.period * 60; tick++) {
      const pose = yardPose(state)
      assert.ok(pose.x > 56 && pose.x < 544)
      assert.ok(pose.height < DECK_Y - 84)
      assert.ok(pose.height > 168)
      state = stepLoad(state)
    }
    state = until(state, perfect)
    const before = yardPose(state)
    state = dropCase(state)
    assert.equal(yardPose(state).x, before.x)
    assert.equal(yardPose(state).height, before.height)
    assert.equal(dropCase(state), state)
    state = until(state, s => s.phase === 'settle')
    assert.equal(yardPose(state).x, cargo.bay)
    assert.equal(yardPose(state).height, DECK_Y)
    assert.equal(dropCase(state), state)
    state = until(state, s => s.loaded > i)
  }
  assert.equal(state.phase, 'done')
  assert.equal(yardPose(state), null)
  assert.equal(stepLoad(state), state)
  assert.equal(dropCase(state), state)
  assert.ok(loadQuality(state) > .97 && loadQuality(state) <= 1)
})

test('Misses catch above existing gear, slow the swing, cost quality and allow unlimited retries', () => {
  let state = until(dropCase(until(createLoad(), perfect)), swinging)
  const points = state.points
  const fast = stepLoad(state).angle
  for (let i = 0; i < 15; i++) {
    state = until(dropCase(state), s => s.phase === 'miss')
    assert.equal(dropCase(state), state)
    assert.ok(yardPose(state).height < DECK_Y - 84)
    state = until(state, swinging)
    assert.equal(state.mistakes, i + 1)
    assert.equal(state.points, points)
    assert.equal(state.loaded, 1)
    assert.ok(stepLoad(state).angle > 0 && stepLoad(state).angle < fast)
  }
  state = until(dropCase(until(state, perfect)), swinging)
  assert.equal(state.misses, 0)
  state = until(dropCase(until(state, perfect)), s => s.phase === 'done')
  assert.equal(loadQuality(state), 0)
})

test('The projected arrow defines the exact catch window, including slight swivel after release', () => {
  let state = createLoad()
  let led = false
  for (let i = 0; i < 360; i++) {
    const { x, aim, ready } = yardPose(state)
    const bay = CASES[0].bay
    assert.equal(ready, Math.abs(aim - bay) <= 56)
    if (ready && Math.abs(x - bay) > 56) led = true
    assert.equal(ready, dropCase(state).release.ready)
    state = stepLoad(state)
  }
  assert.ok(led)
})

test('A tap 100 ms after each signal lands on every display rate, with or without slow swing', () => {
  for (const slow of [false, true]) {
    const ticks = []
    for (const hz of [30, 60, 120]) {
      const clock = createFixedClock()
      let state = createLoad(slow)
      let signal = null
      let elapsed = 0
      for (let frame = 0; frame < 30 * hz && state.phase !== 'done'; frame++) {
        if (yardPose(state).ready && signal === null) signal = frame
        if (signal !== null && frame - signal >= hz / 10) {
          state = dropCase(state)
          signal = null
        }
        clock.advance(1 / hz, () => {
          state = stepLoad(state)
          elapsed++
          return state.phase !== 'done'
        })
      }
      assert.equal(state.phase, 'done')
      assert.equal(state.mistakes, 0)
      ticks.push(elapsed)
    }
    assert.ok(Math.max(...ticks) - Math.min(...ticks) <= CASES.length)
  }
})

test('The last cabinet slots between the outer cases even at both edges of the window', () => {
  let state = createLoad()
  for (let i = 0; i < 2; i++) state = until(dropCase(until(state, perfect)), swinging)
  let caught = 0
  for (let tick = 0; tick < 270; tick++) {
    const pose = yardPose(state)
    if (pose.ready && Math.abs(pose.offset) >= 46) {
      caught++
      let falling = dropCase(state)
      while (falling.phase === 'drop') {
        const { height, x, tilt } = yardPose(falling)
        if (height >= DECK_Y - 84) {
          assert.ok(Math.abs(x - CASES[2].bay) < 18)
          assert.ok(Math.abs(tilt) < 3)
        }
        falling = stepLoad(falling)
      }
    }
    state = stepLoad(state)
  }
  assert.ok(caught > 1)
})
