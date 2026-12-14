import assert from "node:assert/strict"
import { test } from "node:test"

import { advance, ballStart, launch, SHOTS } from "./hoops-engine"

test("all ten starting positions give a clean swish on a center aim", () => {
  assert.equal(SHOTS, 10)
  assert.deepEqual(ballStart(0), { x: 0, y: 1.13, z: 1.32 })
  for (let shot = 0; shot < SHOTS; shot++) {
    const start = ballStart(shot)
    assert.ok(Math.abs(start.x) <= 0.3)
    if (shot > 1) assert.ok(start.x * ballStart(shot - 1).x < 0)
    const f = launch(shot, 0, 2.08)
    assert.equal(f.x, start.x)
    advance(f, 0.3)
    assert.ok(f.y > 2.08 && f.vy > 0)
    assert.equal(f.points, 0)
    advance(f, 0.56)
    assert.ok(f.y < 2.08 && f.vy < 0)
    assert.equal(f.points, 3)
    assert.equal(f.bank || f.rim, false)
    advance(f, 0.64)
    assert.equal(f.done, true)
    assert.equal(f.points, 3)
    const final = { ...f }
    advance(f, 3)
    assert.deepEqual(f, final)
  }
})

test("a bank off the board or a rim-assisted drop earns two points", () => {
  const bank = launch(0, 0, 2.55)
  advance(bank, 0.75)
  assert.equal(bank.bank, true)
  assert.ok(bank.vz > 0 && bank.z >= 0.08 + 0.116)
  assert.equal(bank.points, 0)
  advance(bank, 1)
  assert.equal(bank.rim, false)
  assert.equal(bank.points, 2)

  const rim = launch(0, 0.12, 2.08)
  advance(rim, 1.5)
  assert.equal(rim.rim, true)
  assert.equal(rim.bank, false)
  assert.equal(rim.points, 2)
})

test("a miss lands on the sectional without scoring", () => {
  const f = launch(0, 0.56, 2.08)
  advance(f, 1.05)
  assert.ok(f.vy < 0)
  const incoming = -f.vy
  advance(f, 0.14)
  assert.ok(f.vy > 0 && f.vy < incoming * 0.4 && f.y >= 0.745 + 0.116)
  advance(f, 1)
  assert.equal(f.points, 0)
  assert.equal(f.done, true)
})

test("the same shot at 30, 60, 144 Hz or uneven frame intervals has identical contact physics", () => {
  for (const [x, y] of [[0.07, 2.12], [0.12, 2.08], [0, 2.55], [-0.56, 1.85]]) {
    const start = () => launch(0, x, y)
    const reference = start()
    advance(reference, 1)
    for (const hz of [30, 60, 144]) {
      const f = start()
      for (let frame = 0; frame < hz; frame++) advance(f, 1 / hz)
      assert.deepEqual(f, reference)
    }
    const uneven = start()
    for (const dt of [0.002, 0.49, 0.2, 0.103, 0.205]) advance(uneven, dt)
    assert.deepEqual(uneven, reference)
  }
})

test("the single left ottoman cushions a short shot, while the open floor still bounces", () => {
  function drop(x: number) {
    const f = { ...launch(0, x, 2), x, y: 0.55, z: 1.6, vx: 0, vy: -1, vz: 0 }
    // Contact occurs during the second substep, well before the apex.
    advance(f, 2 / 180)
    return f
  }
  const cushioned = drop(-1.35), falling = drop(0.65)
  assert.ok(cushioned.vy > 0 && falling.vy < 0)
  assert.equal(cushioned.y, 0.425 + 0.116)
  assert.ok(Math.abs(cushioned.vy / -falling.vy - 0.21) < 1e-8)
})
