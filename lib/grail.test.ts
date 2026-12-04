import { test } from "node:test"
import assert from "node:assert/strict"

import { GRAIL_KEY, hasGrail, resetGrailForTests, unlockGrail } from "./grail"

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
