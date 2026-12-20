import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createFixedClock } from '../engine/fixed-step.js'
import { stepBoardPush } from '../engine/board-ride-core.js'
import {
  airTrick, appendAir, boardTrick, catchGrind, createLine, gradeBoardAir, lineTotal,
  linkTrick, popVelocity, revertPose, stepBoardAir, stepGrind, stepManual,
} from '../game/skate-core.js'

const dt = 1 / 60
const ride = { x: 0, y: 0, z: 5, speed: 8, yaw: 0, lateral: 0 }
const h = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).archetypes.skateboard.handling

test('a push has a kick and a recovery, a carve cannot push, and sliding scrubs speed', () => {
  const v = { speed: 0 }
  const push = n => {
    for (let i = 0; i < n; i++) stepBoardPush(v, h, 1, 0, 0, false, dt)
  }
  stepBoardPush(v, h, 0, 0, 1, false, dt)
  assert.equal(v.speed, 0)
  push(7)
  assert.ok(v.push > .95)
  push(8)
  assert.ok(v.speed > 2.35 && v.speed <= 2.4)
  const kick = v.speed
  push(16)
  assert.equal(v.push, 0)
  assert.ok(v.speed <= kick)
  push(9)
  assert.ok(v.speed > kick + 1)
  push(600)
  assert.ok(v.speed > 11 && v.speed <= 11.5)
  const before = v.speed
  stepBoardPush(v, h, 1, 0, 1, true, dt)
  assert.ok(v.powerslide)
  assert.ok(v.speed < before - .1)
  stepBoardPush(v, h, 0, 1, -.8, false, dt)
  assert.ok(v.powerslide)
  stepBoardPush(v, h, 0, 0, 0, false, dt)
  assert.equal(v.powerslide, false)
})

test('charge caps at 350 ms, with extra pop for speed and positive ramp momentum', () => {
  assert.equal(popVelocity(0, 0), 5.4)
  assert.equal(popVelocity(.35, 0), 8.2)
  assert.equal(popVelocity(2, 0), 8.2)
  assert.ok(Math.abs(popVelocity(.35, 30) - 9.8) < 1e-8)
  assert.ok(popVelocity(.35, 8, -.4) > popVelocity(.35, 8) + 3)
  assert.equal(popVelocity(.35, 8, .4), popVelocity(.35, 8))
})

test('the same charged line lands at the same tick and apex at 30, 60 and 120 Hz', () => {
  function play(hz, charge) {
    const clock = createFixedClock()
    const t = airTrick(0, popVelocity(charge, ride.speed))
    let apex = 0, result
    for (let frame = 0; frame < 2 * hz; frame++) clock.advance(1 / hz, delta => {
      if (result) return
      const pose = stepBoardAir(t, ride, { x: 0, y: 1, flip: !t.t }, 0, delta)
      apex = Math.max(apex, pose.boardHop)
      result = pose.result
    })
    return [apex, t.t, result.grade, t.flip.name]
  }
  const charged = play(60, .35)
  assert.deepEqual(charged, play(30, .35))
  assert.deepEqual(charged, play(120, .35))
  assert.deepEqual(charged.slice(2), ['clean', 'IMPOSSIBLE'])
  assert.ok(charged[0] > play(60, 0)[0] * 1.8)
})

test('all five flip and grab directions have distinct names and credit', () => {
  const directions = [[0,0], [-1,0], [1,0], [0,1], [0,-1]]
  const choices = type => directions.map(([x,y]) => {
    const action = boardTrick(type, x, y)
    return [action.name, action.points]
  })
  assert.deepEqual(choices('flip'), [
    ['KICKFLIP', 100], ['HEELFLIP', 100], ['POP SHUVIT', 120], ['IMPOSSIBLE', 200], ['360 FLIP', 250],
  ])
  assert.deepEqual(choices('grab'), [
    ['INDY', 100], ['MELON', 150], ['METHOD', 180], ['NOSEGRAB', 120], ['TAILGRAB', 120],
  ])
})

test('grabs earn time in the air but require releasing before touchdown', () => {
  const t = airTrick(0, 7)
  for (let i = 0; i < 18; i++) stepBoardAir(t, ride, { x:0, y:-1, grab: i===0, grabbing:true }, 0, dt)
  assert.equal(t.grab.name, 'TAILGRAB')
  assert.ok(t.held > .29)
  assert.equal(gradeBoardAir(t, ride, 0).grade, 'bail')
  stepBoardAir(t, ride, { x:0, y:0, grabbing:false }, 0, dt)
  assert.equal(gradeBoardAir(t, ride, 0).grade, 'clean')
  t.flip = { at: t.t - .15 }
  assert.equal(gradeBoardAir(t, ride, 0).grade, 'bail')
})

test('landing switch, straightening up and catching a spill follow the same wheel angles', () => {
  const t = airTrick(0, 5)
  for (const turns of [-3,-2,-1,1,2,3]) {
    t.yaw = Math.PI * turns + .22
    assert.deepEqual(gradeBoardAir(t, ride, 0), { grade: 'clean', turns, yaw: 0 })
    const line = createLine()
    linkTrick(line, 'HEELFLIP', 100, turns)
    assert.equal(lineTotal(line), 100 + 50 * Math.abs(turns))
  }
  t.yaw = .49
  assert.equal(gradeBoardAir(t, ride, 0).grade, 'rough')
  t.yaw = 1.3
  assert.equal(gradeBoardAir(t, ride, 0).grade, 'bail')
  t.yaw = 0
  assert.equal(gradeBoardAir(t, ride, -2).grade, 'bail')
  t.ramp = true
  assert.equal(gradeBoardAir(t, ride, -2).grade, 'clean')
})

test('rail catch uses physical height, approach, free hands and velocity in both directions', () => {
  const rail = { id:'slope', x1:0, z1:0, x2:0, z2:10, height:1.3, height2:.3 }
  const t = airTrick(.8, -3)
  const catchAt = (props, x=0, y=0) => catchGrind({ ...ride, ...props }, t, [rail], { x,y })
  assert.equal(catchAt({ x:.69 }), null)
  assert.equal(catchAt({ yaw:Math.PI/2 }), null)
  assert.equal(catchAt({ speed:1 }), null)
  assert.equal(catchAt({}, -1).kind, 'BOARDSLIDE')
  assert.equal(catchAt({}, 0, 1).kind, 'NOSEGRIND')
  assert.equal(catchAt({}, 1, 1).kind, 'CROOKED')
  assert.equal(catchAt({}, 0,-1).kind, '5-0')
  const forward = catchAt({ x:.67 }), back = catchAt({ yaw:Math.PI })
  assert.equal(forward.kind, '50–50')
  const next = stepGrind(forward, dt), reverse = stepGrind(back, dt)
  assert.ok(next.pitch > 0 && next.height < forward.height)
  assert.ok(reverse.pitch < 0 && reverse.height > back.height)
  t.grabbing = true
  assert.equal(catchAt({}), null)
  t.grabbing = false
  t.vy = 1
  assert.equal(catchAt({}), null)
  t.vy = -.5
  t.height = 1.2
  assert.equal(catchAt({}), null)
  t.height = .8
  t.leftRail = 'slope'
  assert.equal(catchAt({}), null)
})

test('manual correction defends against a fall, and a revert turns exactly 180°', () => {
  const manual = { balance:.75, time:0, sign:1 }
  for (let i=0; i<20; i++) assert.equal(stepManual(manual, 1, dt), false)
  assert.ok(manual.balance < .5)
  let lost = false
  for (let i=0; i<55; i++) lost ||= stepManual(manual, -1, dt)
  assert.ok(lost)
  assert.equal(revertPose(0).yaw, 0)
  assert.equal(revertPose(.16).yaw, Math.PI/2)
  assert.equal(revertPose(.31).done, false)
  assert.equal(revertPose(.32).done, true)
  assert.equal(revertPose(.36).yaw, Math.PI)
})

test('stale tricks lose a quarter and a long line caps its multiplier', () => {
  const line = createLine()
  linkTrick(line, 'INDY', 100)
  linkTrick(line, 'INDY', 100)
  assert.equal(lineTotal(line), 350)
  for (let i=0; i<40; i++) linkTrick(line, 'INDY', 100)
  assert.equal(line.multiplier, 20)
  assert.equal(line.names.length, 20)
})

test('spin credit is counted once in an air with a flip and a grab', () => {
  const line = createLine()
  const trick = { ...airTrick(0, 8), yaw: -Math.PI * 2, flip: boardTrick('flip', 0, 0), grab: boardTrick('grab', -1, 0), held: .4 }
  appendAir(line, trick)
  assert.deepEqual(line.names, ['KICKFLIP', 'MELON', '360°'])
  assert.equal(line.flips, 1)
  assert.equal(line.multiplier, 3)
  assert.equal(lineTotal(line), (100 + 150 + 20) * 3)
  const repeated = createLine()
  appendAir(repeated, { yaw:Math.PI })
  appendAir(repeated, { yaw:Math.PI })
  assert.equal(repeated.base, 50 + 37)
  assert.equal(repeated.multiplier, 3)
})

test('a long curb cannot be ridden hands-free, but steering back keeps it live', () => {
  const curb = { id:'block', x1:0, z1:0, x2:0, z2:75, height:.14 }
  const grind = catchGrind(ride, airTrick(.25, -.6), [curb])
  const untouched = { ...grind }
  for (let i = 0; i < 400; i++) {
    const next = stepGrind(grind, dt, grind.balance > .12 ? -.65 : 0)
    assert.equal(next.done, false)
    if (Math.abs(untouched.balance) <= 1) stepGrind(untouched, dt)
  }
  assert.ok(Math.abs(grind.balance) < .2)
  assert.ok(untouched.balance > 1)
})
