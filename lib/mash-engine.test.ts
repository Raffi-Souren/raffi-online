import assert from "node:assert/strict"
import { test } from "node:test"
import { createMash, MASH_DECKS, stepMash, type MashInput, type MashState } from "./mash-engine"

function advance(game: MashState, ticks: number, keys: MashInput = {}) {
  for (let i = 0; i < ticks; i++) stepMash(game, keys)
}

test("a held jump clears the deck from below, lands on it and can drop through", () => {
  const game = createMash()
  const raf = game.players[0]
  raf.x = game.disc.x
  advance(game, 46, { jump: true })
  assert.equal(raf.y, MASH_DECKS[1].y)
  assert.equal(raf.deck, 1)
  stepMash(game, { down: true })
  assert.equal(raf.deck, -1)
  advance(game, 18, { down: true })
  assert.equal(raf.deck, 0)
  assert.equal(raf.y, MASH_DECKS[0].y)
})

test("one air jump per flight can rescue a player from below the edge", () => {
  const game = createMash()
  const raf = game.players[0]
  raf.x = 70
  raf.y = 350
  raf.deck = -1
  stepMash(game, { jump: true, right: true })
  assert.ok(raf.vy < -8)
  stepMash(game, { right: true })
  const speed = raf.vy
  stepMash(game, { jump: true, right: true })
  assert.ok(raf.vy > speed)
  advance(game, 45, { right: true })
  assert.equal(raf.deck, 0)
})

test("reaching the floating disc fills the fader, Mix spends it on both rivals only once", () => {
  const game = createMash()
  const [raf, pip, rue] = game.players
  stepMash(game, { mix: true })
  assert.equal(raf.move, null)
  raf.x = game.disc.x
  advance(game, 37, { jump: true })
  assert.equal(raf.charge, 100)
  assert.ok(game.disc.wait > 0)
  Object.assign(pip, { x: raf.x - 76, y: raf.y, deck: raf.deck, vx: 0 })
  Object.assign(rue, { x: raf.x + 76, y: raf.y, deck: raf.deck, vx: 0 })
  advance(game, 12, { mix: true })
  assert.equal(raf.move, "mix")
  assert.ok(raf.charge < 10)
  assert.equal(pip.damage, 22)
  assert.equal(rue.damage, 22)
  assert.ok(pip.vx < 0 && rue.vx > 0)
})

test("a swing has a tell, cannot hit twice, and launches a rattled rival farther", () => {
  function swing(damage: number) {
    const game = createMash()
    const [raf, pip] = game.players
    pip.x = raf.x + 52
    pip.damage = damage
    stepMash(game, { mash: true })
    assert.equal(pip.damage, damage)
    advance(game, 8, { mash: true })
    assert.equal(pip.damage, damage + 12)
    return pip.vx
  }
  assert.ok(swing(90) > swing(0) * 2)
})

test("a ring-out spends exactly one life, then respawns protected at zero damage", () => {
  const game = createMash()
  const raf = game.players[0]
  Object.assign(raf, { y: 500, damage: 89, deck: -1 })
  stepMash(game, {})
  assert.equal(raf.stocks, 2)
  assert.ok(raf.respawn > 0)
  advance(game, raf.respawn)
  assert.equal(raf.respawn, 0)
  assert.equal(raf.damage, 0)
  assert.equal(raf.stocks, 2)
  assert.ok(raf.shield > 0)
})

test("the last survivor wins, simultaneous final ring-outs draw and results freeze", () => {
  for (const all of [false, true]) {
    const game = createMash()
    for (const player of game.players.slice(all ? 0 : 1)) Object.assign(player, { x: -200, stocks: 1 })
    stepMash(game, {})
    assert.equal(game.winner, all ? -1 : 0)
    const finished = structuredClone(game)
    advance(game, 15, { right: true })
    assert.deepEqual(game, finished)
  }
})

test("clock breaks stock ties by lower damage, exact ties draw", () => {
  const game = createMash()
  game.remaining = 1
  const draw = structuredClone(game)
  game.players[0].stocks = 1
  game.players[1].damage = 34
  stepMash(game, {})
  assert.equal(game.winner, 2)
  stepMash(draw, {})
  assert.equal(draw.winner, -1)
})

test("both CPU DJs participate and the same 60 Hz inputs replay identically", () => {
  const game = createMash()
  const copy = createMash()
  for (let tick = 0; tick < 1800; tick++) {
    const input = { mash: tick % 45 < 18, jump: tick % 181 === 0 }
    stepMash(game, input)
    stepMash(copy, input)
  }
  assert.deepEqual(game, copy)
  for (const rival of game.players.slice(1)) assert.ok(rival.hits > 0)
})

test("simultaneous swings trade equally instead of privileging the first player", () => {
  const game = createMash()
  const [raf, pip] = game.players
  pip.x = raf.x + 42
  Object.assign(raf, { move: "mash", facing: 1, frame: 3 })
  Object.assign(pip, { move: "mash", facing: -1, frame: 3 })
  stepMash(game, {})
  assert.equal(pip.damage, 12)
  assert.equal(raf.damage, 12)
  assert.ok(pip.vx > 0 && raf.vx < 0)
})

test("an air Mix can save a missed jump and cannot fire again without recharging", () => {
  const game = createMash()
  const [raf] = game.players
  raf.charge = 100
  raf.y = 361
  raf.deck = -1
  raf.airJump = false
  stepMash(game, { mix: true })
  assert.ok(raf.vy < 0)
  assert.equal(raf.charge, 0)
  advance(game, 35, { mix: true })
  assert.equal(raf.move, null)
  assert.equal(raf.deck, 0)
})
