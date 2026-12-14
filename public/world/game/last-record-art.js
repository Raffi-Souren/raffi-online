/** Tess's board in canvas: her poster, the rematch card, your flyer and the paint on it. No DOM of its own. */
import { drawPrintArt } from './print-art.js'
import { TESS_CRATE, TAG_CANS, recordById, seconds } from './last-record-core.js'

export const PAPER = { x: 66, y: 52, w: 468, h: 610 }
const CAP_SIZE = [.03, .07, .15]
const INK = '#1b2027', ORANGE = '#e8692f', CREAM = '#f2e6c8'
const HAND = 'italic 900 38px "Marker Felt", "Comic Sans MS", cursive'

export function recordLine(flyer) {
  const record = recordById(flyer.record)
  return record ? `THE LAST COPY: ${record.title.toUpperCase()} — ${record.artist.toUpperCase()}` : 'RACED FOR THE TIME. TESS IS OUT OF RECORDS.'
}

export function victoryDesign(flyer) {
  return { format: 'poster', motif: 'sound-system', palette: 'night-shift', title: 'BEAT TESS', victory: { time: flyer.time, rival: flyer.rival, splits: flyer.splits, rivalSplits: flyer.rivalSplits, best: flyer.best, recordLine: recordLine(flyer) } }
}

/** Paints a spray-can stamp, as on the room's tag wall: droplets around a denser core. */
export function paintNozzle(stamp, color, random = Math.random) {
  stamp.width = stamp.height = 128
  const c = stamp.getContext('2d')
  const cloud = c.createRadialGradient(64, 64, 2, 64, 64, 48)
  cloud.addColorStop(0, color + 'a0'); cloud.addColorStop(.6, color + '53'); cloud.addColorStop(1, color + '00')
  c.fillStyle = cloud; c.fillRect(0, 0, 128, 128); c.fillStyle = color
  for (let i = 0; i < 520; i++) {
    const a = random() * 2 * Math.PI, r = random() * 62, d = .8 + random() * 2.4
    c.globalAlpha = .88 - r / 89
    c.fillRect(64 + r * Math.cos(a), 64 + r * Math.sin(a), d, d)
  }
  return stamp
}

/** Sprays one segment of a stroke into a paper rectangle. The canvas has no transform in place. */
export function sprayStroke(c, rect, stroke, index, nozzle) {
  const p = stroke.p, i = index * 2
  const x1 = rect.x + p[i] / 1000 * rect.w, y1 = rect.y + p[i + 1] / 1000 * rect.h
  const x0 = index ? rect.x + p[i - 2] / 1000 * rect.w : x1, y0 = index ? rect.y + p[i - 1] / 1000 * rect.h : y1
  const size = CAP_SIZE[stroke.s] * Math.min(rect.w, rect.h) * 2
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (size * .085)))
  const tip = nozzle(TAG_CANS[stroke.c])
  c.save(); c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip()
  for (let k = 1; k <= steps; k++) {
    const angle = index * 2.4 + k * 1.73, a = Math.cos(angle), b = Math.sin(angle)
    c.setTransform(a, b, -b, a, x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps)
    c.drawImage(tip, -size / 2, -size / 2, size, size)
  }
  c.restore()
}

export function drawTags(c, rect, tags, nozzle) {
  for (const stroke of tags) for (let i = 0; i < stroke.p.length / 2; i++) sprayStroke(c, rect, stroke, i, nozzle)
}

function wrap(c, text, x, y, width, line) {
  let row = ''
  for (const word of text.split(/\s+/)) {
    if (row && c.measureText(row + ' ' + word).width > width) { c.fillText(row, x, y); row = word; y += line } else row += (row ? ' ' : '') + word
  }
  if (row) c.fillText(row, x, y)
  return y + line
}

/** Tess's own poster: what she has, and what you already took from her. */
function drawTessPoster(c, memory) {
  c.fillStyle = '#2a1d16'; c.fillRect(0, 0, 600, 720)
  c.fillStyle = INK; c.fillRect(PAPER.x, PAPER.y, PAPER.w, PAPER.h)
  c.save(); c.translate(PAPER.x, PAPER.y)
  c.fillStyle = ORANGE; c.beginPath(); c.arc(380, 150, 120, 0, Math.PI * 2); c.fill()
  c.strokeStyle = INK; c.lineWidth = 4; for (const r of [36, 64, 92]) { c.beginPath(); c.arc(380, 150, r, 0, Math.PI * 2); c.stroke() }
  c.fillStyle = CREAM; c.font = 'bold 12px sans-serif'; c.fillText('BADCO  /  WATERFRONT SPRINT  /  TONIGHT', 28, 40)
  c.font = '900 58px sans-serif'; c.fillText('RACE FOR', 26, 130); c.fillText('THE LAST', 26, 190); c.fillText('RECORD', 26, 250)
  c.font = 'bold 17px sans-serif'; c.fillText('TESS HAS THE LAST COPY OF:', 28, 300)
  let y = 336
  for (const record of TESS_CRATE) {
    const gone = !memory.crate.includes(record.id)
    c.fillStyle = gone ? '#8d877a' : CREAM; c.font = '900 19px sans-serif'
    c.fillText(record.title.toUpperCase(), 28, y, 300); c.font = '14px sans-serif'; c.fillText(record.artist, 28, y + 19)
    if (gone) { c.fillStyle = ORANGE; c.fillRect(24, y - 7, Math.min(300, c.measureText(record.title.toUpperCase()).width + 40), 4); c.font = '900 15px sans-serif'; c.fillText('YOURS', 340, y) }
    y += 54
  }
  c.fillStyle = ORANGE; c.fillRect(26, 512, 416, 46)
  c.fillStyle = INK; c.font = '900 21px sans-serif'; c.fillText(memory.crate.length ? 'STEP UP TO THE CABINET  →' : 'SHE’S OUT. RACE HER FOR THE TIME  →', 40, 543, 390)
  c.fillStyle = CREAM; c.font = '12px sans-serif'; c.fillText('PIER · BRIDGE · OLD FULTON · THE SHOP CORNER. ABOUT 32 SECONDS.', 28, 590, 410)
  c.restore()
}

/** A loss leaves an index card pinned over the poster, in Tess's hand. */
function drawRematchCard(c, rematch) {
  c.save(); c.translate(300, 470); c.rotate(-.07)
  c.fillStyle = '#0005'; c.fillRect(-176, -96, 360, 210)
  c.fillStyle = CREAM; c.fillRect(-182, -104, 360, 210)
  c.fillStyle = '#c8bba0'; for (let y = -50; y < 100; y += 26) c.fillRect(-170, y, 336, 1.5)
  c.fillStyle = ORANGE; c.beginPath(); c.arc(0, -96, 9, 0, Math.PI * 2); c.fill()
  c.fillStyle = INK; c.font = HAND; c.fillText('Rematch?', -160, -52)
  c.font = HAND.replace('900 38px', '22px')
  const y = wrap(c, rematch.verdict, -160, -16, 320, 26)
  c.font = HAND.replace('900 38px', '18px')
  c.fillText(`You ${seconds(rematch.time)} · me ${seconds(rematch.rival)}. Same cabinet.  — T.`, -160, Math.min(y + 4, 92), 320)
  c.restore()
}

/** The whole board: your pulled flyer and its paint once you won, otherwise Tess's poster and any card. */
export function drawBoardArt(c, memory, nozzle) {
  if (memory.hung) {
    drawPrintArt(c, victoryDesign(memory.hung), memory.hung.layers)
    drawTags(c, PAPER, memory.hung.tags, nozzle)
    return 'flyer'
  }
  drawTessPoster(c, memory)
  if (memory.rematch) drawRematchCard(c, memory.rematch)
  return memory.rematch ? 'rematch' : 'poster'
}
