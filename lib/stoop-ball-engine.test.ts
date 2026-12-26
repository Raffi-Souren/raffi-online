import { test } from "node:test"
import assert from "node:assert/strict"
import { createBout, createStoop, STOOP_CAST, STOOP_IDLE, type StoopInput } from "./stoop-fighter-engine"
import { createStoopBall, stepStoopBall } from "./stoop-ball-engine"

function ready(pick = 0) {
  const s = createStoopBall(pick)
  for (let i = 0; i < 90; i++) stepStoopBall(s, STOOP_IDLE)
  assert.equal(s.phase, "fight")
  return s
}

test("Red Hook welcomes every fighter, counts in and leaves both other modes alone", () => {
  assert.equal(createStoop().ball, undefined)
  assert.equal(createBout(6).ball, undefined)
  for (let pick = 0; pick < STOOP_CAST.length; pick++) {
    const s = ready(pick)
    assert.equal(s.pick, pick)
    assert.notEqual(s.rival, pick)
    assert.ok(STOOP_CAST[s.rival])
    assert.equal(s.stage, 1)
    assert.equal(s.seconds, 60)
    assert.ok(s.ball.vx < 0 && s.ball.landing < 320)
  }
})

test("a fighter can lob, drive or guard the opening serve without taking damage", () => {
  const returns = (input: Partial<StoopInput>, tick: number) => {
    const s = ready()
    for (let i = 0; i < 100 && s.ball.vx < 0; i++) stepStoopBall(s, i === tick ? { ...STOOP_IDLE, ...input } : STOOP_IDLE)
    assert.ok(s.ball.vx > 0)
    assert.equal(s.player.hp, 100)
    assert.equal(s.ball.rally, 1)
    assert.ok(s.ball.landing > 320)
    return s.ball
  }
  const lob = returns({ punch: true }, 52)
  const smash = returns({ kick: true }, 45)
  const guard = returns({ guard: true }, 62)
  assert.ok(smash.vx > lob.vx)
  assert.ok(smash.charge > lob.charge && lob.charge > guard.charge)
})

test("a direct hit and a dropped return each cost health once before play resumes", () => {
  for (const retreat of [false, true]) {
    const s = ready()
    const input = { ...STOOP_IDLE, left: retreat }
    for (let i = 0; i < 120 && !s.ball.serve; i++) stepStoopBall(s, input)
    assert.ok(s.player.hp < 100 && s.cpu.hp === 100)
    assert.equal(s.player.worn, 100)
    assert.equal(s.ball.serve > 0, true)
    assert.equal(s.impact!.y === 277, retreat)
    const hp = s.player.hp
    while (s.ball.serve) stepStoopBall(s, STOOP_IDLE)
    assert.equal(s.player.hp, hp)
    assert.equal(s.ball.rally, 0)
    assert.ok(s.ball.vx < 0)
  }
})

test("the center line blocks bodies and direct attacks, never crossing shots", () => {
  const s = ready()
  s.player.x = 275
  s.cpu.x = 365
  const attack = { ...STOOP_IDLE, kick: true, right: true }
  for (let i = 0; i < 24; i++) {
    stepStoopBall(s, attack, { ...attack, left: true, right: false })
    assert.ok(s.player.x < 320 && s.cpu.x > 320)
    assert.equal(s.cpu.hp + s.player.hp, 200)
  }
})

test("idling loses, results freeze, retries start clean and never grant ladder wins", () => {
  const s = ready(7)
  for (let i = 0; i < 3600 && !s.winner; i++) stepStoopBall(s, STOOP_IDLE)
  assert.equal(s.phase, "lost")
  assert.equal(s.winner, "cpu")
  assert.equal(s.player.hp, 0)
  assert.equal(s.player.wins + s.cpu.wins, 0)
  const result = structuredClone(s)
  stepStoopBall(s, { ...STOOP_IDLE, kick: true })
  assert.deepEqual(s, result)
  assert.equal(createStoopBall(s.pick).player.hp, 100)
})

test("the clock settles on health and a tied game can be replayed", () => {
  for (const [hp, phase] of [[100, "round"], [58, "won"]] as const) {
    const s = ready()
    s.phaseFrame = 3599
    s.cpu.hp = hp
    stepStoopBall(s, STOOP_IDLE)
    assert.equal(s.phase, phase)
    assert.equal(s.winner, hp < 100 ? "player" : "draw")
    assert.equal(s.seconds, 0)
  }
})

test("guard can field repeated cool balls but a hot shot breaks through", () => {
  const s = ready()
  const guard = { ...STOOP_IDLE, guard: true }
  for (const charge of [0, 64, 65]) {
    Object.assign(s.ball, { x: 169, vx: -5, height: 95, vy: -1, charge })
    stepStoopBall(s, guard)
    assert.equal(s.ball.vx > 0, charge < 65)
    assert.equal(s.player.hp < 100, charge === 65)
  }
})

test("jump kicks can spike a high ball and crouching kicks drop it short", () => {
  for (const high of [false, true]) {
    const s = ready()
    const input = { ...STOOP_IDLE, kick:true, up:high, down:!high }
    for (let i = 0; i < 22 && !s.ball.rally; i++) {
      Object.assign(s.ball, { x:210, vx:-5, height:high ? 180 : 46, vy:0 })
      stepStoopBall(s, input)
    }
    assert.equal(s.ball.rally, 1)
    assert.ok(high ? s.ball.vy <= 0 : s.ball.landing < 410)
  }
})

test("every pick can beat the CPU with timed returns at 60 Hz and replay the run exactly", () => {
  function play(pick: number) {
    const s = ready(pick)
    for (let i = 0; i < 3600 && !s.winner; i++) {
      const gap = s.ball.x - s.player.x
      stepStoopBall(s, { ...STOOP_IDLE, kick:s.ball.vx < 0 && gap < 175 })
      assert.ok(s.ball.height >= 23 && s.ball.height <= 225)
      assert.ok(s.ball.charge >= 0 && s.ball.charge <= 100)
    }
    assert.ok(s.ball.best >= 4, "opponent rallies back")
    assert.equal(s.winner, "player")
    assert.equal(s.player.wins, 0)
    return s
  }
  for (let pick = 0; pick < STOOP_CAST.length; pick++) assert.deepEqual(play(pick), play(pick))
})

test("guard floats the ball for a follow-up jump smash before it crosses", () => {
  const s = ready()
  for (let i=0; i<80 && !s.ball.rally; i++) stepStoopBall(s, { ...STOOP_IDLE, guard:true })
  assert.equal(s.ball.rally, 1)
  for (let i=0; i<22; i++) stepStoopBall(s, STOOP_IDLE)
  for (let i=0; i<16 && s.ball.rally===1; i++) stepStoopBall(s, { ...STOOP_IDLE, up:true, kick:true })
  assert.equal(s.ball.rally, 2)
  assert.ok(s.ball.x < 320 && s.ball.vx > 0 && s.ball.charge >= 65)
})

test("a charged body hit lifts the defender and the ball rebounds during recovery", () => {
  const s = ready()
  Object.assign(s.ball, { x: 169, vx: -5, height: 95, vy: -1, charge: 85 })
  stepStoopBall(s, STOOP_IDLE)
  const { x, height } = s.ball
  for (let i=0; i<10; i++) stepStoopBall(s, STOOP_IDLE)
  assert.ok(s.player.height > 0)
  assert.ok(s.ball.height > height && s.ball.x > x)
})

test("a held guard alone cannot win the pier match", () => {
  const s = ready()
  while (!s.winner && s.frame < 3700) stepStoopBall(s, { ...STOOP_IDLE, guard:true })
  assert.equal(s.winner, "cpu")
})

test("on touch, overlapping guard and jump inputs still set up a winning smash", () => {
  const s = ready()
  let air = false
  while (!s.ball.serve && s.phaseFrame < 185) {
    const spike = !!s.ball.setTicks && s.ball.setTicks < 69
    stepStoopBall(s, { ...STOOP_IDLE, guard:true, up:spike, kick:spike })
    if (s.player.action === "airKick") air = true
  }
  assert.ok(air)
  assert.ok(s.cpu.hp < 100)
  assert.equal(s.player.hp, 100)
})
