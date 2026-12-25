import { test } from "node:test"
import assert from "node:assert/strict"
import { MACHINES, pocketSpin, readPocketShelf, stopPocketSpin, needleAt, type Shelf } from "./pocket-prizes-engine"

test("the needle bounces continuously and retries make the same target easier", () => {
  const spin = pocketSpin(0, {}, 0)
  for (const [fraction, expected] of [[0, 0], [.5, .5], [1, 1], [1.5, .5], [2, 0], [5, 1]]) {
    assert.equal(needleAt(spin, fraction * spin.crossingMs), expected)
  }
  const retry = pocketSpin(0, {}, 2)
  assert.equal(retry.center, spin.center)
  assert.ok(retry.crossingMs > spin.crossingMs)
  assert.ok(retry.radius > spin.radius)
  assert.deepEqual(pocketSpin(0, {}, 99), retry)
})

test("the visible band pays on both edges and only its center earns foil", () => {
  const spin = pocketSpin(1, {}, 0)
  for (const side of [-1, 1]) {
    assert.equal(stopPocketSpin(spin, spin.center + spin.radius * side, {})?.foil, false)
    assert.equal(stopPocketSpin(spin, spin.center + (spin.radius + .001) * side, {}), null)
    assert.equal(stopPocketSpin(spin, spin.center + spin.core * side, {})?.foil, true)
  }
  assert.equal(stopPocketSpin(spin, NaN, {}), null)
})

test("each machine fills its own set before upgrades and never downgrades a foil", () => {
  let shelf: Shelf = {}
  for (const bank of [0, 1] as const) {
    for (let n = 0; n < 5; n++) {
      const spin = pocketSpin(bank, shelf, 0)
      assert.ok(spin.center - spin.radius > 0 && spin.center + spin.radius < 1)
      const prize = stopPocketSpin(spin, spin.center - spin.radius / 2, shelf)!
      assert.equal(shelf[prize.id], undefined)
      assert.ok(MACHINES[bank].ids.some(id => id === prize.id))
      shelf = prize.shelf
    }
    for (let n = 0; n < 5; n++) {
      const spin = pocketSpin(bank, shelf, 0)
      const win = stopPocketSpin(spin, spin.center, shelf)!
      assert.equal(shelf[win.id], 1)
      assert.equal(win.shelf[win.id], 2)
      shelf = win.shelf
    }
    const spin = pocketSpin(bank, shelf, 0)
    assert.deepEqual(stopPocketSpin(spin, spin.center - spin.radius / 2, shelf)?.shelf, shelf)
  }
  assert.equal(Object.keys(shelf).length, 10)
  assert.deepEqual(readPocketShelf(JSON.stringify(shelf)), shelf)
})

test("a damaged shelf keeps only known prizes with valid finishes", () => {
  for (const raw of [null, "null", "{", "[]", "x".repeat(2000)]) assert.deepEqual(readPocketShelf(raw), {})
  assert.deepEqual(readPocketShelf('{"token":2,"cat":3,"alien":1,"tape":"1","__proto__":2}'), { token: 2 })
})
