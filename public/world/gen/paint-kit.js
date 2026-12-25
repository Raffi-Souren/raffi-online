/**
 * Painted things share one way of working: a cell on a sheet, a brush, and a
 * few summers of weather. Used by the signs on Bedford (odettes-paint.js) and at
 * the four Deal Clock addresses (lobby-paint.js).
 */
import { makeRng } from '../engine/state.js'
import { brush } from './brush.js'

export const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')

/** Everything drawn stays inside its own cell, measured from the cell's corner. */
export function paintTools(ctx, [x, y, w, h], seed) {
  const rng = makeRng(seed)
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

/** Paint stops where the brush did: chew the edge of a cell, up to `reach` pixels in. */
export function chewEdge(ctx, [x, y, w, h], seed, reach) {
  const rng = makeRng(seed)
  ctx.save(); ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 420; i++) {
    const deep = rng.range(1, reach), along = rng.range(6, 60)
    if (i % 4 < 2) ctx.fillRect(x + rng.range(0, w), y + (i % 2 ? 0 : h - deep), along, deep)
    else ctx.fillRect(x + (i % 2 ? 0 : w - deep), y + rng.range(0, h), deep, along)
  }
  ctx.restore()
}

const INSET = 2
/** What a MeshBuilder needs to hang part of a cell: `rect(name, a, b, c, d)` is in fractions from its bottom left. */
export function paintSheetOf(cells, size) {
  function rect(name, a = 0, b = 0, c = 1, d = 1) {
    const [x, y, w, h] = cells[name], L = x + INSET, B = y + h - INSET, W = w - INSET * 2, H = h - INSET * 2
    return { u0: (L + a * W) / size, u1: (L + c * W) / size, v0: 1 - (B - b * H) / size, v1: 1 - (B - d * H) / size }
  }
  return { rect, sheet: { uv: name => rect(name), uvAt: (r, u, v, su = 1, sv = 1) => [r.u0 + (r.u1 - r.u0) * u * su, r.v0 + (r.v1 - r.v0) * v * sv] } }
}
