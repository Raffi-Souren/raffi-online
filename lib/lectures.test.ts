import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { LECTURES } from "../data/lectures"
import { LESSONS, wallSites } from "../public/world/game/school-core.js"
import { hasLecture, hasWallCredit, isWall, latestLecture, subscribeLectures, unlockLecture } from "./lectures"

test("each study card has a distinct doorway, assignment and public sources", () => {
  assert.equal(new Set(LECTURES.map(s => s.id)).size, 8)
  const picks = LECTURES.flatMap(s => s.items)
  assert.equal(new Set(picks.map(item => item.url)).size, 17)
  for (const session of LECTURES) {
    assert.ok(session.hint && session.prompt && session.items.length)
    for (const item of session.items) {
      const url = new URL(item.url)
      assert.equal(url.protocol, "https:")
      if (url.hostname === "www.youtube.com") {
        assert.match(url.searchParams.get("v") ?? "", /^[\w-]{11}$/)
        assert.equal(url.searchParams.has("list"), item.kind === "Course")
      }
    }
  }
  assert.equal(picks.find(item => item.title.includes("The Codes"))?.kind, "Exhibition")
  assert.equal(picks.filter(item => new URL(item.url).hostname === "podcasts.ox.ac.uk").length, 2)
})

test("every mural earns its own lecture, including existing signed editions and later free paint", () => {
  const sites = wallSites(JSON.parse(readFileSync("public/world/data/world.json", "utf-8")))
  const ids = sites.map((site: { id: string }) => site.id)
  assert.deepEqual(ids, LECTURES.filter(s => s.app === "world").map(s => s.id))
  for (let i = 0; i < ids.length; i++) {
    const id: string = ids[i]
    assert.ok(isWall(id))
    const edition = { issue: 1, name: 0, strokes: [{ ink: 0, cap: 1, points: [3, 4] }] }
    for (const bad of [null, "{}", "{", JSON.stringify(edition), '{"credit":true}', JSON.stringify({ ...edition, credit: "true" })]) {
      assert.equal(hasWallCredit(id, bad), false)
    }
    assert.equal(hasWallCredit(id, JSON.stringify({ ...edition, issue: 2, credit: true })), true)
    edition.strokes.push({ ink: 1, cap: 2, points: LESSONS[i].path.flat() })
    assert.equal(hasWallCredit(id, JSON.stringify(edition)), true)
  }
  for (const invalid of ["crates", "studio", "free-game", "__proto__", [], null, undefined]) assert.equal(isWall(invalid), false)
})

test("a pull persists independently, signals once, and still works when storage is blocked", () => {
  const target = new EventTarget()
  const saved = new Map([["raffi:grail", "1"], ["raffi:lecture:v1:games", "1"]])
  const store = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => { saved.set(key, value) },
  }
  Object.assign(globalThis, { window: target, localStorage: store })
  try {
    let notifications = 0
    const stop = subscribeLectures(() => { notifications++ })
    assert.equal(hasLecture("games"), true)
    assert.equal(hasLecture("crates"), false)
    unlockLecture("crates")
    unlockLecture("crates")
    assert.equal(notifications, 1)
    assert.equal(saved.get("raffi:lecture:v1:crates"), "1")
    assert.equal(saved.get("raffi:grail"), "1")
    target.dispatchEvent(Object.assign(new Event("storage"), { key: "raffi-world:wall:v1:rail-wall" }))
    assert.equal(notifications, 2)
    stop()
    const blocked = () => { throw Error("private browsing") }
    Object.assign(store, { getItem: blocked, setItem: blocked })
    unlockLecture("replay")
    assert.equal(hasLecture("replay"), true)
    assert.equal(latestLecture(), "replay")
    assert.equal(hasLecture("studio"), false)
    unlockLecture("rail-wall")
    assert.equal(hasLecture("rail-wall"), true)
    assert.equal(notifications, 2)
  } finally {
    Reflect.deleteProperty(globalThis, "window")
    Reflect.deleteProperty(globalThis, "localStorage")
  }
})
