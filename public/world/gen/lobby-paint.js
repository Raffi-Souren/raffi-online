/**
 * What is painted at the four Deal Clock addresses: a sign on the end wall you
 * drive towards, the board over each door, the number on the canopy, ON AIR and
 * the notes people have stuck to things. One canvas and one material between
 * them, and one mesh for each address, so a street away costs nothing.
 *
 * Every name, word and picture here is made up for these streets.
 */
import * as THREE from 'three'
import { addStreetPower } from '../engine/city-power.js'
import { brownstoneLayout } from './apartment.js'
import { MeshBuilder } from './builder.js'
import { CASES, DOOR, BOOKS, CANOPY, REEL, lobbyFrame } from './lobbies.js'
import { chewEdge, paintSheetOf, paintTools } from './paint-kit.js'

/** Laid out on a 2048 sheet. Phones paint the same one at half size. */
export const SHEET_SIZE = 2048
export const cells = {
  'wall-smith': [0, 0, 1024, 740], 'wall-studio': [1024, 0, 1024, 740],
  'wall-reading': [0, 740, 1024, 740], 'wall-hotel': [1024, 740, 1024, 740],
  'sign-smith': [0, 1480, 1024, 92], 'sign-studio': [1024, 1480, 1024, 92],
  'sign-reading': [0, 1572, 1024, 92], 'sign-hotel': [1024, 1572, 1024, 92],
  valance: [0, 1664, 1024, 64], number: [0, 1728, 340, 128], air: [340, 1728, 400, 102],
  books: [740, 1728, 284, 128], stencil: [0, 1856, 512, 96], vacancy: [512, 1856, 340, 96],
  reel: [1024, 1664, 384, 384],
}
const CREAM = '#f1e5c8', GOLD = '#e0a83c', INK = '#1d2628', BRICK = '#7d4a34'

const cell = (ctx, name, paint) => { const t = paintTools(ctx, cells[name], 'lobby-paint:' + name); paint(t); t.done() }

/** Thirty-odd summers: sun on the top, brick through the paint, mortar in lines. */
function aged(ctx, { w, h, fill, disc, wear, rng }, ground) {
  for (let i = 0; i < 40; i++) { ctx.globalAlpha = rng.range(0.05, 0.2); disc(BRICK, rng.range(0, w), rng.range(-30, h * 0.5), rng.range(20, 120), rng.range(8, 40), rng.range(-0.4, 0.4)) }
  ctx.globalAlpha = 0.2
  for (let y = 0; y < h; y += 26) { fill(INK, 0, y, w, 2); for (let x = (y / 26 % 2) * 31; x < w; x += 62) fill(INK, x, y, 2, 26) }
  ctx.globalAlpha = 0.72; wear(BRICK, 1100, 1.6); wear(ground, 700)
  ctx.globalAlpha = 1
}

/** 300 Smith lists what it has to offer. The third thing is the doorman. */
function smithWall(ctx) {
  cell(ctx, 'wall-smith', (t) => {
    const { w, h, fill, disc, line, poly, say, raised, frame, ring } = t, green = '#1f4a3b', dark = '#143128'
    fill(green, 0, 0, w, h); frame(CREAM, 8, 22); frame(GOLD, 3, 38)
    raised('300 SMITH ST', w / 2, 158, 96, CREAM, dark, { weight: 0.24, nib: 0.55, wide: 1.06, gap: 0.36, fit: 880 }, 8)
    line(GOLD, 6, [[92, 194], [932, 194]])
    // Earl: a cap, a moustache, and very little gets past him.
    disc(dark, 286, 462, 214); disc('#2d6a55', 286, 456, 206); ring(GOLD, 5, 286, 456, 192)
    poly('#7d2a2c', [[128, 640], [166, 566], [286, 536], [406, 566], [444, 640], [420, 664], [152, 664]])
    for (const side of [-1, 1]) { line(GOLD, 7, [[286 + side * 66, 556], [286 + side * 82, 660]]); disc(GOLD, 286 + side * 30, 600, 8); disc(GOLD, 286 + side * 30, 634, 8) }
    poly(CREAM, [[262, 548], [310, 548], [286, 590]])
    disc('#8a5a3a', 286, 470, 92, 98); disc('#7a4d31', 194, 474, 18, 26); disc('#7a4d31', 378, 474, 18, 26)
    disc(INK, 252, 462, 10, 13); disc(INK, 320, 462, 10, 13)
    line('#e9e2d4', 13, [[232, 432], [266, 426]]); line('#e9e2d4', 13, [[306, 426], [340, 432]])
    disc('#7a4d31', 286, 490, 18, 22)
    for (const side of [-1, 1]) { disc('#f3eee2', 286 + side * 32, 522, 38, 17, side * 0.28); disc('#f3eee2', 286 + side * 62, 516, 17, 9, side * -0.5) }
    poly('#7d2a2c', [[178, 398], [394, 398], [418, 322], [374, 286], [286, 274], [198, 286], [154, 322]])
    poly(INK, [[176, 394], [396, 394], [416, 424], [156, 424]]); fill(GOLD, 178, 378, 216, 14)
    say('300', 286, 360, 40, CREAM, { weight: 0.24, nib: 0.4 })
    for (const [i, words] of ['HEAT', 'HOT WATER', 'EARL'].entries()) {
      const y = 330 + i * 116
      disc(GOLD, 556, y - 26, 13); raised(words, 598, y, 60, i === 2 ? GOLD : CREAM, dark, { align: 'left', weight: 0.2, nib: 0.6, fit: 368 }, 6)
    }
    say('ALL INCLUDED', 762, 646, 34, CREAM, { weight: 0.17, gap: 0.5, fit: 360 })
    aged(ctx, t, green)
  })
}

/** Montague Sound: two reels, and the take running between them. */
function studioWall(ctx) {
  cell(ctx, 'wall-studio', (t) => {
    const { w, h, fill, disc, line, say, raised, poly } = t, navy = '#222b43', dark = '#141a2b', coral = '#ec6a4b', sky = '#8fb4c4'
    fill(navy, 0, 0, w, h)
    for (let i = 0; i < 9; i++) { ctx.globalAlpha = 0.5 - i * 0.05; line(i % 2 ? coral : sky, 3, [[0, 40 + i * 11], [w, 40 + i * 11]]) }
    ctx.globalAlpha = 1
    // In two halves: a T and an A stand apart unless somebody pushes them together.
    raised('MONT', 512, 250, 124, CREAM, dark, { align: 'right', weight: 0.23, nib: 0.6, gap: 0.3, fit: 452 }, 9)
    raised('AGUE', 512, 250, 124, CREAM, dark, { align: 'left', weight: 0.23, nib: 0.6, gap: 0.3, fit: 452 }, 9)
    for (const [cx, color, turn] of [[206, coral, 0.3], [818, CREAM, 1.1]]) {
      disc(dark, cx + 8, 480, 172); disc(color, cx, 472, 168); disc('#5b3a27', cx, 472, 146); disc('#6d472f', cx, 472, 104); disc(color, cx, 472, 62)
      for (let i = 0; i < 3; i++) { const a = turn + i * Math.PI * 2 / 3; poly(color, [[cx, 472], [cx + Math.cos(a - 0.2) * 166, 472 + Math.sin(a - 0.2) * 166], [cx + Math.cos(a + 0.2) * 166, 472 + Math.sin(a + 0.2) * 166]]) }
      disc(navy, cx, 472, 24); disc(color, cx, 472, 9)
    }
    // Eight bars, on the tape.
    const wave = []
    for (let i = 0; i <= 92; i++) { const u = i / 92, loud = Math.sin(u * Math.PI); wave.push([380 + u * 264, 424 - Math.sin(i * 0.78) * Math.cos(i * 0.21) * 88 * loud]) }
    line(dark, 15, wave.map(([x, y]) => [x + 5, y + 6])); line(GOLD, 10, wave)
    raised('SOUND', w / 2, 626, 70, CREAM, dark, { weight: 0.23, nib: 0.55, gap: 0.4, fit: 262 }, 6)
    fill(coral, 0, 664, w, 50); say('RECORDING DAY AND NIGHT · RING ONCE, QUIETLY', w / 2, 701, 27, navy, { weight: 0.2, nib: 0.5, fit: 900 })
    aged(ctx, t, navy)
  })
}

/** The Court St Reading Room: open a book, and there is the street. */
function readingWall(ctx) {
  cell(ctx, 'wall-reading', (t) => {
    const { w, h, fill, disc, line, say, raised, poly, curve } = t, paper = '#ecdcb4', ox = '#7c2a26', teal = '#2f6f6a', night = '#24405a'
    fill(paper, 0, 0, w, h)
    raised('Court St Reading Room', w / 2, 116, 70, ox, '#d6bd84', { slant: 0.14, weight: 0.17, nib: 0.85, gap: 0.42, fit: 930 }, 5)
    line(ox, 5, [[96, 150], [928, 142]])
    // Night over the page: a moon, and one lamp still on in every house.
    ctx.save(); ctx.beginPath(); ctx.ellipse(w / 2, 520, 372, 330, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.clip()
    fill(night, 0, 160, w, 400)
    for (let i = 0; i < 34; i++) disc('#f3e6bd', t.rng.range(150, 870), t.rng.range(196, 380), t.rng.range(1.5, 4))
    disc('#f6e7b4', 694, 288, 44); disc(night, 714, 276, 38)
    const colors = ['#b5563c', '#8d3f31', '#c48a4a', '#6f3a35', '#a9663f', '#94503a']
    for (let i = 0; i < 9; i++) {
      const x = 176 + i * 76, tall = 128 + (i * 37 % 5) * 17, top = 520 - tall, color = colors[i % 6]
      fill(color, x, top, 74, tall + 10); fill('#e6cf9c', x - 3, top - 9, 80, 11)
      for (let a = 0; a < 2; a++) for (let b = 0; b < Math.floor(tall / 44); b++) fill((i * 5 + a * 3 + b * 7) % 9 === 0 || (a === 1 && b === 1) ? GOLD : '#2a2f3c', x + 13 + a * 30, top + 14 + b * 42, 17, 26)
      poly('#d8bf8a', [[x + 44, 526], [x + 70, 526], [x + 66, 500], [x + 48, 500]])
    }
    ctx.restore()
    // The pages the street stands on.
    for (const side of [-1, 1]) {
      const at = x => w / 2 + side * x
      ctx.fillStyle = '#c9ad74'; ctx.beginPath(); ctx.moveTo(at(0), 640); ctx.bezierCurveTo(at(120), 566, at(300), 570, at(446), 612); ctx.lineTo(at(446), 566); ctx.bezierCurveTo(at(300), 512, at(120), 500, at(0), 566); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#fbf3da'; ctx.beginPath(); ctx.moveTo(at(0), 618); ctx.bezierCurveTo(at(120), 544, at(300), 548, at(436), 590); ctx.lineTo(at(420), 506); ctx.bezierCurveTo(at(290), 470, at(120), 462, at(0), 526); ctx.closePath(); ctx.fill()
      for (let i = 0; i < 4; i++) curve('#b9a47a', 4, [[at(40), 566 - i * 15 + 20], [at(150), 512 - i * 13 + 20], [at(290), 512 - i * 12 + 20], [at(396), 536 - i * 11 + 20]])
    }
    line(ox, 6, [[w / 2, 524], [w / 2, 640]])
    fill(teal, 0, 668, w, 46); say('SIT DOWN. NOBODY WILL ASK HOW LONG.', w / 2, 703, 29, CREAM, { weight: 0.19, nib: 0.5, fit: 860 })
    aged(ctx, t, paper)
  })
}

/** The hotel: a moon with a key on it. */
function hotelWall(ctx) {
  cell(ctx, 'wall-hotel', (t) => {
    const { w, h, fill, disc, ring, line, say, raised, frame } = t, red = '#6d1f27', dark = '#421119'
    fill(red, 0, 0, w, h); frame(GOLD, 6, 24); frame(CREAM, 2, 38)
    for (let i = 0; i < 30; i++) disc(CREAM, t.rng.range(60, 964), t.rng.range(60, 520), t.rng.range(1.5, 4.5))
    // The moon, and the key hung on the end of it.
    disc(dark, 214, 306, 146); disc('#f6e4b0', 206, 296, 144); disc(red, 266, 258, 124)
    line(CREAM, 5, [[262, 424], [262, 478]])
    raised('ATLANTIC AVE', 664, 214, 74, CREAM, dark, { weight: 0.22, nib: 0.6, gap: 0.34, fit: 580 }, 7)
    raised('HOTEL', 664, 424, 156, GOLD, dark, { weight: 0.25, nib: 0.5, gap: 0.34, fit: 580 }, 11)
    ring(GOLD, 17, 262, 516, 32); line(GOLD, 17, [[262, 550], [262, 664]]); line(GOLD, 14, [[262, 634], [298, 634]]); line(GOLD, 14, [[262, 660], [290, 660]])
    // Its tag is the only room number anybody remembers.
    ctx.save(); ctx.translate(360, 548); ctx.rotate(0.16); fill(CREAM, -44, -34, 92, 68); disc(red, -30, 0, 7); say('7', 14, 24, 46, red, { weight: 0.24, nib: 0.5 }); ctx.restore()
    line(CREAM, 4, [[292, 528], [326, 544]])
    raised('A KEY FOR EVERY ROOM', 690, 548, 40, CREAM, dark, { weight: 0.19, fit: 500 }, 4)
    raised('A RADIO IN MOST', 690, 620, 40, CREAM, dark, { weight: 0.19, fit: 400 }, 4)
    aged(ctx, t, red)
  })
}

function paintBoards(ctx) {
  cell(ctx, 'sign-smith', ({ w, h, fill, frame, raised, disc }) => {
    fill('#1f4438', 0, 0, w, h); frame(GOLD, 3, 8)
    raised('300 SMITH ST', w / 2, 68, 46, GOLD, '#10271f', { weight: 0.21, nib: 0.6, wide: 1.2, gap: 0.55, fit: 620 }, 4)
    for (const x of [112, w - 112]) { disc(GOLD, x, 46, 13); disc('#1f4438', x, 46, 6) }
  })
  cell(ctx, 'sign-studio', ({ w, h, fill, say, raised, line }) => {
    fill('#1c2028', 0, 0, w, h)
    raised('MONTAGUE SOUND', w / 2, 70, 50, CREAM, '#d8573c', { weight: 0.22, nib: 0.55, gap: 0.45, fit: 640 }, 5)
    for (const side of [-1, 1]) for (let i = 0; i < 8; i++) { const x = w / 2 + side * (366 + i * 14), tall = 6 + 26 * Math.abs(Math.sin(i * 1.7 + 0.6)); line('#d8573c', 6, [[x, 46 - tall], [x, 46 + tall]]) }
    say('·', 60, 60, 40, CREAM)
  })
  cell(ctx, 'sign-reading', ({ w, h, fill, raised, frame, poly }) => {
    fill('#33241a', 0, 0, w, h); frame('#a8823c', 3, 9)
    raised('COURT ST READING ROOM', w / 2, 66, 42, '#ecdcb4', '#160e09', { weight: 0.19, nib: 0.7, wide: 1.12, gap: 0.46, fit: 760 }, 4)
    for (const x of [84, w - 84]) { poly('#ecdcb4', [[x - 28, 32], [x, 40], [x, 66], [x - 28, 58]]); poly('#d6bd84', [[x + 28, 32], [x, 40], [x, 66], [x + 28, 58]]) }
  })
  cell(ctx, 'sign-hotel', ({ w, h, fill, frame, raised, disc }) => {
    fill('#641c25', 0, 0, w, h); frame(GOLD, 4, 8)
    raised('ATLANTIC AVE HOTEL', w / 2, 67, 44, CREAM, '#350d13', { weight: 0.21, nib: 0.6, wide: 1.14, gap: 0.46, fit: 740 }, 4)
    for (const x of [86, w - 86]) { disc('#f6e4b0', x, 46, 21); disc('#641c25', x + 9, 41, 18) }
  })
  cell(ctx, 'valance', ({ w, h, fill, say, line }) => {
    fill('#1f4a3b', 0, 0, w, h); line(GOLD, 3, [[0, 8], [w, 8]])
    say('300 SMITH ST', w / 2, 53, 34, CREAM, { weight: 0.2, nib: 0.5, wide: 1.3, gap: 0.72, fit: 620 })
  })
  cell(ctx, 'number', ({ w, raised }) => raised('300', w / 2, 108, 88, GOLD, '#10271f', { weight: 0.24, nib: 0.5, gap: 0.34 }, 6))
  cell(ctx, 'air', ({ w, say }) => say('ON AIR', w / 2, 82, 64, '#fff1df', { weight: 0.23, nib: 0.35, gap: 0.36, fit: 370 }))
  cell(ctx, 'books', ({ w, h, fill, say }) => {
    fill(CREAM, 0, 0, w, h)
    say('TAKE ONE', w / 2, 54, 32, '#7c2a26', { weight: 0.2, fit: 250 }); say('LEAVE ONE', w / 2, 106, 32, '#2f6f6a', { weight: 0.2, fit: 250 })
  })
  cell(ctx, 'stencil', ({ w, say, wear }) => { say('FRAGILE · HEAVY · LOUD', w / 2, 66, 40, '#d9dde2', { weight: 0.2, nib: 0.2, fit: 490 }); wear('#2d323b', 260) })
  cell(ctx, 'vacancy', ({ w, h, fill, frame, say }) => { fill('#1d1a1c', 0, 0, w, h); frame('#5a1a24', 4, 6); say('VACANCY', w / 2, 68, 42, '#ff8a6b', { weight: 0.2, nib: 0.2, fit: 300 }) })
  // Both faces of the reel over the studio's marquee. Empty past its rim.
  cell(ctx, 'reel', ({ w, disc, poly, ring }) => {
    const c = w / 2
    disc('#ec6a4b', c, c, 188); disc('#4a2f20', c, c, 162); disc('#5e3c29', c, c, 118); disc('#ec6a4b', c, c, 70)
    for (let i = 0; i < 3; i++) { const a = 0.5 + i * Math.PI * 2 / 3; poly('#ec6a4b', [[c, c], [c + Math.cos(a - 0.2) * 184, c + Math.sin(a - 0.2) * 184], [c + Math.cos(a + 0.2) * 184, c + Math.sin(a + 0.2) * 184]]) }
    disc('#1c2028', c, c, 26); disc(CREAM, c, c, 10); ring(CREAM, 6, c, c, 183)
  })
}

export function paintSheet(ctx) {
  ctx.clearRect(0, 0, SHEET_SIZE, SHEET_SIZE)
  smithWall(ctx); studioWall(ctx); readingWall(ctx); hotelWall(ctx); paintBoards(ctx)
  for (const name of ['wall-smith', 'wall-studio', 'wall-reading', 'wall-hotel']) chewEdge(ctx, cells[name], 'lobby-paint:edge:' + name, 9)
}

// ---------------------------------------------------------------- the mesh ---

const { rect, sheet } = paintSheetOf(cells, SHEET_SIZE)

/** Where everything painted hangs at one address, in the street's own metres. */
export function signGeometry(landmark, lighting) {
  const { rows, lobby } = landmark.frontage, b = new MeshBuilder(lighting, sheet)
  const house = rows.find(({ shops }) => shops), name = house.shops[0], { yaw, place } = lobbyFrame(house)
  const hang = (key, u, y, v, w, h, turn = 0, color = '#ffffff') => b.billboard({ ...place(u, y, v), w, h, ry: yaw + turn, rect: rect(key), color })
  // Facing along the street: +1 is the house's right.
  const along = side => -side * Math.PI / 2
  hang('sign-' + name, 0, 3.62, 0.125, 6.46, 0.58)
  if (name === 'smith') {
    const { half, out, spring, drop } = CANOPY
    for (const side of [-1, 1]) hang('valance', DOOR + side * (half + 0.022), spring - drop / 2, out / 2, out, drop - 0.02, along(side))
    hang('number', DOOR, spring + 0.17, out + 0.012, 0.94, 0.354)
    hang('valance', DOOR, spring - drop / 2, out + 0.022, half * 2, drop - 0.02)
  }
  if (name === 'studio') {
    hang('air', DOOR, 2.79, 0.25, 0.84, 0.214)
    for (const side of [-1, 1]) hang('reel', REEL.u + side * 0.075, REEL.y, REEL.v, REEL.r * 2, REEL.r * 2, along(side))
    for (const { u, y, v, w } of CASES) hang('stencil', u, y, v, w - 0.14, (w - 0.14) * 0.1875)
  }
  if (name === 'reading') hang('books', BOOKS.u, BOOKS.y, BOOKS.v, 0.36, 0.162)
  if (name === 'hotel') hang('vacancy', -2.2, 2.36, -0.2, 0.72, 0.203)
  // The sign on the end wall, big enough to read from the last corner.
  const row = rows[lobby.wall], { bay, width, depth, yaw: turned } = brownstoneLayout(row)
  const w = Math.min(9.2, row.depth - 0.7), h = w * cells['wall-' + name][3] / cells['wall-' + name][2]
  b.billboard({ ...bay(row.count - 1).point(width / 2 + 0.025, 2.9 + h / 2, 0), w, h, ry: turned + along(1), rect: rect('wall-' + name), color: '#ffffff' })
  if (w > depth) throw new RangeError(`${landmark.id}: the wall sign is wider than its wall`)
  return b.build()
}

/** One canvas and one material for the four, lit like any other wall and dark when the street is. */
export function buildLobbySigns(landmarks, lighting, { small = false } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = small ? SHEET_SIZE / 2 : SHEET_SIZE
  const ctx = canvas.getContext('2d')
  if (small) ctx.scale(0.5, 0.5)
  paintSheet(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, roughness: 0.9, name: 'world:lobby-paint' })
  addStreetPower(material)
  const group = new THREE.Group()
  group.name = 'lobby-paint'
  for (const landmark of landmarks) {
    const mesh = new THREE.Mesh(signGeometry(landmark, lighting), material)
    mesh.name = 'lobby-paint:' + landmark.id
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return { group, dispose() { group.removeFromParent(); for (const { geometry } of group.children) geometry.dispose(); material.dispose(); map.dispose() } }
}
