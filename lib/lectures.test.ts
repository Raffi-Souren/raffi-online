import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { LECTURES, STUDY_PATHS, type LectureId, type StudyPath } from "../data/lectures"
import { LESSONS, wallSites } from "../public/world/game/school-core.js"
import { hasLecture, hasPracticed, hasWallCredit, isVisitPrint, isWall, latestLecture, nextLesson, receiveWallEdition, selectLecture, stampPractice, subscribeLectures, unlockLecture, wallEdition, wallIndex, type StudyStatus } from "./lectures"

test("each study card has a distinct doorway, assignment and public sources", () => {
  assert.equal(new Set(LECTURES.map(s => s.id)).size, 8)
  const picks = LECTURES.flatMap(s => s.items)
  assert.equal(new Set(picks.map(item => item.url)).size, 24)
  for (const session of LECTURES) {
    assert.ok(session.hint && session.prompt && session.items.length)
    for (const item of session.items) {
      // Night School is other people's work: every pick says whose, and none of it is Raffi's.
      assert.ok(item.by.trim(), `${item.title} says who made it`)
      assert.doesNotMatch(item.by, /raffi/i)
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
  // Lectures link to the academy's own archive pages.
  assert.equal(picks.filter(item => /(^|\.)redbullmusicacademy\.com$/.test(new URL(item.url).hostname)).length, 3)
})

test("every mural earns its own lecture, including existing signed editions and later free paint", () => {
  const sites = wallSites(JSON.parse(readFileSync("public/world/data/world.json", "utf-8")))
  const ids = sites.map((site: { id: string }) => site.id)
  assert.deepEqual(ids, LECTURES.filter(s => s.app === "world").map(s => s.id))
  assert.deepEqual(LESSONS.map((lesson: { title: string }) => lesson.title), LECTURES.filter(s => s.app === "world").map(s => s.title))
  // A card names its wall the way the pin on the map does.
  assert.deepEqual(sites.map((site: { name: string }) => site.name.replace("Night School · ", "")),
    LECTURES.filter(s => s.app === "world").map(s => s.wall))
  assert.ok(LECTURES.every(s => !s.wall || isWall(s.id)))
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

test("Notes shows the print a wall holds, and nothing for a wall never signed or a bad save", () => {
  const print = { issue: 3, name: 1, strokes: [{ ink: 0, cap: 1, points: [3, 4] }] }
  const saved = new Map([
    ["raffi-world:wall:v1:rail-wall", JSON.stringify(print)],
    ["raffi-world:wall:v1:hicks-wall", "{"],
  ])
  Object.assign(globalThis, { window: new EventTarget(), localStorage: { getItem: (key: string) => saved.get(key) ?? null } })
  try {
    assert.deepEqual(wallEdition("rail-wall"), print)
    assert.equal(wallEdition("hicks-wall"), null)
    assert.equal(wallEdition("garage-school"), null)
    assert.deepEqual(["garage-school", "rail-wall", "hicks-wall"].map(id => wallIndex(id as "rail-wall")), [0, 1, 2])
  } finally {
    Reflect.deleteProperty(globalThis, "window")
    Reflect.deleteProperty(globalThis, "localStorage")
  }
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

test("each path starts with a find, favors a card in hand and ends after every exercise", () => {
  const status = Object.fromEntries(LECTURES.map(s => [s.id, "locked"])) as Record<LectureId, StudyStatus>
  assert.equal(new Set(LECTURES.map(s => s.question)).size, 8)
  for (const path of Object.keys(STUDY_PATHS) as StudyPath[]) {
    const cards = LECTURES.filter(s => s.path === path)
    assert.ok(cards.length >= 2)
    assert.equal(nextLesson(path, status), cards[0])
    const last = cards[cards.length - 1]
    status[last.id] = "collected"
    assert.equal(nextLesson(path, status), last)
    status[last.id] = "tried"
    for (const card of cards.slice(0, -1)) {
      assert.equal(nextLesson(path, status), card)
      status[card.id] = "tried"
    }
    assert.equal(nextLesson(path, status), undefined)
  }
})

test("a practice stamp needs an earned card, updates once and still works when storage fails", () => {
  const saved = new Map([["raffi:practice:v1:hicks-wall", "1"], ["raffi:lecture:v1:games", "1"]])
  const store = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => { saved.set(key, value) },
  }
  Object.assign(globalThis, { window: new EventTarget(), localStorage: store })
  try {
    let updates = 0
    const unsubscribe = subscribeLectures(() => { updates++ })
    stampPractice("garage-school")
    assert.equal(hasLecture("garage-school"), false)
    assert.equal(hasPracticed("hicks-wall"), false)
    assert.equal(updates, 0)
    stampPractice("games")
    stampPractice("games")
    assert.equal(updates, 1)
    assert.equal(saved.get("raffi:practice:v1:games"), "1")
    assert.equal(saved.get("raffi:study:last"), "games")
    selectLecture("garage-school")
    assert.equal(latestLecture(), "games")
    const blocked = () => { throw Error("blocked") }
    Object.assign(store, { getItem: blocked, setItem: blocked })
    unlockLecture("studio")
    stampPractice("studio")
    assert.ok(hasPracticed("studio"))
    assert.equal(latestLecture(), "studio")
    assert.equal(updates, 3)
    unsubscribe()
  } finally {
    Reflect.deleteProperty(globalThis, "window")
    Reflect.deleteProperty(globalThis, "localStorage")
  }
})

test("only valid credited signatures redraw Notes, including revisions with blocked or full storage", () => {
  const id = "garage-school"
  const key = "raffi-world:wall:v1:" + id
  const print = { issue: 1, name: 0, strokes: [{ ink: 0, cap: 1, points: LESSONS[0].path.flat() }] }
  const revision = { issue: 2, name: 1, credit: true, strokes: [{ ink: 1, cap: 0, points: [44, 72] }] }
  const saved = new Map<string, string>()
  let blocked = true
  const store = {
    getItem: (k: string) => {
      if (blocked) throw Error("blocked")
      return saved.get(k) ?? null
    },
    setItem: () => { throw Error("full") },
  }
  Object.assign(globalThis, { window: new EventTarget(), localStorage: store })
  const drawn: number[] = []
  const unsubscribe = subscribeLectures(() => drawn.push(wallEdition(id)?.issue))
  try {
    receiveWallEdition("studio", JSON.stringify(print))
    for (const invalid of [undefined, null, print, "{", '{"credit":true}', JSON.stringify({ ...revision, credit: false })]) {
      receiveWallEdition(id, invalid)
    }
    assert.equal(hasLecture(id), false)
    assert.equal(wallEdition(id), null)
    assert.deepEqual(drawn, [])
    receiveWallEdition(id, JSON.stringify(print))
    assert.equal(hasLecture(id), true)
    assert.equal(isVisitPrint(id), true)
    assert.deepEqual(wallEdition(id), print)

    blocked = false
    saved.set(key, JSON.stringify(print))
    receiveWallEdition(id, JSON.stringify(revision))
    receiveWallEdition(id, '{"credit":true,"strokes":[]}')
    assert.deepEqual(wallEdition(id), revision)
    assert.equal(isVisitPrint(id), true)
    assert.equal(saved.get(key), JSON.stringify(print))

    const restored = { ...revision, issue: 3 }
    saved.set(key, JSON.stringify(restored))
    receiveWallEdition(id, saved.get(key))
    assert.equal(isVisitPrint(id), false)
    assert.deepEqual(wallEdition(id), restored)
    assert.deepEqual(drawn, [1, 2, 3])
  } finally {
    unsubscribe()
    Reflect.deleteProperty(globalThis, "window")
    Reflect.deleteProperty(globalThis, "localStorage")
  }
})
