// Logical 720 × 405 rooftop. Coordinates are at the soles, time is in 60 Hz ticks.
export const MASH_DECKS = [
  { x: 102, right: 618, y: 313 },
  { x: 130, right: 288, y: 223 },
  { x: 432, right: 590, y: 223 },
  { x: 289, right: 431, y: 142 },
]

export type MashInput = Partial<Record<"left" | "right" | "down" | "jump" | "mash" | "mix", boolean>>
type Move = "mash" | "mix" | "kick" | "drop" | "rise"
export const MASH_HANG_TICKS = 66
const LIP_LIMIT = MASH_DECKS[0].y + 68

function dj(id: number) {
  return {
    id, name: ["Sonny", "Pip", "Rue"][id], x: [360, 163, 557][id], y: MASH_DECKS[0].y,
    vx: 0, vy: 0, facing: id === 2 ? -1 : 1, deck: 0, airJump: true, jumping: false,
    stocks: 3, damage: 0, charge: 35, hits: 0, stun: 0, respawn: 0, shield: 0,
    jumpBuffer: 0, mixBuffer: 0, edgeTicks: 0, grip: 0, caught: false,
    follow: 0, target: -1,
    move: null as Move | null, frame: 0, landed: false,
  }
}
export type MashDJ = ReturnType<typeof dj>

export function mashRecoveryHint(you: MashDJ) {
  const dir = you.x < 360 ? "right" : "left"
  if (you.airJump) return `Jump and steer ${dir}!`
  if (you.charge === 100) return "Mix to lift yourself back up!"
  if (you.caught || you.y > LIP_LIMIT) return `Steer ${dir} toward the roof`
  return `Steer ${dir} to grab the edge!`
}

function pressing(deck: number) {
  const pad = MASH_DECKS[deck]
  return { deck, x: (pad.x + pad.right) / 2, y: pad.y - 28, wait: 0 }
}

export function createMash(duel = false) {
  const players = [dj(0), dj(1), dj(2)]
  if (duel) players[2].stocks = 0
  return {
    tick: 0, remaining: 90 * 60, winner: null as number | null, // -1 is a draw
    // One way back per match: win a round on the stoop downstairs.
    climbed: false,
    duel, players, disc: pressing(1),
    cues: [] as ("jump" | "hit" | "pickup" | "out" | "drop" | "mix" | "launch")[],
    sparks: [] as { x: number; y: number; age: number; id: number; label: string }[],
  }
}
export type MashState = ReturnType<typeof createMash>

function live(p: MashDJ) {
  return p.stocks > 0 && p.respawn === 0
}

function nearest(s: MashState, p: MashDJ) {
  let target: MashDJ | null = null
  let best = Infinity
  for (const rival of s.players) {
    if (rival === p || !live(rival) || rival.shield) continue
    const d = Math.hypot(rival.x - p.x, rival.y - p.y)
    if (d < best) {
      target = rival
      best = d
    }
  }
  return target
}

function cpu(s: MashState, p: MashDJ): MashInput {
  const main = MASH_DECKS[0]
  if (p.grip) {
    if (p.grip > MASH_HANG_TICKS - 14) return {}
    const rival = nearest(s, p)
    return rival && Math.abs(rival.x - p.x) < 85 ? { mash: true } : { jump: true }
  }
  // Steer in and save the second jump for the descent.
  if (p.x < main.x + 9 || p.x > main.right - 9 || p.y > main.y) {
    return { right: p.x < 360, left: p.x > 360, jump: p.vy > 0 && p.y > main.y - 8 }
  }
  if (s.tick < 48) return {}
  const rival = nearest(s, p)
  const pip = p.id === 1
  if (pip && p.follow === 9) return { jump: true }
  const dig = !s.disc.wait && p.charge < 90 && (!pip || Math.abs(s.disc.x - p.x) < 120)
  const target = dig ? s.disc : rival
  const dx = (target?.x ?? 360) - p.x
  // Aim for the deck under a pressing. The record floats at chest height.
  const dy = (dig ? MASH_DECKS[s.disc.deck].y : rival?.y ?? main.y) - p.y
  const near = rival && Math.abs(rival.y - p.y) < 44 ? Math.abs(rival.x - p.x) : Infinity
  // Pip chases on foot. Rue goes up for pressings and attacks on the descent.
  const beat = (s.tick + p.id * 12) % (pip ? 38 : 48)
  const stop = dig ? 5 : pip ? 31 : 44
  return {
    left: dx < -stop, right: dx > stop, down: dy > 60 && p.deck > 0,
    jump: (dy < -58 && p.deck >= 0) || (!pip && near < 110 && s.tick % 193 === 0)
      || (p.deck < 0 && p.airJump && Math.abs(dx) < 95 && dy < -40 && p.vy >= -2 && p.vy < 1),
    mash: near < 68 && beat < 15, mix: near < 105 && beat < 18,
  }
}

function spark(s: MashState, p: MashDJ, id: number, label: string) {
  s.sparks.push({ x: Math.min(676, Math.max(44, p.x)), y: Math.min(355, Math.max(107, p.y - 28)), age: 0, id, label })
}

function rise(s: MashState, p: MashDJ) {
  p.move = "rise"
  p.frame = p.follow = p.jumpBuffer = p.shield = 0
  p.deck = -1
  p.vx = p.facing * 6
  p.vy = -11
  if (!p.id) s.cues.push("jump")
}

// Only the two ends of the main roof have handholds. One grab until
// landing, with a short safe window, so hanging cannot stall the match.
function catchLip(p: MashDJ, dir: number) {
  const roof = MASH_DECKS[0]
  const side = p.x < 360 ? 1 : -1
  const lip = side === 1 ? roof.x : roof.right
  if (p.caught || p.stun || p.edgeTicks || p.move === "drop" || p.vy < 0 || dir === -side) return
  const reach = side * (lip - p.x)
  if (p.y <= roof.y || p.y > LIP_LIMIT || reach < -5 || reach > 30) return
  if (p.y < roof.y + 43) {
    // Keep an inward steer on the wall until the hands are level with the lip.
    if (reach < 8) {
      p.x = lip - side * 8
      p.vx = 0
    }
    return
  }
  p.caught = true
  p.grip = MASH_HANG_TICKS
  p.shield = Math.max(16, p.shield)
  p.x = lip - side * 18
  p.y = roof.y + 57
  p.facing = side
  p.vx = p.vy = p.frame = p.follow = 0
  p.target = -1
  p.move = null
}

function move(s: MashState, p: MashDJ, input: MashInput) {
  if (p.shield) p.shield--
  if (p.move) {
    p.frame++
    if (p.move === "drop" ? p.landed && p.frame >= 18 : p.frame >= (p.move === "mix" ? 32 : 23)) p.move = null
  }
  const dir = Number(!!input.right) - Number(!!input.left)
  // Keep a tap made just before control returns. Holding jump must never
  // consume a second jump, even during a long fall or a stun.
  if (input.jump && !p.jumping) p.jumpBuffer = 7
  if (input.mix && p.charge === 100) p.mixBuffer = 8
  if (p.grip) {
    const climb = dir === p.facing && p.grip <= MASH_HANG_TICKS - 12
    p.jumping = !!input.jump
    if (input.down || dir === -p.facing || !--p.grip) {
      p.shield = 0
    } else if (input.mash) {
      rise(s, p)
    } else if (climb || p.jumpBuffer || p.mixBuffer) {
      p.vx = p.facing * 6.5
      p.vy = -10.5
      p.jumpBuffer = 0
      if (!p.id) s.cues.push("jump")
    } else return
    p.grip = 0
    return
  }
  if (p.follow && p.jumpBuffer && p.deck >= 0) rise(s, p)
  if (p.follow) p.follow--
  if (p.stun) {
    p.stun--
    p.vx *= 0.98
    // Lean against a launch to shorten it, without reversing a hit in midair.
    if (p.vx * dir < 0) p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx), .18)
  } else {
    const speed = p.id === 0 ? 4.6 : p.id === 1 ? 3.25 : 2.95
    const steering = p.deck >= 0 ? 0.34 : p.id === 0 ? 0.2 : 0.12
    if (p.move !== "rise" || p.frame > 6) p.vx += (dir * speed - p.vx) * steering
    if (input.down && p.deck > 0 && p.move !== "drop") {
      p.deck = -1
      p.y += 2
      p.edgeTicks = 0
    }
    if (p.jumpBuffer && p.move !== "drop" && (p.deck >= 0 || p.edgeTicks || p.airJump)) {
      if (p.deck < 0 && !p.edgeTicks) p.airJump = false
      p.jumpBuffer = p.edgeTicks = 0
      p.vy = -10.7
      p.deck = -1
      if (!p.id) s.cues.push("jump")
    }
    if (!p.move) {
      if (dir) p.facing = dir
      if (p.mixBuffer && p.charge >= 100) {
        p.move = "mix"
        p.mixBuffer = 0
        p.charge = 0
        if (p.deck < 0) p.vy = -8
      } else if (input.mash) {
        p.move = p.deck >= 0 || p.id === 1 ? "mash" : input.down ? "drop" : "kick"
        if (p.move === "drop") {
          p.vy = 10
          p.landed = false
        }
        const rival = !dir && nearest(s, p)
        if (rival && Math.abs(rival.x - p.x) <= 88 && Math.abs(rival.y - p.y) <= 46) {
          p.facing = Math.sign(rival.x - p.x) || p.facing
        }
      }
      if (p.move) {
        p.shield = 0
        p.frame = 0
      }
    }
  }
  p.jumping = !!input.jump
  if (p.jumpBuffer) p.jumpBuffer--
  if (p.mixBuffer) p.mixBuffer--
  if (p.edgeTicks) p.edgeTicks--
  const onDeck = p.deck >= 0
  p.x += p.vx
  const before = p.y
  p.vy += !p.stun && input.down && p.vy >= 0 ? 1.1 : 0.45
  p.y += p.vy
  p.deck = -1
  for (let i = 0; i < MASH_DECKS.length; i++) {
    const pad = MASH_DECKS[i]
    if (p.x < pad.x || p.x > pad.right || before > pad.y || p.y < pad.y) continue
    if (i > 0 && (input.down || p.move === "drop") && !p.stun) continue
    p.y = pad.y
    p.vy = 0
    p.deck = i
    p.airJump = true
    p.caught = false
    if (p.move === "drop" && !p.landed) {
      p.landed = true
      p.frame = 0
    }
    break
  }
  if (onDeck && p.deck < 0) {
    p.edgeTicks = 5
    p.follow = 0
  }
  if (p.deck < 0 && !input.down) catchLip(p, dir)
}

function strike(s: MashState, p: MashDJ, rival: MashDJ, move: Move) {
  const wave = move === "mix"
  const rising = move === "rise"
  const dx = rival.x - p.x
  const dy = rival.y - p.y
  if (wave) {
    if (Math.hypot(dx, dy) > 135) return
  } else if (rising) {
    if (dx * p.facing < -14 || Math.abs(dx) > 86 || dy < -84 || dy > 46) return
  } else if (move === "drop") {
    if (Math.abs(dx) > 96 || Math.abs(dy) > 45) return
  } else {
    const kick = move === "kick"
    if (dx * p.facing < -10 || Math.abs(dx) > (kick ? 81 : 69) || Math.abs(dy) > (kick ? 56 : 46)) return
  }
  const combo = rising && p.target === rival.id
  if (move === "mash" && p.deck >= 0) {
    p.follow = 14
    p.target = rival.id
  }
  const damage = combo ? 9 : wave ? 22 : move === "drop" ? 16 : move === "kick" ? 14 : 12
  p.hits++
  rival.damage += damage
  rival.shield = 0
  rival.stun = Math.min(36, Math.round(8 + rival.damage * 0.22))
  rival.move = null
  rival.edgeTicks = rival.grip = rival.follow = 0
  rival.deck = -1
  rival.vx = (Math.sign(dx) || p.facing) * ((wave ? 8.4 : 3.2) + rival.damage * 0.102)
  rival.vy = (move === "drop" ? -9 : -4.5) - rival.damage * 0.06
  if (rising) {
    rival.vx *= .56
    rival.vy = -10 - rival.damage * .055
  }
  s.cues.push(rival.damage >= 70 || wave || rising ? "launch" : "hit")
  if (!wave) p.charge = Math.min(100, p.charge + 24)
  rival.charge = Math.min(100, rival.charge + 13)
  spark(s, rival, p.id, (combo ? "2×  +" : "+") + damage + "%")
}

export function stepMash(s: MashState, input: MashInput) {
  if (s.winner !== null) return
  s.tick++
  s.cues.length = 0
  s.remaining--
  s.sparks = s.sparks.filter(fx => ++fx.age < 24)
  if (s.disc.wait && --s.disc.wait === 0) s.disc = pressing(s.disc.deck % 3 + 1)
  for (const p of s.players) {
    if (!p.stocks) continue
    if (p.respawn) {
      if (--p.respawn === 0) {
        const { hits, stocks, charge } = p
        Object.assign(p, dj(p.id), { hits, stocks, charge, shield: 90 })
      }
      continue
    }
    move(s, p, p.id ? cpu(s, p) : input)
    if (p.x < -30 || p.x > 750 || p.y < -90 || p.y > 445) {
      p.stocks--
      p.respawn = 55
      s.cues.push("out")
      spark(s, p, p.id, "OUT!")
    } else if (!s.disc.wait && p.charge < 100 && Math.hypot(p.x - s.disc.x, p.y - 28 - s.disc.y) < 34) {
      p.charge = 100
      s.disc.wait = 330
      s.cues.push("pickup")
      spark(s, p, p.id, "MIX!")
    }
  }
  // Snapshot active swings so a simultaneous trade never depends on array order.
  const active = s.players.filter(p => live(p) && p.move && (p.move === "drop"
    ? p.landed && p.frame === 0 : p.frame === (p.move === "mix" ? 5 : 4)))
    .map(p => ({ p, move: p.move! }))
  for (const { p, move } of active) {
    if (move === "mix" || move === "drop") s.cues.push(move)
    for (const rival of s.players) {
      if (rival !== p && live(rival) && !rival.shield) strike(s, p, rival, move)
    }
  }
  const left = s.players.filter(p => p.stocks)
  if (!s.remaining || left.length <= 1 || !s.players[0].stocks) {
    left.sort((a, b) => b.stocks - a.stocks || a.damage - b.damage)
    s.winner = !left.length || (left[0].stocks === left[1]?.stocks && left[0].damage === left[1]?.damage)
      ? -1 : left[0].id
  }
}

/** Knocked off the roof with somebody still up there, and not yet back once. */
export function canClimb(s: MashState) {
  return s.winner !== null && !s.players[0].stocks && !s.climbed && s.players.some(p => p.stocks > 0)
}

/** The stoop is won: one life, no damage, a full fader and time to use them. */
export function climbBack(s: MashState) {
  if (!canClimb(s)) return
  s.climbed = true
  s.winner = null
  s.remaining = Math.max(s.remaining, 25 * 60)
  // Keep the other DJs exactly where they were, even if one took centre stage.
  const rivals = s.players.slice(1).filter(live)
  const gap = (x: number) => Math.min(...rivals.map(p => Math.abs(p.x - x)))
  const x = gap(360) >= 96 ? 360 : gap(228) >= gap(492) ? 228 : 492
  const sonny = s.players[0]
  Object.assign(sonny, dj(0), { x, facing: x > 360 ? -1 : 1, hits: sonny.hits, stocks: 1, charge: 100, shield: 120 })
}
