import assert from 'node:assert/strict'
import test from 'node:test'
import { brakeForHook, hicksCourse, hookClearance, hookFleet, hookParking, hookProgress, hookTurnSpeed, readHookBest, startHook, stepHook } from '../game/hicks-core.js'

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

test('the gold record takes two different entries, in either order, even on a slower second run', () => {
  function finish(side, best) {
    const run = { ...at('straight', 0, course.grid + .2), side, split: 7, best }
    tick(run, 0, course.grid - .8)
    return run
  }
  for (const [side, missing] of [[1, 'right'], [-1, 'left']]) {
    const first = hookProgress(null, finish(side))
    assert.equal(first.left, side === 1)
    assert.equal(first.right, side === -1)
    assert.equal(first.unlocked, false)
    assert.match(first.detail, new RegExp(missing))
    assert.deepEqual(hookProgress(first.sides, finish(side)), first)
    const slower = finish(-side, { time: 9, split: 6 })
    assert.equal(slower.personalBest, false)
    const gold = hookProgress(first.sides, slower)
    assert.ok(gold.unlocked && gold.left && gold.right)
    assert.equal(gold.missing, '')
    assert.deepEqual(hookProgress(gold.sides), gold)
    assert.deepEqual(hookProgress(gold.sides, finish(side)), gold)
  }
})

test('misses, retries, invalid splits and old best times cannot earn a side', () => {
  const empty = hookProgress()
  const half = hookProgress('left')
  const run = { ...at('straight', 0, course.grid + .2), side: -1, split: 7 }
  const finish = { ...run, stage: 'finish' }
  for (const invalid of [startHook(course), run, { ...run, stage: 'miss' }, { ...finish, side: 0 },
    { ...finish, split: null }, { ...finish, split: 11 }, { ...finish, elapsed: 91 }]) {
    assert.deepEqual(hookProgress(null, invalid), empty)
    assert.deepEqual(hookProgress(half.sides, invalid), half)
  }
  for (const raw of [null, '', 'wrong', 'BOTH', '{"time":12,"split":7}']) {
    assert.deepEqual(hookProgress(raw), empty)
  }
})

test('Hicks offers a single available example of each model, keeping the driver’s own car and tune', () => {
  const car = (archetypeId, topSpeed = 18) => ({ kind: 'car', archetypeId, handling: { topSpeed }, speed: 0 })
  const gt = { ...car('gt', 44), occupied: true, speed: 5 }
  const van = { ...car('van'), driven: true }
  const lot = [car('van'), gt, car('gt'), van, { ...car('car'), traffic: true },
    { ...car('board'), kind: 'skateboard' }, { ...car('taxi'), occupied: true },
    { ...car('bus'), speed: 2 }, { ...car('truck'), damage: 1 }, { ...car('job'), missionId: 'gig' }]
  const choices = hookFleet(lot, gt)
  assert.equal(choices.length, 2)
  assert.equal(choices[0], gt)
  assert.equal(choices[1], van)
})

test('a blocked grid or full bays cancel the entire swap, leaving residents and traffic alone', () => {
  const ride = { x: -200, z: 20 }
  const current = { x: 0, z: course.grid, occupied: true }
  const fleet = [ride, current]
  const person = { x: 0, z: course.grid + 1, r: .4 }
  assert.equal(hookParking(course, ride, current, fleet, c => hookClearance(c, [person])), null)
  assert.equal(hookParking(course, ride, current, fleet, c => c.z === course.grid), null)
  for (const blocked of [{ traffic: true }, { missionId: 'gig', driven: true }, { occupied: true }, {}]) {
    const parked = { x: 0, z: course.grid, ...blocked }
    assert.equal(hookParking(course, ride, current, [...fleet, parked], () => true), null)
    parked.z = course.z
    const plan = hookParking(course, ride, current, [...fleet, parked], () => true)
    assert.deepEqual(plan.map(b => b.vehicle), [current])
  }
  assert.deepEqual(current, { x: 0, z: course.grid, occupied: true })
})

test('a heavy car needs an earlier, slower turn and the cue releases without flashing', () => {
  const heavy = { brake: 8, grip: 6 }, light = { brake: 18, grip: 12 }
  assert.ok(hookTurnSpeed(heavy) < hookTurnSpeed(light))
  assert.equal(hookTurnSpeed({ ...light, lateralGrip: 8 }), Math.sqrt(8 * 10 * .68))
  for (const handling of [heavy, light]) {
    const run = at('approach', 0, 364)
    tick(run, 0, 365, { speed: 20, handling })
    assert.equal(run.braking, true)
    tick(run, 0, 365.5, { speed: hookTurnSpeed(handling), handling })
    assert.equal(run.braking, false)
    tick(run, 0, 366, { speed: hookTurnSpeed(handling) + .5, handling })
    assert.equal(run.braking, false)
  }
})
