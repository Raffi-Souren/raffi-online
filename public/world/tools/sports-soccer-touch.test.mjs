import test from 'node:test'
import assert from 'node:assert/strict'
import { createSoccerMatch, laneClearance, passSoccer, passTarget, stepSoccer } from '../game/sports-soccer-core.js'

const play = () => Object.assign(createSoccerMatch(), { phase: 'play' })
const tick = (s, n, input) => { for (let i = 0; i < n; i++) stepSoccer(s, 1 / 120, input) }

test('stick travel scales speed and dribbling keeps the ball inside the boards', () => {
  const speeds = [.25, 1].map(x => {
    const s = play()
    tick(s, 40, { move: { x, z: 0 } })
    return s.actors[0].speed
  })
  assert.ok(Math.abs(speeds[0] / speeds[1] - .25) < .01)
  const s = play()
  Object.assign(s.actors[0], { x: 7.5, z: 0 })
  tick(s, 40, { move: { x: 1, z: 0 }, guardHeld: true })
  assert.ok(s.ball.x > 7.6 && s.ball.x <= 7.82)
  assert.equal(s.actors[0].speed, 0)
})

test('pass leads a running receiver, and a defender occupying the preview can intercept', () => {
  const s = play()
  Object.assign(s.actors[1], { vx: 1, vz: -3 })
  const target = passTarget(s), p = s.actors[0]
  assert.ok(target.z < s.actors[1].z && target.x > s.actors[1].x)
  assert.ok(laneClearance(s, 0, target) > .85)
  Object.assign(s.actors[2], { x: (target.x + p.x) / 2, z: (target.z + p.z) / 2 })
  assert.ok(laneClearance(s, 0, target) < .01)
  assert.ok(passSoccer(s))
  tick(s, 35)
  assert.equal(s.ball.owner, 2)
  assert.equal(s.completedPasses, 0)
})

test('a queued shot uses the original aim and fires once on first touch', () => {
  const s = play()
  Object.assign(s.actors[0], { x: 0, z: -4 })
  Object.assign(s.ball, { owner: null, x: 0, z: -2.3, vz: -10 })
  tick(s, 1, { secondaryPressed: true, move: { x: -1, z: 0 } })
  assert.equal(s.shots, 0)
  tick(s, 22)
  assert.equal(s.shots, 1)
  assert.ok(s.ball.vx < 0 && s.ball.vz < 0)
})

test('posts and crossbars deflect shots before the scoring plane', () => {
  for (const [x, y] of [[2.34, .5], [-2.4, .5], [0, 2.16]]) {
    const s = play()
    Object.assign(s.ball, { owner: null, x, y, z: -11.76, vz: -17 })
    tick(s, 1)
    assert.ok(s.events.includes('board'))
    assert.ok(s.ball.vz > 0 && s.ball.vz < 17)
    assert.deepEqual(s.score, [0, 0])
  }
})

test('watch mode runs both sides without accepting a player shot', () => {
  const s = createSoccerMatch({ mode: 'watch' })
  tick(s, 1200, { secondaryPressed: true })
  assert.equal(s.shots, 0)
  assert.ok(s.score.every(n => n > 0))
})
