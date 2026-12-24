/**
 * A signpainter's alphabet, drawn as brush strokes. Fonts differ on every phone,
 * so lettering that is meant to look painted is painted: each letter is a few
 * strokes on a small grid, and the brush is held at one angle.
 *
 * A stroke is a run of x,y digits. Capitals stand on y 6 with their tops at 0;
 * small letters start at 2 and hang to 8. `~` bends through its middle points.
 */
const CAPS = {
  A: ['063066', '1454'], B: ['0006', '~00404303', '~03535606'], C: ['~514000064655'], D: ['0006', '~00606606'],
  E: ['50000656', '0343'], F: ['500006', '0343'], G: ['~514000065654', '5434'], H: ['0006', '5056', '0353'], I: ['1016'], J: ['4044', '~44460604'],
  K: ['0006', '500356'], L: ['000656'], M: ['0600336066'], N: ['06005650'], O: ['~300006666030'], P: ['0006', '~00505303'], Q: ['~300006666030', '4467'],
  R: ['0006', '~00505303', '2356'], S: ['~5140000353561605'], T: ['0060', '3036'], U: ['0003', '~03065653', '5350'], V: ['003660'], W: ['0016335660'],
  X: ['0056', '5006'], Y: ['003360', '3336'], Z: ['00500656'], '&': ['~56120030411404160654'],
  0: ['~200006464020'], 1: ['0110', '1016'], 2: ['~0100505306', '0656'], 3: ['~0100505323', '~2353561605'], 4: ['400454', '4046'], 5: ['500003', '~0353561605'],
  6: ['~410003064644', '~44420204'], 7: ['005016'], 8: ['~200003434020', '~230306464323'], 9: ['~4303004043', '4346'],
}
const SMALL = {
  a: ['~220206464222', '4246'], b: ['0006', '~220206464222'], c: ['~433202062645'], d: ['~220206464222', '4046'], e: ['0444', '~4442020646'],
  f: ['~40101316', '0232'], g: ['~220206464222', '~42490908'], h: ['0006', '~04024244', '4446'], i: ['0206', '0000'], j: ['~22290908', '2020'], k: ['0006', '420446'],
  l: ['0006'], m: ['0206', '~04023234', '3436', '~34326264', '6466'], n: ['0206', '~04024244', '4446'], o: ['~220206464222'], p: ['0208', '~220206464222'], q: ['~220206464222', '4248'],
  r: ['0206', '~04023243'], s: ['~4322020444463605'], t: ['~10151636', '0232'], u: ['~0205064644', '4246'], v: ['022642'], w: ['0216345662'], x: ['0246', '4206'], y: ['~0205064644', '~42490908'], z: ['02420646'],
  '.': ['0606'], ',': ['1607'], '·': ['0303'], '’': ['1001'], '-': ['0333'], '!': ['0004', '0606'], '?': ['~0100404323', '2324', '2626'], '/': ['4006'], ':': ['0303', '0606'], $: ['~5140000353561605', '3036'], '¢': ['~433202062645', '2127'],
}
const GLYPHS = { ...CAPS, ...SMALL }
const RISE = 6

function trace(stroke) {
  const bent = stroke[0] === '~', digits = bent ? stroke.slice(1) : stroke, points = []
  for (let i = 0; i < digits.length; i += 2) points.push([+digits[i], +digits[i + 1]])
  if (!bent || points.length < 3) return points
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const out = [points[0]]
  let from = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const turn = points[i], to = i === points.length - 2 ? points[i + 1] : mid(turn, points[i + 1])
    for (let s = 1; s <= 7; s++) {
      const t = s / 7, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t
      out.push([a * from[0] + b * turn[0] + c * to[0], a * from[1] + b * turn[1] + c * to[1]])
    }
    from = to
  }
  return out
}
const letters = Object.fromEntries(Object.entries(GLYPHS).map(([key, strokes]) => {
  const lines = strokes.map(trace)
  return [key, { lines, wide: Math.max(...lines.flat().map(([x]) => x)) }]
}))

/** How wide a line will be, in the same units as `size`, the height of a capital. */
export function brushWidth(words, size, { wide = 1, gap = 0.3 } = {}) {
  const unit = size / RISE
  let x = 0
  for (const letter of words) x += letter === ' ' ? 3.1 * unit * wide : (letters[letter]?.wide ?? 0) * unit * wide + gap * size
  return Math.max(0, x - gap * size)
}

/**
 * Paint a line. `y` is where the letters stand. `weight` is the width of the
 * brush against the height; `nib` 0 is a round brush, 1 a flat one held at a
 * signpainter's angle. `fit` narrows a line that would run past it.
 */
export function brush(ctx, words, x, y, size, color, { weight = 0.17, nib = 0.7, slant = 0, wide = 1, gap = 0.3, align = 'center', fit = 0, arch = 0 } = {}) {
  let across = brushWidth(words, size, { wide, gap })
  if (fit && across > fit) { const k = fit / across; wide *= k; gap *= k; across = fit }
  const unit = size / RISE, start = x - (align === 'center' ? across / 2 : align === 'right' ? across : 0)
  const thick = weight * size, flat = thick * nib / 2, nx = Math.cos(-0.62) * flat, ny = Math.sin(-0.62) * flat
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(0.8, thick * (1 - nib * 0.62))
  let pen = start
  for (const letter of words) {
    if (letter === ' ') { pen += 3.1 * unit * wide; continue }
    const glyph = letters[letter]
    if (!glyph) continue
    // An arched line lifts in the middle, letter by letter.
    const t = across ? (pen - start) / across * 2 - 1 : 0, lift = arch * size * (1 - t * t)
    const at = ([u, v]) => { const up = (RISE - v) * unit; return [pen + u * unit * wide + up * slant, y - up - lift] }
    for (const line of glyph.lines) {
      const points = line.map(at)
      ctx.beginPath()
      points.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py))
      if (points.every(p => p[0] === points[0][0] && p[1] === points[0][1])) ctx.lineTo(points[0][0] + 0.01, points[0][1])
      ctx.stroke()
      if (!nib) continue
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i]
        ctx.beginPath()
        ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx + nx, by + ny); ctx.lineTo(bx - nx, by - ny); ctx.lineTo(ax - nx, ay - ny)
        ctx.closePath(); ctx.fill(); ctx.stroke()
      }
    }
    pen += glyph.wide * unit * wide + gap * size
  }
  return across
}
