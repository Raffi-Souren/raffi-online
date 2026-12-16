import assert from 'node:assert/strict'
import test from 'node:test'
import { brakeForHook, hicksCourse, readHookBest, startHook, stepHook } from '../game/hicks-core.js'

const course = hicksCourse({ x: 0, startZ: 300, z: 393, radius: 17 }, 5.2)
const tick = (run, x, z, overrides = {}) => stepHook(run, {
  x, z, yaw: Math.PI, lateral: 0, speed: 10, lastImpact: 0, ...overrides,
}, .05)
const at = (stage, x, z) => ({ ...startHook(course), stage, x, z, side: 1, elapsed: 10 })

test('waiting and retrying do not charge time or inherit a split or a missed gate', () => {
  const run = startHook(course)
  for (let i = 0; i < 100; i++) tick(run, 0, course.grid, { speed: 0 })
  assert.equal(run.elapsed, 0)
  tick(run, 0, course.grid + .5)
  assert.equal(run.elapsed, .05)
  assert.equal(run.stage, 'approach')
  stepHook(run, { x: 0, z: 390 }, 0)
  assert.equal(run.stage, 'approach')
  tick(run, 0, course.grid + .75, { lastImpact: 3 })
  assert.equal(run.stage, 'miss')
  const retry = startHook(course)
  assert.equal(retry.stage, 'ready')
  assert.equal(retry.side, 0)
  assert.equal(retry.split, null)
})

test('enter either side, clear the tip and come back through the opposite lane', () => {
  for (const side of [-1, 1]) {
    const run = at('approach', 10 * side, 392)
    tick(run, 10 * side, 394)
    assert.equal(run.side, side)
    assert.equal(run.stage, 'round')
    tick(run, 10 * side, 398)
    assert.equal(run.stage, 'return')
    tick(run, 10 * side, 394)
    tick(run, 10 * side, 392)
    assert.equal(run.stage, 'miss')
  }
  const chord = at('return', 1, 397.95)
  tick(chord, -1, 397.95)
  assert.equal(chord.stage, 'miss')
})

test('teleport, reverse, kerb, impact, timeout and sideways exits cannot set a record', () => {
  for (const [run, x, z, car] of [
    [startHook(course), 0, 368],
    [startHook(course), 0, course.grid - .1, { speed: -1 }],
    [at('approach', 5, 352), 5.3, 353],
    [at('return', 2, 409), 2, 410],
    [at('round', 10, 394), 10, 392],
    [at('exit', 1, 362), 1, 360, { yaw: .4 }],
    [at('exit', 1, 362), 1, 360, { lateral: 3 }],
    [at('straight', 0, 313), 0, 311, { lastImpact: 2 }],
    [{ ...at('straight', 0, 313), elapsed: 89.999 }, 0, 311],
    [at('straight', 0, 313), 0, 311, { yaw: 0 }],
  ]) {
    tick(run, x, z, car)
    assert.equal(run.stage, 'miss')
    tick(run, 0, 311)
    assert.equal(run.personalBest, false)
  }
})

test('timing beams interpolate inside the step and records only improve once', () => {
  const exit = at('exit', 1, course.exit + .3)
  tick(exit, 1, course.exit - .7)
  assert.ok(Math.abs(exit.split - 10.015) < 1e-8)
  for (const time of [9, 12]) {
    const run = { ...at('straight', 0, 312.2), best: { time, split: 7 }, split: 7.1 }
    tick(run, 0, 311.2)
    assert.equal(run.stage, 'finish')
    assert.ok(Math.abs(run.elapsed - 10.01) < 1e-8)
    assert.equal(run.personalBest, time === 12)
    tick(run, 0, 310, { lastImpact: 6 })
    assert.equal(run.stage, 'finish')
  }
})

test('local bests ignore malformed data and the brake hint adapts to the car', () => {
  const good = { time: 15.2, split: 10.1 }
  assert.deepEqual(readHookBest(JSON.stringify(good)), good)
  for (const raw of ['{}', null, '{', '{"time":92,"split":1}', '{"time":4,"split":7}', '{"time":"5","split":1}'])
    assert.equal(readHookBest(raw), null)
  const car = { speed: 20, z: 350, handling: { brake: 18, grip: 12 } }
  assert.equal(brakeForHook(course, car), false)
  assert.equal(brakeForHook(course, { ...car, handling: { brake: 8, grip: 6 } }), true)
  assert.equal(brakeForHook(course, { ...car, speed: 8, z: 380 }), false)
})
