export type BrawlStatus = "ready" | "playing" | "paused" | "won" | "lost"
export interface BrawlInput {
  x: number
  y: number
  attack: boolean
  jump: boolean
  dodge: boolean
  pulse?: boolean
}
export interface Fighter {
  x: number
  y: number
  health: number
  facing: number
  hurt: number
  stride: number
  moving: boolean
}
export interface Brawler extends Fighter {
  id: number
  rival: Rival
  maxHealth: number
  boss: boolean
  windup: number
  cooldown: number
  attacking: number
  flank?: "ready" | number
  launch?: { from: number; to: number; time: number; duration: number; peak: number }
}
export interface BrawlState {
  status: BrawlStatus
  player: Fighter
  jumpHeight: number
  jumpVelocity: number
  dodge: number
  dodgeCooldown: number
  attack: number
  attackCooldown: number
  charge: number
  pulseCooldown: number
  pulse?: { x: number; y: number; time: number }
  combo: number
  comboClock: number
  score: number
  elapsed: number
  wave: number
  transition: number
  enemies: Brawler[]
  hits: { x: number; y: number; time: number; text: string }[]
  healthDrops: { x: number; y: number }[]
  secrets: { x: number; y: number; found: boolean; name: string }[]
  camera: number
}

export const BASS_PULSE = { hold: .7, cooldown: 2.8, width: 188, depth: 104, duration: .4 }
export const BRAWL_WAVES = ["Subway steps", "Record row", "Warehouse showdown", "Night market", "Rooftop soundcheck"]
export const ARENA_END = 4410
export const BRAWL_GATES = [920, 1800, 2680, 3560, ARENA_END]

// Each windup, footprint and recovery belongs to a specific move. The
// drawing and the impact check read the same reach and lane width.
export const BRAWL_CREW = {
  zip:    { name: "Zip",    move: "jab",   reach: 62,  lane: 34, prep: 0.65, speed: 92, rest: 1.1 },
  tempo:  { name: "Tempo",  move: "sweep", reach: 74,  lane: 50, prep: 0.83, speed: 80, rest: 1.3 },
  brick:  { name: "Brick",  move: "hook",  reach: 55,  lane: 38, prep: 0.77, speed: 65, rest: 1.2 },
  paint:  { name: "Daub",   move: "palm",  reach: 66,  lane: 30, prep: 0.72, speed: 88, rest: 1.1 },
  spin:   { name: "Spin",   move: "kick",  reach: 86,  lane: 30, prep: 0.84, speed: 88, rest: 1.25 },
  rail:   { name: "Rail",   move: "cross", reach: 78,  lane: 27, prep: 0.66, speed: 74, rest: 1.15 },
  gantry: { name: "Gantry", move: "slam",  reach: 112, lane: 70, prep: 1.08, speed: 69, rest: 1.7 },
  sunny:  { name: "Sunny",  move: "wheel", reach: 139, lane: 50, prep: 0.96, speed: 86, rest: 1.5 },
} as const
export type Rival = keyof typeof BRAWL_CREW

const crews: Rival[][] = [
  ["zip", "tempo", "brick"],
  ["paint", "spin", "zip", "rail"],
  ["gantry", "rail", "brick", "paint"],
  ["spin", "tempo", "paint", "rail", "zip", "brick"],
  ["sunny", "tempo", "spin", "brick", "zip"],
]

export function brawlWindup(enemy: Brawler, wave: number) {
  return BRAWL_CREW[enemy.rival].prep - wave * 0.045
}

export function brawlReach(enemy: Brawler) {
  const { move, reach, lane } = BRAWL_CREW[enemy.rival]
  // Gantry hits the pavement on both sides. Everyone else commits forward.
  return { back: move === "slam" ? reach : 12, reach, lane }
}

function spawnWave(wave: number): Brawler[] {
  const base = 420 + wave * 880
  return crews[wave].map((rival, i) => {
    const boss = rival === "gantry" || rival === "sunny"
    const health = boss ? 180 + wave * 25 : 52 + wave * 10
    return {
      rival, boss, health, maxHealth: health,
      stride: 0,
      moving: false,
      id: wave * 10 + i,
      flank: i === 1 ? "ready" : undefined,
      x: base + i * 85,
      y: 330 + (i % 3) * 36,
      facing: -1,
      hurt: 0,
      windup: 0,
      cooldown: 0.7 + i * 0.3,
      attacking: 0,
    }
  })
}

export function createBrawl(): BrawlState {
  return {
    status: "ready",
    player: { x: 160, y: 375, health: 100, facing: 1, hurt: 0, stride: 0, moving: false },
    jumpHeight: 0,
    jumpVelocity: 0,
    dodge: 0,
    dodgeCooldown: 0,
    attack: 0,
    attackCooldown: 0,
    charge: 0,
    pulseCooldown: 0,
    combo: 0,
    comboClock: 0,
    score: 0,
    elapsed: 0,
    wave: 0,
    transition: 0,
    enemies: spawnWave(0),
    hits: [],
    healthDrops: [],
    secrets: [
      { x: 290, y: 312, found: false, name: "Bodega B-side" },
      { x: 1970, y: 312, found: false, name: "Warehouse white label" },
      { x: 3800, y: 312, found: false, name: "Rooftop bootleg" },
    ],
    camera: 0,
  }
}

function stride(actor: Fighter, x: number, y: number) {
  const distance = Math.hypot(actor.x - x, actor.y - y)
  actor.moving = distance > 0.01
  if (actor.moving) actor.stride += distance * 0.085
}

// One runner per crew can circle behind while a teammate holds the front.
// Commit to a side lane once, then use the regular windup on arrival.
function circleBehind(enemy: Brawler, game: BrawlState, dt: number) {
  const p = game.player
  if (enemy.flank === "ready" && enemy.x - p.x < 190) {
    const covered = game.enemies.some(e => e.health > 0 && e.x > p.x && e.x < enemy.x)
    enemy.flank = covered && p.x >= 110 ? (p.y >= 372 ? 311 : 432) : undefined
  }
  if (typeof enemy.flank !== "number") return false
  if (enemy.x <= p.x - 50 || p.x < 95 || enemy.x > p.x + 240) {
    enemy.flank = undefined
    return false
  }
  const across = enemy.flank - enemy.y
  enemy.facing = -1
  enemy.y += Math.sign(across) * Math.min(Math.abs(across), 112 * dt)
  if (Math.abs(across) < 10 || enemy.x > p.x + 85) enemy.x -= 124 * dt
  return true
}

function hitRival(game: BrawlState, enemy: Brawler, damage: number, direction: number, distance: number, text: string) {
  enemy.health -= damage
  enemy.hurt = .2
  enemy.cooldown = Math.max(enemy.cooldown, .42)
  // A boss who planted their feet keeps the warned area until the hit lands.
  if (!enemy.boss || !enemy.windup || enemy.health <= 0) {
    enemy.windup = enemy.attacking = 0
    enemy.flank = undefined
    const heavy = distance > 20 || enemy.health <= 0
    const travel = Math.max(distance, enemy.health <= 0 ? 62 : 0) * (enemy.boss ? .35 : 1)
    enemy.launch = {
      from: enemy.x,
      to: Math.max(35, Math.min(BRAWL_GATES[game.wave], enemy.x + direction * travel)),
      time: 0, duration: heavy ? .32 : .14,
      peak: heavy ? (enemy.boss ? 12 : 35) : 0,
    }
  }
  game.hits.push({ x: enemy.x, y: enemy.y - 62, time: .6, text })
  game.score += 10
}

export function brawlLift(enemy: Brawler) {
  if (!enemy.launch) return 0
  const t = enemy.launch.time / enemy.launch.duration
  return enemy.launch.peak * 4 * t * (1 - t)
}

function stepPulse(game: BrawlState, held: boolean, dt: number) {
  if (game.pulse) {
    game.pulse.time += dt
    if (game.pulse.time >= BASS_PULSE.duration) game.pulse = undefined
  }
  // Count only the part of this frame past recovery. Snap tiny rounding
  // errors so releasing at exactly 700 ms works on high-refresh screens.
  const remaining = game.pulseCooldown - dt
  game.pulseCooldown = remaining < 1e-9 ? 0 : remaining
  if (held && !game.dodge && !game.pulseCooldown) {
    const charge = game.charge + Math.max(0, -remaining) / BASS_PULSE.hold
    game.charge = charge >= 1 - 1e-9 ? 1 : charge
    return
  }
  const release = !held && !game.dodge && game.charge >= 1
  game.charge = 0
  if (!release) return
  const { x, y } = game.player
  game.pulse = { x, y, time: 0 }
  game.pulseCooldown = BASS_PULSE.cooldown
  game.attackCooldown = .3
  let landed = false
  for (const e of game.enemies) {
    if (e.health <= 0 || Math.hypot((e.x - x) / BASS_PULSE.width, (e.y - y) / BASS_PULSE.depth) > 1) continue
    hitRival(game, e, 44, Math.sign(e.x - x) || game.player.facing, 86, "Bass!")
    landed = true
  }
  if (landed) {
    game.combo++
    game.comboClock = 1.6
  }
}

export function stepBrawl(game: BrawlState, input: BrawlInput, delta: number) {
  if (game.status !== "playing" || !Number.isFinite(delta) || delta <= 0) return
  const dt = Math.max(0, Math.min(delta, 0.05))
  const player = game.player
  game.elapsed += dt
  player.hurt = Math.max(0, player.hurt - dt)
  game.attack = Math.max(0, game.attack - dt)
  game.attackCooldown = Math.max(0, game.attackCooldown - dt)
  game.dodge = Math.max(0, game.dodge - dt)
  game.dodgeCooldown = Math.max(0, game.dodgeCooldown - dt)
  game.comboClock = Math.max(0, game.comboClock - dt)
  if (game.comboClock === 0) game.combo = 0
  game.hits.forEach((hit) => {
    hit.time -= dt
  })
  game.hits = game.hits.filter((hit) => hit.time > 0)

  if (input.x !== 0) player.facing = Math.sign(input.x)
  if (input.jump && game.jumpHeight === 0 && game.dodge === 0) game.jumpVelocity = 420
  if (game.jumpVelocity !== 0 || game.jumpHeight > 0) {
    game.jumpHeight = Math.max(0, game.jumpHeight + game.jumpVelocity * dt)
    game.jumpVelocity -= 1150 * dt
    if (game.jumpHeight === 0) game.jumpVelocity = 0
  }
  if (input.dodge && game.dodgeCooldown === 0 && game.jumpHeight === 0) {
    game.dodge = 0.32
    game.dodgeCooldown = 1.15
  }
  const prevX = player.x, prevY = player.y
  const movement = game.dodge > 0 ? 390 : game.attack > 0 ? 80 : 180
  const moveX = game.dodge > 0 ? player.facing : Math.max(-1, Math.min(1, input.x))
  player.x = Math.max(35, Math.min(ARENA_END, player.x + moveX * movement * dt))
  player.y = Math.max(308, Math.min(435, player.y + Math.max(-1, Math.min(1, input.y)) * 125 * dt))
  const waveGate = BRAWL_GATES[game.wave]
  if (game.enemies.length > 0) player.x = Math.min(waveGate, player.x)
  stride(player, prevX, prevY)
  game.camera += (Math.max(0, Math.min(ARENA_END - 880, player.x - 320)) - game.camera) * Math.min(1, dt * 7)

  stepPulse(game, !!input.pulse, dt)
  if (input.attack && game.attackCooldown === 0 && game.dodge === 0 && !game.charge) {
    game.attack = 0.18
    game.attackCooldown = 0.3
    for (const secret of game.secrets) {
      const dx = secret.x - player.x
      if (!secret.found && Math.abs(dx) < 84 && dx * player.facing > -12 && Math.abs(secret.y - player.y) < 30) {
        secret.found = true
        game.score += 300
        player.health = Math.min(100, player.health + 25)
        game.hits.push({ x: secret.x, y: secret.y - 40, time: 2, text: `${secret.name} +300` })
      }
    }
    const jumping = game.jumpHeight > 18
    let landed = false
    for (const enemy of game.enemies) {
      if (enemy.health <= 0) continue
      const dx = enemy.x - player.x
      if (Math.abs(dx) < (jumping ? 102 : 84) && dx * player.facing > -12 && Math.abs(enemy.y - player.y) < 38) {
        landed = true
        const damage = jumping ? 27 : game.combo % 3 === 2 ? 32 : 20
        const finish = game.combo % 3 === 2
        hitRival(game, enemy, damage, player.facing, jumping || finish ? 50 : 20, jumping ? "Kick!" : finish ? "Pow!" : `${damage}`)
      }
    }
    if (landed) {
      game.combo++
      game.comboClock = 1.6
    }
  }

  for (const enemy of game.enemies) {
    enemy.hurt = Math.max(0, enemy.hurt - dt)
    enemy.cooldown = Math.max(0, enemy.cooldown - dt)
    enemy.attacking = Math.max(0, enemy.attacking - dt)
    if (enemy.launch) {
      const arc = enemy.launch
      arc.time = Math.min(arc.duration, arc.time + dt)
      enemy.x = arc.to + (arc.from - arc.to) * (1 - arc.time / arc.duration) ** 2
      enemy.moving = false
      if (arc.time >= arc.duration) enemy.launch = undefined
      continue
    }
    const profile = BRAWL_CREW[enemy.rival]
    const oldX = enemy.x, oldY = enemy.y
    if (enemy.windup > 0) {
      enemy.windup = Math.max(0, enemy.windup - dt)
      if (enemy.windup === 0) {
        enemy.attacking = 0.2
        enemy.cooldown = profile.rest - game.wave * 0.08
        const { back, reach, lane } = brawlReach(enemy)
        const along = (player.x - enemy.x) * enemy.facing
        if (
          along > -back && along < reach &&
          Math.abs(player.y - enemy.y) < lane &&
          game.jumpHeight < 25 &&
          game.dodge === 0 &&
          player.hurt === 0
        ) {
          player.health = Math.max(0, player.health - (enemy.boss ? 19 + game.wave : 9 + game.wave * 2))
          player.hurt = 0.7
          const knockback = profile.move === "slam" && along < 0 ? -enemy.facing : enemy.facing
          player.x = Math.max(35, Math.min(ARENA_END, player.x + knockback * 25))
          game.combo = 0
        }
      }
    } else if (enemy.hurt === 0 && enemy.attacking === 0) {
      if (circleBehind(enemy, game, dt)) {
        stride(enemy, oldX, oldY)
        continue
      }
      const dx = player.x - enemy.x
      enemy.facing = dx >= 0 ? 1 : -1
      // Form a staggered line on each side of the player. When the lead
      // fighter is knocked back, the next one slips past into the opening.
      const ahead = game.enemies.filter((other) => other.health > 0 && other !== enemy &&
        (player.x - other.x) * enemy.facing >= 0 && Math.abs(player.x - other.x) < Math.abs(dx)).length
      const offset = ahead === 0 ? 0 : ahead % 2 ? -30 : 30
      const dy = Math.max(308, Math.min(435, player.y + offset)) - enemy.y
      const gap = ahead ? 72 + ahead * 58 : profile.reach * 0.68
      if (Math.abs(dx) < profile.reach * 0.82 && Math.abs(player.y - enemy.y) < 26 && enemy.cooldown === 0) {
        enemy.windup = brawlWindup(enemy, game.wave)
      } else {
        const pace = (profile.speed + game.wave * 10) * dt
        if (Math.abs(dx) > gap) enemy.x += enemy.facing * pace
        else if (Math.abs(dx) < gap - 6) enemy.x = Math.max(35, Math.min(ARENA_END, enemy.x - enemy.facing * pace))
        if (Math.abs(dy) > 5) enemy.y += Math.sign(dy) * (54 + game.wave * 9) * dt
      }
    }
    stride(enemy, oldX, oldY)
  }
  for (const defeated of game.enemies.filter((enemy) => enemy.health <= 0 && !enemy.launch)) {
    game.score += defeated.boss ? 1000 : 150
    if (defeated.id % 2 === 0) game.healthDrops.push({ x: defeated.x, y: defeated.y })
  }
  game.enemies = game.enemies.filter((enemy) => enemy.health > 0 || enemy.launch)
  game.healthDrops = game.healthDrops.filter((drop) => {
    if (Math.abs(drop.x - player.x) < 40 && Math.abs(drop.y - player.y) < 35) {
      player.health = Math.min(100, player.health + 18)
      game.hits.push({ x: player.x, y: player.y - 95, time: 0.9, text: "+18" })
      return false
    }
    return true
  })

  if (player.health <= 0) {
    game.status = "lost"
    return
  }
  if (game.enemies.length === 0) {
    if (game.wave === BRAWL_WAVES.length - 1) {
      if (player.x >= ARENA_END - 90) game.status = "won"
    } else {
      game.transition += dt
      if (game.transition > 1.2 && player.x > BRAWL_GATES[game.wave] - 190) {
        game.wave++
        game.transition = 0
        game.enemies = spawnWave(game.wave)
        player.health = Math.min(100, player.health + 18)
      }
    }
  }
}
