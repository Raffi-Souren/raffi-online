import { createMash, MASH_DECKS, MASH_HANG_TICKS, type MashDJ, type MashState } from "./mash-engine"

type Ctx = CanvasRenderingContext2D
const ink = "#15102d"
const cream = "#fff4d7"
const neon = ["#ff5272", "#45eeff", "#c2fc64"]
const gold = "#ffda56"

function box(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

function dot(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}

function line(c: Ctx, color: string, width: number, ...points: number[]) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.stroke()
}

function shard(c: Ctx, color: string, ...points: number[]) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.fillStyle = color
  c.fill()
}

function glint(c: Ctx, x: number, y: number, r: number) {
  shard(c, cream, x - r, y, x - r * .2, y - r * .2, x, y - r * 1.4, x + r * .2, y - r * .2,
    x + r, y, x + r * .2, y + r * .2, x, y + r * 1.4, x - r * .2, y + r * .2)
}

function text(c: Ctx, label: string, x: number, y: number, color: string, size: number) {
  c.font = "900 " + size + "px Arial, sans-serif"
  c.fillStyle = color
  c.textAlign = "center"
  c.strokeStyle = ink
  c.lineWidth = 4
  c.strokeText(label, x, y)
  c.fillText(label, x, y)
}

function skyline(c: Ctx, tick: number) {
  const sky = c.createLinearGradient(0, 0, 0, 330)
  sky.addColorStop(0, "#402672")
  sky.addColorStop(0.36, "#dd73a5")
  sky.addColorStop(0.63, "#ffb575")
  sky.addColorStop(1, "#49255d")
  c.fillStyle = sky
  c.fillRect(0, 0, 720, 405)
  dot(c, 495, 163, 88, "#ffdc9026")
  dot(c, 495, 163, 68, "#fff39760")
  dot(c, 495, 163, 58, "#ffebb2")
  for (let i = 0; i < 9; i++) {
    box(c, 436, 149 + 8 * i, 118, 1 + i * 0.65, "#ff9a78")
    const x = ((i * 241 + tick * 0.06) % 880) - 140
    box(c, x, 87 + i * 8, 89, 2, "#ffb98b80")
    box(c, x + 20, 82 + i * 8, 39, 3, "#ffb98b66")
  }
  for (let i = 0; i < 32; i++) {
    const x = i * 23
    const y = 163 + Math.sin(i * 12.9) * 32 + ((i * 7) % 47)
    box(c, x, y, 26, 150, "#9f5381")
    box(c, x + 4, y - i % 13, 17, 22, "#9f5381")
    box(c, x + 14, y - (i % 4) * 11, 1.5, 34, "#9f5381")
    for (let k = 0; k < 4; k++) box(c, x + 14, y + k * 12 + 5, 6, 3, "#ffc58088")
  }
  // The two towers and suspended walkway read through the gaps in the decks.
  const steel = "#563569"
  for (const x of [77, 640]) {
    for (const dx of [-15, 12]) {
      box(c, x + dx, 121, 8, 168, steel)
      box(c, x + dx + 1, 119, 6, 2, gold)
    }
    for (const y of [129, 150, 198]) box(c, x - 11, y, 30, 8, steel)
    for (const side of [-1, 1]) {
      for (let d = 0; d < 280; d += 17) {
        const cable = (v: number) => 124 + 97 * (1 - (1 - v / 280) ** 2)
        const xx = x + side * d
        line(c, steel, 2, xx, cable(d), xx + side * 17, cable(d + 17))
        line(c, steel, 1, xx, cable(d), xx, 236)
      }
    }
  }
  box(c, 0, 235, 720, 7, steel)
  for (let i = 0; i < 22; i++) {
    const x = i * 34
    const y = 253 + ((i * 23) % 59)
    box(c, x, y, 36, 180, "#342050")
    box(c, x + 4, y - 7, 18, 7, "#342050")
    for (let k = 0; k < 10; k++) box(c, x + 5 + k % 3 * 9, y + 9 + Math.floor(k / 3) * 13, 4, 6, (i + k) % 3 ? "#95526e" : "#ffb26c")
  }
}

function stage(c: Ctx, tick: number) {
  const main = MASH_DECKS[0]
  for (let i = 0; i < MASH_DECKS.length; i++) {
    const pad = MASH_DECKS[i]
    const x = pad.x
    const y = pad.y
    const width = pad.right - x
    const light = [cream, neon[1], neon[0], gold][i]
    box(c, x + 4, y + 4, width - 8, i ? 14 : 98, ink)
    box(c, x, y, width, 11, ink)
    box(c, x, y, width, 4, light)
    box(c, x + 5, y + 5, width - 10, 3, "#635484")
    if (i) {
      box(c, x + 12, y + 11, width - 24, 2, "#534573")
      const fader = x + width / 2 + 30 * Math.sin(tick / 35 + i)
      box(c, fader - 10, y + 9, 20, 7, light)
      box(c, fader - 1, y + 9, 2, 7, ink)
    }
  }
  for (const x of [main.x + 43, main.right - 43]) {
    dot(c, x, 365, 36, "#5b4c85")
    dot(c, x, 365, 32, ink)
    dot(c, x, 365, 25, "#372957")
    dot(c, x, 365, 15 + Math.sin(tick / 4) * 2, ink)
    dot(c, x, 365, 11, "#77619c")
    dot(c, x - 4, 361, 3, "#c9aad6")
  }
  for (let i = 0; i < 18; i++) {
    const x = i < 9 ? 187 + i * 11 : 435 + (i - 9) * 11
    const level = 4 + 3 * Math.sin(i * 71 + tick / 8)
    for (let j = 0; j < 8; j++) box(c, x, 390 - 8 * j, 8, 5, j > level ? "#322653" : j > 5 ? neon[0] : j > 3 ? gold : neon[1])
  }
  text(c, "ROOF FM", 360, 352, cream, 24)
  box(c, 304, 374, 112, 4, "#61517d")
  for (let i = 0; i < 15; i++) box(c, 304 + i * 8, 365, 2, 5, cream)
  box(c, 350 + 37 * Math.sin(tick / 35), 368, 20, 17, gold)
  box(c, 359 + 37 * Math.sin(tick / 35), 368, 2, 17, ink)
}

function spin(c: Ctx, x: number, y: number, color: string, angle: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  dot(c, 0, 0, 18, color)
  dot(c, 0, 0, 16, ink)
  for (const r of [9, 12, 14]) {
    c.beginPath()
    c.arc(0, 0, r, 0, 2 * Math.PI)
    c.strokeStyle = "#614c805f"
    c.lineWidth = .5
    c.stroke()
  }
  dot(c, 0, 0, 6, color)
  dot(c, 0, 0, 2, ink)
  line(c, cream, 2, -13, -2, -11, -7, -7, -10)
  line(c, "#a589cd", 2, 13, 2, 11, 7, 7, 10)
  c.restore()
}

// FX are tied to simulation frames, including on a frozen end card.
function trail(c: Ctx, p: MashDJ) {
  const diving = p.move === "drop" && !p.landed
  if (!diving && !p.stun) return
  const distance = Math.min(115, Math.hypot(p.vx, p.vy) * 7)
  c.save()
  c.translate(p.x, p.y - 31)
  c.rotate(Math.atan2(p.vy, p.vx))
  c.globalAlpha = diving ? .9 : Math.min(.85, p.stun / 7)
  shard(c, neon[p.id], 0, -17, -distance, -8, -distance * .54, -3, -distance * 1.12, 7, 0, 17)
  shard(c, cream, 0, -9, -distance * .81, 2, 0, 10)
  for (const side of [-1, 1]) {
    line(c, cream, 2, -distance * .34, 20 * side, -distance * .88, 20 * side)
  }
  c.restore()
}

function sweep(c: Ctx, frame: number, color: string) {
  if (frame < 2 || frame > 11) return
  c.save()
  c.globalAlpha = Math.min(1, (12 - frame) / 6)
  c.translate(0, -26)
  c.rotate((frame - 4) * -.18)
  c.beginPath()
  c.moveTo(37, 23)
  c.quadraticCurveTo(101, 7, 69, -30)
  c.quadraticCurveTo(76, -3, 37, 23)
  c.fillStyle = color
  c.fill()
  shard(c, cream, 44, 17, 75, -6, 66, 6)
  if (frame >= 4) glint(c, 75, -8, 9)
  c.restore()
}

function shockwave(c: Ctx, frame: number, color: string) {
  if (frame >= 14) return
  const t = frame / 14
  const radius = 96 * (1 - .45 * (1 - t) ** 6)
  c.save()
  c.globalAlpha = 1 - t ** 2
  c.beginPath()
  c.ellipse(0, 0, radius, 6 + t * 8, 0, 0, 2 * Math.PI)
  c.lineWidth = 6 * (1 - t)
  c.strokeStyle = cream
  c.stroke()
  for (const side of [-1, 1]) {
    const x = radius * side
    shard(c, color, 0, 0, x * .7, -39 * (1 - t), x * .6, -14 * (1 - t), x, -24 * (1 - t), x * .85, 1)
    shard(c, gold, 0, 0, x * .84, -14 * (1 - t), x * .56, 0)
    glint(c, x * .78, -20 - t * 32, 8 * (1 - t))
  }
  c.restore()
}

function head(c: Ctx, id: number) {
  const color = neon[id]
  const skin = ["#ffb280", "#9e5341", "#d58051"][id]
  dot(c, 1, -50, 17, ink)
  dot(c, 3, -49, 13, skin)
  if (id === 0) {
    for (let i = 0; i < 5; i++) dot(c, i * 6 - 13, -58 - Math.sin(i * .9) * 4, 6, ink)
    line(c, ink, 2, -9, -51, 14, -51)
    for (const dx of [0, 11]) {
      dot(c, dx, -49, 6, ink)
      dot(c, dx, -49, 4.5, "#41335c")
      line(c, cream, 2, dx - 2, -50, dx, -52)
    }
    line(c, color, 1.7, -13, -59, -10, -63, -6, -64)
  } else if (id === 1) {
    dot(c, 0, -59, 13, ink)
    dot(c, 0, -59, 11, color)
    line(c, ink, 7, -13, -56, 19, -56)
    line(c, color, 3, -13, -56, 19, -56)
    line(c, gold, 4, -7, -50, 15, -50)
    shard(c, ink, -4, -60, 1, -68, 0, -64, 5, -64, -1, -58, 0, -61)
  } else {
    for (const dx of [-14, 10]) {
      dot(c, dx, -63, 10, ink)
      dot(c, dx, -63, 6, "#7b369f")
      line(c, color, 3, dx - 4, -57, dx + 4, -57)
    }
    line(c, ink, 7, -11, -53, 3, -60, 13, -55)
    dot(c, -6, -40, 2, gold)
  }
  if (id) for (const dx of [2, 11]) dot(c, dx, -49, 2.5, ink)
  line(c, ink, 2, 4, -42, 8, -42, 10, -43)
  dot(c, -11, -49, 7, ink)
  dot(c, -11, -49, 4.5, color)
  dot(c, -11, -49, 2, ink)
}

function performer(c: Ctx, p: MashDJ, tick: number, lineup = false) {
  const { id, x, y, facing } = p
  const color = neon[id]
  const coat = ["#bc2844", "#1963b7", "#7b369f"][id]
  const uppercut = p.move === "rise" ? Math.max(0, Math.min(1, (p.frame + 1) / 5, (18 - p.frame) / 7)) : 0
  const walk = p.grip ? -3 : p.deck < 0 ? 6 : Math.sin(tick / 3) * Math.min(7, Math.abs(p.vx) * 2)
  const hit = p.move === "mash" ? Math.max(0, 1 - Math.abs(4 - p.frame) / 5) : 0
  const kick = p.move === "kick" ? Math.max(0, Math.min(1, (p.frame + 1) / 5, (15 - p.frame) / 9)) : 0
  const dive = p.move === "drop" && !p.landed
  const brace = p.move === "drop" && p.landed ? Math.max(0, 1 - p.frame / 13) : 0
  if (p.deck >= 0 && !lineup) {
    c.fillStyle = "#130c34aa"
    c.beginPath()
    c.ellipse(x, y + 1, 21, 4, 0, 0, Math.PI * 2)
    c.fill()
  }
  if (p.move === "mix" && p.frame <= 18) {
    c.save()
    c.globalAlpha = 1 - p.frame / 19
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.arc(x, y - 30, Math.max(1, Math.min(150, 20 + p.frame * 22) - i * 17), 0, Math.PI * 2)
      c.lineWidth = 7 - i
      c.strokeStyle = i === 1 ? cream : color
      c.stroke()
    }
    c.restore()
  }
  c.save()
  c.translate(x, y)
  c.scale(facing, 1)
  if (p.shield) dot(c, 0, -33, 37 + Math.sin(tick / 6) * 2, "#d4f4ff60")
  if (p.stun) c.rotate(-Math.sign(p.vx) * facing * Math.min(.46, p.stun / 26))
  if (uppercut) {
    c.save()
    c.globalAlpha = uppercut
    shard(c, color, -11, 19, 31, -38, 20, -33, 33, -72, 2, -33, 11, -36)
    line(c, cream, 3, 2, -10, 19, -31, 13, -29, 27, -59)
    c.restore()
  }
  if (p.move === "kick") sweep(c, p.frame, color)
  if (p.move === "drop" && p.landed) shockwave(c, p.frame, color)
  for (const side of [-1, 1]) {
    const lead = side > 0 ? kick : 0
    const heel = side * (dive ? 6 : 9 + walk + 11 * brace) + 38 * lead
    const lift = p.grip ? (side > 0 ? 14 : 2) : dive ? 0 : Math.max(0, walk * side) + lead * 19 + (side < 0 ? kick * 6 : 0)
    const leg = [side * 4, -24 + 8 * brace, heel + 3 - 27 * lead, -14 - lift, heel, -6 - lift]
    line(c, ink, 12, ...leg)
    line(c, "#48335d", 6, ...leg)
    c.save()
    c.translate(heel, -5 - lift)
    c.rotate(-lead * 1.25)
    line(c, ink, 11, 0, 0, 6, 0)
    line(c, cream, 7, 0, 0, 6, 0)
    line(c, color, 3, 0, -2, 3, -2)
    c.restore()
  }
  // Counterbalance a side kick at the waist, then fold into a wide landing.
  c.translate(3 * hit, (lineup || p.grip ? 0 : Math.sin(tick / 6 + id) * 1.7) + 8 * brace - 24)
  c.rotate(-.47 * kick + .22 * brace)
  c.translate(0, 24)
  line(c, ink, 27, 0, -35, -2, -25)
  line(c, coat, 22, 0, -35, -2, -25)
  line(c, color, 4, 4, -36, 2, -21)
  line(c, cream, 3, -11, -21, 7, -21)
  for (const side of [-1, 1]) {
    const reach = side > 0 ? 38 * hit : 3 * walk / 4
    let gloveX = side * (dive ? 22 : 17 + 8 * brace + 5 * kick) + reach
    let gloveY = p.move === "mix" || dive ? -52 : (side > 0 ? -34 : -24) + 10 * brace - 8 * kick
    if (p.grip) {
      // Match the forward hand to the exact lip, feet tucked below the deck.
      gloveX = side > 0 ? 18 : -16
      gloveY = side > 0 ? -57 : -17
    } else if (side > 0 && uppercut) {
      gloveX += uppercut * 9
      gloveY -= uppercut * 43
    }
    if (lineup) {
      // Pip pumps a fist, Sonny cues his headphones and Rue holds up the record.
      gloveX = side < 0 ? [-20, -31, -33][id] : [23, 17, 20][id]
      gloveY = side < 0 ? [-47, -55, -43][id] : [-24, -31, -32][id]
    }
    const elbowY = side > 0 && (p.grip || uppercut) ? (gloveY - 35) / 2 : -27 - 8 * hit - (dive ? 12 : 0)
    const arm = [side * 7, -35, side * 14 + reach / 2, elbowY, gloveX, gloveY]
    line(c, ink, 12, ...arm)
    line(c, id === 0 ? cream : color, 8, ...arm)
    dot(c, gloveX, gloveY, 9, ink)
    dot(c, gloveX, gloveY, 7, id === 0 ? gold : color)
    dot(c, gloveX - 2, gloveY - 2, 2, cream)
  }
  head(c, id)
  if (lineup && id === 2) spin(c, -35, -50, color, .1)
  if (lineup && id === 0) spin(c, 26, -25, gold, -.25)
  c.restore()
  if (!id && !lineup && y > 115 && x >= 8 && x <= 712) {
    line(c, ink, 8, x - 6, y - 82, x, y - 76, x + 6, y - 82)
    line(c, gold, 4, x - 6, y - 82, x, y - 76, x + 6, y - 82)
  }
}

function score(c: Ctx, s: MashState) {
  for (const p of s.players) {
    if (s.duel && p.id === 2) continue
    const x = s.duel ? [109, 426][p.id] : [8, 201, 394][p.id]
    const color = neon[p.id]
    box(c, x, 7, 185, 46, "#15102dee")
    box(c, x, 7, 5, 46, color)
    text(c, p.id ? p.name.toUpperCase() : "YOU", x + 37, 31, color, 20)
    text(c, p.stocks ? p.damage + "%" : "OUT", x + 99, 32, p.damage >= 75 ? gold : cream, 22)
    for (let i = 0; i < 3; i++) dot(c, x + 143 + i * 14, 24, 5, i < p.stocks ? color : "#433752")
    box(c, x + 11, 41, 163, 6, "#584766")
    box(c, x + 11, 41, 163 * p.charge / 100, 6, p.charge === 100 ? gold : color)
  }
  const clock = s.duel ? 360 : 623
  box(c, clock - 36, 7, 71, 46, ink)
  text(c, String(Math.ceil(s.remaining / 60)), clock, 39, cream, 27)
  if (s.players[0].charge === 100 && s.players[0].stocks) text(c, "MIX READY", s.duel ? 201 : 92, 74, gold, 18)
}

function edgeCue(c: Ctx, p: MashDJ, tick: number, showScore: boolean) {
  const main = MASH_DECKS[0]
  const side = p.x < main.x ? -1 : p.x > main.right ? 1 : 0
  // Guide the player back to the nearest lip, even if the DJ is below it.
  if (p.grip) {
    const lip = side < 0 ? main.x : main.right
    line(c, ink, 8, lip, main.y - 13, lip - side * 42, main.y - 13)
    line(c, gold, 4, lip, main.y - 13, lip - side * 42 * p.grip / MASH_HANG_TICKS, main.y - 13)
  } else if (!p.id && side && p.y > main.y - 48) {
    const x = (side < 0 ? main.x : main.right) + side * (12 + 3 * Math.sin(tick / 5))
    const y = main.y - 8
    line(c, ink, 10, x + 10 * side, y - 9, x, y, x + 10 * side, y + 9)
    line(c, gold, 5, x + 10 * side, y - 9, x, y, x + 10 * side, y + 9)
  }
  const top = showScore ? 53 : 0
  if (p.x >= 8 && p.x <= 712 && p.y > top + 16 && p.y < 433) return
  const x = Math.min(694, Math.max(26, p.x))
  const y = Math.min(379, Math.max(showScore && x < 175 ? 101 : top + 26, p.y - 36))
  c.save()
  c.translate(x, y)
  c.save()
  c.rotate(Math.atan2(p.y - 36 - y, p.x - x))
  shard(c, neon[p.id], 13, -9, 25, 0, 13, 9)
  c.restore()
  dot(c, 0, 0, 18, neon[p.id])
  dot(c, 0, 0, 15, ink)
  c.scale(.69 * p.facing, .69)
  c.translate(0, 53)
  head(c, p.id)
  c.restore()
}

/** A 720 × 200 crop for the cabinet marquee. */
export function drawMashLineup(c: Ctx) {
  c.save()
  c.lineCap = c.lineJoin = "round"
  c.save()
  c.translate(0, -78)
  skyline(c, 60)
  c.restore()
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : 720
    for (let i = 0; i < 6; i++) {
      shard(c, "#fff0bc44", edge, i * 45, edge, i * 45 + 11, edge - side * 280, 125)
    }
    glint(c, 360 + 102 * side, 62, 11)
    glint(c, 360 + 121 * side, 38, 5)
  }
  const { players } = createMash()
  for (const [id, x, y, scale, tilt] of [[1, 141, 241, 3, .12], [2, 568, 242, 3, -.1], [0, 345, 259, 3.5, -.04]]) {
    c.save()
    c.translate(x, y)
    c.rotate(tilt)
    c.scale(scale, scale)
    performer(c, { ...players[id], x: 0, y: 0 }, 0, true)
    c.restore()
  }
  c.restore()
}

export function drawMash(c: Ctx, s: MashState, showScore = true) {
  c.save()
  c.lineCap = "round"
  c.lineJoin = "round"
  skyline(c, s.tick)
  stage(c, s.tick)
  if (!s.disc.wait) {
    const { x, y } = s.disc
    dot(c, x, y, 25, "#ffec8277")
    spin(c, x, y + Math.sin(s.tick / 13) * 4, gold, s.tick / 25)
  }
  const active = [s.players[1], s.players[2], s.players[0]].filter(p => p.stocks && !p.respawn)
  // A high kick or launch should stay visible in front of the score strip.
  if (showScore) score(c, s)
  for (const p of active) trail(c, p)
  for (const p of active) if (p.y > (showScore ? 69 : 16)) performer(c, p, s.tick)
  for (const { x, y, id, age, label } of s.sparks) {
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * 2 * i / 10
      dot(c, x + Math.sin(a) * (20 + age * 2), y + Math.cos(a) * (20 + age * 2), 4 - age / 6, i % 2 ? cream : neon[id])
    }
    text(c, label, x, y - 25 - age, gold, 20)
  }
  for (const p of active) edgeCue(c, p, s.tick, showScore)
  c.restore()
}
