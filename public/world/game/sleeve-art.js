/**
 * RAFFI WORLD — record sleeves, drawn in code: one for every record in
 * data/crate.json. Each is a 200×200 SVG with its own look, lettered in an
 * alphabet of strokes made for this game, so no cover leans on the fonts a
 * device happens to have. All original. The six pressings of UNION ST STRUT
 * are six pieces of one picture: put together, they are the block that night.
 */

// ------------------------------------------------------------- lettering ---

// Letters as strokes in a box six high. M, L and Q only, so every point can be bent.
const GLYPHS = {
  A: [4, 'M0 6L2 0L4 6M.8 4L3.2 4'], B: [3.8, 'M0 0L0 6L2 6Q3.8 6 3.8 4.5Q3.8 3 2 3L0 3M0 0L1.8 0Q3.4 0 3.4 1.5Q3.4 3 1.8 3'],
  C: [4, 'M4 1.2Q3.4 0 2.1 0Q0 0 0 3Q0 6 2.1 6Q3.4 6 4 4.8'], D: [4, 'M0 0L0 6L1.6 6Q4 6 4 3Q4 0 1.6 0L0 0'],
  E: [3.1, 'M3.1 0L0 0L0 6L3.1 6M0 3L2.5 3'], F: [3.1, 'M3.1 0L0 0L0 6M0 3L2.5 3'],
  G: [4.2, 'M4 1.2Q3.4 0 2.1 0Q0 0 0 3Q0 6 2.1 6Q4.2 6 4.2 3.4L2.4 3.4'], H: [4, 'M0 0L0 6M4 0L4 6M0 3L4 3'],
  I: [0, 'M0 0L0 6'], J: [2.8, 'M2.8 0L2.8 4.2Q2.8 6 1.4 6Q0 6 0 4.4'], K: [3.8, 'M0 0L0 6M3.6 0L0 3.4M1.2 2.4L3.8 6'],
  L: [2.9, 'M0 0L0 6L2.9 6'], M: [5, 'M0 6L0 0L2.5 3.8L5 0L5 6'], N: [4, 'M0 6L0 0L4 6L4 0'],
  O: [4.4, 'M2.2 0Q4.4 0 4.4 3Q4.4 6 2.2 6Q0 6 0 3Q0 0 2.2 0'], P: [3.6, 'M0 6L0 0L1.9 0Q3.6 0 3.6 1.7Q3.6 3.4 1.9 3.4L0 3.4'],
  Q: [4.4, 'M2.2 0Q4.4 0 4.4 3Q4.4 6 2.2 6Q0 6 0 3Q0 0 2.2 0M2.8 4.2L4.5 6.4'],
  R: [3.8, 'M0 6L0 0L1.9 0Q3.6 0 3.6 1.7Q3.6 3.4 1.9 3.4L0 3.4M1.8 3.4L3.8 6'],
  S: [3.6, 'M3.5 1.1Q3 0 1.8 0Q.1 0 .1 1.5Q.1 2.6 1.8 3Q3.6 3.4 3.6 4.6Q3.6 6 1.8 6Q.5 6 0 4.8'],
  T: [4, 'M0 0L4 0M2 0L2 6'], U: [4, 'M0 0L0 3.8Q0 6 2 6Q4 6 4 3.8L4 0'], V: [4, 'M0 0L2 6L4 0'],
  W: [6, 'M0 0L1.5 6L3 1.6L4.5 6L6 0'], X: [4, 'M0 0L4 6M4 0L0 6'], Y: [4, 'M0 0L2 3L4 0M2 3L2 6'], Z: [3.8, 'M0 0L3.8 0L0 6L3.8 6'],
  0: [3.8, 'M1.9 0Q3.8 0 3.8 3Q3.8 6 1.9 6Q0 6 0 3Q0 0 1.9 0'], 1: [1.4, 'M0 1.2L1.4 0L1.4 6'],
  2: [3.7, 'M.1 1.4Q.4 0 1.9 0Q3.6 0 3.6 1.6Q3.6 2.8 0 6L3.7 6'], 3: [3.6, 'M0 0L3.4 0L1.6 2.4Q3.6 2.4 3.6 4.2Q3.6 6 1.7 6Q.4 6 0 4.9'],
  4: [3.8, 'M2.8 6L2.8 0L0 4.2L3.8 4.2'], 5: [3.6, 'M3.3 0L.4 0L.2 2.6Q3.6 1.8 3.6 4Q3.6 6 1.7 6Q.4 6 0 4.9'], 7: [3.6, 'M0 0L3.6 0L1.2 6'],
  8: [3.6, 'M1.8 2.8Q.2 2.8 .2 1.4Q.2 0 1.8 0Q3.4 0 3.4 1.4Q3.4 2.8 1.8 2.8Q3.6 2.8 3.6 4.4Q3.6 6 1.8 6Q0 6 0 4.4Q0 2.8 1.8 2.8'],
  '&': [4.2, 'M4 6L.9 1.8Q.5 0 1.8 0Q3.1 0 2.7 1.5Q2.3 2.4 .8 3.3Q0 3.9 0 4.6Q.1 6 1.6 6Q3.4 6 4.1 3.6'],
  9: [3.7, 'M3.7 2Q3.7 0 1.9 0Q0 0 0 1.9Q0 3.7 1.9 3.7Q3.7 3.7 3.7 2L3.7 2.4Q3.7 6 .6 6'],
  '!': [0, 'M0 0L0 4M0 5.8L0 6'], "'": [0, 'M0 0L0 1.6'], '.': [0, 'M0 5.8L0 6'], ',': [.4, 'M.4 5.6L0 6.8'], ':': [0, 'M0 1.8L0 2M0 4.8L0 5'],
  '-': [2.2, 'M0 3L2.2 3'], '?': [3.4, 'M0 1.4Q.3 0 1.7 0Q3.4 0 3.4 1.5Q3.4 2.6 1.7 3.4L1.7 4.2M1.7 5.8L1.7 6'],
}
const SPACE = 2.3

const round = (n) => Math.round(n * 10) / 10

/** A tiny seeded wobble, for hands that shake. */
function dither(seed) {
  let a = seed | 0
  return () => { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x297a2d39 | 0; return ((a ^ (a >>> 12)) >>> 0) / 4294967296 - 0.5 }
}

/**
 * The path of a line of lettering stretched to fill a box: tall and thin, low
 * and wide, or bent by `warp(x, y)`, with the strokes staying one weight.
 */
export function letters(text, x, y, w, h, { gap = 1.5, warp = null, jitter = 0, seed = 7 } = {}) {
  const shake = dither(seed)
  const glyphs = [...text.toUpperCase()].map((char) => (char === ' ' ? null : GLYPHS[char] || GLYPHS['-']))
  let units = -gap
  for (const glyph of glyphs) units += glyph ? glyph[0] + gap : SPACE
  const sx = w / Math.max(1, units), sy = h / 6
  let pen = 0, d = ''
  for (const glyph of glyphs) {
    if (!glyph) { pen += SPACE; continue }
    const dx = jitter * shake(), dy = jitter * shake(), tilt = jitter * 0.012 * shake()
    d += glyph[1].replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, gx, gy) => {
      let px = x + (pen + Number(gx)) * sx + dx + Number(gy) * sy * tilt * 4, py = y + Number(gy) * sy + dy + Number(gx) * sx * tilt * 4
      if (jitter) { px += jitter * 0.3 * shake(); py += jitter * 0.3 * shake() }
      if (warp) [px, py] = warp(px, py)
      return round(px) + ' ' + round(py)
    })
    pen += glyph[0] + gap
  }
  return d
}

const type = (text, x, y, w, h, stroke, weight, { cap = 'round', join = 'round', extra = '', ...how } = {}) =>
  `<path d="${letters(text, x, y, w, h, how)}" fill="none" stroke="${stroke}" stroke-width="${weight}" stroke-linecap="${cap}" stroke-linejoin="${join}" ${extra}/>`

// ----------------------------------------------------------------- shapes ---

const rect = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`
const disc = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`
const oval = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`
const line = (d, stroke, width, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const at = (x, y, inner, turn = 0, size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inner}</g>`
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join('')
const ring = (cx, cy, r, turn) => [round(cx + Math.cos(turn) * r), round(cy + Math.sin(turn) * r)]
const wave = (from, to, step, y) => { let d = ''; for (let x = from; x <= to; x += step) d += (d ? 'L' : 'M') + x + ' ' + round(y(x)); return d }

// ------------------------------------------------------------- the jackets ---

const JACKETS = {
  // Stairs. So many stairs.
  stairs: () => rect(0, 0, 200, 200, '#f0b13c') + disc(158, 44, 26, '#f7d98a') +
    times(5, (i) => {
      const y = 172 - i * 27, left = i % 2
      return times(7, (k) => rect(left ? 152 - k * 18 : 30 + k * 18, y - k * 3.9, 19, 27 + k * 3.9, ['#8c3b1f', '#c65a24'][(k + i) % 2]))
    }) + rect(0, 172, 200, 28, '#4a1f16') +
    at(40, 158, disc(0, -22, 6, '#2a1210') + path('M-7 14L-6 -14L7 -14L8 14Z', '#2a1210') + path('M6 -8L18 -10L20 8L8 8Z', '#f7e3b5') + line('M13 -9L17 -24', '#d98b3a', 5)) +
    type('WALK-UP', 14, 180, 172, 12, '#f7d98a', 3.4),
  // An accordion, and somebody running.
  polka: () => rect(0, 0, 200, 200, '#d8322f') +
    times(6, (i) => times(6, (k) => disc(17 + k * 33 + (i % 2) * 16, 14 + i * 34, 5, '#f3e7cf', 'opacity=".28"'))) +
    at(100, 104, times(9, (i) => path(`M${-52 + i * 12} ${-34 + (i % 2) * 5}L${-40 + i * 12} ${-34 + ((i + 1) % 2) * 5}L${-40 + i * 12} ${34 - ((i + 1) % 2) * 5}L${-52 + i * 12} ${34 - (i % 2) * 5}Z`, i % 2 ? '#1c2a4a' : '#31508c')) +
      rect(-76, -42, 26, 84, '#f3e7cf', 'rx="5"') + rect(54, -42, 26, 84, '#f3e7cf', 'rx="5"') + times(7, (i) => rect(58, -36 + i * 11, 18, 7, i % 3 ? '#1c2a4a' : '#d8322f')) + times(8, (i) => disc(-68 + (i % 2) * 11, -32 + (i >> 1) * 20, 3.6, '#1c2a4a')), -9) +
    type('POLKA', 18, 12, 164, 26, '#f3e7cf', 8, { cap: 'butt', join: 'miter' }) + type('FOR PEOPLE IN A HURRY', 22, 176, 156, 10, '#f3e7cf', 2.6) +
    at(164, 158, line('M-4 -14L2 -3L12 -6M2 -3L-6 6L-16 4M-4 -14L8 -16M-4 -14L-14 -9', '#f3e7cf', 4) + disc(-3, -21, 4.6, '#f3e7cf')),
  // A whale in headphones.
  whale: () => `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#0f6b8f"/><stop offset="1" stop-color="#03142c"/></linearGradient></defs>` + rect(0, 0, 200, 200, 'url(#g)') +
    times(7, (i) => line(wave(-10, 210, 10, (x) => 20 + i * 9 + Math.sin(x / 26 + i) * (6 - i * .6)), '#7fd0d8', 1.4, `opacity="${.5 - i * .06}"`)) +
    path('M22 126Q26 82 88 80Q150 80 164 112Q172 100 178 84Q188 88 192 78Q196 96 186 106Q176 116 170 124Q160 156 98 156Q34 158 22 126Z', '#0b2f54') +
    path('M24 130Q60 146 118 140Q96 156 74 155Q32 152 24 130Z', '#b9dfe0') + times(6, (i) => line(`M${40 + i * 12} 139L${46 + i * 11} 151`, '#0b2f54', 1.6)) +
    disc(52, 116, 4.4, '#fff') + disc(53, 116, 2.4, '#03142c') +
    line('M58 96Q66 62 96 84', '#ffb03a', 5) + oval(60, 102, 9, 13, '#ff7a3c', 'transform="rotate(-14 60 102)"') + type('SONGS THE WHALES TURNED DOWN', 14, 180, 172, 8, '#b9dfe0', 2),
  // Teeth like piano keys.
  dentist: () => rect(0, 0, 200, 200, '#9ee0c8') + path('M12 92Q100 40 188 92Q196 150 100 170Q4 150 12 92Z', '#e2577a') + path('M24 96Q100 58 176 96L174 124Q100 144 26 124Z', '#fffdf2') +
    times(11, (i) => line(`M${36 + i * 13} ${92 - Math.sin((i + 1) / 12 * Math.PI) * 18}L${36 + i * 13} ${126 + Math.sin((i + 1) / 12 * Math.PI) * 11}`, '#c9b9a0', 1.2)) +
    [1, 2, 4, 5, 6, 8, 9].map((i) => rect(32 + (i - .02) * 13 - 9, 88 - Math.sin(i / 11 * Math.PI) * 15, 7, 24, '#20242e', 'rx="2"')).join('') +
    type('SMILE!', 30, 16, 140, 28, '#e2577a', 9) + type('LIVE FROM THE WAITING ROOM', 24, 182, 152, 7, '#1d5a4b', 2) + path('M168 40l4 10l10 4l-10 4l-4 10l-4 -10l-10 -4l10 -4Z', '#fff'),
  // Birds on a wire that read as music.
  pigeons: () => rect(0, 0, 200, 200, '#f6d2b8') + disc(140, 66, 40, '#f49a72') + times(5, (i) => line(`M0 ${74 + i * 18}Q100 ${84 + i * 18} 200 ${72 + i * 18}`, '#33304a', 1.8)) +
    [[24, 86, 1], [58, 116, 1], [92, 98, -1], [128, 134, 1], [164, 80, -1]].map(([x, y, s]) => at(x, y, path('M-11 2Q-12 -8 0 -10Q4 -18 10 -16Q16 -14 12 -7Q12 4 2 7L-14 12Z', '#4b5275') + path('M4 -10Q10 -10 11 -5Q6 -2 2 -5Z', '#4fae9c') + disc(10, -13, 1.2, '#f6d2b8') + line('M0 7L0 12M4 6L4 12', '#d9543f', 1.6), 0, 1).replace('scale(1)', `scale(${s} 1)`)).join('') +
    type('COO', 14, 16, 70, 26, '#33304a', 8) + type('THE ROOFTOP HARMONIZERS', 14, 184, 172, 7, '#33304a', 2),
  // A roller skate with a rainbow coming out of it.
  roller: () => rect(0, 0, 200, 200, '#2b1450') + ['#ff4f7b', '#ff9a3c', '#ffe05a', '#5be38c', '#4fb8ff'].map((c, i) => line(`M-10 ${70 + i * 11}Q50 ${60 + i * 11} 84 ${108 + i * 7}`, c, 11)).join('') +
    at(122, 112, path('M-34 -52L2 -52L4 -14Q34 -12 44 6L44 22L-36 22Z', '#fff4dc') + path('M-34 -52L2 -52L2.6 -42L-34 -42Z', '#ff4f7b') + times(4, (i) => line(`M-4 ${-36 + i * 9}L10 ${-32 + i * 9}`, '#4fb8ff', 3)) + rect(-40, 22, 90, 7, '#ff9a3c') + disc(-24, 38, 12, '#ff4f7b') + disc(32, 38, 12, '#ff4f7b') + disc(-24, 38, 4.5, '#2b1450') + disc(32, 38, 4.5, '#2b1450'), -10) +
    type('EIGHT WHEELS', 14, 12, 172, 22, '#ffe05a', 6.5) + type('NO BRAKES', 74, 172, 112, 15, '#ff4f7b', 5) + times(9, (i) => path(`M${20 + (i * 53) % 170} ${46 + (i * 37) % 26}l1.4 4l4 1.4l-4 1.4l-1.4 4l-1.4 -4l-4 -1.4l4 -1.4Z`, '#fff')),
  // Green. All of it green.
  moss: () => rect(0, 0, 200, 200, '#0f2a17') + times(6, (i) => path(wave(0, 200, 8, (x) => 58 + i * 25 + Math.sin(x / (15 + i * 3) + i * 2) * 9 + Math.sin(x / 7 + i) * 3) + 'L200 200L0 200Z', ['#1f4a23', '#2f6b2c', '#4a8c34', '#6cad3f', '#98cb55', '#c6e67e'][i])) +
    times(44, (i) => disc((i * 47) % 200, 70 + (i * 31) % 128, 1.3 + (i % 3) * .7, ['#c6e67e', '#0f2a17', '#e8f7b2'][i % 3], 'opacity=".6"')) +
    type('MOSS', 20, 14, 160, 44, '#c6e67e', 11, { warp: (x, y) => [x + Math.sin(y / 9) * 3, y + Math.sin(x / 19) * 7] }) + type('A LOVE STORY', 50, 184, 100, 7, '#0f2a17', 2.4),
  // Round and round, and then it stops.
  laundry: () => rect(0, 0, 200, 200, '#e9e4da') + rect(16, 14, 168, 20, '#cfc8ba', 'rx="4"') + disc(32, 24, 5, '#e85d3f') + disc(48, 24, 5, '#3d6fb0') + rect(110, 18, 64, 12, '#23303f', 'rx="3"') + type('SPIN', 116, 20.5, 52, 7, '#8df0b4', 2) +
    disc(100, 116, 74, '#b7c2c9') + disc(100, 116, 64, '#23303f') + disc(100, 116, 56, '#3f86c4') +
    times(4, (i) => path(`M100 116Q${ring(100, 116, 42, i * 1.571).join(' ')} ${ring(100, 116, 55, i * 1.571 + .9).join(' ')}Q${ring(100, 116, 54, i * 1.571 + 1.3).join(' ')} 100 116Z`, ['#f7d34f', '#ffffff', '#f0785a', '#bfe5ff'][i])) +
    at(128, 88, path('M-7 -18L7 -18L8 4Q20 8 18 16Q4 22 -8 12Z', '#e85d3f') + rect(-7, -18, 14, 5, '#fff'), 30) + line('M60 84Q76 66 98 64', '#fff', 5, 'opacity=".7"') + type('CYCLE', 134, 188, 50, 6, '#23303f', 2),
  // Doors opening on a very small orchestra.
  elevator: () => rect(0, 0, 200, 200, '#1d3a3a') + path('M40 38A60 60 0 0 1 160 38Z', '#d9a94a') + times(7, (i) => line(`M${ring(100, 38, 46, Math.PI + i * Math.PI / 6).join(' ')}L${ring(100, 38, 54, Math.PI + i * Math.PI / 6).join(' ')}`, '#1d3a3a', 3)) + line('M100 38L132 6', '#a3271f', 4) + disc(100, 38, 5, '#1d3a3a') +
    rect(34, 50, 132, 140, '#d9a94a') + rect(42, 58, 116, 132, '#f6e7bd') + times(5, (i) => at(66 + i * 17, 164 - (i % 2) * 5, disc(0, -22, 6, '#a3271f') + path('M-8 26L-7 -13L7 -13L8 26Z', '#a3271f') + line('M-4 -6L8 -14', '#1d3a3a', 2.6))) +
    rect(42, 58, 24, 132, '#b98a35') + rect(134, 58, 24, 132, '#b98a35') + times(3, (i) => rect(47, 66 + i * 42, 14, 34, '#d9a94a') + rect(139, 66 + i * 42, 14, 34, '#d9a94a')) + type('GOING UP', 72, 70, 56, 16, '#1d3a3a', 4) + type('OTTO LIFT AND HIS ORCHESTRA', 74, 96, 52, 4.6, '#1d3a3a', 1.2),
  // Dance steps for one person.
  tango: () => rect(0, 0, 200, 200, '#14110f') + path('M0 200L200 60L200 200Z', '#b3151b') + times(6, (i) => { const [x, y] = [30 + i * 27, 168 - i * 21 + (i % 2) * 16]; return at(x, y, oval(0, -9, 7.5, 12, i % 2 ? '#f2e2c4' : '#e0a63c') + oval(0, 12, 5.5, 6.5, i % 2 ? '#f2e2c4' : '#e0a63c'), 42 + (i % 2) * 22) }) +
    line('M34 150Q60 160 62 134T112 116T164 74', '#f2e2c4', 1.8, 'stroke-dasharray="1 6"') + type('TANGO', 14, 14, 132, 34, '#f2e2c4', 8, { cap: 'butt', join: 'miter' }) + type('FOR ONE', 14, 58, 78, 15, '#e0a63c', 4.4, { cap: 'butt', join: 'miter' }) + type('SOLEDAD VANN', 118, 182, 68, 7, '#f2e2c4', 2),
  // A fern in a space helmet.
  space: () => rect(0, 0, 200, 200, '#0d0b26') + times(42, (i) => disc((i * 71) % 200, (i * 43) % 176, .6 + (i % 4) * .4, '#fff', 'opacity=".8"')) + disc(168, 40, 20, '#f08a4b') + line('M138 50Q168 54 198 28', '#ffd08a', 4) + path('M0 176Q100 140 200 176L200 200L0 200Z', '#6b5b95') + oval(48, 178, 16, 4, '#4a3d70') + oval(150, 184, 22, 5, '#4a3d70') +
    path('M76 128L124 128L118 170L82 170Z', '#d9543f') + rect(72, 122, 56, 10, '#f0785a', 'rx="3"') + times(9, (i) => { const a = -Math.PI / 2 + (i - 4) * .33, [x, y] = ring(100, 118, 46, a); return line(`M100 124Q${ring(100, 112, 30, a * .9 - .15).join(' ')} ${x} ${y}`, i % 2 ? '#5fd38d' : '#2f9e6a', 6) }) +
    disc(100, 92, 47, '#bfe9ff', 'opacity=".2"') + disc(100, 92, 47, 'none', 'stroke="#e8f4ff" stroke-width="5"') + line('M70 72Q80 56 96 54', '#fff', 5, 'opacity=".8"') + type('HOUSEPLANTS', 14, 12, 104, 13, '#ffd08a', 3.6) + type('IN ORBIT', 14, 32, 62, 13, '#5fd38d', 3.6),
  // A train riding a wave.
  surf: () => rect(0, 0, 200, 200, '#ffe9b8') + disc(150, 58, 34, '#ff7452') + times(4, (i) => rect(112, 58 + i * 8, 78, 3, '#ffe9b8')) +
    path('M-4 200L-4 128Q30 150 70 116Q104 84 150 96Q120 98 126 116Q140 140 204 130L204 200Z', '#1787a8') + path('M-4 200L-4 156Q40 170 84 142Q112 124 124 118Q134 148 204 152L204 200Z', '#0d4f73') +
    times(8, (i) => disc(100 + i * 9, 96 + Math.sin(i * 1.7) * 7, 6 - (i % 3), '#fff')) + at(66, 100, rect(-48, -28, 88, 34, '#d7dee2', 'rx="6"') + rect(-48, -12, 88, 6, '#ff7452') + times(4, (i) => rect(-42 + i * 19, -23, 13, 10, '#133a52', 'rx="2"')) + rect(33, -23, 5, 22, '#133a52') + times(4, (i) => disc(-36 + i * 23, 8, 5, '#133a52')), -24) +
    type('SURF THE', 14, 12, 72, 12, '#0d4f73', 4) + type('UPTOWN LOCAL', 14, 30, 90, 12, '#ff7452', 4) + type('THE THIRD RAILS', 96, 182, 92, 7, '#ffe9b8', 2.2),
  // Noodles, making a clef if you squint.
  soup: () => rect(0, 0, 200, 200, '#f8efdb') + disc(100, 112, 78, '#c93a26') + disc(100, 112, 66, '#f3a64a') + times(5, (i) => line(`M${46 + i * 3} ${92 + i * 10}Q100 ${82 + i * 10} ${156 - i * 3} ${94 + i * 10}`, '#fbe3a4', 4.5)) +
    line('M92 150Q82 158 86 142L96 82Q100 64 108 74Q112 88 92 104Q76 118 92 130Q110 134 108 118Q104 106 94 114', '#7a1f17', 5) + [[128, 96], [136, 114], [70, 126]].map(([x, y]) => disc(x, y, 6, '#5a9a4c') + disc(x, y, 2.4, '#f3a64a')).join('') +
    line('M150 60Q170 30 194 8', '#8c8f94', 7) + oval(143, 72, 10, 15, '#8c8f94', 'transform="rotate(36 143 72)"') + type('SOUP', 14, 12, 92, 18, '#c93a26', 6) + type('AND OTHER STANDARDS', 14, 184, 118, 7, '#7a1f17', 2.2),
  // A cat. Only a cat.
  cat: () => rect(0, 0, 200, 200, '#e8b23a') + path('M12 200Q8 104 40 78L34 26L74 56Q100 48 128 56L168 24L160 80Q196 110 190 200Z', '#17151a') + path('M40 38L62 58L44 66Z', '#e58fa0') + path('M160 38L140 58L158 66Z', '#e58fa0') +
    oval(68, 100, 18, 14, '#f8e45c') + oval(132, 100, 18, 14, '#f8e45c') + oval(70, 100, 4.4, 13, '#17151a') + oval(130, 100, 4.4, 13, '#17151a') + path('M92 122L108 122L100 131Z', '#e58fa0') + line('M100 131Q92 144 82 137M100 131Q108 144 118 137', '#e58fa0', 2.4) +
    times(3, (i) => line(`M52 ${126 + i * 7}L4 ${118 + i * 11}M148 ${126 + i * 7}L196 ${118 + i * 11}`, '#f3ead6', 1.4)) + rect(20, 178, 160, 14, '#d8d1c2') + times(9, (i) => rect(20 + i * 18, 178, 9, 14, '#7a6a58')),
  // Umbrellas. One yellow one.
  rain: () => rect(0, 0, 200, 200, '#7f93a6') + times(5, (r) => times(5, (c) => { const yes = r === 2 && c === 3; const x = 20 + c * 40 + (r % 2) * 20 - 10, y = 30 + r * 38; return at(x, y, path('M-19 0A19 19 0 0 1 19 0Q14 -5 9.5 0Q5 -5 0 0Q-5 -5 -9.5 0Q-14 -5 -19 0Z', yes ? '#ffd33d' : ['#2c3e55', '#40566f', '#223044'][(r + c) % 3]) + line('M0 0L0 14Q0 18 4 17', yes ? '#ffd33d' : '#1c2839', 2.2)) })) +
    times(38, (i) => line(`M${(i * 37) % 200} ${(i * 53) % 190}l-3 9`, '#dfe9f2', 1.2, 'opacity=".55"')) + rect(0, 0, 200, 22, '#223044') + type('RAIN DELAY', 12, 6, 118, 10, '#fff', 3) + type('THE 7TH INNING', 140, 7.5, 50, 7, '#ffd33d', 1.8),
  // Don't stare at it, it moves.
  mono: () => rect(0, 0, 200, 200, '#fff') + times(21, (i) => { const y = i * 10 - 2, bulge = (x) => { const u = (x - 100) / 74, v = (y - 104) / 74, r = u * u + v * v; return r < 1 ? y + (y - 104) * .62 * (1 - r) : y }; return line(wave(0, 200, 5, bulge), '#0c0c0e', 5.2) }) + rect(52, 88, 96, 32, '#ff3b2f') + type('LOUD', 60, 95, 80, 18, '#fff', 6.4),
  // A boat with every window lit.
  ferry: () => `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#1a1440"/><stop offset=".6" stop-color="#7a3b6b"/><stop offset="1" stop-color="#e8895a"/></linearGradient></defs>` + rect(0, 0, 200, 122, 'url(#g)') + rect(0, 120, 200, 80, '#120f2e') + disc(152, 42, 17, '#ffe7b0') +
    path('M10 120L30 96L44 96L44 84L60 84L60 100L90 100L90 74L100 60L110 74L110 100L150 100L150 90L176 90L176 120Z', '#241b4a') + rect(38, 104, 118, 10, '#fff1cf') + rect(30, 112, 134, 14, '#e8653c', 'rx="4"') + times(11, (i) => rect(43 + i * 10, 106, 6, 6, '#ffb93d')) + rect(84, 90, 30, 14, '#fff1cf') + times(3, (i) => rect(88 + i * 8, 93, 5, 6, '#ffb93d')) +
    times(11, (i) => times(5, (k) => rect(43 + i * 10 - k + (k * i) % 3, 132 + k * 11, 7 + k, 2.4, k % 2 ? '#e8653c' : '#ffb93d', `opacity="${.95 - k * .16}"`))) + type('LAST FERRY', 14, 12, 104, 13, '#ffe7b0', 3) + type('LAST DANCE', 14, 32, 104, 13, '#ffb93d', 3) + type('ROSALIND PIER', 60, 188, 80, 5.4, '#e8895a', 1.8),
  // A pickle in sunglasses.
  pickle: () => rect(0, 0, 200, 200, '#ff5fa2') + times(12, (i) => path(`M100 110L${ring(100, 110, 190, i * .5236).join(' ')}L${ring(100, 110, 190, i * .5236 + .26).join(' ')}Z`, '#ff8abb')) +
    at(100, 112, path('M-30 -58Q0 -84 30 -56Q42 -10 34 44Q14 78 -18 66Q-44 40 -40 -8Z', '#3f8f3a') + path('M-22 -52Q0 -70 14 -58Q0 -30 -4 20Q-8 50 -20 48Q-36 16 -22 -52Z', '#5fb54c') + [[-22, 30], [16, 34], [22, -2], [-8, 54], [6, 8], [-30, 4], [20, -44]].map(([x, y]) => disc(x, y, 3.4, '#2a6b2c')).join('') +
      path('M-46 -34L44 -40L44 -30Q40 -12 22 -13Q6 -14 2 -30L-4 -30Q-8 -12 -24 -10Q-42 -10 -46 -26Z', '#151515') + line('M-34 -26L-26 -30M12 -29L20 -33', '#fff', 3) + line('M-10 8Q4 18 18 6', '#1b4a1d', 4), 8) +
    [['B', 12, '#fff', '#151515', -8], ['R', 50, '#ffe838', '#151515', 6], ['I', 92, '#151515', '#fff', -4], ['N', 122, '#fff', '#ff2f6d', 7], ['E', 162, '#ffe838', '#151515', -6]].map(([c, x, bg, ink, turn]) => at(x + 13, 24, rect(-15, -15, 30, 30, bg) + type(c, c === 'I' ? 0 : -7, -9, c === 'I' ? 0 : 14, 18, ink, 6, { cap: 'butt', join: 'miter' }), turn)).join('') + rect(40, 182, 120, 12, '#151515') + type('THE HALF SOURS', 46, 185, 108, 6, '#ffe838', 2),
  // Clocks. None of them agree.
  clocks: () => rect(0, 0, 200, 200, '#16324f') + times(9, (i) => { const x = 36 + (i % 3) * 64, y = 40 + Math.floor(i / 3) * 56, a = i * 2.3, b = i * 1.1 + 1; return disc(x, y, 25, ['#f3ead6', '#f28a2e', '#7cc0c9'][(i * 2) % 3]) + times(12, (k) => line(`M${ring(x, y, 20, k * .5236).join(' ')}L${ring(x, y, 22.5, k * .5236).join(' ')}`, '#16324f', 1.6)) + line(`M${x} ${y}L${ring(x, y, 12, a).join(' ')}`, '#16324f', 4.4) + line(`M${x} ${y}L${ring(x, y, 18, b).join(' ')}`, '#16324f', 2.6) + disc(x, y, 3, '#d8322f') }) +
    type('TEN MINUTES LATE', 14, 184, 172, 9, '#f3ead6', 2.8),
  // Crochet, with a synthesizer in it.
  granny: () => rect(0, 0, 200, 200, '#3b2a4f') + times(16, (i) => { const x = 25 + (i % 4) * 50, y = 25 + Math.floor(i / 4) * 50; return [['#e8574a', 23], ['#f6e3c0', 18], ['#4aa89a', 13], ['#f2b63c', 7]].map(([c, r], k) => rect(x - r, y - r, r * 2, r * 2, [c, c, ['#4aa89a', '#d96c9e', '#6a8fd0'][i % 3], c][k], 'rx="5"') + times(8, (q) => disc(...ring(x, y, r * .93, q * .785 + .39), 2.1, 'rgba(0,0,0,.16)'))).join('') }) +
    rect(36, 74, 128, 54, '#23212b', 'rx="6"') + rect(42, 80, 52, 12, '#5ff0c0', 'rx="2"') + times(5, (i) => disc(106 + i * 11, 86, 3.6, ['#e8574a', '#f2b63c'][i % 2])) + rect(42, 98, 116, 25, '#fffaf0') + times(13, (i) => line(`M${51 + i * 9} 98L${51 + i * 9} 123`, '#23212b', 1)) + [0, 1, 3, 4, 5, 7, 8, 10, 11, 12].map((i) => rect(48.4 + i * 9, 98, 5.4, 15, '#23212b')).join('') + type('EDNA', 46, 82.5, 34, 7, '#0d3b2c', 2),
  // Nine faces, all singing.
  choir: () => ['#f25f4c', '#ffb03a', '#4cc0b0', '#7a6cd8', '#f58fb0', '#3f8fd8', '#ffd95a', '#8bc65a', '#e07a3f'].map((c, i) => { const x = (i % 3) * 66.7, y = Math.floor(i / 3) * 66.7, skin = ['#5a3423', '#c98a5b', '#8a5636', '#f0c8a0', '#3f261c', '#e0a878', '#a86c46', '#f3d3b4', '#6f432c'][i], odd = i === 5; return rect(x, y, 67, 67, c) + oval(x + 33, y + 38, 19, 23, skin) + path(`M${x + 13} ${y + 34}Q${x + 12} ${y + 8} ${x + 33} ${y + 9}Q${x + 55} ${y + 8} ${x + 53} ${y + 34}Q${x + 44} ${y + 20} ${x + 33} ${y + 21}Q${x + 20} ${y + 20} ${x + 13} ${y + 34}Z`, ['#1c1614', '#5a2d1a', '#d8d0c4', '#8c5a2a'][i % 4]) + line(`M${x + 23} ${y + 33}q3 -3 6 0M${x + 37} ${y + 33}q3 -3 6 0`, '#1c1614', 1.8) + (odd ? line(`M${x + 27} ${y + 50}L${x + 39} ${y + 47}`, '#1c1614', 3) : oval(x + 33, y + 49, 5.5, 7.5, '#4a1218') + oval(x + 33, y + 53, 3.6, 3, '#e8737a')) }).join('') +
    rect(0, 92, 200, 17, '#1c1614', 'opacity=".9"') + type('THE BUS STOP CHOIR SINGS', 10, 96, 180, 9, '#fff', 2.4),
  // There's almost nothing on it.
  quiet: () => rect(0, 0, 200, 200, '#f3efe6') + disc(151, 146, 3.4, '#c0392b') + type('MARGUERITE HUSH', 18, 184, 44, 3.4, '#8a8378', .9),
  // A vending machine, in love.
  vending: () => rect(0, 0, 200, 200, '#0c8f9a') + times(9, (i) => line(`M0 ${146 + i * i * 1}L200 ${146 + i * i * 1}`, '#ff5fb0', 1.6)) + times(11, (i) => line(`M100 146L${-60 + i * 32} 210`, '#ff5fb0', 1.6)) +
    rect(58, 34, 84, 132, '#e8325f', 'rx="6"') + rect(66, 60, 50, 74, '#142036', 'rx="3"') + times(12, (i) => rect(70 + (i % 3) * 15, 64 + Math.floor(i / 3) * 17, 11, 12, ['#ffd95a', '#7be0c0', '#ff8f5a', '#fff'][i % 4], 'rx="2"')) + rect(66, 142, 50, 14, '#142036') + times(6, (i) => disc(125 + (i % 2) * 9, 66 + Math.floor(i / 2) * 10, 3, '#fff')) +
    rect(70, 40, 60, 14, '#142036', 'rx="3"') + disc(88, 47, 3.4, '#7be0c0') + disc(112, 47, 3.4, '#7be0c0') + line('M94 48Q100 53 106 48', '#7be0c0', 2) + path('M156 42C156 30 172 30 172 42C172 30 188 30 188 42C188 56 172 62 172 68C172 62 156 56 156 42Z', '#ff5fb0') + rect(114, 144, 34, 20, '#fff', 'transform="rotate(-6 131 154)"') + type('IOU', 121, 148, 20, 10, '#e8325f', 2.4) + type('MY BOYFRIEND', 10, 10, 116, 12, '#fff', 3.4) + type('DEBBIE OUTLET', 118, 188, 72, 6, '#fff', 1.8),
  // All the fish go left. One goes right.
  fish: () => rect(0, 0, 200, 200, '#0f7f86') + times(35, (i) => { const r = Math.floor(i / 5), odd = i === 17; const x = 22 + (i % 5) * 42 - (r % 2) * 21, y = 16 + r * 28; const f = path('M-17 0Q-4 -13 11 0Q-4 13 -17 0Z', odd ? '#ff7a3c' : ['#f4e3b8', '#7fd0c4', '#cfe8c8'][i % 3]) + path('M9 0L19 -8L19 8Z', odd ? '#ff7a3c' : ['#f4e3b8', '#7fd0c4', '#cfe8c8'][i % 3]) + disc(-9, -2, 1.8, '#0b3b40') + line('M-3 -6Q0 0 -3 6', '#0b3b40', 1.2); return `<g transform="translate(${x} ${y}) scale(${odd ? -1 : 1} 1)">${f}</g>` }) +
    rect(0, 176, 200, 24, '#0b3b40') + type("FISH DON'T KNOW IT'S MONDAY", 10, 184, 180, 8, '#f4e3b8', 2.2),
  // An uncle, asleep.
  uncle: () => rect(0, 0, 200, 200, '#c98f5a') + times(10, (i) => rect(i * 20, 0, 10, 122, '#bf834f')) + rect(0, 122, 200, 78, '#6e4a35') + rect(12, 92, 176, 74, '#7d9a4f', 'rx="18"') + rect(4, 108, 28, 62, '#6a8542', 'rx="12"') + rect(168, 108, 28, 62, '#6a8542', 'rx="12"') +
    path('M36 142Q60 104 116 112Q168 116 172 142Q120 156 36 152Z', '#efe4cc') + times(6, (i) => line(`M${66 + i * 17} ${114 + Math.abs(i - 3) * 3}L${62 + i * 17} 148`, '#5c86b0', 2)) + disc(48, 122, 19, '#e2a77f') + path('M30 116Q34 98 52 101Q42 106 38 118Z', '#4a3a30') + path('M40 128Q48 121 58 128Q62 134 54 133Q48 130 42 134Q35 134 40 128Z', '#4a3a30') + line('M40 119q4 3 8 0M54 119q4 3 7 0', '#4a3a30', 2) + type('Z', 70, 74, 12, 12, '#fff4dc', 4) + type('Z', 92, 50, 18, 18, '#fff4dc', 5.4) + type('Z', 122, 16, 26, 26, '#fff4dc', 7.4) + type('VARIOUS UNCLES', 14, 182, 116, 8, '#f3d9a8', 2.4),
  // A saw where the saxophone should be.
  hardware: () => rect(0, 0, 200, 200, '#0e2f86') + rect(0, 0, 66, 200, '#0a1d52') + disc(128, 58, 21, '#8fb4ff') + path('M108 52Q112 30 134 34Q150 38 148 52L110 58Z', '#0a1d52') + path('M92 200Q96 100 130 86Q168 92 180 200Z', '#0a1d52') + path('M96 118L128 74L136 80L148 164Q150 184 128 180Q116 176 118 160Z', '#dfe9ff') + times(11, (i) => path(`M${97 + i * 2.1} ${119 + i * 4.1}l-6 5l8 2Z`, '#dfe9ff')) + rect(122, 160, 28, 22, '#ff8a2a', 'rx="6"') +
    type('MIDNIGHT', 10, 14, 48, 26, '#dfe9ff', 3.6, { cap: 'butt', join: 'miter' }) + type('AT THE', 10, 48, 48, 14, '#ff8a2a', 3, { cap: 'butt', join: 'miter' }) + type('HARDWARE', 10, 70, 48, 22, '#dfe9ff', 3.2, { cap: 'butt', join: 'miter' }) + type('STORE', 10, 100, 48, 30, '#dfe9ff', 4.4, { cap: 'butt', join: 'miter' }) + type('SLIM DRAWERS', 10, 180, 48, 7, '#8fb4ff', 1.8),
  // A loaf of bread, very proud of itself.
  bread: () => rect(0, 0, 200, 200, '#5a2412') + times(16, (i) => path(`M100 118L${ring(100, 118, 170, i * .3927).join(' ')}L${ring(100, 118, 170, i * .3927 + .2).join(' ')}Z`, i % 2 ? '#e88b1f' : '#c8501c')) + path('M46 160L46 112Q24 96 44 76Q60 60 100 62Q142 60 156 76Q176 96 154 112L154 160Q100 172 46 160Z', '#8c4a1c') + path('M56 152L56 112Q38 98 54 82Q68 70 100 71Q134 70 146 82Q162 98 144 112L144 152Q100 162 56 152Z', '#f5d79a') +
    line('M78 108q6 -6 12 0M110 108q6 -6 12 0', '#5a2412', 4) + line('M86 126Q100 140 114 126', '#5a2412', 4.4) + path('M70 64L74 34L88 50L100 28L112 50L126 34L130 64Q100 58 70 64Z', '#ffd23f') + disc(100, 27, 4.6, '#e2577a') + disc(74, 33, 4, '#4cc0b0') + disc(126, 33, 4, '#4cc0b0') + type('RISE', 40, 174, 120, 17, '#ffd23f', 6.4),
  // Somebody's rabbit ears.
  static: () => rect(0, 0, 200, 200, '#d8a86b') + line('M100 52Q78 30 58 10M100 52Q120 28 146 6', '#6b4a30', 6) + disc(56, 9, 6, '#e2577a') + disc(147, 6, 6, '#e2577a') + rect(20, 50, 160, 122, '#5a3a26', 'rx="14"') + rect(32, 62, 112, 98, '#1b1b22', 'rx="16"') + ['#f3f3ee', '#f4dc3c', '#3cd0dc', '#4bc65a', '#d84fc0', '#e0433a', '#3c58d8'].map((c, i) => rect(39 + i * 14, 68, 14.2, 62, c)).join('') + times(70, (i) => rect(39 + (i * 29) % 96, 130 + (i * 7) % 24, 4 + (i % 3) * 3, 2.6, ['#f3f3ee', '#77777f', '#2a2a33'][i % 3])) +
    disc(162, 82, 9, '#d8c7a6') + line('M162 82L162 75', '#5a3a26', 3) + disc(162, 108, 9, '#d8c7a6') + line('M162 108L168 104', '#5a3a26', 3) + times(5, (i) => rect(153, 128 + i * 6, 18, 2.6, '#3a2417')) + rect(44, 172, 12, 16, '#3a2417') + rect(144, 172, 12, 16, '#3a2417') + type('MY FAVORITE CHANNEL', 50, 189, 100, 6, '#5a3a26', 2),
  // A heart on a bus transfer.
  transfer: () => rect(0, 0, 200, 200, '#f5cf6b') + rect(22, 0, 156, 200, '#fbe9b8') + times(13, (i) => disc(22, 8 + i * 16, 4, '#f5cf6b') + disc(178, 8 + i * 16, 4, '#f5cf6b')) + type('GOOD UNTIL', 40, 14, 120, 13, '#29507a', 3.6) + type('SUNDAY', 40, 36, 120, 26, '#c8402f', 8, { cap: 'butt', join: 'miter' }) + times(24, (i) => type(String([1, 2, 3, 4][i % 4]), 42 + (i % 8) * 15.6, 76 + Math.floor(i / 8) * 17, 6, 9, '#29507a', 1.8)) + path('M100 180C40 144 52 122 74 122C88 122 96 130 100 138C104 130 112 122 126 122C148 122 160 144 100 180Z', '#c8402f') + disc(84, 142, 7, '#fbe9b8') + type('LUZ AND THE LAST STOP', 46, 187, 108, 6, '#29507a', 2),
  // Six matching suits and a very long scarf.
  scarf: () => rect(0, 0, 200, 200, '#e6ded0') + times(6, (i) => { const x = 24 + i * 30, h = [6, 0, 10, 2, 8, -2][i]; return path(`M${x - 13} 200L${x - 11} ${104 + h}Q${x} ${96 + h} ${x + 11} ${104 + h}L${x + 13} 200Z`, '#33513f') + disc(x, 84 + h, 11, ['#6f432c', '#f0c8a0', '#3f261c', '#c98a5b', '#8a5636', '#f3d3b4'][i]) + path(`M${x - 11} ${83 + h}Q${x - 10} ${68 + h} ${x} ${70 + h}Q${x + 11} ${68 + h} ${x + 11} ${83 + h}Q${x} ${74 + h} ${x - 11} ${83 + h}Z`, ['#17130f', '#a3502a', '#17130f', '#4a2f1c', '#d8d0c4', '#d8a83c'][i]) }) +
    line('M0 112Q26 100 42 112T84 114T126 110T168 112T206 104', '#d6402f', 15) + times(18, (i) => line(`M${4 + i * 11.4} ${106 + Math.sin(i * .9) * 4}l3 13`, '#f6d8b0', 3)) + type('ONE SCARF', 16, 16, 168, 24, '#d6402f', 7) + type('THE SIX COUSINS', 52, 48, 96, 8, '#33513f', 2.6),
}

/** The clues' tags and the picture come from the same table: which jackets the game knows. */
export const JACKET_IDS = Object.keys(JACKETS)

// ------------------------------------------------------- the rare records ---

// Real records, but not their covers: these are the stand-ins Bea letters for the crate, so the real ones can stay in
// the case. Title and artist are the records' own; every picture is a joke on the title, drawn here.
const RARE = {
  // The line outside a shop on Black Friday, under a very large four.
  tlop4: () => rect(0, 0, 200, 200, '#f4b12f') + path('M108 34L128 34L128 104L144 104L144 122L128 122L128 146L106 146L106 122L52 122L52 106ZM106 62L76 104L106 104Z', '#12324f') +
    times(9, (i) => at(18 + i * 21, 160, disc(0, -11, 4.6, '#12324f') + path('M-6 6L-5 -5Q0 -9 5 -5L6 6Z', ['#d9482b', '#12324f', '#1c7a6b'][i % 3]))) + rect(0, 166, 200, 34, '#12324f') +
    type("THE LIFE OF PI'ERRE", 12, 12, 176, 13, '#12324f', 2.9) + type("PI'ERRE BOURNE", 32, 176, 136, 13, '#f4b12f', 3.2),
  // A clock that has dropped its hands and does not mind.
  'no-fear': () => rect(0, 0, 200, 200, '#d9542f') + disc(100, 92, 56, '#f8ecd2') + disc(100, 92, 56, 'none', 'stroke="#231a2b" stroke-width="7"') +
    times(12, (i) => { const [x, y] = ring(100, 92, 45, i * Math.PI / 6); return disc(x, y, i % 3 ? 2.6 : 5, '#231a2b') }) + disc(100, 92, 4, '#231a2b') +
    line('M46 160L78 152', '#231a2b', 6) + line('M116 158L160 164', '#231a2b', 4) + type('NO FEAR OF TIME', 14, 12, 172, 15, '#f8ecd2', 4) + type('BLACK STAR', 44, 176, 112, 14, '#231a2b', 4.4),
  // A line with no end, and the twenty-four hours it was for sale.
  endless: () => rect(0, 0, 200, 200, '#e9e4da') + times(24, (i) => { const [x, y] = ring(100, 94, 76, i * Math.PI / 12), [a, b] = ring(100, 94, 69, i * Math.PI / 12); return line(`M${x} ${y}L${a} ${b}`, '#20584b', i % 6 ? 1.6 : 4) }) +
    times(5, (i) => line(`M100 94C${128 + i * 5} ${50 - i * 5} ${166 + i * 2} ${66 - i * 3} ${160 + i * 2} 94C${166 + i * 2} ${122 + i * 3} ${128 + i * 5} ${138 + i * 5} 100 94C${72 - i * 5} ${50 - i * 5} ${34 - i * 2} ${66 - i * 3} ${40 - i * 2} 94C${34 - i * 2} ${122 + i * 3} ${72 - i * 5} ${138 + i * 5} 100 94`, ['#20584b', '#e0793f', '#20584b', '#efb84c', '#20584b'][i], 2.6)) +
    type('ENDLESS', 14, 8, 172, 9, '#20584b', 3) + type('FRANK OCEAN', 44, 180, 112, 11, '#e0793f', 3.2),
  // An actual thank-you note.
  'omar-s': () => rect(0, 0, 200, 200, '#2b5fa8') + times(10, (i) => rect(i * 22 - 6, 0, 9, 200, '#3a70ba')) +
    at(100, 98, path('M-78 -62L78 -62L78 62L-78 62Z', '#fbf6e8') + path('M-78 -62L0 -2L78 -62', 'none', 'stroke="#c9bfa4" stroke-width="2"') + type('THANK YOU', -58, -46, 116, 22, '#c8372d', 5.4, { jitter: 2 }) +
      type('FOR LETTING ME', -56, -10, 112, 13, '#26364a', 2.8, { jitter: 1.4 }) + type('BE MYSELF', -44, 14, 88, 17, '#26364a', 3.4, { jitter: 1.6, seed: 11 }) + line('M-40 42Q0 52 40 40', '#c8372d', 3), -4) +
    type('OMAR S', 62, 176, 76, 14, '#fbf6e8', 4),
  // Two people talking at once, and the paint pot that paid for it.
  'beat-bop': () => rect(0, 0, 200, 200, '#f1c7c9') + path('M12 20L112 20L112 84L62 84L44 104L42 84L12 84Z', '#d63b2f') + path('M88 96L188 96L188 160L158 160L154 178L138 160L88 160Z', '#1f4fa3') +
    times(5, (i) => line(wave(22, 102, 8, (x) => 32 + i * 10 + (Math.floor(x / 8) % 2 ? 4 : -4)), '#f1c7c9', 3)) + times(5, (i) => line(wave(98, 178, 10, (x) => 108 + i * 10 + Math.sin(x / 6 + i) * 4), '#f1c7c9', 3)) +
    at(40, 146, rect(-20, -16, 40, 36, '#f6d04a') + oval(0, -16, 20, 6, '#2a8f5c') + path('M-14 -14Q-14 8 -10 8Q-7 8 -7 -12ZM4 -12Q4 16 8 16Q12 16 12 -13Z', '#2a8f5c') + line('M-18 -18Q0 -46 18 -18', '#26262e', 2.4)) +
    type('BEAT', 122, 22, 64, 26, '#26262e', 6) + type('BOP', 122, 58, 52, 26, '#26262e', 6) + type('RAMMELLZEE VS. K-ROB', 16, 184, 168, 9, '#26262e', 2.4),
  // Everything crossed out but the name.
  'ruff-draft': () => rect(0, 0, 200, 200, '#f6eccb') + times(9, (i) => line(`M0 ${22 + i * 20}L200 ${22 + i * 20}`, '#9cc3d6', 1.2)) + line('M30 0L30 200', '#e08b86', 1.6) +
    type('FINAL VERSION', 44, 28, 128, 13, '#7a746a', 2.4, { jitter: 1.4 }) + line('M40 35L178 31', '#c8372d', 4) + type('ALMOST DONE', 44, 48, 112, 13, '#7a746a', 2.4, { jitter: 1.4, seed: 3 }) + line('M40 57L164 52M42 50L160 60', '#c8372d', 3.4) +
    type('RUFF', 42, 78, 108, 34, '#26364a', 8, { jitter: 3 }) + type('DRAFT', 42, 122, 136, 34, '#26364a', 8, { jitter: 3, seed: 19 }) + type('JAY DEE', 104, 176, 78, 13, '#c8372d', 3.4, { jitter: 1.4 }) +
    at(166, 90, rect(-6, -34, 12, 50, '#efb84c') + path('M-6 16L6 16L0 30Z', '#ecd9b0') + path('M-2 25L2 25L0 30Z', '#26364a') + rect(-6, -42, 12, 9, '#e08b86'), 38),
  // The plan, as a blueprint. Step three is lunch.
  doomsday: () => rect(0, 0, 200, 200, '#17488f') + times(9, (i) => line(`M${i * 25} 0L${i * 25} 200M0 ${i * 25}L200 ${i * 25}`, '#3d6fb5', .8)) +
    line('M34 146L66 108L104 132L150 78', '#f4efe0', 3, 'stroke-dasharray="7 7"') + line('M142 68L158 88M158 68L142 88', '#ff8a5c', 6) + disc(34, 146, 7, 'none', 'stroke="#f4efe0" stroke-width="3"') +
    at(66, 100, rect(-9, -12, 18, 12, 'none', 'stroke="#f4efe0" stroke-width="2.4"') + line('M-9 -12L0 -20L9 -12', '#f4efe0', 2.4)) + at(104, 146, rect(-13, -6, 26, 12, '#f4efe0', 'rx="6"') + line('M-10 0L10 0', '#17488f', 3)) +
    type('OPERATION:', 14, 14, 104, 15, '#f4efe0', 3.4) + type('DOOMSDAY', 14, 38, 172, 20, '#f4efe0', 5) + type('MF DOOM', 14, 176, 78, 13, '#ff8a5c', 3.6) + type('STEP 3: LUNCH', 112, 178, 74, 8, '#9dbce6', 1.8),
  // The front door is open, and the light is on.
  esg: () => rect(0, 0, 200, 200, '#19504a') + path('M74 46L126 46L126 150L74 150Z', '#ffe08a') + path('M74 150L126 150L186 200L14 200Z', '#ffe08a', 'opacity=".45"') + path('M126 46L154 58L154 162L126 150Z', '#e4602f') + disc(148, 108, 3.4, '#ffe08a') +
    times(3, (i) => at(88 + i * 13, 142, disc(0, -30, 5, '#19504a') + path('M-6 6L-5 -20Q0 -26 5 -20L6 6Z', '#19504a') + (i === 1 ? line('M-4 -18L-12 -34M4 -18L12 -34', '#19504a', 3.4) : ''))) +
    type('COME AWAY WITH', 16, 14, 168, 14, '#ffe08a', 3.6) + type('ESG', 14, 60, 46, 32, '#e4602f', 8, { cap: 'butt', join: 'miter' }),
  // A very nice sweater.
  sharevari: () => rect(0, 0, 200, 200, '#12131c') + line('M100 34Q100 24 108 26Q112 34 100 42L44 66M100 42L156 66', '#c9ced8', 3.4) + path('M58 58Q100 78 142 58L186 104L164 126L148 112L148 170L52 170L52 112L36 126L14 104Z', '#21c0b2') +
    times(4, (i) => line(wave(54, 146, 6, (x) => 94 + i * 20 + [Math.sin(x / 5) * 5, Math.floor(x / 12) % 2 ? 5 : -5, ((x % 18) - 9) * .7, Math.sin(x / 9) * 6][i]), ['#f4356f', '#f7e14c', '#f4356f', '#f7e14c'][i], 3.4)) + path('M78 65Q100 86 122 65Q100 74 78 65Z', '#12131c') +
    type('SHAREVARI', 14, 8, 172, 13, '#f7e14c', 3.6) + type('A NUMBER OF NAMES', 30, 180, 140, 10, '#c9ced8', 2.6),
  // Vibraphone bars, and the sun they are laid out in.
  mulatu: () => rect(0, 0, 200, 200, '#f3d9a4') + disc(100, 66, 40, '#e2622b') + times(9, (i) => at(24 + i * 19, 122, rect(-7.5, -38 + i * 3, 15, 74 - i * 6, ['#2d6a3f', '#c93c2b', '#d99a1f'][i % 3], 'rx="3"') + disc(0, -30 + i * 3, 1.8, '#f3d9a4') + disc(0, 28 - i * 3, 1.8, '#f3d9a4'))) +
    line('M52 74L88 108', '#3a2418', 3) + disc(90, 110, 7, '#3a2418') + line('M150 70L126 106', '#3a2418', 3) + disc(124, 108, 7, '#3a2418') + type('MULATU OF ETHIOPIA', 14, 10, 172, 13, '#3a2418', 3.2) + type('MULATU ASTATKE', 34, 176, 132, 12, '#3a2418', 3),
  // The string section, from above: nothing but bows.
  verocai: () => rect(0, 0, 200, 200, '#0f5d6b') + times(4, (r) => times(5, (i) => at(30 + i * 35 + (r % 2) * 9, 52 + r * 32, path('M-9 0Q-10 -7 -5 -8Q0 -4 5 -8Q10 -7 9 0Q6 3 10 9Q9 16 0 16Q-9 16 -10 9Q-6 3 -9 0Z', '#e39a3c') + line('M0 -22L0 6', '#3a1f14', 2.6) + line(`M-18 ${-8 + (i % 3) * 5}L18 ${2 + (r % 3) * 5}`, '#f5ead0', 1.8), (i - 2) * 7))) +
    type('ARTHUR', 14, 10, 80, 14, '#f5ead0', 4) + type('VEROCAI', 106, 10, 80, 14, '#f5ead0', 4) + type('1972', 78, 184, 44, 10, '#e39a3c', 2.8),
  // Two brothers' dream, coming out of a barn.
  emerson: () => rect(0, 0, 200, 200, '#29265c') + times(26, (i) => disc((i * 61) % 200, 34 + (i * 23) % 80, .8 + i % 3 * .5, '#f7dfa8')) + times(7, (i) => path(`M100 128L${-20 + i * 36} 30L${0 + i * 36} 30Z`, ['#f08a5b', '#f7c65b', '#6fc3b8'][i % 3], 'opacity=".5"')) +
    path('M0 150Q60 134 200 146L200 200L0 200Z', '#3f7a4a') + times(6, (i) => line(`M${10 + i * 34} 200L${44 + i * 22} 146`, '#2f5f3a', 3)) + path('M64 156L64 112L82 92L118 92L136 112L136 156Z', '#b5342b') + path('M84 156L84 120L116 120L116 156Z', '#f7dfa8') + line('M60 114L81 90L119 90L140 114', '#f7dfa8', 4) +
    [92, 107].map((x) => disc(x, 134, 4, '#29265c') + path(`M${x - 5} 156L${x - 4} 142Q${x} 137 ${x + 4} 142L${x + 5} 156Z`, '#29265c')).join('') + type("DREAMIN' WILD", 14, 10, 172, 15, '#f7dfa8', 4) + type('DONNIE & JOE EMERSON'.replace('&', 'AND'), 14, 180, 172, 10, '#f7dfa8', 2.6),
  // A heart on a flea market table, priced to move.
  lewis: () => rect(0, 0, 200, 200, '#cfe0e6') + path('M0 128L200 116L200 200L0 200Z', '#8c5a3c') + times(5, (i) => line(`M0 ${142 + i * 13}L200 ${130 + i * 14}`, '#74462c', 1.6)) + path('M100 140Q34 98 48 64Q64 36 100 66Q136 36 152 64Q166 98 100 140Z', '#d4304a') + path('M62 66Q72 52 86 62', 'none', 'stroke="#f7b8c0" stroke-width="5" stroke-linecap="round"') +
    at(140, 110, line('M-22 -14L-8 -4', '#26262e', 1.6) + path('M-10 -10L30 -10L30 12L-10 12L-18 1Z', '#fbf3da') + disc(-10, 1, 2.4, '#26262e') + type('SOLD?', -4, -5, 28, 11, '#26262e', 2.2), 10) +
    type("L'AMOUR", 16, 12, 168, 20, '#26262e', 5) + type('LEWIS', 66, 176, 68, 14, '#fbf3da', 4),
  // The radio in the back of the shop, still on.
  habibi: () => rect(0, 0, 200, 200, '#0d6e6e') + times(8, (r) => times(8, (i) => ((r + i) % 2 ? path(`M${i * 25 + 12.5} ${r * 25}L${i * 25 + 25} ${r * 25 + 12.5}L${i * 25 + 12.5} ${r * 25 + 25}L${i * 25} ${r * 25 + 12.5}Z`, '#0a5b5c') : ''))) +
    rect(34, 62, 132, 86, '#f0a63a', 'rx="12"') + rect(34, 62, 132, 20, '#d8542c', 'rx="10"') + disc(76, 114, 25, '#2b1c16') + times(3, (i) => disc(76, 114, 20 - i * 6, 'none', 'stroke="#f0a63a" stroke-width="1.6"')) + rect(110, 92, 46, 18, '#fbf0d2') + line('M136 92L136 110', '#d8542c', 2.4) + disc(120, 130, 8, '#2b1c16') + disc(146, 130, 8, '#2b1c16') + line('M150 62L176 28', '#2b1c16', 3) +
    times(3, (i) => line(`M${166 - i * 9} ${20 - i * 2}Q${176} ${12 - i * 7} ${186 + i * 5} ${22 - i * 2}`, '#fbf0d2', 2.2)) + type('MUSIC FROM', 14, 14, 96, 14, '#fbf0d2', 3.6) + type('THE ARAB WORLD', 14, 36, 120, 14, '#fbf0d2', 3.6) + type('HABIBI FUNK', 34, 168, 132, 17, '#fbf0d2', 4.6),
  // The road home goes by way of the dance floor.
  'silk-road': () => rect(0, 0, 200, 200, '#f0785a') + disc(100, 74, 30, '#f7e6c4') + times(5, (i) => line(`M${100 - Math.sqrt(900 - (i * 12 - 24) ** 2)} ${50 + i * 12}L${100 + Math.sqrt(900 - (i * 12 - 24) ** 2)} ${50 + i * 12}`, '#d9a441', 1.6)) + times(5, (i) => oval(100, 74, Math.abs(i * 13 - 26), 30, 'none', 'stroke="#d9a441" stroke-width="1.6"')) + line('M100 44L100 36', '#7a2341', 3) +
    path('M0 128L48 84L74 108L106 78L152 118L174 100L200 122L200 200L0 200Z', '#7a2341') + path('M48 84L60 95L50 100L38 94ZM106 78L120 90L108 98L92 91Z', '#f7e6c4') + line('M100 200C20 178 190 164 118 146C70 134 128 126 112 116', '#f7e6c4', 9) + line('M100 200C20 178 190 164 118 146C70 134 128 126 112 116', '#d9a441', 2, 'stroke-dasharray="6 6"') +
    type('SILK ROAD', 14, 10, 172, 16, '#7a2341', 4.6) + rect(0, 176, 200, 24, '#5a1830') + type('ARMENIAN DIASPORA', 14, 183, 172, 10, '#f7e6c4', 2.8),
  // A pomegranate, cut open. The seeds are all side A.
  hamlet: () => rect(0, 0, 200, 200, '#1f3a63') + times(12, (i) => { const [x, y] = ring(100, 98, 150, i * Math.PI / 6), [a, b] = ring(100, 98, 150, (i + .5) * Math.PI / 6); return path(`M100 98L${x} ${y}L${a} ${b}Z`, '#2a4a7a') }) + disc(100, 100, 52, '#c4263a') + path('M84 52L88 34L96 46L100 30L104 46L112 34L116 52Z', '#c4263a') + disc(100, 100, 41, '#f6dcb4') +
    times(3, (r) => times([6, 11, 16][r], (i) => { const [x, y] = ring(100, 100, 12 + r * 11, i * Math.PI * 2 / [6, 11, 16][r] + r); return disc(x, y, 4, i % 4 ? '#c4263a' : '#8d1228') })) + disc(100, 100, 5, '#1f3a63') + type('ARMENIAN POP MUSIC', 14, 10, 172, 13, '#f6dcb4', 3.2) + type('HAMLET MINASSIAN', 22, 178, 156, 12, '#f6dcb4', 3),
  // Balconies, wires, washing, and one very good speaker.
  bourj: () => rect(0, 0, 200, 200, '#f6b36a') + rect(0, 36, 62, 164, '#d86b4c') + rect(138, 36, 62, 164, '#3f8f8a') + times(3, (r) => rect(8, 50 + r * 46, 40, 26, '#7a2f2a') + rect(4, 74 + r * 46, 54, 5, '#fbeccb') + rect(152, 50 + r * 46, 40, 26, '#1c4b4c') + rect(142, 74 + r * 46, 54, 5, '#fbeccb')) +
    times(5, (i) => line(`M62 ${50 + i * 13}Q100 ${70 + i * 15} 138 ${46 + i * 15}`, '#4a2a2a', 1.5)) + times(4, (i) => path(`M${74 + i * 14} ${98 + (i % 2) * 2}l11 0l-1 20l-9 0Z`, ['#fbeccb', '#c4263a', '#2f5fa8', '#fbeccb'][i])) + at(28, 158, rect(-14, -22, 28, 34, '#26262e', 'rx="3"') + disc(0, 0, 9, '#f6b36a') + disc(0, 0, 4, '#26262e') + disc(0, -15, 4, '#f6b36a')) + times(2, (i) => line(`M${50 + i * 9} ${140 - i * 4}Q${58 + i * 11} 156 ${50 + i * 9} ${172 + i * 4}`, '#26262e', 3)) +
    type('BOURJ HAMMOUD', 14, 8, 172, 12, '#4a2a2a', 3.4) + type('GROOVE', 70, 150, 62, 15, '#4a2a2a', 4) + type('ARA KEKEDJIAN', 66, 180, 122, 11, '#fbeccb', 3),
  // The bottle, not the hair.
  blonde: () => rect(0, 0, 200, 200, '#f2ede2') + rect(0, 122, 200, 78, '#8fc6c9') + times(8, (i) => line(`M${i * 28} 122L${i * 28} 200`, '#f2ede2', 1.6)) + line('M0 160L200 160', '#f2ede2', 1.6) + path('M74 66L126 66Q134 70 134 82L134 158L66 158L66 82Q66 70 74 66Z', '#f6cf4b') + rect(88, 44, 24, 24, '#26262e', 'rx="3"') + rect(82, 38, 36, 9, '#26262e', 'rx="4"') + rect(66, 92, 68, 38, '#fbf6e6') + type('ONE DAY', 73, 98, 54, 9, '#26262e', 2.4) + type('ONLY', 82, 113, 36, 10, '#c4263a', 2.8) + path('M134 150Q170 146 172 170Q150 180 128 158Z', '#f6cf4b', 'opacity=".8"') +
    type('BLONDE', 14, 10, 116, 18, '#26262e', 5) + type('FRANK OCEAN', 44, 178, 112, 12, '#26262e', 3.2),
  // Somebody's fourth coffee.
  ecstatic: () => rect(0, 0, 200, 200, '#e8382c') + times(20, (i) => { const [x, y] = ring(100, 108, 170, i * Math.PI / 10), [a, b] = ring(100, 108, 170, (i + .5) * Math.PI / 10); return path(`M100 108L${x} ${y}L${a} ${b}Z`, '#17131a') }) + disc(100, 108, 50, '#fbe9c4') + path('M76 88L124 88L118 140L82 140Z', '#fff') + path('M76 88L124 88L122 104L78 104Z', '#17131a') + line('M122 98Q142 98 138 112Q134 124 120 122', '#fff', 6) + disc(91, 114, 3, '#17131a') + disc(109, 114, 3, '#17131a') + path('M88 121Q100 138 112 121Z', '#e8382c') +
    times(3, (i) => line(`M${88 + i * 12} 82l-4 -7l8 -5l-5 -8`, '#17131a', 2.6)) + line('M64 92l-7 8l7 8M136 86l8 6', '#17131a', 3) + rect(0, 0, 200, 34, '#17131a') + type('THE ECSTATIC', 14, 9, 172, 16, '#fbe9c4', 4.4) + rect(0, 174, 200, 26, '#17131a') + type('MOS DEF', 60, 180, 80, 13, '#fbe9c4', 3.8),
  // A name tag, with a lot to say.
  'i-am': () => rect(0, 0, 200, 200, '#d9c7a4') + times(12, (i) => line(`M0 ${8 + i * 17}L200 ${2 + i * 17}`, '#cbb78f', 2)) + at(100, 88, rect(-80, -54, 160, 108, '#1c7a5a', 'rx="12"') + rect(-72, -20, 144, 60, '#fdfbf2', 'rx="3"') + type('HELLO', -34, -45, 68, 15, '#fdfbf2', 4) + type('I AM...', -58, -10, 100, 34, '#26262e', 7, { jitter: 3 }), -4) +
    type('THE AUTOBIOGRAPHY', 14, 158, 172, 12, '#26262e', 3) + type('NAS', 14, 178, 44, 14, '#1c7a5a', 4.4) + type('2 LP. 24 YEARS LATE.', 92, 182, 94, 7, '#6a5a3a', 1.6),
  // The kit, and the audience.
  malibu: () => rect(0, 0, 200, 200, '#f7a65a') + disc(100, 84, 34, '#fde9b0') + rect(0, 92, 200, 108, '#176b87') + times(6, (i) => line(wave(-10, 210, 10, (x) => 100 + i * 11 + Math.sin(x / 13 + i * 1.7) * 3), i % 2 ? '#3f9db3' : '#fde9b0', 2, 'opacity=".6"')) + path('M0 168Q70 144 200 160L200 200L0 200Z', '#e9cf9a') +
    disc(100, 144, 22, '#fdfbf2') + disc(100, 144, 18, '#c4392c') + rect(62, 126, 26, 17, '#c4392c', 'rx="3"') + rect(112, 126, 26, 17, '#c4392c', 'rx="3"') + oval(75, 126, 13, 4, '#fdfbf2') + oval(125, 126, 13, 4, '#fdfbf2') + oval(46, 112, 19, 4, '#f2c230') + oval(154, 108, 19, 4, '#f2c230') + line('M46 112L46 168M154 108L154 168', '#26262e', 2) + path('M166 60q8 -9 16 0q8 -9 16 0M20 50q6 -7 12 0q6 -7 12 0', 'none', 'stroke="#26262e" stroke-width="2.4"') +
    type('LIVE FROM MALIBU', 14, 10, 172, 14, '#17405a', 3.8) + type('YUSSEF DAYES', 40, 180, 120, 12, '#17405a', 3.2),
  // The moon that night was a snare.
  tunisia: () => rect(0, 0, 200, 200, '#101c3c') + times(30, (i) => disc((i * 71) % 200, 36 + (i * 37) % 90, .9 + i % 3 * .6, '#f5e6bd')) + disc(100, 84, 42, '#f5e6bd') + disc(100, 84, 42, 'none', 'stroke="#c9962e" stroke-width="5"') + times(8, (i) => { const [x, y] = ring(100, 84, 42, i * Math.PI / 4 + .4); return rect(x - 3, y - 4, 6, 8, '#fff', 'rx="1.5"') }) + disc(112, 78, 13, '#e6d3a0', 'opacity=".7"') +
    line('M36 128L88 88', '#e39a3c', 4) + line('M164 128L112 88', '#e39a3c', 4) + path('M0 200L0 156L22 156L22 144Q34 126 46 144L46 156L74 156L74 136L84 124L94 136L94 156L122 156L122 146Q138 122 154 146L154 156L178 156L178 140L186 130L194 140L194 156L200 156L200 200Z', '#070d1f') + times(7, (i) => path(`M${12 + i * 28} 174l0 -7q4 -6 8 0l0 7Z`, '#f0a63a')) + type('A NIGHT IN TUNISIA', 14, 10, 172, 14, '#f5e6bd', 3.6) + type('ART BLAKEY', 50, 180, 100, 12, '#f5e6bd', 3.4),
  // Plugged in at the heel.
  soul: () => rect(0, 0, 200, 200, '#e87b2f') + times(5, (i) => disc(96, 100, 92 - i * 16, i % 2 ? '#e87b2f' : '#f2a03d')) + at(94, 104, path('M-30 -64Q-6 -80 12 -60Q26 -40 14 -12Q8 4 12 20Q18 56 -8 58Q-32 58 -30 28Q-28 10 -36 -16Q-44 -46 -30 -64Z', '#4a1f2a') + times(5, (i) => line(`M${-34 + i} ${-46 + i * 9}L${15 - i} ${-50 + i * 9}`, '#f2a03d', 3)) + times(3, (i) => line(`M${-24} ${28 + i * 9}L${8} ${26 + i * 9}`, '#f2a03d', 3)), 14) + line('M84 160Q84 184 120 176Q160 166 158 136', '#26262e', 4) + rect(144, 100, 32, 38, '#fdf3dc', 'rx="4"') + rect(150, 120, 16, 18, '#26262e', 'rx="3"') + rect(153, 107, 3, 8, '#26262e') + rect(163, 107, 3, 8, '#26262e') +
    type('POWER OF SOUL', 14, 9, 172, 14, '#4a1f2a', 4.2) + type('IDRIS MUHAMMAD', 14, 182, 132, 11, '#4a1f2a', 3),
  // Four windows on a train that isn't going anywhere.
  heard: () => rect(0, 0, 200, 200, '#3c4a5c') + [['#bfe0d8', '#4f8f6a'], ['#f3b98f', '#8a4f6a'], ['#9fc0e8', '#e9e2cf'], ['#2b2f5a', '#5a6ab0']].map(([sky, land], i) => at(14 + (i % 2) * 90, 38 + (i >> 1) * 68, `<clipPath id="w${i}"><rect width="82" height="60" rx="10"/></clipPath><g clip-path="url(#w${i})">` + rect(0, 0, 82, 60, sky) + [disc(60, 16, 8, '#fbf3d0') + path('M0 60L0 40Q20 26 42 40Q62 52 82 36L82 60Z', land), disc(41, 38, 16, '#fbe3a0') + path('M0 38L82 38L82 60L0 60Z', land), path('M0 60L20 24L34 42L52 14L82 60Z', land) + path('M52 14L60 27L52 24L46 25Z', '#fff'), disc(20, 16, 7, '#f5e6bd') + times(9, (k) => rect(4 + k * 9, 60 - 12 - (k * 7) % 22, 7, 40, land))][i] + '</g>')).join('') +
    type('SCENERIES NOT SONGS', 14, 12, 172, 12, '#fbf3d0', 3) + type('VOLUME ONE', 14, 182, 62, 9, '#9fb3c8', 2.2) + type('LARRY HEARD', 92, 180, 94, 12, '#fbf3d0', 3.2),
  // A folding fan with a groove in it.
  wamono: () => rect(0, 0, 200, 200, '#f3ead8') + times(12, (i) => { const [x, y] = ring(100, 150, 104, Math.PI + i * Math.PI / 12), [a, b] = ring(100, 150, 104, Math.PI + (i + 1) * Math.PI / 12); return path(`M100 150L${x} ${y}L${a} ${b}Z`, i % 2 ? '#d62f3c' : '#b7222f') }) + times(4, (i) => { const r = 58 + i * 12; return line(`M${100 - r} 150A${r} ${r} 0 0 1 ${100 + r} 150`, '#f3ead8', 1.8) }) + path('M62 150A38 38 0 0 1 138 150Z', '#1d2440') + disc(100, 150, 7, '#f2b632') +
    type('A', 28, 98, 14, 18, '#f3ead8', 4) + type('Z', 158, 98, 14, 18, '#f3ead8', 4) + type('WAMONO A TO Z', 14, 10, 172, 15, '#1d2440', 4) + type('JAPANESE FUNK', 26, 164, 148, 13, '#1d2440', 3.4) + type('VOL. II', 78, 184, 44, 9, '#d62f3c', 2.4),
}
export const RECORD_IDS = Object.keys(RARE)

// ------------------------------------------------------------- house stock ---

const PLAIN = {
  // The band's own empty jacket: a moon over the roofs, and nothing else said.
  strut: () => rect(0, 0, 200, 200, '#fad565') + disc(136, 62, 30, '#fff4cf') + path('M0 150L0 122L34 122L34 104L70 104L70 126L104 126L104 96L128 96L128 118L160 118L160 108L200 108L200 200L0 200Z', '#201b30') + times(9, (i) => rect(12 + i * 21, 134 + (i % 3) * 9, 7, 11, '#fad565')) + type('UNION ST', 14, 14, 84, 15, '#201b30', 3.8) + type('STRUT', 14, 38, 84, 22, '#201b30', 5) + type('UNION STREET REGULARS', 14, 180, 172, 9, '#fad565', 2.2),
}
// Ray's three white labels, in his own marker: plain card with a hole through to the label.
for (const [i, note] of ['TAKE 4', 'NO.', 'THE GOOD ONE?'].entries()) {
  PLAIN['white-' + i] = () => rect(0, 0, 200, 200, ['#ece6d6', '#e6e0d2', '#efe9db'][i]) + disc(100, 104, 40, '#26262e') + disc(100, 104, 34, '#fbfaf4') + disc(100, 104, 3.4, '#26262e') + line(`M${74 + i * 4} 92L${122 - i * 5} 90`, '#8f897c', 1.6) +
    type(note, 100 - note.length * 6.4, 22, note.length * 12.8, 20, '#26364a', 4, { jitter: 2.4, seed: 5 + i * 8 }) + type('RAY', 146, 172, 38, 13, '#26364a', 3, { jitter: 1.6 })
}

// ------------------------------------------------ the six, one picture ---

/**
 * UNION ST, THE NIGHT THE POWER WENT OUT: 600×400, cut in six. Each piece is
 * printed in its own two inks; the headlights and the street run through all.
 */
const INKS = [
  ['#2b1522', '#7c3a45', '#f2958f', '#fff0e4'], ['#2a2110', '#7f6420', '#fad565', '#fffbe6'], ['#0d2b2a', '#2f7568', '#a3e7d4', '#f1fff9'],
  ['#0f1f3d', '#345a96', '#8cbeff', '#eef6ff'], ['#231538', '#6a479a', '#d1a7ff', '#f8efff'], ['#331a0c', '#8f4d1c', '#ffb46b', '#fff3e2'],
]

function player(x, y, [dark, , , pale], inner, size = 1) {
  return at(x, y, disc(0, -46, 11, dark) + path('M-15 6Q-17 -34 0 -34Q17 -34 15 6L12 40L-12 40Z', dark) + inner(dark, pale), 0, size)
}

function block(inks) {
  const [dark, mid, ink, pale] = inks
  const house = (x, w, top) => rect(x, top, w, 262 - top, mid) + rect(x - 3, top - 8, w + 6, 10, dark) +
    times(3, (r) => times(Math.floor(w / 26), (c) => rect(x + 9 + c * 26, top + 16 + r * 42, 13, 25, dark, 'rx="6"') + rect(x + 9 + c * 26, top + 41 + r * 42, 13, 3, ink)))
  return rect(0, 0, 600, 400, ink) + disc(312, 62, 40, pale) + times(40, (i) => disc((i * 97) % 600, (i * 31) % 96, 1.1 + (i % 3) * .5, pale)) +
    house(-20, 118, 74) + house(104, 92, 58) + house(202, 104, 88) + house(312, 88, 66) + house(406, 104, 82) + house(516, 110, 60) +
    // A stoop, for the keys.
    path('M232 262L232 214L262 214L262 226L276 226L276 238L290 238L290 250L306 250L306 262Z', dark) + rect(236, 178, 22, 38, pale, 'rx="8"') +
    rect(0, 262, 600, 138, dark) + path('M0 262L600 262L600 270L0 270Z', mid) +
    // The headlights: the only light on the street that night.
    path('M86 246L600 150L600 398L86 262Z', pale, 'opacity=".5"') + path('M86 250L600 214L600 344L86 258Z', pale, 'opacity=".55"') +
    // The wagon, and the bass on its roof rack.
    at(48, 246, path('M-66 12L-64 -14Q-54 -18 -48 -34L18 -34L38 -14L54 -10L56 12Z', dark) + path('M-44 -30L-52 -15L-16 -15L-16 -30ZM-10 -30L-10 -15L30 -15L16 -30Z', ink) + disc(-40, 14, 12, dark) + disc(-40, 14, 5, ink) + disc(34, 14, 12, dark) + disc(34, 14, 5, ink) + disc(53, -2, 5, pale) + rect(-50, -40, 74, 4, dark) + path('M-56 -52Q-66 -66 -44 -66Q-34 -74 -22 -62L34 -57L34 -51L-22 -50Q-34 -38 -44 -48Q-54 -44 -56 -52Z', dark) + times(3, (i) => line(`M-28 ${-59 + i * 2.6}L32 ${-55.6 + i * 1.2}`, pale, .8))) +
    // Keys on the stoop, drums in the yard.
    player(252, 226, inks, () => rect(6, -18, 58, 10, pale) + times(9, (i) => rect(9 + i * 6, -18, 2.6, 6, dark)) + line('M0 -22L22 -16M12 -8L12 34M58 -8L58 34', dark, 5), .9) +
    player(500, 226, inks, () => oval(-32, 6, 21, 8, pale) + rect(-53, 6, 42, 22, mid) + oval(34, 2, 19, 7, pale) + rect(15, 2, 38, 20, mid) + oval(0, 34, 27, 27, pale) + oval(0, 34, 21, 21, dark) + line('M-8 -20L-28 -4M8 -20L32 -8M-46 -22L-24 -28', dark, 4) + oval(54, -30, 22, 4, pale) + line('M54 -30L54 34', dark, 2.6), .95) +
    // The front row: hands on a platter, an organ, a horn, and everybody dancing.
    times(26, (i) => { const x = 8 + i * 23.6, y = 398 - (i * 37) % 22, up = i % 3 === 0; return disc(x, y - 38, 8.4, dark) + path(`M${x - 11} 412L${x - 9} ${y - 22}Q${x} ${y - 32} ${x + 9} ${y - 22}L${x + 11} 412Z`, dark) + (up ? line(`M${x - 8} ${y - 20}L${x - 15} ${y - 48}M${x + 8} ${y - 20}L${x + 16} ${y - 46}`, dark, 5) : '') }) +
    player(98, 306, inks, () => rect(-44, -8, 92, 12, pale) + oval(-20, -10, 21, 6, mid) + oval(24, -10, 21, 6, mid) + line('M-6 -24L-20 -12M6 -24L24 -12', dark, 5) + rect(-38, 4, 80, 40, mid), 1.15) +
    player(300, 302, inks, () => rect(-46, -14, 92, 60, mid, 'rx="4"') + rect(-42, -10, 84, 9, pale) + rect(-42, 4, 84, 9, pale) + times(14, (i) => rect(-40 + i * 6, -10, 2.4, 5, dark) + rect(-40 + i * 6, 4, 2.4, 5, dark)) + line('M-8 -26L-24 -8M8 -26L24 6', dark, 5), 1.15) +
    // The back door, open, and the horn in it.
    rect(478, 222, 66, 118, pale) + rect(470, 214, 82, 8, dark) + player(512, 300, inks, () => path('M8 -40L52 -56L62 -74L70 -40L54 -50L10 -34Z', dark) + rect(24, -52, 4, 12, dark) + rect(31, -54, 4, 12, dark), 1.15)
}

/** One of the six, 0 to 5, as its own jacket: the same picture, its own inks. */
export function pressingArt(index) {
  return block(INKS[index] || INKS[0])
}
const corner = (index) => `${(index % 3) * 200} ${Math.floor(index / 3) * 200} 200 200`

// ---------------------------------------------------------------- finish ---

/** A sleeve's life in a crate: the ring the record wears into it, soft corners, somebody's price. */
function worn(seed, box = '0 0 200 200', price = false) {
  const [x, y] = box.split(' ').map(Number)
  const shake = dither(seed * 97 + 13)
  return `<g transform="translate(${x} ${y})">` + disc(100, 100, 89, 'none', 'stroke="#fff" stroke-width="7" opacity=".07"') + disc(100, 100, 94, 'none', 'stroke="#000" stroke-width="3" opacity=".08"') +
    times(7, () => line(`M${round(100 + shake() * 190)} ${round(shake() > 0 ? 1 : 199)}l${round(shake() * 16)} ${round(shake() * 5)}`, '#fff', 1.4, 'opacity=".35"')) +
    path('M0 0L7 0L0 6ZM200 200L192 200L200 193Z', '#fff', 'opacity=".5"') + rect(.5, .5, 199, 199, 'none', 'stroke="#000" stroke-opacity=".3"') +
    (price ? at(176, 24, disc(0, 0, 13, '#ff7a2f') + type(['$1', '75', '$2'][seed % 3].replace('$', ''), -5, -5, 10, 10, '#fff', 2.4), -12) : '') + '</g>'
}

const hash = (text) => [...text].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 7)
const cache = new Map()

// Walt's dollar-bin finds, still stickered, on the jackets with a corner to spare.
const PRICED = new Set(JACKET_IDS.filter((id) => hash(id) % 4 === 1 && !['roller', 'pickle', 'moss'].includes(id)))
/** A sleeve as an image source. `art` is an id from RECORD_IDS or JACKET_IDS, 'strut', 'white-0' to 'white-2', or 0 to 5 for a pressing. */
export function sleeveArt(art) {
  if (cache.has(art)) return cache.get(art)
  const pressing = Number.isInteger(art)
  const box = pressing ? corner(art) : '0 0 200 200'
  const draw = pressing ? pressingArt(art) : (RARE[art] || JACKETS[art] || PLAIN[art] || JACKETS.quiet)()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="400" height="400">${draw}${worn(pressing ? art * 4 + 2 : hash(art), box, PRICED.has(art))}</svg>`
  const src = 'data:image/svg+xml,' + encodeURIComponent(svg)
  cache.set(art, src)
  return src
}
