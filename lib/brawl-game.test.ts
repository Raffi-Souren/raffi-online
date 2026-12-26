import { test } from "node:test"
import assert from "node:assert/strict"
import { ARENA_END, createBrawl, stepBrawl, type BrawlInput } from "./brawl-game"

const idle: BrawlInput = { x: 0, y: 0, attack: false, jump: false, dodge: false }
function advance(game: ReturnType<typeof createBrawl>, input: BrawlInput, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) stepBrawl(game, input, 1 / 60)
}

test("all five blocks and both bosses can be beaten using normal combat inputs", () => {
  const game = createBrawl()
  game.status = "playing"
  for (let i = 0; i < 60 * 180 && game.status === "playing"; i++) {
    const target = [...game.enemies].sort((a, b) => Math.abs(a.x - game.player.x) - Math.abs(b.x - game.player.x))[0]
    const dx = target ? target.x - game.player.x : 200
    const dy = target ? target.y - game.player.y : 0
    stepBrawl(
      game,
      {
        x: Math.abs(dx) > 58 || Math.sign(dx) !== game.player.facing ? Math.sign(dx) : 0,
        y: Math.abs(dy) > 5 ? Math.sign(dy) : 0,
        attack: Boolean(target),
        jump: Boolean(target),
        dodge: false,
      },
      1 / 60,
    )
  }
  assert.equal(game.status, "won")
  assert.equal(game.wave, 4)
  assert.equal(game.enemies.length, 0)
  assert.ok(game.player.health > 0)
  assert.ok(game.player.x >= ARENA_END - 90)
  assert.ok(game.score >= 2200)
})

test("enemy attacks telegraph before dealing damage", () => {
  const game = createBrawl()
  game.status = "playing"
  game.enemies = [game.enemies[0]]
  Object.assign(game.enemies[0], { x: game.player.x + 40, y: game.player.y, cooldown: 0 })
  stepBrawl(game, idle, 1 / 60)
  assert.ok(game.enemies[0].windup > 0.6)
  assert.equal(game.player.health, 100)
  advance(game, idle, 0.5)
  assert.equal(game.player.health, 100)
  advance(game, idle, 0.2)
  assert.equal(game.player.health, 91)
})

test("jumping or dodging avoids a telegraphed strike", () => {
  for (const action of ["jump", "dodge"] as const) {
    const game = createBrawl()
    game.status = "playing"
    game.enemies = [game.enemies[0]]
    Object.assign(game.enemies[0], { x: game.player.x + 40, y: game.player.y, cooldown: 0, windup: 0.1 })
    advance(game, { ...idle, [action]: true }, 0.2)
    assert.equal(game.player.health, 100, `${action} should avoid damage`)
  }
})

test("attacks respect facing, lane, range and cooldown", () => {
  const game = createBrawl()
  game.status = "playing"
  game.enemies = [game.enemies[0]]
  const enemy = game.enemies[0]
  Object.assign(enemy, { x: game.player.x - 50, y: game.player.y, cooldown: 10 })
  stepBrawl(game, { ...idle, attack: true }, 1 / 60)
  assert.equal(enemy.health, 52)
  game.attackCooldown = 0
  game.player.facing = -1
  stepBrawl(game, { ...idle, attack: true }, 1 / 60)
  assert.equal(enemy.health, 32)
  stepBrawl(game, { ...idle, attack: true }, 1 / 60)
  assert.equal(enemy.health, 32)
  game.attackCooldown = 0
  enemy.y = game.player.y - 60
  stepBrawl(game, { ...idle, attack: true }, 1 / 60)
  assert.equal(enemy.health, 32)
})

test("enemy gates prevent skipping blocks and pause freezes the whole encounter", () => {
  const game = createBrawl()
  game.status = "playing"
  game.player.x = 919
  advance(game, { ...idle, x: 1 }, 1)
  assert.ok(game.player.x <= 920)
  assert.equal(game.wave, 0)
  game.status = "paused"
  const before = JSON.stringify(game)
  advance(game, { ...idle, attack: true, x: 1 }, 20)
  assert.equal(JSON.stringify(game), before)
})

test("defeat is reachable, freezes the game, and a fresh run resets all state", () => {
  const game = createBrawl()
  game.status = "playing"
  advance(game, idle, 70)
  assert.equal(game.status, "lost")
  assert.equal(game.player.health, 0)
  const time = game.elapsed
  advance(game, { ...idle, attack: true }, 2)
  assert.equal(game.elapsed, time)
  const fresh = createBrawl()
  assert.equal(fresh.player.health, 100)
  assert.equal(fresh.score, 0)
  assert.equal(fresh.wave, 0)
})

test("record crates require an in-range punch and reward discovery only once", () => {
  const game = createBrawl()
  game.status = "playing"
  game.enemies = []
  const secret = game.secrets[0]
  Object.assign(game.player, { x: secret.x - 30, y: secret.y, health: 40 })
  stepBrawl(game, idle, 1 / 60)
  assert.equal(secret.found, false)
  stepBrawl(game, { ...idle, attack: true }, 1 / 60)
  assert.equal(secret.found, true)
  assert.equal(game.player.health, 65)
  assert.equal(game.score, 300)
  advance(game, { ...idle, attack: true }, 2)
  assert.equal(game.score, 300)
  assert.equal(
    createBrawl().secrets.some((item) => item.found),
    false,
  )
})

test("the five crews field distinct fighters and two one-off headliners", () => {
  const game = createBrawl()
  game.status = "playing"
  const cast = new Set<string>()
  const bosses: string[] = []
  for (let wave = 0; wave < 5; wave++) {
    if (wave) {
      game.enemies = []
      game.player.x = 920 + 880 * (wave - 1)
      advance(game, idle, 1.3)
    }
    const crew = game.enemies
    assert.equal(game.wave, wave)
    assert.equal(crew.length, [3, 4, 4, 6, 5][wave])
    assert.equal(new Set(crew.map((e) => e.rival)).size, crew.length)
    for (const e of crew) {
      cast.add(e.rival)
      if (e.boss) bosses.push(e.rival)
    }
  }
  assert.equal(cast.size, 8)
  assert.deepEqual(bosses, ["gantry", "sunny"])
})

test("fighters plant their feet when idle and commit to the lane and direction they show", () => {
  const game = createBrawl()
  game.status = "playing"
  const rival = game.enemies[0]
  game.enemies = [rival]
  Object.assign(rival, { x: game.player.x + 40, y: game.player.y, cooldown: 0 })
  const phase = game.player.stride
  advance(game, idle, 0.2)
  assert.equal(game.player.stride, phase)
  assert.equal(rival.facing, -1)
  const feet = [rival.x, rival.y]
  advance(game, { ...idle, x: 1 }, 0.5)
  assert.ok(game.player.stride > phase)
  assert.equal(rival.facing, -1)
  assert.deepEqual([rival.x, rival.y], feet)
  assert.ok(rival.attacking > 0)
  assert.equal(game.player.health, 100, "a jab cannot turn around mid-swing")
})

test("a low sweep catches the second lane while a straight punch can be sidestepped", () => {
  for (const index of [0, 1]) {
    const game = createBrawl()
    game.status = "playing"
    const rival = game.enemies[index]
    game.enemies = [rival]
    Object.assign(rival, { x: game.player.x + 41, y: game.player.y - 42, windup: 0.02 })
    advance(game, idle, 0.1)
    assert.equal(game.player.health, index === 0 ? 100 : 91)
  }
})

test("rivals step back into stance after the player slips onto their feet", () => {
  const game = createBrawl()
  game.status = "playing"
  const rival = game.enemies[0]
  game.enemies = [rival]
  Object.assign(rival, { x: game.player.x - 2, y: game.player.y, cooldown: 1 })
  advance(game, idle, 0.6)
  assert.ok(game.player.x - rival.x > 32)
  assert.equal(rival.moving, false)
})

test("Gantry’s slam hits behind him while Sunny commits to her forward kick", () => {
  for (const name of ["gantry", "sunny"]) {
    const game = createBrawl()
    game.status = "playing"
    const rival = game.enemies[0]
    game.enemies = [rival]
    Object.assign(rival, { rival: name, boss: true, x: game.player.x - 65, y: game.player.y, facing: -1, windup: 0.01 })
    stepBrawl(game, idle, 1 / 60)
    assert.equal(game.player.health, name === "gantry" ? 81 : 100)
    assert.ok(game.player.x >= 160, "the ground impact pushes away from the centre")
  }
})

test("an outside runner takes the open lane around a stationary player and telegraphs from behind", () => {
  const game = createBrawl()
  game.status = "playing"
  const p = game.player
  let crossed = false, warned = false
  for (let i = 0; i < 7 * 60; i++) {
    stepBrawl(game, idle, 1 / 60)
    for (const e of game.enemies) {
      if (Math.abs(e.x - p.x) < 10 && Math.abs(e.y - p.y) > 38) crossed = true
      if (e.x < p.x && e.facing === 1 && e.windup > 0 && game.enemies.some(other => other.x > p.x)) warned = true
    }
  }
  assert.ok(crossed, "a rival should go around without walking through Raf")
  assert.ok(warned, "one fighter on either side, with a visible warning")
})

test("charging on the move sets up one outward pulse, then a cooldown", () => {
  const game = createBrawl()
  game.status = "playing"
  const p = game.player
  const hold = { ...idle, pulse: true }
  advance(game, { ...hold, x: 1, y: -1 }, .9)
  assert.ok(p.x > 300 && p.y < 350)
  const [front, rear, far] = game.enemies
  for (const [i, e] of game.enemies.entries()) {
    Object.assign(e, { x: p.x + [70, -85, 250][i], y: p.y + 55, windup: .2 })
    assert.equal(e.health, e.maxHealth, "no automatic blast while held")
  }
  stepBrawl(game, idle, 1 / 60)
  assert.ok(front.health < front.maxHealth && rear.health < rear.maxHealth)
  assert.equal(far.health, far.maxHealth)
  assert.equal(front.windup + rear.windup, 0)
  assert.equal(game.score, 20)
  const x = front.x, otherX = rear.x
  advance(game, idle, .15)
  assert.ok(front.x > x + 20 && rear.x < otherX - 20, "both sides travel away from the centre")
  advance(game, hold, .85)
  stepBrawl(game, idle, 1 / 60)
  assert.equal(game.score, 20)
})

test("a quick pulse tap does not fire or spend the next charge", () => {
  const game = createBrawl()
  game.status = "playing"
  const enemy = game.enemies[0]
  game.enemies = [enemy]
  Object.assign(enemy, { x: 240, y: game.player.y, cooldown: 5 })
  const hold = { ...idle, pulse: true }
  advance(game, hold, .1)
  stepBrawl(game, idle, 1 / 60)
  assert.equal(enemy.health, enemy.maxHealth)
  advance(game, hold, .85)
  stepBrawl(game, idle, 1 / 60)
  assert.ok(enemy.health < enemy.maxHealth)
})

test("a jump kick launches rivals progressively without kicking them through the gate", () => {
  for (const x of [270, 911]) {
    const game = createBrawl()
    game.status = "playing"
    const e = game.enemies[0]
    game.enemies = [e]
    Object.assign(game.player, { x: x - 60 })
    Object.assign(e, { x, y: game.player.y })
    game.jumpHeight = 40
    stepBrawl(game, { ...idle, attack: true }, 1 / 60)
    assert.ok(e.x > x && e.x < x + 10, "move over several ticks")
    advance(game, idle, .22)
    assert.ok(e.x > x + Math.min(30, (920 - x) / 2))
    assert.ok(e.x <= 920)
  }
})

test("a full Pulse hold and its recovery respect their boundaries at low and high refresh rates", () => {
  for (const fps of [20, 30, 60, 120]) {
    const game = createBrawl()
    game.status = "playing"
    const hold = { ...idle, pulse: true }
    for (let i = 0; i < fps * .7; i++) stepBrawl(game, hold, 1 / fps)
    assert.equal(game.charge, 1, `fully charged at ${fps} fps`)
    stepBrawl(game, idle, 1 / fps)
    assert.ok(game.pulse, `released at ${fps} fps`)
    for (let i = 0; i < fps * 2.8; i++) stepBrawl(game, idle, 1 / fps)
    assert.equal(game.pulseCooldown, 0, `recovered at ${fps} fps`)
  }
})

test("a Pulse knockout gives one defeat bonus and one drop even if punched in midair", () => {
  const game = createBrawl()
  game.status = "playing"
  const e = game.enemies[0]
  game.enemies = [e]
  Object.assign(e, { x: game.player.x + 55, y: game.player.y, health: 40, cooldown: 5 })
  advance(game, { ...idle, pulse: true }, .8)
  stepBrawl(game, idle, 1 / 60)
  assert.ok(e.launch)
  assert.ok(e.health <= 0)
  assert.equal(game.score, 10)
  advance(game, { ...idle, x: 1, attack: true }, .5)
  assert.equal(game.score, 160)
  assert.equal(game.enemies.length, 0)
  assert.equal(game.healthDrops.length, 1)
  assert.equal(game.healthDrops[0].x, e.x)
})

test("a boss committed to a warned lane takes Pulse damage without sliding its impact zone", () => {
  const game = createBrawl()
  game.status = "playing"
  const e = game.enemies[0]
  game.enemies = [e]
  Object.assign(e, { rival: "gantry", boss: true, health: 230, x: 220, y: game.player.y, windup: 1 })
  advance(game, { ...idle, pulse: true }, .8)
  stepBrawl(game, idle, 1 / 60)
  assert.equal(e.health, 186)
  assert.ok(e.windup > 0)
  advance(game, idle, .3)
  assert.equal(e.x, 220)
  assert.ok(game.player.health < 100)
})
