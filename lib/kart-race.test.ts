import { test } from "node:test"
import assert from "node:assert/strict"
import { CIRCUIT_LENGTH, DRAFT_TIME, PICKUPS, RACE_LAPS, createRace, racePosition, stepRace, type KartInput } from "./kart-race"

const idle: KartInput = { steer: 0, throttle: false, brake: false, drift: false, bend: 0 }
const gas: KartInput = { ...idle, throttle: true }

function advance(race: ReturnType<typeof createRace>, input: KartInput, seconds: number, rate = 60) {
  for (let i = 0; i < seconds * rate; i++) stepRace(race, input, 1 / rate)
}

test("ready, countdown and paused states cannot advance race distance or time", () => {
  const race = createRace()
  advance(race, gas, 3)
  assert.equal(race.distance, 0)
  race.status = "countdown"
  advance(race, gas, 2)
  assert.equal(race.distance, 0)
  assert.equal(race.elapsed, 0)
  advance(race, gas, 1.1)
  assert.equal(race.status, "racing")
  race.status = "paused"
  const before = { distance: race.distance, time: race.elapsed, speed: race.speed }
  advance(race, gas, 20)
  assert.deepEqual({ distance: race.distance, time: race.elapsed, speed: race.speed }, before)
})

test("cruising through every pickup finishes three laps but no longer guarantees first place", () => {
  const race = createRace()
  race.status = "racing"
  advance(race, gas, 130)
  assert.equal(race.status, "finished")
  assert.equal(race.distance, CIRCUIT_LENGTH * RACE_LAPS)
  assert.equal(race.lapTimes.length, 3)
  assert.ok(racePosition(race) > 1)
  assert.ok(race.elapsed > 75 && race.elapsed < 105)
  assert.ok(race.lapTimes.every((time) => time > 20))
  assert.ok(Math.abs(race.lapTimes.reduce((total, time) => total + time, 0) - race.elapsed) < 0.01)
  const finish = race.elapsed
  advance(race, gas, 60)
  assert.equal(race.elapsed, finish)
  assert.equal(race.lapTimes.length, 3)
})

test("clean drift releases and pickup lines can still beat the stronger rivals", () => {
  const race = createRace()
  race.status = "racing"
  let driftUntil = -1
  let nextDrift = 3
  let side = -1
  for (let frame = 0; frame < 60 * 110 && race.status === "racing"; frame++) {
    const lapDistance = race.distance % CIRCUIT_LENGTH
    const nextRow =
      PICKUPS.find((pickup) => pickup.distance > lapDistance)?.distance ?? PICKUPS[0].distance + CIRCUIT_LENGTH
    if (race.elapsed > nextDrift && nextRow - lapDistance > 110) {
      driftUntil = race.elapsed + 0.9
      nextDrift = race.elapsed + 3.5
      side = -side
    }
    const drift = race.elapsed < driftUntil
    const steer = drift ? side : Math.max(-1, Math.min(1, (-race.lane * 2) / 5.2))
    stepRace(race, { ...gas, steer, drift }, 1 / 60)
  }
  assert.equal(race.status, "finished")
  assert.equal(racePosition(race), 1)
  assert.ok(race.elapsed > 73 && race.elapsed < 79)
  assert.ok(race.pickups >= 9)
  assert.equal(race.lapTimes.length, 3)
})

test("rivals sustain competitive three-lap pace with earned pickup boosts", () => {
  const race = createRace()
  race.status = "racing"
  const finishes = new Map<string, number>()
  for (let frame = 0; frame < 60 * 90; frame++) {
    const before = race.rivals.map((rival) => ({ distance: rival.distance, lane: rival.lane }))
    stepRace(race, idle, 1 / 60)
    race.rivals.forEach((rival, index) => {
      assert.ok(rival.distance >= before[index].distance)
      assert.ok(
        rival.distance - before[index].distance <= 63 / 60 + 1e-9,
        "rivals must advance only at their actual speed",
      )
      assert.ok(Math.abs(rival.lane - before[index].lane) <= 5.2 / 60 + 1e-9, "lane changes cannot snap")
      assert.ok(Math.abs(rival.lane) <= 7)
      if (rival.distance >= CIRCUIT_LENGTH * RACE_LAPS && !finishes.has(rival.name))
        finishes.set(rival.name, race.elapsed)
    })
  }
  assert.equal(finishes.size, 5)
  const times = Array.from(finishes.values())
  assert.ok(Math.min(...times) > 78 && Math.min(...times) < 82)
  assert.ok(Math.max(...times) < 87)
  assert.ok(Math.max(...times) - Math.min(...times) < 6)
  assert.ok(race.rivals.every((rival) => rival.pickups >= 9))
})

test("rivals collect boosts by crossing a pickup lane and do not accelerate to match the player's lead", () => {
  const race = createRace()
  race.status = "racing"
  const rival = race.rivals[2]
  rival.distance = PICKUPS[0].distance - 0.2
  rival.lane = PICKUPS[0].lane
  rival.speed = 45
  stepRace(race, idle, 1 / 60)
  assert.equal(rival.pickups, 1)
  assert.equal(rival.boost, 1.65)
  advance(race, idle, 0.2)
  assert.equal(rival.pickups, 1)

  const wide = createRace()
  wide.status = "racing"
  wide.rivals[2].distance = PICKUPS[0].distance - 0.2
  wide.rivals[2].lane = 7
  wide.rivals[2].speed = 45
  stepRace(wide, idle, 1 / 60)
  assert.equal(wide.rivals[2].pickups, 0)
  assert.equal(wide.rivals[2].boost, 0)

  const behind = createRace()
  const ahead = createRace()
  behind.status = ahead.status = "racing"
  ahead.distance = 2000
  advance(behind, idle, 15)
  advance(ahead, idle, 15)
  assert.deepEqual(behind.rivals, ahead.rivals)
})

test("steering at rest does not move the kart and sustained off-road driving is slower", () => {
  const road = createRace()
  const offRoad = createRace()
  road.status = offRoad.status = "racing"
  advance(road, { ...idle, steer: 1 }, 10)
  assert.equal(road.lane, 0)
  advance(road, gas, 10)
  advance(offRoad, { ...gas, steer: 1 }, 10)
  assert.ok(Math.abs(offRoad.lane) <= 10.5)
  assert.ok(offRoad.distance < road.distance * 0.65)
  assert.ok(offRoad.speed <= 23)
})

test("braking stops the kart and coasting does not accelerate", () => {
  const race = createRace()
  race.status = "racing"
  advance(race, gas, 2)
  const speed = race.speed
  advance(race, idle, 0.4)
  assert.ok(race.speed < speed)
  advance(race, { ...idle, brake: true }, 2)
  assert.equal(race.speed, 0)
})

test("tires settle into a turn, slide across a drift reversal and regain grip on release", () => {
  for (const rate of [30, 60, 120]) {
    const race = createRace()
    race.status = "racing"
    race.speed = 46
    advance(race, { ...gas, steer: 1 }, 0.1, rate)
    assert.ok(race.lateralSpeed > 4 && race.lateralSpeed < 5.2)
    assert.ok(Math.abs(race.lane - 0.2804) < 0.001)
    advance(race, { ...gas, steer: -1, drift: true }, 1 / 30, rate)
    assert.ok(race.lateralSpeed > 0)
    advance(race, { ...gas, steer: -1, drift: true }, 0.2, rate)
    assert.ok(race.lateralSpeed < -4)
    advance(race, gas, 0.4, rate)
    assert.ok(Math.abs(race.lateralSpeed) < 0.01)
    race.lane = -10.49
    race.lateralSpeed = -5
    stepRace(race, { ...gas, steer: -1 }, 1 / rate)
    assert.equal(race.lane, -10.5)
    assert.equal(race.lateralSpeed, 0)
  }
})

test("a pickup uses the lane at the instant of crossing, even on slow frames", () => {
  for (const rate of [20, 120]) {
    for (const direction of [-1, 1]) {
      const race = createRace()
      race.status = "racing"
      race.speed = 46
      race.distance = PICKUPS[0].distance - 0.1
      race.lane = 2 - direction * 0.03
      race.lateralSpeed = direction * 5.2
      advance(race, { ...gas, steer: direction }, 0.05, rate)
      assert.equal(race.pickups, direction > 0 ? 1 : 0)
    }
  }
})

test("a charged drift boosts on release; tapping drift or drifting at rest does not", () => {
  const race = createRace()
  race.status = "racing"
  advance(race, { ...gas, steer: 1, drift: true }, 0.2)
  stepRace(race, gas, 1 / 60)
  assert.equal(race.boost, 0)
  race.speed = 40
  race.distance = 400
  race.lane = -2
  advance(race, { ...gas, steer: 1, drift: true }, 0.8)
  assert.ok(race.driftCharge >= 0.65)
  stepRace(race, gas, 1 / 60)
  assert.ok(race.boost > 1)
  assert.equal(race.driftCharge, 0)
  advance(race, gas, 0.3)
  assert.ok(race.speed > 46)
})

function behindRival(gap = 12, lane = 0) {
  const race = createRace()
  race.status = "racing"
  race.distance = 155
  race.speed = 46
  race.lane = lane
  Object.assign(race.rivals[4], { distance: race.distance + gap, speed: 46 })
  return race
}

test("following a rival earns one automatic slingshot with a cooldown, without warping distance", () => {
  for (const rate of [30, 60, 120]) {
    const race = behindRival()
    advance(race, gas, 0.8, rate)
    assert.equal(race.draftTarget, 4)
    assert.ok(Math.abs(race.draftCharge - 0.8) < 1e-8)
    assert.equal(race.boost, 0)
    race.status = "paused"
    const paused = structuredClone(race)
    advance(race, idle, 3, rate)
    assert.deepEqual(race, paused)
    race.status = "racing"
    const frames = Math.ceil(DRAFT_TIME * rate)
    for (let i = rate * 0.8; i < frames; i++) stepRace(race, gas, 1 / rate)
    assert.equal(race.slingshots, 1)
    assert.equal(race.boostSource, "slingshot")
    assert.equal(race.draftCharge, 0)
    assert.ok(Math.abs(race.distance - 155 - 46 * frames / rate) < 1e-7)
    advance(race, gas, 0.5, rate)
    assert.ok(race.speed > 55 && race.speed <= 63)
    advance(race, gas, 0.8, rate)
    Object.assign(race.rivals[4], { distance: race.distance + 15, lane: race.lane })
    advance(race, gas, 1.2, rate)
    assert.ok(race.draftCooldown > 0)
    assert.equal(race.draftCharge, 0)
    assert.equal(race.slingshots, 1)
  }
})

test("drafting requires a clean line and throttle, and breaks on brake, drift or loss of position", () => {
  for (const race of [behindRival(-8), behindRival(1), behindRival(24), behindRival(12, 3)]) {
    advance(race, gas, 0.5)
    assert.equal(race.draftCharge, 0)
  }
  for (const input of [idle, { ...gas, brake: true }, { ...gas, steer: 1, drift: true }]) {
    const race = behindRival()
    advance(race, gas, 0.9)
    assert.ok(race.draftCharge > 0)
    stepRace(race, input, 1 / 60)
    assert.equal(race.draftCharge, 0)
    assert.equal(race.slingshots, 0)
  }
  const race = behindRival()
  advance(race, gas, 0.75)
  race.lane = 3
  advance(race, gas, 0.15)
  assert.ok(race.draftCharge > 0 && race.draftCharge < 0.75)
  advance(race, gas, 0.5)
  assert.equal(race.draftCharge, 0)
  assert.equal(race.slingshots, 0)
})

test("pickups require passing their lane, cannot be recollected, and respawn next lap", () => {
  const race = createRace()
  race.status = "racing"
  race.speed = 40
  race.distance = PICKUPS[0].distance - 0.3
  stepRace(race, gas, 1 / 60)
  assert.equal(race.pickups, 1)
  assert.equal(race.collected.has("0-1"), true)
  race.distance = PICKUPS[0].distance - 0.3
  stepRace(race, gas, 1 / 60)
  assert.equal(race.pickups, 1)
  race.distance = CIRCUIT_LENGTH + PICKUPS[0].distance - 0.3
  stepRace(race, gas, 1 / 60)
  assert.equal(race.pickups, 2)
  race.distance = CIRCUIT_LENGTH * 2 + PICKUPS[0].distance - 0.3
  race.lane = 7
  stepRace(race, gas, 1 / 60)
  assert.equal(race.pickups, 2)
})

test("handling is consistent at 30 and 120 frames per second", () => {
  const low = createRace()
  const high = createRace()
  low.status = high.status = "racing"
  advance(low, gas, 15, 30)
  advance(high, gas, 15, 120)
  assert.ok(Math.abs(low.distance - high.distance) < 3)
  assert.ok(Math.abs(low.speed - high.speed) < 1)
  assert.equal(low.pickups, high.pickups)
  low.rivals.forEach((rival, index) => {
    assert.ok(Math.abs(rival.distance - high.rivals[index].distance) < 3)
    assert.ok(Math.abs(rival.speed - high.rivals[index].speed) < 1)
    assert.equal(rival.pickups, high.rivals[index].pickups)
  })
})
