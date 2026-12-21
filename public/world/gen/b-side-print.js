/**
 * RAFFI WORLD — everything printed or painted in B-SIDE RECORDS: sleeves,
 * posters, the photo of the band, signs, boards and tin. One canvas, painted
 * the first time somebody walks in, so the city's own atlas and loading time
 * do not carry a shop the player may never open. All of it is invented here,
 * except the records in the crates: `paintFront` lays the real ones over the
 * first sleeves as their pictures arrive.
 */
import { makeRng } from '../engine/state.js'

/** Cells are laid out on a 2048 sheet; phones paint the same one at half size. */
export const SHEET_SIZE = 2048
export const SLEEVES = 48
const cells = {
  poster0: [1024, 0, 256, 384], poster1: [1280, 0, 256, 384], poster2: [1536, 0, 256, 384], poster3: [1792, 0, 256, 384],
  band: [1024, 384, 512, 352],
  'street-day': [1536, 384, 512, 192], 'street-night': [1536, 576, 512, 192],
  strut: [0, 768, 1024, 400],
  neon: [1024, 768, 512, 160], 'sign-back': [1024, 928, 512, 128], 'sign-booth': [1024, 1056, 512, 112],
  spines0: [1536, 768, 512, 128], spines1: [1536, 896, 512, 128], 'sign-rules': [1536, 1024, 256, 144], corkboard: [1792, 1024, 256, 144],
  floor: [0, 1168, 512, 512], rug: [512, 1168, 384, 512], wainscot: [896, 1168, 128, 256], plaster: [1024, 1168, 256, 256],
  tin: [1280, 1168, 256, 256], weave: [1536, 1168, 256, 256], wood: [1792, 1168, 256, 256],
  glow: [1024, 1424, 256, 256], shade: [1280, 1424, 256, 256], fur: [896, 1424, 128, 128],
  ledger: [1536, 1424, 256, 160], picks: [1792, 1424, 256, 160],
  plaque: [1792, 1584, 256, 96], tapebox: [1536, 1584, 256, 96], 'sign-loan': [1024, 1808, 512, 112],
  white: [2032, 2032, 16, 16],
}
for (let i = 0; i < SLEEVES; i++) cells['sleeve' + i] = [(i % 8) * 128, Math.floor(i / 8) * 128, 128, 128]
for (let i = 0; i < 6; i++) cells['jacket' + i] = [1024 + i * 128, 1680, 128, 128]
export const GENRES = ['SOUL', 'FUNK', 'DUB', 'DISCO', 'HOUSE', 'LATIN', 'JAZZ', 'BREAKS', 'GOSPEL', 'LOCAL', 'NEW TO US', 'ONE DOLLAR']
GENRES.forEach((_, i) => { cells['card' + i] = [(i % 4) * 256, 1680 + Math.floor(i / 4) * 64, 256, 64] })

const rect = ([x, y, w, h], inset = 1.5) => ({
  u0: (x + inset) / SHEET_SIZE, u1: (x + w - inset) / SHEET_SIZE,
  v0: 1 - (y + h - inset) / SHEET_SIZE, v1: 1 - (y + inset) / SHEET_SIZE,
})
/** The same two calls MeshBuilder makes of the city atlas. */
export const sheet = {
  uv: (name) => rect(cells[name] || cells.white, name in cells && name !== 'white' ? 1.5 : 6),
  uvAt: (r, u, v, su = 1, sv = 1) => [r.u0 + (r.u1 - r.u0) * u * su, r.v0 + (r.v1 - r.v0) * v * sv],
}

/** The six jackets, the same inks as the notice when one is found (pressing.css). */
export const JACKETS = ['#f2958f', '#fad565', '#a3e7d4', '#8cbeff', '#d1a7ff', '#ffb46b']
const INK = '#201b30'

const PALETTES = [
  ['#e8d9b0', '#d4572a', '#27544f', '#1f1c1a'], ['#2b3a55', '#f0b441', '#e8e0c8', '#d9603f'],
  ['#b8402c', '#f3d9a4', '#2a1f1d', '#e98d3a'], ['#1d1b20', '#e9b949', '#cf4b3f', '#f4ead2'],
  ['#4c8c82', '#f2e3bd', '#c8502f', '#1d2b2a'], ['#e9a23b', '#7c2d2a', '#fff0cf', '#2b2320'],
  ['#6b3f63', '#f1a7a0', '#f4e2c0', '#231826'], ['#dccfc0', '#3a5f8a', '#c94b3b', '#20242b'],
  ['#37603f', '#f0cf77', '#e9e2c8', '#1b2a1e'], ['#f0a6a0', '#8b2f4b', '#fbead0', '#3a1a2a'],
  ['#0f3a52', '#57c2bd', '#f6e7c4', '#f08a4b'], ['#c9b58b', '#5a3a22', '#e0743a', '#201812'],
]
const luma = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255 }
const readable = (on, inks) => inks.reduce((best, ink) => (Math.abs(luma(ink) - luma(on)) > Math.abs(luma(best) - luma(on)) ? ink : best))
const FACES = ['Georgia, serif', '"Arial Black", Impact, sans-serif', '"Trebuchet MS", sans-serif', 'Impact, "Arial Narrow", sans-serif']

export function paintSheet(ctx, { titles = [], records = [] } = {}) {
  const rng = makeRng('b-side-print')
  ctx.fillStyle = '#7a6a55'
  ctx.fillRect(0, 0, SHEET_SIZE, SHEET_SIZE)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(2016, 2016, 32, 32)
  /** Paints one cell in its own coordinates, clipped to it. */
  const cell = (name, paint) => {
    const [x, y, w, h] = cells[name]
    ctx.save()
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
    ctx.translate(x, y)
    paint(w, h)
    ctx.restore()
  }
  const fill = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h) }
  const disc = (color, x, y, r) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }
  const ring = (color, x, y, r, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke() }
  const poly = (color, points) => { ctx.fillStyle = color; ctx.beginPath(); points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y)); ctx.closePath(); ctx.fill() }
  const line = (color, width, points) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y)); ctx.stroke() }
  const text = (words, x, y, size, color, { face = FACES[1], align = 'center', weight = 'bold', width } = {}) => {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'
    ctx.font = `${weight} ${size}px ${face}`
    ctx.fillText(words, x, y, width)
  }
  const speckle = (w, h, count, light, dark) => {
    for (let i = 0; i < count; i++) fill(rng.chance(0.5) ? light : dark, rng.range(0, w), rng.range(0, h), rng.range(1, 3), rng.range(1, 2))
  }

  // -------------------------------------------------------------- sleeves ---
  const art = [
    (s, [, a, b, ink]) => { const x = s * 0.5, y = s * 0.55; for (let r = 5; r > 0; r--) disc([a, b, ink][r % 3], x, y, r * s * 0.075) },
    (s, [, a, b]) => {
      for (let i = 0; i < 18; i++) { const t = (i / 18) * Math.PI, e = ((i + 0.5) / 18) * Math.PI; poly(i % 2 ? a : b, [[s / 2, s], [s / 2 - Math.cos(t) * s * 1.5, s - Math.sin(t) * s * 1.5], [s / 2 - Math.cos(e) * s * 1.5, s - Math.sin(e) * s * 1.5]]) }
      disc(a, s / 2, s, s * 0.34)
    },
    (s, [, a, b, ink]) => { for (let i = 0; i < 7; i++) fill([a, b, ink][i % 3], 0, s * (0.34 + i * 0.085), s, s * 0.05) },
    (s, [, a]) => { for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) disc(a, (x + (y % 2) / 2 + 0.3) * s / 12.5, (y + 0.5) * s / 13, s * 0.036 * Math.max(0.08, 1 - Math.hypot(x - 6, y - 7) / 8)) },
    (s, [, a, b, ink]) => { disc(a, s * 0.68, s * 0.34, s * 0.17); for (let i = 0; i < 10; i++) { const h = s * (0.2 + ((i * 7) % 5) * 0.07); fill(i % 2 ? ink : b, i * s * 0.1, s - h, s * 0.1 + 1, h); for (let w = 0; w < 3; w++) fill(a, i * s * 0.1 + s * 0.03, s - h + s * (0.03 + w * 0.05), s * 0.02, s * 0.02) } },
    (s, [, a, , ink], i) => { text('B7&A9R5K'[i % 8], s * 0.54, s * 0.6, s * 0.98, a); fill(ink, 0, s * 0.16, s, s * 0.02) },
    (s, [, a, b, ink]) => { ctx.globalAlpha = 0.86; disc(a, s * 0.38, s * 0.48, s * 0.27); disc(b, s * 0.62, s * 0.48, s * 0.27); disc(ink, s * 0.5, s * 0.7, s * 0.27); ctx.globalAlpha = 1 },
    (s, [, a, b, ink]) => { for (let k = 0; k < 4; k++) { ctx.strokeStyle = [a, b, ink, a][k]; ctx.lineWidth = s * 0.075; ctx.beginPath(); ctx.moveTo(-9, s * (0.36 + k * 0.095)); ctx.lineTo(s * 0.42, s * (0.36 + k * 0.095)); ctx.arc(s * 0.42, s * 0.92, s * (0.56 - k * 0.095), -Math.PI / 2, 0); ctx.lineTo(s * (0.98 - k * 0.095), s + 9); ctx.stroke() } },
    (s, [, a, b, ink], i) => {
      disc(a, s * 0.5, s * 0.5, s * 0.36)
      if (i % 2) disc(ink, s * 0.5, s * 0.42, s * 0.21)
      disc(i % 2 ? b : ink, s * 0.5, s * 0.47, s * 0.125); fill(i % 2 ? b : ink, s * 0.45, s * 0.52, s * 0.1, s * 0.18)
      poly(ink, [[s * 0.2, s], [s * 0.27, s * 0.76], [s * 0.42, s * 0.67], [s * 0.58, s * 0.67], [s * 0.73, s * 0.76], [s * 0.8, s]])
      if (!(i % 2)) { fill(ink, s * 0.3, s * 0.36, s * 0.4, s * 0.035); fill(ink, s * 0.385, s * 0.27, s * 0.23, s * 0.12) }
    },
    (s, [, a, , ink]) => { for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) fill(a, x * s / 8, s * 0.25 + y * s / 8, s / 8, s / 8); disc(ink, s / 2, s * 0.62, s * 0.23); disc(a, s / 2, s * 0.62, s * 0.07) },
    (s, [, a, b, ink]) => { for (let k = 0; k < 6; k++) { ctx.strokeStyle = [a, b, ink][k % 3]; ctx.lineWidth = s * 0.05; ctx.beginPath(); for (let x = -4; x <= s + 4; x += 4) ctx.lineTo(x, s * (0.38 + k * 0.095) + Math.sin(x / s * 9 + k * 0.5) * s * 0.045); ctx.stroke() } },
    (s, [, a, b, ink]) => { const sky = ctx.createLinearGradient(0, 0, 0, s); sky.addColorStop(0, ink); sky.addColorStop(0.6, a); sky.addColorStop(1, b); ctx.fillStyle = sky; ctx.fillRect(s * 0.07, s * 0.07, s * 0.86, s * 0.66); line(ink, s * 0.02, [[s * 0.07, s * 0.6], [s * 0.3, s * 0.32], [s * 0.5, s * 0.6], [s * 0.7, s * 0.32], [s * 0.93, s * 0.6]]); fill(ink, s * 0.07, s * 0.6, s * 0.86, s * 0.03) },
  ]
  for (let i = 0; i < SLEEVES; i++) cell('sleeve' + i, (s) => {
    const colors = PALETTES[(i * 5 + Math.floor(i / 12)) % PALETTES.length], [bg, , light, ink] = colors
    fill(bg, 0, 0, s, s)
    art[i % art.length](s, colors, i + Math.floor(i / 12))
    // Titles from the world's own catalogue of invented records.
    const record = records.length ? records[i % records.length] : { title: 'Side B', artist: 'The Regulars' }
    const face = FACES[i % FACES.length], low = i % 3 === 0
    const band = low ? s * 0.8 : 0
    const back = i % 2 ? ink : bg, type = readable(back, colors.concat(light))
    fill(back, 0, band, s, s * 0.2)
    text(record.title.toUpperCase(), s / 2, band + s * 0.075, 12, type, { face, width: s * 0.9 })
    text(record.artist.toUpperCase(), s / 2, band + s * 0.15, 7.5, type, { face: 'Arial, sans-serif', width: s * 0.86 })
    // Forty years in a crate: the record rubs a ring, and the edges go pale.
    ctx.globalAlpha = 0.16; ring('#fff6df', s / 2, s / 2, s * 0.44, 2); ctx.globalAlpha = 1
    ctx.strokeStyle = '#fff3d655'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, s - 2, s - 2)
  })

  // The six jackets: two inks each, the shapes of the notice in pressing.css.
  JACKETS.forEach((color, i) => cell('jacket' + i, (s) => {
    fill(color, 0, 0, s, s)
    if (i === 0) for (let r = 7; r > 0; r--) ring(INK, s * 0.8, s * 0.5, r * s * 0.15, s * 0.055)
    if (i === 1) for (let k = -8; k < 12; k++) line(INK, s * 0.07, [[k * s * 0.19, 0], [k * s * 0.19 + s, s]])
    if (i === 2) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) disc(INK, (x + 0.5) * s / 5, (y + 0.5) * s / 5, s * 0.075)
    if (i === 3) for (let r = 1; r < 9; r++) { ctx.strokeStyle = INK; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.ellipse(s / 2, 0, r * s * 0.16, r * s * 0.12, 0, 0, Math.PI * 2); ctx.stroke() }
    if (i === 4) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x + y) % 2) fill(INK, x * s / 5, y * s / 5, s / 5, s / 5)
    if (i === 5) for (let k = 0; k < 24; k += 2) { const a = (k / 24) * Math.PI * 2, b = ((k + 1) / 24) * Math.PI * 2; poly(INK, [[s * 0.25, s * 0.65], [s * 0.25 + Math.cos(a) * s * 2, s * 0.65 + Math.sin(a) * s * 2], [s * 0.25 + Math.cos(b) * s * 2, s * 0.65 + Math.sin(b) * s * 2]]) }
    fill(color, 0, s * 0.8, s, s * 0.2)
    text((titles[i] || 'UNION ST STRUT').toUpperCase(), s / 2, s * 0.9, 12, INK, { width: s * 0.9 })
  }))

  // -------------------------------------------------------------- the band ---
  // Thirteenth of July, 1977: the power is out, a wagon's headlights are the
  // stage lights, and the Regulars play Union Street.
  cell('band', (w, h) => {
    fill('#e6dcc3', 0, 0, w, h)
    ctx.save(); ctx.beginPath(); ctx.rect(16, 16, w - 32, h - 62); ctx.clip()
    const night = ctx.createLinearGradient(0, 0, 0, h)
    night.addColorStop(0, '#2a2119'); night.addColorStop(0.62, '#6b5138'); night.addColorStop(1, '#3a2c1f')
    ctx.fillStyle = night; ctx.fillRect(0, 0, w, h)
    // Dark brownstones: not a lit window on the street.
    for (let i = 0; i < 8; i++) { const top = 40 + ((i * 37) % 34); fill(i % 2 ? '#1f1813' : '#251c15', i * 66 - 8, top, 66, 190); for (let row = 0; row < 3; row++) for (const col of [14, 38]) fill('#15100c', i * 66 - 8 + col, top + 16 + row * 42, 14, 25) }
    // Headlights from the left, and the light they throw across the street.
    const beam = ctx.createLinearGradient(30, 0, 470, 0)
    beam.addColorStop(0, '#fff2cde0'); beam.addColorStop(0.45, '#f3d59a88'); beam.addColorStop(1, '#f3d59a00')
    ctx.fillStyle = beam
    ctx.beginPath(); ctx.moveTo(34, 214); ctx.lineTo(w, 92); ctx.lineTo(w, 300); ctx.lineTo(34, 246); ctx.fill()
    fill('#120d0a', 0, 188, 40, 74); poly('#120d0a', [[0, 188], [0, 158], [18, 158], [32, 188]]); disc('#120d0a', 14, 262, 15)
    fill('#c9a877', 2, 150, 20, 5) // Ray's roof rack, empty for once.
    disc('#fffbe8', 38, 214, 9); disc('#fffbe8', 38, 240, 9)
    const ground = ctx.createLinearGradient(0, 246, 0, 300); ground.addColorStop(0, '#8b6a46'); ground.addColorStop(1, '#2c2018')
    ctx.fillStyle = ground; ctx.fillRect(0, 252, w, 60)
    const K = '#0e0a08', RIM = '#f7dfab'
    /** A standing figure: hips, a jacket, a head of hair, and flared trousers. */
    const person = (x, foot, k, { hair = 15, lean = 0, skirt = false, hat = false } = {}) => {
      const p = (px, py) => [x + px * k, foot + py * k]
      if (skirt) poly(K, [p(-9, -64), p(9, -64), p(20, -24), p(-20, -24)])
      poly(K, [p(-11, -62), p(0, -62), p(-3, -30), p(-4, 0), p(-20, 0), p(-13, -30)])
      poly(K, [p(0, -62), p(11, -62), p(13, -30), p(21, 0), p(5, 0), p(3, -30)])
      poly(K, [p(-11, -60), p(11, -60), p(15 + lean, -100), p(8 + lean, -106), p(-8 + lean, -106), p(-15 + lean, -100)])
      disc(K, ...p(lean, -121), hair * k)
      if (hat) { poly(K, [p(lean - 21, -127), p(lean + 21, -127), p(lean + 13, -133), p(lean + 10, -143), p(lean - 10, -143), p(lean - 13, -133)]) }
      line(RIM, 1.8 * k, [p(lean - hair * 0.98, -121), p(lean - hair * 0.7, -121 - hair * 0.7)])
      line(RIM, 1.8 * k, [p(-15 + lean, -99), p(-11, -61), p(-13, -31)])
      return p
    }
    // Winston, standing at the organ.
    let p = person(94, 272, 1, { hair: 14 })
    ctx.save(); ctx.translate(-18, 0)
    fill(K, 118, 196, 52, 13); fill(K, 122, 208, 5, 64); fill(K, 160, 208, 5, 64); line(RIM, 1.6, [[118, 196], [170, 196]])
    line(K, 7, [[124, 176], [140, 206], [150, 195]])
    // Walt, sat on a crate at the keys, looking at his hands.
    fill(K, 192, 246, 26, 26); poly(K, [[194, 246], [216, 246], [226, 252], [240, 254], [240, 272], [232, 272], [228, 260], [200, 258]])
    poly(K, [[194, 248], [216, 248], [222, 206], [204, 202]]); disc(K, 215, 188, 12); line(RIM, 1.8, [[203, 186], [208, 178]]); line(RIM, 1.8, [[203, 206], [195, 244]])
    fill(K, 226, 214, 56, 11); fill(K, 232, 224, 5, 48); fill(K, 272, 224, 5, 48); line(RIM, 1.6, [[226, 214], [282, 214]]); line(K, 7, [[218, 210], [236, 220], [244, 212]])
    // Ray and the bass, in the middle of the street and the photograph.
    ctx.restore(); ctx.save(); ctx.translate(-26, 0)
    p = person(312, 280, 1.16, { hair: 13, lean: -2, hat: true })
    ctx.save(); ctx.translate(...p(2, -66)); ctx.rotate(-0.55); ctx.fillStyle = K; ctx.beginPath(); ctx.ellipse(-6, 0, 24, 15, 0, 0, Math.PI * 2); ctx.fill(); fill(K, 10, -4, 78, 7); fill(K, 84, -8, 15, 13); line(RIM, 1.6, [[-6, -15], [12, -5], [88, -5]]); disc('#5a4128', -8, 0, 4); ctx.restore()
    line(K, 8, [p(14, -96), p(26, -70), p(40, -88)]); line(K, 8, [p(-14, -96), p(-22, -70), p(-4, -62)])
    // Otis: one stick up, always.
    disc(K, 392, 176, 14); poly(K, [[376, 250], [408, 250], [408, 200], [398, 192], [386, 192], [376, 200]]); line(RIM, 1.8, [[379, 172], [384, 165]])
    line(K, 7, [[378, 202], [362, 178], [370, 158]]); line(K, 3, [[370, 158], [384, 126]]); line(K, 7, [[406, 202], [420, 216], [432, 208]]); line(K, 3, [[432, 208], [446, 214]])
    disc(K, 394, 250, 27); ring('#8d6c47', 394, 250, 26, 2); disc('#8a6843', 394, 250, 19); poly('#2a1c12', Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 13; return [394 + Math.cos(a) * r, 250 + Math.sin(a) * r] }))
    fill(K, 424, 226, 30, 18); fill(K, 344, 222, 28, 16); fill(K, 436, 180, 3, 92); line(RIM, 3, [[418, 180], [458, 178]]); line(RIM, 3, [[332, 196], [364, 200]]); fill(K, 347, 198, 3, 72)
    // Dolores, horn to the sky.
    p = person(476, 278, 1.05, { hair: 17, lean: 1, skirt: true })
    line(K, 7, [p(-12, -96), p(-26, -110), p(-20, -122)]); line(K, 7, [p(12, -96), p(-6, -104), p(-22, -124)])
    line('#d9b26a', 5, [p(-10, -118), p(-46, -136)]); poly('#d9b26a', [p(-44, -140), p(-62, -152), p(-56, -128)]); ctx.restore()
    // The street: a front row of heads that did not go home.
    for (let i = 0; i < 17; i++) disc('#0a0706', i * 31 + ((i * 13) % 11), 298 + ((i * 29) % 13), 13 + ((i * 7) % 6))
    ctx.restore()
    ctx.save(); ctx.translate(w / 2, h - 25); text('The Union Street Regulars · lights out, 13 July 1977', 0, 0, 19, '#3a2c22', { face: '"Segoe Script", "Bradley Hand", Georgia, serif', weight: 'italic', width: w - 44 }); ctx.restore()
  })

  // ---------------------------------------------------------------- posters ---
  cell('poster0', (w, h) => {
    fill('#efdfb8', 0, 0, w, h); fill('#c8452b', 12, 12, w - 24, h - 24)
    for (let i = 0; i < 9; i++) ring(i % 2 ? '#efdfb8' : '#f0a63c', w / 2, 168, 18 + i * 11, 11)
    disc('#241a18', w / 2, 168, 16); disc('#efdfb8', w / 2, 168, 3)
    text('LISTENING', w / 2, 308, 36, '#efdfb8', { width: w - 40 }); text('ROOM · FRIDAYS', w / 2, 342, 20, '#efdfb8', { width: w - 40 })
    text('B-SIDE RECORDS', w / 2, 38, 17, '#efdfb8')
  })
  cell('poster1', (w, h) => {
    fill('#173e3a', 0, 0, w, h)
    disc('#f0c55e', w * 0.72, 92, 46)
    for (let i = 0; i < 6; i++) fill(i % 2 ? '#0f2c2a' : '#1f5049', i * 44 - 4, 150 + ((i * 31) % 40), 45, 200)
    for (let i = 0; i <= 14; i++) { const t = i / 14; disc('#ffe29a', t * w, 132 + Math.sin(t * Math.PI) * 26, 4) }
    fill('#c8452b', 0, 262, w, h); text('YARD PARTY', w / 2, 296, 34, '#f7e7c0', { width: w - 24 }); text('BRING A CHAIR', w / 2, 330, 19, '#f7e7c0'); text('BRING A RECORD', w / 2, 354, 19, '#f0c55e')
  })
  cell('poster2', (w, h) => {
    fill('#e9a23b', 0, 0, w, h)
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(w / 2, 214); ctx.rotate(-0.5 + i * 0.25); fill(['#7c2d2a', '#c8502f', '#fff0cf', '#27544f', '#2b2320'][i], -52, -120, 104, 104); disc('#2b2320', 0, -68, 34); disc('#e9a23b', 0, -68, 11); ctx.restore() }
    text('FLIP IT', w / 2, 258, 50, '#2b2320', { width: w - 28 }); text('OVER', w / 2, 306, 50, '#7c2d2a', { width: w - 28 }); text('THE GOOD ONE IS ON THE BACK', w / 2, 350, 14, '#2b2320', { width: w - 30 })
  })
  cell('poster3', (w, h) => {
    fill('#2a2036', 0, 0, w, h)
    for (let i = 0; i < 12; i++) line(i % 3 ? '#e26d8e' : '#f6c667', 5, [[w / 2, 214], [w / 2 + Math.cos(i / 12 * Math.PI * 2) * 260, 214 + Math.sin(i / 12 * Math.PI * 2) * 260]])
    disc('#2a2036', w / 2, 214, 78); disc('#f6c667', w / 2, 214, 62); text('SET', w / 2, 196, 40, '#2a2036'); text('TIME', w / 2, 234, 40, '#2a2036')
    fill('#f6e7c4', 0, 0, w, 64); text('THE CLUB', w / 2, 32, 38, '#2a2036', { width: w - 28 }); fill('#f6e7c4', 0, 334, w, 50); text('THIRTY-TWO BARS. NO EXCUSES.', w / 2, 360, 14, '#2a2036', { width: w - 24 })
  })

  // ------------------------------------------------------------------ signs ---
  cell('strut', (w, h) => {
    fill('#16241f', 0, 0, w, h); speckle(w, h, 900, '#1d2f28', '#111c18')
    ctx.strokeStyle = '#c79b4e'; ctx.lineWidth = 5; ctx.strokeRect(12, 12, w - 24, h - 24); ctx.lineWidth = 1.5; ctx.strokeRect(22, 22, w - 44, h - 44)
    text('UNION ST STRUT', w / 2, 68, 58, '#edc476', { width: 760 })
    text('six sides, one song · cut in our back room, summer of ’77', w / 2, 113, 24, '#d9cfae', { face: 'Georgia, serif', weight: 'italic', width: 820 })
    for (let i = 0; i < 6; i++) {
      const x = 512 + (i - 2.5) * 160
      ctx.setLineDash([7, 7]); ring('#8fa394', x, 226, 54, 2.5); ctx.setLineDash([])
      text((titles[i] || '').toUpperCase(), x, 322, 17, '#edc476', { width: 146 })
      text(['Ray', 'Walt', 'Otis', 'Tasha’s aunt', 'Winston', 'Dolores'][i], x, 348, 19, '#b9b192', { face: 'Georgia, serif', weight: 'italic' })
    }
  })
  cell('sign-back', (w, h) => { fill('#3b2415', 0, 0, w, h); ctx.strokeStyle = '#c79b4e'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, w - 16, h - 16); text('BACK ROOM', w / 2, 48, 46, '#f3d8a2', { width: w - 60 }); text('and the yard, if you must', w / 2, 94, 25, '#d6a261', { face: 'Georgia, serif', weight: 'italic' }) })
  cell('sign-loan', (w, h) => { fill('#efe4c8', 0, 0, w, h); ctx.strokeStyle = '#a63d2f'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, w - 16, h - 16); text('RAFFI’S SHELF', w / 2, 42, 42, '#2b2320', { width: w - 60 }); text('on loan. ask first.', w / 2, 82, 24, '#a63d2f', { face: 'Georgia, serif', weight: 'italic' }) })
  cell('sign-booth', (w, h) => { fill('#5c1f18', 0, 0, w, h); ctx.strokeStyle = '#f0b441'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, w - 16, h - 16); text('LISTENING BOOTH', w / 2, h / 2 + 2, 46, '#f6dfa8', { width: w - 60 }) })
  cell('sign-rules', (w, h) => { fill('#efe4c8', 0, 0, w, h); text('HOUSE RULES', w / 2, 24, 23, '#a63d2f'); ['Wash your hands.', 'Ask the cat.', 'Flip it over.'].forEach((rule, i) => text(i + 1 + '. ' + rule, 30, 56 + i * 30, 21, '#2b2320', { face: 'Georgia, serif', align: 'left', weight: 'normal' })) })
  cell('neon', (w, h) => {
    fill('#000000', 0, 0, w, h)
    ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold 118px ${FACES[2]}`
    for (const [blur, color, width] of [[34, '#ff5a1f', 7], [12, '#ff8a3c', 5], [0, '#ffe3bd', 2.5]]) { ctx.shadowColor = '#ff6a22'; ctx.shadowBlur = blur; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeText('B-SIDE', w / 2, h / 2 + 4, w - 40) }
    ctx.shadowBlur = 0
  })
  GENRES.forEach((name, i) => cell('card' + i, (w, h) => { fill('#f4ecd4', 0, 0, w, h); fill(['#c8452b', '#27544f', '#e9a23b', '#6b3f63'][i % 4], 0, h - 12, w, 12); text(name, w / 2, h / 2 - 4, 38, '#2b2320', { width: w - 24 }) }))
  cell('corkboard', (w, h) => {
    fill('#b98a55', 0, 0, w, h); speckle(w, h, 700, '#cda06a', '#9c7040')
    const notes = [['#fff3c4', 'BAND NEEDS', 'A BASS PLAYER'], ['#f7c9c0', 'LOST CAT', '(FOUND)'], ['#cfe6dd', 'WILL SWAP', 'DUB FOR DISCO'], ['#fbe3b0', 'YARD PARTY', 'ASK OTIS']]
    notes.forEach(([paper, a, b], i) => { ctx.save(); ctx.translate(38 + (i % 2) * 118, 16 + Math.floor(i / 2) * 64); ctx.rotate([-0.05, 0.06, 0.04, -0.03][i]); fill(paper, -22, 0, 98, 50); text(a, 27, 17, 12, '#2b2320'); text(b, 27, 34, 12, '#2b2320'); disc('#c8452b', 27, 4, 4); ctx.restore() })
  })
  cell('ledger', (w, h) => {
    fill('#efe3c4', 0, 0, w, h); fill('#c9b78f', w / 2 - 3, 0, 6, h)
    for (const x of [14, w / 2 + 14]) for (let i = 0; i < 8; i++) fill('#a9a07f', x, 18 + i * 18, w / 2 - 30, 1.5)
    JACKETS.forEach((color, i) => { const x = w / 2 + 34 + (i % 3) * 32, y = 48 + Math.floor(i / 3) * 52; disc('#1b1a1f', x, y, 13); disc(color, x, y, 5) })
    for (let i = 0; i < 7; i++) line('#3a4a6b', 2, Array.from({ length: 9 }, (_, k) => [18 + k * 9, 30 + i * 18 + Math.sin(k * 2.1 + i) * 3]))
  })
  cell('picks', (w, h) => { fill('#1d1b20', 0, 0, w, h); text('BEA’S PICKS', w / 2, 44, 36, '#ff9f43', { width: w - 30 }); text('no, you can’t', w / 2, 88, 24, '#f4ead2', { face: 'Georgia, serif', weight: 'italic' }); text('hear them first', w / 2, 118, 24, '#f4ead2', { face: 'Georgia, serif', weight: 'italic' }) })

  cell('plaque', (w, h) => { fill('#b98f45', 0, 0, w, h); ctx.strokeStyle = '#5a3f16'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w - 12, h - 12); text('RAY’S', w / 2, 34, 34, '#2c1d08'); text('not for sale. don’t ask.', w / 2, 68, 21, '#2c1d08', { face: 'Georgia, serif', weight: 'italic' }) })
  cell('tapebox', (w, h) => { fill('#d8c79d', 0, 0, w, h); fill('#a63d2f', 0, 0, w, 20); text('MASTER', w / 2, 11, 13, '#f4ead2'); text('Union St Strut · 7/77', w / 2, 46, 23, '#2b2320', { face: 'Georgia, serif', weight: 'italic', width: w - 20 }); text('(where is it, Ray)', w / 2, 74, 18, '#3a5f8a', { face: 'Georgia, serif', weight: 'italic' }) })

  // --------------------------------------------------------------- materials ---
  for (const name of ['spines0', 'spines1']) cell(name, (w, h) => {
    fill('#1a1512', 0, 0, w, h)
    for (let x = 1; x < w - 2;) {
      const thick = rng.int(3, 7), color = rng.pick(rng.pick(PALETTES)), top = rng.chance(0.1) ? 8 : rng.int(0, 3)
      fill(color, x, top, thick, h - top)
      fill('#00000055', x + thick - 1, top, 1, h - top)
      for (let k = 0; k < 3; k++) if (rng.chance(0.6)) fill(rng.chance(0.5) ? '#fff2cf' : '#1a1512', x + 1, 20 + k * 30 + rng.int(0, 8), Math.max(1, thick - 3), rng.int(6, 20))
      x += thick
    }
  })
  cell('floor', (w, h) => {
    const boards = 14
    for (let i = 0; i < boards; i++) {
      const x = (i / boards) * w, bw = w / boards, tone = rng.range(0.82, 1.12)
      fill(`rgb(${Math.round(196 * tone)},${Math.round(150 * tone)},${Math.round(104 * tone)})`, x, 0, bw, h)
      for (let k = 0; k < 15; k++) { ctx.globalAlpha = rng.range(0.05, 0.2); const gx = x + rng.range(2, bw - 2); line(rng.chance(0.6) ? '#5a3a20' : '#ffe2b4', rng.range(0.7, 1.8), [[gx, 0], [gx + rng.range(-2, 2), h * 0.5], [gx + rng.range(-1, 1), h]]) }
      ctx.globalAlpha = 1
      fill('#2c1a0e', x, 0, 2.2, h)
      const joint = ((i * 197) % 512); fill('#2c1a0e', x, joint, bw, 2.2)
      for (const dy of [-9, 9]) for (const dx of [8, bw - 8]) disc('#3a2414', x + dx, joint + dy, 1.7)
    }
  })
  cell('wood', (w, h) => {
    fill('#d9c3a0', 0, 0, w, h)
    for (let i = 0; i < 74; i++) { ctx.globalAlpha = rng.range(0.06, 0.24); const y = rng.range(0, h); line(rng.chance(0.65) ? '#7a5330' : '#fff0d2', rng.range(0.8, 2.6), [[0, y], [w * 0.4, y + rng.range(-4, 4)], [w, y + rng.range(-3, 3)]]) }
    ctx.globalAlpha = 1
  })
  cell('wainscot', (w, h) => {
    fill('#d9c3a0', 0, 0, w, h)
    for (let i = 0; i < 4; i++) { const x = i * w / 4; fill('#8d7450', x, 0, 3, h); fill('#f2dfbd', x + 3, 0, 2, h); for (let k = 0; k < 7; k++) { ctx.globalAlpha = rng.range(0.06, 0.2); fill('#6a4727', x + rng.range(5, 30), 0, rng.range(0.7, 1.8), h) } ctx.globalAlpha = 1 }
    fill('#eddab6', 0, 0, w, 16); fill('#8d7450', 0, 16, w, 3); fill('#cdb48c', 0, h - 30, w, 30); fill('#f2dfbd', 0, h - 31, w, 2)
  })
  cell('plaster', (w, h) => { fill('#e9e6df', 0, 0, w, h); for (let i = 0; i < 260; i++) { ctx.globalAlpha = rng.range(0.02, 0.07); disc(rng.chance(0.5) ? '#ffffff' : '#8d8a80', rng.range(0, w), rng.range(0, h), rng.range(6, 34)) } ctx.globalAlpha = 1 })
  cell('tin', (w, h) => {
    fill('#cfc7b4', 0, 0, w, h)
    const emboss = (draw) => { ctx.save(); ctx.translate(-2.4, -2.4); draw('#f5eedc'); ctx.translate(4.8, 4.8); draw('#8b8371'); ctx.translate(-2.4, -2.4); draw('#d5cdb9'); ctx.restore() }
    emboss((c) => { ctx.strokeStyle = c; ctx.lineWidth = 7; ctx.strokeRect(13, 13, w - 26, h - 26) })
    emboss((c) => { for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(i * Math.PI / 2); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, -20); ctx.quadraticCurveTo(38, -62, 0, -94); ctx.quadraticCurveTo(-38, -62, 0, -20); ctx.fill(); ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.ellipse(0, -66, 10, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore() } })
    emboss((c) => disc(c, w / 2, h / 2, 16))
    emboss((c) => { for (const x of [34, w - 34]) for (const y of [34, h - 34]) disc(c, x, y, 9) })
  })
  cell('weave', (w, h) => { fill('#cbbd9d', 0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) fill((x + y) % 16 ? '#8f8160' : '#e4d8ba', x + 1, y + 1, 6, 6) })
  cell('fur', (w, h) => { fill('#d58a45', 0, 0, w, h); for (let i = 0; i < 9; i++) line('#a85f28', 5, [[i * 16 - 4, 0], [i * 16 + 4, h * 0.45], [i * 16 - 6, h]]) })
  cell('rug', (w, h) => {
    fill('#8f2f26', 0, 0, w, h)
    for (const [inset, color] of [[8, '#e8cf9a'], [14, '#1f3a4a'], [40, '#e8cf9a'], [46, '#a63d2f']]) fill(color, inset, inset, w - inset * 2, h - inset * 2)
    for (let i = 0; i < 11; i++) for (const [x, y] of [[27 + i * 33, 27], [27 + i * 33, h - 27]]) disc('#d98b3a', x, y, 7)
    for (let i = 1; i < 14; i++) for (const x of [27, w - 27]) disc('#d98b3a', x, 27 + i * 35.2, 7)
    for (const [r, color] of [[150, '#1f3a4a'], [128, '#e8cf9a'], [116, '#7a2a22'], [74, '#d98b3a'], [48, '#1f3a4a'], [22, '#e8cf9a']]) poly(color, [[w / 2, h / 2 - r * 1.25], [w / 2 + r * 0.9, h / 2], [w / 2, h / 2 + r * 1.25], [w / 2 - r * 0.9, h / 2]])
    for (const y of [84, h - 84]) for (const x of [90, w - 90]) poly('#e8cf9a', [[x, y - 22], [x + 18, y], [x, y + 22], [x - 18, y]])
    ctx.globalAlpha = 0.1; for (let y = 0; y < h; y += 3) fill(y % 2 ? '#000' : '#fff', 0, y, w, 1); ctx.globalAlpha = 1
  })

  // ------------------------------------------------------------------- light ---
  /** Bedford Street through the glass, by day and by night. */
  for (const night of [false, true]) cell(night ? 'street-night' : 'street-day', (w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6)
    sky.addColorStop(0, night ? '#0a1226' : '#cfe2ea'); sky.addColorStop(1, night ? '#24304c' : '#f3ead2')
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 9; i++) {
      const top = 12 + ((i * 23) % 24)
      fill(night ? ['#1c1a24', '#211c22', '#191b26'][i % 3] : ['#a8705a', '#c49a7a', '#8e6656'][i % 3], i * 58 - 6, top, 58, h)
      for (let row = 0; row < 3; row++) for (const col of [9, 34]) fill(night ? ((i * 5 + row * 3 + col) % 4 === 0 ? '#ffcf7d' : '#10121c') : '#5d6f78', i * 58 - 6 + col, top + 14 + row * 38, 14, 22)
    }
    fill(night ? '#14141c' : '#9b948a', 0, h - 38, w, 38)
    for (const [x, color] of [[64, '#7a3a34'], [214, '#38586b'], [392, '#7d7257']]) { fill(night ? '#0d0e15' : color, x, h - 44, 78, 20); fill(night ? '#0d0e15' : color, x + 16, h - 58, 44, 16); disc('#0c0c10', x + 16, h - 24, 7); disc('#0c0c10', x + 62, h - 24, 7) }
    for (const x of [168, 356]) { fill(night ? '#07080c' : '#2d3432', x, 40, 4, h); disc(night ? '#ffe2a6' : '#f7f1de', x + 2, 38, 8) }
  })
  cell('glow', (w, h) => { const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2 - 3); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#8a8a8a'); g.addColorStop(0.7, '#242424'); g.addColorStop(1, '#000000'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h) })
  ctx.clearRect(...cells.shade)
  cell('shade', (w, h) => { const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2 - 3); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h) })
}

/** One crate record's own sleeve over the stand-in at that place. */
export function paintFront(ctx, index, image) {
  const [x, y, w, h] = cells['sleeve' + index]
  ctx.drawImage(image, x, y, w, h)
}
