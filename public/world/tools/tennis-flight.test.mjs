import test from 'node:test'
import assert from 'node:assert/strict'
import { createTennisMatch, stepTennis, swingTennis, tennisLanding, tennisReach, tennisSetup } from '../game/sports-tennis-core.js'

function incoming(z = 7.3, y = .9) {
  const s = createTennisMatch()
  s.phase = 'rally'
  s.ball = { x: .4, y, z, vx: .2, vy: 1.5, vz: 9, bounces: 1, lastHit: 'opponent' }
  return s
}

test('timed drives, defensive reaches and lobs start at contact and travel distinct arcs', () => {
  const drive = incoming(), reach = incoming(7.3, .28), lob = incoming()
  assert.equal(tennisReach(drive), 'drive')
  assert.equal(tennisReach(reach), 'return')
  for (const s of [drive, reach, lob]) {
    const { x, y, z } = s.ball
    assert.ok(swingTennis(s, { aim: 1, lob: s === lob }))
    assert.deepEqual([s.ball.x, s.ball.y, s.ball.z], [x, y, z])
    assert.equal(s.returns, 1)
  }
  assert.ok(drive.ball.vz < reach.ball.vz)
  assert.ok(tennisLanding(drive.ball).x > tennisLanding(reach.ball).x)
  assert.ok(lob.ball.vy > reach.ball.vy)
  assert.ok(tennisLanding(lob.ball).z < tennisLanding(drive.ball).z)
})

test('an early stroke has a brief contact window but cannot return an untouched serve', () => {
  for (const hz of [30, 60, 120]) {
    const s = incoming(6)
    stepTennis(s, 1 / hz, { primaryPressed: true })
    assert.equal(s.returns, 0)
    for (let i = 0; i < hz / 10; i++) stepTennis(s, 1 / hz)
    assert.equal(s.returns, 1)
    assert.equal(s.ball.lastHit, 'player')
  }
  const s = incoming(6)
  Object.assign(s.ball, { serve: true, bounces: 0 })
  stepTennis(s, .1, { primaryPressed: true })
  stepTennis(s, .1)
  assert.equal(s.pending, null)
  assert.equal(s.returns, 0)
})

test('screen scaling applies only to a fresh tap and never widens the serve or amplifies the stick', () => {
  for (const lob of [false, true]) {
    const s = createTennisMatch()
    const pointerAim = { x: -.18 }
    stepTennis(s, 1 / 60, { pointerAim }, 3)
    assert.equal(s.aim, -.54)
    stepTennis(s, 1 / 60, { pointerAim }, 7)
    assert.equal(s.aim, -.54, 'a resize cannot move an existing choice')
    stepTennis(s, 1 / 60, { pointerAim, guardHeld: true, move: { x: .6 } }, 7)
    assert.equal(s.aim, .6)
    stepTennis(s, 1 / 60, { pointerAim: { x: -.98 }, primaryPressed: !lob, secondaryPressed: lob }, 7)
    assert.equal(s.aim, -1)
    assert.ok(Math.abs(tennisLanding(s.ball).x + 3.4) < 1e-6)
  }
})

test('the projected bounce agrees with flight and rebound loses pace', () => {
  const s = createTennisMatch()
  swingTennis(s, { aim: .65 })
  const predicted = tennisLanding(s.ball), speed = Math.abs(s.ball.vz)
  for (let i = 0; i < 160 && !s.ball.bounces; i++) stepTennis(s, 1 / 120)
  assert.equal(s.ball.bounces, 1)
  assert.ok(Math.hypot(predicted.x - s.ball.x, predicted.z - s.ball.z) < .1)
  assert.ok(Math.abs(s.ball.vz) < speed)
  assert.ok(s.ball.vy > 0)
})

test('a stroke retains the exact time and position of contact while the ball travels', () => {
  const s = incoming()
  const { x, y, z } = s.ball
  stepTennis(s, 1 / 30, { primaryPressed: true })
  const b = s.ball
  assert.deepEqual([b.hitTime, b.hitX, b.hitY, b.hitZ], [0, x, y, z])
  assert.ok(b.z < b.hitZ)
  assert.equal(tennisSetup(s), null)
  assert.equal(s.lastShot.open, false, 'a neutral drive does not attack an open side')
})

test('the setup spot accounts for the sideways kick and puts a wide return in the clean window', () => {
  for (const aim of [-1, 1]) {
    const s = incoming()
    s.feeds = 0
    swingTennis(s, { aim })
    for (let i = 0; i < 300 && s.ball?.lastHit === 'player'; i++) stepTennis(s, 1 / 120)
    assert.equal(s.ball.shot, 'cross')
    const setup = tennisSetup(s), land = tennisLanding(s.ball)
    assert.ok(setup.z > land.z && setup.z <= 9.5)
    assert.ok((setup.x - land.x) * aim < 0)
    Object.assign(s.player, setup)
    for (let i = 0; i < 240 && tennisReach(s) !== 'drive'; i++) stepTennis(s, 1 / 120)
    assert.equal(tennisReach(s), 'drive')
    assert.equal(tennisSetup(s), null, 'the setup marker retires after the bounce')
  }
  const out = incoming()
  Object.assign(out.ball, { bounces: 0, x: 5 })
  assert.equal(tennisSetup(out), null, 'a wide miss is best left alone')
})

test('one tap on the bounce meets a rising ball cleanly and remembers the chosen direction', () => {
  for (const hz of [30, 60, 120]) {
    const s = createTennisMatch()
    swingTennis(s)
    for (let i = 0; i < hz * 2 && s.ball.lastHit === 'player'; i++) stepTennis(s, 1 / hz)
    Object.assign(s.player, tennisSetup(s))
    for (let i = 0; i < hz * 2 && !s.ball.bounces; i++) stepTennis(s, 1 / hz)
    stepTennis(s, 1 / hz, { secondaryPressed: true, move: { x: -1 }, guardHeld: true })
    for (let i = 0; i < hz / 4; i++) stepTennis(s, 1 / hz)
    assert.equal(s.returns, 1)
    assert.equal(s.clean, 1)
    assert.equal(s.ball.shot, 'lob')
    assert.ok(tennisLanding(s.ball).x < -3)
  }
})

test('a low ball rising into reach gets a clean contact without a second press', () => {
  const s = incoming(6.9, .27)
  s.ball.vy = 4
  assert.equal(tennisReach(s), 'return')
  stepTennis(s, 1 / 60, { primaryPressed: true })
  assert.equal(s.returns, 0, 'the ball is still below the drive window')
  for (let i = 0; i < 8; i++) stepTennis(s, 1 / 60)
  assert.equal(s.clean, 1)
  assert.ok(s.ball.hitY >= .45 && s.ball.hitZ < s.player.z)
})
