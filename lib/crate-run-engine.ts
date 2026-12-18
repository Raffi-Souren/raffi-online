/**
 * Crate Run — the single secret platformer level behind the desktop "?" block.
 *
 * Pure and deterministic so it can be stepped from a canvas loop or a test.
 * Units are pixels and seconds; the level is a 16px tile grid ten rows tall.
 */

import { stepDisc, throwDisc, type Disc } from "./crate-run-disc"

export const TILE = 16
export const ROWS = 10
export const VIEW_W = 256
export const VIEW_H = ROWS * TILE
export const LEVEL_COLUMNS = 164
export const LEVEL_W = LEVEL_COLUMNS * TILE

export const PLAYER_W = 10
export const PLAYER_H = 14
export const ENEMY_SIZE = 12
export const STARTING_LIVES = 3

const GRAVITY = 980
const MAX_FALL = 420
const RUN_SPEED = 105
const GROUND_ACCEL = 1500
const GROUND_TURN = 2200
const AIR_ACCEL = 650
const AIR_TURN = 1500
const AIR_BRAKE = 360
const GROUND_BRAKE = 1850
const JUMP_VELOCITY = 322
// At 60 Hz, commit the first three ticks so even a quick tap clears one stair.
const JUMP_RELEASE_SPEED = 280
const JUMP_CUT_VELOCITY = 120
const STOMP_BOUNCE = 230
const ENEMY_SPEED = 28
const COYOTE_TIME = 0.09
const JUMP_BUFFER = 0.12
const RESPAWN_GRACE = 1.2

/**
 * `#` sidewalk, `B` brick, `?` record block, `U` emptied block, `T` stoop step,
 * `S` speaker stack, `=` fire escape (one-way from below), `H` the hidden grail
 * block (only there when bumped from below), `G` the gold block it leaves.
 */
export type TileChar = "." | "#" | "B" | "?" | "U" | "T" | "S" | "=" | "H" | "G"

const SOLID = new Set<TileChar>(["#", "B", "?", "U", "T", "S", "G"])

/**
 * The holy grail sits in a hidden block behind the start: the dig begins by
 * going back. It glints as the run starts and every couple of seconds after,
 * for anyone who looks; after a run that misses it, the spot is chalked.
 */
export const GRAIL_BLOCK = { col: 0, row: 5 } as const

export interface Pickup {
  x: number
  y: number
  taken: boolean
  /** Records popped from a block float up and vanish instead of waiting. */
  popped?: number
  /** The grail, popped from its hidden block. */
  gold?: boolean
}

export interface Enemy {
  x: number
  y: number
  vx: number
  vy: number
  alive: boolean
  active: boolean
  squash: number
}

export interface Bump {
  col: number
  row: number
  t: number
}

export interface CrateRunInput {
  left: boolean
  right: boolean
  jump: boolean
  /** Signed stick strength after its own dead zone. Buttons take priority. */
  axis?: number
  toss?: boolean
}

export interface CrateRunState {
  phase: "ready" | "playing" | "cleared" | "gameover"
  grid: TileChar[][]
  player: {
    x: number
    y: number
    vx: number
    vy: number
    onGround: boolean
    facing: 1 | -1
    coyote: number
    jumpBuffer: number
    jumpHeld: boolean
    grace: number
    walk: number
  }
  hasDisc: boolean
  tossHeld: boolean
  disc: Disc | null
  enemies: Enemy[]
  pickups: Pickup[]
  bumps: Bump[]
  records: number
  totalRecords: number
  /** Found the hidden grail block. Not one of the records. */
  grail: boolean
  /** The spot is chalked: an earlier run left the grail behind. Drawing only. */
  grailHint: boolean
  stomps: number
  knocks: number
  lives: number
  checkpoint: number
  checkpointsLit: boolean[]
  cameraX: number
  /** Visible world width; narrower on phones so the camera zooms instead of the world shrinking. */
  viewW: number
  elapsed: number
  time: number
}

export const PIER_COLUMN = 102
export const CHECKPOINT_COLUMNS = [2, 44, 84, 105] as const
/** Both sleeves give the same reusable weapon. Neither is part of the shop tally. */
export const BLUE_VINYL = [{ col: 7, row: 4 }, { col: 108, row: 5 }] as const
export const GOAL_COLUMN = 156
export const SHOP_COLUMNS = { start: 151, end: 162 } as const
const PITS: Array<[number, number]> = [
  [27, 29],
  [51, 53],
  [79, 81],
  [118, 119],
]
const ENEMY_COLUMNS = [16, 24, 40, 47, 59, 66, 72, 90, 93, 115, 129, 142]

function emptyGrid(): TileChar[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: LEVEL_COLUMNS }, () => "." as TileChar))
}

function column(grid: TileChar[][], col: number, fromRow: number, toRow: number, tile: TileChar) {
  for (let row = fromRow; row <= toRow; row++) grid[row][col] = tile
}

function row(grid: TileChar[][], r: number, fromCol: number, toCol: number, tile: TileChar) {
  for (let col = fromCol; col <= toCol; col++) grid[r][col] = tile
}

/** Builds the level fresh each run so emptied blocks reset on replay. */
export function buildCrateRunLevel() {
  const grid = emptyGrid()
  row(grid, 8, 0, LEVEL_COLUMNS - 1, "#")
  row(grid, 9, 0, LEVEL_COLUMNS - 1, "#")
  for (const [from, to] of PITS) {
    column(grid, from, 8, 9, ".")
    for (let col = from; col <= to; col++) column(grid, col, 8, 9, ".")
  }

  const pickups: Pickup[] = []
  const record = (col: number, r: number) => pickups.push({ x: col * TILE + 3, y: r * TILE + 3, taken: false })

  // Opening block: one alone, then a brick run with a high bonus above it.
  grid[5][7] = "?"
  grid[5][10] = "B"
  grid[5][11] = "?"
  grid[5][12] = "B"
  grid[5][13] = "?"
  grid[5][14] = "B"
  grid[2][12] = "?"
  grid[GRAIL_BLOCK.row][GRAIL_BLOCK.col] = "H"

  // A brownstone stoop to climb and leap from.
  column(grid, 18, 7, 7, "T")
  column(grid, 19, 6, 7, "T")
  column(grid, 20, 5, 7, "T")
  column(grid, 21, 5, 7, "T")

  record(28, 6)
  record(29, 5)

  // Fire escapes over the first block, records on the top landing.
  row(grid, 5, 32, 37, "=")
  row(grid, 3, 35, 39, "=")
  record(36, 2)
  record(37, 2)
  record(38, 2)

  // Brick shelf with two record blocks under the checkpoint streetlight.
  row(grid, 5, 42, 48, "B")
  grid[5][44] = "?"
  grid[5][46] = "?"
  record(43, 3)
  record(45, 3)
  record(47, 3)

  record(52, 5)

  // Speaker stacks stand in for pipes.
  column(grid, 57, 6, 7, "S")
  column(grid, 63, 5, 7, "S")
  column(grid, 69, 6, 7, "S")
  record(63, 3)
  record(75, 6)

  // A low fire escape bridges the widest pit.
  row(grid, 6, 79, 81, "=")
  record(80, 4)

  grid[5][86] = "?"
  grid[5][87] = "B"
  grid[5][88] = "?"
  record(89, 3)
  record(90, 2)
  record(91, 3)

  // The last stoop opens onto the East River.
  column(grid, 97, 7, 7, "T")
  column(grid, 98, 6, 7, "T")
  column(grid, 99, 5, 7, "T")
  column(grid, 100, 4, 7, "T")
  column(grid, 101, 4, 7, "T")

  // Pier 6. Take the upper gangways for the record trail or run the
  // boardwalk and hop the ferry slip. Both routes meet at the record shop.
  row(grid, 6, 102, 103, "=") // Step back up the stoop for missed records.
  row(grid, 6, 106, 110, "=")
  row(grid, 4, 112, 116, "=")
  row(grid, 7, 117, 120, "=")
  row(grid, 4, 119, 123, "=")
  row(grid, 6, 125, 128, "=")
  row(grid, 4, 130, 134, "=")
  row(grid, 5, 137, 141, "=")
  grid[7][132] = "S"
  grid[5][145] = "?"
  record(114, 3)
  record(117, 2)
  record(118, 2)
  record(121, 3)
  record(126, 5)
  record(132, 3)
  record(139, 4)
  record(144, 3)

  const enemies: Enemy[] = ENEMY_COLUMNS.map((col) => ({
    x: col * TILE + 2,
    y: 8 * TILE - ENEMY_SIZE,
    vx: -ENEMY_SPEED,
    vy: 0,
    alive: true,
    active: false,
    squash: 0,
  }))

  const blockRecords = grid.flat().filter((tile) => tile === "?").length
  return { grid, pickups, enemies, totalRecords: pickups.length + blockRecords }
}

export function createCrateRun(): CrateRunState {
  const { grid, pickups, enemies, totalRecords } = buildCrateRunLevel()
  return {
    phase: "ready",
    grid,
    player: {
      x: CHECKPOINT_COLUMNS[0] * TILE,
      y: 8 * TILE - PLAYER_H,
      vx: 0,
      vy: 0,
      onGround: true,
      facing: 1,
      coyote: 0,
      jumpBuffer: 0,
      jumpHeld: false,
      grace: 0,
      walk: 0,
    },
    enemies,
    pickups,
    bumps: [],
    hasDisc: false,
    tossHeld: false,
    disc: null,
    records: 0,
    totalRecords,
    grail: false,
    grailHint: false,
    stomps: 0,
    knocks: 0,
    lives: STARTING_LIVES,
    checkpoint: 0,
    checkpointsLit: CHECKPOINT_COLUMNS.map((_, index) => index === 0),
    cameraX: 0,
    viewW: VIEW_W,
    elapsed: 0,
    time: 0,
  }
}

export function startCrateRun(state: CrateRunState) {
  if (state.phase === "ready") state.phase = "playing"
}

export function tileAt(state: CrateRunState, col: number, r: number): TileChar {
  if (col < 0 || col >= LEVEL_COLUMNS) return "#"
  if (r < 0 || r >= ROWS) return "."
  return state.grid[r][col]
}

const isSolid = (tile: TileChar) => SOLID.has(tile)

function overlaps(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by
}

function loseLife(state: CrateRunState) {
  state.disc = null
  state.knocks += 1
  state.lives -= 1
  if (state.lives === 0) {
    state.phase = "gameover"
    return
  }
  const player = state.player
  player.x = CHECKPOINT_COLUMNS[state.checkpoint] * TILE
  player.y = 8 * TILE - PLAYER_H
  player.vx = 0
  player.vy = 0
  player.onGround = true
  player.jumpBuffer = 0
  player.walk = 0
  player.grace = RESPAWN_GRACE
}

function bumpBlock(state: CrateRunState, col: number, r: number) {
  const tile = tileAt(state, col, r)
  if (tile !== "?" && tile !== "B" && tile !== "H") return
  state.bumps.push({ col, row: r, t: 0 })
  if (tile === "H") {
    state.grid[r][col] = "G"
    state.grail = true
    state.pickups.push({ x: col * TILE + 3, y: (r - 1) * TILE + 3, taken: true, popped: 0, gold: true })
  }
  if (tile === "?") {
    state.grid[r][col] = "U"
    state.records += 1
    state.pickups.push({ x: col * TILE + 3, y: (r - 1) * TILE + 3, taken: true, popped: 0 })
  }
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue
    const onTop = Math.abs(enemy.y + ENEMY_SIZE - r * TILE) < 2
    if (onTop && overlaps(enemy.x, enemy.y, ENEMY_SIZE, ENEMY_SIZE, col * TILE, enemy.y, TILE, ENEMY_SIZE)) {
      enemy.alive = false
      enemy.squash = 0.45
      state.stomps += 1
    }
  }
}

function movePlayer(state: CrateRunState, dt: number) {
  const player = state.player

  player.x += player.vx * dt
  if (player.x < 0) {
    player.x = 0
    player.vx = 0
  }
  const top = Math.floor(player.y / TILE)
  const bottom = Math.floor((player.y + PLAYER_H - 0.01) / TILE)
  if (player.vx > 0) {
    const col = Math.floor((player.x + PLAYER_W) / TILE)
    for (let r = top; r <= bottom; r++) {
      if (isSolid(tileAt(state, col, r))) {
        player.x = col * TILE - PLAYER_W
        player.vx = 0
        break
      }
    }
  } else if (player.vx < 0) {
    const col = Math.floor(player.x / TILE)
    for (let r = top; r <= bottom; r++) {
      if (isSolid(tileAt(state, col, r))) {
        player.x = (col + 1) * TILE
        player.vx = 0
        break
      }
    }
  }

  const previousBottom = player.y + PLAYER_H
  player.y += player.vy * dt
  const left = Math.floor(player.x / TILE)
  const right = Math.floor((player.x + PLAYER_W - 0.01) / TILE)
  player.onGround = false

  if (player.vy > 0) {
    const r = Math.floor((player.y + PLAYER_H) / TILE)
    for (let col = left; col <= right; col++) {
      const tile = tileAt(state, col, r)
      const oneWayLanding = tile === "=" && previousBottom <= r * TILE + 0.5
      if (isSolid(tile) || oneWayLanding) {
        player.y = r * TILE - PLAYER_H
        player.vy = 0
        player.onGround = true
        break
      }
    }
  } else if (player.vy < 0) {
    const r = Math.floor(player.y / TILE)
    // Bump the block nearest the player's centre, like the classics.
    const centre = Math.floor((player.x + PLAYER_W / 2) / TILE)
    // The hidden grail block is only there when hit from below.
    const hits = [centre, left, right].filter((col) => isSolid(tileAt(state, col, r)) || tileAt(state, col, r) === "H")
    if (hits.length) {
      player.y = (r + 1) * TILE
      player.vy = 0
      bumpBlock(state, hits[0], r)
    }
  }
}

function moveEnemy(state: CrateRunState, enemy: Enemy, dt: number) {
  enemy.vy = Math.min(MAX_FALL, enemy.vy + GRAVITY * dt)
  enemy.x += enemy.vx * dt
  const midRow = Math.floor((enemy.y + ENEMY_SIZE / 2) / TILE)
  const frontCol = Math.floor((enemy.vx > 0 ? enemy.x + ENEMY_SIZE : enemy.x) / TILE)
  if (isSolid(tileAt(state, frontCol, midRow))) {
    enemy.x = enemy.vx > 0 ? frontCol * TILE - ENEMY_SIZE : (frontCol + 1) * TILE
    enemy.vx *= -1
  }

  enemy.y += enemy.vy * dt
  const footRow = Math.floor((enemy.y + ENEMY_SIZE) / TILE)
  const leftCol = Math.floor(enemy.x / TILE)
  const rightCol = Math.floor((enemy.x + ENEMY_SIZE - 0.01) / TILE)
  let grounded = false
  for (let col = leftCol; col <= rightCol; col++) {
    const tile = tileAt(state, col, footRow)
    if (isSolid(tile) || tile === "=") {
      enemy.y = footRow * TILE - ENEMY_SIZE
      enemy.vy = 0
      grounded = true
      break
    }
  }

  // Patrol their stretch of sidewalk rather than walking into the pits.
  if (grounded) {
    const aheadCol = Math.floor((enemy.vx > 0 ? enemy.x + ENEMY_SIZE + 1 : enemy.x - 1) / TILE)
    const below = tileAt(state, aheadCol, footRow)
    if (!isSolid(below) && below !== "=") enemy.vx *= -1
  }
}

export function stepCrateRun(state: CrateRunState, input: CrateRunInput, dt: number) {
  state.time += dt
  for (const bump of state.bumps) bump.t += dt
  state.bumps = state.bumps.filter((bump) => bump.t < 0.22)
  for (const pickup of state.pickups) if (pickup.popped !== undefined) pickup.popped += dt
  for (const enemy of state.enemies) if (!enemy.alive && enemy.squash > 0) enemy.squash -= dt
  if (state.phase !== "playing") return

  state.elapsed += dt
  const player = state.player
  player.grace = Math.max(0, player.grace - dt)

  // Chase a target speed so a light tilt can line up a block. Reversing
  // bites faster than coasting, including while steering across a gap.
  const stick = Math.max(-1, Math.min(1, input.axis ?? 0))
  const axis = input.left || input.right ? Number(input.right) - Number(input.left) : stick
  const targetSpeed = axis * RUN_SPEED
  const reversing = player.vx * targetSpeed < 0
  const groundRate = !axis ? GROUND_BRAKE : reversing ? GROUND_TURN : GROUND_ACCEL
  const airRate = !axis ? AIR_BRAKE : reversing ? AIR_TURN : AIR_ACCEL
  const change = (player.onGround ? groundRate : airRate) * dt
  player.vx += Math.max(-change, Math.min(change, targetSpeed - player.vx))
  if (axis !== 0) player.facing = axis > 0 ? 1 : -1

  if (input.jump && !player.jumpHeld) player.jumpBuffer = JUMP_BUFFER
  else player.jumpBuffer = Math.max(0, player.jumpBuffer - dt)
  player.coyote = player.onGround ? COYOTE_TIME : Math.max(0, player.coyote - dt)
  if (player.jumpBuffer > 0 && player.coyote > 0) {
    player.vy = -JUMP_VELOCITY
    player.jumpBuffer = 0
    player.coyote = 0
    player.onGround = false
  } else if (!input.jump && player.vy >= -JUMP_RELEASE_SPEED && player.vy < -JUMP_CUT_VELOCITY) {
    player.vy = -JUMP_CUT_VELOCITY
  }
  player.jumpHeld = input.jump

  player.vy = Math.min(MAX_FALL, player.vy + GRAVITY * dt)
  movePlayer(state, dt)
  player.walk = player.onGround && Math.abs(player.vx) > 8 ? player.walk + dt * Math.abs(player.vx) : 0

  if (player.y > VIEW_H + 24) {
    loseLife(state)
    return
  }

  for (const pickup of state.pickups) {
    if (!pickup.taken && overlaps(player.x, player.y, PLAYER_W, PLAYER_H, pickup.x, pickup.y, 10, 10)) {
      pickup.taken = true
      state.records += 1
    }
  }

  if (!state.hasDisc) {
    state.hasDisc = BLUE_VINYL.some(({ col, row }) =>
      overlaps(player.x, player.y, PLAYER_W, PLAYER_H, col * TILE + 2, row * TILE + 2, 12, 12))
  }
  const handX = player.x + PLAYER_W / 2
  const handY = player.y + 9
  if (state.hasDisc && input.toss && !state.tossHeld && !state.disc) {
    state.disc = throwDisc(handX, handY, player.facing)
  }
  state.tossHeld = !!input.toss
  if (state.disc) {
    const solidAt = (x: number, y: number) => isSolid(tileAt(state, Math.floor(x / TILE), Math.floor(y / TILE)))
    const caught = stepDisc(state.disc, dt, handX, handY, solidAt, state.enemies, state.cameraX, state.cameraX + state.viewW)
    if (caught) state.disc = null
  }

  // Trigger patrols at a fixed world distance. A zoomed phone camera used to
  // delay patrols and turn a clean desktop jump into a collision.
  const patrolEdge = Math.max(VIEW_W, handX + VIEW_W * 0.58) + 24
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue
    if (!enemy.active && enemy.x < patrolEdge) enemy.active = true
    if (!enemy.active) continue
    moveEnemy(state, enemy, dt)
    if (!overlaps(player.x, player.y, PLAYER_W, PLAYER_H, enemy.x, enemy.y, ENEMY_SIZE, ENEMY_SIZE)) continue
    const falling = player.vy > 0 && player.y + PLAYER_H - enemy.y < 8
    if (falling) {
      enemy.alive = false
      enemy.squash = 0.45
      player.vy = input.jump ? -JUMP_VELOCITY * 0.95 : -STOMP_BOUNCE
      state.stomps += 1
    } else if (player.grace <= 0) {
      loseLife(state)
      return
    }
  }

  CHECKPOINT_COLUMNS.forEach((col, index) => {
    if (index > state.checkpoint && player.x >= col * TILE) {
      state.checkpoint = index
      state.checkpointsLit[index] = true
    }
  })

  const target = player.x + PLAYER_W / 2 - state.viewW * 0.42
  state.cameraX = Math.max(0, Math.min(LEVEL_W - state.viewW, target))

  if (player.onGround && player.x + PLAYER_W >= GOAL_COLUMN * TILE + 2) {
    state.disc = null
    state.phase = "cleared"
    player.vx = 0
  }
}

/** What the shop's receipt prints when the level is cleared. */
export interface DigReport {
  records: number
  total: number
  stomps: number
  knocks: number
  seconds: number
  grail: boolean
  /** Ran straight to the back room. */
  skipped: boolean
}

export function digReport(state: CrateRunState): DigReport {
  return { records: state.records, total: state.totalRecords, stomps: state.stomps, knocks: state.knocks, seconds: Math.floor(state.elapsed), grail: state.grail, skipped: false }
}

export const SKIPPED_REPORT: DigReport = { records: 0, total: 0, stomps: 0, knocks: 0, seconds: 0, grail: false, skipped: true }

export type DigRankId = "window-shopper" | "weekend-digger" | "crate-rat" | "selector" | "head-digger"

/** The rank on the receipt, and what the shopkeeper says about it. */
export function digRank(report: DigReport): { id: DigRankId; title: string; line: string } {
  if (report.skipped) return { id: "window-shopper", title: "Window shopper", line: "Straight to the back room? Bold. Next time, dig on the way." }
  const share = report.total ? report.records / report.total : 0
  if (share === 1 && report.knocks === 0) return { id: "head-digger", title: "Head digger", line: "Every record on the block, and not a scratch on you. You could work here." }
  if (share >= 0.75) return { id: "selector", title: "Selector", line: "You’ve got ears. Most people walk right past half of those." }
  if (share >= 0.4) return { id: "crate-rat", title: "Crate rat", line: "Dusty fingers. That’s how you know." }
  return { id: "weekend-digger", title: "Weekend digger", line: "A few good ones. The rest hide in the blocks." }
}

/** Crate depth grows with what you found on the way: 5 sleeves plus one per 2 records. */
export function crateSizeFor(records: number) {
  return Math.min(12, 5 + Math.floor(records / 2))
}
