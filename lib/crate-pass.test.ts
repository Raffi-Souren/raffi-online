import assert from "node:assert/strict"
import { test } from "node:test"
import { finishedWorld } from "./crate-pass"

test("the crate pass recognises the finale in a saved World campaign", () => {
  assert.equal(finishedWorld(JSON.stringify({ version: 1, completed: ["escort", "blackout"] })), true)
  for (const raw of [null, "{", "null", '{"completed":["blackout"]}', '{"version":1,"completed":"blackout"}', '{"version":1,"completed":["escort"]}']) {
    assert.equal(finishedWorld(raw), false)
  }
})
