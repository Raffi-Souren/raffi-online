import test from 'node:test'
import assert from 'node:assert/strict'
import { createTennisMatch, stepTennis, swingTennis, tennisLanding, tennisReach } from '../game/sports-tennis-core.js'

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
