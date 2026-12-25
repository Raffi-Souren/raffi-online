/**
 * Dead Wax: a pocket noir shooter on a 160×144, four-shade screen.
 *
 * Someone broke into Raf's Records and took a one-of-one test pressing.
 * Four tracks of rain, crates and bootleggers to get it back. Side-on:
 * jump across crates, crouch, fire an eight-round clip, and dive. A dive
 * slows the world while the meter lasts, so the hero moves at nearly full
 * speed through everyone else's half-speed night.
 *
 * Everything here is pure and deterministic: the component feeds input and
 * real seconds, the renderer draws the state, and the tests drive it.
 */

export const DW_W = 160
export const DW_H = 144
/** Feet line. Heights below are screen rows; smaller is higher. */
export const DW_FLOOR = 120
/** Chest-high shots: over a crouch, a dive or a crate. */
export const DW_HIGH = 105
/** Waist-high: stops at a crate, hits a crouch. */
export const DW_MID = 110
/** Knee-high: stops at a crate, hits anyone not standing behind one. */
export const DW_LOW = 115
/** Ankle sweep: only a dive clears it. */
export const DW_SWEEP = 118
export const DW_CLIP = 8
export const DW_CRATE_TOP = 108
const CRATE_HALF = 7
const BODY_HALF = 4
const WALK = 42
const CRATE_HEIGHT = DW_FLOOR - DW_CRATE_TOP
const JUMP_SPEED = 126
const AIR_SPEED = 58
const GRAVITY = 352
const COFFEE_HP = 35
const DIVE_SPEED = 95
const DIVE_TIME = 0.55
const PRONE_TIME = 0.35
const FIRE_GAP = 0.2
const RELOAD = 1.1
const PLAYER_BULLET = 260
/** World speed while the meter runs; the hero keeps most of his. */
export const DW_SLOW_WORLD = 0.3
const SLOW_HERO = 0.8
const METER_DRAIN = 28
const METER_REFILL = 2
const KILL_METER = 22
const WAKE = 132

export type DwPhase = "ready" | "story" | "playing" | "paused" | "cleared" | "dying" | "lost" | "won"
export type DwPosture = "stand" | "crouch" | "dive" | "prone"
export type DwEnemyKind = "lookout" | "heavy" | "runner" | "boss"
export type DwScene = "shop" | "sleeve" | "van" | "plant" | "roof" | "club" | "groove" | "dawn"
export type DwBackdrop = "docks" | "plant" | "roof" | "club"

export interface DwPanel {
  scene: DwScene
  caption: string
}

export interface DwChapter {
  title: string
  place: string
  backdrop: DwBackdrop
  length: number
  crates: number[]
  coffee: number[]
  record: number
  enemies: [DwEnemyKind, number][]
  /** The comic panels before this track starts. */
  before: DwPanel[]
}

export interface DwEnemy {
  id: number
  kind: DwEnemyKind
  x: number
  hp: number
  maxHp: number
  facing: 1 | -1
  mode: "wait" | "aim" | "rest" | "run" | "stagger"
  timer: number
  /** What the next shot will be, shown as the tell over their head. */
  aim: "high" | "low" | "spread" | "burst" | "sweep" | null
  /** Patterns finished (the Collector alternates on it). */
  burst: number
  /** Shots left in the pattern being fired. */
  left: number
  flash: number
  /** Seconds since going down, or -1 while standing. */
  down: number
  awake: boolean
}

export interface DwBullet {
  x: number
  y: number
  vx: number
  vy?: number
  owner: "player" | "enemy"
  damage: number
  life: number
}

export interface DwSpark {
  x: number
  y: number
  t: number
}

export interface DwInput {
  /** -1 left … 1 right. */
  move: number
  /** One press: jump. Hold crouch in the air for a quick landing. */
  jump: boolean
  crouch: boolean
  /** Held: fires at the gun's own pace. */
  fire: boolean
  /** One press: dive. */
  dive: boolean
  /** Held: slow the world while the meter lasts. */
  slow: boolean
  /** One press: reload early. */
  reload: boolean
}

/** Slide across the whole pad with one thumb, leaving the other free to fire. */
export function dwPad(x: number, y: number) {
  return { move: x < 1 / 3 ? -1 : x > 2 / 3 ? 1 : 0, jump: y < 0.32, crouch: y > 0.68 }
}

export const DW_IDLE: DwInput = { move: 0, jump: false, crouch: false, fire: false, dive: false, slow: false, reload: false }

export interface DwState {
  phase: DwPhase
  chapter: number
  story: DwPanel[]
  panel: number
  storyEnds: "chapter" | "won"
  time: number
  phaseTime: number
  x: number
  facing: 1 | -1
  /** Foot height above the pavement, in screen pixels. */
  lift: number
  rise: number
  stride: number
  posture: DwPosture
  diveDir: 1 | -1
  postureTime: number
  health: number
  clip: number
  reload: number
  cooldown: number
  hurt: number
  meter: number
  slowed: boolean
  length: number
  cam: number
  crates: number[]
  coffee: { x: number; taken: boolean }[]
  coffeeGain: number
  coffeeTime: number
  record: { x: number; found: boolean }
  enemies: DwEnemy[]
  bullets: DwBullet[]
  sparks: DwSpark[]
  score: number
  kills: number
  styleKills: number
  records: boolean[]
  /** Score, kills and records when this track began: a retry goes back to them. */
  checkpoint: { score: number; kills: number; styleKills: number; records: boolean[] }
  backup: boolean
  shots: number
  enemyShots: number
  hits: number
  message: string
  messageTime: number
  nextId: number
}

export const DW_CHAPTERS: DwChapter[] = [
  {
    title: "TRACK 1",
    place: "CANAL STREET",
    backdrop: "docks",
    length: 720,
    crates: [150, 300, 420, 580],
    coffee: [365],
    record: 8,
    enemies: [["lookout", 225], ["lookout", 340], ["runner", 480], ["lookout", 530], ["heavy", 650]],
    before: [
      { scene: "shop", caption: "RAIN ON CANAL STREET. THE SHOP WAS DARK. THE LOCK WAS NOT." },
      { scene: "sleeve", caption: "ONE TEST PRESSING. NO LABEL. MY NAME SCRATCHED IN THE DEAD WAX. GONE." },
      { scene: "van", caption: "A WHITE VAN, NO PLATES. BY MORNING THERE WOULD BE A THOUSAND COPIES." },
    ],
  },
  {
    title: "TRACK 2",
    place: "THE PRESSING PLANT",
    backdrop: "plant",
    length: 880,
    crates: [120, 260, 385, 525, 655, 790],
    coffee: [300, 600],
    record: 700,
    enemies: [
      ["lookout", 200], ["heavy", 335], ["runner", 420], ["lookout", 460],
      ["lookout", 590], ["runner", 640], ["heavy", 750], ["lookout", 835],
    ],
    before: [
      { scene: "van", caption: "THE DRIVER TALKED BEFORE HE RAN. A PLANT IN QUEENS. PRESSES ALL NIGHT." },
      { scene: "plant", caption: "HOT VINYL SMELLS LIKE A BAD IDEA. I KNEW THE SMELL." },
    ],
  },
  {
    title: "TRACK 3",
    place: "ROOFTOPS",
    backdrop: "roof",
    length: 960,
    crates: [140, 290, 435, 600, 760, 880],
    coffee: [380, 700],
    record: 520,
    enemies: [
      ["runner", 200], ["lookout", 255], ["lookout", 355], ["heavy", 480], ["runner", 545],
      ["runner", 565], ["lookout", 680], ["heavy", 810], ["lookout", 920],
    ],
    before: [
      { scene: "plant", caption: "STAMPERS STILL WARM. NO COPIES YET. THE MASTER WAS ALREADY UPTOWN." },
      { scene: "roof", caption: "THE ONLY WAY ACROSS WAS UP. THE RAIN CAME IN SIDEWAYS." },
    ],
  },
  {
    title: "TRACK 4",
    place: "THE COLLECTOR",
    backdrop: "club",
    length: 660,
    crates: [120, 265, 405, 525],
    coffee: [215, 470],
    record: 335,
    enemies: [["lookout", 185], ["heavy", 300], ["lookout", 365], ["boss", 610]],
    before: [
      { scene: "club", caption: "THE COLLECTOR RAN A CLUB WHERE NOBODY DANCED. HE BOUGHT RECORDS TO KEEP THEM QUIET." },
      { scene: "club", caption: "HIGH SHOTS, DUCK. LOW SWEEP, DIVE. I'D HEARD HOW HE WORKED." },
    ],
  },
]

export const DW_ENDING: DwPanel[] = [
  { scene: "groove", caption: "NOT A SCRATCH ON IT. MY NAME STILL IN THE RUN-OUT." },
  { scene: "dawn", caption: "SOME RECORDS ARE FOR SHELVES. THIS ONE WAS FOR THE ROOM. I PLAYED IT AT SIX A.M." },
]

const ENEMY_HP: Record<DwEnemyKind, number> = { lookout: 2, heavy: 4, runner: 1, boss: 24 }

/** Rows each posture covers, top to bottom. */
export function dwSpan(posture: DwPosture): [number, number] {
  if (posture === "crouch") return [107, DW_FLOOR]
  if (posture === "dive") return [109, 117]
  if (posture === "prone") return [113, DW_FLOOR]
  return [98, DW_FLOOR]
}

export function dwEnemySpan(kind: DwEnemyKind): [number, number] {
  return kind === "boss" ? [94, DW_FLOOR] : [98, DW_FLOOR]
}

function muzzle(posture: DwPosture) {
  return posture === "stand" ? DW_HIGH : posture === "crouch" ? DW_LOW : 113
}

export function createDeadWax(): DwState {
  return {
    phase: "ready",
    chapter: 0,
    story: [],
    panel: 0,
    storyEnds: "chapter",
    time: 0,
    phaseTime: 0,
    x: 24,
    facing: 1,
    lift: 0,
    rise: 0,
    stride: 0,
    posture: "stand",
    diveDir: 1,
    postureTime: 0,
    health: 100,
    clip: DW_CLIP,
    reload: 0,
    cooldown: 0,
    hurt: 0,
    meter: 100,
    slowed: false,
    length: DW_CHAPTERS[0].length,
    cam: 0,
    crates: [],
    coffee: [],
    coffeeGain: 0,
    coffeeTime: 0,
    record: { x: 0, found: false },
    enemies: [],
    bullets: [],
    sparks: [],
    score: 0,
    kills: 0,
    styleKills: 0,
    records: DW_CHAPTERS.map(() => false),
    checkpoint: { score: 0, kills: 0, styleKills: 0, records: DW_CHAPTERS.map(() => false) },
    backup: false,
    shots: 0,
    enemyShots: 0,
    hits: 0,
    message: "",
    messageTime: 0,
    nextId: 1,
  }
}

function say(s: DwState, message: string, seconds = 1.6) {
  s.message = message
  s.messageTime = seconds
}

function makeEnemy(s: DwState, kind: DwEnemyKind, x: number, awake = false): DwEnemy {
  return {
    id: s.nextId++,
    kind,
    x,
    hp: ENEMY_HP[kind],
    maxHp: ENEMY_HP[kind],
    facing: -1,
    mode: kind === "runner" ? "run" : "wait",
    // Stagger the first shots so a room never fires as one.
    timer: 0.5 + (s.nextId % 3) * 0.35,
    aim: null,
    burst: 0,
    left: 0,
    flash: 0,
    down: -1,
    awake,
  }
}

/** A new run: the opening panels, then Track 1. */
export function startDeadWax(s: DwState) {
  Object.assign(s, createDeadWax())
  s.phase = "story"
  s.story = DW_CHAPTERS[0].before
  s.panel = 0
  s.storyEnds = "chapter"
}

export function loadChapter(s: DwState, index: number) {
  const chapter = DW_CHAPTERS[index]
  s.chapter = index
  s.length = chapter.length
  s.crates = [...chapter.crates]
  s.coffeeGain = s.coffeeTime = 0
  s.lift = s.rise = s.stride = 0
  s.coffee = chapter.coffee.map((x) => ({ x, taken: false }))
  s.record = { x: chapter.record, found: s.records[index] }
  s.enemies = []
  for (const [kind, x] of chapter.enemies) s.enemies.push(makeEnemy(s, kind, x))
  s.bullets = []
  s.sparks = []
  s.x = 24
  s.facing = 1
  s.posture = "stand"
  s.postureTime = 0
  s.health = Math.max(s.health, 60)
  s.clip = DW_CLIP
  s.reload = 0
  s.cooldown = 0
  s.hurt = 0
  s.meter = 100
  s.slowed = false
  s.cam = 0
  s.backup = false
  s.phase = "playing"
  s.phaseTime = 0
  s.checkpoint = { score: s.score, kills: s.kills, styleKills: s.styleKills, records: [...s.records] }
  say(s, `${chapter.title} - ${chapter.place}`, 2.2)
}

/** The next comic panel, or into the track (or the credits) after the last. */
export function advanceStory(s: DwState) {
  if (s.phase !== "story") return
  s.panel += 1
  if (s.panel < s.story.length) return
  if (s.storyEnds === "won") {
    s.phase = "won"
    s.phaseTime = 0
    return
  }
  loadChapter(s, s.chapter)
}

export function skipStory(s: DwState) {
  if (s.phase !== "story") return
  s.panel = s.story.length - 1
  advanceStory(s)
}

/** After a loss: the same track again from its start, at full health. */
export function retryChapter(s: DwState) {
  if (s.phase !== "lost") return
  s.score = s.checkpoint.score
  s.kills = s.checkpoint.kills
  s.styleKills = s.checkpoint.styleKills
  s.records = [...s.checkpoint.records]
  s.health = 100
  loadChapter(s, s.chapter)
}

function crateAt(s: DwState, x: number, half: number) {
  return s.crates.find((crate) => Math.abs(x - crate) < CRATE_HALF + half)
}

/** The first crate between two x positions that a shot at this height would hit. */
function crateBetween(s: DwState, from: number, to: number, y: number) {
  if (y < DW_CRATE_TOP) return undefined
  const lo = Math.min(from, to),
    hi = Math.max(from, to)
  let best: number | undefined
  for (const crate of s.crates) {
    if (crate + CRATE_HALF < lo || crate - CRATE_HALF > hi) continue
    if (best === undefined || Math.abs(crate - from) < Math.abs(best - from)) best = crate
  }
  return best
}

export function dwAlive(s: DwState) {
  return s.enemies.filter((enemy) => enemy.down < 0)
}

function fire(s: DwState) {
  if (s.cooldown > 0 || s.reload > 0 || s.posture === "prone") return false
  if (s.clip <= 0) {
    s.reload = RELOAD
    return false
  }
  s.clip -= 1
  s.cooldown = FIRE_GAP
  s.shots += 1
  const x = s.x + s.facing * 6
  const y = muzzle(s.posture) - s.lift
  // A shot from above cover angles down the street. Pick a slope once
  // on firing, so a runner can still move out of the way.
  let vy = 0
  if (y < DW_HIGH) {
    let range = Infinity
    for (const enemy of s.enemies) {
      const ahead = (enemy.x - x) * s.facing
      if (enemy.down < 0 && ahead > 0 && ahead < range) range = ahead
    }
    vy = PLAYER_BULLET * (DW_HIGH - y) / Math.max(12, range)
  }
  s.bullets.push({ x, y, vx: s.facing * PLAYER_BULLET, vy, owner: "player", damage: 1, life: 0.75 })
  if (s.clip === 0) {
    s.reload = RELOAD
    say(s, "RELOADING", 1)
  }
  return true
}

function enemyShoot(s: DwState, enemy: DwEnemy, y: number, speed: number, damage: number, range: number) {
  const dir = s.x < enemy.x ? -1 : 1
  enemy.facing = dir
  s.enemyShots += 1
  s.bullets.push({ x: enemy.x + dir * 6, y, vx: dir * speed, owner: "enemy", damage, life: range / speed })
}

function hurtPlayer(s: DwState, damage: number) {
  s.health = Math.max(0, s.health - damage)
  s.hurt = 0.35
  s.hits += 1
  if (s.health <= 0 && s.phase === "playing") {
    s.phase = "dying"
    s.phaseTime = 0
    s.posture = "prone"
    s.lift = s.rise = 0
    s.bullets = []
  }
}

function killEnemy(s: DwState, enemy: DwEnemy) {
  enemy.down = 0
  enemy.mode = "wait"
  enemy.aim = null
  s.kills += 1
  if (s.slowed) {
    s.styleKills += 1
    s.score += enemy.kind === "boss" ? 4000 : 200
    say(s, "STYLE X2", 0.9)
  } else s.score += enemy.kind === "boss" ? 2000 : 100
  s.meter = Math.min(100, s.meter + KILL_METER)
}

function updateEnemy(s: DwState, enemy: DwEnemy, dt: number) {
  enemy.flash = Math.max(0, enemy.flash - dt)
  if (enemy.down >= 0) {
    enemy.down += dt
    return
  }
  const dx = s.x - enemy.x,
    distance = Math.abs(dx)
  // Nobody shoots from off the edge of the screen: they wake, and line up
  // a shot, only where Raf can see them.
  const seen = enemy.x > s.cam + 4 && enemy.x < s.cam + DW_W - 4
  if (!enemy.awake && seen && distance < WAKE) enemy.awake = true
  if (!enemy.awake) return
  if (enemy.kind !== "runner" || enemy.mode !== "stagger") enemy.facing = dx < 0 ? -1 : 1

  if (enemy.kind === "runner") {
    if (enemy.mode === "stagger") {
      enemy.timer -= dt
      if (enemy.timer <= 0) enemy.mode = "run"
      return
    }
    enemy.x += Math.sign(dx) * 58 * dt
    if (distance < 8 && s.lift < CRATE_HEIGHT && s.posture !== "dive") {
      hurtPlayer(s, 18)
      enemy.mode = "stagger"
      enemy.timer = 0.9
      enemy.x = s.x - Math.sign(dx || 1) * 26
    }
    return
  }

  if (enemy.kind === "boss" && enemy.hp <= enemy.maxHp / 2 && !s.backup) {
    s.backup = true
    s.enemies.push(makeEnemy(s, "runner", Math.max(6, s.cam + 4), true))
    s.enemies.push(makeEnemy(s, "runner", Math.min(s.length - 6, enemy.x + 24), true))
    say(s, "HE CALLED FOR BACKUP", 1.8)
  }

  enemy.timer -= dt
  if (enemy.mode === "wait" || enemy.mode === "rest") {
    const range = enemy.kind === "heavy" ? 92 : WAKE
    if (enemy.timer > 0 || distance > range || !seen) return
    enemy.mode = "aim"
    if (enemy.kind === "lookout") {
      enemy.timer = 0.55
      enemy.aim = "high"
      enemy.left = 1
    } else if (enemy.kind === "heavy") {
      enemy.timer = 0.8
      enemy.aim = "spread"
      enemy.left = 1
    } else {
      // The Collector alternates: a high burst you duck, then an ankle sweep you dive.
      enemy.aim = enemy.burst % 2 === 0 ? "burst" : "sweep"
      enemy.timer = enemy.aim === "burst" ? 0.6 : 0.75
      enemy.left = enemy.aim === "burst" ? 3 : 2
    }
    return
  }
  if (enemy.mode !== "aim" || enemy.timer > 0) return

  let rest = 1.4
  if (enemy.kind === "lookout") {
    // They aim at what they see when they pull the trigger: a crouch gets a low
    // shot, anyone standing or mid-dive gets one at chest height.
    const low = s.posture === "crouch" || s.posture === "prone"
    enemy.aim = low ? "low" : "high"
    enemyShoot(s, enemy, low ? DW_LOW : DW_HIGH, 110, 14, 150)
    rest = 1.6 + (enemy.id % 3) * 0.3
  } else if (enemy.kind === "heavy") {
    for (const y of [DW_HIGH, DW_MID, DW_LOW]) enemyShoot(s, enemy, y, 120, 10, 96)
    rest = 2.2
  } else {
    enemyShoot(s, enemy, enemy.aim === "burst" ? DW_HIGH : DW_SWEEP, enemy.aim === "burst" ? 130 : 120, 12, 220)
    rest = enemy.aim === "burst" ? 1.2 : 1.4
  }
  enemy.left -= 1
  if (enemy.left > 0) {
    enemy.timer = enemy.aim === "burst" ? 0.15 : 0.2
    return
  }
  enemy.mode = "rest"
  enemy.timer = rest
  enemy.aim = null
  enemy.burst += 1
}

function updateBullets(s: DwState, heroDt: number, worldDt: number) {
  const [top, bottom] = dwSpan(s.posture)
  for (const bullet of s.bullets) {
    const dt = bullet.owner === "player" ? heroDt : worldDt
    const from = bullet.x,
      to = bullet.x + bullet.vx * dt
    bullet.life -= dt
    bullet.y += (bullet.vy || 0) * dt
    const crate = crateBetween(s, from, to, bullet.y)
    if (bullet.owner === "enemy") {
      const crossesHero = Math.min(from, to) <= s.x + BODY_HALF && Math.max(from, to) >= s.x - BODY_HALF
      const hitsHero = crossesHero && bullet.y >= top - s.lift && bullet.y <= bottom - s.lift
      if (crate !== undefined && (!hitsHero || Math.abs(crate - from) < Math.abs(s.x - from))) {
        s.sparks.push({ x: crate - Math.sign(bullet.vx) * CRATE_HALF, y: bullet.y, t: 0 })
        bullet.life = 0
      } else if (hitsHero && s.phase === "playing") {
        hurtPlayer(s, bullet.damage)
        bullet.life = 0
      }
    } else {
      let target: DwEnemy | undefined
      for (const enemy of s.enemies) {
        if (enemy.down >= 0) continue
        const [enemyTop, enemyBottom] = dwEnemySpan(enemy.kind)
        if (bullet.y < enemyTop || bullet.y > enemyBottom) continue
        if (Math.min(from, to) > enemy.x + BODY_HALF + 1 || Math.max(from, to) < enemy.x - BODY_HALF - 1) continue
        if (!target || Math.abs(enemy.x - from) < Math.abs(target.x - from)) target = enemy
      }
      if (crate !== undefined && (!target || Math.abs(crate - from) < Math.abs(target.x - from))) {
        s.sparks.push({ x: crate - Math.sign(bullet.vx) * CRATE_HALF, y: bullet.y, t: 0 })
        bullet.life = 0
      } else if (target) {
        target.hp -= bullet.damage
        target.flash = 0.12
        s.sparks.push({ x: target.x, y: bullet.y, t: 0 })
        if (target.hp <= 0) killEnemy(s, target)
        bullet.life = 0
      }
    }
    bullet.x = to
    if (bullet.x < -8 || bullet.x > s.length + 8) bullet.life = 0
  }
  s.bullets = s.bullets.filter((bullet) => bullet.life > 0)
}

function grounded(s: DwState) {
  return !s.rise && (s.lift === 0 || s.lift === CRATE_HEIGHT)
}

function moveHero(s: DwState, input: DwInput, dt: number) {
  const before = s.x
  const direction = Math.abs(input.move) > 0.2 ? (Math.sign(input.move) as 1 | -1) : 0
  if (s.posture === "dive") {
    s.lift = Math.max(0, s.lift - 45 * dt)
    s.postureTime -= dt
    s.x += s.diveDir * DIVE_SPEED * dt
    if (s.postureTime <= 0) {
      s.posture = "prone"
      s.postureTime = PRONE_TIME
      // Never come down inside a crate: roll out on the far side.
      const crate = crateAt(s, s.x, BODY_HALF)
      if (crate !== undefined) s.x = crate + s.diveDir * (CRATE_HALF + BODY_HALF + 0.5)
    }
  } else if (s.posture === "prone") {
    s.postureTime -= dt
    if (s.postureTime <= 0) s.posture = "stand"
  } else if (input.dive && grounded(s)) {
    s.posture = "dive"
    s.diveDir = direction || s.facing
    s.facing = s.diveDir
    s.postureTime = DIVE_TIME
  } else {
    if (input.jump && grounded(s)) s.rise = JUMP_SPEED
    if (direction) {
      s.facing = direction
      const speed = s.rise ? AIR_SPEED : input.crouch ? WALK / 2 : WALK
      const next = s.x + direction * speed * dt
      const crate = s.lift < CRATE_HEIGHT ? crateAt(s, next, BODY_HALF) : undefined
      s.x = crate === undefined ? next : crate - direction * (CRATE_HALF + BODY_HALF)
    }
    // Feet can land on record crates, or clear the far edge entirely.
    const support = s.lift >= CRATE_HEIGHT && crateAt(s, s.x, BODY_HALF) !== undefined ? CRATE_HEIGHT : 0
    if (input.crouch && s.lift > support) s.rise = Math.min(s.rise, -100)
    s.lift += (s.rise - GRAVITY * dt / 2) * dt
    s.rise -= GRAVITY * dt
    if (s.lift <= support) {
      s.lift = support
      s.rise = 0
    }
    s.posture = input.crouch && !s.rise ? "crouch" : "stand"
  }
  s.x = Math.max(6, Math.min(s.length - 6, s.x))
  const distance = Math.abs(s.x - before)
  s.stride = !s.rise && distance ? (s.stride + distance) % 12 : 0
}

export function stepDeadWax(s: DwState, input: DwInput, seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return
  // Paused means paused: even the rain holds still.
  if (s.phase === "paused") return
  const dt = Math.min(seconds, 0.05)
  s.time += dt
  s.messageTime = Math.max(0, s.messageTime - dt)
  if (s.phase === "cleared" || s.phase === "dying") {
    s.phaseTime += dt
    const worldDt = s.phase === "dying" ? dt * DW_SLOW_WORLD : dt
    for (const enemy of s.enemies) if (enemy.down >= 0) enemy.down += worldDt
    for (const spark of s.sparks) spark.t += dt
    s.sparks = s.sparks.filter((spark) => spark.t < 0.3)
    if (s.phase === "dying" && s.phaseTime >= 1.4) s.phase = "lost"
    if (s.phase === "cleared" && s.phaseTime >= 1.8) {
      if (s.chapter + 1 < DW_CHAPTERS.length) {
        s.chapter += 1
        s.story = DW_CHAPTERS[s.chapter].before
        s.storyEnds = "chapter"
      } else {
        s.story = DW_ENDING
        s.storyEnds = "won"
      }
      s.panel = 0
      s.phase = "story"
    }
    return
  }
  if (s.phase !== "playing") return

  // The meter: held, or any dive while it lasts, slows everyone but the hero.
  const wantsSlow = input.slow || s.posture === "dive" || (input.dive && grounded(s))
  s.slowed = wantsSlow && s.meter > 0
  if (s.slowed) s.meter = Math.max(0, s.meter - METER_DRAIN * dt)
  else s.meter = Math.min(100, s.meter + METER_REFILL * dt)
  const worldDt = dt * (s.slowed ? DW_SLOW_WORLD : 1),
    heroDt = dt * (s.slowed ? SLOW_HERO : 1)

  s.cooldown = Math.max(0, s.cooldown - heroDt)
  s.hurt = Math.max(0, s.hurt - dt)
  if (s.reload > 0) {
    s.reload = Math.max(0, s.reload - heroDt)
    if (s.reload === 0) s.clip = DW_CLIP
  }
  if (input.reload && s.reload === 0 && s.clip < DW_CLIP) {
    s.reload = RELOAD
    say(s, "RELOADING", 1)
  }

  moveHero(s, input, heroDt)
  if (input.fire) fire(s)
  for (const enemy of s.enemies) {
    updateEnemy(s, enemy, worldDt)
    if (s.phase !== "playing") break
  }
  updateBullets(s, heroDt, worldDt)
  for (const spark of s.sparks) spark.t += dt
  s.sparks = s.sparks.filter((spark) => spark.t < 0.3)

  if (s.phase !== "playing") return
  s.coffeeTime = Math.max(0, s.coffeeTime - dt)
  if (s.lift <= 6 && s.health < 100) {
    const cup = s.coffee.find(c => !c.taken && Math.abs(c.x - s.x) <= 8)
    if (cup) {
      cup.taken = true
      s.coffeeGain = Math.min(100 - s.health, COFFEE_HP)
      s.health += s.coffeeGain
      s.coffeeTime = 1.6
    }
  }
  if (!s.record.found && Math.abs(s.record.x - s.x) < 8) {
    s.record.found = true
    s.records[s.chapter] = true
    s.score += 300
    say(s, "LOST 45 FOUND +300", 1.6)
  }

  const target = s.x - (s.facing > 0 ? 60 : 100)
  s.cam += (target - s.cam) * Math.min(1, dt * 5)
  s.cam = Math.max(0, Math.min(s.length - DW_W, s.cam))

  if (s.phase === "playing" && s.x >= s.length - 18) {
    if (dwAlive(s).length) {
      if (s.messageTime <= 0) say(s, "NOT WHILE THEY'RE WATCHING", 1.4)
    } else {
      s.score += 500 + Math.round(s.health) * 5
      s.phase = "cleared"
      s.phaseTime = 0
      s.slowed = false
      s.bullets = []
    }
  }
}

/** A separate street-level caption survives reload and score messages. */
export function dwCoffeeHint(s: DwState) {
  if (s.phase !== "playing") return ""
  if (s.coffeeTime > 0) return `COFFEE +${s.coffeeGain} HP`
  if (!s.coffee.some(c => !c.taken && Math.abs(c.x - s.x) <= 50)) return ""
  return s.health >= 100 ? "HEALTH FULL - COFFEE STAYS" : `WALK OVER COFFEE +${Math.min(100 - s.health, COFFEE_HP)} HP`
}

export function dwRecordsFound(s: DwState) {
  return s.records.filter(Boolean).length
}
