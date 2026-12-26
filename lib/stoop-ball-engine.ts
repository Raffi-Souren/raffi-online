import {
  beginStoopAction, createStoop, moveReach, moveStoopFighter, rivalFor, STOOP_IDLE, STOOP_MOVES, windup,
  type StoopAttack, type StoopBall, type StoopFighter, type StoopInput, type StoopState,
} from "./stoop-fighter-engine"

export const STOOP_HOT = 65
const radius = 23
const mid = 320

export function createStoopBall(pick = 0) {
  const s = createStoop(pick)
  s.stage = 1
  s.rival = rivalFor(s.pick, s.stage)
  s.player.x = 132
  s.cpu.x = 508
  s.prompt = "3"
  return Object.assign(s, {
    ball: { x: 440, height: 110, vx: 0, vy: 0, gravity: 0, charge: 0, rally: 0, best: 0, serve: 90, landing: 89 },
  })
}

// A parabola through the actual contact, the apex and the marked landing.
// The half-step below keeps the painted target exact at 60 Hz.
function send(b: StoopBall, landing: number, apex: number, ticks: number, endHeight = radius) {
  const peak = Math.max(apex, b.height)
  const up = Math.sqrt(peak - b.height)
  const k = (up + Math.sqrt(peak - endHeight)) / ticks
  b.landing = landing
  b.vx = (landing - b.x) / ticks
  b.vy = 2 * k * up
  b.gravity = 2 * k * k
}

function serve(s: StoopState, b: StoopBall) {
  b.charge = b.rally = b.serve = 0
  b.x = 440
  b.height = 110
  send(b, [89, 132, 80, 178][(s.round - 1) % 4], 176, 80)
  s.prompt = ""
}

function returnShot(s: StoopState, b: StoopBall, f: StoopFighter, pick: number, distance: number) {
  const guard = f.action === "guard" && b.charge < STOOP_HOT
  const followUp = !!b.setTicks && b.vx > 0 && f === s.player
  if (distance < -8 || (!guard && f.contact) || (guard && followUp)) return false
  const h = b.height - f.height
  const move = f.action as StoopAttack
  const attack = STOOP_MOVES[move]
  if (guard) {
    if (distance > 58 || h > 142) return false
  } else {
    if (!attack || distance > moveReach(pick, move)) return false
    const active = f.actionFrame - windup(pick, move)
    if (active < 0 || active >= attack.active + 6) return false
    if (attack.level === "low" ? h > 86 : h < 28 || h > 164) return false
  }
  const low = !guard && attack.level === "low"
  const spike = !guard && attack.level === "overhead"
  const kick = !guard && (move === "kick" || move === "airKick")
  const power = spike ? 42 : kick ? 28 : low ? 18 : 13
  b.charge = guard ? Math.max(0, b.charge - 6) : Math.min(100, b.charge + power + (followUp ? 25 : 0))
  b.setTicks = 0
  b.rally++
  b.best = Math.max(b.best, b.rally)
  if (f === s.player) s.score += 10 + b.charge
  f.contact = guard ? "blocked" : "hit"
  s.impact = { x:b.x, y:300-b.height, blocked:guard, counter:spike, age:0, playerHp:s.player.hp, cpuHp:s.cpu.hp }
  if (guard) {
    // Stay in reach for a second touch. Without one the soft lob carries over.
    if (f === s.cpu) {
      send(b, 105, 185, 80)
      return true
    }
    b.setTicks = 90
    send(b, 535, 188, b.setTicks)
    b.vx *= .12
    s.callout = "Set! Jump + kick"
    s.calloutTime = 42
    return true
  }
  s.callout = ""
  const depth = low ? 250 : spike ? 160 : kick ? 74 : 112
  const target = f.facing === 1 ? 640 - depth : depth
  const pace = (spike ? 8.5 : kick ? 7 : 5.4) + b.charge * .027
  const duration = Math.max(35, Math.round(Math.abs(target - b.x) / (f === s.cpu ? pace * .96 : pace)))
  send(b, target, spike ? b.height : low ? 122 : kick ? 158 : 215, duration)
  return true
}

// Read the landing mark and start the same moves available to a player.
// Earlier swings work on high lobs but leave openings for fast, low or short shots.
function rival(s: StoopState, b: StoopBall) {
  if (b.serve) return STOOP_IDLE
  const target = b.vx > 0 ? Math.min(530, b.landing + 34) : 508
  const gap = s.cpu.x - b.x
  if (b.vx > 0 && !s.cpu.duration && gap > 0) {
    const kick = s.aiBeat % 3 !== 1
    const move = kick ? "kick" : "jab"
    const lead = windup(s.rival, move) * b.vx
    // The rival reads a slow set easily. A charged short spike catches them
    // near the baseline until they anticipate it on every third approach.
    const shortSpike = b.landing < 500 && b.charge >= STOOP_HOT
    const timing = b.setTicks ? 8 : shortSpike && s.aiBeat % 3 !== 2 ? 75 : [18, 0, 38, 78, 14, 42, 10][s.aiBeat % 7]
    if (gap <= 88 + lead - timing && b.height + b.vy * windup(s.rival, move) <= 164) {
      s.aiBeat++
      return { ...STOOP_IDLE, punch: !kick, kick }
    }
  }
  return { ...STOOP_IDLE, left: s.cpu.x > target + 4, right: s.cpu.x < target - 4 }
}

function point(s: StoopState, b: StoopBall, f: StoopFighter, drop: boolean) {
  const damage = (drop ? 12 : 15) + Math.round(b.charge * .25)
  f.hp = Math.max(0, f.hp - damage)
  f.wornTime = 30
  beginStoopAction(f, f.hp ? "hurt" : "down", 18)
  f.vx = -f.facing * (b.charge >= STOOP_HOT ? 1 : 3)
  if (!drop && b.charge >= STOOP_HOT) f.vy = 6
  s.callout = drop ? "Dropped!" : b.charge >= STOOP_HOT ? "Burn!" : "Hit!"
  s.calloutTime = 40
  s.impact = { x:b.x, y:300-b.height, blocked:false, counter:false, age:0, playerHp:s.player.hp, cpuHp:s.cpu.hp }
  b.vx = b.vy = 0
  b.setTicks = 0
  b.serve = 66
  s.round++
}

function advanceBall(b: StoopBall) {
  b.x += b.vx
  b.height += b.vy - .5 * b.gravity
  b.vy -= b.gravity
}

export function stepStoopBall(s: StoopState, input: StoopInput, opponent?: StoopInput) {
  const b = s.ball
  if (!b || s.winner) return
  s.frame++
  s.phaseFrame++
  if (s.phase === "intro") {
    s.prompt = String(Math.ceil(--b.serve / 30))
    if (!b.serve) {
      s.phase = "fight"
      s.phaseFrame = 0
      serve(s, b)
    }
    return
  }
  if (s.impact && ++s.impact.age > 10) s.impact = null
  if (s.calloutTime && !--s.calloutTime) s.callout = ""
  // A thumb can still be on Guard when the jump for the second touch starts.
  // Prioritize the smash over the ladder's Guard + Up sidestep in that window.
  const strikeSet = b.setTicks && b.x < mid && (input.up || input.punch || input.kick)
  moveStoopFighter(s.player, strikeSet ? { ...input, guard:false } : input, s.pick)
  moveStoopFighter(s.cpu, opponent ?? rival(s, b), s.rival)
  s.player.x = Math.min(275, Math.max(54, s.player.x))
  s.cpu.x = Math.min(586, Math.max(365, s.cpu.x))
  if (b.serve) {
    if (b.serve === 66) send(b, 440, 209, b.serve, 110)
    advanceBall(b)
    if (!--b.serve) serve(s, b)
  } else {
    // A guarded ball floats first, then picks up speed toward the far baseline.
    if (b.setTicks && b.vx > 0) {
      const remaining = b.setTicks--
      const mean = (b.landing - b.x) / remaining
      b.vx += 2 * (mean - b.vx) / (remaining + 1)
    }
    advanceBall(b)
    const left = b.vx < 0
    const f = left ? s.player : s.cpu
    const gap = (b.x - f.x) * f.facing
    if (b.height <= radius + 1e-6) {
      b.height = radius
      point(s, b, f, true)
    } else if (b.setTicks && !left && b.x < mid) {
      returnShot(s, b, s.player, s.pick, b.x - s.player.x)
    } else if ((b.x - mid) * f.facing <= 0) {
      const hit = returnShot(s, b, f, left ? s.pick : s.rival, gap)
      if (!hit && Math.abs(gap) <= 33 && b.height <= f.height + (f.crouching ? 78 : 143) && b.height + radius >= f.height) {
        point(s, b, f, false)
      }
    }
  }
  s.seconds = 60 - Math.floor(s.phaseFrame / 60)
  if (!s.seconds || !s.player.hp || !s.cpu.hp) {
    const difference = s.player.hp - s.cpu.hp
    s.winner = difference > 0 ? "player" : difference < 0 ? "cpu" : "draw"
    s.phase = difference > 0 ? "won" : difference < 0 ? "lost" : "round"
    s.phaseFrame = 0
    s.prompt = !s.player.hp || !s.cpu.hp ? "K.O." : difference ? "Time!" : "Draw"
    s.callout = ""
  }
}
