import { CAPS, INKS } from './school-core.js'

// A flecked pressure cap. Deterministic scatter keeps a wall identical when
// it is reloaded, replayed on paper, or reprinted on a different machine.
export function spray(ctx, stroke, start = 0) {
  const { ink, cap, points } = stroke
  const width = CAPS[cap]
  ctx.save()
  ctx.fillStyle = ctx.strokeStyle = INKS[ink]
  ctx.lineWidth = width * .76
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  const base = Math.max(0, start - 2)
  ctx.moveTo(points[base], points[base+1])
  for (let i = base; i < points.length; i += 2) ctx.lineTo(points[i], points[i+1])
  ctx.stroke()
  ctx.globalAlpha = .42
  for (let i = start; i < points.length; i += 2) {
    const x = points[i], y = points[i+1]
    let seed = x + y * 983 + i * 19
    const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
    for (let j = 0; j < 18; j++) {
      const a = rand() * 6.283, r = width * (.32 + rand() * .41)
      ctx.fillRect(x + Math.sin(a)*r, y + Math.cos(a)*r, 1.6, 1.6)
    }
    if (cap > 0 && rand() < .026) ctx.fillRect(x, y, 2, width * (.6 + rand()))
  }
  ctx.restore()
}

function line(ctx, points, width, color) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y))
  ctx.stroke()
}

export function drawWall(ctx, lesson, index, piece, guide = false) {
  ctx.save()
  ctx.fillStyle = ['#1c305b', '#164840', '#3d244b'][index]
  ctx.fillRect(0,0,960,480)
  for (let y = 0; y < 480; y += 30) {
    for (let x = (y % 60 ? -42 : 0); x < 960; x += 84) {
      ctx.fillStyle = 'rgba(0,0,0,' + (.04 + .12 * Math.abs(Math.sin(x * 721 + y * 28))) + ')'
      ctx.fillRect(x,y,82,28)
    }
  }
  ctx.fillStyle = '#ffdf69'
  ctx.font = '900 23px monospace'
  ctx.fillText('BK   /   NIGHT SCHOOL     0' + (index+1), 32, 42)
  ctx.fillText(piece ? 'ED. ' + String(piece.issue).padStart(3,'0') : 'OPEN WALL', 775, 42)
  if (guide || !piece) {
    let outline = lesson.path
    if (index === 2) outline = [[260,360],...outline,[700,360]]
    ctx.lineJoin = 'round'
    line(ctx, outline, 44, '#080d2566')
    line(ctx, outline, 20, '#98d9ff5c')
    line(ctx, outline, 3, '#fffbcebb')
    if (!piece) {
      ctx.save()
      ctx.translate(130,325)
      ctx.rotate(-.105)
      ctx.transform(1,0,-.22,1,0,0)
      ctx.font = 'italic 1000 164px sans-serif'
      const title = lesson.names[0]
      ctx.lineWidth = 18
      ctx.strokeStyle = '#101520'
      ctx.strokeText(title, 0, 0, 685)
      ctx.fillStyle = INKS[0]
      ctx.fillText(title, 0, 11, 685)
      ctx.fillStyle = INKS[1]
      ctx.fillText(title, 0, 0, 685)
      ctx.restore()
      line(ctx, [[120,375],[782,304],[697,355],[891,335]], 13, INKS[2])
    }
  }
  if (piece) for (const stroke of piece.strokes) spray(ctx, stroke)
  ctx.fillStyle = '#101729'
  ctx.fillRect(0,404,960,76)
  ctx.fillStyle = '#fff4d0'
  ctx.font = '900 32px sans-serif'
  ctx.fillText(piece ? lesson.names[piece.name] : 'SPRAY HERE', 30,453)
  ctx.font = 'bold 22px monospace'
  ctx.textAlign = 'right'
  ctx.fillText(lesson.title.toUpperCase(), 928,451)
  ctx.restore()
}

// The projection in class uses the same landmarks as the blank wall.
export function drawStudy(ctx, lesson, index, changed) {
  drawWall(ctx, lesson, index, { issue: 1, name: 0, strokes: [] })
  ctx.save()
  ctx.fillStyle = '#101729'
  ctx.fillRect(0, 0, 960, 64)
  ctx.font = 'bold 23px monospace'
  ctx.fillStyle = INKS[4]
  ctx.fillText(['01   STOOP  /  BASS', '02   RAIL  /  INK', '03   HICKS  /  RIVER'][index], 32, 41)
  ctx.fillStyle = INKS[2]
  ctx.fillText(changed ? 'B   REWORK' : 'A   SOURCE', 780, 41)
  ctx.lineJoin = ctx.lineCap = 'round'
  const path = lesson.path
  if (index === 0) {
    if (changed) {
      for (let x = 100; x <= 860; x += 50) line(ctx, [[x,78],[x,374]], 2, '#95a6c155')
      for (let i = 0; i < path.length; i += 2) {
        const [x, y] = path[i]
        const end = path[i+1][0]
        line(ctx, [[x,y],[end,y]], 33, INKS[i % 4 ? 2 : 0])
        line(ctx, [[x,y],[end,y]], 6, INKS[4])
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const [x,y] = path[i * 2]
        ctx.fillStyle = ['#843e31','#ad5538','#dd763d','#ffaf5c'][i]
        ctx.fillRect(x, y, 853-x, 389-y)
      }
      line(ctx, path, 10, INKS[4])
    }
  } else if (index === 1) {
    line(ctx, path.map(([x,y]) => [x+13,y+18]), 58, '#070f27')
    line(ctx, path, 49, INKS[0])
    line(ctx, path.map(([x,y]) => [x-(changed?18:0),y-(changed?21:0)]), 49, INKS[2])
    for (const [x,y] of path) line(ctx, [[x-10,y+11],[x+10,y-11]], 4, INKS[5])
  } else {
    const arc = [[260,360], ...path, [700,360]]
    if (changed) {
      ctx.beginPath()
      ctx.rect(0,64,960,340)
      ctx.clip()
      ctx.translate(480,260)
      ctx.scale(2,2)
      ctx.translate(-480,-190)
    }
    line(ctx, arc, 81, INKS[0])
    line(ctx, arc, 49, INKS[1])
    for (let i=1; i<path.length; i++) {
      const [x,y] = path[i-1], [ex,ey] = path[i]
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(Math.atan2(ey-y,ex-x))
      const length = Math.hypot(ey-y,ex-x)
      line(ctx, Array.from({length:37},(_,j) => [length*j/36,Math.sin(j*Math.PI/6)*8]), 5, '#3d244b')
      ctx.restore()
    }
  }
  ctx.restore()
}
