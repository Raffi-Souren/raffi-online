/** A two-fighter sparring ladder. Every call advances one 60 Hz tick. Coordinates
 * are in a 640 × 360 yard. Heights are measured up from the floor at y=300. */
export interface StoopInput {
  left: boolean
  right: boolean
  up: boolean
  down: boolean
  punch: boolean
  kick: boolean
  guard: boolean
}

export const STOOP_IDLE: StoopInput = {
  left: false, right: false, up: false, down: false, punch: false, kick: false, guard: false,
}

export const STOOP_RIVALS = [
  { name: "Tempo Lin", style: "Fast hands", perk: "Jabs deal +2 damage", tip: "Duck her jab. Sweep as she steps in." },
  { name: "Nico Cruz", style: "Long reach", perk: "Longer standing kicks", tip: "Let the kick miss, then step in and punch." },
  { name: "Pia West", style: "Footwork", perk: "Air kicks deal +4 damage", tip: "Guard high on jump-ins. Guard low on sweeps." },
  { name: "Dez Cole", style: "Counterfighter", perk: "Counters deal +4 damage", tip: "Mix up low kicks and jump-ins to open his guard." },
] as const

export const STOOP_CAST = [
  { name: "Sonny Wax", style: "All-rounder", perk: "Balanced • launcher combos", tip: "Duck the jab to stop his launch. Watch for low kicks." },
  ...STOOP_RIVALS,
  { name: "Kit", style: "Bike messenger", perk: "25% faster footwork", tip: "Check the quick jab, then catch Kit with a low kick." },
  { name: "Roar", style: "Lion power", perk: "Kicks deal +3 damage", tip: "Back off as he kicks. Close the gap while he recovers." },
  { name: "Stripes", style: "Tiger speed", perk: "Attacks start 2 frames sooner", tip: "Block the jump-in high, then watch for a sweep." },
  { name: "Jet", style: "Falcon agility", perk: "Twice the air steering", tip: "Step back from his dive and kick as he lands." },
  { name: "Knox", style: "Rhino power", perk: "Take 2 less damage per hit", tip: "Bait his long kick and hit low as he recovers." },
  { name: "Vega", style: "Sweep specialist", perk: "Sweeps deal +5 damage", tip: "Duck the punches. Hop over her sweep." },
  { name: "Circuit", style: "Road racer", perk: "Recover sooner after a block", tip: "Draw out the counter, then sweep under the guard." },
] as const

// A challenger inherits the rhythm of that venue. Sonny's original four are
// unchanged. The two alternate cards cover the rest of the roster.
export function rivalFor(pick: number, stage: number) {
  if (!pick) return stage + 1
  const local = [5, 6, 7, pick === 4 ? 0 : 4][stage]
  const visitor = [10, 9, 8, 11][stage]
  return pick <= 4 || pick === visitor ? local : visitor
}

export const STOOP_MOVES = {
  jab:      { start: 4,  active: 4,  duration: 20, reach: 94,  damage: 7,  level: "high" },
  kick:     { start: 9,  active: 6,  duration: 32, reach: 134, damage: 14, level: "high" },
  low:      { start: 6,  active: 4,  duration: 21, reach: 82,  damage: 6,  level: "low" },
  sweep:    { start: 12, active: 5,  duration: 40, reach: 119, damage: 12, level: "low" },
  airPunch: { start: 4,  active: 8,  duration: 18, reach: 102, damage: 10, level: "overhead" },
  airKick:  { start: 7,  active: 12, duration: 26, reach: 127, damage: 15, level: "overhead" },
} as const

export type StoopAttack = keyof typeof STOOP_MOVES
export type StoopAction = StoopAttack | "idle" | "walk" | "jump" | "crouch" | "guard" | "hurt" | "block" | "down" | "sidestep" | "backdash" | "wall"
export type StoopPhase = "intro" | "fight" | "round" | "match" | "won" | "lost"

export interface StoopFighter {
  x: number
  /** Offset towards the fight camera in the same units as x and height. */
  depth: number
  backWindow: number
  wallPush: boolean
  height: number
  vx: number
  vy: number
  facing: 1 | -1
  hp: number
  /** Health still lit as just lost. A combo adds to it before it drains. */
  worn: number
  wornTime: number
  wins: number
  combo: number
  comboTime: number
  action: StoopAction
  actionFrame: number
  duration: number
  crouching: boolean
  /** One contact per move. Only a clean hit can cancel into a follow-up. */
  contact: "hit" | "blocked" | null
  launcher: boolean
  queued: "punch" | "kick" | null
  queueTime: number
  last: StoopInput
}

export interface StoopBall {
  x: number
  height: number
  vx: number
  vy: number
  gravity: number
  setTicks?: number
  charge: number
  rally: number
  best: number
  serve: number
  landing: number
}

export interface StoopState {
  ball?: StoopBall
  phase: StoopPhase
  frame: number
  phaseFrame: number
  stage: number
  pick: number
  rival: number
  round: number
  seconds: number
  player: StoopFighter
  cpu: StoopFighter
  winner: "player" | "cpu" | "draw" | null
  prompt: string
  score: number
  checkpoint: number
  callout: string
  calloutTime: number
  impact: {
    x: number; y: number; blocked: boolean; counter: boolean; age: number
    playerHp: number; cpuHp: number
  } | null
  aiWait: number
  aiBeat: number
}

function fighter(x: number, facing: 1 | -1, wins = 0): StoopFighter {
  return {
    x, facing, wins, depth: 0, backWindow: 0, wallPush: false, hp: 100, worn: 100, wornTime: 0, height: 0, vx: 0, vy: 0, combo: 0, comboTime: 0,
    action: "idle", actionFrame: 0, duration: 0, crouching: false,
    launcher: false, contact: null, queued: null, queueTime: 0, last: STOOP_IDLE,
  }
}

export function createStoop(pick = 0): StoopState {
  if (!Number.isInteger(pick) || !STOOP_CAST[pick]) pick = 0
  return {
    pick, rival: rivalFor(pick, 0),
    phase: "intro", frame: 0, phaseFrame: 0, stage: 0, round: 1, seconds: 60,
    player: fighter(185, 1), cpu: fighter(455, -1), winner: null, prompt: "Round 1",
    score: 0, checkpoint: 0, callout: "", calloutTime: 0, impact: null, aiWait: 30, aiBeat: 0,
  }
}

/** A draw replays the same round. Retrying a lost match keeps previous wins,
 * but cannot farm points by replaying the same opponent over and over. */
export function advanceStoop(s: StoopState) {
  if (s.phase === "intro" || s.phase === "fight") return
  const next = createStoop(s.pick)
  if (s.phase !== "won") {
    next.stage = s.stage + (s.phase === "match" ? 1 : 0)
    next.rival = rivalFor(s.pick, next.stage)
    next.score = s.phase === "lost" ? s.checkpoint : s.score
    next.checkpoint = s.phase === "match" ? s.score : s.checkpoint
    next.frame = s.frame
    if (s.phase === "round") {
      next.player.wins = s.player.wins
      next.cpu.wins = s.cpu.wins
      next.round = 1 + next.player.wins + next.cpu.wins
      next.prompt = "Round " + next.round
      next.aiBeat = s.aiBeat
    }
  }
  Object.assign(s, next)
}

/** Knocked off the roof next door in Super Mash Bros, Sonny lands on somebody's
 * stoop. One round decides whether he climbs back up. */
export function createBout(seed: number): StoopState {
  const s = createStoop(0)
  s.rival = 1 + Math.abs(Math.trunc(seed)) % (STOOP_CAST.length - 1)
  s.stage = Math.abs(Math.trunc(seed / 3)) % 3
  return s
}

export function boutResult(s: StoopState): "won" | "lost" | null {
  if (s.phase === "intro" || s.phase === "fight" || s.winner === "draw" || !s.winner) return null
  return s.winner === "player" ? "won" : "lost"
}

/** A draw goes again on the same stoop. */
export function advanceBout(s: StoopState) {
  const { rival, stage, frame } = s
  Object.assign(s, createStoop(0), { rival, stage, frame })
}

export { move as moveStoopFighter, begin as beginStoopAction }

function isAttack(action: StoopAction): action is StoopAttack {
  return action in STOOP_MOVES
}

function begin(f: StoopFighter, action: StoopAction, duration = 0) {
  if (action === f.action && !duration && !f.duration) return
  f.action = action
  f.actionFrame = 0
  f.duration = duration
  f.contact = null
  f.launcher = false
  f.wallPush = false
}

function attack(f: StoopFighter, move: StoopAttack, launcher = false) {
  begin(f, move, STOOP_MOVES[move].duration)
  f.launcher = launcher
  f.crouching = STOOP_MOVES[move].level === "low"
  f.queued = null
  if (!f.height) f.vx = 0
}

function move(f: StoopFighter, input: StoopInput, pick: number) {
  if (f.comboTime && !--f.comboTime) f.combo = 0
  if (f.wornTime) f.wornTime--
  else if (f.worn > f.hp) f.worn = Math.max(f.hp, f.worn - 1)
  f.actionFrame++
  // Recovering from a sweep leaves the chest open before the leg comes back.
  releaseSweep(f)
  if (f.duration && f.actionFrame >= f.duration) begin(f, f.height ? "jump" : "idle")

  // Short taps during the last six recovery frames still count.
  if (f.queueTime && !--f.queueTime) f.queued = null
  if ((input.punch && !f.last.punch) || (input.kick && !f.last.kick)) {
    f.queued = input.kick && !f.last.kick ? "kick" : "punch"
    f.queueTime = 6
  }
  const jump = input.up && !f.last.up
  const dir = Number(input.right) - Number(input.left)
  const back = dir === -f.facing && !(dir > 0 ? f.last.right : f.last.left)
  f.last = { ...input }
  if (f.backWindow) f.backWindow--
  if (f.duration || f.height || input.guard || input.down || dir === f.facing || jump) f.backWindow = 0
  if (!f.duration && !f.height) {
    if (input.guard && jump && !input.down) {
      begin(f, "sidestep", 28)
      f.crouching = false
      f.vx = 0
    } else if (back && !input.guard && !input.down && !jump && !input.punch && !input.kick) {
      if (f.backWindow) {
        begin(f, "backdash", 21)
        f.crouching = false
        f.vx = dir * 9
        f.backWindow = 0
      } else f.backWindow = 13
    }
  }
  if (f.action === "sidestep") {
    // Push off, plant and return. The last eight frames are exposed.
    const weight = Math.max(0, Math.min(1, f.actionFrame / 6, (20 - f.actionFrame) / 8))
    f.depth = 48 * weight * weight * (3 - 2 * weight)
    // Once both feet are back in line a fresh punch can catch a missed kick.
    if (f.actionFrame >= 20 && f.queued === "punch" && !input.guard && !input.down) attack(f, "jab")
  } else if (f.depth) {
    // A tracking sweep can interrupt the step without snapping back to the line.
    f.depth = Math.max(0, f.depth - 5)
  }
  if (!f.duration) {
    if (jump && !f.height) {
      f.vy = 11.5
      f.vx = dir * 4.4
    }
    const inAir = f.height > 0 || f.vy > 0
    f.crouching = !inAir && input.down
    if (inAir) {
      begin(f, "jump")
      if (dir) f.vx = pick === 8 ? 0.7 * f.vx + dir * 1.32 : 0.85 * f.vx + dir * 0.66
    } else {
      f.vx = input.guard || f.crouching ? 0 : dir * (dir === f.facing ? 3.7 : 2.8) * (pick === 5 ? 1.25 : 1)
      begin(f, input.guard ? "guard" : f.crouching ? "crouch" : dir ? "walk" : "idle")
    }
    const press = f.queued || (input.punch ? "punch" : input.kick ? "kick" : null)
    if (press && !input.guard) {
      const kick = press === "kick"
      if (inAir) attack(f, kick ? "airKick" : "airPunch")
      else if (f.crouching) attack(f, kick ? "sweep" : "low")
      else attack(f, kick ? "kick" : "jab")
    }
  } else if (f.contact === "hit") {
    if (f.action === "jab" && f.queued === "kick") attack(f, "kick", true)
    else if (f.launcher && f.queued === "punch") {
      // Rise into the launch with a single, short air follow-up.
      f.vy = 6.2
      attack(f, "airPunch")
      f.vx = f.facing * 3
    }
  }
  f.x += f.vx
  if (!f.height && f.vy === 0) {
    if (f.duration) f.vx *= f.action === "backdash" && f.actionFrame < 12 ? 0.9 : 0.76
  } else {
    f.height += f.vy
    f.vy -= 0.52
    if (f.height <= 0) {
      f.height = f.vy = f.vx = 0
      if (f.action === "airKick" || f.action === "airPunch") begin(f, "idle", 6)
    }
  }
}

function releaseSweep(f: StoopFighter) {
  if (f.action === "sweep" && f.actionFrame >= 26) f.crouching = false
}

function separate(a: StoopFighter, b: StoopFighter) {
  const left = a.x < b.x ? a : b, right = left === a ? b : a
  left.x = Math.max(40, Math.min(left.x, 600))
  right.x = Math.max(40, Math.min(right.x, 600))
  if (right.x - left.x < 56 && Math.abs(left.height - right.height) < 84) {
    const middle = Math.max(68, Math.min(572, (left.x + right.x) / 2))
    left.x = middle - 28
    right.x = middle + 28
  }
  if (!isAttack(left.action)) left.facing = 1
  if (!isAttack(right.action)) right.facing = -1
}

// Perks are player options. CPU move data stays fixed so the original
// challengers keep their timing, damage and punish windows.
export function windup(pick: number, attack: StoopAttack): number {
  return STOOP_MOVES[attack].start - (pick === 7 ? 2 : 0)
}

export function moveReach(pick: number, attack: StoopAttack): number {
  return STOOP_MOVES[attack].reach + (pick === 2 && attack === "kick" ? 14 : 0)
}

function bonus(pick: number, attack: StoopAttack, counter: boolean) {
  switch (pick) {
    case 1: return attack === "jab" ? 2 : 0
    case 3: return attack === "airKick" ? 4 : 0
    case 4: return counter ? 4 : 0
    case 6: return attack === "kick" || attack === "airKick" || attack === "sweep" ? 3 : 0
    case 10: return attack === "sweep" ? 5 : 0
    default: return 0
  }
}

function contact(a: StoopFighter, d: StoopFighter, pick: number, defender: number) {
  if (!isAttack(a.action) || a.contact || d.action === "down") return null
  const move = STOOP_MOVES[a.action]
  const range = (d.x - a.x) * a.facing
  const reach = moveReach(pick, a.action)
  const start = windup(pick, a.action)
  if (range < 0 || range > reach || a.actionFrame < start || a.actionFrame >= start + move.active) return null
  if (d.depth >= 32 && d.action === "sidestep" && a.action !== "sweep" && move.level !== "overhead") return null
  const low = move.level === "low"
  const top = d.height + (d.crouching ? 83 : 139)
  const hit = move.level === "overhead" ? Math.min(top, a.height + 55)
    : low ? (a.action === "low" ? 42 : 21) : 96
  if (hit < d.height || hit > top || (move.level === "overhead" && top < a.height + 8)) return null
  const blocked = (d.action === "guard" || d.action === "block") && d.crouching === low
  const counter = isAttack(d.action) && d.actionFrame < windup(defender, d.action)
  const punish = (isAttack(d.action) && d.actionFrame >= windup(defender, d.action) + STOOP_MOVES[d.action].active)
    || (d.action === "sidestep" && d.actionFrame >= 20) || (d.action === "backdash" && d.actionFrame >= 12)
  return { attack: a.action, launcher: a.launcher, blocked, counter, punish, y: 300 - hit }
}

function strike(s: StoopState, a: StoopFighter, d: StoopFighter, hit: NonNullable<ReturnType<typeof contact>>) {
  const { attack, counter, blocked, launcher, punish } = hit
  const player = a === s.player
  const follow = d.action === "hurt" && d.height > 0
  const armor = !player && s.pick === 9 ? 2 : 0
  const damage = STOOP_MOVES[attack].damage + (counter ? 3 : punish ? 2 : 0) + bonus(player ? s.pick : 0, attack, counter) - armor
  // Preserve both bars from before either hit of a simultaneous trade.
  const trade = s.impact?.age === 0 ? s.impact : null
  s.impact = {
    x: d.x - a.facing * 18, y: hit.y, age: 0, counter, blocked,
    playerHp: trade?.playerHp ?? s.player.hp, cpuHp: trade?.cpuHp ?? s.cpu.hp,
  }
  a.contact = blocked ? "blocked" : "hit"
  if (blocked) {
    begin(d, "block", !player && s.pick === 11 ? 5 : 9)
    d.vx = a.facing * 1.5
    return
  }
  const atWall = d.action === "wall"
  a.combo = d.action === "hurt" || atWall ? a.combo + 1 : 1
  a.comboTime = 46
  d.combo = d.comboTime = 0
  d.hp = Math.max(0, d.hp - damage)
  d.wornTime = 30
  d.crouching = false
  if (player) s.score += damage * 10 + (a.combo - 1) * 50
  const down = !d.hp || attack === "sweep" || follow
  begin(d, down ? "down" : "hurt", down ? 32 : launcher ? 37 : 16)
  d.wallPush = attack === "kick" && !launcher && !down && !atWall && !d.height
  d.vx = a.facing * (launcher ? 0.45 : down || attack === "kick" ? 6 : 1.6)
  if (launcher && !down) d.vy = 8.8
  if (follow) d.vy = Math.min(d.vy, -2)
  s.callout = player && a.combo >= 3 ? "Three hits!" : counter ? "Counter!" : punish ? "Punish!"
    : player && launcher ? "Punch to juggle" : player && attack === "jab" ? "Kick to launch" : ""
  s.calloutTime = 36
}

// The full kick needs a real impact with the boundary. Bounce toward the
// attacker and leave time for one follow-up, never a loop of wall staggers.
function wall(s: StoopState, f: StoopFighter) {
  if (!f.wallPush || (f.vx > 0 ? f.x < 600 : f.x > 40)) return
  begin(f, "wall", 31)
  f.vx = f.x >= 600 ? -1.7 : 1.7
  s.callout = "Wall stagger!"
  s.calloutTime = 31
}

// All rivals use the same move timings and health. Climb by learning each
// venue's rhythm, then spotting which openings the next opponent closes.
export const STOOP_LADDER = [
  { title: "Opener", tip: "Duck the jab and sweep on the way in.",
    rest: 62, reaction: 16, plan: ["jab", "low", "jab", "jab", "sweep"] },
  { title: "Quarterfinal", tip: "Let the long kick miss, then close in.",
    rest: 59, reaction: 10, plan: ["kick", "kick", "sweep", "kick"] },
  { title: "Semifinal", tip: "Block jump-ins high, then watch for the sweep.",
    rest: 44, reaction: 8, plan: ["airKick", "sweep", "airPunch", "jab"] },
  { title: "Final", tip: "Bait a counter. Block the jab to stop the launch.",
    rest: 36, reaction: 6, plan: ["low", "sweep", "jab", "kick"] },
] as const

function rivalInput(s: StoopState): StoopInput {
  const a = s.cpu, p = s.player
  const { plan, rest, reaction } = STOOP_LADDER[s.stage]
  const next = plan[s.aiBeat % plan.length]
  const gap = Math.abs(a.x - p.x)
  const forward = { ...STOOP_IDLE, left: a.facing < 0, right: a.facing > 0 }
  if (s.aiWait > 0) s.aiWait--
  if (a.duration) {
    // Late rivals get the player's same cancel windows and only commit
    // to the next move once their last strike has actually connected.
    if (a.contact === "hit" && s.stage >= 2) {
      if (a.action === "jab" && a.actionFrame >= 7) return { ...STOOP_IDLE, kick: true }
      if (s.stage === 3 && a.launcher && a.actionFrame >= 11) return { ...STOOP_IDLE, punch: true }
    }
    if (s.stage >= 2 && a.action === "block" && a.actionFrame === a.duration - 1 && gap <= STOOP_MOVES.kick.reach) {
      // Counter from guard on the first legal frame, leaving a gap after it.
      s.aiWait = rest
      const close = gap <= STOOP_MOVES.jab.reach
      return { ...STOOP_IDLE, punch: close, kick: !close, down: p.crouching }
    }
    return STOOP_IDLE
  }
  if (a.height) {
    if (next !== "airKick" && next !== "airPunch") return STOOP_IDLE
    if (a.vy > 1 || gap > 122) return gap > 95 ? forward : STOOP_IDLE
  } else {
    if (gap > 180) return forward
    // React to the previous tick's visible wind-up, never the current
    // input. A jab lands before even the last opponent can see it.
    if (isAttack(p.action) && p.actionFrame >= reaction &&
        p.actionFrame < windup(s.pick, p.action) + STOOP_MOVES[p.action].active &&
        gap <= moveReach(s.pick, p.action)) {
      return { ...STOOP_IDLE, guard: true, down: p.crouching }
    }
    if (s.aiWait) {
      if (s.stage === 3 && s.aiBeat && gap < 140 && s.aiWait > 12) return { ...STOOP_IDLE, guard: true }
      if (s.stage === 1 && gap < 82 && s.aiWait > 15) return { ...STOOP_IDLE, left: forward.right, right: forward.left }
      return STOOP_IDLE
    }
    if (next === "airKick" || next === "airPunch") return { ...(gap > 140 ? forward : STOOP_IDLE), up: true }
    if (gap > STOOP_MOVES[next].reach - 4) return forward
  }
  s.aiBeat++
  s.aiWait = rest + (s.aiBeat % 3) * 5
  const kick = next === "kick" || next === "sweep" || next === "airKick"
  return { ...STOOP_IDLE, down: next === "low" || next === "sweep", kick, punch: !kick }
}

function settle(s: StoopState) {
  s.winner = s.player.hp === s.cpu.hp ? "draw" : s.player.hp > s.cpu.hp ? "player" : "cpu"
  if (s.winner !== "draw") s[s.winner].wins++
  const win = s.player.wins === 2
  s.phase = s.cpu.wins === 2 ? "lost" : win ? (s.stage === STOOP_RIVALS.length - 1 ? "won" : "match") : "round"
  if (s.winner === "player") s.score += 300 + s.seconds * 5
  s.prompt = s.winner === "draw" ? "Draw" : s.winner === "player" ? "Round won" : "Round lost"
  s.phaseFrame = 0
  s.callout = ""
  // A knockout drains its last chunk during the finish. The clock has none.
  if (s.player.hp && s.cpu.hp) for (const f of [s.player, s.cpu]) f.worn = f.hp
}

// Project the last hit from a frozen result. Only the presentation clock
// advances, so redrawing or skipping ahead never awards a second win.
export const STOOP_FINISH_FRAMES = 60

export function stoopFinishFrame(s: StoopState, elapsed: number): StoopState {
  if (!s.winner || (s.player.hp && s.cpu.hp) || elapsed <= 0) return s
  const phaseFrame = Math.min(STOOP_FINISH_FRAMES, elapsed)
  const t = Math.max(0,phaseFrame-4)
  function release(f: StoopFighter): StoopFighter {
    const pose = { ...f, depth:f.depth*Math.max(0,1-t/18), worn:Math.max(f.hp,f.worn-Math.max(0,phaseFrame-18)*2.5) }
    if (f.hp) {
      pose.actionFrame += t
      releaseSweep(pose)
      pose.height = f.height*Math.max(0,1-(t/20)**2)
      if (pose.actionFrame >= pose.duration) {
        begin(pose,"idle")
        pose.crouching = false
      }
    } else {
      const flight = Math.min(1,t/32)
      const slide = Math.min(1,t/39)
      pose.x = Math.max(40,Math.min(600,f.x-f.facing*75*slide*(2-slide)))
      pose.height = f.height*(1-flight*flight) + 92*flight*(1-flight)
      // Use the down pose's first eleven frames to roll onto the mat.
      pose.actionFrame = 11*flight
    }
    return pose
  }
  const impact = s.impact && phaseFrame <= 10 ? { ...s.impact, age:phaseFrame } : null
  return { ...s, phaseFrame, player:release(s.player), cpu:release(s.cpu), impact }
}

export function stepStoop(s: StoopState, input: StoopInput, opponent?: StoopInput) {
  if (s.phase !== "intro" && s.phase !== "fight") return
  s.frame++
  s.phaseFrame++
  if (s.phase === "intro") {
    s.prompt = s.phaseFrame < 60 ? "Round " + s.round : "Fight!"
    if (s.phaseFrame >= 90) {
      s.phase = "fight"
      s.phaseFrame = 0
      s.prompt = ""
    }
    return
  }
  if (s.impact && ++s.impact.age > 10) s.impact = null
  if (s.calloutTime && !--s.calloutTime) s.callout = ""
  const { player, cpu } = s
  const other = opponent ?? rivalInput(s)
  move(player, input, s.pick)
  move(cpu, other, 0)
  separate(player, cpu)
  if (!player.actionFrame && (player.action === "sidestep" || player.action === "backdash")) {
    s.callout = player.action === "sidestep" ? "Sidestep" : "Backdash"
    s.calloutTime = player.duration
  }
  wall(s, player)
  wall(s, cpu)
  // Read both attacks before applying either. Trades and double knockdowns
  // must not depend on which fighter happens to step first.
  const hit = contact(player, cpu, s.pick, 0), reply = contact(cpu, player, 0, s.pick)
  if (hit) strike(s, player, cpu, hit)
  if (reply) strike(s, cpu, player, reply)
  s.seconds = 60 - Math.floor(s.phaseFrame / 60)
  if (s.seconds <= 0 || !player.hp || !cpu.hp) settle(s)
}
