import { PIER_COLUMN, SHOP_COLUMNS, TILE } from "@/lib/crate-run-engine"
import { DIG_COLORS as C } from "@/lib/crate-run-palette"

const span = 188
const stone = C.bridge
const light = "#fbb79b"
const shade = "#151935"

/** A second bank of buildings across the East River, behind the bridge and its moving traffic. */
export function drawPier(ctx: CanvasRenderingContext2D, camera: number, time: number, viewW: number) {
  const left = PIER_COLUMN * TILE - camera
  const right = SHOP_COLUMNS.start * TILE - camera
  if (left >= viewW || right <= 0) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, 0, right - left, 128)
  ctx.clip()
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  const haze = ctx.createLinearGradient(0, 22, 0, 103)
  haze.addColorStop(0, "rgba(78,46,97,0)")
  haze.addColorStop(0.8, C.pierHaze)
  haze.addColorStop(1, C.pierHaze)
  ctx.fillStyle = haze
  ctx.fillRect(0, 22, viewW, 82)

  // The skyline drifts more slowly than the towers. Keep every edge on the pixel grid.
  const drift = Math.round(left * 0.12)
  for (let i = 0; i < 34; i++) {
    const x = drift + i * 12
    if (x < -12 || x > viewW) continue
    const y = 54 + (i * 31 + i * i) % 34
    box(x, y, 12, 101 - y, C.skyline)
    box(x + 2, y - 2, 7, 2, C.skyline)
    if (i % 6 === 2) box(x + 5, y - 13, 1, 12, C.skyline)
    for (let j = 0; j < 7 && y + j * 4 < 95; j++) {
      box(x + 1 + 3 * ((i + j) % 3), y + 3 + j * 4, 2, 1, j % 3 ? C.windowLit : "#575778")
    }
  }
  box(0, 99, viewW, 29, C.river)
  box(0, 99, viewW, 1, "#415075")
  for (let i = 0; i < 78; i++) {
    const x = (i * 43 + drift + 512) % (viewW + 14) - 10
    const y = 100 + (i * i + i * 11) % 23
    const shimmer = Math.sin(time * 2.6 + i)
    box(x + shimmer * 3, y, 3 + i % 7, 1, shimmer > 0.55 ? "#4c6987" : "#223962")
  }

  // Two stone towers, twin Gothic openings and scalloped suspension cables.
  const origin = 94 + Math.round(left * 0.29)
  for (let x = 0; x < viewW; x += 2) {
    const t = ((x - origin + 2 * span) % span) / span
    const y = 25 + 148 * t * (1 - t)
    if (x % 10 === 0) box(x, y, 1, 72 - Math.round(y), stone)
    box(x, y, 2, 2, shade)
    if (x % 6 === 0) box(x, y, 1, 1, light)
  }
  box(0, 72, viewW, 6, shade)
  box(0, 73, viewW, 1, "#855268")
  for (let x = 0; x < viewW; x += 12) box(x, 78, 6, 1, shade)
  for (let i = 0; i < 12; i++) {
    const x = (i * 47 + time * 15 + 400 + origin) % (viewW + 20) - 10
    box(x, 71, 3, 1, light)
    box(viewW - x, 74, 2, 1, "#d56568")
  }
  for (const x of [origin, origin + span]) {
    box(x - 12, 81, 25, 23, shade)
    box(x - 14, 98, 29, 6, shade)
    box(x - 13, 20, 27, 11, stone)
    box(x - 14, 20, 29, 1, "#936068")
    for (const dx of [-11, -2, 7]) {
      box(x + dx, 16, 5, 66, stone)
      box(x + dx, 16, 1, 65, "#805263")
      box(x + dx + 4, 16, 1, 65, shade)
      box(x + dx + 2, 14, 1, 1, light)
      for (let j = 0; j < 4; j++) box(x + dx - j, 31 - j * 2, 5 + 2 * j, 2, stone)
    }
    box(x - 13, 68, 27, 3, stone)
    box(x - 13, 80, 27, 3, shade)
    for (let i = 0; i < 5; i++) box(x - 9 + Math.sin(time + i) * 3, 105 + i * 4, 18, 2, shade)
  }

  const ferry = ((time * 11) % 470) - 44 + Math.round(left * 0.18)
  box(ferry - 9, 111, 48, 1, "#517996")
  box(ferry, 106, 38, 3, "#8397bc")
  box(ferry + 2, 109, 33, 2, shade)
  box(ferry + 5, 100, 25, 6, "#6d7f99")
  box(ferry + 15, 97, 11, 3, "#6d7f99")
  for (let k = 0; k < 6; k++) box(ferry + 6 + k * 4, 102, 2, 2, light)
  box(left, 115, right - left, 2, shade)
  for (let x = left; x < right; x += 24) box(x, 113, 2, 15, shade)
  ctx.restore()
}
