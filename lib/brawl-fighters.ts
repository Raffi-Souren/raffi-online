import { BASS_PULSE, BRAWL_CREW, brawlLift, brawlReach, brawlWindup, type Brawler, type BrawlState, type Rival } from "./brawl-game"

const ink = "#201c33"
const white = "#fff1d5"
const gold = "#ffca4c"
const mint = "#61f0db"
type Style = { skin: string; coat: string; shade: string; trim: string; pants: string; size: number; build: number }
const looks: Record<Rival | "raf", Style> = {
  raf:    { skin: "#f3ae75", coat: "#fc6338", shade: "#b72a30", trim: mint, pants: "#393652", size: 1.06, build: 1 },
  zip:    { skin: "#a95739", coat: "#29b691", shade: "#126073", trim: "#d6fc58", pants: "#213958", size: 1, build: .93 },
  tempo:  { skin: "#80422e", coat: "#fc599f", shade: "#ac2565", trim: gold, pants: "#542892", size: .97, build: 1 },
  brick:  { skin: "#e49260", coat: "#ffb737", shade: "#d24d1e", trim: "#d23346", pants: "#464263", size: 1.1, build: 1.22 },
  paint:  { skin: "#d78245", coat: "#9359ee", shade: "#593593", trim: "#67efbf", pants: "#225575", size: 1.02, build: 1.1 },
  spin:   { skin: "#ad5736", coat: "#3a8afa", shade: "#274295", trim: white, pants: "#312665", size: 1.03, build: .94 },
  rail:   { skin: "#ed9c6a", coat: "#49879d", shade: "#324767", trim: "#ff5444", pants: "#43465f", size: 1.13, build: 1 },
  gantry: { skin: "#995436", coat: "#f38c19", shade: "#a44320", trim: "#ffef70", pants: "#3a384c", size: 1.32, build: 1.24 },
  sunny:  { skin: "#b95f37", coat: "#ffce25", shade: "#ef6323", trim: "#ff4974", pants: "#2d2448", size: 1.24, build: 1 },
}

// The warning on the pavement uses the actual area of contact. Each fighter
// keeps this direction right through the swing, so going around works too.
export function drawWindup(ctx: CanvasRenderingContext2D, e: Brawler, wave: number) {
  if (e.windup <= 0) return
  const { back, reach, lane } = brawlReach(e)
  const ready = 1 - e.windup / brawlWindup(e, wave)
  ctx.save()
  ctx.translate(e.x, e.y)
  ctx.scale(e.facing, 1)
  ctx.beginPath()
  ctx.roundRect(-back, -lane, back + reach, lane * 2, 9)
  ctx.fillStyle = ready > .78 ? "#ff664a66" : "#ffbf5138"
  ctx.fill()
  ctx.strokeStyle = ready > .78 ? "#fff9c9" : "#ffcd5d"
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.clip()
  ctx.fillStyle = "#ff68454a"
  ctx.fillRect(-back, -lane, (back + reach) * ready, lane * 2)
  ctx.restore()
}

// The mint groove outlines the exact playable footprint. The pulse stays on
// the pavement where it was released, even if Raf dashes out of the circle.
export function drawPulse(ctx: CanvasRenderingContext2D, game: BrawlState) {
  if (!game.charge && !game.pulse) return
  const { x, y } = game.pulse || game.player
  const t = game.pulse ? game.pulse.time / BASS_PULSE.duration : 0
  const ready = game.charge >= 1
  ctx.save()
  ctx.translate(x, y)
  ctx.lineCap = "round"
  function groove(radius: number, color: string, width: number, fraction = 1) {
    ctx.beginPath()
    ctx.ellipse(0, 0, BASS_PULSE.width * radius, BASS_PULSE.depth * radius, 0, -Math.PI / 2, Math.PI * (2 * fraction - .5))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  if (game.pulse) {
    ctx.globalAlpha = 1 - t
    groove(1, mint, 5)
    groove(.16 + .82 * (1 - (1 - t) ** 3), white, 6)
    groove(.08 + .7 * t, gold, 3)
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12
      const dx = Math.cos(angle) * BASS_PULSE.width
      const dy = Math.sin(angle) * BASS_PULSE.depth
      const r = .4 + t * .55
      ctx.beginPath()
      ctx.moveTo(dx * r, dy * r)
      ctx.lineTo(dx * (r + .12), dy * (r + .12))
      ctx.strokeStyle = i % 2 ? mint : gold
      ctx.lineWidth = 3
      ctx.stroke()
    }
  } else {
    groove(1, "#15204088", 4)
    groove(1, ready ? gold : mint, ready ? 4 : 3, game.charge)
  }
  ctx.restore()
}

/** Side-on poses, in local coordinates facing right. Feet sit at y = 0. */
export function drawBrawler(ctx: CanvasRenderingContext2D, game: BrawlState, enemy?: Brawler) {
  const who = enemy?.rival || "raf"
  const actor = enemy || game.player
  const { skin, coat, shade, trim, pants, size, build } = looks[who]
  const move = enemy ? BRAWL_CREW[enemy.rival].move : game.jumpHeight > 18 ? "kick" : game.combo % 3 === 0 ? "cross" : "jab"
  const wind = enemy?.windup ? 1 - enemy.windup / brawlWindup(enemy, game.wave) : 0
  const crouch = Math.sin(Math.min(1, wind * 2) * Math.PI / 2)
  const strike = enemy ? enemy.attacking / .2 : game.attack / .18
  const extend = Math.sin(Math.PI * Math.min(1, strike * .72))
  const kicking = move === "sweep" || move === "kick" || move === "wheel"
  const slam = move === "slam"
  const airborne = enemy ? brawlLift(enemy) : game.jumpHeight
  const charging = enemy ? 0 : game.charge
  const blasting = enemy || !game.pulse ? 0 : Math.max(0, 1 - game.pulse.time / .22)
  const knocked = enemy ? enemy.hurt / .2 : Math.max(0, (actor.hurt - .52) / .18)
  const step = actor.moving && !strike && !airborne ? Math.sin(actor.stride) : 0
  const breath = Math.sin(game.elapsed * 4.5 + (enemy?.id || 0))
  const lift = Math.abs(step) * 3 + breath * 1.2 - crouch * (slam ? -4 : 8) - (slam ? 18 * extend : 0)
  const lean = step * .04 - crouch * .18 + extend * (kicking ? -.36 : .3) - knocked * .28 - (enemy ? airborne * .012 : charging * .11)
  const glove = who === "paint" || who === "zip" ? ink : who === "brick" || enemy?.boss ? trim : skin

  function oval(x: number, y: number, rx: number, ry: number, color: string, outline = 0) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
    if (outline) { ctx.lineWidth = outline; ctx.strokeStyle = ink; ctx.stroke() }
  }
  function shape(color: string, outline: number, ...points: number[]) {
    ctx.beginPath()
    ctx.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    if (outline) { ctx.lineWidth = outline; ctx.strokeStyle = ink; ctx.stroke() }
  }
  function line(color: string, width: number, ...points: number[]) {
    ctx.beginPath()
    ctx.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }

  ctx.save()
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  ctx.translate(actor.x, actor.y)
  oval(0, 0, 28 * size, 6 * size, "#16152d65")
  ctx.translate(0, -airborne)
  if (enemy?.launch && enemy.launch.peak && airborne > 5) {
    const direction = Math.sign(enemy.launch.to - enemy.launch.from)
    for (let i = -1; i <= 1; i++) {
      line(i ? white : gold, 3, -direction * 22, -50 + i * 10, -direction * (i ? 40 : 55), -47 + i * 10)
    }
  }
  ctx.scale(actor.facing * size, size)
  if (!enemy && game.dodge > 0) {
    ctx.translate(0, -32)
    ctx.rotate((1 - game.dodge / .32) * 2 * Math.PI)
    ctx.scale(.85, .64)
    ctx.translate(0, 52)
  }
  // Front and rear legs flex independently. A planted heel never sinks below the ground.
  for (const side of [-1, 1]) {
    const kick = side === 1 && kicking ? extend : 0
    const tuck = airborne ? (side === 1 ? 13 : 6) : 0
    const ankleX = side * (16 + 16 * step) + kick * 39 - tuck
    const ankleY = -6 - Math.max(0, side * step) * 7 - tuck - kick * (move === "sweep" ? 15 : 48)
    const kneeX = side * 11 + 7 + step * side * 7 + kick * 15 + crouch * 5
    const kneeY = -24 - lift / 2 - tuck - kick * (move === "sweep" ? 2 : 24)
    const path = [side * 8, -40 - lift, kneeX, kneeY, ankleX, ankleY]
    line(ink, 17 * build, ...path)
    line(pants, 12 * build, ...path)
    line(side === 1 ? trim : "#ffffff36", 2, side * 8 - 4, -38 - lift, kneeX - 4, kneeY, ankleX - 4, ankleY)
    ctx.save()
    ctx.translate(ankleX, ankleY)
    ctx.rotate(-kick * 1.2)
    shape(white, 2.7, -8, 5, -7, -4, 2, -6, 13, 0, 14, 5)
    line(coat, 3.5, -5, 0, 4, 0)
    line(ink, 1.7, -6, 2, 12, 2)
    ctx.restore()
  }
  ctx.translate(0, -40 - lift)
  ctx.rotate(lean)
  // Local origin moves to the hips for the jacket and head.
  function arm(front: boolean) {
    const pull = front ? crouch : 0
    const punch = front && !kicking ? extend : 0
    const raised = slam ? 40 * crouch : charging * 16 + blasting * 9
    const sx = (front ? 12 : -14) * build
    const ex = (front ? 19 : -21) + punch * 17 - pull * 14
    const ey = -7 - punch * 16 - raised * .63
    const fx = (front ? 29 : -7) + punch * (move === "cross" ? 38 : 26) - pull * 21 + (front ? 1 : -1) * 19 * blasting
    const fy = (front ? -26 : -19) - raised - punch * (move === "hook" ? 28 : 14) + pull * (move === "hook" ? 18 : 5) + (slam ? extend * 38 : 0)
    const width = 12 * build
    line(ink, width + 5, sx, -21, ex, ey, fx, fy)
    line(front ? coat : shade, width, sx, -21, ex, ey, fx, fy)
    line(front ? white : trim, 2, sx + 2, -23, ex + 3, ey - 3)
    line(trim, width + 1, fx + (ex - fx) * .27, fy + (ey - fy) * .27, fx + (ex - fx) * .38, fy + (ey - fy) * .38)
    const r = enemy?.boss || who === "brick" ? 11 : 8
    oval(fx, fy, r, r * .96, glove, 2.7)
    line("#ffffff85", 2, fx, fy - r + 3, fx + 3, fy - r + 4)
    if (charging && front) {
      const radius = 9 + 8 * charging
      const color = charging >= 1 ? gold : mint
      oval(fx, fy, radius + 5, radius + 5, "#52edcf44")
      oval(fx, fy, radius, radius, ink)
      oval(fx, fy, radius * .45, radius * .45, color)
      oval(fx, fy, 2, 2, ink)
      ctx.beginPath()
      ctx.arc(fx, fy, radius, -Math.PI / 2, Math.PI * (charging * 2 - .5))
      ctx.strokeStyle = color
      ctx.lineWidth = 3.5
      ctx.stroke()
      const a = game.elapsed * 7
      oval(fx + Math.cos(a) * radius * .7, fy + Math.sin(a) * radius * .7, 2, 2, white)
    }
    if (punch > .7) line(white, 2, fx + 11, fy, fx + 19, fy - 2)
  }
  arm(false)
  ctx.save()
  ctx.scale(build, 1)
  if (who === "zip") {
    shape("#174451", 3, -21, -35, -34, -31, -33, -4, -15, 0)
    line(trim, 4, -31, -21, -28, -22)
  }
  if (who === "sunny") {
    shape(coat, 3, -14, -29, -30, -39, -29, -16, -48, 15 + breath * 3, -21, 9, -11, 22, 11, -11)
    shape(shade, 0, -16, -22, -39, 8, -20, 3, -13, 12)
  }
  shape(coat, 3, -20, -26, -3, -34, 16, -27, 16, -5, 13, 3, -17, 3, -21, -7)
  shape(shade, 0, -19, -24, -5, -12, 15, -8, 12, 1, -16, 1)
  line(ink, 4, -15, 1, 12, 1)
  if (who === "brick") {
    for (const y of [-20, -10, 0]) {
      line(ink, 13, -16, y, 12, y)
      line(coat, 10, -16, y, 12, y)
      line(white, 1.7, -15, y - 2, -6, y - 2)
    }
  } else if (who === "gantry") {
    for (const x of [-11, 8]) line(white, 5, x, -27, x, -2)
    line(ink, 4, -16, -9, 13, -9)
  } else if (who === "paint") {
    shape(pants, 1.8, -16, 0, -12, -24, 9, -19, 15, 0)
    oval(-6, -13, 3, 4, gold)
    oval(0, -8, 3, 2, trim)
    oval(-9, -6, 2, 1.5, white)
  } else if (who === "zip") {
    line(ink, 6, -16, -2, 12, -25)
    line(trim, 2, -16, -2, 12, -25)
  } else {
    shape(ink, 0, -6, -27, 4, -8, 13, -27)
    line(white, 2, -9, -25, 3, -6, 12, -23)
    if (who === "rail") line(trim, 7, -17, -21, 9, -24)
    if (who === "raf") {
      oval(-9, -14, 6, 6, white, 1.6)
      line(coat, 2, -11, -12, -11, -17, -7, -17, -7, -15, -10, -15, -7, -12)
    }
  }
  ctx.restore()

  // Distinct head shapes remain legible at the smallest cabinet size.
  ctx.save()
  ctx.translate(0, -46)
  if (who === "tempo") {
    for (let i = 0; i < 5; i++) oval(-17 - i * 5, -15 + i * i * 1.8 + breath * i, 10 - i, 9 - i, ink)
    oval(-21, -14, 4, 5, trim)
  }
  if (who === "spin") {
    for (let i = 0; i < 9; i++) oval(-3 + Math.cos(i * .65) * 14, -9 - Math.sin(i * .65) * 10, 11, 11, ink)
    line("#594473", 3, -20, -16, -16, -21, -12, -21)
  }
  if (who === "sunny") {
    oval(-6, -12, 16, 12, ink)
    oval(-11, -24, 11, 10, ink)
    line(trim, 4, -16, -18, -5, -16)
  }
  shape(skin, 3, -16, -5, -10, -14, 8, -16, 17, -8, 17, 1, 20, 5, 16, 7, 14, 15, 3, 18, -12, 13)
  shape("#3b123649", 0, -15, -8, 0, -8, -1, 9, 10, 15, 0, 16, -12, 11)
  oval(-10, 5, 5, 5, skin, 1.5)
  line(ink, 2, 8, 10, 13, 10)
  if (who === "brick" || who === "gantry" || who === "rail") {
    shape(who === "gantry" ? "#514456" : ink, 1.5, -6, 2, 2, 9, 15, 7, 14, 16, 4, 21, -6, 16)
    line(white, 1.5, 7, 11, 11, 11)
  }
  if (who === "sunny" || who === "spin" || who === "paint") {
    shape(who === "paint" ? mint : ink, 2.5, -8, -3, 21, -4, 17, 5, 4, 5, 1, 0)
    line(who === "sunny" ? gold : white, 2, 4, -1, 16, -2)
    line(white, 1.5, 10, 2, 14, -3)
  } else {
    oval(10, 1, 3, 4, white)
    oval(11, 1, 1.8, 3, ink)
    line(ink, 2.6, 5, -4, 14, -2)
  }
  if (who === "raf") {
    oval(10, 1, 7, 7, "#afdaef35", 2)
    line(ink, 2, -7, -1, 3, 0)
    for (let i = 0; i < 5; i++) oval(-14 + i * 7, -11 - 5 * Math.sin(i), 7, 7, ink)
    line(trim, 3, -17, -1, -16, -12, -9, -19, 2, -21)
    oval(-14, 4, 8, 10, trim, 3)
    oval(-14, 4, 4, 6, "#11728d")
  } else if (who === "gantry" || who === "zip") {
    const helmet = who === "gantry" ? white : trim
    oval(-1, -11, 19, 13, helmet, 3)
    line(ink, 7, -18, -6, 21, -6)
    line(helmet, 3, -18, -6, 21, -6)
    line(shade, 3, -11, -11, -7, -19)
    line(shade, 3, -4, -11, 0, -19)
  } else if (who === "brick") {
    oval(-5, -22, 7, 7, coat, 3)
    oval(-2, -12, 17, 11, "#51487c", 3)
    line(ink, 11, -15, -6, 14, -8)
    line("#8a78c9", 6, -15, -6, 14, -8)
  } else if (who === "paint" || who === "rail") {
    shape(who === "paint" ? coat : pants, 3, -19, -6, -20, -18, -10, -23, 16, -18, 18, -6)
    if (who === "paint") line(trim, 5, -27, -8, -7, -9)
    else line(ink, 5, 1, -7, 25, -7)
    oval(7, -13, 3, 3, trim)
  } else {
    if (who === "tempo") {
      shape(ink, 2, -17, 0, -19, -17, -10, -23, 14, -19, 17, -13, 6, -9)
      line(coat, 4, -14, -6, 12, -12)
    }
    oval(-9, 11, 4, 6, gold, 1.7)
  }
  ctx.restore()
  arm(true)
  if (knocked > .35) {
    for (const i of [-1, 0, 1]) line(white, 3, 19, -31, 29 + 7 * i, -32 + i * 11)
  }
  ctx.restore()
}
