import { test } from "node:test"
import assert from "node:assert/strict"
import { stepDisc, throwDisc } from "./crate-run-disc"
import {
  BLUE_VINYL,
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

test("a light stick tilt walks and digital controls take priority, brake and turn promptly", () => {
  const state = createCrateRun()
  startCrateRun(state)
  const player = state.player
  for (let i = 0; i < 8; i++) stepCrateRun(state, { ...idle, axis: 0.25 }, DT)
  const walk = player.vx
  assert.ok(walk > 0 && walk < 35)
  for (let i = 0; i < 5; i++) stepCrateRun(state, { ...idle, axis: -1, right: true }, DT)
  assert.equal(player.vx, walk * 4)
  const turn = player.x
  for (let i = 0; i < 3; i++) stepCrateRun(state, { ...idle, left: true }, DT)
  assert.ok(player.vx < 0 && player.x - turn < 2)
  assert.equal(player.facing, -1)
  for (let i = 0; i < 5; i++) stepCrateRun(state, { ...idle, axis: -1 }, DT)
  assert.equal(player.vx, -walk * 4)
  const stop = player.x
  for (let i = 0; i < 4; i++) stepCrateRun(state, idle, DT)
  assert.equal(player.vx, 0)
  assert.ok(stop - player.x < 2.5)
})

test("releasing in the air brakes within a tile and steering back reverses within five ticks", () => {
  for (const reverse of [true, false]) {
    const state = createCrateRun()
    startCrateRun(state)
    for (let i = 0; i < 6; i++) stepCrateRun(state, { ...idle, right: true, jump: i === 5 }, DT)
    const launchX = state.player.x
    for (let i = 0; i < (reverse ? 5 : 18); i++) stepCrateRun(state, { ...idle, jump: true, left: reverse }, DT)
    assert.equal(state.player.onGround, false)
    if (reverse) assert.ok(state.player.vx < 0 && state.player.x - launchX < 3)
    else assert.ok(state.player.vx === 0 && state.player.x - launchX < TILE)
  }
})

test("even a released buffer clears one stair, longer holds still clear two and three", () => {
  function height(heldTicks: number, buffered = false) {
    const state = createCrateRun()
    startCrateRun(state)
    const ground = state.player.y
    if (buffered) Object.assign(state.player, { y: ground - 3, vy: 200, onGround: false })
    let peak = 0
    for (let i = 0; i < 60; i++) {
      stepCrateRun(state, { ...idle, jump: i < heldTicks }, DT)
      peak = Math.max(peak, ground - state.player.y)
    }
    assert.equal(state.player.onGround, true)
    return peak
  }
  const tap = height(1)
  assert.equal(height(1, true), tap)
  assert.ok(tap > TILE && tap < 2 * TILE)
  const medium = height(7)
  assert.ok(medium > 2 * TILE && medium < 3 * TILE)
  assert.ok(height(60) > 3 * TILE)
})

test("the phone route still carries the grail to the shop", () => {
  const state = createCrateRun()
  state.viewW = 192
  startCrateRun(state)
  for (let frame = 0; frame < 50; frame++) stepCrateRun(state, { ...idle, axis: -1 }, DT)
  for (let frame = 0; frame < 40; frame++) stepCrateRun(state, { ...idle, jump: frame < 20 }, DT)
  for (let frame = 0; frame < 60 * 90 && state.phase === "playing"; frame++) {
    stepCrateRun(state, { ...idle, axis: 1, jump: frame % 39 < 14 }, DT)
  }
  assert.equal(state.phase, "cleared")
  assert.equal(state.grail, true)
})

const noWall = () => false
const cd = (x: number) => ({ x, y: 114, alive: true, active: true, squash: 0 })

test("a thrown pressing flies four tiles in either direction and comes home at different frame rates", () => {
  for (const direction of [-1, 1] as const) {
    for (const hz of [30, 60, 120]) {
      const disc = throwDisc(96, 120, direction)
      let reach = 0
      let frames = 0
      while (frames++ < hz && !stepDisc(disc, 1 / hz, 96, 120, noWall, [])) {
        reach = Math.max(reach, (disc.x - 96) * direction)
      }
      assert.ok(Math.abs(reach - 64) < 0.01)
      assert.ok(disc.returning && frames < hz / 2)
    }
  }
})

test("a wall turns the vinyl before it can hit a CD behind the wall", () => {
  const disc = throwDisc(10, 120, 1)
  const enemies = [cd(21), cd(48)]
  for (let i = 0; i < 20 && !stepDisc(disc, DT, 10, 120, (x) => x >= 32 && x < 48, enemies); i++) {
    assert.ok(disc.x <= 28)
  }
  assert.equal(enemies[0].squash, 0.45)
  assert.equal(enemies[1].alive, true)
})

test("the return follows the runner through terrain and hits only visible, active CDs", () => {
  const disc = throwDisc(16, 120, 1)
  const enemies = [cd(54), { ...cd(32), active: false }, cd(26)]
  stepDisc(disc, 0.28, 16, 120, noWall, [])
  assert.ok(disc.returning)
  assert.equal(stepDisc(disc, 0.3, 10, 118, () => true, enemies, 40, 100), true)
  assert.deepEqual(enemies.map((target) => target.alive), [false, true, true])
})

test("find either blue pressing without spending a shop record, then tap to throw once per catch", () => {
  for (const { col, row } of BLUE_VINYL) {
    const state = createCrateRun()
    startCrateRun(state)
    const toss = { ...idle, toss: true }
    stepCrateRun(state, toss, DT)
    assert.equal(state.hasDisc, false)
    assert.equal(state.disc, null)
    Object.assign(state.player, { x: col * TILE + 3, y: (row + 1) * TILE - PLAYER_H })
    stepCrateRun(state, idle, DT)
    assert.ok(state.hasDisc)
    assert.equal(state.records, 0)
    stepCrateRun(state, toss, DT)
    assert.ok(state.disc)
    for (let i = 0; i < 60; i++) stepCrateRun(state, toss, DT)
    assert.equal(state.disc, null, "holding throw cannot fire again after the catch")
    stepCrateRun(state, idle, DT)
    stepCrateRun(state, toss, DT)
    assert.ok(state.disc)
    assert.equal(state.stomps, 0)
  }
})

test("the pier checkpoint keeps a found pressing, resets its flight and a fresh run starts empty", () => {
  const state = createCrateRun()
  startCrateRun(state)
  state.hasDisc = true
  const checkpoint = CHECKPOINT_COLUMNS.at(-1)!
  state.player.x = checkpoint * TILE
  stepCrateRun(state, { ...idle, toss: true }, DT)
  assert.ok(state.disc)
  state.player.y = 200
  stepCrateRun(state, idle, DT)
  assert.equal(state.player.x, checkpoint * TILE)
  assert.equal(state.lives, 2)
  assert.ok(state.hasDisc)
  assert.equal(state.disc, null)
  assert.equal(createCrateRun().hasDisc, false)
})

test("the same inputs clear the waterfront at either zoom, with or without the vinyl", () => {
  for (const throws of [true, false]) {
    const reports = [192, 256].map((width) => {
      const state = createCrateRun()
      state.viewW = width
      startCrateRun(state)
      for (let i = 0; i < 60 * 60 && state.phase === "playing"; i++) {
        stepCrateRun(state, { right: true, left: false, jump: i % 39 < 14, toss: throws && i % 25 === 0 }, DT)
      }
      assert.equal(state.phase, "cleared")
      assert.equal(state.checkpoint, CHECKPOINT_COLUMNS.length - 1)
      assert.ok(state.hasDisc)
      assert.equal(state.disc, null)
      if (throws) assert.equal(state.knocks, 0)
      return digReport(state)
    })
    assert.deepEqual(reports[0], reports[1])
  }
})

test("the pier step lets the runner return over the tall stoop for missed records", () => {
  const state = createCrateRun()
  startCrateRun(state)
  state.player.x = 103 * TILE
  for (let i = 0; i < 45; i++) stepCrateRun(state, { ...idle, jump: i < 20 }, DT)
  assert.equal(state.player.y + PLAYER_H, 6 * TILE)
  for (let i = 0; i < 35; i++) stepCrateRun(state, { ...idle, jump: i < 20, left: i < 23 }, DT)
  assert.equal(state.player.onGround, true)
  assert.ok(state.player.x < 102 * TILE)
  assert.equal(state.player.y + PLAYER_H, 4 * TILE)
})
