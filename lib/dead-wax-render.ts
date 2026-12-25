/**
 * Dead Wax on a 160×144 canvas in four shades, drawn with whole-pixel
 * rectangles only, so CSS can scale it up without a single blended colour.
 */
import {
  DW_CHAPTERS,
  DW_FLOOR,
  DW_H,
  DW_W,
  dwAlive,
  dwCoffeeHint,
  dwRecordsFound,
  type DwBackdrop,
  type DwEnemy,
  type DwScene,
  type DwState,
} from "./dead-wax"

/** Darkest to lightest. */
export const DW_PALETTE = ["#0f1f12", "#2f4a2a", "#7d9a4f", "#d8e6a8"] as const
const [P0, P1, P2, P3] = DW_PALETTE

type Ctx = CanvasRenderingContext2D

function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

// ------------------------------------------------------------------ font
// 3×5 glyphs, rows top to bottom, "x" lit.
const GLYPHS: Record<string, string> = {
  A: ".x.x.xxxxx.xx.x", B: "xx.x.xxx.x.xxx.", C: ".xxx..x..x...xx", D: "xx.x.xx.xx.xxx.",
  E: "xxxx..xx.x..xxx", F: "xxxx..xx.x..x..", G: ".xxx..x.xx.x.xx", H: "x.xx.xxxxx.xx.x",
  I: "xxx.x..x..x.xxx", J: "..x..x..xx.x.x.", K: "x.xx.xxx.x.xx.x", L: "x..x..x..x..xxx",
  M: "x.xxxxxxxx.xx.x", N: "xx.x.xx.xx.xx.x", O: ".x.x.xx.xx.x.x.", P: "xx.x.xxx.x..x..",
  Q: ".x.x.xx.xxx..xx", R: "xx.x.xxx.x.xx.x", S: ".xxx...x...xxx.", T: "xxx.x..x..x..x.",
  U: "x.xx.xx.xx.xxxx", V: "x.xx.xx.xx.x.x.", W: "x.xx.xxxxxxxx.x", X: "x.xx.x.x.x.xx.x",
  Y: "x.xx.x.x..x..x.", Z: "xxx..x.x.x..xxx",
  "0": "xxxx.xx.xx.xxxx", "1": ".x.xx..x..x.xxx", "2": "xx...x.x.x..xxx", "3": "xx...x.x...xxx.",
  "4": "x.xx.xxxx..x..x", "5": "xxxx..xx...xxx.", "6": ".xxx..xxxx.xxxx", "7": "xxx..x.x..x..x.",
  "8": "xxxx.xxxxx.xxxx", "9": "xxxx.xxxx..xxx.",
  ".": "............x..", ",": ".........x.x...", "'": ".x..x..........", "!": ".x..x..x.....x.",
  "?": "xx...x.x.....x.", "-": "......xxx......", "+": "....x.xxx.x....", ":": "....x.....x....",
  "/": "..x..x.x.x..x..", "(": ".x.x..x..x...x.", ")": ".x...x..x..x.x.", ">": "x...x...x.x.x..",
  "#": "x.xxxxx.xxxxx.x", " ": "...............",
}

export function dwText(ctx: Ctx, text: string, x: number, y: number, color: string, scale = 1) {
  let cx = Math.round(x)
  for (const char of text.toUpperCase()) {
    const glyph = GLYPHS[char] ?? GLYPHS["?"]
    for (let i = 0; i < 15; i++) if (glyph[i] === "x") px(ctx, cx + (i % 3) * scale, y + Math.floor(i / 3) * scale, scale, scale, color)
    cx += 4 * scale
  }
}

export function dwTextWidth(text: string, scale = 1) {
  return Math.max(0, text.length * 4 * scale - scale)
}

function centered(ctx: Ctx, text: string, y: number, color: string, scale = 1) {
  dwText(ctx, text, Math.floor((DW_W - dwTextWidth(text, scale)) / 2), y, color, scale)
}

/** Greedy word wrap to a character width. */
export function dwWrap(text: string, width: number) {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(" ")) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) lines.push(line)
  return lines
}

/** A pixel ring: no antialiased arcs, so every pixel stays in the palette. */
function ring(ctx: Ctx, cx: number, cy: number, r: number, color: string, from = 0, to = Math.PI * 2) {
  const steps = Math.max(12, Math.ceil(r * 7))
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps
    px(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1, 1, color)
  }
}

function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y))
    px(ctx, cx - half, cy + y, half * 2 + 1, 1, color)
  }
}

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function rain(ctx: Ctx, time: number, density: number, top = 10, bottom = DW_FLOOR + 2, slow = false) {
  const fall = slow ? 0.3 : 1
  for (let i = 0; i < density; i++) {
    const speed = 150 + hash(i) * 60
    const x = Math.floor((hash(i + 0.5) * 220 + time * fall * 40) % 200) - 20
    const span = bottom - top
    const y = top + Math.floor((hash(i + 0.25) * span + time * fall * speed) % span)
    px(ctx, x, y, 1, slow ? 4 : 3, i % 3 ? P2 : P3)
    if (y > bottom - 3) px(ctx, x - 1, bottom, 3, 1, P2)
  }
}

// ------------------------------------------------------------------ actors
/** Raf: backwards cap, round glasses, beard, cord overshirt. */
function drawHero(ctx: Ctx, s: DwState, x: number) {
  const f = s.facing
  const feet = DW_FLOOR - Math.round(s.lift)
  if (s.rise) {
    const radius = 5 - Math.min(3, Math.floor(s.lift / 7))
    px(ctx, x - radius, DW_FLOOR + 1, radius * 2 + 1, 1, P0)
  }
  const flip = (dx: number, w = 1) => (f > 0 ? x + dx : x - dx - w + 1)
  const part = (dx: number, y: number, w: number, h: number, c: string) => px(ctx, flip(dx, w), y, w, h, c)
  const hurt = s.hurt > 0 && Math.floor(s.time * 30) % 2 === 0
  const coat = hurt ? P3 : P2
  if (s.posture === "dive" || s.posture === "prone" || s.phase === "dying" || s.phase === "lost") {
    const y = s.posture === "dive" ? feet - 11 : feet - 6
    // Laid out flat: head first in the direction of travel.
    part(3, y, 4, 2, P1) // legs
    part(-7, y + 1, 4, 2, P1)
    part(-3, y - 1, 7, 4, coat) // body
    part(4, y - 2, 4, 4, P3) // head
    part(4, y - 3, 4, 1, P0) // cap
    part(3, y - 2, 1, 2, P0) // brim behind
    part(6, y, 1, 1, P0) // glasses
    part(5, y + 1, 3, 1, P0) // beard
    if (s.posture === "dive") part(8, y + 1, 4, 1, P0) // gun ahead
    return
  }
  const crouch = s.posture === "crouch"
  const top = feet - (crouch ? 14 : 22)
  const step = Math.round(2 * Math.sin(s.stride * Math.PI / 6))
  // Cap worn backwards: the brim points behind.
  part(-2, top, 5, 2, P0)
  part(-4, top + 1, 2, 1, P0)
  // Face, round glasses, beard.
  part(-2, top + 2, 5, 5, P3)
  part(0, top + 3, 1, 1, P0)
  part(2, top + 3, 1, 1, P0)
  part(1, top + 3, 1, 1, P1)
  part(-2, top + 5, 5, 2, P0)
  part(-1, top + 5, 3, 1, P1)
  // Overshirt, arm out with the gun.
  const body = crouch ? 5 : 8
  part(-3, top + 7, 6, body, coat)
  part(-3, top + 7, 1, body, P1)
  part(1, top + 7, 1, body - 1, P3)
  part(3, top + 9, 4, 2, coat)
  part(7, top + 8, 3, 2, P0)
  part(7, top + 8, 3, 1, P2)
  if (s.cooldown > 0.14) part(10, top + 8, 2, 1, P3)
  // Jeans.
  const legs = top + 7 + body
  if (crouch) {
    part(-3, legs, 7, 2, P1)
    part(-3 - Math.abs(step), feet - 1, 4, 1, P0)
    part(2, feet - 1, 3, 1, P0)
  } else if (s.rise) {
    // Tuck the front knee up, extending both shoes for the landing.
    const knee = s.rise > 0 ? legs : legs + 2
    part(-3, legs, 2, 4, P0)
    part(-3, legs, 1, 4, P2)
    part(-5, legs + 3, 4, 2, P0)
    part(-5, legs + 3, 3, 1, P2)
    part(-6, legs + 4, 3, 2, P3)
    part(0, legs, 2, knee - legs + 2, P1)
    part(0, knee, 4, 2, P1)
    part(0, knee, 4, 1, P2)
    part(2, knee + 2, 2, 2, P0)
    part(3, knee, 1, 4, P2)
    part(2, knee + 4, 4, 1, P3)
  } else {
    for (const side of [-1, 1]) {
      const dx = side < 0 ? -3 : 0
      part(dx, legs, 3, 4, P0)
      part(dx, legs, 1, 4, P2)
      part(dx + side * Math.round(step / 2), legs + 3, 2, 2, P2)
      part(dx + side * step, legs + 5, 2, 1, P2)
      part(dx + side * step, feet - 1, 3, 1, P3)
    }
  }
}

/**
 * The bootleggers are silhouettes: the darkest shade with a lit edge on the
 * side facing Raf, so they read against a wall or a dark doorway alike.
 */
function drawEnemy(ctx: Ctx, e: DwEnemy, x: number, time: number) {
  const f = e.facing
  const flip = (dx: number, w = 1) => (f > 0 ? x + dx : x - dx - w + 1)
  const part = (dx: number, y: number, w: number, h: number, c: string) => px(ctx, flip(dx, w), y, w, h, c)
  const lit = e.flash > 0
  const body = lit ? P3 : P0
  const rim = lit ? P3 : P2
  if (e.down >= 0) {
    // Down and out: tipped over backwards, flat by 0.4 s.
    const y = DW_FLOOR - (e.down < 0.2 ? 10 : e.down < 0.4 ? 6 : 3)
    part(-8, y, 14, 3, P0)
    part(-8, y, 14, 1, P2)
    part(-11, y, 3, 3, P2)
    return
  }
  const boss = e.kind === "boss",
    heavy = e.kind === "heavy",
    runner = e.kind === "runner"
  const top = DW_FLOOR - (boss ? 26 : 22)
  if (runner) {
    // Hood up, leaning in, arms pumping.
    const step = Math.floor(time * 10 + e.id) % 2
    part(-2, top + 1, 5, 5, body)
    part(2, top + 1, 1, 5, rim)
    part(0, top + 3, 2, 1, P3)
    part(-2, top + 6, 6, 8, body)
    part(3, top + 6, 1, 8, rim)
    part(step ? 3 : -4, top + 8, 3, 2, rim)
    part(step ? -2 : 1, top + 14, 2, 8, body)
    part(step ? 1 : -2, top + 14, 2, 8, rim)
    return
  }
  // Hat: a lit brim over a dark crown, and a pale face under it.
  part(-3, top, 7, 1, rim)
  part(-2, top - 2, 5, 2, body)
  part(-2, top + 1, 5, 4, lit ? P3 : P2)
  part(1, top + 2, 1, 1, P0)
  if (boss) {
    // The Collector: long coat, a pale scarf.
    part(-4, top + 5, 9, 17, body)
    part(4, top + 5, 1, 17, rim)
    part(-1, top + 5, 3, 9, P3)
    part(-4, top + 22, 3, 4, body)
    part(2, top + 22, 3, 4, body)
    part(4, top + 22, 1, 4, rim)
  } else {
    const w = heavy ? 9 : 6,
      left = heavy ? -4 : -3
    part(left, top + 5, w, 10, body)
    part(left + w - 1, top + 5, 1, 10, rim)
    part(-2, top + 15, 2, 7, body)
    part(1, top + 15, 2, 7, body)
    part(2, top + 15, 1, 7, rim)
  }
  // The gun, longer for a shotgun, lit while they line up the shot.
  part(heavy ? 5 : 3, top + 8, heavy ? 6 : 4, 1, e.mode === "aim" ? P3 : rim)
  if (e.mode === "aim" && Math.floor(time * 12) % 2 === 0) {
    const tell = e.aim === "sweep" ? "V" : e.aim === "burst" ? "!!!" : e.aim === "spread" ? "!!" : "!"
    dwText(ctx, tell, Math.round(x - dwTextWidth(tell) / 2), top - 9, P3)
  }
  if (boss) {
    const bar = Math.round((e.hp / e.maxHp) * 30)
    px(ctx, x - 15, top - 14, 30, 2, P1)
    px(ctx, x - 15, top - 14, bar, 2, P3)
  }
}

// ------------------------------------------------------------------ places
function skyline(ctx: Ctx, cam: number, color: string, windows: string, seed: number, base: number) {
  const offset = Math.floor(cam * 0.3)
  for (let i = -1; i < 9; i++) {
    const n = Math.floor(offset / 24) + i
    const x = n * 24 - offset
    const height = 18 + Math.floor(hash(n + seed) * 34)
    px(ctx, x, base - height, 22, height, color)
    for (let wy = base - height + 4; wy < base - 4; wy += 5)
      for (let wx = x + 3; wx < x + 20; wx += 5) if (hash(wx * 7 + wy + n + seed) > 0.62) px(ctx, wx, wy, 2, 2, windows)
  }
}

function drawBackdrop(ctx: Ctx, s: DwState, kind: DwBackdrop) {
  const cam = s.cam
  px(ctx, 0, 0, DW_W, DW_H, P0)
  const near = Math.floor(cam * 0.6)
  if (kind === "docks") {
    skyline(ctx, cam, P1, P2, 3, 74)
    // Warehouse wall: shutters and lamps.
    for (let i = -1; i < 6; i++) {
      const n = Math.floor(near / 40) + i
      const x = n * 40 - near
      px(ctx, x, 74, 40, 46, P1)
      px(ctx, x + 6, 84, 24, 36, P0)
      for (let y = 86; y < 120; y += 3) px(ctx, x + 6, y, 24, 1, P1)
      px(ctx, x + 36, 74, 2, 46, P0)
      px(ctx, x + 16, 76, 4, 2, P3)
    }
  } else if (kind === "plant") {
    // Inside the plant: pipes overhead, presses along the wall.
    for (let y = 14; y < 30; y += 6) px(ctx, 0, y, DW_W, 2, P1)
    for (let i = -1; i < 6; i++) {
      const n = Math.floor(near / 46) + i
      const x = n * 46 - near
      px(ctx, x + 4, 58, 30, 62, P1)
      px(ctx, x + 8, 66, 22, 3, P2)
      px(ctx, x + 8, 86, 22, 3, P2)
      disc(ctx, x + 19, 78, 6, P0)
      px(ctx, x + 18, 77, 2, 2, P3)
      px(ctx, x + 14, 40 + (Math.floor(s.time * 4 + n) % 3) * 3, 2, 2, P2) // steam
    }
  } else if (kind === "roof") {
    skyline(ctx, cam, P1, P2, 11, 96)
    disc(ctx, 128 - Math.floor(cam * 0.05), 26, 7, P2)
    // Water towers.
    for (let i = -1; i < 4; i++) {
      const n = Math.floor(near / 70) + i
      const x = n * 70 - near
      if (hash(n + 5) < 0.4) continue
      px(ctx, x + 10, 58, 18, 22, P1)
      px(ctx, x + 8, 54, 22, 4, P1)
      px(ctx, x + 12, 80, 2, 20, P1)
      px(ctx, x + 24, 80, 2, 20, P1)
    }
    px(ctx, 0, 112, DW_W, 8, P1) // parapet
  } else {
    // The club: speaker stacks and a booth light that sweeps.
    for (let i = -1; i < 5; i++) {
      const n = Math.floor(near / 52) + i
      const x = n * 52 - near
      px(ctx, x + 4, 66, 18, 54, P1)
      disc(ctx, x + 13, 78, 5, P0)
      disc(ctx, x + 13, 98, 6, P0)
      px(ctx, x + 12, 97, 3, 3, P2)
    }
    const beam = Math.floor(80 + Math.sin(s.time * 1.3) * 60)
    for (let y = 12; y < 66; y += 2) px(ctx, beam + (y - 12) / 2, y, 1, 1, P2)
    disc(ctx, 80, 14, 4, P2)
  }
  // The street (or floor): wet, with lights in it.
  px(ctx, 0, DW_FLOOR, DW_W, 1, P2)
  px(ctx, 0, DW_FLOOR + 1, DW_W, DW_H - DW_FLOOR - 1, P1)
  const shine = Math.floor(cam)
  for (let x = -(shine % 18); x < DW_W; x += 18) px(ctx, x, DW_FLOOR + 6 + ((x + shine) % 3), 6, 1, P0)
}

function drawLevel(ctx: Ctx, s: DwState) {
  const cam = Math.round(s.cam)
  const chapter = DW_CHAPTERS[s.chapter]
  drawBackdrop(ctx, s, chapter.backdrop)
  // The way out: dark until the room is clear.
  const door = s.length - 12 - cam
  const open = dwAlive(s).length === 0
  px(ctx, door - 6, DW_FLOOR - 28, 14, 28, P0)
  px(ctx, door - 7, DW_FLOOR - 29, 16, 1, P2)
  px(ctx, door - 4, DW_FLOOR - 26, 10, 26, open ? P3 : P1)
  if (open && Math.floor(s.time * 3) % 2 === 0) dwText(ctx, "EXIT", door - 7, DW_FLOOR - 36, P3)
  // Milk crates of records: cover from anything below the chest.
  for (const crate of s.crates) {
    const x = Math.round(crate - cam)
    px(ctx, x - 7, DW_FLOOR - 12, 14, 12, P2)
    px(ctx, x - 6, DW_FLOOR - 11, 12, 10, P1)
    for (let i = 0; i < 5; i++) px(ctx, x - 5 + i * 2 + (i > 2 ? 1 : 0), DW_FLOOR - 14 + (i % 2), 1, 5, P3)
    px(ctx, x - 7, DW_FLOOR - 6, 14, 1, P2)
  }
  for (const cup of s.coffee) {
    if (cup.taken) continue
    const x = Math.round(cup.x - cam)
    // Diner mug, lit handle, steam and the same + as the health gauge.
    const y = DW_FLOOR - 9
    px(ctx, x - 5, y, 11, 9, P0)
    px(ctx, x + 4, y + 2, 4, 5, P3)
    px(ctx, x + 4, y + 3, 3, 3, P0)
    px(ctx, x - 4, y + 1, 9, 6, P3)
    px(ctx, x - 3, y + 7, 7, 1, P2)
    px(ctx, x - 5, y, 11, 1, P3)
    dwText(ctx, "+", x - 1, y + 1, P0)
    for (let i = 0; i < 3; i++) {
      const age = (s.time * 8 + i * 3) % 8
      px(ctx, x - 2 + i * 2 + Math.sin(age), y - 2 - age, 1, 2, age > 5 ? P2 : P3)
    }
  }
  if (!s.record.found) {
    const x = Math.round(s.record.x - cam),
      y = DW_FLOOR - 8 - (Math.floor(s.time * 3) % 2)
    disc(ctx, x, y, 4, P0)
    ring(ctx, x, y, 4, P3)
    px(ctx, x, y, 1, 1, P3)
  }
  for (const e of s.enemies) drawEnemy(ctx, e, Math.round(e.x - cam), s.time)
  // Slow motion leaves ghosts behind the hero.
  if (s.slowed && s.posture === "dive") {
    for (const back of [10, 20]) px(ctx, Math.round(s.x - cam - s.diveDir * back) - 4, DW_FLOOR - 11, 8, 3, P1)
  }
  drawHero(ctx, s, Math.round(s.x - cam))
  for (const b of s.bullets) {
    const x = Math.round(b.x - cam)
    const trail = s.slowed ? 6 : 3
    if (b.owner === "player") px(ctx, b.vx > 0 ? x - trail : x, b.y, trail, 1, P3)
    else {
      px(ctx, b.vx > 0 ? x - trail : x, b.y, trail, 1, P2)
      px(ctx, x, b.y, 1, 1, P3)
    }
  }
  for (const spark of s.sparks) {
    const x = Math.round(spark.x - cam),
      r = Math.floor(spark.t * 10)
    px(ctx, x - r, spark.y - r, 1, 1, P3)
    px(ctx, x + r, spark.y - r, 1, 1, P3)
    px(ctx, x, spark.y + r, 1, 1, P2)
  }
  if (chapter.backdrop === "docks" || chapter.backdrop === "roof") rain(ctx, s.time, 28, 10, DW_FLOOR + 1, s.slowed)
}

function drawHud(ctx: Ctx, s: DwState) {
  px(ctx, 0, 0, DW_W, 10, P0)
  px(ctx, 0, 10, DW_W, 1, P1)
  // Health.
  dwText(ctx, "+", 2, 3, P3)
  px(ctx, 7, 3, 32, 5, P1)
  px(ctx, 7, 3, Math.round((s.health / 100) * 32), 5, s.health < 30 && Math.floor(s.time * 4) % 2 ? P2 : P3)
  // Clip: eight rounds, or the reload creeping back.
  for (let i = 0; i < 8; i++) {
    const loaded = s.reload > 0 ? i < Math.floor((1 - s.reload / 1.1) * 8) : i < s.clip
    px(ctx, 45 + i * 3, 3, 2, 5, loaded ? P3 : P1)
  }
  // The meter: a record that turns slower as it runs down.
  const cx = 77,
    cy = 5
  disc(ctx, cx, cy, 4, P1)
  const a = s.time * (s.slowed ? 2 : 6)
  px(ctx, cx + Math.round(Math.cos(a) * 3), cy + Math.round(Math.sin(a) * 3), 1, 1, P3)
  px(ctx, cx, cy, 1, 1, P3)
  px(ctx, 83, 3, 24, 5, P1)
  px(ctx, 83, 3, Math.round((s.meter / 100) * 24), 5, s.slowed ? P3 : P2)
  const score = String(s.score).padStart(6, "0")
  dwText(ctx, score, DW_W - dwTextWidth(score) - 2, 3, P3)
}

// ------------------------------------------------------------------ story
function drawScene(ctx: Ctx, scene: DwScene, time: number) {
  // The panel's picture: 144×80 at (8, 8).
  px(ctx, 8, 8, 144, 80, P0)
  if (scene === "shop") {
    px(ctx, 20, 30, 120, 58, P1)
    px(ctx, 16, 26, 128, 6, P2)
    for (let x = 16; x < 144; x += 8) px(ctx, x, 32, 4, 3, P2)
    px(ctx, 28, 44, 56, 30, P0)
    dwText(ctx, "RAF'S RECORDS", 30, 18, P3)
    px(ctx, 98, 42, 26, 46, P0)
    px(ctx, 100, 44, 4, 44, P3) // the door, open a crack
    for (let i = 0; i < 4; i++) ring(ctx, 40 + i * 12, 62, 4, P2)
    rain(ctx, time, 26, 8, 87)
  } else if (scene === "sleeve") {
    px(ctx, 40, 18, 62, 62, P2)
    px(ctx, 44, 22, 54, 54, P1)
    ring(ctx, 71, 49, 22, P0)
    for (let r = 6; r < 22; r += 4) ring(ctx, 71, 49, r, P0, 0, Math.PI * (0.2 + (time % 1) * 0.1))
    dwText(ctx, "TEST", 108, 30, P3)
    dwText(ctx, "PRESSING", 108, 37, P3)
    dwText(ctx, "1 OF 1", 108, 50, P2)
  } else if (scene === "van") {
    px(ctx, 40, 30, 80, 46, P2)
    px(ctx, 44, 34, 34, 34, P1)
    px(ctx, 82, 34, 34, 34, P1)
    px(ctx, 40, 52, 6, 6, P3)
    px(ctx, 114, 52, 6, 6, P3)
    px(ctx, 48, 76, 14, 6, P0)
    px(ctx, 98, 76, 14, 6, P0)
    for (let y = 80; y < 88; y += 2) {
      px(ctx, 40, y, 6, 1, P2)
      px(ctx, 114, y, 6, 1, P2)
    }
    rain(ctx, time, 30, 8, 87)
  } else if (scene === "plant") {
    px(ctx, 30, 20, 100, 8, P1)
    px(ctx, 50, 28, 60, 30, P1)
    px(ctx, 54, 58, 52, 4, P2)
    disc(ctx, 80, 70, 14, P1)
    ring(ctx, 80, 70, 14, P3)
    ring(ctx, 80, 70, 9, P2)
    px(ctx, 78, 68, 4, 4, P3)
    for (let i = 0; i < 6; i++) px(ctx, 40 + i * 16, 14 - (Math.floor(time * 3 + i) % 3), 2, 2, P2)
  } else if (scene === "roof") {
    skyline(ctx, 0, P1, P2, 21, 88)
    disc(ctx, 120, 24, 8, P2)
    px(ctx, 30, 36, 22, 26, P2)
    px(ctx, 28, 32, 26, 4, P2)
    px(ctx, 32, 62, 2, 26, P2)
    px(ctx, 48, 62, 2, 26, P2)
    rain(ctx, time, 40, 8, 87)
  } else if (scene === "club") {
    px(ctx, 30, 30, 100, 58, P1)
    px(ctx, 64, 50, 32, 38, P0)
    const neon = Math.floor(time * 2) % 4 ? P3 : P2
    dwText(ctx, "THE VAULT", 80 - dwTextWidth("THE VAULT") / 2, 38, neon)
    px(ctx, 100, 56, 8, 32, P0) // the doorman
    px(ctx, 101, 52, 6, 5, P2)
  } else if (scene === "groove") {
    disc(ctx, 80, 48, 36, P1)
    for (let r = 14; r < 36; r += 3) ring(ctx, 80, 48, r, P0)
    disc(ctx, 80, 48, 11, P2)
    px(ctx, 79, 47, 3, 3, P0)
    dwText(ctx, "RAF", 74, 38, P0)
    const a = time * 0.8
    px(ctx, 80 + Math.round(Math.cos(a) * 30), 48 + Math.round(Math.sin(a) * 30), 2, 2, P3)
  } else {
    // Dawn over the bridge.
    px(ctx, 8, 8, 144, 50, P1)
    disc(ctx, 80, 60, 16, P3)
    px(ctx, 8, 60, 144, 28, P0)
    for (let y = 64; y < 88; y += 4) px(ctx, 60 + ((y * 3) % 10), y, 40 - (y - 64), 1, P2)
    px(ctx, 8, 46, 144, 3, P0)
    for (let x = 20; x < 150; x += 26) px(ctx, x, 22, 3, 26, P0)
    for (let x = 8; x < 152; x += 4) px(ctx, x, 30 + Math.abs(((x - 8) % 52) - 26) / 2, 1, 1, P0)
  }
}

function drawStory(ctx: Ctx, s: DwState) {
  const panel = s.story[s.panel]
  px(ctx, 0, 0, DW_W, DW_H, P1)
  px(ctx, 6, 6, 148, 84, P3)
  if (panel) drawScene(ctx, panel.scene, s.time)
  // Caption box, white on black like a page of a comic.
  px(ctx, 6, 94, 148, 44, P0)
  px(ctx, 6, 94, 148, 1, P3)
  const lines = dwWrap(panel?.caption ?? "", 35)
  lines.slice(0, 5).forEach((line, i) => dwText(ctx, line, 10, 98 + i * 7, P3))
  if (Math.floor(s.time * 2) % 2 === 0) dwText(ctx, ">", 146, 131, P2)
  dwText(ctx, `${s.panel + 1}/${s.story.length}`, 10, 131, P2)
}

function drawTitle(ctx: Ctx, time: number) {
  px(ctx, 0, 0, DW_W, DW_H, P0)
  skyline(ctx, time * 6, P1, P2, 7, 112)
  px(ctx, 0, 112, DW_W, 32, P1)
  const cx = 80,
    cy = 58
  disc(ctx, cx, cy, 26, P1)
  for (let r = 10; r < 26; r += 3) ring(ctx, cx, cy, r, P0)
  disc(ctx, cx, cy, 8, P2)
  px(ctx, cx - 1, cy - 1, 2, 2, P0)
  const a = time * 2
  px(ctx, cx + Math.round(Math.cos(a) * 20), cy + Math.round(Math.sin(a) * 20), 2, 2, P3)
  centered(ctx, "DEAD WAX", 18, P3, 3)
  px(ctx, 50, 89, 60, 11, P0)
  centered(ctx, "A POCKET NOIR", 92, P2)
  rain(ctx, time, 34, 0, 112)
  if (Math.floor(time * 2) % 2 === 0) centered(ctx, "PRESS START", 124, P3)
}

function card(ctx: Ctx, lines: [string, string, number?][]) {
  const height = lines.length * 10 + 10
  const top = Math.floor((DW_H - height) / 2)
  px(ctx, 14, top, 132, height, P0)
  px(ctx, 14, top, 132, 1, P3)
  px(ctx, 14, top + height - 1, 132, 1, P3)
  lines.forEach(([text, color, scale], i) => centered(ctx, text, top + 6 + i * 10, color, scale ?? 1))
}

export function renderDeadWax(ctx: Ctx, s: DwState) {
  ctx.imageSmoothingEnabled = false
  if (s.phase === "ready") return drawTitle(ctx, s.time)
  if (s.phase === "story") return drawStory(ctx, s)
  drawLevel(ctx, s)
  drawHud(ctx, s)
  if (s.messageTime > 0 && s.message && s.phase === "playing") {
    const w = dwTextWidth(s.message)
    px(ctx, Math.floor((DW_W - w) / 2) - 3, 14, w + 6, 9, P0)
    centered(ctx, s.message, 16, P3)
  }
  if (s.slowed && s.phase === "playing") {
    // A frame round the screen while time runs slow.
    px(ctx, 0, 11, 1, DW_H - 11, P2)
    px(ctx, DW_W - 1, 11, 1, DW_H - 11, P2)
    dwText(ctx, "33", 3, 13, P2)
  }
  const coffee = dwCoffeeHint(s)
  if (coffee) {
    const w = dwTextWidth(coffee)
    const left = Math.floor((DW_W - w) / 2) - 4
    px(ctx, left, DW_H - 15, w + 8, 11, s.coffeeTime ? P3 : P0)
    centered(ctx, coffee, DW_H - 12, s.coffeeTime ? P0 : P3)
  }
  const chapter = DW_CHAPTERS[s.chapter]
  if (s.phase === "cleared") card(ctx, [[`${chapter.title} CLEARED`, P3], [`SCORE ${s.score}`, P2], [`LOST 45S ${dwRecordsFound(s)}/4`, P2]])
  else if (s.phase === "lost") card(ctx, [["YOU HIT THE FLOOR.", P3], [`${chapter.title} - ${chapter.place}`, P2], [`SCORE ${s.score}`, P2]])
  else if (s.phase === "paused") card(ctx, [["PAUSED", P3, 2], ["THE RAIN CAN WAIT.", P2]])
  else if (s.phase === "won") card(ctx, [["THE RECORD'S HOME.", P3], [`SCORE ${s.score}`, P3], [`LOST 45S ${dwRecordsFound(s)}/4  KILLS ${s.kills}`, P2]])
}
