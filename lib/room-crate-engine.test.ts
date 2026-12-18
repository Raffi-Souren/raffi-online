import assert from "node:assert/strict"
import { test } from "node:test"
import { FEATURED_RAFS_CRATE, GRAIL_MIX, RAFS_CRATE } from "../data/audio-library"
import { DOWNTOWN_RECORD_KEY, hasDowntownRecord } from "./crate-pass"
import { downtownSide, roomCrate, sleeveTurn } from "./room-crate-engine"

test("a completed Crate Dig in any checkpoint earns the pressing, even behind a damaged save", () => {
  for (const slot of ["auto", "slot-1", "slot-2", "slot-3"]) {
    assert.equal(hasDowntownRecord(key => key === "raffi-world:save:v1:" + slot
      ? JSON.stringify({ version: 1, completed: ["deal-clock", "crate-dig"] }) : "{"), true)
  }
  assert.equal(hasDowntownRecord(key => key === DOWNTOWN_RECORD_KEY ? "1" : null), true)
})

test("neither Crate Quest nor a partial job, damaged save or crate pass earns the pressing", () => {
  for (const raw of [null, "1", "{", "null", " ".repeat(32_769), '{"version":2,"completed":["crate-dig"]}',
    '{"version":1,"completed":"crate-dig"}', '{"version":1,"activeMission":"crate-dig","completed":["crate-quest"]}']) {
    assert.equal(hasDowntownRecord(key => key.startsWith("raffi-world:save:v1:") ? raw : null), false)
  }
  assert.equal(hasDowntownRecord(key => key === "raffi:crate-pass" ? "1" : null), false)
})

test("one physical slot, two sides, with only the loaded face in the queue", () => {
  const front = roomCrate(true, "A")
  const back = roomCrate(true, "B")
  assert.equal(front[0].id, "ftsv1dinner")
  assert.equal(back[0].id, "ftsv1latenightsnacc")
  for (const side of ["A", "B"] as const) {
    const pressed = roomCrate(true, side)
    assert.equal(roomCrate(false, side), FEATURED_RAFS_CRATE)
    assert.deepEqual(pressed.slice(1), FEATURED_RAFS_CRATE)
    assert.ok(RAFS_CRATE.includes(pressed[0]))
    assert.equal(downtownSide(pressed[0].url), side)
    assert.equal(pressed.filter(t => downtownSide(t.url)).length, 1)
    assert.ok(!pressed.some(t => t.url === GRAIL_MIX.url))
  }
})

test("the jacket clears the rail and rear sleeves, swaps once edge-on, then settles", () => {
  let swaps = 0
  for (let i = 0; i <= 1000; i++) {
    const pose = sleeveTurn(i / 1000)
    if (pose.rear !== Boolean(swaps)) {
      swaps++
      assert.ok(Math.abs(Math.cos(pose.yaw + .115)) < .01)
    }
    if (pose.z > .001) {
      assert.ok(.225 + .177 * pose.lift - .159 > .239)
      assert.ok(.093 + pose.z - .159 * Math.abs(Math.sin(pose.yaw)) > .08)
    }
  }
  assert.equal(swaps, 1)
  assert.equal(sleeveTurn(1).lift, 0)
  assert.equal(sleeveTurn(1).yaw, 0)
})
