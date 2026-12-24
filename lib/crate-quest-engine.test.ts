import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  canWalkCrateQuest,
  createCrateQuest,
  CRATE_QUEST_SPEED,
  encodeQuestCheckpoint,
  interactCrateQuest,
  nearbyQuestEntity,
  QUEST_ENTITIES,
  QUEST_RECORDS,
  restoreQuestCheckpoint,
  startCrateQuest,
  tickCrateQuest,
  type CrateQuestState,
} from "./crate-quest-engine"

function visit(state: CrateQuestState, id: string) {
  const entity = QUEST_ENTITIES.find((entry) => entry.id === id)!
  const start = { x: Math.floor(state.player.x), y: Math.floor(state.player.y), path: [] as { x: number; y: number }[] }
  const queue = [start]
  const visited = new Set([start.x + "," + start.y])
  let route: typeof start.path | undefined
  for (let i = 0; i < queue.length; i++) {
    const point = queue[i]
    if (Math.hypot(point.x + 0.5 - entity.x, point.y + 0.5 - entity.y) <= 1.05) {
      route = point.path
      break
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = point.x + dx,
        y = point.y + dy,
        key = x + "," + y
      if (visited.has(key) || !canWalkCrateQuest(x + 0.5, y + 0.5)) continue
      visited.add(key)
      queue.push({ x, y, path: [...point.path, { x: x + 0.5, y: y + 0.5 }] })
    }
  }
  assert.ok(route, id + " must be reachable through normal doors and paths")
  for (const target of route) {
    let frames = 0
    while (Math.hypot(state.player.x - target.x, state.player.y - target.y) > 0.001) {
      const dx = target.x - state.player.x,
        dy = target.y - state.player.y
      tickCrateQuest(
        state,
        Math.min(0.05, Math.hypot(dx, dy) / CRATE_QUEST_SPEED),
        dx / Math.hypot(dx, dy),
        dy / Math.hypot(dx, dy),
      )
      assert.ok(++frames < 100, "the actual movement loop must follow the open route to " + id)
    }
  }
  assert.equal(nearbyQuestEntity(state)?.id, id)
  interactCrateQuest(state)
}
const closeDialogue = (state: CrateQuestState) => {
  if (state.phase === "dialogue") interactCrateQuest(state)
}

test("The Long Way Home uses three real cuts from Raffi’s shelf, in set order even when dug out of order", () => {
  const { records } = JSON.parse(readFileSync("public/world/data/crate.json", "utf8"))
  const set = [
    ["warmup", "soul", "Idris Muhammad", "Loran’s Dance"],
    ["peak", "hamlet", "Hamlet Minassian", "Al Elnim"],
    ["closer", "heard", "Larry Heard", "Dolphin Dream"],
  ]
  assert.deepEqual(QUEST_RECORDS.map(r => [r.id, r.cover, r.artist, r.title]), set)
  const state = createCrateQuest()
  startCrateQuest(state)
  visit(state, "milo")
  closeDialogue(state)
  for (const [id, cover, artist, track] of [...set].reverse()) {
    const pressing = records.find((r: { id: string }) => r.id === cover)
    assert.ok(pressing?.own && pressing.front && pressing.by === artist)
    assert.equal(readFileSync(`public/world/assets/records/${cover}.webp`).toString("ascii", 8, 12), "WEBP")
    visit(state, QUEST_ENTITIES.find(e => e.record === id)!.id)
    assert.ok(state.dialogue?.text.includes(track + " by " + artist))
    closeDialogue(state)
  }
  visit(state, "mara")
  assert.equal(state.phase, "complete")
})

test("the complete three-record set is winnable through ordinary movement, NPC dialogue and store doors", () => {
  const state = createCrateQuest()
  startCrateQuest(state)
  visit(state, "mara")
  assert.equal(state.phase, "dialogue")
  closeDialogue(state)
  visit(state, "warmup-bin")
  closeDialogue(state)
  visit(state, "peak-bin")
  closeDialogue(state)
  visit(state, "milo")
  closeDialogue(state)
  assert.equal(state.courtyardTip, true)
  visit(state, "yard-bin")
  closeDialogue(state)
  assert.equal(state.phase, "playing", "collecting the last record must not automatically complete or exit")
  assert.deepEqual(new Set(state.records), new Set(QUEST_RECORDS.map((record) => record.id)))
  visit(state, "mara")
  assert.equal(state.phase, "complete")
  assert.ok(state.elapsed > 0)
  const completed = JSON.stringify(state)
  tickCrateQuest(state, 0.05, 1, 0)
  interactCrateQuest(state)
  assert.equal(JSON.stringify(state), completed)
})

test("reserved and already collected crates cannot grant records or early completion", () => {
  const state = createCrateQuest()
  startCrateQuest(state)
  visit(state, "yard-bin")
  assert.equal(state.records.length, 0)
  assert.match(state.dialogue!.text, /Ask him/)
  closeDialogue(state)
  visit(state, "warmup-bin")
  closeDialogue(state)
  interactCrateQuest(state)
  assert.deepEqual(state.records, ["warmup"])
  assert.match(state.dialogue!.text, /already packed/)
  closeDialogue(state)
  visit(state, "mara")
  assert.equal(state.phase, "dialogue")
  assert.equal(state.records.length, 1)
})

test("on-foot movement blocks solid NPCs, walls, shelves, crates and the water", () => {
  assert.equal(canWalkCrateQuest(0.5, 5.5), false)
  assert.equal(canWalkCrateQuest(3.5, 4.5), false)
  assert.equal(canWalkCrateQuest(14.5, 18.5), false)
  assert.equal(canWalkCrateQuest(14.5, 12.5), false)
  for (const entity of QUEST_ENTITIES) assert.equal(canWalkCrateQuest(entity.x, entity.y), false)
  const state = createCrateQuest()
  startCrateQuest(state)
  for (let i = 0; i < 200; i++) tickCrateQuest(state, 0.05, 0, -1)
  assert.ok(state.player.y >= 14.06, "held movement cannot pass through Mara")
  assert.ok(state.player.y < 14.2, "the player should reach the NPC body")
})

test("dialogue and completion freeze movement, diagonal speed is normalized, and restart is fresh", () => {
  const straight = createCrateQuest(),
    diagonal = createCrateQuest()
  startCrateQuest(straight)
  startCrateQuest(diagonal)
  tickCrateQuest(straight, 0.05, 1, 0)
  tickCrateQuest(diagonal, 0.05, 1, -1)
  assert.ok(
    Math.abs(Math.hypot(diagonal.player.x - 14.5, diagonal.player.y - 16.5) - (straight.player.x - 14.5)) < 0.0001,
  )
  visit(straight, "mara")
  const before = JSON.stringify(straight)
  tickCrateQuest(straight, 10, 1, 1)
  assert.equal(JSON.stringify(straight), before)
  const fresh = createCrateQuest()
  assert.equal(fresh.phase, "intro")
  assert.deepEqual(fresh.records, [])
  assert.equal(fresh.courtyardTip, false)
})

test("refresh keeps the bag, Milo's clue and the exact walking position without repeating dialogue", () => {
  const game = createCrateQuest()
  assert.equal(encodeQuestCheckpoint(game), null)
  startCrateQuest(game)
  visit(game, "peak-bin")
  const before = JSON.stringify(game)
  const saved = encodeQuestCheckpoint(game)
  assert.ok(saved)
  assert.equal(JSON.stringify(game), before)
  assert.equal(saved.includes(game.dialogue!.text), false)
  const resumed = restoreQuestCheckpoint(saved)
  assert.ok(resumed)
  assert.deepEqual({ ...resumed }, { ...game, phase: "playing", dialogue: null })
  interactCrateQuest(resumed)
  assert.match(resumed.dialogue!.text, /already packed/)
  assert.deepEqual(resumed.records, ["peak"])
  closeDialogue(resumed)
  visit(resumed, "milo")
  const tipped = restoreQuestCheckpoint(encodeQuestCheckpoint(resumed))
  assert.ok(tipped?.courtyardTip)
  visit(tipped, "yard-bin")
  closeDialogue(tipped)
  visit(tipped, "warmup-bin")
  const packed = restoreQuestCheckpoint(encodeQuestCheckpoint(tipped))
  assert.ok(packed)
  assert.deepEqual(packed.records, ["peak", "closer", "warmup"])
  assert.equal(packed.phase, "playing", "a full bag still needs Mara")
  visit(packed, "mara")
  const won = restoreQuestCheckpoint(encodeQuestCheckpoint(packed))
  assert.equal(won?.phase, "complete")
  assert.deepEqual(won, packed)
})

test("a checkpoint rejects bad storage, blocked positions and invented progress", () => {
  const game = createCrateQuest()
  startCrateQuest(game)
  tickCrateQuest(game, 0.035, -1, 0)
  const raw = encodeQuestCheckpoint(game)
  assert.ok(raw)
  assert.deepEqual(restoreQuestCheckpoint(raw), game)
  const saved = JSON.parse(raw)
  const overflow = JSON.stringify({ ...saved, elapsed: "huge" }).replace('"huge"', "1e999")
  for (const invalid of [null, "", "{", "null", "[]", "true", "{}", overflow]) {
    assert.equal(restoreQuestCheckpoint(invalid), null)
  }
  for (const patch of [
    { version: 0 }, { phase: "paused" }, { phase: "complete" }, { elapsed: -1 }, { courtyardTip: 1 },
    { player: null }, { records: "peak" }, { records: ["forged"] }, { records: ["warmup", "warmup"] },
    { records: ["closer"], courtyardTip: false },
    { records: ["warmup", "peak", "closer"], courtyardTip: true, phase: "complete" },
  ]) {
    assert.equal(restoreQuestCheckpoint(JSON.stringify({ ...saved, ...patch })), null)
  }
  for (const patch of [
    { x: "14.5" }, { y: -10 }, { stride: -1 }, { facing: "sideways" }, { x: 14.5, y: 18.5 },
    { x: 14.5, y: 13.5 }, { x: 3.5, y: 4.5 }, { x: 4.5, y: 7.5 }, { x: 1.1, y: 12.5 },
  ]) {
    assert.equal(restoreQuestCheckpoint(JSON.stringify({ ...saved, player: { ...saved.player, ...patch } })), null)
  }
  assert.equal(encodeQuestCheckpoint({ ...game, elapsed: NaN }), null)
  assert.equal(encodeQuestCheckpoint({ ...game, records: ["peak", "peak"] }), null)
})

test("Needle & Thread’s clerk is distinct from Bea at B-Side and keeps the original ID", () => {
  const game = createCrateQuest()
  startCrateQuest(game)
  visit(game, "bea")
  assert.equal(game.dialogue?.speaker, "Zola · Needle & Thread")
})

for (const id of ["bea", "milo"]) {
  test(id + " points to a missing record for every bag and to Mara for a full set", () => {
    const hints = { warmup: /warm-up|soul crate/i, peak: /peak-time|after-hours/i, closer: /closer/i }
    for (let mask = 0; mask < 8; mask++) {
      const game = createCrateQuest()
      startCrateQuest(game)
      const packed = QUEST_RECORDS.filter((_, i) => mask & (1 << i)).map(r => r.id)
      game.records = [...packed]
      game.courtyardTip = packed.includes("closer")
      visit(game, id)
      assert.deepEqual(game.records, packed)
      assert.equal(game.courtyardTip, id === "milo" || packed.includes("closer"))
      const hint = game.dialogue!.text
      if (packed.length === 3) assert.match(hint, /Mara/)
      else assert.ok(QUEST_RECORDS.some(r => !packed.includes(r.id) && hints[r.id].test(hint)), hint)
      for (const record of packed) assert.doesNotMatch(hint, hints[record])
    }
  })
}
