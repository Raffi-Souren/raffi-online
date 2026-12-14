import test from 'node:test'
import assert from 'node:assert/strict'
import { createSoccerMatch, stepSoccer, keeperRead, keeperActive, oneTwoTarget, KEEPER } from '../game/sports-soccer-core.js'

// Pass to Nico, keep running, and (optionally) tap again while the ball travels.
function giveAndGo(tap, hz) {
  const s = createSoccerMatch()
  for (let i = 0; i < hz; i++) stepSoccer(s, 1 / hz, {})
  stepSoccer(s, 1 / hz, { primaryPressed: true, move: { x: 0, z: -1 } })
  let back = null, heldAfter = null
  for (let i = 0; i < 3 * hz; i++) {
    const input = { move: { x: .15, z: -1 } }
    if (tap && i === Math.round(.15 * hz)) input.primaryPressed = true
    stepSoccer(s, 1 / hz, input)
    const t = (i + 1) / hz
    if (s.ball.owner === 0 && back === null) back = t
    if (back !== null && heldAfter === null && t >= back + .3) heldAfter = s.ball.owner === 0
  }
  return { back, heldAfter, oneTwos: s.oneTwos, passes: s.completedPasses }
}

test('tap again while your pass travels and Nico plays it straight back into your run', () => {
  for (const hz of [30, 60, 120]) {
    const quick = giveAndGo(true, hz), plain = giveAndGo(false, hz)
    assert.equal(quick.oneTwos, 1)
    assert.ok(quick.back < 1, `first-time return in under a second at ${hz} Hz (${quick.back})`)
    assert.equal(quick.heldAfter, true, 'a completed pass earns a first touch before the press arrives')
    assert.equal(quick.passes, 2)
    assert.equal(plain.oneTwos, 0)
    assert.ok(plain.back === null || plain.back > 1.5, 'without the tap Nico holds it')
  }
})

test('the return goes ahead of your run, through a lane the presser left open', () => {
  const s = createSoccerMatch()
  s.phase = 'play'
  Object.assign(s.actors[0], { x: -2, z: 2, vx: 0, vz: -4 })
  Object.assign(s.actors[1], { x: 3, z: 1 })
  Object.assign(s.actors[2], { x: 2.2, z: .4 })
  const target = oneTwoTarget(s)
  assert.ok(target.z < s.actors[0].z - .5, 'into space ahead of you')
  assert.ok(Math.hypot(target.x - s.actors[2].x, target.z - s.actors[2].z) > 2, 'away from the presser')
})

function box(look, shootAim, frames) {
  const s = createSoccerMatch()
  s.phase = 'play'
  Object.assign(s.actors[0], { x: .6, z: -6.2 })
  Object.assign(s.ball, { owner: 0, x: .6, z: -6.7 })
  Object.assign(s.actors[1], { x: -5, z: 2 })
  Object.assign(s.actors[2], { x: 6, z: 2 })
  Object.assign(s.actors[3], { x: 0, z: -11 })
  const phases = new Set()
  for (let i = 0; i < frames; i++) { stepSoccer(s, 1 / 120, { move: { x: look * .35, z: 0 } }); phases.add(s.keeper.phase) }
  const read = keeperRead(s)
  stepSoccer(s, 1 / 120, { secondaryPressed: true, pointerAim: { x: shootAim } })
  for (let i = 0; i < 144; i++) stepSoccer(s, 1 / 120, {})
  return { read, phases, scored: s.score[0] === 1, saves: s.saves, fakes: s.fakes }
}

test('Mateo drops into goal only when you carry the ball into the box', () => {
  const s = createSoccerMatch()
  for (let i = 0; i < 120; i++) stepSoccer(s, 1 / 120, {})
  assert.equal(keeperActive(s), false)
  assert.equal(keeperRead(s).active, false)
  const { read } = box(0, 0, 10)
  assert.equal(read.active, true)
  assert.equal(read.phase, 'set')
})

test('the keeper leans and dives where you look; shoot the other side to fake him out', () => {
  const fake = box(-1, 1, 96), bite = box(-1, -1, 96)
  for (const run of [fake, bite]) {
    assert.ok(run.phases.has('lean') && run.phases.has('dive'), 'he visibly commits before diving')
    assert.equal(run.read.side, -1)
    assert.equal(run.read.open, 1, 'the far side is open once he commits')
  }
  assert.equal(fake.scored, true)
  assert.equal(fake.fakes, 1)
  assert.equal(bite.scored, false)
  assert.equal(bite.saves, 1)
})

test('shoot before he commits: the corner beats him, the middle does not', () => {
  const corner = box(0, 1, 2), middle = box(0, 0, 2), half = box(0, .5, 2)
  assert.equal(corner.read.phase, 'set')
  assert.equal(corner.scored, true)
  assert.equal(corner.fakes, 0)
  assert.equal(middle.scored, false)
  assert.equal(half.scored, false)
  assert.ok(KEEPER.read > .3, 'he waits long enough to read before committing')
})
