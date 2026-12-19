import assert from "node:assert/strict"
import { test } from "node:test"
import { CIRCUIT_LENGTH, createRace, createSprint } from "./kart-race"
import { ghostOpacity, kartImpactPose, sprintRivalPose } from "./kart-scene"

test("door rubs are on the correct side across the lap seam and settle on race time", () => {
  const race = createRace()
  race.distance = CIRCUIT_LENGTH - 0.4
  race.elapsed = 1.06
  assert.equal(kartImpactPose(race, false), null)
  race.rivals[3].distance = 0.6
  race.lastImpact = { time: 1, strength: 1, side: 1, rear: false, rivalIndex: 3 }
  const right = kartImpactPose(race, false)!
  assert.equal(right.rival, 3)
  assert.equal(right.z, 0.5)
  assert.ok(right.x < 0 && right.roll > 0)
  assert.equal(right.pitch, 0)
  race.status = "paused"
  assert.deepEqual(kartImpactPose(race, false), right)
  race.lastImpact.side = -1
  const left = kartImpactPose(race, false)!
  assert.equal(left.roll, -right.roll)
  assert.equal(left.x, -right.x)
  race.elapsed += 0.35
  assert.equal(kartImpactPose(race, false), null)
})

test("bumper recoil and sparks follow the end that was hit, with only a fading glint under reduced motion", () => {
  const race = createSprint()
  race.lastImpact = { time: 1, strength: 0.8, side: 0, rear: true, rivalIndex: 0 }
  race.elapsed = 1.06
  const rear = kartImpactPose(race, false)!
  assert.ok(rear.z < 0 && rear.pitch < 0)
  race.lastImpact.rear = false
  const nose = kartImpactPose(race, false)!
  assert.ok(nose.z > 0 && nose.pitch > 0)
  const still = kartImpactPose(race, true)!
  assert.equal(still.pitch, 0)
  assert.equal(still.roll, 0)
  race.elapsed += 0.08
  const later = kartImpactPose(race, true)!
  assert.equal(later.spread, still.spread)
  assert.ok(later.opacity < still.opacity)
})

test("Tess clears the finish line after winning and stays behind the player after losing", () => {
  const race = createSprint()
  const line = race.track.length
  race.rival.lane = race.lane
  race.distance = race.rival.distance = line
  race.rival.speed = 30
  race.rival.finishTime = 32
  race.elapsed = 32.05
  assert.ok(sprintRivalPose(race).distance >= line + 2.8)
  race.elapsed = 120
  assert.ok(sprintRivalPose(race).distance < line + 70)
  race.elapsed = 31.5
  race.rivalAtFinish = { distance: line - 22, lane: 1.8 }
  assert.deepEqual(sprintRivalPose(race), race.rivalAtFinish)
  assert.equal(race.rival.distance, line)
})

test("only the personal best fades when crossing live karts", () => {
  const player = { lane: 1, distance: 12 }
  const rival = { lane: 2, distance: 28 }
  const at = (distance: number) => ghostOpacity({ lane: 1, distance }, player, rival)
  assert.equal(at(12), 0)
  assert.ok(at(16) > 0 && at(16) < at(19))
  assert.equal(at(19), 0.26)
  assert.equal(at(26), 0)
})
