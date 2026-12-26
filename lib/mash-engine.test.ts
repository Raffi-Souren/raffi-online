import assert from "node:assert/strict"
import { test } from "node:test"
import { canClimb, climbBack, createMash, MASH_DECKS, mashRecoveryHint, stepMash, type MashInput, type MashState } from "./mash-engine"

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

test("Rue can collect the top record from the roof instead of repeating a short jump", () => {
  const game = createMash()
  const [raf, pip, rue] = game.players
  raf.x = 110
  pip.stocks = 0
  rue.x = 360
  game.disc = { deck: 3, x: 360, y: MASH_DECKS[3].y - 28, wait: 0 }
  advance(game, 90)
  assert.ok(game.disc.wait > 0)
  assert.equal(rue.charge, 100)
  advance(game, 60)
  assert.equal(rue.move, "mix")
  assert.equal(rue.charge, 0)
})

test("a rescue jump tapped in the last frames of stun comes out on recovery", () => {
  const game = createMash()
  const [raf] = game.players
  Object.assign(raf, { x: 70, y: 350, deck: -1, vy: 2, stun: 3 })
  stepMash(game, { jump: true, right: true })
  advance(game, 4, { right: true })
  assert.ok(raf.vy < -8 && !raf.airJump)
  advance(game, 40, { right: true })
  assert.equal(raf.stocks, 3)
  assert.equal(raf.deck, 0)
})

test("a fresh jump just before landing rebounds, a held jump does not repeat", () => {
  const game = createMash()
  const [raf] = game.players
  Object.assign(raf, { deck: -1, y: 307, vy: 3, airJump: false })
  stepMash(game, { jump: true })
  advance(game, 3, { jump: true })
  assert.ok(raf.vy < -8 && raf.airJump)
  advance(game, 30, { jump: true })
  assert.ok(raf.vy > 0)
})

test("Mix just before a punch ends beats held Mash, while an early tap expires", () => {
  for (const frame of [21, 4]) {
    const game = createMash()
    const [raf] = game.players
    Object.assign(raf, { charge: 100, move: "mash", frame })
    stepMash(game, { mix: true, mash: true })
    advance(game, 23 - frame, { mash: true })
    assert.equal(raf.move, frame === 21 ? "mix" : "mash")
    assert.equal(raf.charge, frame === 21 ? 0 : 100)
  }
})

test("aiming at a reachable DJ wins over a closer one below the roof", () => {
  const game = createMash()
  const [raf, pip, rue] = game.players
  Object.assign(pip, { x: 350, y: 364, deck: -1 })
  rue.x = 420
  advance(game, 5, { right: true, mash: true })
  assert.equal(raf.facing, 1)
  assert.equal(rue.damage, 12)
  assert.equal(pip.damage, 0)
})

test("a step past the lip leaves a few ticks to jump without spending the air jump", () => {
  const game = createMash()
  const [raf] = game.players
  raf.x = MASH_DECKS[0].right - 1
  advance(game, 3, { right: true })
  assert.equal(raf.deck, -1)
  stepMash(game, { jump: true })
  assert.ok(raf.vy < 0 && raf.airJump)
  stepMash(game, { left: true })
  stepMash(game, { left: true, jump: true })
  assert.equal(raf.airJump, false)
})

test("a rival under the roof can still recover after steering past the lip", () => {
  const game = createMash()
  const [raf, pip, rue] = game.players
  game.tick = 50
  game.disc.wait = 99
  raf.x = 320
  rue.stocks = 0
  Object.assign(pip, { x: 120, y: 330, vy: 3, deck: -1 })
  advance(game, 50)
  assert.equal(pip.stocks, 3)
  assert.equal(pip.deck, 0)
})

test("aerial Mash kicks through a wider arc than a standing punch", () => {
  const game = createMash()
  const [raf, pip] = game.players
  Object.assign(raf, { x: 230, deck: -1, y: 276, vy: -1 })
  pip.x = 307
  advance(game, 7, { mash: true, right: true })
  assert.ok(pip.damage > 12)
  assert.ok(pip.vx > 0)
})

test("down and Mash dive through a platform and hit both sides on landing only once", () => {
  const game = createMash()
  const [raf, pip, rue] = game.players
  Object.assign(raf, { x: 210, y: 223, deck: 1 })
  pip.x = 138
  rue.x = 282
  stepMash(game, { down: true, mash: true })
  assert.ok(raf.vy > 5)
  assert.equal(pip.damage, 0)
  advance(game, 18)
  assert.equal(raf.deck, 0)
  assert.equal(pip.damage, 16)
  assert.equal(rue.damage, 16)
  assert.ok(pip.vx < 0 && rue.vx > 0)
})

test("a one-on-one warm-up lets Sonny fight Pip alone without changing the trio", () => {
  const game = createMash(true)
  assert.deepEqual(game.players.map(p => p.stocks), [3, 3, 0])
  const rue = { ...game.players[2] }
  advance(game, 180, { left: true, jump: true, mash: true })
  assert.deepEqual(game.players[2], rue)
  Object.assign(game.players[1], { x: -120, stocks: 1 })
  stepMash(game, {})
  assert.equal(game.winner, 0)
  assert.deepEqual(createMash().players.map(p => p.stocks), [3, 3, 3])
})

test("knocked off the roof, a won round on the stoop puts you back up with one life, once a match", () => {
  const game = createMash()
  const [sonny,pip] = game.players
  assert.equal(sonny.name,"Sonny")
  assert.equal(canClimb(game),false)
  sonny.stocks = 1
  sonny.hits = 4
  sonny.y = 500
  pip.damage = 88
  stepMash(game,{})
  assert.ok(game.winner !== null && game.winner !== 0)
  assert.equal(canClimb(game),true)
  game.remaining = 40
  climbBack(game)
  const back = game.players[0]
  assert.equal(game.winner,null)
  assert.deepEqual([back.stocks,back.damage,back.hits,back.respawn],[1,0,4,0])
  assert.ok(back.shield > 60 && game.remaining >= 20*60)
  assert.equal(game.players[1].damage,88)
  advance(game,30)
  assert.equal(game.winner,null)
  game.players[0].y = 500
  stepMash(game,{})
  assert.ok(game.winner !== null)
  assert.equal(canClimb(game),false)
  climbBack(game)
  assert.ok(game.winner !== null, "one climb a match")
})

test("a win, a draw and a match lost on the clock have no way down to the stoop", () => {
  const won = createMash(true)
  won.players[1].stocks = 0
  stepMash(won,{})
  assert.equal(won.winner,0)
  assert.equal(canClimb(won),false)
  const time = createMash(true)
  time.remaining = 1
  time.players[0].stocks = 1
  stepMash(time,{})
  assert.equal(time.winner,1)
  assert.equal(canClimb(time),false)
  const both = createMash(true)
  for (const p of both.players) { p.stocks = Math.min(p.stocks,1); p.y = 500 }
  stepMash(both,{})
  assert.equal(both.winner,-1)
  assert.equal(canClimb(both),false)
})

test("the climb leaves a visible gap when the other DJs hold the centre", () => {
  for (const duel of [true, false]) {
    const game = createMash(duel)
    while (game.winner === null) stepMash(game, { left: true })
    assert.ok(canClimb(game))
    const rivals = game.players.slice(1).filter(p => p.stocks)
    rivals.forEach((p, i) => { p.x = 360 - i * 120 })
    const before = rivals.map(p => ({ ...p }))
    climbBack(game)
    assert.deepEqual(rivals, before)
    const sonny = game.players[0]
    assert.ok(rivals.every(p => Math.abs(sonny.x - p.x) >= 96))
    assert.equal(sonny.charge, 100)
    assert.equal(sonny.deck, 0)
  }
})

function nearLip(left = true) {
  const game = createMash(true)
  const roof = MASH_DECKS[0]
  const x = left ? roof.x - 23 : roof.right + 23
  Object.assign(game.players[0], { deck: -1, x, y: roof.y + 45, vy: 4, airJump: false })
  game.disc.wait = 200
  return game
}

test("catch either lip after spending the air jump and vault back onto the roof", () => {
  for (const left of [true, false]) {
    const game = nearLip(left)
    const [sonny, pip] = game.players
    pip.x = 360
    stepMash(game, { right: left, left: !left })
    const holdY = sonny.y
    advance(game, 8)
    assert.equal(sonny.y, holdY)
    assert.equal(sonny.vy, 0)
    assert.ok(sonny.shield > 0)
    stepMash(game, { jump: true })
    assert.ok(sonny.vy < -8)
    advance(game, 40, { right: left, left: !left })
    assert.equal(sonny.deck, 0)
    assert.equal(sonny.stocks, 3)
  }
})

test("a ledge counter rises over a waiting rival and hits only once", () => {
  const game = nearLip()
  const [sonny, pip] = game.players
  pip.x = MASH_DECKS[0].x + 30
  stepMash(game, { right: true })
  stepMash(game, { mash: true })
  advance(game, 12)
  assert.ok(sonny.y < MASH_DECKS[0].y)
  assert.equal(sonny.hits, 1)
  assert.ok(pip.vy < -4)
})

test("dropping, diving, missing and walking away never grant an endless ledge save", () => {
  for (const kind of ["hold", "release", "dive", "away", "miss"]) {
    const game = nearLip()
    const [sonny] = game.players
    if (kind === "miss") sonny.x = 34
    if (kind === "dive") stepMash(game, { down: true, mash: true })
    if (kind === "release") {
      stepMash(game, {})
      stepMash(game, { down: true })
    }
    advance(game, 95, { left: kind === "away" })
    assert.equal(sonny.stocks, 2, kind)
  }
})

test("steering against a launch softens the drift without cancelling the hit", () => {
  const distance = (right: boolean) => {
    const game = createMash()
    const [p] = game.players
    Object.assign(p, { deck: -1, stun: 16, vx: -10, vy: -6 })
    advance(game, 10, { right })
    assert.ok(p.vx < -4)
    assert.equal(p.stun, 6)
    return p.x
  }
  assert.ok(distance(true) > distance(false) + 6)
})

test("a jump after a connecting punch cuts recovery into a vertical second hit, never on a miss", () => {
  for (const close of [true, false]) {
    const game = createMash(true)
    const [sonny, pip] = game.players
    if (close) pip.x = sonny.x + 42
    advance(game, 6, { mash: true })
    stepMash(game, { jump: true })
    advance(game, 7)
    assert.equal(sonny.hits, close ? 2 : 0)
    if (close) {
      assert.ok(pip.vy < -7)
      assert.ok(game.sparks.some(fx => fx.label.includes("2×")))
    }
  }
})

test("Pip can catch a low ledge without an air jump and climb back to pursue", () => {
  const game = createMash(true)
  const [, pip] = game.players
  Object.assign(pip, { deck: -1, x: 77, y: 364, vy: 4, airJump: false })
  game.disc.wait = 120
  advance(game, 55)
  assert.equal(pip.stocks, 3)
  assert.equal(pip.deck, 0)
})

test("hands must reach the lip before grabbing it, without dropping a whole body length in one tick", () => {
  const game = nearLip()
  const [sonny] = game.players
  sonny.y = MASH_DECKS[0].y + 6
  for (let i = 0; i < 15 && !sonny.grip; i++) {
    const previous = sonny.y
    stepMash(game, {})
    assert.ok(sonny.y - previous <= 21)
  }
  assert.ok(sonny.grip)
})

test("steering straight back from just below the surface catches the edge instead of passing under the roof", () => {
  const game = nearLip()
  const [sonny] = game.players
  Object.assign(sonny, { x: 94, y: 320, vy: 2 })
  advance(game, 12, { right: true })
  assert.ok(sonny.grip)
})

test("the guide stops offering a spent or out-of-reach ledge grab", () => {
  const you = createMash().players[0]
  Object.assign(you, { deck: -1, x: 84, y: 358, airJump: false, charge: 0 })
  assert.match(mashRecoveryHint(you), /grab the edge/)
  you.caught = true
  assert.doesNotMatch(mashRecoveryHint(you), /grab the edge/)
  you.caught = false
  you.y = MASH_DECKS[0].y + 70
  assert.doesNotMatch(mashRecoveryHint(you), /grab the edge/)
  you.charge = 100
  assert.match(mashRecoveryHint(you), /Mix/)
})
