import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { marniFrames, marniPath, type MarniAction } from "./desktop-marni-engine"

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom })

test("the desktop sprite contains 32 full 128 by 96 frames", () => {
  const png = readFileSync("public/room/marni.png")
  assert.equal(png.readUInt32BE(16), 32 * 128)
  assert.equal(png.readUInt32BE(20), 96)
})

test("Marni stays between the desktop columns and the welcome card, including during a leap", () => {
  const floor = box(8, 362, 792, 480)
  const icons = [box(24, 332, 132, 432), box(140, 332, 248, 432)]
  const welcome = box(442, 24, 772, 464)
  const path = marniPath(floor, [...icons, welcome], false)
  assert.ok(path)
  assert.equal(path.size, 128)
  assert.equal(path.lift, 22)
  assert.ok(floor.left + path.left > 248)
  assert.ok(floor.left + path.left + path.travel + path.size < welcome.left)
  const low = marniPath(floor, [...icons, { ...welcome, bottom: 370 }], false)
  assert.ok(low && low.travel > path.travel)
  assert.equal(low.lift, 9)
})

test("phones use only free wallpaper above the first icon row and can run out of room", () => {
  const strip = box(8, 12, 312, 270)
  const app = box(8, 270, 108, 350)
  const card = (bottom: number) => box(8, 12, 312, bottom)
  assert.equal(marniPath(strip, [card(258), app], true), null)
  assert.deepEqual(marniPath(strip, [card(216), app], true), { left: 0, travel: 240, size: 64, lift: 1 })
  assert.deepEqual(marniPath(strip, [card(60), app], true), { left: 0, travel: 208, size: 96, lift: 22 })
})

const path = { left: 0, travel: 720, size: 128, lift: 22 }
function sample(action: MarniAction, from: number, count: number) {
  const frames = marniFrames(path, from, action, false)
  return Array.from({ length: count }, () => {
    const next = frames.next()
    assert.ok(!next.done)
    assert.ok(next.value.x >= 0 && next.value.x <= path.travel)
    assert.ok(next.value.frame >= 0 && next.value.frame < 32)
    return next.value
  })
}

test("after a stroll he curls up, breathes and stretches before going back the other way", () => {
  const poses = sample("settle", 500, 200)
  const nap = poses.findIndex(p => p.frame === 24)
  assert.ok(nap > 0)
  assert.ok(poses.slice(0, nap).some(p => p.left && p.frame < 8))
  assert.ok(poses.slice(nap, nap + 42).every(p => p.x === poses[nap].x && p.frame >= 24 && p.frame < 28))
  assert.deepEqual(poses.slice(nap + 42, nap + 46).map(p => p.frame), [28, 29, 30, 31])
  assert.ok(poses.slice(nap + 46).some(p => !p.left && p.frame < 8))
})

test("a single pet stops Marni under the finger, a dash lands on the floor in either direction", () => {
  assert.ok(sample("pet", 82, 7).every(p => p.x === 82 && p.frame >= 20 && p.frame < 24))
  for (const x of [0, path.travel]) {
    const poses = sample("dash", x, 51)
    assert.ok(poses.some(p => p.frame === 10 && p.up === path.lift))
    assert.ok(poses.every(p => p.up >= 0 && p.up <= path.lift))
    assert.equal(poses[50].up, 0)
    assert.ok(Math.abs(poses[50].x - x) > 0)
  }
})

test("reduced motion gives one still reaction without moving or leaving a timer running", () => {
  assert.equal(Array.from(marniFrames(path, 42, "settle", true)).length, 1)
  for (const action of ["pet", "dash"] as const) {
    const poses = Array.from(marniFrames(path, 42, action, true))
    assert.deepEqual(poses.map(p => p.frame), [22, 16])
    assert.ok(poses.every(p => p.x === 42 && p.up === 0))
    assert.equal(poses[1].ms, 0)
  }
})
