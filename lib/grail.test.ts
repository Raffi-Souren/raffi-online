import { test } from "node:test"
import assert from "node:assert/strict"

import { GRAIL_HINT_KEY, GRAIL_KEY, chalkGrailSpot, hasGrail, hasGrailHint, resetGrailForTests, unlockGrail } from "./grail"

function memory(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), values }
}

test("the grail stays once it's pulled", () => {
  resetGrailForTests()
  const store = memory()
  assert.equal(hasGrail(store), false)
  unlockGrail(store)
  assert.equal(store.values.get(GRAIL_KEY), "1")
  resetGrailForTests()
  assert.equal(hasGrail(store), true, "a later visit still has it")
  assert.equal(hasGrail(memory()), false, "another browser doesn't")
})

test("blocked storage keeps the grail for the visit", () => {
  resetGrailForTests()
  const blocked = { getItem: () => { throw new Error("blocked") }, setItem: () => { throw new Error("blocked") } }
  assert.equal(hasGrail(blocked), false)
  unlockGrail(blocked)
  assert.equal(hasGrail(blocked), true)
  resetGrailForTests()
})

test("a run that leaves the grail behind chalks the spot for next time", () => {
  const store = memory()
  assert.equal(hasGrailHint(store), false, "a first run gets only the glint")
  chalkGrailSpot(store)
  assert.equal(store.values.get(GRAIL_HINT_KEY), "1")
  assert.equal(hasGrailHint(store), true)
  assert.equal(hasGrail(store), false, "the chalk is a hint, not the grail")
  const blocked = { getItem: () => { throw new Error("blocked") }, setItem: () => { throw new Error("blocked") } }
  chalkGrailSpot(blocked)
  assert.equal(hasGrailHint(blocked), false)
})
