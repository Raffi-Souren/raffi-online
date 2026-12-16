import test from 'node:test'
import assert from 'node:assert/strict'
import { createTennisMatch, stepTennis, swingTennis, tennisLanding, tennisReach, tennisRead, tennisShotTarget } from '../game/sports-tennis-core.js'

const step = (s, n = 1, input = {}) => { for (let i = 0; i < n; i++) stepTennis(s, 1 / 120, input) }

// A rally ball from Jules that has bounced and is coming into your forehand.
function incoming(s, { x = .4, z = 7.3 } = {}) {
  s.phase = 'rally'
  s.ball = { x, y: .9, z, vx: .2, vy: 1.5, vz: 9, bounces: 1, lastHit: 'opponent', shot: 'rally' }
  return s
}

// Good footwork, simulated: wait for Jules's ball to bounce and rise, then
// stand where it sits in the clean window.
function setUp(s) {
  for (let i = 0; i < 600 && !(s.ball?.lastHit === 'opponent' && s.ball.bounces === 1 && s.ball.y > .7); i++) step(s)
  Object.assign(s.player, { x: s.ball.x + .3, z: s.ball.z + .7 })
  s.cooldown = 0
  return tennisReach(s)
}

function pullWide() {
  const s = incoming(Object.assign(createTennisMatch(), { feeds: 0 }))
  assert.equal(tennisReach(s), 'drive')
  assert.ok(swingTennis(s, { aim: 1 }))
  for (let i = 0; i < 600 && s.ball?.lastHit !== 'opponent'; i++) step(s)
  return s
}

test('Jules opens a match with two friendly feeds to where you stand, then plays the rally', () => {
  const s = createTennisMatch()
  Object.assign(s.player, { x: 1.6 })
  assert.ok(swingTennis(s, { aim: 0 }))
  const shots = []
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 900 && s.ball?.lastHit !== 'opponent'; j++) step(s)
    shots.push(s.ball.shot)
    if (i < 2) assert.ok(Math.abs(tennisLanding(s.ball).x - s.player.x) < .01, 'a feed lands on your line')
    assert.equal(setUp(s), 'drive')
    assert.ok(swingTennis(s, { aim: 0 }))
  }
  assert.deepEqual(shots, ['feed', 'feed', 'rally'])
  assert.equal(s.feeds, 0)
})

test('pulled wide, Jules plants her outside foot and can only go crosscourt', () => {
  const s = pullWide()
  assert.ok(s.events.includes('plant'))
  assert.equal(s.ball.shot, 'cross')
  assert.deepEqual(tennisRead(s), { planted: 1, open: -1, feed: false })
  assert.ok(tennisLanding(s.ball).x < -2, 'her ball goes crosscourt')
  const x = s.opponent.x
  step(s, 40)
  assert.equal(s.opponent.x, x, 'planted means she cannot move yet')
})

test('down the line into the open court wins the point; the same ball crosscourt comes back', () => {
  for (const [aim, wins] of [[-1, true], [1, false]]) {
    const s = pullWide()
    assert.equal(setUp(s), 'drive')
    assert.equal(tennisRead(s).open, -1, 'the line is still open when you strike')
    assert.ok(swingTennis(s, { aim }))
    assert.equal(s.lastShot.line, aim < 0 ? 'line' : 'cross')
    for (let i = 0; i < 600 && s.phase === 'rally' && s.ball.lastHit === 'player'; i++) step(s)
    if (wins) {
      assert.equal(s.score.player, 1)
      assert.equal(s.winners, 1)
      assert.match(s.status, /winner down the line/)
    } else {
      assert.equal(s.ball.lastHit, 'opponent', 'Jules gets back to a crosscourt ball')
      assert.equal(s.score.player, 0)
    }
  }
})

test('a late contact floats short and sprays wide; Jules attacks the floater', () => {
  const clean = tennisShotTarget(incoming(createTennisMatch()), 'drive', 1)
  assert.ok(Math.abs(clean.x) < 4.1, 'a clean drive at full aim lands in')
  for (const [aim, inside] of [[1, false], [.5, true]]) {
    const s = incoming(Object.assign(createTennisMatch(), { feeds: 0 }))
    s.player.z = s.ball.z
    s.player.x = s.ball.x
    assert.equal(tennisReach(s), 'late')
    assert.ok(swingTennis(s, { aim }))
    assert.equal(s.late, 1)
    assert.ok(s.events.includes('late'))
    const land = tennisLanding(s.ball)
    assert.equal(Math.abs(land.x) < 4.1, inside)
    assert.ok(land.z > clean.z + 1, 'a late ball lands short')
    assert.ok(Math.abs(s.ball.vz) < Math.abs(clean.z - s.ball.z) / 1.14, 'and travels slower than a clean drive')
    if (!inside) continue
    for (let i = 0; i < 600 && s.ball?.lastHit !== 'opponent'; i++) step(s)
    assert.equal(s.ball.shot, 'attack')
    assert.ok(Math.sign(tennisLanding(s.ball).x) === -Math.sign(s.player.x), 'she goes to the angle away from you')
  }
})

test('a press just before the ball arrives waits for the clean window', () => {
  for (const hz of [30, 60, 120]) {
    const s = incoming(Object.assign(createTennisMatch(), { feeds: 0 }), { z: 6 })
    stepTennis(s, 1 / hz, { primaryPressed: true })
    for (let i = 0; i < hz / 8 && s.returns === 0; i++) stepTennis(s, 1 / hz)
    assert.equal(s.returns, 1)
    assert.equal(s.clean, 1, `clean at ${hz} Hz`)
  }
})

// A tireless, perfect player: get to the clean window, pull Jules wide, then
// either take the open line or keep going crosscourt.
function play(policy, hz, seed = 27183) {
  const s = createTennisMatch({ seed })
  for (let f = 0; f < 240 * hz && s.phase !== 'done'; f++) {
    const input = { move: { x: 0, z: s.player.z < 8.15 ? 1 : 0 } }, b = s.ball
    if (s.phase === 'serve' && s.server === 'player') Object.assign(input, { primaryPressed: true, pointerAim: { x: .4 } })
    if (b?.lastHit === 'opponent' && b.bounces) {
      const dx = b.x + .3 - s.player.x
      input.move.x = Math.max(-1, Math.min(1, dx * 4))
    } else if (b?.lastHit === 'opponent') {
      const land = tennisLanding(b)
      input.move.x = Math.max(-1, Math.min(1, (land.x + .3 - s.player.x) * 4))
    }
    if (tennisReach(s) === 'drive') {
      const open = tennisRead(s).open
      const aim = open ? (policy === 'line' ? open : -open) : -(Math.sign(s.player.x) || 1)
      Object.assign(input, { primaryPressed: true, pointerAim: { x: aim } })
    }
    stepTennis(s, 1 / hz, input)
  }
  return { score: s.score, winners: s.winners, time: Math.round(s.time * 10) / 10, phase: s.phase }
}

test('the open line is the quicker way through Jules, identically at 30, 60 and 120 Hz', () => {
  const line = [30, 60, 120].map(hz => play('line', hz)), cross = [30, 60, 120].map(hz => play('cross', hz))
  for (const runs of [line, cross]) for (const run of runs.slice(1)) {
    assert.deepEqual({ ...run, time: 0 }, { ...runs[0], time: 0 })
    assert.ok(Math.abs(run.time - runs[0].time) <= .25, 'inputs land on frames, so the clock may differ by a frame or two')
  }
  assert.equal(line[0].phase, 'done')
  assert.ok(line[0].winners >= 2)
  assert.equal(cross[0].winners, 0)
  assert.ok(line[0].time < cross[0].time)
})

test('SET plants immediately and lets one stick place the shot without dragging the receiver', () => {
  const s = createTennisMatch()
  step(s, 20, { move: { x: 1 } })
  const x = s.player.x
  assert.ok(x > 0 && s.player.vx > 0)
  step(s, 20, { guardHeld: true, move: { x: -.6, z: -.8 } })
  assert.deepEqual([s.player.set, s.player.vx, s.player.vz], [true, 0, 0])
  assert.deepEqual([s.player.x, s.player.z, s.aim], [x, 8.2, -.6])
  step(s, 1, { guardHeld: true, move: { x: -.6 }, primaryPressed: true })
  assert.ok(Math.abs(tennisLanding(s.ball).x + .6 * 3.4) < .01)
  step(s, 10, { move: { x: -1 } })
  assert.ok(!s.player.set && s.player.x < x)
})

test('two thumbs can release SET and the stick in either order before swinging', () => {
  for (const release of [{ guardHeld: true }, { move: { x: -.7 } }]) {
    const s = createTennisMatch()
    step(s, 8, { guardHeld: true, move: { x: -.7 } })
    step(s, 1, release)
    step(s, 10)
    assert.equal(s.aim, -.7)
    step(s, 1, { primaryPressed: true })
    assert.ok(tennisLanding(s.ball).x < -2)
    step(s)
    assert.equal(s.aim, 0, 'the aim was for one shot')
  }
})

test('a tap keeps its aim until the player steers again, then releasing the stick aims middle', () => {
  const s = createTennisMatch()
  const pointerAim = { x: .8, y: 0 }
  step(s, 12, { pointerAim })
  assert.equal(s.aim, .8)
  step(s, 12, { pointerAim, move: { x: -1 } })
  assert.equal(s.aim, -1)
  step(s, 12, { pointerAim })
  assert.equal(s.aim, 0)
  step(s, 1, { pointerAim: { ...pointerAim }, primaryPressed: true })
  assert.ok(tennisLanding(s.ball).x > 2, 'tapping the same spot again takes control')
})

test('practice gives more time to read the same feed and rematch seeds change the live rally', () => {
  function reply(mode, seed, feeds) {
    const s = createTennisMatch({ mode, seed })
    s.feeds = feeds
    swingTennis(s)
    for (let i = 0; i < 300 && s.ball?.lastHit === 'player'; i++) step(s)
    const land = tennisLanding(s.ball)
    return { x: land.x, flight: (land.z - s.ball.z) / s.ball.vz }
  }
  const practice = reply('practice', 17, 2), match = reply('match', 17, 2)
  assert.equal(practice.x, match.x)
  assert.ok(practice.flight > match.flight + .15)
  assert.deepEqual(reply('match', 17, 0), reply('match', 17, 0))
  assert.notEqual(reply('match', 17, 0).x, reply('match', 18, 0).x)
})
