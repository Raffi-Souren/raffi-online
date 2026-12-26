import { test } from "node:test"
import assert from "node:assert/strict"
import {
  CIRCUIT_LENGTH,
  DRAFT_TIME,
  KART_LENGTH,
  KART_WIDTH,
  SPRINT_EDGE,
  PICKUPS,
  RACE_LAPS,
  SPRINT_COUNTDOWN,
  SPRINT_RIVAL_TOP,
  SPRINT_STEP,
  SPRINT_TRACK,
  createRace,
  createSprint,
  ghostAt,
  initialKartMode,
  racePosition,
  rivalPlan,
  sectorDurations,
  sprintGhost,
  sprintPosition,
  sprintResult,
  sprintVerdict,
  stepRace,
  stepSprint,
  validateSprintBest,
  validateSprintChallenge,
  validateSprintGhost,
  validateSprintResult,
  type KartInput,
  type SprintBest,
  type SprintCornerId,
  type SprintState,
} from "./kart-race"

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

// ------------------------------------------------------------------ sprint

const corner = (id: SprintCornerId) => SPRINT_TRACK.corners.find((entry) => entry.id === id)!
const clampSteer = (value: number) => Math.max(-1, Math.min(1, value))
const hold = (race: SprintState, lane: number, gain = 0.9) => clampSteer((lane - race.lane) * gain - race.lateralSpeed * 0.12)

type Driver = (race: SprintState) => KartInput

/** Holds one lane on the gas: what a first race tends to look like. */
const middle: Driver = (race) => ({ ...gas, steer: hold(race, -2.6, 0.7) })

/** Swings right over the vinyl at the pier, then back to the same lane as `middle`. */
const wideAtPier: Driver = (race) => {
  const pier = corner("pier")
  const lane = race.distance > pier.start - 80 && race.distance < pier.apex + 5 ? 5.6 : -2.6
  return { ...gas, steer: hold(race, lane) }
}

/** Drifts the inside of the pier and lets go on the exit. `deep` and `release` make it go wrong. */
const insideAtPier = (deep = -5.6, release = 4, approach = -4.8): Driver => (race) => {
  const pier = corner("pier")
  const d = race.distance
  if (d >= pier.start && d < pier.end - release) {
    return { ...gas, drift: true, steer: clampSteer((deep - race.lane) * 0.9 - race.lateralSpeed * 0.1 - 0.2) }
  }
  const lane = d > pier.start - 70 && d < pier.start ? approach : d >= pier.end - release && d < pier.end + 60 ? -1 : -2.6
  return { ...gas, steer: hold(race, lane) }
}

const finished = (race: SprintState) => race.status === "finished"

function drive(driver: Driver, rate = 60, seconds = 90) {
  const race = createSprint()
  race.status = "countdown"
  const events: string[] = []
  for (let frame = 0; frame < seconds * rate && !finished(race); frame++) {
    stepSprint(race, driver(race), 1 / rate)
    events.push(...race.events)
  }
  return { race, events }
}

function sectorOf(race: SprintState, id: string) {
  const durations = sectorDurations(race.splits)!
  return durations[SPRINT_TRACK.sectors.findIndex((sector) => sector.id === id)]
}

test("the sprint is a 30 to 45 second run, and holding one lane loses to Tess with a lesson at the pier", () => {
  const { race } = drive(middle)
  assert.equal(race.status, "finished")
  assert.ok(race.finishTime! > 30 && race.finishTime! < 45, `finish ${race.finishTime}`)
  assert.ok(race.rival.finishTime! > 30 && race.rival.finishTime! < 45)
  assert.equal(sprintPosition(race), 2)
  assert.equal(race.lines.pier, "middle")
  assert.deepEqual(race.cleanExits, [])
  const verdict = sprintVerdict(race, null)
  assert.match(verdict.headline, /^Lost \d+\.\ds at the pier\.$/)
  assert.equal(verdict.reference, "rival")
  // The number on the card is the measured difference of two real splits.
  const mine = sectorDurations(race.splits)!, theirs = sectorDurations(race.rival.splits)!
  assert.equal(verdict.delta, mine[0] - theirs[0])
  assert.equal(verdict.headline, `Lost ${(mine[0] - theirs[0]).toFixed(1)}s at the pier.`)
  assert.match(verdict.tip ?? "", /inside|vinyl/)
})

test("the inside drift and the wide vinyl are different lines, and both beat the middle", () => {
  const plain = drive(middle).race
  const wide = drive(wideAtPier).race
  const inside = drive(insideAtPier()).race
  assert.equal(wide.lines.pier, "wide")
  assert.equal(inside.lines.pier, "inside")
  assert.deepEqual(wide.vinyl, ["pier-vinyl"])
  assert.deepEqual(inside.vinyl, [])
  assert.equal(inside.sectorStats[0].driftBoosts, 1)
  assert.equal(wide.sectorStats[0].driftBoosts, 0)
  const pier = (race: SprintState) => sectorOf(race, "pier")
  // Tight and clean is quickest; the stack pays for the long way round; the middle pays for neither.
  assert.ok(pier(inside) + 0.25 < pier(wide), `${pier(inside)} vs ${pier(wide)}`)
  assert.ok(pier(wide) + 0.2 < pier(plain), `${pier(wide)} vs ${pier(plain)}`)
  assert.ok(inside.cleanExits.includes("pier"))
  assert.ok(wide.cleanExits.includes("pier"))
  assert.ok(!plain.cleanExits.includes("pier"))
})

test("clipping the bollards costs speed and the drift boost, and loses the pier to the wide line", () => {
  const scraped = drive(insideAtPier(-7.2, 4, -6.9)).race
  const wide = drive(wideAtPier).race
  assert.ok(scraped.cornerScrapes.pier! > 0)
  assert.equal(scraped.sectorStats[0].driftBoosts, 0)
  assert.ok(!scraped.cleanExits.includes("pier"))
  assert.ok(sectorOf(scraped, "pier") > sectorOf(wide, "pier"))
  assert.match(sprintVerdict(scraped, null).tip ?? "", /bollards/)

  // One touch takes a little speed, not the race.
  const race = createSprint()
  const pier = corner("pier")
  Object.assign(race, { status: "racing", distance: pier.start + 10, lane: -pier.insideEdge + 0.02, speed: 40, lateralSpeed: -6 })
  race.rival.distance = 600
  let before = race.speed
  for (let i = 0; i < 24 && !race.scrapes; i++) {
    before = race.speed
    stepSprint(race, { ...gas, steer: -1 }, SPRINT_STEP)
  }
  assert.equal(race.scrapes, 1)
  assert.ok(race.events.includes("scrape"))
  assert.ok(race.speed < before * 0.9 && race.speed > before * 0.8, `speed ${before} → ${race.speed}`)
  assert.ok(race.lane >= -pier.insideEdge)
  // Rubbing along the posts does not keep charging the penalty every step.
  stepSprint(race, { ...gas, steer: -1 }, SPRINT_STEP * 10)
  assert.equal(race.scrapes, 1)
})

test("letting go of the drift too soon gives no boost and says so", () => {
  const { race, events } = drive(insideAtPier(-5.6, 30))
  assert.equal(race.lines.pier, "inside")
  assert.equal(race.sectorStats[0].driftBoosts, 0)
  assert.equal(race.sectorStats[0].fizzles, 1)
  assert.ok(events.includes("drift-fizzle"))
  assert.match(sprintVerdict(race, null).tip ?? "", /too soon/)
})

function behindTess(gap = 10) {
  const race = createSprint()
  const start = corner("bridge").end + 60
  Object.assign(race, { status: "racing", distance: start, lane: 0, speed: SPRINT_RIVAL_TOP - 1.3, elapsed: 12 })
  race.splits[0] = 8.5
  race.rival.splits[0] = 8.4
  Object.assign(race.rival, { distance: start + gap, lane: 0, speed: SPRINT_RIVAL_TOP })
  return race
}

test("a straight boost into Tess transfers momentum without awarding a pass, at every refresh rate", () => {
  const results = [30, 60, 120].map((rate) => {
    const race = behindTess(5)
    Object.assign(race, { speed: 63, boost: 1.5 })
    const events: string[] = []
    const from = race.distance
    for (let i = 0; i < rate / 2; i++) {
      const previous = race.distance
      stepSprint(race, gas, 1 / rate)
      assert.ok(race.distance >= previous)
      assert.ok(race.rival.distance - race.distance >= KART_LENGTH - 1e-7)
      if (race.events.includes("bump")) {
        assert.ok(race.speed < 52 && race.speed > 40)
        assert.ok(race.rival.speed > SPRINT_RIVAL_TOP)
      }
      events.push(...race.events)
    }
    assert.equal(events.filter((event) => event === "bump").length, 1)
    assert.equal(race.lastImpact?.side, 0)
    assert.equal(race.lastImpact?.rear, false)
    assert.equal(race.passes, 0)
    assert.equal(race.closePasses, 0)
    assert.ok(race.distance > from + 20)
    // Moving out after the impact still lets the driver complete the pass.
    for (let i = 0; i < rate * 2 && !race.passes; i++) stepSprint(race, { ...gas, steer: hold(race, -4) }, 1 / rate)
    assert.equal(race.passes, 1)
    return race.lastImpact
  })
  assert.deepEqual(results[0], results[1])
  assert.deepEqual(results[1], results[2])
})

test("Tess can hit a slow kart from behind and push it forward without driving through it", () => {
  const race = behindTess(-5)
  race.speed = 3
  for (let i = 0; i < 12; i++) {
    stepSprint(race, idle, 1 / 60)
    assert.ok(race.distance - race.rival.distance >= KART_LENGTH - 1e-7)
  }
  assert.equal(race.lastImpact?.rear, true)
  assert.ok(race.speed > 10 && race.rival.speed < 20)
})

test("door contact separates both tires, deflects the steering once and leaves the rail solid", () => {
  for (const side of [-1, 1]) {
    const race = behindTess(0)
    Object.assign(race, { lane: side * (7 - KART_WIDTH - 0.2), lateralSpeed: side * 5, speed: 46 })
    Object.assign(race.rival, { lane: side * 7, speed: 46 })
    let jolts = 0
    for (let i = 0; i < 45; i++) {
      stepSprint(race, { ...gas, steer: side }, 1 / 60)
      if (race.events.includes("bump")) {
        jolts++
        assert.ok(race.lateralSpeed * side < 0)
        assert.equal(race.lastImpact?.side, side)
      }
      assert.ok((race.rival.lane - race.lane) * side >= KART_WIDTH - 1e-7)
      assert.ok(Math.abs(race.rival.lane) <= SPRINT_EDGE)
    }
    assert.equal(jolts, 1)
    assert.ok(race.speed > 40)
  }
})

test("circuit contact respects the lap seam and cannot grant a pickup behind a blocked bumper", () => {
  for (const rate of [20, 30, 60, 120]) {
    const race = behindRival()
    const row = PICKUPS[0].distance + CIRCUIT_LENGTH
    Object.assign(race, { distance: row - 0.2, speed: 63, boost: 1 })
    Object.assign(race.rivals[4], { distance: row - CIRCUIT_LENGTH + 2.8, speed: 0, lane: 0 })
    stepRace(race, gas, 1 / rate)
    assert.ok(race.distance < row)
    assert.equal(race.pickups, 0)
    assert.equal(race.lastImpact?.rivalIndex, 4)
    assert.ok(race.speed < 15 && race.rivals[4].speed > 20)
  }
})

test("an inside bend leaves room for both real bumpers on the shorter arc", () => {
  for (const direction of [-1, 1]) {
    const race = behindRival(3.75, direction * 6)
    Object.assign(race, { speed: 63, boost: 1 })
    Object.assign(race.rivals[4], { speed: 31, lane: race.lane })
    const bend = direction * 2
    stepRace(race, { ...gas, bend }, 1 / 30)
    const rival = race.rivals[4]
    const arc = 1 - bend / 56 * (race.lane + rival.lane) / 2
    const gap = (rival.distance - race.distance) * arc
    assert.ok(Math.abs(gap - KART_LENGTH) < 1e-7)
  }
  const race = behindTess()
  const pier = corner("pier")
  Object.assign(race, { lane: -5, distance: pier.apex, speed: 63, boost: 1 })
  Object.assign(race.rival, { lane: -5, distance: pier.apex + 3.9, speed: 32 })
  stepSprint(race, gas, SPRINT_STEP)
  const arc = 1 - pier.curvature * (race.lane + race.rival.lane) / 2
  assert.ok(Math.abs((race.rival.distance - race.distance) * arc - KART_LENGTH) < 1e-7)
})

test("a circuit pack braking together retains all three bumper gaps, even in a long frame", () => {
  const race = behindRival()
  const cars = [race, ...race.rivals.slice(0, 3)]
  cars.forEach((kart, i) => Object.assign(kart, { distance: 300 + i * KART_LENGTH, lane: 0, speed: 63 - i * 18, boost: 1 }))
  stepRace(race, gas, 1 / 20)
  for (let i = 1; i < cars.length; i++) {
    assert.ok(cars[i].distance - cars[i - 1].distance >= KART_LENGTH - 1e-7)
  }
  assert.ok(race.speed < 30)
})

test("sitting in Tess's wake charges a tow that only fires when you swing out", () => {
  const race = behindTess()
  const follow: Driver = (state) => ({ ...gas, steer: hold(state, state.rival.lane) })
  const events: string[] = []
  for (let i = 0; i < 90 && !race.draftReady; i++) {
    stepSprint(race, follow(race), 1 / 60)
    events.push(...race.events)
    if (!race.draftReady) assert.ok(race.inWake, `left the wake at ${race.rival.distance - race.distance}`)
  }
  assert.ok(race.draftReady)
  assert.ok(events.includes("draft-ready"))
  assert.ok(Math.abs(race.draftCharge - DRAFT_TIME) < 0.01)
  // Staying put lets the tow fade: it never fires on its own.
  for (let i = 0; i < 60 * 3 && race.draftReady; i++) {
    stepSprint(race, follow(race), 1 / 60)
    events.push(...race.events)
  }
  assert.equal(race.draftReady, false)
  assert.equal(race.slingshots, 0)
  assert.ok(events.includes("draft-lost"))
  assert.equal(race.sectorStats[1].towsLost, 1)
})

test("swinging out of a charged tow slingshots past Tess in a close pass", () => {
  const race = behindTess()
  const events: string[] = []
  let swing = false
  for (let i = 0; i < 60 * 6 && race.passes === 0; i++) {
    if (race.draftReady) swing = true
    const input = { ...gas, steer: hold(race, swing ? race.rival.lane - 2.4 : race.rival.lane) }
    stepSprint(race, input, 1 / 60)
    events.push(...race.events)
  }
  assert.equal(race.slingshots, 1)
  assert.ok(events.indexOf("draft-ready") < events.indexOf("slingshot"))
  assert.equal(race.passes, 1)
  assert.equal(race.closePasses, 1)
  assert.equal(race.lastImpact, null, "a clean slingshot should clear the tires")
  assert.ok(events.includes("pass"))
  assert.equal(race.rival.speed <= SPRINT_RIVAL_TOP + 1e-9, true)
})

test("identical inputs drive the identical sprint at 30, 60 and 120 Hz", () => {
  // A scripted race: inputs change only on 1/30 s boundaries, so every rate sees the same steps.
  const script = (tick: number): KartInput => {
    const t = tick / 30
    if (t < 5.4) return { ...gas, steer: t > 4 ? -0.35 : 0 }
    if (t < 6.6) return { ...gas, steer: -0.8, drift: true }
    if (t < 7.2) return { ...gas, steer: 0.4 }
    return { ...gas, steer: Math.sin(t) * 0.3, brake: t > 27 && t < 27.5 }
  }
  const runAt = (rate: number) => {
    const race = createSprint()
    race.status = "countdown"
    const seen: string[] = []
    for (let frame = 0; frame < rate * 60 && !finished(race); frame++) {
      stepSprint(race, script(Math.floor((frame * 30) / rate)), 1 / rate)
      seen.push(...race.events)
    }
    return { race, seen }
  }
  const [low, mid, high] = [30, 60, 120].map(runAt)
  for (const other of [low, high]) {
    assert.equal(other.race.finishTime, mid.race.finishTime)
    assert.equal(other.race.rival.finishTime, mid.race.rival.finishTime)
    assert.deepEqual(other.race.splits, mid.race.splits)
    assert.deepEqual(other.race.lines, mid.race.lines)
    assert.deepEqual(other.race.vinyl, mid.race.vinyl)
    assert.equal(other.race.scrapes, mid.race.scrapes)
    assert.deepEqual(other.race.ghost, mid.race.ghost)
    assert.deepEqual(other.seen, mid.seen)
  }
  assert.ok(mid.race.finishTime! > 30)
})

test("a restart is back on the gas 1.2 seconds after the tap", () => {
  const race = createSprint()
  race.status = "countdown"
  let frames = 0
  while (race.status === "countdown") {
    stepSprint(race, gas, 1 / 60)
    frames++
  }
  assert.equal(frames, SPRINT_COUNTDOWN * 60)
  assert.equal(race.status, "racing")
  assert.equal(race.distance, 0)
  assert.equal(race.elapsed, 0)
  // Ready and paused races stay put.
  const paused = createSprint()
  stepSprint(paused, gas, 1)
  assert.equal(paused.countdown, SPRINT_COUNTDOWN)
  paused.status = "paused"
  stepSprint(paused, gas, 1)
  assert.equal(paused.distance, 0)
})

test("Tess drives the same race whatever the gap, and brakes early for the shop corner every time", () => {
  const parked = drive(() => idle, 60, 50).race
  const late = drive((race) => (race.rival.distance < 300 ? idle : middle(race)), 60, 90).race
  assert.ok(parked.rival.finishTime !== null)
  assert.equal(parked.rival.finishTime, late.rival.finishTime)
  assert.deepEqual(parked.rival.splits, late.rival.splits)
  assert.deepEqual(parked.rival.vinyl, ["pier-vinyl", "fulton-vinyl"])
  const shop = corner("shop")
  assert.ok(rivalPlan(shop.start - 40).speed < SPRINT_RIVAL_TOP - 5)
  assert.equal(rivalPlan(shop.end + 20).speed, SPRINT_RIVAL_TOP)
  // Her brake lights are on in the run-up to the shop, and nowhere before it.
  const race = createSprint()
  race.status = "racing"
  const braking: number[] = []
  while (race.rival.finishTime === null) {
    stepSprint(race, idle, 1 / 60)
    if (race.rival.braking) braking.push(race.rival.distance)
  }
  assert.ok(braking.length > 0)
  assert.ok(braking.every((distance) => distance > shop.start - 80 && distance < shop.apex + 1))
})

test("the result card names a measured split against your best", () => {
  const { race } = drive(insideAtPier())
  const mine = sectorDurations(race.splits)!
  const slower: SprintBest = { v: 1, track: SPRINT_TRACK.id, time: race.finishTime! + 0.9, splits: mine.map((split, i) => split + [0.6, 0.1, 0.1, 0.1][i]) }
  const faster: SprintBest = { v: 1, track: SPRINT_TRACK.id, time: race.finishTime! - 0.5, splits: mine.map((split, i) => split - [0, 0.4, 0, 0.1][i]) }
  const won = sprintPosition(race) === 1
  if (won) {
    const gained = sprintVerdict(race, slower)
    assert.equal(gained.reference, "best")
    assert.equal(gained.headline, `New best. Gained ${(slower.splits[0] - mine[0]).toFixed(1)}s at the pier.`)
    const lost = sprintVerdict(race, faster)
    assert.equal(lost.headline, `Lost ${(mine[1] - faster.splits[1]).toFixed(1)}s at the bridge to your best.`)
    assert.match(lost.tip ?? "", /wake|swing out/i)
  }
  const unfinished = createSprint()
  assert.equal(sprintVerdict(unfinished, null).headline, "No time recorded.")
})

test("personal bests and ghosts are checked before they are used", () => {
  const { race } = drive(wideAtPier)
  const splits = sectorDurations(race.splits)!
  const best = { v: 1, track: SPRINT_TRACK.id, time: race.finishTime!, splits }
  assert.deepEqual(validateSprintBest(best), best)
  assert.equal(validateSprintBest({ ...best, v: 2 }), null)
  assert.equal(validateSprintBest({ ...best, track: "circuit" }), null)
  assert.equal(validateSprintBest({ ...best, time: best.time + 1 }), null)
  assert.equal(validateSprintBest({ ...best, splits: [...splits.slice(0, 3), -1] }), null)
  assert.equal(validateSprintBest({ ...best, splits: splits.slice(1) }), null)
  assert.equal(validateSprintBest({ ...best, time: Number.NaN }), null)
  // A three-lap record is not a sprint record.
  assert.equal(validateSprintBest({ time: 80.12, laps: [26, 27, 27] }), null)
  assert.equal(validateSprintBest("31.2"), null)

  const ghost = sprintGhost(race)!
  assert.ok(ghost.samples.length > 15 * 30 * 2)
  assert.deepEqual(validateSprintGhost(JSON.parse(JSON.stringify(ghost))), ghost)
  assert.ok(JSON.stringify(ghost).length < 16_000)
  assert.equal(validateSprintGhost({ ...ghost, rate: 30 }), null)
  assert.equal(validateSprintGhost({ ...ghost, samples: ghost.samples.slice(1) }), null)
  assert.equal(validateSprintGhost({ ...ghost, samples: [0, 0, 50, 0, 40, 0] }), null)
  assert.equal(validateSprintGhost({ ...ghost, samples: [0, 0, 50, 11] }), null)
  assert.equal(validateSprintGhost(null), null)
  const start = ghostAt(ghost, 0)!
  assert.deepEqual(start, { distance: 0, lane: -2.6 })
  const halfway = ghostAt(ghost, 15.5)!
  assert.ok(halfway.distance > 300 && halfway.distance < SPRINT_TRACK.length)
  assert.equal(ghostAt(ghost, ghost.time + 5), null)
  assert.equal(sprintGhost(createSprint()), null)
})

const challenge = { id: "c-0123456789ab", start: true, stake: "four-tet-insect-near-piha-beach", crate: ["four-tet-insect-near-piha-beach", "habibi-funk-beirut", "mos-def-auditorium-2"] }

test("the arcade opens the Cup even when Tess has already sent her crate", () => {
  const offer = { ...challenge, start: false }
  assert.equal(initialKartMode(null, false), "cup", "standalone")
  assert.equal(initialKartMode(null, true), "cup", "arcade, city still loading")
  assert.equal(initialKartMode(offer, true), "cup", "arcade with an optional stake")
  assert.equal(initialKartMode(offer, false), "sprint", "the phone opens Tess’s card")
  assert.equal(initialKartMode(challenge, false), "sprint", "walking up to Tess starts a race")
  assert.equal(initialKartMode(challenge, true), "sprint", "an explicit challenge takes priority")
})

test("a challenge from the city is checked field by field", () => {
  assert.deepEqual(validateSprintChallenge(challenge), challenge)
  assert.deepEqual(validateSprintChallenge({ ...challenge, stake: null, crate: [] }), { ...challenge, stake: null, crate: [] })
  assert.equal(validateSprintChallenge({ ...challenge, stake: "grail" }), null)
  assert.equal(validateSprintChallenge({ ...challenge, id: "x" }), null)
  assert.equal(validateSprintChallenge({ ...challenge, id: "C-0123456789AB" }), null)
  assert.equal(validateSprintChallenge({ ...challenge, start: "yes" }), null)
  assert.equal(validateSprintChallenge({ ...challenge, crate: [challenge.stake, challenge.stake] }), null)
  assert.equal(validateSprintChallenge({ ...challenge, crate: ["../../etc"] }), null)
  assert.equal(validateSprintChallenge({ ...challenge, extra: 1 }), null)
  assert.equal(validateSprintChallenge([challenge]), null)
  assert.equal(validateSprintChallenge(null), null)
})

test("a finished race reports whole milliseconds that add up, and nothing before the finish", () => {
  const { race } = drive(insideAtPier())
  const verdict = sprintVerdict(race, null)
  const result = sprintResult(race, challenge, "r-0123456789ab", challenge.stake, verdict, true)!
  assert.ok(result)
  assert.equal(result.won, sprintPosition(race) === 1)
  assert.equal(result.time, result.splits.reduce((sum, split) => sum + split, 0))
  assert.equal(result.rival, result.rivalSplits.reduce((sum, split) => sum + split, 0))
  assert.ok(Math.abs(result.time - race.finishTime! * 1000) <= 0.5)
  assert.ok(Math.abs(result.rival - race.rival.finishTime! * 1000) <= 0.5)
  assert.equal(result.verdict, verdict.headline)
  assert.ok(validateSprintResult(JSON.parse(JSON.stringify(result)), challenge))

  const unfinished = createSprint()
  assert.equal(sprintResult(unfinished, challenge, "r-0123456789ab", null, verdict, false), null)

  // Each of these is refused: wrong challenge, a stake Tess never had, a
  // claimed win slower than Tess, splits that do not add up, extra fields.
  assert.equal(validateSprintResult(result, { ...challenge, id: "c-ffffffffffff" }), false)
  assert.equal(validateSprintResult({ ...result, stake: "grail-mix" }, challenge), false)
  assert.equal(validateSprintResult({ ...result, won: true, time: result.rival + 1, splits: [...result.splits.slice(0, 3), result.splits[3] + result.rival + 1 - result.time] }, challenge), false)
  assert.equal(validateSprintResult({ ...result, splits: [...result.splits.slice(0, 3), result.splits[3] + 1] }, challenge), false)
  assert.equal(validateSprintResult({ ...result, time: result.time + 0.5 }, challenge), false)
  assert.equal(validateSprintResult({ ...result, verdict: "x".repeat(121) }, challenge), false)
  assert.equal(validateSprintResult({ ...result, sector: 4 }, challenge), false)
  assert.equal(validateSprintResult({ ...result, medal: "gold" }, challenge), false)
  const { best: _best, ...missing } = result
  assert.equal(validateSprintResult(missing, challenge), false)
})
