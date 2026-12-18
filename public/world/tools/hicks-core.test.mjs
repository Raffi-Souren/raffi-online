import assert from 'node:assert/strict'
import test from 'node:test'
import { hookGrooves, brakeForHook, hicksCourse, hookClearance, hookFleet, hookParking, hookProgress, hookTurnSpeed, readHookBest, startHook, stepHook } from '../game/hicks-core.js'
import { readHicksTape, tapePose } from '../game/hicks-tape-core.js'

const course = hicksCourse({ x: 0, startZ: 300, z: 393, radius: 17 }, 5.2)
const tick = (run, x, z, overrides = {}) => stepHook(run, {
  x, z, yaw: Math.PI, lateral: 0, speed: 10, lastImpact: 0, ...overrides,
}, .05)
const at = (stage, x, z) => ({ ...startHook(course), stage, x, z, side: 1, elapsed: 10 })

test('recording starts with throttle, stays bounded for the whole trial and ends at the timing beam', () => {
  const run = startHook(course)
  tick(run, 0, course.grid, { speed: 0 })
  assert.deepEqual(run.frames, [[0, 0, 0, 0, 0]])
  for (let i = 0; i < 1800; i++) tick(run, 1, course.grid + .5, { brakePressure: .35 })
  assert.ok(run.frames.length <= 901)
  assert.deepEqual(run.frames[1], [100, 100, 50, 3142, 1])
  const final = { ...at('straight', 1, course.grid + .25), split: 7 }
  tick(final, 2, course.grid - 1, { yaw: 3 * Math.PI })
  assert.deepEqual(final.frames.at(-1), [10010, 120, 0, 3142, 0])
  assert.equal(startHook(course).frames.length, 1)
})

const tape = {
  car: 'sedan', label: 'Four-door', time: 12, split: 9,
  frames: [[0, 0, 0, 0, 0], [6000, 500, 8900, 3100, 1], [8000, -300, 6000, -3100, 0], [12000, 20, 0, -3142, 0]],
}

test('seeking on the TV and racing the same lights use metres, simulation time and the shortest yaw arc', () => {
  const saved = readHicksTape(JSON.stringify(tape))
  assert.deepEqual(saved, tape)
  assert.equal(tapePose(saved, 8).brake, false)
  assert.deepEqual(tapePose(saved, 7), { x: 1, z: 74.5, yaw: Math.PI, brake: true })
  assert.equal(tapePose(saved, 90).x, .2)
  assert.deepEqual(tapePose(saved, -1), { x: 0, z: 0, yaw: 0, brake: false })
})

test('old times, malformed frames, out-of-course coordinates and incomplete or oversized tapes are ignored', () => {
  for (const raw of [null, '{', 'null', '{"time":12,"split":9}', ' '.repeat(32769)]) assert.equal(readHicksTape(raw), null)
  const change = (i, value) => tape.frames.map((f, j) => i === j ? value : f)
  for (const patch of [
    { car: 'bad:id' }, { label: '' }, { time: 91 }, { split: -1 }, { split: 12 }, { time: 13 },
    { frames: [] }, { frames: Array(903).fill([]) }, { frames: change(0, [1, 0, 0, 0, 0]) },
    { frames: change(1, [6000, 0, 80, 0, 0]) }, { frames: change(2, [6000, 0, 0, 0, 0]) },
    { frames: change(3, [12000, 100, 1, 0, 0]) },
    ...[null, [1], [8000, -1701, 0, 0, 0], [8000, 0, 9801, 0, 0], [8000, 0, 0, 3143, 0],
      [8000, 0, 0, 0, 2], [8000, '0', 0, 0, 0]].map(frame => ({ frames: change(2, frame) })),
  ]) assert.equal(readHicksTape(JSON.stringify({ ...tape, ...patch })), null)
})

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

test('the approach grooves are inside the road and use 48 triangles for both lanes', () => {
  for (const sides of ['', 'left', 'right', 'both']) {
    const marks = hookGrooves(course, hookProgress(sides).missing)
    assert.equal(marks.length * 2, 48)
    assert.ok(marks.flatMap(m => m.corners).every(([x, z]) =>
      Math.abs(x) < course.halfWidth - 1 && z >= course.grid + 16 && z <= course.grid + 28))
    const gold = marks.filter(m => m.gold)
    const sign = sides === 'right' ? 1 : sides === 'left' ? -1 : 0
    assert.equal(gold.length, sign ? 12 : 0)
    for (const { corners, gold } of marks) {
      if (gold) assert.equal(Math.sign(corners[0][0]), sign)
      const length = corners[2][1] - corners[0][1]
      if (gold) assert.ok(length > 1 && length < 2)
      else assert.equal(length, 2)
    }
  }
})
