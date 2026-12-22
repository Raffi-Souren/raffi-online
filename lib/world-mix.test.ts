import test from "node:test"
import assert from "node:assert/strict"
import { pickWorldMix, readFoundTapes } from "./world-mix"
import { BADCOMPANY_MIXES } from "../data/audio-library"

const mixes = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }]

test("BADCO FM plays the tape on the dial, whatever else is on", () => {
  assert.equal(pickWorldMix(mixes, { wanted: "c", playing: "a", found: ["a", "c"], turn: 0 }).mix.id, "c")
  // A tape the library no longer has falls through rather than going silent.
  assert.equal(pickWorldMix(mixes, { wanted: "gone", playing: "a", found: ["c"], turn: 0 }).mix.id, "a")
})

test("with no tape chosen, it carries on or takes turns through the tapes you found", () => {
  assert.equal(pickWorldMix(mixes, { playing: "b", found: ["c"], turn: 0 }).mix.id, "b")
  const turns = [0, 1, 2].map((turn) => pickWorldMix(mixes, { playing: "a crate record", found: ["a", "c"], turn }).mix.id)
  assert.deepEqual(turns, ["c", "a", "c"], "newest find first, and never one you have not found")
  assert.equal(pickWorldMix(mixes, { found: [], turn: 1 }).mix.id, "b", "an empty shelf still plays")
})

test("what follows a mix is the rest of your tapes", () => {
  assert.deepEqual(pickWorldMix(mixes, { wanted: "a", found: ["a", "nope", "d"], turn: 0 }).shelf.map(({ id }) => id), ["d", "a"])
  assert.equal(pickWorldMix(BADCOMPANY_MIXES, { found: [], turn: 0 }).shelf.length, BADCOMPANY_MIXES.length)
})

test("the found list survives damaged and blocked storage", () => {
  const holding = (value: string | null) => ({ getItem: () => value })
  assert.deepEqual(readFoundTapes(holding('["bc-1",7,"bc-2"]')), ["bc-1", "bc-2"])
  for (const value of [null, "{oops", '{"bc-1":true}']) assert.deepEqual(readFoundTapes(holding(value)), [])
  assert.deepEqual(readFoundTapes({ getItem() { throw new Error("blocked") } }), [])
  assert.deepEqual(readFoundTapes(null), [])
})
