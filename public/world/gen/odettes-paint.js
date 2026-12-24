/**
 * Everything painted on the block across from B-Side: five shop signs, the piano
 * works, the Regulars' wall over the yard, Odette's chalkboard and menu, and the
 * gates that come down at seven. One canvas and one mesh. The city's own atlas
 * is full, and a signSources entry would cost a mesh and a canvas for each.
 *
 * Every word and picture here is made up for this street.
 */
import * as THREE from 'three'
import { makeRng } from '../engine/state.js'
import { addStreetPower } from '../engine/city-power.js'
import { brush } from './brush.js'
import { MeshBuilder } from './builder.js'
import { SHOP_FRONTS } from './shop-rooms.js'
import { HUM } from '../game/odettes-core.js'

/** Laid out on a 2048 sheet. Phones paint the same one at half size. */
export const SHEET_SIZE = 2048
export const cells = {
  wall: [0, 0, 2048, 664],
  works: [0, 664, 2048, 104],
  'gate-keys': [0, 768, 1024, 400], 'gate-tailor': [1024, 768, 1024, 400],
  'gate-cobbler': [0, 1168, 1024, 400], 'gate-florist': [1024, 1168, 1024, 400],
  'sign-keys': [0, 1568, 1024, 104], 'sign-tailor': [1024, 1568, 1024, 104],
  'sign-cobbler': [0, 1672, 1024, 104], 'sign-florist': [1024, 1672, 1024, 104],
  'sign-luncheonette': [0, 1776, 1024, 104],
  chalk: [1024, 1776, 184, 272], menu: [1208, 1776, 160, 272],
  dock: [1368, 1776, 680, 104], truck: [1368, 1880, 420, 168], kitchen: [1788, 1880, 168, 168],
  open: [0, 1880, 168, 112],
}
/** The part of a front a gate can cover, in the house's own metres. */
const GATE = { x: -3.25, y: 0.27, w: 6.5, h: 2.5 }
const NIGHT_SHOPS = ['keys', 'tailor', 'cobbler', 'florist']

const INK = '#1f2b2b', BONE = '#f1e6cb', GOLD = '#e0a83c', RED = '#b03a29', TEAL = '#2f6a63'
/** The keys under Walt's line, on a keyboard that starts at C and has its E at 16. Halves are the black ones. */
const SCALE = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6]
export const HUMMED = [...new Set(HUM.map(({ note }) => 14 + Math.floor((note + 4) / 12) * 7 + SCALE[(note + 4) % 12]))]

const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')

function tools(ctx, name) {
  const [x, y, w, h] = cells[name], rng = makeRng('odettes-paint:' + name)
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.translate(x, y)
  const fill = (color, ...box) => { ctx.fillStyle = color; ctx.fillRect(...box) }
  const path = (points) => { ctx.beginPath(); points.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py)) }
  return {
    w, h, rng, fill,
    disc: (color, cx, cy, rx, ry = rx, turn = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, turn, 0, Math.PI * 2); ctx.fill() },
    ring: (color, width, cx, cy, r, from = 0, to = Math.PI * 2) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, r, from, to); ctx.stroke() },
    poly: (color, points) => { ctx.fillStyle = color; path(points); ctx.closePath(); ctx.fill() },
    line: (color, width, points) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; path(points); ctx.stroke() },
    curve: (color, width, [a, b, c, d], filled) => { ctx.beginPath(); ctx.moveTo(...a); ctx.bezierCurveTo(...b, ...c, ...d); if (filled) { ctx.fillStyle = color; ctx.fill() } else { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.stroke() } },
    frame: (color, width, inset) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2) },
    say: (words, px, py, size, color, how) => brush(ctx, words, px, py, size, color, how),
    /** Letters with weight behind them. */
    raised: (words, px, py, size, color, shade, how, drop = size * 0.055) => { brush(ctx, words, px + drop, py + drop, size, shade, how); brush(ctx, words, px, py, size, color, how) },
    /** Weather: flecks of what is underneath, a little of it running down. */
    wear: (color, count, long = 1) => { ctx.fillStyle = color; for (let i = 0; i < count; i++) ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 4), rng.range(1, 3) * (rng.chance(0.14) ? 7 * long : 1)) },
    done: () => ctx.restore(),
  }
}
const cell = (ctx, name, paint) => { const t = tools(ctx, name); paint(t); t.done() }

// ---------------------------------------------------------------- the wall ---

/**
 * 1977, over the yard piano. It has had forty-odd summers of sun. After Crate
 * Dig somebody has been up a ladder: the same sign, wet, with a name added.
 */
function paintWall(ctx, fresh) {
  cell(ctx, 'wall', (t) => {
    const { w, h, rng, fill, disc, ring, poly, line, say, raised } = t
    const brick = '#d3c6a8', old = (color, amount = 0.6) => fresh ? color : mix(color, brick, amount)
    const field = old('#a93427', 0.52), cream = old('#f6ead0', 0.35), gold = old('#e8ae3e', 0.42), dark = old('#4a1814', 0.62), teal = old('#2b6b66', 0.5)
    fill(field, 0, 0, w, h)
    // Sun rays out of the piano, one shade off the field.
    for (let i = 0; i < 15; i += 2) {
      const a = Math.PI + (i / 15) * Math.PI, b = Math.PI + ((i + 1) / 15) * Math.PI
      poly(old('#b84231', 0.52), [[w / 2, h], [w / 2 + Math.cos(a) * 1500, h + Math.sin(a) * 1500], [w / 2 + Math.cos(b) * 1500, h + Math.sin(b) * 1500]])
    }
    t.frame(cream, 9, 24); t.frame(gold, 4, 40)

    // Ray's bass, warped a little, the way it has always been.
    const X = 214, Y = 330
    ctx.save(); ctx.translate(X, Y); ctx.rotate(-0.16); ctx.scale(1.12, 1.12)
    for (const [grow, color] of [[9, dark], [0, gold]]) {
      disc(color, 0, 92, 78 + grow, 84 + grow); disc(color, 0, -18, 58 + grow, 62 + grow); fill(color, -44 - grow, -6, 88 + grow * 2, 70)
    }
    disc(field, -74, 30, 24, 28); disc(field, 74, 30, 24, 28)
    fill(dark, -8, -222, 16, 250); disc(dark, 0, -232, 15, 19); for (const s of [-1, 1]) for (const y of [-232, -214]) line(dark, 6, [[0, y], [s * 28, y - 5]])
    fill(dark, -28, 74, 56, 10); fill(dark, -10, 118, 20, 50)
    for (const s of [-1, 1]) t.curve(dark, 6, [[s * 36, 34], [s * 22, 40], [s * 50, 70], [s * 34, 80]])
    for (const s of [-1, 0, 1]) line(cream, 2, [[s * 4, -212], [s * 9, 128]])
    ctx.restore()

    // Dolores' horn, pointed at the back door.
    ctx.save(); ctx.translate(1836, 238); ctx.rotate(-0.3)
    for (const [grow, color] of [[8, dark], [0, gold]]) {
      line(color, 17 + grow * 2, [[-92, 26], [104, 26]]); line(color, 15 + grow * 2, [[-26, 72], [66, 72]])
      ring(color, 15 + grow * 2, -26, 49, 23, Math.PI / 2, Math.PI * 1.5); ring(color, 15 + grow * 2, 66, 49, 23, -Math.PI / 2, Math.PI / 2)
      poly(color, [[-70, 12 - grow], [-128, -14 - grow], [-160, -38 - grow], [-168 - grow, -38 - grow], [-168 - grow, 90 + grow], [-160, 90 + grow], [-128, 66 + grow], [-70, 40 + grow]])
      for (const i of [0, 1, 2]) line(color, 17 + grow * 2, [[-6 + i * 27, 2], [-6 + i * 27, 82]])
      line(color, 13 + grow * 2, [[108, 16], [108, 36]])
    }
    for (const i of [0, 1, 2]) line(cream, 9, [[-6 + i * 27, -12], [-6 + i * 27, -2]])
    disc(field, -167, 26, 9, 54)
    ctx.restore()
    for (const [x, y, a] of [[1632, 206, -0.35], [1620, 262, -0.05], [1634, 318, 0.3]]) line(cream, 9, [[x, y], [x - Math.cos(a) * 46, y + Math.sin(a) * 46]])

    // The name.
    const the = say('THE', 960, 142, 42, cream, { weight: 0.2, gap: 0.5 }) / 2 + 34
    line(gold, 7, [[430, 122], [960 - the, 122]]); line(gold, 7, [[960 + the, 122], [1490, 122]])
    const big = { slant: 0.16, weight: 0.23, nib: 0.85, fit: 1040 }
    raised('Union Street', 948, 276, 112, cream, dark, big, 8)
    raised('Regulars', 948, 422, 124, cream, dark, { ...big, wide: 1.12, gap: 0.36 }, 9)
    // Saturdays, on a ribbon.
    poly(dark, [[372, 502], [1548, 502], [1524, 534], [1548, 564], [372, 564], [396, 534]])
    poly(teal, [[400, 492], [1520, 492], [1520, 554], [400, 554]])
    say('SATURDAYS IN THE YARD · BRING A CHAIR', 960, 538, 31, cream, { weight: 0.19, nib: 0.5, fit: 1050 })

    // Walt's end of it: a whole keyboard along the bottom.
    const top = 580, keys = 40, k = (w - 96) / keys
    fill(dark, 44, top - 9, w - 88, h - top - 38)
    for (let i = 0; i < keys; i++) fill(fresh && HUMMED.includes(i) ? gold : cream, 48 + i * k + 2, top, k - 4, h - top - 56)
    for (let i = 0; i < keys - 1; i++) if (![2, 6].includes(i % 7)) fill(fresh && HUMMED.includes(i + 0.5) ? gold : dark, 48 + (i + 1) * k - k * 0.3, top - 2, k * 0.6, 21)

    if (fresh) {
      say('hummed by Odette', 1770, 476, 27, cream, { slant: 0.2, weight: 0.14, nib: 0.6, fit: 330 })
      line(gold, 3, [[1610, 500], [1930, 495]])
      // Two coats, and the brick still shows a little.
      ctx.globalAlpha = 0.05
      for (let y = 0; y < h; y += 58) fill('#2a120e', 0, y, w, 3)
      for (let i = 0; i < 260; i++) fill(rng.chance(0.5) ? '#fff3da' : '#2a120e', rng.range(0, w), rng.range(0, h), rng.range(60, 260), rng.range(1, 3))
      ctx.globalAlpha = 1
      return
    }
    // The sun took the top. The gutter took the corner. Nobody took it down.
    for (let i = 0; i < 46; i++) {
      const x = 1500 + rng.range(-1, 1) * 420, y = rng.range(-20, 190)
      ctx.globalAlpha = rng.range(0.12, 0.42); disc(brick, x, y, rng.range(26, 110), rng.range(10, 46), rng.range(-0.5, 0.5))
    }
    for (let i = 0; i < 34; i++) { ctx.globalAlpha = rng.range(0.1, 0.34); disc(brick, rng.range(0, w), rng.range(0, h), rng.range(24, 120), rng.range(8, 34), rng.range(-0.3, 0.3)) }
    ctx.globalAlpha = 0.5
    for (let y = 0; y < h; y += 58) { fill(mix(brick, '#8f826a', 0.5), 0, y, w, 4); for (let x = (y / 58 % 2) * 70; x < w; x += 140) fill(mix(brick, '#8f826a', 0.5), x, y, 3, 58) }
    ctx.globalAlpha = 0.8; t.wear(brick, 3400, 1.6); t.wear(mix(brick, '#ffffff', 0.25), 1300)
    ctx.globalAlpha = 1
  })
  // Paint stops where the brush did. The canvas is empty past that edge.
  const [x, y, w, h] = cells.wall, rng = makeRng('odettes-paint:edge')
  ctx.save(); ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 420; i++) {
    const deep = rng.range(1, fresh ? 7 : 15), along = rng.range(6, 60)
    if (i % 4 < 2) ctx.fillRect(x + rng.range(0, w), y + (i % 2 ? 0 : h - deep), along, deep)
    else ctx.fillRect(x + (i % 2 ? 0 : w - deep), y + rng.range(0, h), deep, along)
  }
  ctx.restore()
}

/** Her own sign. It gets the last of the red. */
function paintOdette(ctx, fresh) {
  cell(ctx, 'sign-luncheonette', (t) => {
    const { w, h, fill, line, say, raised, disc } = t
    const board = '#efe5cd', tired = (color, k) => fresh ? color : mix(color, board, k)
    fill(board, 0, 0, w, h)
    t.frame(tired(RED, 0.45), 5, 7)
    raised('Odette’s', w / 2, 76, 58, tired(RED, 0.42), tired(GOLD, 0.62), { slant: 0.16, weight: 0.22, nib: 0.85 }, 4)
    say('LUNCHEONETTE', 166, 62, 24, tired(TEAL, 0.5), { weight: 0.18, fit: 244 })
    say('PIE · OPINIONS', 858, 62, 24, tired(TEAL, 0.5), { weight: 0.18, fit: 244 })
    line(tired(GOLD, 0.6), 4, [[52, 79], [280, 79]]); line(tired(GOLD, 0.6), 4, [[744, 79], [972, 79]])
    if (fresh) return
    ctx.globalAlpha = 0.85; t.wear(board, 900, 1.4); t.wear('#b9ab8c', 420, 1.5)
    ctx.globalAlpha = 0.7; for (const [x, y, r] of [[430, 40, 20], [604, 66, 17], [300, 52, 15], [910, 44, 18]]) disc(board, x, y, r, r * 0.6, 0.4)
    ctx.globalAlpha = 1
  })
}

// ---------------------------------------------------------------- the rest ---

function paintSigns(ctx) {
  cell(ctx, 'sign-keys', ({ w, h, fill, frame, say, raised, wear, disc }) => {
    fill('#d8a63f', 0, 0, w, h); wear('#c7922f', 260); frame(INK, 5, 7)
    raised('KEY OF B', w / 2, 77, 55, INK, '#f2cd76', { weight: 0.21, nib: 0.6, gap: 0.36 }, 4)
    say('LOCKSMITH', 132, 62, 24, INK, { weight: 0.18, fit: 190 }); say('KEYS CUT', 892, 62, 24, INK, { weight: 0.18, fit: 190 })
    for (const x of [252, 768]) { disc(INK, x, 36, 11); disc('#d8a63f', x, 36, 4); fill(INK, x - 3, 46, 6, 34); fill(INK, x, 66, 11, 4); fill(INK, x, 74, 9, 4) }
  })
  cell(ctx, 'sign-tailor', ({ w, h, fill, frame, raised, say, line, ring }) => {
    fill('#22304a', 0, 0, w, h); frame('#c8b88f', 3, 9)
    raised('Hem & Haw', w / 2, 76, 56, '#f0e3c2', '#0f1828', { slant: 0.12, weight: 0.17, nib: 0.95, fit: 440 }, 4)
    say('TAILORS', 118, 62, 23, '#c8b88f', { weight: 0.15, fit: 160 }); say('SECOND THOUGHTS', 890, 62, 23, '#c8b88f', { weight: 0.16, fit: 216 })
    line('#c8b88f', 3, [[208, 74], [236, 36]]); ring('#c8b88f', 3, 239, 32, 5); line('#e2705a', 2.5, [[240, 30], [252, 24], [250, 42], [262, 46]])
  })
  cell(ctx, 'sign-cobbler', ({ w, h, fill, frame, raised, say, wear }) => {
    fill('#5b3f2a', 0, 0, w, h); wear('#6b4c34', 300); frame('#dccba6', 4, 8)
    raised('Sole Proprietor', w / 2, 74, 50, '#f3dfae', '#2d1c10', { slant: 0.1, weight: 0.2, nib: 0.8, fit: 520 }, 4)
    say('SHOE REPAIR', 134, 61, 22, '#dccba6', { weight: 0.18, fit: 190 }); say('WE HEEL', 902, 61, 22, '#dccba6', { weight: 0.18, fit: 150 })
  })
  cell(ctx, 'sign-florist', ({ w, h, fill, frame, raised, say, disc, line }) => {
    fill('#2f4c3b', 0, 0, w, h); frame('#ece3cc', 3, 9)
    raised('Two Lips', w / 2, 76, 57, '#fbeedb', '#1a2c22', { slant: 0.18, weight: 0.2, nib: 0.9 }, 4)
    say('FLOWERS', 126, 62, 24, '#ece3cc', { weight: 0.17, fit: 176 }); say('APOLOGIES', 892, 62, 24, '#ece3cc', { weight: 0.16, fit: 190 })
    for (const [x, tint] of [[238, '#e8604a'], [264, '#f0b648'], [768, '#e8604a']]) { line('#8fb27a', 4, [[x, 52], [x + 2, 88]]); disc(tint, x - 6, 38, 8, 15, 0.3); disc(tint, x + 6, 38, 8, 15, -0.3); disc(tint, x, 40, 7, 14) }
  })
  cell(ctx, 'works', ({ w, h, fill, raised, line, wear }) => {
    fill('#e3d9c3', 0, 0, w, h); wear('#d5c9ae', 700)
    line(INK, 4, [[40, 12], [w - 40, 12]]); line(INK, 4, [[40, 95], [w - 40, 95]])
    raised('BEDFORD PIANO WORKS', w / 2, 80, 56, '#25443a', '#c79b4e', { weight: 0.23, nib: 0.65, wide: 1.25, gap: 0.5, fit: 1380 }, 4)
    brush(ctx, 'TUNED', 164, 71, 30, '#8d3f31', { weight: 0.18, fit: 200 }); brush(ctx, 'MENDED', w - 164, 71, 30, '#8d3f31', { weight: 0.18, fit: 200 })
  })
  cell(ctx, 'dock', ({ w, h, fill, say, wear }) => {
    fill('#e3d9c3', 0, 0, w, h); wear('#d5c9ae', 260)
    say('PIANOS IN · MUSIC OUT', w / 2, 52, 34, '#25443a', { weight: 0.2, nib: 0.6, fit: 620 })
    say('mind your fingers', w / 2, 88, 22, '#8d3f31', { slant: 0.16, weight: 0.14 })
  })
  cell(ctx, 'kitchen', ({ w, h, fill, frame, say }) => {
    fill('#efe5cd', 0, 0, w, h); frame(RED, 4, 7)
    say('KITCHEN', w / 2, 54, 25, INK, { weight: 0.18, fit: 130 }); say('RING TWICE', w / 2, 96, 20, RED, { weight: 0.18, fit: 130 })
    say('or whistle', w / 2 - 2, 134, 19, INK, { slant: 0.16, weight: 0.13, fit: 126 })
  })
  cell(ctx, 'open', ({ w, h, fill, frame, say }) => {
    fill(BONE, 0, 0, w, h); frame(RED, 5, 6); say('OPEN', w / 2, 64, 38, RED, { weight: 0.22, fit: 122 }); say('come on in', w / 2 - 2, 93, 16, INK, { slant: 0.16, weight: 0.13, fit: 124 })
  })
  cell(ctx, 'truck', ({ w, h, fill, raised, say, disc, line }) => {
    fill('#f1e6cb', 0, 0, w, h); fill(TEAL, 0, h - 30, w, 30); fill(GOLD, 0, h - 38, w, 8)
    raised('Early Bird', 264, 68, 46, RED, '#e9c98a', { slant: 0.16, weight: 0.2, nib: 0.85, fit: 262 }, 4)
    say('MILK · BREAD · GREENS', 268, 116, 19, INK, { weight: 0.17, fit: 272 })
    // The bird. It has been up since four.
    disc(GOLD, 62, 74, 34, 27, -0.2); disc(GOLD, 86, 44, 19); fill(INK, 88, 38, 6, 3); line(INK, 2, [[84, 36], [98, 34]])
    ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(102, 42); ctx.lineTo(120, 48); ctx.lineTo(102, 53); ctx.fill()
    line(TEAL, 9, [[42, 66], [54, 84], [74, 82]]); line(INK, 3, [[56, 100], [56, 122]]); line(INK, 3, [[70, 99], [70, 122]])
  })
  cell(ctx, 'menu', ({ w, h, fill, frame, say, line }) => {
    fill('#f6eed8', 0, 0, w, h); frame(TEAL, 4, 6)
    say('AT THE WINDOW', w / 2, 34, 15, RED, { weight: 0.2, fit: 132 }); line(TEAL, 2, [[20, 44], [w - 20, 44]])
    for (const [i, [what, price]] of [['Coffee', '50¢'], ['Egg cream', '$1'], ['Pie', '$2'], ['Pie, again', '$2'], ['Advice', 'free']].entries()) {
      say(what, 16, 72 + i * 34, 14, INK, { align: 'left', weight: 0.16, nib: 0.5, fit: 84 }); say(price, w - 16, 72 + i * 34, 14, RED, { align: 'right', weight: 0.17, nib: 0.5, fit: 34 })
    }
    say('no hurry', w / 2, h - 18, 16, TEAL, { slant: 0.2, weight: 0.14 })
  })
  cell(ctx, 'chalk', ({ w, h, fill, say, line, disc, ring, rng }) => {
    fill('#26302d', 0, 0, w, h)
    ctx.globalAlpha = 0.07; for (let i = 0; i < 40; i++) disc('#e8efe6', rng.range(0, w), rng.range(0, h), rng.range(16, 60), rng.range(4, 16), rng.range(-0.6, 0.6)); ctx.globalAlpha = 0.94
    say('TODAY', w / 2, 44, 24, '#f2d27a', { nib: 0, weight: 0.15, fit: 118 }); line('#f3efe2', 2.5, [[34, 56], [w - 34, 53]])
    say('cherry pie', w / 2, 90, 24, '#f3efe2', { nib: 0, weight: 0.14, slant: 0.1, fit: 146 })
    // A slice, with the steam still on it.
    line('#f3efe2', 3.5, [[52, 152], [132, 152], [110, 172], [62, 172], [52, 152]]); for (let i = 0; i < 5; i++) ring('#f29a86', 3.5, 62 + i * 15, 145, 6, Math.PI, 0)
    for (const x of [74, 92, 110]) { ctx.strokeStyle = '#cfd8cf'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, 130); ctx.bezierCurveTo(x - 8, 122, x + 8, 116, x, 106); ctx.stroke() }
    say('soup: ask', w / 2, 212, 20, '#a9d3c4', { nib: 0, weight: 0.13, fit: 130 }); say('no requests', w / 2, 248, 17, '#f3efe2', { nib: 0, weight: 0.13, fit: 140 })
    ctx.globalAlpha = 1
  })
}

/**
 * Roll-down gates, each painted by the shop behind it. You only see these after
 * seven, through the openings in the front, so each picture is laid out for the
 * windows and the door it is cut into.
 */
function paintGates(ctx) {
  const slats = ({ w, h, fill }) => {
    for (let y = 0; y < h; y += 16) { ctx.globalAlpha = 0.26; fill('#0d1416', 0, y + 12, w, 4); ctx.globalAlpha = 0.12; fill('#ffffff', 0, y, w, 4) }
    ctx.globalAlpha = 1
  }
  const stack = (say, words, x, y, step, size, color, how) => words.split(' ').forEach((word, i) => say(word, x, y + i * step, size, color, how))
  // Window 102 to 622, door 745 to 918.
  cell(ctx, 'gate-keys', (t) => {
    const { w, h, fill, disc, ring, say } = t
    fill('#233a4c', 0, 0, w, h); for (let i = 0; i < 44; i++) disc('#eadfb8', t.rng.range(0, w), t.rng.range(0, 190), t.rng.range(1.5, 4))
    // One key, nearly as long as the window. Its teeth are an octave.
    ring(GOLD, 28, 186, 186, 52); ring('#f3cf7c', 6, 186, 186, 61, Math.PI, Math.PI * 1.6); fill(GOLD, 236, 170, 366, 32); fill('#f3cf7c', 236, 172, 366, 7)
    for (let i = 0; i < 8; i++) fill('#f4ecd8', 292 + i * 38, 202, 35, 98)
    for (const i of [0, 1, 3, 4, 5]) fill('#14181d', 317 + i * 38, 202, 22, 58)
    say('KNOCK IN B', 360, 100, 40, '#f4ecd8', { weight: 0.18, fit: 440 })
    stack(say, 'BACK WITH THE BIRDS', 832, 122, 56, 32, GOLD, { weight: 0.18, fit: 136 })
    slats(t)
  })
  // Window 94 to 653, door 748 to 921.
  cell(ctx, 'gate-tailor', (t) => {
    const { w, h, fill, line, ring, say, disc } = t
    fill('#c9593f', 0, 0, w, h); fill('#22304a', 0, 206, w, h - 206)
    ctx.setLineDash([22, 18]); line('#f4e6c8', 6, [[0, 203], [w, 203]]); ctx.setLineDash([])
    // Shears, cutting the day off along the dotted line.
    for (const s of [-1, 1]) { line('#f1ead9', 22, [[232, 203 + s * 6], [404, 203 - s * 62]]); line('#f1ead9', 17, [[232, 203], [178, 203 + s * 40]]); ring(s < 0 ? '#20262f' : '#8fa3bd', 15, 146, 203 + s * 62, 31) }
    disc('#20262f', 242, 203, 10)
    say('Sew long', 520, 150, 58, '#f4e6c8', { slant: 0.14, weight: 0.2, nib: 0.85, fit: 236 }); say('see you at nine-ish', 526, 292, 28, '#e9cf9a', { slant: 0.12, weight: 0.15, fit: 230 })
    // A button on the door, holding on by a thread.
    disc('#e9cf9a', 834, 130, 50); disc('#c8a55e', 834, 130, 38); for (const a of [-12, 12]) for (const b of [-12, 12]) disc('#5a2a1e', 834 + a, 130 + b, 6)
    line('#f4e6c8', 4, [[822, 118], [846, 142], [838, 190], [862, 236], [826, 280], [858, 330]])
    slats(t)
  })
  // Window 71 to 402, door 425 to 599, window 622 to 953.
  cell(ctx, 'gate-cobbler', (t) => {
    const { w, h, fill, line, say, curve, poly } = t
    fill('#d79a3e', 0, 0, w, h); for (let i = -2; i < 12; i++) poly('#e0aa52', [[788, 380], [i * 128 - 30, 0], [i * 128 + 34, 0]])
    // A boot, laces out, fast asleep.
    ctx.save(); ctx.translate(598, 34); ctx.scale(0.9, 0.96)
    poly('#5a2f1e', [[60, 20], [214, 20], [222, 176], [330, 208], [378, 262], [378, 300], [60, 300]]); fill('#2a1a14', 48, 296, 340, 26); fill('#2a1a14', 48, 316, 96, 22)
    curve('#7b4630', 9, [[222, 176], [250, 200], [300, 200], [330, 230]]); for (let i = 0; i < 4; i++) line('#f4e6c8', 8, [[166, 54 + i * 34], [220, 42 + i * 34]])
    curve('#f4e6c8', 7, [[206, 40], [290, 0], [300, 90], [250, 96]])
    for (const x of [262, 326]) curve('#f4e6c8', 7, [[x - 18, 246], [x - 8, 260], [x + 8, 260], [x + 18, 246]])
    ctx.restore()
    for (const [x, y, s] of [[476, 270, 44], [522, 196, 60], [482, 116, 40]]) say('z', x, y, s, '#3b2415', { weight: 0.2 })
    stack(say, 'RESTING OUR SOLES', 236, 130, 84, 54, '#3b2415', { weight: 0.2, fit: 270 })
    slats(t)
  })
  // Window 71 to 575, door 622 to 795, window 850 to 992.
  cell(ctx, 'gate-florist', (t) => {
    const { w, h, fill, disc, curve, say, line } = t
    fill('#25513f', 0, 0, w, h); for (let i = 0; i < 26; i++) disc(i % 2 ? '#2c5e49' : '#1f4635', t.rng.range(0, w), t.rng.range(0, h), t.rng.range(30, 80), t.rng.range(12, 26), t.rng.range(-1, 1))
    // The name, taken literally.
    ctx.save(); ctx.translate(-56, 4); ctx.scale(0.8, 0.82)
    curve('#d8344a', 0, [[250, 196], [330, 60], [420, 110], [470, 150]], true); curve('#d8344a', 0, [[690, 196], [610, 60], [520, 110], [470, 150]], true)
    t.poly('#d8344a', [[250, 196], [470, 148], [690, 196], [470, 216]]); curve('#b8263d', 0, [[250, 196], [360, 380], [580, 380], [690, 196]], true)
    curve('#3a0f1c', 0, [[286, 200], [400, 176], [540, 176], [654, 200]], true); curve('#3a0f1c', 0, [[286, 200], [400, 252], [540, 252], [654, 200]], true)
    curve('#ff8f94', 12, [[340, 142], [370, 118], [400, 118], [424, 132]]); curve('#e5647a', 14, [[400, 304], [450, 318], [500, 318], [544, 300]])
    ctx.restore()
    // Holding a tulip, which has got as far as the door.
    line('#8fc07c', 12, [[290, 190], [690, 156]]); curve('#8fc07c', 15, [[560, 168], [600, 230], [680, 230], [740, 196]])
    for (const [dx, dy, a] of [[8, -16, 0.35], [8, 18, -0.5], [0, 0, -0.08]]) disc('#f3b94b', 720 + dx, 152 + dy, 38, 20, a)
    say('Sweet dreams', 322, 340, 42, '#fbeedb', { slant: 0.16, weight: 0.18, nib: 0.85, fit: 440 })
    stack(say, 'smell you later', 921, 160, 62, 26, '#cfe0bf', { slant: 0.12, weight: 0.15, fit: 116 })
    slats(t)
  })
}

/** `only` repaints what Crate Dig changes and leaves the rest of the sheet alone. */
export function paintSheet(ctx, { repainted = false, only = false } = {}) {
  if (!only) { ctx.clearRect(0, 0, SHEET_SIZE, SHEET_SIZE); paintSigns(ctx); paintGates(ctx) }
  paintWall(ctx, repainted)
  paintOdette(ctx, repainted)
}

// ---------------------------------------------------------------- the mesh ---

const INSET = 2
/** Part of a cell, in fractions from its bottom left. */
function rect(name, a = 0, b = 0, c = 1, d = 1) {
  const [x, y, w, h] = cells[name], L = x + INSET, B = y + h - INSET, W = w - INSET * 2, H = h - INSET * 2
  return { u0: (L + a * W) / SHEET_SIZE, u1: (L + c * W) / SHEET_SIZE, v0: 1 - (B - b * H) / SHEET_SIZE, v1: 1 - (B - d * H) / SHEET_SIZE }
}
const sheet = { uv: name => rect(name), uvAt: (r, u, v, su = 1, sv = 1) => [r.u0 + (r.u1 - r.u0) * u * su, r.v0 + (r.v1 - r.v0) * v * sv] }

/**
 * The quads, in three runs: the truck's side (day only), what is always there,
 * and the gates (night only). Day draws the first two and night the last two,
 * so one mesh does both with nothing more than where it starts and stops.
 */
export function signGeometry(landmark, lighting) {
  const { rows, works, yard } = landmark.frontage, b = new MeshBuilder(lighting, sheet)
  const hang = (name, x, y, z, w, h, ry = 0) => b.billboard({ x, y, z, w, h, ry, rect: rect(name), color: '#ffffff' })
  const { truck } = yard
  // Both flanks of its box body. The mesh is the city's own delivery truck (vehicles.js), parked.
  const tc = Math.cos(truck.yaw), ts = Math.sin(truck.yaw)
  for (const side of [-1, 1]) {
    const across = side * 1.075, back = -1.2
    hang('truck', truck.x + across * tc + back * ts, 2.16, truck.z - across * ts + back * tc, 2.7, 1.08, Math.atan2(-side * tc, -side * ts))
  }
  const always = b.idx.length
  for (const row of rows) {
    const shop = row.shops[0], face = row.z + row.depth / 2
    hang('sign-' + shop, row.x, 3.62, face + 0.125, row.bayWidth - 0.74, 0.58)
    for (const o of SHOP_FRONTS[shop].openings.filter(({ door }) => door)) hang('open', row.x + o.x + 0.12, o.y + 0.32, face - 0.33, 0.36, 0.24)
  }
  const front = works.z + works.d / 2, bay = works.w / 4
  hang('works', works.x, 8.38, front + 0.02, 12.4, 0.63)
  hang('dock', works.x + bay * 1.5, 4.44, front + 0.02, 5.1, 0.78)
  const deli = rows.at(-1), east = deli.x + deli.bayWidth / 2, street = deli.z + deli.depth / 2
  hang('wall', east + 0.02, 4.98, deli.z + 0.35, 12.2, 3.96, -Math.PI / 2)
  hang('kitchen', yard.door.x + 0.11, 1.85, yard.door.z, 0.46, 0.46, -Math.PI / 2)
  hang('menu', deli.x + 1.73, 1.72, street + 0.03, 0.45, 0.77)
  const { board } = yard, lean = 0.2, c = Math.cos(lean), s = Math.sin(lean)
  const chalk = (u, v) => ({ x: board.x + u * 0.29, y: board.y + v * 0.44 * c + 0.028 * s, z: board.z - v * 0.44 * s + 0.028 * c })
  b.quad([chalk(-1, -1), chalk(1, -1), chalk(1, 1), chalk(-1, 1)], '#ffffff', rect('chalk'))
  const gates = b.idx.length
  for (const row of rows) {
    const shop = row.shops[0], face = row.z + row.depth / 2
    if (!NIGHT_SHOPS.includes(shop)) continue
    for (const o of SHOP_FRONTS[shop].openings) {
      const x0 = o.x - o.w / 2, y0 = o.y - o.h / 2
      const part = rect('gate-' + shop, (x0 - GATE.x) / GATE.w, (y0 - GATE.y) / GATE.h, (x0 + o.w - GATE.x) / GATE.w, (y0 + o.h - GATE.y) / GATE.h)
      b.billboard({ x: row.x + o.x, y: o.y, z: face - 0.05, w: o.w, h: o.h, rect: part, color: '#ffffff' })
    }
  }
  const geometry = b.build()
  geometry.userData = { day: [0, gates], night: [always, b.idx.length - always] }
  return geometry
}

/** One canvas, one material, one mesh. Lit like any other wall, and dark when the street is. */
export function buildSigns(landmark, lighting, { small = false, repainted = false } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = small ? SHEET_SIZE / 2 : SHEET_SIZE
  const ctx = canvas.getContext('2d')
  if (small) ctx.scale(0.5, 0.5)
  paintSheet(ctx, { repainted })
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, roughness: 0.9, name: 'world:bedford-paint' })
  addStreetPower(material)
  const mesh = new THREE.Mesh(signGeometry(landmark, lighting), material)
  mesh.name = 'bedford-paint'
  mesh.receiveShadow = true
  let state = repainted
  return {
    mesh,
    show: when => mesh.geometry.setDrawRange(...mesh.geometry.userData[when]),
    /** Somebody has been up the ladder. Costs one upload, so it only happens out of sight. */
    repaint(next) {
      if (next === state) return false
      state = next
      paintSheet(ctx, { repainted: next, only: true })
      map.needsUpdate = true
      return true
    },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose(); map.dispose() },
  }
}
