/**
 * Everything painted in Red Hook and round the stadium: the mural on the
 * containers, the save on the supporters' wall, arches and banners, shop
 * boards, shutters. One canvas and one material between them and one mesh for
 * each neighborhood, so what is behind you costs nothing.
 *
 * Every name, word and picture here is made up for these streets.
 */
import * as THREE from 'three'
import { addStreetPower } from '../engine/city-power.js'
import { MeshBuilder } from './builder.js'
import { isOpen, storeLayout } from './grounds.js'
import { CLUB, COACH, DOORS, GATE, PUB, RING, SOCIAL, VIEW, WALK, ribAt, standAt } from './match-day.js'
import { chewEdge, paintSheetOf, paintTools } from './paint-kit.js'
import { FARM, FIELD, HEADHOUSE, MURAL, SHIP, STORES, TRUCK, TRUCKS } from './red-hook.js'

/** Laid out on a 2048 sheet. Phones paint the same one at half size. */
export const SHEET_SIZE = 2048
export const cells = {
  mural: [0, 0, 1408, 600], save: [1408, 0, 640, 320],
  'banner-0': [1408, 320, 128, 448], 'banner-1': [1536, 320, 128, 448], 'banner-2': [1664, 320, 128, 448], 'hang': [1792, 320, 160, 200], 'flag': [1792, 520, 240, 150], 'flag-2': [1792, 670, 240, 98],
  terminal: [0, 600, 1408, 100], bowl: [0, 700, 720, 252], 'chant-0': [720, 700, 688, 46], 'chant-1': [720, 746, 688, 46], 'chant-2': [720, 792, 688, 46],
  'stores-rope': [720, 838, 688, 64], 'stores-coffee': [720, 902, 688, 64], 'stores-records': [0, 952, 688, 64], 'stores-ice': [688, 966, 688, 64],
  arch: [1408, 768, 224, 330], upper: [1632, 768, 224, 200], shutter: [1856, 768, 150, 210], open: [1632, 968, 150, 210], cart: [1782, 978, 240, 270],
  'truck-0': [0, 1030, 400, 80], 'truck-1': [400, 1030, 400, 80], 'truck-2': [800, 1030, 400, 80], 'truck-3': [0, 1110, 400, 80],
  tunnel: [0, 1320, 960, 716],
  farm: [400, 1110, 560, 80], fields: [960, 1110, 440, 70], ship: [0, 1190, 620, 64], pub: [620, 1190, 760, 64], social: [0, 1254, 760, 64], coach: [760, 1254, 620, 40],
}
const CREAM = '#f3e8cd', GOLD = '#e6a63a', INK = '#182225', CORAL = '#e2603f', SKY = '#8fc6c4', NAVY = '#1c3346'
const cell = (ctx, name, paint) => { const t = paintTools(ctx, cells[name], 'grounds-paint:' + name); paint(t); t.done() }

/** The sun going down over the harbor is a record, and the water is what it is playing. */
function mural(ctx) {
  cell(ctx, 'mural', (t) => {
    const { w, h, fill, disc, ring, line, poly, raised, say, wear, rng } = t
    for (const [i, color] of ['#f0b04a', '#ec9a45', '#e78545', '#df6d45', '#cf5746'].entries()) fill(color, 0, i * 76, w, 80)
    // The record, half of it under the water.
    disc('#f8dc8e', 704, 372, 262); disc(INK, 704, 372, 244)
    for (let r = 232; r > 96; r -= 9) ring(r % 27 < 9 ? '#4a4a48' : '#2b3335', 2, 704, 372, r)
    disc(CORAL, 704, 372, 88); disc('#f8dc8e', 704, 372, 70); disc(INK, 704, 372, 10)
    say('SIDE B', 704, 338, 21, INK, { weight: 0.22, nib: 0.4 })
    for (const a of [-2.5, -0.66]) { ctx.globalAlpha = 0.22; poly('#fff6d8', [[704, 372], [704 + Math.cos(a) * 240, 372 + Math.sin(a) * 240], [704 + Math.cos(a + 0.26) * 240, 372 + Math.sin(a + 0.26) * 240]]); ctx.globalAlpha = 1 }
    // Cranes on one side, the silos on the other.
    for (const [x, s] of [[118, 1], [286, 0.8]]) {
      line(NAVY, 13 * s, [[x, 400], [x + 34 * s, 176], [x + 70 * s, 400]]); line(NAVY, 13 * s, [[x - 42 * s, 196], [x + 196 * s, 170]]); line(NAVY, 5 * s, [[x + 34 * s, 118], [x + 186 * s, 170]]); line(NAVY, 5 * s, [[x + 34 * s, 118], [x - 40 * s, 194]]); line(NAVY, 13 * s, [[x + 34 * s, 118], [x + 34 * s, 178]])
      line(NAVY, 4 * s, [[x + 166 * s, 172], [x + 166 * s, 268]]); fill(CREAM, x + 128 * s, 268, 78 * s, 34 * s)
    }
    for (let i = 0; i < 8; i++) { const x = 1040 + i * 42, tall = 178; fill(i % 2 ? '#25435a' : NAVY, x, 400 - tall, 40, tall); disc(i % 2 ? '#25435a' : NAVY, x + 20, 400 - tall, 20, 9); for (let j = 0; j < 7; j++) fill(j < 2 + (i * 5) % 6 ? (j > 4 ? CORAL : j > 3 ? GOLD : SKY) : '#16283a', x + 9, 376 - j * 22, 22, 14) }
    fill(NAVY, 1034, 200, 346, 26)
    // A tug, late.
    poly(CORAL, [[906, 364], [1030, 364], [1014, 404], [926, 404]]); fill(CREAM, 944, 330, 52, 34); fill(NAVY, 951, 337, 15, 12); fill(NAVY, 973, 337, 15, 12); fill(INK, 1002, 318, 14, 46); line(CREAM, 5, [[906, 369], [1030, 369]])
    for (let i = 0; i < 4; i++) disc('#fbeecb', 1010 - i * 3, 304 - i * 26, 9 + i * 5)
    // Water, four bars of it.
    for (let i = 0; i < 5; i++) {
      const y = 392 + i * 40, points = [[0, h]]
      for (let x = 0; x <= w; x += 16) points.push([x, y + Math.sin(x * (0.013 + i * 0.002) + i * 1.7) * (16 - i) + Math.sin(x * 0.041 + i) * 5])
      points.push([w, h]); poly(['#2f8f92', '#257c84', '#1d6673', '#185262', '#143f50'][i], points)
      if (i < 4) line(i ? '#6fb8b4' : '#cfe9d8', 4, points.slice(1, -1).map(([x, q]) => [x, q + 7]))
    }
    raised('RED HOOK', w / 2, 556, 128, CREAM, '#0d2a36', { weight: 0.25, nib: 0.5, wide: 1.2, gap: 0.42, fit: 1240 }, 10)
    ctx.globalAlpha = 0.5; wear('#8c3f2c', 520, 1.8); ctx.globalAlpha = 0.16
    for (let x = 0; x < w; x += 16) fill(INK, x, 0, 5, h)
    ctx.globalAlpha = 1
  })
}

/** Everybody was there. The ground held nine hundred that year. */
function save(ctx) {
  cell(ctx, 'save', (t) => {
    const { w, h, fill, disc, line, poly, raised, say, wear, rng } = t, { teal, deep } = CLUB
    fill(deep, 0, 0, w, h)
    for (let i = 0; i < 260; i++) disc(['#2a7f78', GOLD, CREAM, '#18514f', '#b98a55'][i % 5], rng.range(0, w), rng.range(6, 118), rng.range(4, 8))
    poly('#2f7a52', [[0, 236], [w, 214], [w, h], [0, h]]); line(CREAM, 6, [[0, 262], [w, 238]])
    // The keeper, all the way across.
    line('#9aa7a3', 9, [[34, 40], [34, 250]]); line('#9aa7a3', 9, [[34, 40], [606, 32]]); line('#9aa7a3', 9, [[606, 32], [606, 232]])
    line(INK, 27, [[250, 168], [186, 206], [120, 196]]); line(INK, 27, [[250, 182], [204, 236], [140, 246]]); disc(CREAM, 108, 196, 17, 11); disc(CREAM, 128, 250, 17, 11)
    line(GOLD, 56, [[262, 172], [360, 128]]); line('#c4872a', 14, [[262, 190], [360, 148]]); line(GOLD, 25, [[366, 118], [440, 92], [500, 70]]); line(GOLD, 23, [[360, 142], [420, 134], [470, 108]])
    disc('#8a5a3a', 400, 106, 24); disc(INK, 396, 92, 25, 15); disc(CREAM, 512, 64, 19); disc(CREAM, 482, 100, 17)
    disc('#fbf6e6', 552, 66, 24); for (const [x, y] of [[552, 66], [566, 54], [540, 78], [562, 82], [540, 52]]) disc(INK, x, y, 5)
    raised('SAME TIME SATURDAY', w / 2, 302, 34, CREAM, '#0a2726', { weight: 0.23, nib: 0.5, gap: 0.4, fit: 600 }, 4)
    ctx.globalAlpha = 0.5; wear('#6d4433', 260, 1.4); ctx.globalAlpha = 1
  })
}

function banners(ctx) {
  const { teal, deep } = CLUB
  const cloth = (name, ground, paint) => cell(ctx, name, (t) => { t.fill(ground, 0, 0, t.w, t.h); t.frame(CREAM, 4, 7); paint(t); ctx.globalAlpha = 0.14; for (let x = 12; x < t.w; x += 32) t.fill('#000000', x, 0, 12, t.h); ctx.globalAlpha = 1 })
  cloth('banner-0', teal, ({ w, say, disc, ring }) => {
    // The crest: a bowl, a ball in it, and a year.
    disc(CREAM, w / 2, 96, 44); disc(teal, w / 2, 96, 38); ring(GOLD, 9, w / 2, 90, 25, 0.1, Math.PI - 0.1); disc(CREAM, w / 2, 86, 12)
    say('19', 36, 170, 22, CREAM, { weight: 0.22 }); say('77', w - 36, 170, 22, CREAM, { weight: 0.22 })
    for (const [i, l] of [...'REGS'].entries()) say(l, w / 2, 236 + i * 54, 40, i % 2 ? GOLD : CREAM, { weight: 0.25, nib: 0.5 })
  })
  cloth('banner-1', GOLD, ({ w, say, poly, line }) => {
    for (let i = 0; i < 5; i++) poly(i % 2 ? CREAM : teal, [[8, 60 + i * 46], [w / 2, 24 + i * 46], [w - 8, 60 + i * 46], [w - 8, 94 + i * 46], [w / 2, 58 + i * 46], [8, 94 + i * 46]])
    for (const [i, l] of ['LOUD', 'AND', 'LATE'].entries()) say(l, w / 2, 334 + i * 42, i === 1 ? 18 : 28, deep, { weight: 0.24, nib: 0.5, fit: 100 })
  })
  cloth('banner-2', '#c9502f', ({ w, say, disc, line, ring }) => {
    // Hands up.
    for (const [x, s, c] of [[38, 1, '#8a5a3a'], [66, 0.9, CREAM], [92, 1.05, '#c68f62']]) { line(c, 16 * s, [[x, 230], [x, 120]]); for (let i = 0; i < 4; i++) line(c, 5, [[x - 7 + i * 5, 124], [x - 10 + i * 7, 88 - (i % 3) * 6]]) }
    say('EVERY', w / 2, 296, 24, CREAM, { weight: 0.24, fit: 104 }); say('BODY', w / 2, 340, 30, GOLD, { weight: 0.25, fit: 104 }); say('SINGS', w / 2, 384, 24, CREAM, { weight: 0.24, fit: 104 }); ring(CREAM, 5, w / 2, 412, 9)
  })
  cell(ctx, 'flag', ({ w, h, fill, disc, ring }) => { fill(teal, 0, 0, w, h); fill(GOLD, 0, h * 0.36, w, h * 0.28); disc(CREAM, w * 0.42, h / 2, 42); ring(teal, 10, w * 0.42, h / 2 - 6, 24, 0.1, Math.PI - 0.1); disc(teal, w * 0.42, h / 2 - 10, 9) })
  cell(ctx, 'flag-2', ({ w, h, poly, fill }) => { fill(CREAM, 0, 0, w, h); poly(teal, [[0, 0], [w * 0.5, h / 2], [0, h]]); poly(GOLD, [[0, h * 0.24], [w * 0.26, h / 2], [0, h * 0.76]]) })
  cell(ctx, 'hang', ({ w, h, fill, frame, disc, ring, line, say }) => {
    fill('#143b34', 0, 0, w, h); frame(GOLD, 5, 7); disc(CREAM, w / 2, 86, 52); ring(GOLD, 8, w / 2, 86, 52); fill(GOLD, w / 2 - 7, 20, 14, 16)
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; line(INK, 3, [[w / 2 + Math.cos(a) * 40, 86 + Math.sin(a) * 40], [w / 2 + Math.cos(a) * 46, 86 + Math.sin(a) * 46]]) }
    line(CORAL, 5, [[w / 2, 86], [w / 2 + 8, 46]]); disc(INK, w / 2, 86, 5); say('90:06', w / 2, 178, 24, CREAM, { weight: 0.24, nib: 0.4 })
  })
}

function boards(ctx) {
  const { teal, deep } = CLUB
  const board = (name, ground, words, size, color, shade, how = {}, extra) => cell(ctx, name, (t) => { t.fill(ground, 0, 0, t.w, t.h); extra?.(t); t.raised(words, t.w / 2, t.h / 2 + size * 0.5, size, color, shade, { weight: 0.23, nib: 0.5, gap: 0.42, fit: t.w - 60, ...how }, Math.max(2, size * 0.07)) })
  // Straight onto the concrete, and the concrete is winning.
  cell(ctx, 'terminal', ({ w, raised, wear }) => { raised('HIGH TIDE  ·  HIGH FIDELITY', w / 2, 78, 60, '#27505a', '#8f8674', { weight: 0.22, nib: 0.45, wide: 1.3, gap: 0.6, fit: 1330 }, 3); ctx.save(); ctx.globalCompositeOperation = 'destination-out'; wear('#000000', 420, 1.6); ctx.restore() })
  cell(ctx, 'bowl', ({ w, h, fill, frame, raised, say }) => { fill(deep, 0, 0, w, h); frame(GOLD, 6, 12); raised('THE BOWL', w / 2, 146, 104, CREAM, '#071f1e', { weight: 0.25, nib: 0.5, wide: 1.1, gap: 0.42, fit: 640 }, 9); say('BROOKLYN REGULARS  ·  SATURDAYS', w / 2, 208, 30, GOLD, { weight: 0.2, nib: 0.4, fit: 600 }) })
  for (const [i, words] of ['LOUD AND LATE SINCE 1977', 'SAME TIME SATURDAY', 'WE BROUGHT OUR OWN DRUM'].entries()) board('chant-' + i, teal, words, 28, i === 1 ? GOLD : CREAM, deep, { wide: 1.2, gap: 0.6 })
  for (const [name, words, color, ground] of [['stores-rope', 'ROPE  ·  CANVAS  ·  WIRE', '#efe2c4', '#7a3a30'], ['stores-coffee', 'VAN BRUNT COFFEE STORES', '#f0ddb0', '#4c3226'], ['stores-records', 'PROSPECT RECORD PRESS', '#efe2c4', '#274b52'], ['stores-ice', 'HARBOR ICE COMPANY', '#e9f0ea', '#355a75']]) {
    board(name, ground, words, 38, color, '#1d1512', {}, ({ w, line }) => { for (const y of [7, 57]) line(color, 3, [[14, y], [w - 14, y]]) })
    cell(ctx, name, ({ wear }) => { ctx.globalAlpha = 0.75; wear('#7d4638', 200, 1.5); ctx.globalAlpha = 1 })
  }
  board('truck-0', '#b8402f', 'PUPUSAS DE LUZ', 40, '#ffe7b0', '#6d1f18', { fit: 350 }); board('truck-1', '#f1e2bd', 'SECOND HALF', 40, '#1f5c56', '#cdb98c', { fit: 340 })
  board('truck-2', '#f4e6c4', 'MANGO Y CHILE', 40, '#a93326', '#d8c393', { fit: 360 }); board('truck-3', '#2f5d7c', 'ICE FOR EVERYONE', 38, '#f4ead2', '#173449', { fit: 350 })
  board('farm', '#3f6b3b', 'HIGH TIDE FARM', 44, CREAM, '#1f3d20', { wide: 1.15, gap: 0.5, fit: 460 }, ({ frame, disc }) => { frame('#e9c25a', 3, 6); disc('#d5432f', 34, 40, 12); disc('#d5432f', 526, 40, 12) })
  board('fields', '#efe5cd', 'RED HOOK FIELDS', 34, '#a8452f', '#cbb98f', { fit: 390 }, ({ frame }) => frame('#a8452f', 4, 5))
  board('ship', '#22303a', 'SLOW FADE', 42, '#e9e0cb', '#101920', { wide: 1.4, gap: 0.7, fit: 520 })
  board('pub', '#0f2d28', 'THE EXTRA TIME', 40, GOLD, '#061613', { wide: 1.3, gap: 0.6, fit: 620 }, ({ line, w }) => { for (const s of [-1, 1]) line(GOLD, 4, [[w / 2 + s * 350, 32], [w / 2 + s * 322, 32]]) })
  board('social', deep, 'REGULARS SOCIAL CLUB', 38, CREAM, '#071f1e', { fit: 700 })
  board('coach', teal, 'REGULARS ON TOUR  ·  BACK BY MONDAY', 23, CREAM, deep, { fit: 570 })
}

/** Doors and windows. Brick arches, iron shutters, and what you can see past them. */
function openings(ctx) {
  const curve = (t, color, inset, rise) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(inset, t.h); ctx.lineTo(inset, rise + inset); ctx.quadraticCurveTo(inset, inset, t.w / 2, inset); ctx.quadraticCurveTo(t.w - inset, inset, t.w - inset, rise + inset); ctx.lineTo(t.w - inset, t.h); ctx.closePath(); ctx.fill() }
  cell(ctx, 'arch', (t) => {
    curve(t, '#c9bda5', 0, 120); curve(t, '#5d5547', 16, 112); curve(t, '#241f1c', 26, 106)
    // Steps going up into the noise, and light at the top of them.
    for (let i = 0; i < 9; i++) t.fill(['#3a322b', '#463b31', '#54463a', '#645242', '#77604a', '#8d7051', '#a68259', '#c19562', '#d9a96b'][i], 34 + i * 4, 316 - i * 24, t.w - 68 - i * 8, 13)
    ctx.globalAlpha = 0.5; t.disc('#f0c27c', t.w / 2, 92, 60, 26); ctx.globalAlpha = 1
    t.fill('#1f6b68', 30, 190, t.w - 60, 10); for (let i = 0; i < 4; i++) t.fill('#241f1c', 60 + i * 34, 200, 7, 130)
  })
  cell(ctx, 'upper', (t) => { curve(t, '#c9bda5', 0, 90); curve(t, '#3a4a4c', 14, 84); for (let i = 1; i < 4; i++) t.fill('#c9bda5', i * t.w / 4 - 4, 14, 8, t.h); t.fill('#c9bda5', 14, 96, t.w - 28, 8); ctx.globalAlpha = 0.35; t.poly('#a9d3d6', [[30, 200], [110, 20], [150, 20], [70, 200]]); ctx.globalAlpha = 1 })
  const frame = t => { curve(t, '#b9a487', 0, 34); curve(t, '#2a2523', 11, 30); t.fill('#cfc0a2', 0, t.h - 13, t.w, 13) }
  cell(ctx, 'shutter', (t) => { frame(t); for (const x of [15, 77]) { t.fill('#2f5a55', x, 34, 58, t.h - 50); for (let i = 0; i < 4; i++) t.fill('#254844', x + 6, 44 + i * 38, 46, 26); t.fill('#1b2f2d', x, 60, 58, 5); t.fill('#1b2f2d', x, 154, 58, 5) } t.disc('#c9a55e', 72, 112, 4) })
  cell(ctx, 'open', (t) => {
    frame(t); t.fill('#3d5963', 16, 30, t.w - 32, t.h - 44); t.poly('#6f929a', [[22, 170], [90, 32], [122, 32], [54, 170]])
    for (const x of [t.w / 2 - 3, 44, 100]) t.fill('#e6dcc4', x, 14, 5, t.h - 28); for (const y of [70, 112, 154]) t.fill('#e6dcc4', 14, y, t.w - 28, 5)
  })
  cell(ctx, 'cart', (t) => {
    curve(t, '#b9a487', 0, 70); curve(t, '#2a2523', 14, 64); t.fill('#274a45', 20, 74, t.w - 40, t.h)
    for (let i = 0; i < 10; i++) t.fill('#1e3b37', 24 + i * 20, 74, 3, t.h); for (const y of [110, 214]) t.fill('#1b2f2d', 20, y, t.w - 40, 9); t.fill('#1b2f2d', t.w / 2 - 2, 60, 5, t.h)
    for (let i = 0; i < 5; i++) t.line('#c9b48d', 5, [[t.w / 2, 72], [t.w / 2 + Math.cos(Math.PI * (1 + i / 4)) * 96, 72 + Math.sin(Math.PI * (1 + i / 4)) * 54]])
    t.disc('#c9a55e', t.w / 2 - 14, 170, 5); t.disc('#c9a55e', t.w / 2 + 14, 170, 5)
  })
}

/**
 * Through the gate's glass: the concourse, the way up, and the pitch at the end
 * of it. The sky, the lamps, the hatch, every other stripe of grass and a phone
 * here and there are left out of the paint: that is the light behind the doors
 * coming through (match-day.js).
 */
function tunnel(ctx) {
  const { teal, deep } = CLUB, { x0, x1, sky, stand, board, grass, floor } = VIEW
  cell(ctx, 'tunnel', (t) => {
    const { w, h, rng, fill, poly, line, disc } = t, mid = w / 2
    // A point on a side wall: `far` runs from the glass (0) to the mouth of the tunnel (1), `up` from floor to ceiling.
    const wall = (s, far, up) => { const e = 1 - (1 - far) ** 2, x = s < 0 ? x0 * e : w - (w - x1) * e, top = sky * e, foot = h - (h - floor) * e; return [x, foot + (top - foot) * up] }
    const patch = (color, s, a, b, lo, hi) => poly(color, [wall(s, a, lo), wall(s, b, lo), wall(s, b, hi), wall(s, a, hi)])
    fill('#4a4742', 0, 0, w, h); poly('#a89c87', [[0, h], [w, h], [x1, floor], [x0, floor]])
    for (const s of [-1, 1]) {
      patch(s < 0 ? '#d9cbae' : '#bfb197', s, 0, 1, 0, 1); patch(s < 0 ? teal : '#185652', s, 0, 1, 0, 0.36); patch(GOLD, s, 0, 1, 0.36, 0.385)
      for (const far of [0.18, 0.42, 0.68]) patch('#6f675a', s, far, far + 0.02, 0, 1)
    }
    // Something hot on the left, shirts on the right.
    patch(INK, -1, 0.22, 0.4, 0.13, 0.33); patch(CORAL, -1, 0.21, 0.41, 0.33, 0.4)
    for (const [i, color] of [CREAM, GOLD, CREAM].entries()) patch(color, 1, 0.23 + i * 0.06, 0.27 + i * 0.06, 0.16, 0.29)
    // The mouth: a stand with nobody sitting down in it, the boards, and the grass.
    fill('#23302f', x0, stand - 34, x1 - x0, 14); fill(deep, x0, stand - 20, x1 - x0, board - stand + 20)
    for (let y = stand - 14; y < board - 4; y += 9) for (let x = x0 + 3; x < x1; x += 8) disc(rng.pick([teal, teal, GOLD, CREAM, CREAM, CORAL, '#7a4a35', '#c98d64']), x + rng.range(-2, 2), y + rng.range(-2, 2), 3.6, 4.4)
    for (const x of [x0 + 96, x1 - 104]) poly('#1c2827', [[x, stand - 14], [x + 9, stand - 14], [x + 14, board], [x - 6, board]])
    fill(CREAM, x0, board, x1 - x0, grass - board); for (let i = 0; i < 6; i++) fill([teal, CORAL, INK][i % 3], x0 + 10 + i * 60, board + 6, 42, 12)
    fill('#3f7d43', x0, grass, x1 - x0, floor - grass)
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'
    fill('#000', x0, sky, x1 - x0, stand - 34 - sky)
    patch('#000', -1, 0.225, 0.395, 0.15, 0.32)
    for (let i = 0; i < 46; i++) fill('#000', rng.range(x0 + 6, x1 - 8), rng.range(stand - 6, board - 12), 3, 3)
    ctx.save(); ctx.beginPath(); ctx.rect(x0, grass, x1 - x0, floor - grass); ctx.clip()
    for (let i = -3; i < 3; i++) poly('#000', [[mid + i * 52, grass], [mid + i * 52 + 26, grass], [mid + (i + 0.5) * 118, floor], [mid + i * 118, floor]])
    ctx.restore()
    for (const y of [16, 58, 90]) for (const s of [-1, 1]) { const near = 1 - y / 118; poly('#000', [[mid + s * (54 + near * 70), y], [mid + s * (54 + near * 190), y], [mid + s * (54 + near * 176), y + 5 + near * 15], [mid + s * (54 + near * 66), y + 5 + near * 15]]) }
    ctx.restore()
    // Whoever is serving.
    const [sx, sy] = wall(-1, 0.31, 0.15); disc('#6b4532', sx, sy - 62, 9, 11); poly('#f4ead2', [[sx - 17, sy], [sx - 13, sy - 50], [sx + 13, sy - 50], [sx + 17, sy - 4]]); fill(CORAL, sx - 10, sy - 76, 20, 8)
    line(CREAM, 4, [[x0 + 2, grass + 26], [x1 - 2, grass + 26]]); line(CREAM, 5, [[mid - 66, grass + 26], [mid - 66, board - 12], [mid + 66, board - 12], [mid + 66, grass + 26]])
    ctx.globalAlpha = 0.5; for (let i = 1; i < 8; i++) line(CREAM, 1, [[mid - 66 + i * 16.5, board - 12], [mid - 66 + i * 16.5, grass + 26]]); ctx.globalAlpha = 1
    // The lights on their legs, over the roof of the far side.
    for (const x of [x0 + 54, x1 - 54]) { line('#23302f', 7, [[x, stand - 30], [x, sky + 66]]); fill('#23302f', x - 34, sky + 34, 68, 36) }
    poly('#33312d', [[x0, sky], [x1, sky], [x1, sky + 10], [x0, sky + 10]])
    // People going up into the noise, scarves on. The nearer they are, the bigger.
    const fan = (x, foot, tall, coat, scarf, up) => {
      const u = tall / 8
      for (const s of [-1, 1]) line('#1d2628', u * 0.95, [[x + s * u * 0.5, foot - u * 3.6], [x + s * u * 0.75, foot]])
      poly(coat, [[x - u * 1.25, foot - u * 6.5], [x + u * 1.25, foot - u * 6.5], [x + u * 1.05, foot - u * 3.1], [x - u * 1.05, foot - u * 3.1]])
      if (up) { for (const s of [-1, 1]) line(coat, u * 0.62, [[x + s * u * 1.05, foot - u * 6.1], [x + s * u * 1.7, foot - u * 8.6]]); line(scarf, u * 0.75, [[x - u * 1.8, foot - u * 8.8], [x, foot - u * 8.5], [x + u * 1.8, foot - u * 8.8]]) }
      else { for (const s of [-1, 1]) line(coat, u * 0.6, [[x + s * u * 1.15, foot - u * 6.1], [x + s * u * 1.45, foot - u * 3.8]]); line(scarf, u * 0.6, [[x - u * 0.7, foot - u * 6.6], [x + u * 0.7, foot - u * 6.6]]); line(scarf, u * 0.5, [[x + u * 0.5, foot - u * 6.5], [x + u * 0.7, foot - u * 4.4]]) }
      disc('#6b4532', x, foot - u * 7.3, u * 0.62, u * 0.75); disc('#201a19', x, foot - u * 7.55, u * 0.66, u * 0.6)
    }
    fan(398, 622, 74, '#7d8a86', GOLD); fan(426, 626, 78, INK, CREAM, true); fan(566, 630, 82, CORAL, CREAM)
    fan(346, 652, 104, '#caa15a', teal); fan(604, 660, 112, teal, GOLD, true); fan(646, 654, 76, '#b9c9c4', GOLD)
    fan(232, 694, 152, NAVY, GOLD); fan(744, 700, 158, '#8c3b2b', CREAM)
  })
}

export function paintSheet(ctx) {
  ctx.clearRect(0, 0, SHEET_SIZE, SHEET_SIZE)
  mural(ctx); save(ctx); banners(ctx); boards(ctx); openings(ctx); tunnel(ctx)
  chewEdge(ctx, cells.mural, 'grounds-paint:mural-edge', 7); chewEdge(ctx, cells.save, 'grounds-paint:save-edge', 6)
}

// ---------------------------------------------------------------- the mesh ---

const { rect, sheet } = paintSheetOf(cells, SHEET_SIZE)
/** Which way a flat thing has to turn to look that way. */
const NORTH = Math.PI, SOUTH = 0, WEST = Math.PI / 2, EAST = -Math.PI / 2

const hanger = (b) => (key, x, y, z, w, h, ry) => b.billboard({ x, y, z, w, h, ry, rect: rect(key), color: '#ffffff' })

/** Shutters and doors on all four walls; `skip` keeps a stretch of one clear for paint. */
export function dressStore(hang, store, skip = () => false) {
  for (const o of storeLayout(store).openings) {
    if (skip(o)) continue
    const n = { x: -Math.sin(o.yaw), z: Math.cos(o.yaw) }, [key, w, h, y] = o.kind === 'door' ? ['cart', 2.9, 3.2, 1.62] : [isOpen(o) ? 'open' : 'shutter', 1.6, 2.24, o.y]
    hang(key, o.x + n.x * 0.05, y, o.z + n.z * 0.05, w, h, o.yaw)
  }
}
/** The stretch of a store's top floor its name is painted across. */
const BAND = { w: 24, h: 2.23 }
export const underBand = store => o => o.side === store.face && o.floor === (store.floors ?? 4) - 1 && Math.abs(o.u) < BAND.w / 2 + 1

export function redHookPaint(lighting) {
  const b = new MeshBuilder(lighting, sheet), hang = hanger(b)
  hang('mural', MURAL.x - 1.34, 0.12 + MURAL.h / 2, MURAL.z, MURAL.w - 0.1, MURAL.h - 0.16, WEST)
  hang('terminal', HEADHOUSE.x - HEADHOUSE.w / 2 - 0.05, HEADHOUSE.y0 + HEADHOUSE.h / 2, HEADHOUSE.z, 62, 4.4, WEST)
  for (const store of STORES) {
    dressStore(hang, store, underBand(store))
    const yaw = (store.ry || 0) + store.face, floors = store.floors, out = store.d / 2 + 0.05
    hang(store.band, store.x - Math.sin(yaw) * out, (floors - 1) * 3.35 + 2.05, store.z + Math.cos(yaw) * out, BAND.w, BAND.h, yaw)
  }
  for (const [i, { x, z }] of TRUCKS.entries()) for (const [v, ry] of [[1, SOUTH], [-1, NORTH]]) hang('truck-' + i, x + 0.8, TRUCK.tall + 0.36, z + v * (TRUCK.wide / 2 - 0.1), 3.7, 0.74, ry)
  for (const [z, ry] of [[FARM.z0 - 0.12, NORTH], [FARM.z1 + 0.12, SOUTH]]) hang('farm', (FARM.gate[0] + FARM.gate[1]) / 2, 4.05, z, 7, 1, ry)
  hang('fields', FIELD.gate[0] - 6, 1.55, FIELD.fence.z1 + 0.12, 5.4, 0.86, SOUTH)
  hang('ship', SHIP.x - SHIP.wide / 2 - 0.06, SHIP.deck - 2.6, SHIP.z - 22, 24, 2.48, WEST)
  return b.build()
}

export function matchDayPaint(lighting) {
  const b = new MeshBuilder(lighting, sheet), hang = hanger(b)
  for (let i = 0; i < RING.sides; i++) {
    const s = standAt(i, 0.07), at = (u, out = 0) => [s.x + Math.cos(s.yaw) * u - Math.sin(s.yaw) * out, s.z + Math.sin(s.yaw) * u + Math.cos(s.yaw) * out]
    // The gate has the middle of the north stand to itself.
    if (i !== 16) for (const u of [-8.2, 0, 8.2]) {
      const [x, z] = at(u); hang('arch', x, 5.9, z, 6, 9.2, s.yaw); hang('upper', x, 15.6, z, 6, 6.2, s.yaw)
    }
    if (i !== 16) { const [x, z] = at(0, 0.76); hang('chant-' + i % 3, x, 21.4, z, 17.6, 1.18, s.yaw) }
    const rib = ribAt(i, 1.66); hang('banner-' + (i * 2 + 1) % 3, rib.x, 14.4, rib.z, 3.5, 12.25, rib.yaw)
  }
  hang('tunnel', GATE.x, DOORS.y, GATE.z + 0.24, DOORS.w, DOORS.h, NORTH)
  hang('bowl', GATE.x, 14.6, GATE.z - 2.66, 14, 4.9, NORTH)
  for (const s of [-1, 1]) hang('banner-0', GATE.x + s * (GATE.half + GATE.tower), 13.6, GATE.z - 3.56, 4.2, 14.7, NORTH)
  // The pub: its board on both streets, and the watch that hangs out over the corner.
  const front = PUB.z - PUB.d / 2, side = PUB.x + PUB.w / 2
  hang('pub', PUB.x, 3.62, front - 0.66, 10.4, 0.876, NORTH); hang('pub', side + 0.66, 3.62, PUB.z, 10.4, 0.876, EAST)
  for (const [dx, ry] of [[0.04, SOUTH], [-0.04, NORTH]]) hang('hang', side + 1, 5.62, front + 0.2 + dx, 1.5, 1.88, ry)
  dressStore(hang, PUB, ({ floor }) => floor === 0)
  dressStore(hang, SOCIAL, ({ side: s, floor }) => s === Math.PI && floor > 0)
  hang('save', SOCIAL.x, 7.35, SOCIAL.z - SOCIAL.d / 2 - 0.05, 14.6, 7.3, NORTH)
  hang('social', SOCIAL.x, 3.2, SOCIAL.z - SOCIAL.d / 2 - 0.16, 9.6, 0.8, NORTH)
  // Flags on the walk, drawn out by the wind off the water.
  for (let i = 0; i < 6; i++) for (const [j, x] of [WALK.x0 + 0.8, WALK.x1 - 0.8].entries()) {
    const z = WALK.z0 + 8 + i * 13, key = (i + j) % 2 ? 'flag' : 'flag-2', w = 2.3, h = key === 'flag' ? 1.44 : 0.94
    for (const [ry, out] of [[NORTH, -0.012], [SOUTH, 0.012]]) hang(key, x + w / 2 + 0.06, 8.9 - h / 2, z + out, w, h, ry)
  }
  for (const s of [-1, 1]) hang('coach', COACH.x + s * (COACH.wide / 2 + 0.06), 1.58, COACH.z + 0.9, 8.4, 0.54, s < 0 ? WEST : EAST)
  return b.build()
}

/** One canvas and one material, lit like any other wall and dark when the street is. */
export function buildGroundsPaint(lighting, { small = false } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = small ? SHEET_SIZE / 2 : SHEET_SIZE
  const ctx = canvas.getContext('2d')
  if (small) ctx.scale(0.5, 0.5)
  paintSheet(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, roughness: 0.9, name: 'world:grounds-paint' })
  addStreetPower(material)
  const group = new THREE.Group()
  group.name = 'grounds-paint'
  for (const [name, geometry] of [['red-hook', redHookPaint(lighting)], ['match-day', matchDayPaint(lighting)]]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = 'grounds-paint:' + name
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return { group, dispose() { group.removeFromParent(); for (const { geometry } of group.children) geometry.dispose(); material.dispose(); map.dispose() } }
}
