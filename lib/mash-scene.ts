import { MASH_DECKS, type MashDJ, type MashState } from "./mash-engine"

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
  dot(c, 0, 0, 6, color)
  dot(c, 0, 0, 2, ink)
  line(c, cream, 2, -13, -2, -11, -7, -7, -10)
  line(c, "#a589cd", 2, 13, 2, 11, 7, 7, 10)
  c.restore()
}

function performer(c: Ctx, p: MashDJ, tick: number) {
  const { id, x, y, facing } = p
  const color = neon[id]
  const skin = ["#ffb280", "#9e5341", "#d58051"][id]
  const coat = ["#bc2844", "#1963b7", "#7b369f"][id]
  const walk = p.deck < 0 ? 6 : Math.sin(tick / 3) * Math.min(7, Math.abs(p.vx) * 2)
  const hit = p.move === "mash" ? Math.max(0, 1 - Math.abs(5 - p.frame) / 5) : 0
  if (p.deck >= 0) {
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
  if (p.stun) c.rotate(-Math.sign(p.vx) * facing * Math.min(0.46, p.stun / 26))
  for (const side of [-1, 1]) {
    const heel = side * (9 + walk)
    const lift = Math.max(0, walk * side)
    line(c, ink, 12, side * 4, -24, heel + 3, -14 - lift, heel, -6 - lift)
    line(c, "#48335d", 6, side * 4, -24, heel + 3, -14 - lift, heel, -6 - lift)
    line(c, ink, 11, heel, -5 - lift, heel + 6, -5 - lift)
    line(c, cream, 7, heel, -5 - lift, heel + 6, -5 - lift)
    line(c, color, 3, heel, -7 - lift, heel + 3, -7 - lift)
  }
  c.translate(3 * hit, Math.sin(tick / 6 + id) * 1.7)
  line(c, ink, 27, 0, -35, -2, -25)
  line(c, coat, 22, 0, -35, -2, -25)
  line(c, color, 4, 4, -36, 2, -21)
  line(c, cream, 3, -11, -21, 7, -21)
  for (const side of [-1, 1]) {
    const reach = side > 0 ? 38 * hit : 3 * walk / 4
    const gloveX = side * 17 + reach
    const gloveY = p.move === "mix" ? -52 : (side > 0 ? -34 : -24)
    const arm = [side * 7, -35, side * 14 + reach / 2, -27 - 8 * hit, gloveX, gloveY]
    line(c, ink, 12, ...arm)
    line(c, id === 0 ? cream : color, 8, ...arm)
    dot(c, gloveX, gloveY, 9, ink)
    dot(c, gloveX, gloveY, 7, id === 0 ? gold : color)
    dot(c, gloveX - 2, gloveY - 2, 2, cream)
  }
  dot(c, 1, -50, 17, ink)
  dot(c, 3, -49, 13, skin)
  if (id === 0) {
    for (let i = 0; i < 5; i++) dot(c, i * 6 - 13, -57 - Math.sin(i * 0.9) * 5, 7, ink)
    for (const dx of [0, 11]) {
      dot(c, dx, -49, 6, ink)
      dot(c, dx - 1, -51, 1.7, cream)
    }
  } else if (id === 1) {
    dot(c, 0, -59, 13, ink)
    dot(c, 0, -59, 11, color)
    line(c, ink, 7, -13, -56, 19, -56)
    line(c, color, 3, -13, -56, 19, -56)
    line(c, gold, 4, -7, -50, 15, -50)
  } else {
    for (const dx of [-14, 10]) {
      dot(c, dx, -63, 10, ink)
      dot(c, dx, -63, 6, coat)
      line(c, color, 3, dx - 4, -57, dx + 4, -57)
    }
    line(c, ink, 7, -11, -53, 3, -60, 13, -55)
  }
  if (id) for (const dx of [2, 11]) dot(c, dx, -49, 2.5, ink)
  line(c, ink, 2, 4, -42, 9, -42)
  dot(c, -11, -49, 7, ink)
  dot(c, -11, -49, 4, color)
  c.restore()
  if (!id && y > 115) {
    line(c, ink, 8, x - 6, y - 82, x, y - 76, x + 6, y - 82)
    line(c, gold, 4, x - 6, y - 82, x, y - 76, x + 6, y - 82)
  }
}

function score(c: Ctx, s: MashState) {
  for (const p of s.players) {
    const x = [8, 201, 394][p.id]
    const color = neon[p.id]
    box(c, x, 7, 185, 46, "#15102dee")
    box(c, x, 7, 5, 46, color)
    text(c, p.id ? p.name.toUpperCase() : "YOU", x + 37, 31, color, 20)
    text(c, p.stocks ? p.damage + "%" : "OUT", x + 99, 32, p.damage >= 75 ? gold : cream, 22)
    for (let i = 0; i < 3; i++) dot(c, x + 143 + i * 14, 24, 5, i < p.stocks ? color : "#433752")
    box(c, x + 11, 41, 163, 6, "#584766")
    box(c, x + 11, 41, 163 * p.charge / 100, 6, p.charge === 100 ? gold : color)
  }
  box(c, 587, 7, 71, 46, ink)
  text(c, String(Math.ceil(s.remaining / 60)), 623, 39, cream, 27)
  if (s.players[0].charge === 100 && s.players[0].stocks) text(c, "MIX READY", 92, 74, gold, 18)
}

export function drawMash(c: Ctx, s: MashState) {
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
  for (const id of [1, 2, 0]) {
    const p = s.players[id]
    if (p.stocks && !p.respawn) performer(c, p, s.tick)
  }
  for (const { x, y, id, age, label } of s.sparks) {
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * 2 * i / 10
      dot(c, x + Math.sin(a) * (20 + age * 2), y + Math.cos(a) * (20 + age * 2), 4 - age / 6, i % 2 ? cream : neon[id])
    }
    text(c, label, x, y - 25 - age, gold, 20)
  }
  score(c, s)
  c.restore()
}
