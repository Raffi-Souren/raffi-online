/**
 * First Fitting. A printed Brooklyn that unfolds like a pop-up book.
 * Set pieces are drawn once per change of venue. Feet, fabric, house
 * lights and the audience follow the same beat as the input windows.
 */
import { LOOKS } from './runway-core.js'

const TAU = Math.PI * 2
const INK = '#18152e'
const GOLD = '#ffce70'
const PAPER = '#fff2cb'
const SKIN = '#dc855f'
const clamp = n => Math.min(1, Math.max(0, n))
const ease = n => { const t = clamp(n); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
const jitter = n => { const k = 4139 * Math.sin(n * 17.17 + 11); return k - Math.floor(k) }

// Ink, punch, horizon, roofline, distant skyline, catwalk, foreground.
const SETS = [
  ['#382453', '#ff6855', '#ffbb65', '#593053', '#c85957', '#563456', '#271f40'],
  ['#6c3f8e', '#ff72a3', '#ffad88', '#632852', '#e96385', '#95315b', '#311838'],
  ['#182462', '#697bff', '#8bffeb', '#242552', '#3b5eaa', '#384599', '#151834'],
  ['#143366', '#ef6658', '#ffd35a', '#252648', '#ae4c60', '#305376', '#141e39'],
  ['#120c35', '#e65473', '#ffad48', '#381848', '#af4062', '#863149', '#1a1235'],
]

function inks(c) {
  const brush = (fill, stroke, weight, shape) => {
    if (fill) {
      c.fillStyle = fill
      if (shape) c.fill(shape)
      else c.fill()
    }
    if (stroke) {
      c.lineWidth = weight
      c.strokeStyle = stroke
      if (shape) c.stroke(shape)
      else c.stroke()
    }
  }
  const path = (d, fill, stroke, weight = 1) => brush(fill, stroke, weight, new Path2D(d))
  const poly = (fill, ...xy) => {
    c.beginPath()
    c.moveTo(xy[0], xy[1])
    for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1])
    brush(fill)
  }
  const line = (color, weight, x, y, x2, y2) => {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x2, y2)
    brush(null, color, weight)
  }
  const oval = (x, y, w, h, fill, stroke, weight = 1, angle = 0) => {
    c.beginPath()
    c.ellipse(x, y, w, h, angle, 0, TAU)
    brush(fill, stroke, weight)
  }
  const rect = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h) }
  const gradient = (y, to, ...colors) => {
    const g = c.createLinearGradient(0, y, 0, to)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  // A little cut-paper four pointed star. Also the motif on the shoes.
  const glint = (x, y, r, color = PAPER) => {
    const a = r * .19
    poly(color, x, y - r, x + a, y - a, x + r * .8, y, x + a, y + a, x, y + r, x - a, y + a, x - r * .8, y, x - a, y - a)
  }
  return { c, path, poly, line, oval, rect, gradient, glint }
}

// Set design uses a 720-unit vertical coordinate system, x=0 at the seam.
function skyline(p, width, act) {
  const { c, rect, oval, line, gradient, glint, poly } = p
  const [sky, coral, glow, roof, far] = SETS[act]
  rect(gradient(0, 316, sky, coral, glow), -width / 2, 0, width, 720)
  // A screen-printed sun and dry brush clouds.
  oval(0, 210, 127, 127, gradient(80, 299, PAPER, glow))
  oval(0, 210, 136, 136, null, '#ffe9bc95', 1.2)
  for (let i = 0; i < 48; i++) {
    const x = width * (jitter(i) - .5), y = 90 + jitter(i + 35) * 204
    const span = 16 + 120 * jitter(i + 52)
    poly('#fff5dc28', x - span, y, x + span, y - 5, x + 4, y + 6)
  }
  for (let i = 0; i < width / 19; i++) {
    const x = width * (jitter(36 + i) - .5), y = jitter(i + 13) * 183
    glint(x, y, 1 + 5 * jitter(99 + i))
  }
  for (const layer of [0, 1]) {
    let x = -width / 2, i = 18 * layer
    while (x < width / 2) {
      const w = 11 + jitter(i) * 30, color = layer ? roof : far
      const y = 292 - (layer ? 28 : 46) * (1 + 1.4 * jitter(i + 10))
      rect(color, x, y, w + 1, 325 - y)
      if (i % 3 === 1) {
        rect(color, x + w * .2, y - w * .4, w * .6, 21)
        line(color, 2, x + w * .5, y, x + w * .5, y - 28)
      }
      for (let u = 3; u < w - 2; u += 6) for (let v = y + 5; v < 300; v += 8) {
        if (jitter(i + u * v) < .27) rect('#ffd49b99', x + u, v, 2, 3)
      }
      x += w
      i++
    }
  }
  // Brooklyn's roof tanks peek out at the horizon.
  for (const dir of [-1, 1]) {
    c.save()
    c.scale(dir, 1)
    const x = Math.min(244, width * .34), y = 176
    line(roof, 3, x - 10, y + 20, x - 15, y + 120)
    line(roof, 3, x + 10, y + 20, x + 15, y + 120)
    line(roof, 2, x - 11, y + 28, x + 11, y + 58)
    line(roof, 2, x + 11, y + 28, x - 11, y + 58)
    rect(roof, x - 15, y - 1, 30, 32)
    poly(roof, x - 20, y, x, y - 13, x + 20, y)
    rect(coral, x - 15, y, 3, 28)
    rect(INK, x - 15, y + 18, 30, 2)
    c.restore()
  }
}

// One row of stoops seen from the middle of the street, receding to the cut.
function facades(p, width, act) {
  const { c, rect, line, path, poly, oval } = p
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    let x = Math.min(width * .35, 324), i = 0
    while (x < width / 2 && i < 20) {
      const s = x / 320
      c.save()
      c.translate(x, 293 + 72 * s)
      // Windows grow with distance from the central vanishing point.
      c.transform(s, -.18 * s, 0, s, 0, 0)
      const brick = ['#733349', '#9f4243', '#6f2c41'][i % 3]
      rect(brick, 0, -303, 159, 330)
      rect('#f47257', 0, -303, 6, 321)
      for (let k = 0; k < 42; k++) rect('#ffae7e42', jitter(k) * 120, -290 + 270 * jitter(41 + k), 12, 2)
      rect(INK, -2, -316, 160, 14)
      rect('#ff8c52', -3, -317, 164, 4)
      for (const u of [28, 78, 128]) {
        rect(INK, u - 6, -302, 12, 9)
        for (const y of [-270, -189]) {
          rect('#542641', u - 17, y - 7, 34, 65)
          rect(INK, u - 14, y - 4, 28, 57)
          const lit = (i + u + y + side) % 3
          rect(lit ? '#fa9866' : '#3a2755', u - 11, y, 21, 46)
          rect(lit ? '#ffcf6b' : '#856088', u - 10, y, 5, 46)
          rect(INK, u - 1, y, 2, 46)
          rect(INK, u - 11, y + 18, 22, 4)
          rect('#de6551', u - 19, y - 9, 38, 5)
          rect('#f08756', u - 18, y + 51, 36, 4)
        }
      }
      // Iron fire escape and the diagonal drop ladder.
      for (const y of [-242, -161]) {
        rect(INK, 8, y + 34, 98, 6)
        rect(INK, 7, y + 5, 100, 3)
        for (let k = 10; k < 108; k += 8) rect(INK, k, y + 5, 2, 30)
      }
      for (const offset of [0, 16]) line(INK, 3, 32 + offset, -209, 78 + offset, -126)
      for (let k = 0; k < 8; k++) line(INK, 2, 35 + 6 * k, -203 + 10.5 * k, 51 + 6 * k, -203 + 10.5 * k)
      path('M12 -10V-73A26 26 0 0 1 64 -73V-10Z', INK, '#d86b54', 5)
      oval(38, -75, 18, 14, GOLD)
      rect('#46223a', 20, -72, 36, 52)
      for (let k = 0; k < 6; k++) {
        rect(INK, 12 - k * 6, -23 + k * 7, 56, 9)
        rect('#c95246', 12 - k * 6, -23 + k * 7, 56, 3)
      }
      if (act === 1) {
        for (let k = 0; k < 8; k++) {
          const u = k * 20
          poly(k % 2 ? '#ff4c64' : PAPER, u, -108, u + 21, -108, u + 5, -77, u - 16, -77)
          oval(u - 6, -76, 10, 8, k % 2 ? '#cf395f' : '#ffc97b')
        }
      }
      c.restore()
      i++
      x += 155 * s
    }
    c.restore()
  }
}

function bridge(p, width) {
  const { c, rect, line, path, poly } = p
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    const x = Math.min(width * .36, 320)
    // Twin pointed arches in a stone pier.
    c.translate(x, 0)
    path('M-54 365V72H54V365H40V183Q40 144 24 130Q8 144 8 183V365H-8V183Q-8 144 -24 130Q-40 144 -40 183V365Z', '#24234a', '#98a4ec', 2)
    rect(INK, -60, 65, 120, 17)
    for (const u of [-52, -9, 34]) {
      rect('#24234a', u, 38, 18, 40)
      rect('#71fff0', u, 38, 18, 4)
    }
    for (let i = 0; i < 20; i++) rect('#b6e6ff60', -53, 90 + 12 * i, 10, 1.6)
    c.translate(-x, 0)
    const edge = width * .5
    const suspension = u => u < x ? 236 - 176 * (u / x) ** 2 : 60 + 192 * (1 - Math.exp((x - u) / 147))
    for (let u = 0; u < edge; u += 18) {
      line('#272757', 1.5, u, suspension(u), u, 300)
      line('#ffdda9', 4, u, suspension(u), u + 18, suspension(u + 18))
    }
    poly(INK, 0, 282, edge, 221, edge, 256, 0, 308)
    line('#83f8ff', 4, 0, 282, edge, 221)
    c.restore()
  }
}

function harbor(p, width) {
  const { c, rect, line, poly, gradient } = p
  rect(gradient(288, 450, '#f79073', '#51406b', '#192f52'), -width / 2, 288, width, 245)
  for (let i = 0; i < 95; i++) rect(i % 5 ? '#111e413d' : '#ffdeab', width * (jitter(i) - .5), 291 + jitter(37 + i) * 107, 10 + 68 * jitter(79 + i), 2)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    for (let x = Math.min(width * .38, 345); x < width / 2 + 100; x += 245) {
      c.save()
      c.translate(x, 294)
      const s = side > 0 ? 1 : .83
      c.scale(s, s)
      for (const u of [-20, 19]) line('#272243', 12, u, -160, u * 2.4, 0)
      for (let i = 0; i < 4; i++) line(INK, 4, i % 2 ? -25 : 25, -155 + i * 36, i % 2 ? 25 : -25, -119 + i * 36)
      poly(INK, -139, -154, -122, -173, 68, -173, 81, -154)
      rect('#ffb279', -134, -165, 190, 3)
      line(INK, 4, -130, -165, 6, -234)
      line(INK, 4, 6, -234, 76, -165)
      rect(INK, 3, -234, 7, 62)
      rect(INK, -112, -155, 2, 55)
      rect(INK, -135, -99, 47, 20)
      rect('#e65444', -134, -99, 40, 17)
      for (let k = -130; k < -93; k += 6) rect('#8c2240', k, -96, 2, 14)
      c.restore()
    }
    c.restore()
  }
}

function terminal(p, width) {
  const { c, rect, line, oval, path } = p
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    c.translate(0, 280)
    for (let x = 82; x < width / 2 + 185; x += 164) {
      c.save()
      c.translate(x, 0)
      path('M0 60V-170H166V60H144V-35A61 61 0 0 0 22 -35V60Z', '#301b3f', GOLD, 3)
      for (let k = 0; k < 3; k++) rect('#cd6443', 8, -155 + k * 8, 150, 3)
      line(GOLD, 2, 7, -165, 7, 60)
      line(GOLD, 2, 155, -165, 155, 60)
      oval(82, -111, 11, 11, GOLD)
      line(INK, 2, 82, -111, 80, -119)
      line(INK, 2, 82, -111, 88, -109)
      c.restore()
    }
    c.restore()
  }
}


function blossom(p, x, y, r, twist, a, b) {
  const { c, path, oval, glint } = p
  c.save()
  c.translate(x, y)
  c.rotate(twist)
  c.scale(r / 42, r / 42)
  for (let j = 0; j < 7; j++) {
    path('M0 1Q-23 -28 -8 -40Q9 -49 12 -31Q14 -17 0 1', a)
    path('M0 -1Q-7 -10 -5 -27L2 -14L7 -25Z', b)
    c.rotate(TAU / 7)
  }
  oval(0, 0, 10, 10, INK)
  glint(0, 0, 8)
  c.restore()
}

function houseLights(p, w, act, t, age) {
  const { c, line, oval, path, poly, glint } = p
  if (act === 4) {
    c.save()
    c.translate(0, 210)
    for (let k = 0; k < 5; k++) {
      const a = Math.sin(t * .44 + k) * .39
      const r = (125 + k * 46) * (.6 + .4 * ease(age * .56))
      oval(0, 0, r, 74 + k * 11, null, k % 2 ? GOLD : PAPER, 2 + k * .65, a)
      const u = t * .42 + k * 1.2
      c.save()
      c.rotate(a)
      glint(Math.cos(u) * r, Math.sin(u) * (74 + k * 11), 12)
      c.restore()
    }
    c.restore()
  }
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    if (!act) {
      const span = Math.min(w * .49, 467)
      const strand = u => 92 + 143 * Math.sin(Math.PI * u * .96) - 60 * u
      for (let j = 0; j < 20; j++) {
        const x = 32 + span * j / 20, y = strand(j / 20)
        line(INK, 1.6, x, y, x + span / 20, strand((j + 1) / 20))
        const r = 3 + 2 * Math.sin(j * .8 - t * 1.5)
        oval(x, y + 4, 11 + r, 11 + r, '#ffab4233')
        oval(x, y + 4, r, r + 1, PAPER)
      }
    } else if (act === 1) {
      c.globalAlpha = .85
      for (let k = 0; k < 5; k++) {
        const x = w * (.24 + k * .068)
        const y = 207 + 75 * Math.sin(k * 1.4 + side * .5 + t * .22)
        const r = (35 + 35 * jitter(k + side)) * ease(age - k * .12)
        if (r > 0) blossom(p, x, y, r, t * .15 + k, k % 2 ? '#fc384e' : '#75ffdf', k % 2 ? GOLD : '#47a195')
      }
    } else if (act === 2) {
      for (let j = 0; j < 13; j++) {
        const x = w * (.2 + j * .027)
        const crest = 86 + Math.cos(j * .44 + t) * 72
        poly(j % 2 ? '#ffe2a73d' : '#88ffef55', x, crest, x + w * .027, crest - 20, 0, 343)
        line('#fff4cfaa', 1.6, x, crest, 0, 343)
      }
    } else if (act === 3) {
      for (let i = 0; i < 4; i++) {
        const a = w * .23
        const y = 304 + i * 16 + 13 * Math.sin(t + i)
        path('M0 377 Q'+ a +' '+ (y - 75) +' '+ w / 2 +' '+ y +' L'+w / 2+' 430H0Z', i % 2 ? '#19638a' : '#29b4bd', '#b0ffef', 2)
      }
    }
    c.restore()
  }
}

function audience(p, w, lane, act, t, applause) {
  const { c, oval, rect, glint, path, line } = p
  const shirts = ['#f55363', '#5c50ba', '#242342', '#ffe092', '#2d7984']
  for (const dir of [-1, 1]) {
    c.save()
    c.scale(dir, 1)
    for (let row = 0; row < 2; row++) {
      const count = Math.ceil(w / 165) + 6
      for (let j = 0; j < count; j++) {
        const q = j / count, i = dir * (j + 7 * row + 21)
        const bob = Math.sin(t * Math.PI + i) * (act === 3 ? 12 : 3)
        const y = 291 + q * 130 + row * 24 + bob
        const x = lane * .47 + (w * .55 - lane * .47) * q + (1 - row) * 14
        const size = .35 + q * .76 + row * .2
        const face = ['#a94f42', '#ef9a69', '#754042', '#ffbc87'][Math.floor(jitter(i) * 4)]
        c.save()
        c.translate(x, y)
        c.scale(size, size)
        oval(2, 5, j % 3 ? 14 : 23, j % 3 ? 18 : 25, INK)
        oval(-4, 10, 11, 14, face)
        oval(-7, 10, 9, 3, INK)
        if (j % 4 === 1) {
          oval(0, -5, 28, 6, GOLD)
          rect('#f18048', -13, -14, 28, 10)
        } else if (j % 3 === 1) oval(4, -10, 11, 11, INK)
        path('M-23 39 Q-2 5 22 35 L55 244 H-56Z', row ? shirts[(j + 1) % 5] : '#332051')
        path('M-18 36 L-4 47 L-9 115 L-26 104Z', '#170f3977')
        if ((j + row) % 3 !== 0) {
          const up = -6 + bob - applause * 12
          line(face, 8, -8, 59, -22, up + 12)
          rect(INK, -29, up - 8, 16, 25)
          rect('#98b4ff', -28, up - 6, 3, 20)
          const flash = Math.max(0, Math.sin(i * 4 + t * 2.1) - .96) * 25
          if (flash) glint(-21, up - 5, flash * (17 + applause * 18))
        }
        c.restore()
      }
    }
    c.restore()
  }
}

function catwalk(p, width, space, t, act) {
  const { c, gradient, rect, line, poly, oval, glint } = p
  const [, , glow, , , top, bottom] = SETS[act]
  // Footlights on the front edge of the orchestra pit.
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    const edge = width / 2
    const lip = x => 365 + 99 * (x / edge)
    const pit = gradient(386, 671, INK, bottom, '#0e0a21')
    poly(pit, 0, lip(0), edge, lip(edge), edge, 720, 0, 720)
    for (const d of [0, 21]) line('#f6a463', 2, 0, lip(0) + d, edge, lip(edge) + d)
    for (let j = 1; j < 13; j++) {
      const x = edge * j / 13
      const y = lip(x) + 10
      const bright = Math.sin(t * Math.PI + j) > .45
      oval(x, y, 4, 4, bright ? PAPER : '#a55b62')
      if (bright) glint(x, y, 9, GOLD)
      poly('#fff3c308', x - 5, y + 12, x + 6, y + 12, x + 161, 720, x + 62, 720)
    }
    c.restore()
  }
  const span = y => space * (.22 + .78 * (y - 301) / 228)
  const strip = (u, v, color) => poly(color, u * span(301), 301, v * span(301), 301, v * span(720), 720, u * span(720), 720)
  strip(-1.64, 1.64, gradient(301, 660, top, bottom))
  strip(-.5, .5, '#ffc7dc12')
  for (const side of [-1, 1]) {
    strip(1.5 * side, 1.54 * side, glow)
    strip(1.56 * side, 1.6 * side, INK)
    strip(1.61 * side, 1.64 * side, '#ff7051')
    strip(.5 * side, .509 * side, '#ffe5b271')
    for (let i = 0; i < 9; i++) {
      const v = ((i + t * .7) % 9) / 9
      const y = 302 + 425 * v * v
      line('#ffdaba73', v * 2.4, span(y) * .51 * side, y, span(y) * 1.48 * side, y)
    }
  }
}

function markers(p, s, space, t) {
  const { c, glint, oval, poly, path } = p
  const cue = s.next
  const pose = cue?.type === 'pose' || cue?.lane === s.lane
  for (const i of [-1, 0, 1]) {
    const here = i === s.lane
    const lit = !!(s.frame && !s.done && cue && (pose ? here : cue.lane === null ? i : i === cue.lane))
    const due = lit ? clamp(1 - (cue.beat - s.beat) / 2) : 0
    const tone = pose ? GOLD : '#77ffe5'
    c.save()
    c.translate(i * space, 535)
    const size = Math.min(1, space / 123)
    c.scale(size, size)
    if (lit) {
      poly(pose ? '#ffd26630' : '#86ffdf33', -78, 2, 78, 2, (0.19 - i) * space, -240, (-.19 - i) * space, -240)
      oval(0, 0, 62, 18, tone + '66')
      oval(0, 0, 48 + 50 * (1 - due), 14 + 26 * (1 - due), null, tone, 2.5)
    }
    oval(0, 0, 47, 13, here ? '#291433' : '#050f2555', lit ? PAPER : '#fff1ca70', lit ? 3 : 1.6)
    if (lit && pose) glint(0, 0, 21 + 2 * Math.sin(t * TAU), GOLD)
    else if (lit) {
      c.scale(i > s.lane ? 1 : -1, 1)
      path('M-19 -3H4L-2 -11L24 0L-2 11L4 3H-19Z', tone)
    }
    c.restore()
  }
}

// Outfit pieces live on a 400-unit figure. Foot contacts, hips, shoulders
// and wrists all have separate arcs. The paper train lags the step.
function drape(p, look, cloth, pose, breeze, room) {
  const { c, path } = p
  const { accent, trim, shadow } = cloth
  if (look === 1) return
  c.save()
  c.translate(0, look === 0 ? 84 : 161)
  const billow = Math.min(room / 147, 1 + .085 * breeze + .12 * pose)
  c.scale((look === 0 ? 1 : -1) * billow, 1)
  if (look === 0) {
    path('M-40 8Q20 -10 44 -2C57 50 91 89 112 125Q148 178 136 231L103 211L106 261L56 239L37 275L-79 244L-59 152Z', accent, INK, 3)
    path('M33 5Q55 99 104 211L59 176L56 239L21 186L-67 227L-40 9Z', '#e97623')
    path('M40 24Q58 184 67 221L-73 235L-41 24Z', shadow)
    path('M45 10Q70 95 104 130T133 217M97 190L103 250L56 231L36 263', null, trim, 3)
  } else {
    path('M9 0Q53 -9 76 32C110 76 80 94 120 127Q158 161 136 218Q89 181 42 226Q32 135 12 114Z', accent, trim, 3)
    path('M41 11C40 64 114 137 107 204L81 203Q64 77 41 11', shadow)
    path('M60 22Q99 95 98 108T144 181Q129 144 106 143Z', '#ff81be')
    path('M50 34Q60 124 75 203M68 34Q104 161 140 204', null, PAPER, 2)
    for (let i = 0; i < 4; i++) blossom(p, 52 + i * 21, 77 + i * 32, 15 + i % 2 * 5, i, PAPER, accent)
  }
  c.restore()
}

function leg(p, side, look, cloth, swing, weight, pose, lift) {
  const { c, path, line, oval } = p
  const { color, accent, trim, shadow } = cloth
  const x = side * (16 - 16 * Math.max(0, swing) + 19 * pose)
  const knee = x + side * (7 * (1 - weight) + 9 * pose)
  const hem = 379 - 32 * (1 - weight) * (1 - pose) - 5 * pose + lift
  const w = [18, 24, 29][look]
  c.save()
  c.translate(x, hem)
  c.scale(side * (1 + swing * .07), 1)
  c.rotate((1 - weight) * .24)
  path('M-12 -7L11 -9Q13 3 21 6L30 11L31 18Q9 23 -14 17Z', look === 1 ? PAPER : trim, INK, 3)
  path('M-12 11L8 14L29 11L33 17L32 20L-14 21Z', INK)
  path('M-5 -1L9 1L19 9L6 11Z', look === 1 ? color : accent)
  line(PAPER, 2, 14, 6, 24, 10)
  c.restore()
  const base = look === 2 ? color : look === 1 ? '#272152' : '#392035'
  const mid = side * 17
  path('M'+(mid - 21)+' 180L'+(mid + 21)+' 182L'+(knee + 19)+' 282L'+(x + w)+' '+hem+'Q'+x+' '+(hem + 9)+' '+(x - w)+' '+hem+'L'+(knee - 15)+' 278Z', base, INK, 2.4)
  const fold = look === 2 ? shadow : INK
  path('M'+(mid + side * 15)+' 189L'+(knee + side * 5)+' 268L'+(x + side * w * .75)+' '+hem+'L'+(x + side * 4)+' '+hem+'L'+(knee - side * 4)+' 276Z', fold)
  line(look === 1 ? accent : '#ffe1cd6e', look === 1 ? 4 : 1.8, mid + side * 19, 209, x + side * (w - 3), hem - 2)
  if (look === 1) {
    oval(knee, 289, 14, 5, INK)
    line('#5a5ad4', 5, x - 20, hem - 6, x + 18, hem - 3)
  }
}

// Each pair is the angle of the upper sleeve and forearm measured from
// vertical. Turn the joints through their arcs so arms keep their length.
const HIP = [39, -50]
const POSES = [
  { lead: [96, 168], back: HIP, tilt: .08 },             // A wave to the stoop
  { lead: [115, -148], back: [115, -148], tilt: 0 },     // Open like petals
  { lead: [123, -120], back: [26, -5], tilt: -.04 },    // Tip the glasses
  { lead: [85, 128], back: HIP, tilt: .14 },             // A crane over the water
  { lead: [116, 173], back: [18, 24], tilt: .09 },      // Disco point
]

function sleeve(p, side, look, cloth, swing, pose, amount) {
  const { c, path, line, oval } = p
  const { color, accent, trim, shadow } = cloth
  c.save()
  c.scale(side, 1)
  const upper = mix(15, pose[0], amount) * TAU / 360
  const lower = mix(4 - 12 * swing, pose[1], amount) * TAU / 360
  const length = 57 - 13 * swing * (1 - amount)
  const elbowX = 40 + 56 * Math.sin(upper)
  const elbowY = 86 + 56 * Math.cos(upper)
  const wristX = elbowX + length * Math.sin(lower)
  const wristY = elbowY + length * Math.cos(lower)
  // Articulated sleeves run from shoulder to elbow and elbow to cuff.
  function piece(x, y, toX, toY, fore) {
    c.save()
    c.translate(x, y)
    c.rotate(-Math.atan2(toX - x, toY - y))
    const length = Math.hypot(toX - x, toY - y)
    if (fore) {
      c.save()
      c.translate(0, length)
      c.rotate(.12 + .1 * swing)
      if (pose === POSES[4].lead && amount > .65) {
        path('M-7 -4L6 -5L10 8L6 15L0 15L-2 26L-6 26L-7 12L-13 8L-12 4L-6 5Z', SKIN, INK, 1.8)
        p.glint(-4, 28, 8, GOLD)
      } else {
        path('M-7 -4L5 -5L9 7L5 20L2 21L-1 18L-4 11L-8 14L-9 9Z', SKIN, INK, 1.8)
      }
      path('M5 2L4 11L0 14L5 15L9 7Z', '#873e44')
      c.restore()
    }
    c.scale(1, length / 60)
    if (look === 1) {
      path('M-18 -5Q-7 -27 19 -8Q33 8 21 27Q34 36 20 58L-18 61Q-29 38 -19 27Q-27 7 -18 -5Z', color, INK, 2.5)
      path('M-18 -5Q-11 21 18 27L-18 25Q-32 9 -18 -5M-17 31L-8 53L18 57L-17 61Z', shadow)
      path('M-16 8L12 15L25 5L25 15L13 24L-16 18Z', accent)
      path('M-18 25Q-2 34 20 27', null, INK, 2)
    } else {
      path('M-13 0L15 -8L15 60L-13 61Z', color, INK, 2.4)
      path('M-13 1L-9 9L3 50L-13 60Z', shadow)
      line(trim, 2.2, 11, 2, 11, 57)
      path('M-12 40L7 49L-13 47Z', shadow)
    }
    if (fore) {
      path('M-15 50H16V61H-15Z', look === 2 ? trim : accent, INK, 2.2)
      oval(8, 55, 2.5, 2.5, PAPER)
    }
    c.restore()
  }
  piece(40, 86, elbowX, elbowY, false)
  c.restore()
  return () => {
    c.save()
    c.scale(side, 1)
    piece(elbowX, elbowY - 2, wristX, wristY, true)
    c.restore()
  }
}

function jacket(p, look, cloth, breeze) {
  const { path, line, oval, rect, glint } = p
  const { color, accent, trim, shadow } = cloth
  // Ribbed collar and inner layer.
  path('M-28 78L-13 66L16 67L31 88L30 200H-34Z', INK)
  path('M-14 69L-12 51H12L14 73L-1 92Z', SKIN)
  path('M-13 55L14 46L11 68L1 75L-13 66Z', '#964044')
  path('M-19 69Q1 87 17 69L14 99L-16 93Z', look === 0 ? PAPER : INK)
  if (look === 0) {
    const tail = -61 + breeze * 8
    path('M-16 65L-53 76L-40 105L-32 158Q-34 190 '+tail+' 287L-16 307L6 202L48 272L60 242L32 160L43 105L57 74L18 65L-2 131Z', color, INK, 3)
    path('M-33 115L-5 150L-15 178L-31 157Z M-23 173L-28 249L-16 292L-7 207Z M20 163L39 224L29 214L5 191Z', shadow)
    path('M-15 65L-43 82L-30 89L-39 96L7 151Z', '#ff6251', trim, 2.8)
    path('M19 63L39 85L28 88L37 101L-9 144Z', accent, trim, 2.8)
    path('M-9 148L-12 202L-21 293L'+(tail + 4)+' 283M10 195L48 259M-29 196L-48 214M27 186L43 199', null, trim, 3)
    path('M-34 154L33 148L35 161L-33 167Z', '#64253e', INK, 2)
    rect(GOLD, -8, 151, 18, 14)
    rect(INK, -4, 154, 10, 8)
    for (const x of [-15, 12]) for (const y of [129, 145, 177, 193]) oval(x, y, 3, 3, GOLD, INK, 1)
    glint(25, 114, 10)
  } else if (look === 1) {
    path('M-43 159Q0 190 40 159L36 191Q1 204 -41 191Z', trim, INK, 4)
    for (let j = 0; j < 3; j++) {
      const y = 73 + 33 * j
      path('M-43 '+y+' q-25 14 -7 35 q49 18 100 0 q16 -19 -8 -35Z', color, INK, 2.5)
      path('M-52 '+(y + 16)+'q26 27 100 16q-46 24 -98 3Z', shadow)
      path('M-37 '+(y + 7)+'q15 -7 67 0', null, '#929eff', 3)
    }
    path('M-52 74L0 102L52 74L56 98L0 126L-56 98Z', accent, trim, 2.5)
    path('M-51 109L0 134L51 109L50 117L0 143L-50 117Z', accent)
    path('M-25 52L-40 68L0 101L39 70L26 52L1 81Z', color, INK, 3)
    line(INK, 6, 0, 84, 0, 192)
    line(PAPER, 1.5, -1, 84, -1, 190)
    path('M-47 153L-25 170M44 153L22 170', null, INK, 5)
    path('M-26 191L-30 231L-23 224L-21 193Z', accent)
    glint(2, 102, 7)
  } else {
    path('M-18 67L-65 65L-40 113L-28 150L-43 212L-17 221L3 186L20 205L53 197L31 155L64 65L19 67L0 131Z', color, trim, 3)
    path('M-62 66L-31 74L-42 101ZM-38 100L-26 144L-4 153ZM30 107L44 98L32 144L16 153ZM-24 161L-16 212L-6 168Z', shadow)
    path('M-15 65L-49 68L-31 85L-40 92L5 151Z', '#f5daff', trim, 2)
    path('M17 65L50 67L30 86L39 93L-9 151Z', accent, trim, 2)
    path('M-28 146L33 149L36 169L-32 163Z', trim)
    path('M-29 149L28 152L-9 159L-31 156Z', accent)
    for (const y of [125, 137, 172, 184]) oval(-3, y, 2.8, 2.8, GOLD, trim, 1.6)
    blossom(p, 32, 90, 20, -breeze * .1, accent, GOLD)
    blossom(p, 36, 157, 24, .6 + breeze * .1, accent, trim)
  }
}

function portrait(p, tilt) {
  const { c, path, oval, line, glint } = p
  c.save()
  c.translate(0, 49)
  c.rotate(tilt)
  c.translate(0, -49)
  oval(-20, 39, 6, 8, SKIN, INK, 2)
  oval(20, 39, 6, 8, SKIN, INK, 2)
  path('M-19 19Q-1 5 21 19L18 48Q11 64 -1 64Q-20 61 -20 42Z', SKIN, INK, 2)
  path('M-19 24L-9 20L-13 35L-11 52L-18 47Z', '#a44842')
  // Wavy fringe, round acetate and the small gold hoop.
  path('M-18 41L-24 28Q-34 21 -23 15Q-28 5 -15 7Q-10 -1 -3 4Q6 -4 11 3Q29 1 25 13Q34 21 23 28L20 38L16 22Q13 29 5 29L5 21Q-4 31 -12 27L-9 20Q-15 25 -19 22Z', '#231629', INK, 2)
  path('M-26 15Q-16 6 -9 11M-5 9Q4 1 9 8M12 10Q24 6 22 15', null, '#683748', 2.6)
  path('M-19 39Q-10 55 -6 49Q-1 46 6 49Q12 55 19 39Q18 59 4 64Q-18 65 -19 39', '#3e1c28')
  path('M-5 52Q1 54 7 51Q3 57 -5 52', PAPER)
  path('M1 37L-2 45L4 45', null, '#90443f', 1.5)
  line(INK, 3, -20, 34, 20, 34)
  for (const x of [-10, 10]) {
    oval(x, 35, 8.5, 8, '#302444', INK, 2.4)
    path('M'+(x - 7)+' 35l6 -6h4l-9 9Z', '#997799')
  }
  oval(23, 46, 2, 3.6, null, GOLD, 1.6)
  glint(14, 32, 4.4)
  c.restore()
}

function model(p, s, t, x, height, hold, stride, turn, width) {
  const { c, oval } = p
  const look = s.look
  const { primary, accent, trim } = LOOKS[look]
  const hex = value => '#' + value.toString(16).padStart(6, '0')
  const cloth = { color: hex(primary), accent: hex(accent), trim: hex(trim), shadow: ['#97213e', '#29228c', '#8c409f'][look] }
  const still = s.done || !s.frame
  const stance = still ? 1 : hold
  const breeze = Math.sin(t * 1.84)
  const sign = s.lane ? -s.lane : (Math.floor((s.poseFrame || 0) / 100) % 2 ? 1 : -1)
  const swing = mix(stride, .24 * sign, stance)
  const sway = 4 * swing - sign * 6 * stance
  const pose = POSES[s.act]
  const lean = .033 * stride * (1 - stance) + .06 * turn + pose.tilt * sign * stance
  const lift = (1 - stance) * (1 - Math.abs(stride)) * 7
  c.save()
  c.translate(x, 513)
  c.scale(height / 400, height / 400)
  oval(2, -1, 79, 12, '#140b2c63')
  oval(-2, -3, 47, 8, '#140b2c8c')
  c.translate(0, -400 + 5 * stance - lift)
  // Fold the trailing fabric in on narrow phones so the full look fits.
  const room = (width * .48 - (look === 0 ? x : -x)) * 400 / height
  drape(p, look, cloth, stance, breeze, room)
  for (const dir of (swing < 0 ? [1, -1] : [-1, 1])) {
    leg(p, dir, look, cloth, dir * swing, 1 - Math.max(0, -dir * swing), stance, lift)
  }
  c.translate(sway, 183)
  c.rotate(lean)
  c.translate(0, -183 + Math.sin(t * 2.4) * 1.8)
  const cuffs = []
  for (const side of [-1, 1]) {
    const lead = side === sign
    const angles = !s.frame ? (lead ? [13, 4] : HIP) : lead ? pose.lead : pose.back
    cuffs.push(sleeve(p, side, look, cloth, -swing * side, angles, stance))
  }
  jacket(p, look, cloth, breeze)
  for (const cuff of cuffs) cuff()
  portrait(p, -.5 * lean + sign * .12 * stance)
  c.restore()
}


function shower(p, w, x, t, intensity) {
  const { glint, poly } = p
  for (let i = 0; i < 42; i++) {
    const u = jitter(8 + i), y = 70 + 515 * ((jitter(i + 2) + .12 * t) % 1)
    const xpos = (u - .5) * w + 21 * Math.sin(i + y * .019)
    if (Math.abs(xpos - x) < 53) continue
    const size = 1.5 + intensity * 5 + 2 * Math.sin(i * 14 + t)
    if (i % 3 === 0) glint(xpos, y, size * 1.4)
    else {
      const dx = Math.sin(t * 2 + i) * size
      poly(i % 2 ? GOLD : '#ff7986', xpos, y, xpos + dx, y - 6, xpos + 2 * dx, y, xpos + dx, y + 6)
    }
  }
}

function art(p, w, act) {
  skyline(p, w, act)
  if (act < 2) facades(p, w, act)
  else if (act === 2) bridge(p, w)
  else if (act === 3) harbor(p, w)
  else terminal(p, w)
  // Registration dots in the shadows, printed only when the flats change.
  for (let y = 0; y < 280; y += 10) {
    for (let x = -w / 2; x < w / 2; x += 10) {
      const r = clamp(Math.abs(x) / w * 3 - .31) * (2.1 - y / 170)
      if (r > .38) p.oval(x + y % 20 / 2, y, r, r, '#160a323b')
    }
  }
}

export function createRunwayScene(canvas) {
  const c = canvas.getContext('2d')
  const p = inks(c)
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let scenery = null
  let venue = -1

  function render(state) {
    const { width, height } = canvas
    if (!width || !height) return
    const w = width * 720 / height
    const portrait = w < 650
    const space = Math.min(w * .208, 205)
    const act = state.act
    const t = reduced ? 0 : state.beat || state.idleTime || 0
    const age = reduced || act === 0 ? 8 : state.actBeat
    const ageOf = frame => frame == null ? 100 : state.frame - frame
    const stepping = reduced ? 1 : ease(ageOf(state.moveFrame) / 13)
    const turn = (state.lane - state.fromLane) * Math.sin(Math.PI * stepping)
    const x = space * mix(state.fromLane, state.lane, stepping)
    const poseAge = ageOf(state.poseFrame)
    const hold = ease(poseAge / 5) * (1 - ease((poseAge - 19) / 11))
    const cheer = state.last?.points ? 1 - ease(ageOf(state.last.frame) / 23) : 0
    const size = Math.min(state.frame && !state.done ? 382 : 397, w * (state.frame ? .96 : 1.19))
    // Cache only the current venue, with no textures kept after leaving.
    if (!scenery && canvas.ownerDocument) scenery = canvas.ownerDocument.createElement('canvas')
    if (scenery && (venue !== act || scenery.width !== width || scenery.height !== height)) {
      scenery.width = width
      scenery.height = height
      const flat = scenery.getContext('2d')
      flat.setTransform(height / 720, 0, 0, height / 720, width / 2, 0)
      art(inks(flat), w, act)
      venue = act
    }
    c.save()
    c.setTransform(height / 720, 0, 0, height / 720, width / 2, 0)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    if (scenery) c.drawImage(scenery, -w / 2, 0, w, 720)
    else art(p, w, act)
    houseLights(p, w, act, t, age)
    if (age < .62) {
      const edge = w * .51 * ease(age / .62)
      for (const dir of [-1, 1]) {
        p.poly(INK, dir * edge, 0, dir * w, 0, dir * w, 720, dir * edge * 1.3, 720)
        p.line(GOLD, 5, dir * edge, 0, dir * edge * 1.3, 720)
      }
    }
    audience(p, w, space, act, t, cheer)
    catwalk(p, w, space, t, act)
    const beam = portrait ? 88 : 140
    p.poly('#fff0be20', x - beam, 513, x + beam, 513, 38, 0, -38, 0)
    p.oval(x, 513, beam, 24, '#fff0be24')
    markers(p, state, space, t)
    model(p, state, t, x, size, hold, Math.cos(t * Math.PI), turn, w)
    if (!reduced && (cheer || act === 4 || state.done)) shower(p, w, x, t, state.done ? 1 : cheer)
    c.restore()
  }

  function dispose() {
    if (scenery) scenery.width = scenery.height = 0
    scenery = null
    venue = -1
  }
  return { render, dispose }
}
