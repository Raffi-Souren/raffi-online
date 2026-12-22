import test from 'node:test'
import assert from 'node:assert/strict'
import { createSoccerMatch, stepSoccer } from '../game/sports-soccer-core.js'

/** Imani carrying the ball at your goal while you either chase her or stand about. */
function attacked(chasing) {
  const s = createSoccerMatch({ seed: 2 })
  s.phase = 'play'
  Object.assign(s.actors[2], { x: 1.2, z: 3 }); Object.assign(s.actors[0], { x: -5, z: -2 }); Object.assign(s.actors[1], { x: 3, z: 0 })
  Object.assign(s.ball, { owner: 2, lastTeam: 1, x: 1.2, z: 3.5 })
  for (let i = 0; i < 96; i++) stepSoccer(s, 1 / 60, chasing ? { move: { x: Math.sin(i / 9), z: .6 } } : {})
  return s
}
test('Nico gets goal-side while you are working, and stays up when you are not', () => {
  const covers = s => s.actors[1].z - s.ball.z > 1.5 && Math.abs(s.actors[1].x) < 1.5
  assert.equal(covers(attacked(true)), true)
  assert.equal(covers(attacked(false)), false)
})
test('a shot down the middle hits Nico; one inside the post from close in beats him', () => {
  const shoot = x => {
    const s = createSoccerMatch({ seed: 2 })
    s.phase = 'play'; s.hustle = 1.5
    for (const p of s.actors) Object.assign(p, { x: -7, z: -6 })
    Object.assign(s.actors[1], { x: x * .24, z: 10.2 })
    Object.assign(s.ball, { owner: null, lastTeam: 1, shot: true, x, y: .19, z: 6.5, vx: 0, vz: 16, vy: 2 })
    for (let i = 0; i < 40 && s.phase === 'play' && s.ball.owner === null; i++) stepSoccer(s, 1 / 60, { move: { x: 0, z: -1 } })
    return s
  }
  assert.equal(shoot(0).score[1], 0)
  assert.equal(shoot(0).ball.owner, 1)
  assert.equal(shoot(2.05).score[1], 1)
})
test('red snatches at a hurried shot, the same way every time, and never misses for nothing', () => {
  const targets = (seed, hustle) => {
    const out = []
    for (let i = 0; i < 12; i++) {
      const s = createSoccerMatch({ seed })
      s.phase = 'play'; s.hustle = hustle; s.redShots = i
      for (const p of s.actors) Object.assign(p, { x: 7, z: -8 })
      // Hot on their heels, but not close enough to take it.
      Object.assign(s.actors[2], { x: 0, z: 6, heldFor: 3 }); Object.assign(s.actors[0], { x: 0, z: 4 })
      Object.assign(s.ball, { owner: 2, lastTeam: 1, x: 0, z: 6.5 })
      stepSoccer(s, 1 / 120, hustle ? { move: { x: 0, z: 1 } } : {})
      assert.ok(s.events.includes('shot'))
      out.push(Math.round((s.ball.x + s.ball.vx * (12 - s.ball.z) / s.ball.vz) * 10) / 10)
    }
    return out
  }
  const hurried = targets(5, 1.5)
  assert.deepEqual(hurried, targets(5, 1.5))
  assert.ok(hurried.some(x => Math.abs(x) > 2.4), 'some go wide')
  assert.ok(hurried.some(x => Math.abs(x) < 1), 'some go straight at Nico')
  assert.ok(hurried.some(x => Math.abs(x) > 1.4 && Math.abs(x) < 2), 'some find the corner')
  assert.ok(targets(5, 0).every(x => Math.abs(x) > 1.4 && Math.abs(x) < 2))
})
