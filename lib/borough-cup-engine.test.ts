import { test } from "node:test"
import assert from "node:assert/strict"
import { BOROUGHS, cupStandings, finishOrder } from "./borough-cup-engine"
import { CIRCUIT_LENGTH, createRace, stepRace, type RaceState } from "./kart-race"
import { circuitTrack } from "./kart-scene"

const idle = { throttle: true, brake: false, steer: 0, drift: false, bend: 0 }
const dt = 1/60

test("a cup awards places across all five distinct boroughs, with a stable tiebreak", () => {
  assert.equal(new Set(BOROUGHS.map(b => b.name)).size, 5)
  const row = finishOrder(200, [199, 220, 166, 183, 175].map(distance => ({ distance })))
  assert.deepEqual(row, [2,0,1,4,5,3])
  const board = cupStandings([row, [0,2,1,3,4,5]])
  assert.deepEqual(board.map(p => p.index), [0,2,1,4,3,5])
  assert.equal(board[0].points, 17)
  assert.equal(board[0].wins, 1)
})

test("each circuit closes at the grid and clears both rails without a cusp", () => {
  const layouts = BOROUGHS.map((_, round) => circuitTrack(round))
  assert.equal(new Set(layouts.map(t => t.sample(315).point.toArray().join())).size, 5)
  for (const { sample } of layouts) {
    assert.ok(sample(0).point.distanceTo(sample(CIRCUIT_LENGTH).point) < 1e-6)
    for (let d = 0; d < CIRCUIT_LENGTH; d += 2) {
      const a = sample(d)
      assert.ok(a.point.y > 1.6)
      for (const lane of [-11,11]) {
        const delta = sample(d + 2, lane).point.sub(sample(d, lane).point)
        assert.ok(delta.dot(a.tangent) > 0.2, `road folded at ${d}`)
      }
    }
  }
})

test("late gas on one launches a cup kart, holding from three does not", () => {
  for (const late of [true, false]) {
    const race = createRace(0)
    race.status = "countdown"
    while (race.status === "countdown") stepRace(race, { ...idle, throttle: !late || race.countdown < .45 }, dt)
    assert.equal(race.speed > 0, late)
  }
  assert.equal(createRace().cup, undefined)
})

test("steering back into a slide charges one mini turbo, without hopping on every frame", () => {
  const r = createRace(2)
  r.status = "racing"
  r.speed = 38
  const slide = (steer: number) => stepRace(r, { ...idle, steer, drift:true }, dt)
  slide(-1)
  assert.ok(r.cup!.hop > 0)
  for (let i=0;i<19;i++) slide(-1)
  slide(1)
  assert.ok(r.cup!.cut && r.driftCharge >= .65)
  assert.equal(r.cup!.hop, 0)
  stepRace(r, idle, dt)
  assert.equal(r.boostSource, "drift")
})

test("a center record stores a single bass drop, only a nearby rival ahead loses speed", () => {
  const r = createRace(0)
  Object.assign(r, { status:"racing", speed:42, distance:129.5 })
  stepRace(r, idle, dt)
  assert.ok(r.cup!.held)
  assert.equal(r.boost, 0)
  r.rivals[0].distance = 149
  r.rivals[0].speed = r.rivals[1].speed = 40
  r.cup!.use = true
  stepRace(r, idle, dt)
  assert.ok(!r.cup!.held && !r.cup!.use && r.cup!.pulse > 0)
  assert.equal(r.cup!.hits, 1)
  assert.ok(r.rivals[0].speed < 32 && r.rivals[1].speed >= 40)
  assert.ok(r.boost > 0)
  const speed = r.rivals[0].speed
  r.cup!.use = true
  stepRace(r, idle, dt)
  assert.ok(r.rivals[0].speed > speed)
})

test("cup driving, the five rivals and lap splits agree at 30, 60 and 120 Hz", () => {
  for (let round = 0; round < BOROUGHS.length; round++) {
    const road = circuitTrack(round)
    const drive = (hz: number) => {
      const r: RaceState = createRace(round)
      r.status = "racing"
      for (let f=0; f < hz * 320 && r.status === "racing"; f++) {
        stepRace(r, { ...idle, bend: 0 }, 1/hz, road.bend)
      }
      assert.equal(r.status, "finished")
      assert.equal(r.lapTimes.length, 3)
      return { splits:r.lapTimes, order:finishOrder(r.distance,r.rivals) }
    }
    // The same constant steering input, sampled at the simulation rate.
    const result = drive(60)
    assert.deepEqual(drive(30), result)
    assert.deepEqual(drive(120), result)
  }
})

test("all five grids can be won with just the player controls and a passing line", () => {
  BOROUGHS.forEach(({ course }, i) => {
    const { bend } = circuitTrack(i)
    const r: RaceState = { ...createRace(i), status: "countdown" }
    for (let f = 0; f < 60 * 180 && r.status !== "finished"; f++) {
      const corner = bend(r.distance + 20)
      const blocked = r.rivals.some(t => t.distance > r.distance && t.distance - r.distance < 14 && Math.abs(t.lane) < 2)
      const aim = blocked ? (r.lane > 0 ? 3 : -3) : Math.abs(corner) > .36 ? Math.sign(corner) * 3 : 0
      const steer = Math.min(1, Math.max(-1, (aim - r.lane) * .82 + bend(r.distance) * .26))
      if (r.cup!.held && !r.boost) r.cup!.use = true
      stepRace(r, { ...idle, throttle: r.countdown < .45, drift: Math.abs(corner) > .32, steer }, dt, bend)
    }
    assert.equal(r.status, "finished", course)
    assert.equal(finishOrder(r.distance, r.rivals)[0], 0, course)
  })
})
