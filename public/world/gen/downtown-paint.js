/**
 * Everything painted Downtown and on the four shops you can walk into: a face,
 * a coat, a cassette, a pigeon with a chain on, eight shop windows and the
 * names over them. One canvas and one material between them and one mesh for
 * each side of town.
 *
 * Every name, word and picture here is made up for these streets.
 */
import * as THREE from 'three'
import { addStreetPower } from '../engine/city-power.js'
import { MeshBuilder } from './builder.js'
import { CINEMA, DECKS, HANDBALL, MARKET, REELS, ROW, ROWS, bays } from './downtown.js'
import { mix, paintSheetOf, paintTools } from './paint-kit.js'
import { ARCH, CLOCK, EYES, HOUSES, JACKET, frameOf } from './shop-houses.js'

/** Laid out on a 2048 sheet. Phones paint the same one at half size. */
export const SHEET_SIZE = 2048
export const cells = {
  face: [0, 0, 640, 460], jacket: [640, 0, 440, 440], cassette: [1080, 0, 968, 236], patio: [1080, 236, 520, 224], clock: [1600, 236, 224, 224], chalk: [1824, 236, 160, 200],
  pigeon: [0, 460, 576, 304], dig: [576, 460, 576, 304], poster: [1152, 460, 200, 280], hours: [1352, 460, 200, 120],
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['front-' + i, [(i % 6) * 336, 764 + Math.floor(i / 6) * 240, 336, 240]])),
  barber: [672, 1004, 760, 68], thrift: [672, 1072, 860, 68], terminal: [672, 1140, 1200, 60], casa: [0, 1244, 640, 92], market: [640, 1244, 760, 92], sundown: [0, 1336, 800, 64], papel: [0, 1400, 960, 60], arch: [0, 1460, 352, 480], wall: [352, 1460, 640, 262], cards: [992, 1460, 1040, 480],
}
const CREAM = '#f4ecd8', GOLD = '#e6a63a', INK = '#1b2226', CORAL = '#d9583f', TEAL = '#2f8f92', NAVY = '#1c3346', PLUM = '#7b4f86'
const cell = (ctx, name, paint) => { const t = paintTools(ctx, cells[name], 'downtown-paint:' + name); paint(t); t.done() }

/** The barber's. His glasses are two windows on the second floor, and somebody lives behind them. */
function face(ctx) {
  cell(ctx, 'face', (t) => {
    const { w, h, fill, disc, ring, line, poly, curve, wear, rng } = t, m = w / 10, X = u => w / 2 + u * m, Y = y => h - (y - 4.55) * m
    const skin = '#b67a50', warm = '#c98d60', shade = '#94603d', hair = '#2c211c'
    fill(skin, 0, 0, w, h); disc(warm, X(0), Y(8.6), 3.9 * m, 3.1 * m)
    // Tight at the sides, and lined up sharp enough to park a car against.
    for (let i = 0; i < 30; i++) { ctx.globalAlpha = 0.05 + i * 0.03; for (const s of [0, 1]) fill(hair, s ? w - (i + 1) * 0 - 40 + i * 0.6 : 0, i * 7, 40 - i * 0.6, h * 0.42 - i * 7) } ctx.globalAlpha = 1
    poly(hair, [[0, 0], [w, 0], [w, 34], [w - 44, 36], [w - 48, 62], [48, 62], [44, 36], [0, 34]])
    for (const s of [-1, 1]) { disc('#cf9068', X(s * 3.25), Y(7.0), 0.8 * m, 0.55 * m); line(shade, 5, [[X(s * 0.9), Y(10.7)], [X(s * 1.6), Y(10.82)], [X(s * 2.6), Y(10.72)]]) }
    // A beard you could lose a comb in.
    curve(hair, 0, [[0, Y(7.6)], [X(-3.9), Y(5.2)], [X(-2.4), Y(6.7)], [X(0), Y(6.78)]], false)
    poly(hair, [[0, Y(7.7)], [X(-4.2), Y(7.3)], [X(-3.2), Y(6.5)], [X(-1.9), Y(6.95)], [X(0), Y(6.8)], [X(1.9), Y(6.95)], [X(3.2), Y(6.5)], [X(4.2), Y(7.3)], [w, Y(7.7)], [w, h], [0, h]])
    for (let i = 0; i < 260; i++) { const x = rng.range(0, w), y = rng.range(Y(6.6), h); line(i % 3 ? '#43332b' : '#5a463a', 3, [[x, y], [x + rng.range(-9, 9), y + rng.range(7, 18)]]) }
    for (const s of [-1, 1]) { poly('#3a2b24', [[X(0), Y(7.12)], [X(s * 1.1), Y(7.28)], [X(s * 2.2), Y(6.86)], [X(s * 2.5), Y(7.06)], [X(s * 1.4), Y(6.6)], [X(0), Y(6.72)]]) }
    curve('#f4ecd8', 0, [[X(-1.15), Y(6.42)], [X(-0.6), Y(5.72)], [X(0.6), Y(5.72)], [X(1.15), Y(6.42)]], true); line('#c3543f', 6, [[X(-1.1), Y(6.36)], [X(-0.5), Y(5.9)], [X(0.5), Y(5.9)], [X(1.1), Y(6.36)]])
    // Nose, then the glasses.
    curve(shade, 9, [[X(-0.2), Y(8.6)], [X(-0.75), Y(7.5)], [X(-0.6), Y(7.2)], [X(0.1), Y(7.3)]]); disc('#a86c45', X(0.1), Y(7.5), 0.5 * m, 0.28 * m)
    for (const s of [-1, 1]) {
      const cx = X(s * EYES.u), cy = Y(EYES.y), r = EYES.r * m
      disc('#dfe9ea', cx, cy, r); disc('#bfd3d6', cx, cy + r * 0.18, r * 0.9, r * 0.78); ring(INK, 15, cx, cy, r); ring('#c9a45a', 4, cx, cy, r + 4)
      line(hair, 17, [[X(s * 0.75), Y(9.92)], [X(s * 1.7), Y(10.12)], [X(s * 2.95), Y(9.78)]]); line(INK, 11, [[X(s * (EYES.u + EYES.r)), cy - 6], [X(s * 5), cy - 14]])
    }
    line(INK, 12, [[X(-EYES.u + EYES.r), Y(8.5)], [X(0), Y(8.66)], [X(EYES.u - EYES.r), Y(8.5)]])
    ctx.globalAlpha = 0.45; wear('#7d4a35', 420, 1.5); ctx.globalAlpha = 0.13; for (let y = 0; y < h; y += 12) fill('#4b2c1e', 0, y, w, 2); ctx.globalAlpha = 1
  })
}

/** Size: van. Corduroy, one careful owner. */
function jacket(ctx) {
  cell(ctx, 'jacket', (t) => {
    const { w, fill, disc, line, poly, ring, rng } = t, cord = '#b5673a', dark = '#8d4c28', light = '#ce8450', wool = '#efe0bd'
    const body = [[128, 66], [312, 66], [330, 410], [110, 410]]
    const sleeve = s => [[w / 2 + s * 88, 62], [w / 2 + s * 150, 96], [w / 2 + s * 204, 340], [w / 2 + s * 196, 388], [w / 2 + s * 146, 396], [w / 2 + s * 104, 200]]
    for (const s of [-1, 1]) { poly(dark, sleeve(s)); ctx.save(); ctx.clip(); for (let i = -210; i < 210; i += 11) line(i % 2 ? '#a65c33' : cord, 7, [[w / 2 + s * 88 + i, 50], [w / 2 + s * 150 + i, 420]]); ctx.restore(); poly(dark, [[w / 2 + s * 206, 350], [w / 2 + s * 200, 394], [w / 2 + s * 142, 402], [w / 2 + s * 138, 366]]) }
    poly(cord, body); ctx.save(); ctx.clip(); for (let x = 104; x < 340; x += 9) { fill(light, x, 60, 3, 360); fill(dark, x + 5, 60, 2, 360) } ctx.restore()
    fill(dark, 110, 384, 220, 28); line(dark, 5, [[220, 90], [220, 408]])
    poly(wool, [[150, 58], [290, 58], [262, 150], [220, 104], [178, 150]]); poly('#7a4326', [[184, 58], [256, 58], [220, 100]]); for (let i = 0; i < 60; i++) disc('#fbf1d8', rng.range(160, 280), rng.range(62, 100), 3)
    for (let i = 0; i < 5; i++) { disc('#e9d3a0', 232, 146 + i * 56, 8); disc(dark, 232, 146 + i * 56, 3) }
    for (const s of [-1, 1]) { const x = w / 2 + s * 58; line(dark, 4, [[x - 32, 184], [x + 32, 184], [x + 32, 246], [x, 262], [x - 32, 246], [x - 32, 184]]); line(dark, 4, [[x - 34, 200], [x + 34, 200]]) }
    // Patches from places that may not exist.
    disc(TEAL, 162, 306, 27); ring(CREAM, 4, 162, 306, 21); disc(CREAM, 162, 306, 5); poly(GOLD, Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 13 : 30; return [282 + Math.cos(a) * r, 322 + Math.sin(a) * r] })); fill(CORAL, 254, 216, 52, 22)
    // The tag. Somebody haggled.
    line(CREAM, 3, [[312, 120], [350, 210]]); poly(CREAM, [[338, 208], [368, 200], [384, 262], [346, 272]]); line(CORAL, 5, [[350, 226], [366, 222]]); line(INK, 5, [[352, 244], [372, 239]])
  })
}

/** Ninety minutes, both sides. The spools are real and turn with the radio (game/downtown.js). */
export const DECK = { w: 34.8, h: 8.5, y: 4.9 }
function cassette(ctx) {
  cell(ctx, 'cassette', (t) => {
    const { w, h, fill, disc, ring, line, poly, raised, say, wear } = t, m = w / DECK.w, X = u => w / 2 + u * m, Y = y => h / 2 - (y - DECK.y) * m
    fill('#2b2f36', 0, 0, w, h); for (const [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) { disc('#5d646e', x, y, 9); line('#23262b', 3, [[x - 5, y - 5], [x + 5, y + 5]]) }
    fill(CREAM, 54, 16, w - 108, 178); for (const [i, c] of ['#d9583f', '#e6863a', GOLD, TEAL].entries()) fill(c, 54, 126 + i * 17, w - 108, 17)
    raised('TAPE DECK PARKING', w / 2, 53, 29, INK, '#cdbf9f', { weight: 0.25, nib: 0.4, wide: 1.2, fit: w - 190 }, 3)
    // The window and the two hubs.
    fill('#1a1d22', X(-9.2), Y(DECK.y + 1.95), 18.4 * m, 3.9 * m); fill('#39424b', X(-2.9), Y(DECK.y + 1.1), 5.8 * m, 2.2 * m); 
    fill('#1a1d22', X(-REELS.u) - 1.9 * m, Y(DECK.y + 1.9), 3.8 * m, 3.8 * m); fill('#1a1d22', X(REELS.u) - 1.9 * m, Y(DECK.y + 1.9), 3.8 * m, 3.8 * m)
    for (const s of [-1, 1]) { disc('#5b3a28', X(s * REELS.u), Y(REELS.y), (s < 0 ? 1.86 : 1.7) * m); ring('#7a5038', 2, X(s * REELS.u), Y(REELS.y), 1.72 * m) }
    disc(CORAL, 116, 90, 25); say('A', 116, 102, 28, CREAM, { weight: 0.26 })
    say('SIDE A', X(0), Y(DECK.y) - 5, 14, CREAM, { weight: 0.2 }); say('90 MIN', X(0), Y(DECK.y) + 17, 14, GOLD, { weight: 0.2 }); say('$4', w - 118, 98, 25, INK, { weight: 0.24 }); say('AN HOUR', w - 118, 117, 11, INK, { weight: 0.22 })
    poly('#3a3f47', [[150, h], [178, 200], [w - 178, 200], [w - 150, h]]); for (const x of [230, 330, w - 330, w - 230]) disc('#14161a', x, 219, 8); fill('#6b4a34', 380, 214, w - 760, 9)
    ctx.globalAlpha = 0.4; wear('#8b8f94', 300, 1.6); ctx.globalAlpha = 1
  })
}

/** Under the star at the Casa: the same star, an agave, and the moon having one more. */
function patio(ctx) {
  cell(ctx, 'patio', (t) => {
    const { w, h, fill, disc, line, poly, rng, wear, raised } = t
    for (const [i, c] of ['#1c2f5a', '#27407a', '#4a4f8c', '#8a5a8a', '#d97a5c'].entries()) fill(c, 0, i * 34, w, 40)
    for (let i = 0; i < 46; i++) disc(CREAM, rng.range(0, w), rng.range(0, 110), rng.range(0.8, 2.2))
    disc('#f8e6b4', 420, 52, 32); disc('#27407a', 432, 46, 28)
    poly('#a8462f', [[0, 170], [120, 130], [230, 164], [360, 120], [w, 168], [w, h], [0, h]]); poly('#7e3226', [[0, 196], [180, 170], [330, 196], [w, 180], [w, h], [0, h]])
    for (const [x, y, s] of [[92, 206, 1], [w - 86, 212, 0.86], [264, 218, 0.6]]) for (let i = 0; i < 13; i++) { const a = Math.PI + (i / 12) * Math.PI, r = (70 + (i % 2) * 18) * s; poly(i % 2 ? '#5f9a86' : '#3f7a6b', [[x - 9 * s, y], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + 9 * s, y]]) }
    poly('#ffd27a', Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, r = i % 2 ? 15 : i % 4 ? 32 : 46; return [216 + Math.cos(a) * r, 72 + Math.sin(a) * r] })); disc('#ff9a5c', 216, 72, 13)
    raised('YA MERO', w / 2, 212, 34, CREAM, '#5b2117', { weight: 0.24, nib: 0.5 })
    ctx.globalAlpha = 0.4; wear('#d88454', 320, 1.4); ctx.globalAlpha = 1
  })
}
/** One of the station's tall windows: steel, and a hall behind it with a sky painted on the ceiling. */
function arch(ctx) {
  cell(ctx, 'arch', (t) => {
    const { w, h, disc, fill, line, ring, poly } = t, r = w / 2, inner = r - 16, steel = '#1f3b57'
    disc('#b9ae97', r, r, r - 1); fill('#b9ae97', 1, r, w - 2, h - r); disc('#8fa9b0', r, r, inner); fill('#8fa9b0', 16, r, w - 32, h - r - 14)
    ctx.save(); ctx.beginPath(); ctx.arc(r, r, inner, Math.PI, 0); ctx.lineTo(w - 16, h - 14); ctx.lineTo(16, h - 14); ctx.closePath(); ctx.clip()
    fill('#3f6f7a', 0, 0, w, h * 0.42); for (const [x, y] of [[70, 120], [118, 74], [170, 102], [214, 58], [262, 96], [288, 142], [150, 150]]) disc('#ffe3a6', x, y, 4); line('#ffe3a6', 1.6, [[70, 120], [118, 74], [170, 102], [214, 58], [262, 96], [288, 142]]); fill('#e0c793', 0, h * 0.42, w, h * 0.6); fill('#c9ac78', 0, h * 0.8, w, h * 0.2)
    ctx.globalAlpha = 0.17; poly('#ffffff', [[60, 0], [140, 0], [-20, h], [-100, h]]); poly('#ffffff', [[230, 0], [262, 0], [120, h], [88, h]]); ctx.globalAlpha = 1; ctx.restore()
    for (let i = 1; i < 5; i++) line(steel, i === 2 || i === 3 ? 7 : 5, [[16 + (w - 32) * i / 5, h - 14], [16 + (w - 32) * i / 5, r - Math.sqrt(Math.max(0, inner ** 2 - ((w - 32) * i / 5 - inner) ** 2))]])
    for (const y of [r, r + 96, r + 192]) line(steel, 6, [[16, y], [w - 16, y]]); ring(steel, 5, r, r, inner * 0.55, Math.PI, 0); ring(steel, 9, r, r, inner, Math.PI, 0); line(steel, 9, [[18, r], [18, h - 16], [w - 18, h - 16], [w - 18, r]])
    poly('#cfc2a4', [[r - 22, 0], [r + 22, 0], [r + 14, 30], [r - 14, 30]])
  })
}
function clock(ctx) {
  cell(ctx, 'clock', (t) => {
    const { w, disc, ring, line, say } = t, c = w / 2
    disc('#2a4a42', c, c, 108); disc(CREAM, c, c, 96); ring('#b9a878', 3, c, c, 82)
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r = i % 5 ? 88 : 82; line(INK, i % 5 ? 1.6 : 4, [[c + Math.cos(a) * r, c + Math.sin(a) * r], [c + Math.cos(a) * 93, c + Math.sin(a) * 93]]) }
    for (const [n, x, y] of [['12', c, c - 48], ['3', c + 62, c + 10], ['6', c, c + 70], ['9', c - 62, c + 10]]) say(n, x, y, 22, INK, { weight: 0.18, nib: 0.5 })
  })
}

/** All city, no rent. */
function pigeon(ctx) {
  cell(ctx, 'pigeon', (t) => {
    const { w, h, fill, disc, ring, line, poly, curve, raised, wear, rng } = t
    fill('#e9b64a', 0, 0, w, h); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; if (i % 2) poly('#f0c765', [[214, 150], [214 + Math.cos(a) * 520, 150 + Math.sin(a) * 520], [214 + Math.cos(a + 0.35) * 520, 150 + Math.sin(a + 0.35) * 520]]) }
    const grey = '#7f8fa3', deep = '#5b6a80'
    poly(deep, [[40, 304], [30, 230], [96, 176], [190, 190], [176, 304]]); poly(grey, [[84, 304], [104, 196], [176, 150], [272, 176], [318, 304]]); for (let i = 0; i < 4; i++) line('#46536a', 9, [[60 + i * 20, 296 - i * 22], [150 + i * 14, 238 - i * 12]])
    // The neck is the good part.
    for (const [i, c] of ['#3f8f86', '#5b9f6e', '#7b5f9f', '#a55f8f'].entries()) poly(c, [[178 + i * 6, 214 - i * 20], [286 - i * 6, 214 - i * 20], [280 - i * 6, 184 - i * 20], [186 + i * 6, 184 - i * 20]])
    disc(grey, 232, 94, 58, 54); disc('#93a3b6', 226, 82, 38, 30); disc('#f08a3c', 252, 84, 17); disc(INK, 254, 84, 9); disc(CREAM, 258, 80, 3); poly('#2d3138', [[284, 84], [338, 102], [286, 112]]); disc(CREAM, 286, 86, 12, 8)
    line('#22262b', 13, [[186, 96], [184, 44], [232, 24], [272, 40]]); disc(CORAL, 190, 98, 23, 27); disc('#22262b', 190, 98, 13, 16)
    // Heavy chain, seven inch on it.
    for (let i = 0; i <= 12; i++) { const a = Math.PI * (1 - i / 12); ring(i % 2 ? '#fbe08a' : '#c98a1e', 7, 232 + Math.cos(a) * 66, 196 + Math.sin(a) * 54, 8) } disc(INK, 232, 270, 28); ring('#4a4a48', 2, 232, 270, 21); disc(CORAL, 232, 270, 11); disc(CREAM, 232, 270, 3)
    raised('ALL CITY', 452, 136, 44, CREAM, '#8d3f2a', { weight: 0.24, nib: 0.5, fit: 214 }, 5); raised('FLOCK', 452, 202, 52, CORAL, '#5b2117', { weight: 0.25, nib: 0.5, fit: 214 }, 5); line(INK, 5, [[348, 224], [556, 218]]); t.say('MONTAGUE ST CHAPTER', 452, 250, 15, INK, { weight: 0.2, fit: 206 })
    for (let i = 0; i < 16; i++) disc(CREAM, rng.range(330, 566), rng.range(8, 60), rng.range(1, 4)); ctx.globalAlpha = 0.5; wear('#b06a3c', 420, 1.8); ctx.globalAlpha = 1; void curve
  })
}
function dig(ctx) {
  cell(ctx, 'dig', (t) => {
    const { w, h, fill, disc, ring, line, poly, raised, wear } = t
    fill('#2f6f73', 0, 0, w, h); poly('#286064', [[0, 0], [w * 0.62, 0], [w * 0.38, h], [0, h]])
    // A crate from above, sleeves leaning.
    const colors = [CORAL, CREAM, GOLD, PLUM, '#8fc6c4', '#d98a5c', NAVY, '#e7d9b5', '#5b9f6e', CORAL, GOLD, CREAM]
    for (const [i, c] of colors.entries()) { const x = 78 + i * 36, lean = i < 6 ? -26 : 26; poly(c, [[x, 280], [x + lean, 118 + (i % 3) * 8], [x + lean + 30, 118 + (i % 3) * 8], [x + 30, 280]]); line(mix(c, INK, 0.45), 3, [[x + 30, 280], [x + lean + 30, 118 + (i % 3) * 8]]) }
    fill('#8a5a38', 40, 252, 496, 52); for (const x of [40, 194, 360, 520]) fill('#6d4527', x, 246, 16, 58); fill('#a9744a', 40, 258, 496, 6)
    // The hand that has been here since they opened.
    disc(INK, 288, 146, 64); for (const r of [55, 47, 39]) ring('#3a3f42', 2, 288, 146, r); disc(CORAL, 288, 146, 21); disc(CREAM, 288, 146, 4); ctx.globalAlpha = 0.25; poly('#ffffff', [[288, 146], [330, 98], [346, 118]]); poly('#ffffff', [[288, 146], [246, 194], [230, 174]]); ctx.globalAlpha = 1
    line('#7a4a2f', 27, [[258, 60], [232, 96], [240, 128]]); poly('#8a5638', [[240, 0], [340, 0], [340, 44], [330, 82], [252, 82], [238, 44]])
    for (const [i, long] of [34, 48, 45, 28].entries()) { line('#7a4a2f', 23, [[258 + i * 23, 78], [259 + i * 22, 90 + long]]); line('#8a5638', 19, [[257 + i * 23, 74], [258 + i * 22, 88 + long]]); disc('#dcb096', 258 + i * 22, 93 + long, 6, 7) }
    fill(CORAL, 226, 0, 128, 24); fill(mix(CORAL, '#000000', 0.25), 226, 20, 128, 5); line(GOLD, 6, [[238, 34], [342, 34]])
    raised('DIG', 108, 78, 58, CREAM, '#143b40', { weight: 0.24, nib: 0.5, fit: 170 }, 5); raised('DEEPER', 456, 78, 44, GOLD, '#143b40', { weight: 0.24, nib: 0.5, fit: 206 }, 5)
    ctx.globalAlpha = 0.45; wear('#9c5a44', 420, 1.8); ctx.globalAlpha = 1
  })
}

/** Four cards from the game they play on the patio, on the wall the street sees. */
function cards(ctx) {
  cell(ctx, 'cards', (t) => {
    const { w, h, fill, disc, ring, line, poly, curve, say, wear } = t, S = '#8d3a1c'
    fill('#c4693f', 0, 0, w, h); for (let i = 0; i < 26; i++) for (const y of [7, h - 7]) disc(i % 2 ? GOLD : TEAL, 20 + i * 40, y, 5)
    const card = (i, n, name, back, paint) => {
      const x = 16 + i * 256, y = 20, cw = 240, ch = h - 40
      ctx.save(); ctx.translate(x + cw / 2, y + ch / 2); ctx.rotate([-0.012, 0.01, -0.008, 0.014][i]); ctx.translate(-cw / 2, -ch / 2)
      fill('#00000044', 6, 8, cw, ch); fill(CREAM, 0, 0, cw, ch); fill(back, 12, 12, cw - 24, ch - 76); ctx.save(); ctx.beginPath(); ctx.rect(12, 12, cw - 24, ch - 76); ctx.clip(); paint(cw / 2, 190); ctx.restore()
      for (const [a, b, c, d] of [[12, 12, cw - 24, 4], [12, ch - 68, cw - 24, 4], [12, 12, 4, ch - 76], [cw - 16, 12, 4, ch - 76]]) fill(INK, a, b, c, d)
      say(n, 36, 46, 24, i === 1 || i === 2 ? CREAM : INK, { weight: 0.24 }); say(name, cw / 2, ch - 24, 28, INK, { weight: 0.24, nib: 0.5, fit: cw - 34 }); ctx.restore()
    }
    card(0, '45', 'EL DISCO', '#7fc0c0', (x, y) => {
      disc(INK, x, y, 92); for (const r of [82, 72, 62, 52]) ring('#3b4144', 2, x, y, r); disc(CORAL, x, y, 40); ring(CREAM, 3, x, y, 33); disc('#7fc0c0', x, y, 14)
      ctx.globalAlpha = 0.22; poly('#ffffff', [[x, y], [x + 78, y - 50], [x + 92, y - 14]]); poly('#ffffff', [[x, y], [x - 78, y + 50], [x - 92, y + 14]]); ctx.globalAlpha = 1
      line('#d8dcd8', 9, [[x + 92, y + 150], [x + 80, y + 60], [x + 44, y + 38]]); fill(INK, x + 30, y + 28, 26, 18)
    })
    card(1, '16', 'LA ESTRELLA', '#22335a', (x, y) => {
      for (let i = 0; i < 34; i++) disc('#dfe6f5', 20 + (i * 61) % 200, 22 + (i * 97) % 340, i % 5 ? 1.8 : 3)
      const star = (r, q, c, turn) => poly(c, Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2 + turn, d = i % 2 ? q : r; return [x + Math.cos(a) * d, y + Math.sin(a) * d] }))
      star(98, 40, CORAL, Math.PI / 8); star(100, 36, GOLD, 0); disc('#ffe9a8', x, y, 27); poly('#101b33', [[0, 384], [0, 330], [50, 330], [50, 306], [96, 306], [96, 338], [140, 338], [140, 296], [190, 296], [190, 326], [240, 326], [240, 384]])
    })
    card(2, '9', 'LA GATA', '#a3344a', (x, y) => {
      // Marni: white, a great deal of fur, green eyes, no apologies.
      const fur = '#f6f4f0', shade = '#cdd2df', ear = '#e3a0a8'
      const tuft = (c, cx, cy, rx, ry, n, deep) => poly(c, Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI, d = i % 2 ? 1 - deep : 1; return [cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d] }))
      disc(GOLD, x, y + 6, 104); poly(S, [[0, 384], [0, 326], [240, 326], [240, 384]])
      tuft(shade, x + 76, y + 82, 36, 54, 13, 0.2); tuft(fur, x + 74, y + 78, 33, 50, 13, 0.2)
      tuft(shade, x, y + 96, 74, 62, 21, 0.13); tuft(fur, x - 3, y + 92, 69, 60, 21, 0.13)
      for (const s of [-1, 1]) { poly(fur, [[x + s * 14, y - 38], [x + s * 56, y - 74], [x + s * 64, y - 6]]); poly(ear, [[x + s * 30, y - 42], [x + s * 51, y - 60], [x + s * 54, y - 26]]); disc(fur, x + s * 23, y + 146, 26, 13); line(shade, 3, [[x + s * 17, y + 148], [x + s * 17, y + 155]]); line(shade, 3, [[x + s * 28, y + 148], [x + s * 28, y + 155]]) }
      tuft(shade, x, y + 8, 72, 54, 19, 0.12); tuft(fur, x, y + 4, 70, 53, 19, 0.12)
      for (let i = 0; i < 5; i++) line(shade, 4, [[x - 26 + i * 13, y + 72 + (i % 2) * 9], [x - 26 + i * 13, y + 92 + (i % 2) * 12]])
      for (const s of [-1, 1]) { disc(INK, x + s * 26, y + 1, 18, 15); disc('#79b79a', x + s * 26, y + 1, 15, 12.5); disc(INK, x + s * 26, y + 1, 5, 11); disc('#ffffff', x + s * 26 - 5, y - 4, 3.4); for (const d of [-6, 3, 12]) line('#ffffff', 2, [[x + s * 30, y + 24], [x + s * 94, y + 12 + d * 1.6]]) }
      poly(ear, [[x - 8, y + 15], [x + 8, y + 15], [x, y + 24]]); curve(INK, 3, [[x - 13, y + 31], [x - 8, y + 38], [x, y + 36], [x, y + 25]]); curve(INK, 3, [[x, y + 25], [x, y + 36], [x + 8, y + 38], [x + 13, y + 31]])
      curve(INK, 11, [[x - 70, y - 4], [x - 72, y - 104], [x + 72, y - 104], [x + 70, y - 4]]); for (const s of [-1, 1]) { disc(INK, x + s * 71, y + 4, 15, 25); disc(CORAL, x + s * 73, y + 4, 9, 17) }
    })
    card(3, '1', 'EL PUENTE', '#efb866', (x, y) => {
      disc(CORAL, x + 62, y - 88, 30); fill('#2f6f73', 0, 318, 240, 70); for (let i = 0; i < 6; i++) curve('#8fd6c6', 4, [[i * 44 - 8, 344 + (i % 2) * 16], [i * 44 + 2, 334 + (i % 2) * 16], [i * 44 + 12, 334 + (i % 2) * 16], [i * 44 + 22, 344 + (i % 2) * 16]])
      // One stone tower, two pointed arches, and the wires everybody photographs.
      const stone = '#8a5a3c', shade = '#6b4229'
      for (const s of [-1, 1]) { curve(INK, 5, [[x + s * 50, y - 96], [x + s * 74, y - 20], [x + s * 104, y + 52], [x + s * 130, y + 66]]); for (let i = 0; i < 5; i++) line(INK, 2, [[x + s * (62 + i * 13), y - 66 + i * 28], [x + s * (62 + i * 13), y + 84]]); for (let i = 0; i < 4; i++) line(INK, 2, [[x + s * 50, y - 92], [x + s * (74 + i * 16), y + 84]]) }
      fill(stone, x - 54, y - 92, 108, 236); fill(shade, x - 62, y - 104, 124, 14); fill(shade, x - 60, y + 78, 120, 9); fill(shade, x + 42, y - 90, 12, 232)
      for (const s of [-1, 1]) poly('#efb866', [[x + s * 23 - 14, y + 78], [x + s * 23 - 14, y - 30], [x + s * 23, y - 58], [x + s * 23 + 14, y - 30], [x + s * 23 + 14, y + 78]])
      fill(INK, 0, y + 84, 240, 12); for (let i = 0; i < 9; i++) line(shade, 1.5, [[x - 54, y - 76 + i * 26], [x + 54, y - 76 + i * 26]])
      for (const s of [-1, 1]) poly('#efb866', [[x + s * 23 - 13, y + 77], [x + s * 23 - 13, y - 29], [x + s * 23, y - 56], [x + s * 23 + 13, y - 29], [x + s * 23 + 13, y + 77]])
    })
    ctx.globalAlpha = 0.4; wear('#a85a34', 520, 1.8); ctx.globalAlpha = 1
  })
}

function wallBall(ctx) {
  cell(ctx, 'wall', (t) => {
    const { w, h, fill, disc, line, poly, raised, wear } = t
    fill('#e8dcc0', 0, 0, w, h); poly('#d9583f', [[0, h], [0, 150], [w, 40], [w, h]]); poly('#e6863a', [[0, h], [0, 190], [w, 100], [w, h]]); poly(GOLD, [[0, h], [0, 226], [w, 158], [w, h]])
    for (let i = 0; i < 6; i++) { ctx.globalAlpha = 0.14 + i * 0.1; disc('#3f7fc0', 430 + i * 20, 190 - i * 22, 26 + i * 2) } ctx.globalAlpha = 1; disc('#3f7fc0', 556, 62, 44); disc('#6aa3da', 542, 48, 16, 12)
    raised('WINNER', 218, 116, 62, INK, CREAM, { weight: 0.26, nib: 0.5, fit: 350 }, 5); raised('STAYS', 218, 196, 62, CREAM, INK, { weight: 0.26, nib: 0.5, fit: 350 }, 5)
    line(INK, 4, [[24, 228], [410, 214]]); ctx.globalAlpha = 0.5; wear('#b9ae97', 500, 1.8); ctx.globalAlpha = 1
  })
}

const SHOPS = [
  ['PIGEON & SONS', 'MESSAGES CARRIED', NAVY, GOLD], ['SUB BASEMENT', 'SPEAKERS MENDED', '#22262b', '#8fd6c6'], ['DUMPLINGS BY MAY', 'TWELVE TO AN ORDER', '#a3262e', '#f8dc8e'], ['CLERK & CLERK', 'FORMS FILLED · FORMS EMPTIED', '#4f5f4a', CREAM],
  ['SECOND WIND', 'BICYCLES · ACCORDIONS', '#2f6f73', '#f8dc8e'], ['THE LONG LUNCH', 'SOUPS THAT TRY', '#e3a83c', INK], ['HATS, MOSTLY', 'ASK ABOUT SCARVES', '#6d4270', CREAM], ['LAST SLICE', 'OPEN UNTIL IT IS GONE', '#d9583f', CREAM],
]
/** Eight windows. Whatever is in them has been arranged by somebody with opinions. */
function fronts(ctx) {
  for (const [i, [name, sub, board, letter]] of SHOPS.entries()) cell(ctx, 'front-' + i, (t) => {
    const { w, h, fill, disc, ring, line, poly, say, frame, rng } = t, trim = mix(board, '#000000', 0.35), door = i % 2 ? 26 : 238, x0 = i % 2 ? 108 : 26, x1 = x0 + 202, floor = 202
    fill(trim, 0, 0, w, h); fill(board, 6, 4, w - 12, 52); ctx.save(); ctx.translate(0, 0); frame(letter, 0.001, 0); ctx.restore()
    say(name, w / 2, 32, 21, letter, { weight: 0.24, nib: 0.4, fit: w - 50 }); say(sub, w / 2, 49, 9, letter, { weight: 0.2, fit: w - 60 })
    fill('#dfe7e6', 18, 62, w - 36, 20)
    // The window: a lit room, the goods, a reflection.
    const room = mix(board, '#fff0cf', 0.72); fill(room, x0, 88, 202, floor - 88); fill(mix(room, '#7a5a3a', 0.35), x0, floor - 18, 202, 18)
    fill(mix(trim, '#ffffff', 0.12), door, 88, 72, 134); fill('#8fa6a8', door + 9, 98, 54, 84); fill(mix('#8fa6a8', '#ffffff', 0.35), door + 14, 98, 14, 84); disc(GOLD, i % 2 ? door + 62 : door + 10, 194, 4); fill(CREAM, door + 22, 116, 30, 16); line(INK, 2, [[door + 26, 124], [door + 48, 124]])
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 88, 202, floor - 88); ctx.clip()
    const X = u => x0 + u, B = floor - 14
    if (i === 0) { for (let a = 0; a < 9; a++) for (let b = 0; b < 3; b++) { fill('#6b4a32', X(8 + a * 21), 94 + b * 21, 19, 19); if (rng.chance(0.7)) fill(rng.pick([CREAM, '#e7d9b5', '#d9e3ea']), X(11 + a * 21), 100 + b * 21, 13, 10) } disc('#7f8fa3', X(104), B - 14, 24, 15); disc('#5b6a80', X(124), B - 30, 9); poly(GOLD, [[X(132), B - 32], [X(142), B - 28], [X(132), B - 26]]); fill(CREAM, X(88), B - 8, 26, 10) }
    if (i === 1) for (const [u, s] of [[10, 1.25], [66, 0.9], [106, 1.05], [156, 0.75]]) { const ww = 46 * s, hh = 72 * s; fill('#22262b', X(u), B - hh, ww, hh); disc('#3b4046', X(u + ww / 2), B - hh * 0.32, ww * 0.38); disc('#8fd6c6', X(u + ww / 2), B - hh * 0.32, ww * 0.12); disc('#3b4046', X(u + ww / 2), B - hh * 0.76, ww * 0.2); disc('#8fd6c6', X(u + ww / 2), B - hh * 0.76, ww * 0.07) }
    if (i === 2) { for (const [u, n] of [[34, 4], [96, 3], [158, 5]]) { for (let j = 0; j < n; j++) { fill('#c99a5b', X(u - 24), B - 14 - j * 15, 48, 13); fill('#8a6236', X(u - 24), B - 5 - j * 15, 48, 3) } disc('#e9d3a0', X(u), B - n * 15 - 1, 24, 6) } for (let j = 0; j < 7; j++) disc('#ffffff', X(30 + j * 24), 100 + (j % 3) * 7, 9 + (j % 2) * 5, 7) }
    if (i === 3) { for (const [u, n] of [[26, 14], [60, 9], [170, 17]]) for (let j = 0; j < n; j++) fill(j % 4 ? CREAM : '#e0cfa4', X(u - 15 + (j % 3) * 2), B - j * 5, 32, 4); fill('#2f3d38', X(90), B - 26, 56, 26); fill('#46584f', X(96), B - 34, 44, 10); fill(CREAM, X(102), B - 54, 32, 22); for (let j = 0; j < 12; j++) disc(CREAM, X(98 + (j % 6) * 8), B - 16 + Math.floor(j / 6) * 7, 2.4) }
    if (i === 4) { for (const u of [40, 104]) { ring(INK, 5, X(u), B - 24, 22); ring('#8d9290', 1.5, X(u), B - 24, 15) } line(CORAL, 6, [[X(40), B - 24], [X(62), B - 62], [X(94), B - 62], [X(72), B - 24], [X(40), B - 24]]); line(CORAL, 6, [[X(104), B - 24], [X(92), B - 70]]); line(INK, 5, [[X(84), B - 72], [X(100), B - 72]]); fill(INK, X(52), B - 72, 18, 6); fill('#a3262e', X(146), B - 58, 16, 50); fill('#a3262e', X(184), B - 58, 14, 50); for (let j = 0; j < 5; j++) fill(j % 2 ? '#22262b' : CREAM, X(162 + j * 4.4), B - 54, 4.4, 42) }
    if (i === 5) { for (const [u, c] of [[34, '#4c7a3c'], [100, CORAL], [166, '#8d9290']]) { fill(c, X(u - 24), B - 36, 48, 36); fill(mix(c, '#000000', 0.25), X(u - 28), B - 40, 56, 7); disc(INK, X(u), B - 43, 5); for (let j = 0; j < 3; j++) line('#ffffff', 4, [[X(u - 10 + j * 10), B - 54], [X(u - 6 + j * 10), B - 64], [X(u - 12 + j * 10), B - 76]]) } }
    if (i === 6) for (const [j, [u, tall, c]] of [[24, 40, '#22262b'], [62, 24, '#c99a5b'], [102, 54, '#a3262e'], [142, 30, TEAL], [180, 44, '#7a5a3a']].entries()) { line('#8a6236', 4, [[X(u), B], [X(u), B - tall]]); disc(c, X(u), B - tall, 22, 5); fill(c, X(u - 13), B - tall - 20, 26, 20); fill(j % 2 ? CREAM : GOLD, X(u - 13), B - tall - 8, 26, 5) }
    if (i === 7) { for (const [u, y] of [[44, B - 18], [122, B - 18], [84, B - 62], [164, B - 62]]) { disc('#c99a5b', X(u), y, 34, 15); disc('#d9583f', X(u), y, 29, 12); for (let j = 0; j < 9; j++) disc(j % 3 ? '#f8dc8e' : '#a3262e', X(u - 20 + (j * 13) % 41), y - 6 + (j * 7) % 13, 4, 2.6) } fill('#8a6236', X(0), B - 46, 202, 3) }
    ctx.globalAlpha = 0.16; poly('#ffffff', [[X(20), 88], [X(62), 88], [X(8), floor], [X(-34), floor]]); poly('#ffffff', [[X(110), 88], [X(126), 88], [X(72), floor], [X(56), floor]]); ctx.globalAlpha = 1
    ctx.restore(); fill(trim, x0 + 99, 88, 4, floor - 88); fill(mix(board, '#ffffff', 0.12), x0 - 6, floor, 214, 8)
  })
}

function signs(ctx) {
  const board = (name, back, edge, paint) => cell(ctx, name, (t) => { t.fill(back, 0, 0, t.w, t.h); t.frame(edge, 4, 6); paint(t); ctx.globalAlpha = 0.35; t.wear(mix(back, '#ffffff', 0.35), 120); ctx.globalAlpha = 1 })
  board('barber', '#8d2329', '#e9c98a', (t) => { t.raised('FRESH LINE', 210, 50, 33, CREAM, '#54121a', { weight: 0.24, nib: 0.5, fit: 350 }); t.say('BARBERS · WALK-INS WELCOME', 572, 42, 14, '#f0d9a4', { weight: 0.2, fit: 320 }) })
  board('thrift', '#1f3328', '#c9a45a', (t) => { t.raised('ATLANTIC AVE THRIFT', 300, 48, 30, '#f2d58c', '#0f1c15', { weight: 0.24, nib: 0.5, fit: 500 }); t.say('VINTAGE · RECORDS · CONSIGNMENT', 704, 42, 13, CREAM, { weight: 0.2, fit: 270 }) })
  board('terminal', '#cfc2a4', '#a99f8a', (t) => { t.raised('ATLANTIC TERMINAL', t.w / 2, 46, 34, '#4a4335', '#f0e6cc', { weight: 0.2, nib: 0.6, wide: 1.5, gap: 0.5, fit: 1000 }, 2) })
  board('casa', '#3a1a0c', '#f2bd45', (t) => { t.raised('CASA ESTRELLA', t.w / 2, 54, 40, '#ffd27a', '#8d3a1c', { weight: 0.25, nib: 0.5, fit: 520 }); t.say('PATIO · TACOS · DJS FRIDAYS', t.w / 2, 79, 13, CREAM, { weight: 0.2 }) })
  board('market', '#3f5a36', '#c9a45a', (t) => { t.raised('MONTAGUE GREENMARKET', t.w / 2, 54, 36, CREAM, '#22331c', { weight: 0.24, nib: 0.5, fit: 660 }); t.say('GROWN BY PEOPLE YOU CAN ASK', t.w / 2, 79, 13, '#f2d58c', { weight: 0.2 }) })
  board('sundown', '#22262b', '#ff9d6b', (t) => { t.say('SUNDOWN PICTURES', 232, 45, 27, '#ffd27a', { weight: 0.24, nib: 0.5, fit: 390 }); t.say('FREE · BRING A CHAIR OR BORROW ONE', 620, 40, 13, CREAM, { weight: 0.2, fit: 310 }) })
  cell(ctx, 'papel', (t) => {
    const colors = [CORAL, '#e6863a', '#4fb0a0', '#c04f86', GOLD, '#5b7fc0']; t.line('#2b3032', 2, [[0, 4], [t.w, 4]])
    for (let i = 0; i < 20; i++) { const x = i * 48 + 3; t.poly(colors[i % 6], [[x, 3], [x + 42, 3], [x + 42, 46], [x + 35, 56], [x + 28, 46], [x + 21, 56], [x + 14, 46], [x + 7, 56], [x, 46]]); ctx.globalCompositeOperation = 'destination-out'; t.disc('#000', x + 21, 24, 7); for (const [u, v] of [[8, 14], [34, 14], [8, 34], [34, 34]]) t.disc('#000', x + u, v, 3.4); ctx.globalCompositeOperation = 'source-over' }
  })
  cell(ctx, 'chalk', (t) => { t.fill('#7d5a34', 0, 0, t.w, t.h); t.fill('#22302b', 9, 9, t.w - 18, t.h - 18); t.say('TODAY', 80, 42, 21, CREAM, { weight: 0.18 }); for (const [i, line] of ['PEARS', 'GOOD EGGS', 'SQUASH ?', 'HONEY'].entries()) t.say(line, 80, 74 + i * 27, 15, [CREAM, '#f2d58c', '#8fd6c6', '#ff9d6b'][i], { weight: 0.18, fit: 126 }) })
  cell(ctx, 'poster', (t) => { t.fill('#f2d58c', 0, 0, t.w, t.h); t.disc(CORAL, 100, 118, 72); t.poly(INK, [[52, 176], [60, 116], [66, 92], [84, 108], [112, 108], [130, 92], [138, 116], [150, 176]]); t.disc('#ffd27a', 84, 130, 7, 9); t.disc('#ffd27a', 118, 130, 7, 9); t.fill(INK, 82, 125, 4, 11); t.fill(INK, 116, 125, 4, 11); t.say('MARNI', 100, 222, 34, INK, { weight: 0.26, nib: 0.5 }); t.say('IN NINE LIVES, ONE RADIO', 100, 250, 11, INK, { weight: 0.2, fit: 176 }) })
  cell(ctx, 'hours', (t) => { t.fill(NAVY, 0, 0, t.w, t.h); t.say('TRACK 1', 100, 40, 24, '#ffd27a', { weight: 0.22 }); t.say('UPSTATE', 100, 72, 21, CREAM, { weight: 0.22 }); t.say('WHEN YOU ARE READY', 100, 98, 10, '#8fd6c6', { weight: 0.2, fit: 176 }) })
}

export function paintSheet(ctx) {
  ctx.clearRect(0, 0, SHEET_SIZE, SHEET_SIZE)
  for (const paint of [face, jacket, cassette, patio, arch, clock, pigeon, dig, cards, wallBall, fronts, signs]) paint(ctx)
}
const { rect, sheet } = paintSheetOf(cells, SHEET_SIZE)
const NORTH = Math.PI, SOUTH = 0, WEST = Math.PI / 2, EAST = -Math.PI / 2
const hanger = (b) => (key, x, y, z, w, h, ry) => b.billboard({ x, y, z, w, h, ry, rect: rect(key), color: '#ffffff' })

/** What hangs on a shop, in its own meters: `u` along the front, `v` out from it. */
export function shopPaint(lighting, fronts, only) {
  const b = new MeshBuilder(lighting, sheet), hang = hanger(b)
  for (const front of fronts) {
    if (only && !only.includes(front.id)) continue
    const place = frameOf(front), ry = front.ry || 0, H = HOUSES[front.id], on = (key, u, y, v, w, h, turn = 0) => { const p = place(u, y, v); hang(key, p.x, p.y, p.z, w, h, ry + turn) }
    if (front.id === 'barber') { on('face', 0, 8.15, 0.05, H.w, 7.2); on('barber', 0, 3.95, 0.06, 9.6, 0.86) }
    if (front.id === 'thrift') { on('thrift', 0, 3.9, 0.06, 11.4, 0.9); on('jacket', JACKET.u - 0.04, JACKET.y, JACKET.v, JACKET.w, JACKET.h, WEST); on('jacket', JACKET.u + 0.04, JACKET.y, JACKET.v, JACKET.w, JACKET.h, EAST) }
    if (front.id === 'atlantic-terminal') { for (const v of [0.05, -H.d - 0.05]) for (const i of [-1, 0, 1]) on('arch', i * ARCH.step, ARCH.y, v, ARCH.w, ARCH.h, v < 0 ? NORTH : 0); for (const s of [-1, 1]) for (const v of [-3.3, -8.7]) on('arch', s * (H.w / 2 + 0.05), ARCH.y, v, 3.9, ARCH.h, s < 0 ? WEST : EAST); on('terminal', 0, 7.72, 0.29, 20, 1); on('clock', 0, CLOCK.y, 0.32, CLOCK.r * 2.25, CLOCK.r * 2.25); for (const s of [-1, 1]) on('hours', s * 3.65, 2.2, 0.29, 1.3, 0.78) }
    if (front.id === 'venue') { on('casa', 0, 5.35, 0.02, 7.6, 1.09); on('patio', -H.w / 2 - 0.05, 2.62, -5.4, 9.8, 4.22, WEST); on('cards', H.w / 2 + 0.05, 2.66, -5.7, 9.6, 4.43, EAST); for (const [v, turn] of [[1.26, 0], [1.24, Math.PI]]) on('papel', 0, 3.42, v, 14.6, 0.91, turn) }
  }
  return b.build()
}

/** The lots a mural is on, and the wall it takes. */
export const MURALS = [{ key: 'pigeon', x: -75.03, z: -363.5, w: 20.6, h: 10.87, y: 6.6, ry: NORTH }, { key: 'dig', x: -15.87, z: -244.13, w: 18.6, h: 9.82, y: 6.9, ry: NORTH }]
export function streetPaint(lighting) {
  const b = new MeshBuilder(lighting, sheet), hang = hanger(b), off = (ry, d) => [-Math.sin(ry) * d, Math.cos(ry) * d]
  for (const row of ROWS) for (const { front, x, z, ry } of bays(row)) { const [ox, oz] = off(ry, 0.03); hang('front-' + front, x + ox, ROW.h / 2, z + oz, ROW.bay - 0.3, ROW.h, ry) }
  for (const { x, z, ry } of DECKS) { const [ox, oz] = off(ry, 0.2); hang('cassette', x + ox, DECK.y, z + oz, DECK.w, DECK.h, ry) }
  for (const { key, x, z, w, h, y, ry } of MURALS) { const [ox, oz] = off(ry, 0.2); hang(key, x + ox, y, z + oz, w, h, ry) }
  for (const [d, ry] of [[-0.09, NORTH], [0.09, SOUTH]]) hang('market', MARKET.arch.x, 4.62, MARKET.arch.z + d, MARKET.arch.half * 2 + 1.1, 1.24, ry)
  hang('chalk', MARKET.arch.x + 2.9, 0.8, MARKET.arch.z + 1.6, 1.1, 1.38, NORTH); hang('chalk', MARKET.arch.x + 2.9, 0.8, MARKET.arch.z + 1.62, 1.1, 1.38, SOUTH)
  for (const [d, ry] of [[-0.27, WEST], [0.27, EAST]]) hang('wall', HANDBALL.x + d, HANDBALL.h / 2, HANDBALL.z, HANDBALL.w, HANDBALL.h, ry)
  const { screen, booth } = CINEMA; hang('sundown', screen.x + 0.06, screen.y - screen.h / 2 - 1.3, screen.z, 15, 1.2, EAST)
  for (const u of [-9.4, 9.4]) hang('poster', screen.x + 0.06, 1.75, screen.z + u, 1.7, 2.38, EAST); hang('poster', booth.x + 1.53, 2.7, booth.z, 1.2, 1.68, EAST)
  return b.build()
}

/** One canvas and one material, lit like any other wall and dark when the street is. */
export function buildDowntownPaint(lighting, storefronts, { small = false } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = small ? SHEET_SIZE / 2 : SHEET_SIZE
  const ctx = canvas.getContext('2d')
  if (small) ctx.scale(0.5, 0.5)
  paintSheet(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, roughness: 0.9, name: 'world:downtown-paint' })
  addStreetPower(material)
  const group = new THREE.Group()
  group.name = 'downtown-paint'
  for (const [name, geometry] of [['streets', streetPaint(lighting)], ['shops', shopPaint(lighting, storefronts)]]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = 'downtown-paint:' + name
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return { group, dispose() { group.removeFromParent(); for (const { geometry } of group.children) geometry.dispose(); material.dispose(); map.dispose() } }
}
