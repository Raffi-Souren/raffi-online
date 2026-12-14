import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  formatScore,
  getScoreboard,
  normalizePlayerName,
  parseScoreQuery,
  SCOREBOARD_IDS,
  SCORE_SCHEMA_VERSION,
  validateScoreSubmission,
} from "./scoreboards"

const submission = (overrides: Record<string, unknown> = {}) => ({
  playerName: "Raf",
  gameName: "snake",
  score: 100,
  level: 1,
  ...overrides,
})

test("all ten boards have an explicit ranking direction and valid result contract", () => {
  assert.equal(SCOREBOARD_IDS.length, 10)
  for (const gameName of SCOREBOARD_IDS) {
    const board = getScoreboard(gameName)!
    assert.equal(board.order, ["borough-gp", "dockyard", "minesweeper"].includes(gameName) ? "asc" : "desc")
    assert.equal(validateScoreSubmission(submission({ gameName, score: board.maxScore })).ok, true, gameName)
  }
  for (const gameName of ["unknown", "__proto__", "toString", "constructor", "Snake", ""]) {
    assert.equal(getScoreboard(gameName), undefined)
    assert.equal(validateScoreSubmission(submission({ gameName })).ok, false)
  }
})

test("Room Hoops accepts exactly the totals reachable in ten shots", () => {
  const gameName = "room-hoops"
  let totals = new Set([0])
  for (let shot = 0; shot < 10; shot++) {
    totals = new Set(Array.from(totals).flatMap((total) => [total, total + 2, total + 3]))
  }
  for (let score = -1; score <= 31; score++) {
    assert.equal(validateScoreSubmission(submission({ gameName, score })).ok, totals.has(score), String(score))
  }
  assert.equal(validateScoreSubmission(submission({ gameName, score: 30, level: 2 })).ok, false)
  assert.equal(parseScoreQuery(new URLSearchParams({ game: gameName })).ok, true)
  assert.equal(parseScoreQuery(new URLSearchParams({ game: gameName, level: "2" })).ok, false)
  assert.equal(formatScore(gameName, 30), "30")
})

test("score migrations accept the registered boards and retain earlier readiness markers", () => {
  for (const file of ["app/api/scores/route.ts", "scripts/create_game_scores_table.sql", "scripts/add_game_stats_table.sql"]) {
    const sql = readFileSync(file, "utf8")
    const marker = "valid_game_name_scoreboards_v" + SCORE_SCHEMA_VERSION
    assert.ok(sql.includes(`conname = '${marker}' AND convalidated`), file)
    const constraint = sql.split("ADD CONSTRAINT " + marker)[1]
    const names = constraint?.match(/CHECK\s*\(game_name IN \(([^)]+)\)/)?.[1]
    assert.ok(names, file)
    assert.deepEqual(names.replace(/[\s']/g, "").split(",").sort(), [...SCOREBOARD_IDS].sort(), file)
    for (const version of [2, 3]) assert.ok(sql.includes("ADD CONSTRAINT valid_game_name_scoreboards_v" + version), file)
  }
})

test("nickname normalization accepts real names while rejecting blank or invisible submissions", () => {
  assert.equal(normalizePlayerName("  Ｒａｆ  Studio  "), "Raf Studio")
  assert.equal(normalizePlayerName("Zoë O'Neill"), "Zoë O'Neill")
  assert.equal(normalizePlayerName("ラフィ"), "ラフィ")
  assert.equal(normalizePlayerName("Raf 🎮"), "Raf 🎮")
  for (const value of [undefined, 12, {}, "", "   ", "🎮", "---", "Raf\u200b", "Raf\u0000", "a".repeat(25)]) {
    assert.equal(normalizePlayerName(value), null, String(value))
  }
})

test("scores must be finite integers inside the game's metric bounds", () => {
  for (const score of [null, "100", NaN, Infinity, -Infinity, -1, 1.5, 1_000_001, Number.MAX_SAFE_INTEGER]) {
    assert.equal(validateScoreSubmission(submission({ score })).ok, false, String(score))
  }
  assert.equal(validateScoreSubmission(submission({ score: 0 })).ok, true)
  for (const gameName of ["borough-gp", "dockyard", "minesweeper"]) {
    assert.equal(validateScoreSubmission(submission({ gameName, score: 0 })).ok, false)
    assert.equal(validateScoreSubmission(submission({ gameName, score: 1 })).ok, true)
    assert.equal(validateScoreSubmission(submission({ gameName, score: 86_400_000 })).ok, true)
    assert.equal(validateScoreSubmission(submission({ gameName, score: 86_400_001 })).ok, false)
  }
  for (const body of [null, [], "hello", 5]) assert.equal(validateScoreSubmission(body).ok, false)
})

test("levels are bounded by each game and omitted levels retain legacy level one", () => {
  const parsed = validateScoreSubmission(submission({ level: undefined, playerName: "  Raf  " }))
  assert.deepEqual(parsed, { ok: true, value: { gameName: "snake", playerName: "Raf", score: 100, level: 1 } })
  for (const level of [null, "1", 0, -1, 1.5, Infinity, 6])
    assert.equal(validateScoreSubmission(submission({ level })).ok, false)
  assert.equal(validateScoreSubmission(submission({ gameName: "brickbreaker", level: 34 })).ok, true)
  assert.equal(validateScoreSubmission(submission({ gameName: "brickbreaker", level: 35 })).ok, false)
  assert.equal(validateScoreSubmission(submission({ gameName: "signal-lost", level: 3 })).ok, true)
  assert.equal(validateScoreSubmission(submission({ gameName: "minesweeper", level: 2 })).ok, false)
})

test("leaderboard queries reject partial, oversized and unknown query values", () => {
  assert.deepEqual(parseScoreQuery(new URLSearchParams("game=snake")), {
    ok: true,
    value: { gameName: "snake", limit: 10, level: null },
  })
  assert.deepEqual(parseScoreQuery(new URLSearchParams("game=brickbreaker&limit=50&level=34")), {
    ok: true,
    value: { gameName: "brickbreaker", limit: 50, level: 34 },
  })
  for (const limit of ["", "0", "-1", "1.5", "10oops", "51", "1e1", "999999999999999999999"]) {
    assert.equal(parseScoreQuery(new URLSearchParams({ game: "snake", limit })).ok, false, limit)
  }
  for (const level of ["", "0", "-1", "1.5", "1oops", "6"]) {
    assert.equal(parseScoreQuery(new URLSearchParams({ game: "snake", level })).ok, false, level)
  }
  assert.equal(parseScoreQuery(new URLSearchParams("game=constructor")).ok, false)
  assert.equal(parseScoreQuery(new URLSearchParams()).ok, false)
})

test("race results retain milliseconds so adjacent finishes remain distinguishable", () => {
  assert.equal(formatScore("borough-gp", 62_345), "1:02.345")
  assert.equal(formatScore("borough-gp", 62_346), "1:02.346")
  assert.equal(formatScore("minesweeper", 999), "0:00.999")
  assert.equal(formatScore("dockyard", 3_600_001), "60:00.001")
  assert.equal(formatScore("signal-lost", 1234), "1,234")
  assert.equal(formatScore("snake", 0), "0")
})

test("Overtime ranks completed match points and accepts only the single match format", () => {
  assert.equal(getScoreboard("overtime")?.order, "desc")
  assert.equal(validateScoreSubmission(submission({ gameName: "overtime", score: 550 })).ok, true)
  assert.equal(validateScoreSubmission(submission({ gameName: "overtime", score: 550, level: 2 })).ok, false)
  assert.equal(validateScoreSubmission(submission({ gameName: "overtime", score: -1 })).ok, false)
})
