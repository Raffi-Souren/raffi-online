import { test } from "node:test"
import assert from "node:assert/strict"
import {
  CHECKPOINT_COLUMNS,
  GOAL_COLUMN,
  GRAIL_BLOCK,
  PLAYER_H,
  SKIPPED_REPORT,
  TILE,
  crateSizeFor,
  createCrateRun,
  digRank,
  digReport,
  startCrateRun,
  stepCrateRun,
  tileAt,
  type CrateRunInput,
  type DigReport,
} from "./crate-run-engine"

const DT = 1 / 60
const idle: CrateRunInput = { left: false, right: false, jump: false }

test("waits on the ready card until started", () => {
  const state = createCrateRun()
  stepCrateRun(state, { ...idle, right: true }, DT)
  assert.equal(state.phase, "ready")
  assert.equal(state.player.x, CHECKPOINT_COLUMNS[0] * TILE)
})

test("jumping into a record block empties it and counts the record", () => {
  const state = createCrateRun()
  startCrateRun(state)
  state.player.x = 7 * TILE + 3
  for (let frame = 0; frame < 40; frame++) stepCrateRun(state, { ...idle, jump: frame < 20 }, DT)
  assert.equal(tileAt(state, 7, 5), "U")
  assert.equal(state.records, 1)
})

test("stomping a scratched CD defeats it and bounces the player", () => {
  const state = createCrateRun()
  startCrateRun(state)
  const enemy = state.enemies[0]
  enemy.active = true
  state.player.x = enemy.x + 1
  state.player.y = enemy.y - PLAYER_H - 2
  state.player.vy = 120
  state.player.onGround = false
  stepCrateRun(state, idle, DT)
  assert.equal(enemy.alive, false)
  assert.ok(state.player.vy < 0)
  assert.equal(state.stomps, 1)
})

test("falling into a pit respawns at the last checkpoint", () => {
  const state = createCrateRun()
  startCrateRun(state)
  state.player.x = 28 * TILE + 3
  state.player.y = 8 * TILE
  state.player.onGround = false
  for (let frame = 0; frame < 60; frame++) stepCrateRun(state, idle, DT)
  assert.equal(state.knocks, 1)
  assert.equal(state.player.x, CHECKPOINT_COLUMNS[0] * TILE)
})

test("a scripted run reaches the crate at Raf's Records", () => {
  const state = createCrateRun()
  startCrateRun(state)
  // Hold right and take a short running jump every 39 frames.
  for (let frame = 0; frame < 60 * 90 && state.phase === "playing"; frame++) {
    const hop = frame % 39 < 14
    stepCrateRun(state, { left: false, right: true, jump: hop }, DT)
  }
  assert.equal(state.phase, "cleared")
  assert.ok(state.player.x + 10 >= GOAL_COLUMN * TILE)
})

test("a third knock ends the dig and a retry starts with all three lives", () => {
  const state = createCrateRun()
  startCrateRun(state)
  for (const left of [2, 1, 0]) {
    state.player.y = 300
    stepCrateRun(state, idle, DT)
    assert.equal(state.lives, left)
    assert.equal(state.phase, left ? "playing" : "gameover")
  }
  state.player.x = GOAL_COLUMN * TILE
  startCrateRun(state)
  stepCrateRun(state, idle, DT)
  assert.equal(state.phase, "gameover")
  const retry = createCrateRun()
  assert.equal(retry.lives, 3)
  assert.equal(retry.grail, false)
})

test("crate depth rewards digging on the way", () => {
  assert.equal(crateSizeFor(0), 5)
  assert.equal(crateSizeFor(7), 8)
  assert.equal(crateSizeFor(40), 12)
})

test("the grail hides behind the start, and only a jump from below finds it", () => {
  const state = createCrateRun()
  assert.ok(GRAIL_BLOCK.col < CHECKPOINT_COLUMNS[0], "the dig starts by going back")
  assert.equal(tileAt(state, GRAIL_BLOCK.col, GRAIL_BLOCK.row), "H")
  const blocks = state.grid.flat().filter((tile) => tile === "?").length
  assert.equal(state.totalRecords, state.pickups.length + blocks, "the grail isn't one of the records")
  startCrateRun(state)
  // Walking under it, nothing: it isn't there yet.
  for (let frame = 0; frame < 60; frame++) stepCrateRun(state, { ...idle, left: true }, DT)
  assert.equal(state.player.x, 0)
  assert.equal(state.grail, false)
  for (let frame = 0; frame < 40; frame++) stepCrateRun(state, { ...idle, jump: frame < 20 }, DT)
  assert.equal(state.grail, true)
  assert.equal(tileAt(state, GRAIL_BLOCK.col, GRAIL_BLOCK.row), "G")
  assert.equal(state.records, 0)
  assert.ok(state.pickups.some((pickup) => pickup.gold), "a gold record pops out")
  // The gold block is solid now: you can stand on it.
  const again = state.grail
  for (let frame = 0; frame < 40; frame++) stepCrateRun(state, { ...idle, jump: frame < 20 }, DT)
  assert.equal(again, state.grail)
})

test("a run that goes back first carries the grail to the shop", () => {
  const state = createCrateRun()
  startCrateRun(state)
  for (let frame = 0; frame < 50; frame++) stepCrateRun(state, { ...idle, left: true }, DT)
  for (let frame = 0; frame < 40; frame++) stepCrateRun(state, { ...idle, jump: frame < 20 }, DT)
  for (let frame = 0; frame < 60 * 90 && state.phase === "playing"; frame++) {
    stepCrateRun(state, { left: false, right: true, jump: frame % 39 < 14 }, DT)
  }
  assert.equal(state.phase, "cleared")
  const report = digReport(state)
  assert.equal(report.grail, true)
  assert.equal(report.skipped, false)
  assert.equal(report.total, state.totalRecords)
})

test("the receipt ranks the dig, and the skip is a window shopper", () => {
  const dig = (records: number, knocks = 0): DigReport => ({ records, total: 20, stomps: 0, knocks, seconds: 60, grail: false, skipped: false })
  assert.equal(digRank(SKIPPED_REPORT).id, "window-shopper")
  assert.equal(digRank(dig(2)).id, "weekend-digger")
  assert.equal(digRank(dig(8)).id, "crate-rat")
  assert.equal(digRank(dig(15)).id, "selector")
  assert.equal(digRank(dig(20, 1)).id, "selector", "a knock costs the top rank")
  assert.equal(digRank(dig(20)).id, "head-digger")
  for (const report of [SKIPPED_REPORT, dig(0), dig(20)]) assert.ok(digRank(report).line.length <= 90)
})
