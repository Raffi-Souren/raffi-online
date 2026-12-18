// The clear stretch of wallpaper above the taskbar (or the first row of
// phone apps). Never move a shortcut or shorten a headline to make room.
type Bounds = Pick<DOMRect, "top" | "left" | "right" | "bottom">
export type MarniPath = { left: number; travel: number; size: number; lift: number }

export function marniPath(strip: Bounds, obstacles: Bounds[], phone: boolean): MarniPath | null {
  for (const size of phone ? [96, 80, 64] : [128, 96, 80, 64]) {
    const top = strip.bottom - size * 0.75
    if (top < strip.top) continue
    let left = strip.left, right = strip.right
    // The app columns hug the left edge, welcome.txt the right. On a
    // phone the card spans nearly the whole strip, so try a smaller cat.
    for (const box of obstacles) {
      if (box.top >= strip.bottom || box.bottom + 5 <= top) continue
      if (box.left - left > right - box.right) right = Math.min(right, box.left - 5)
      else left = Math.max(left, box.right + 5)
    }
    const travel = Math.floor(right - left - size)
    if (travel < 0) continue
    let ceiling = strip.top
    for (const box of obstacles) {
      if (box.top < strip.bottom && box.left < right && box.right > left) ceiling = Math.max(ceiling, box.bottom + 5)
    }
    return { left: left - strip.left, travel, size, lift: Math.floor(Math.min(22, top - ceiling)) }
  }
  return null
}

export type MarniAction = "settle" | "pet" | "dash"

// One timer per visible pose. A sitting cat can hold a single frame for
// seconds. Only his moving feet need the faster cadence.
export function* marniFrames(path: MarniPath, from: number, action: MarniAction, reduced: boolean) {
  const { size, travel, lift } = path
  let x = Math.max(0, Math.min(travel, from))
  const pose = (frame: number, ms: number, up = 0, left = false) => ({ x, frame, ms, up, left })
  if (reduced) {
    if (action !== "settle") yield pose(22, 1100)
    yield pose(16, 0)
    return
  }
  if (action === "settle") {
    yield pose(16, 1400)
    yield pose(18, 120)
    yield pose(19, 700)
  }
  while (true) {
    if (action === "pet") {
      for (const frame of [20, 21, 22, 23, 22, 21, 20]) yield pose(frame, frame === 23 ? 500 : 150)
    } else if (travel >= 48) {
      const dash = action === "dash"
      const left = x > travel / 2
      const start = x
      const distance = Math.min(left ? x : travel - x, size * (dash ? 4 : 2.25))
      const steps = Math.ceil(distance / (size * (dash ? 0.08 : 0.02)))
      for (let i = 1; i <= steps; i++) {
        x = start + Math.round(distance * i / steps) * (left ? -1 : 1)
        // A single arc, with the legs extended across the top of the leap.
        const arc = dash ? Math.max(0, 1 - ((2 * i - steps) / Math.min(10, steps)) ** 2) : 0
        const frame = dash ? (arc > 0.72 ? 10 : 8 + (i - 1) % 8) : Math.floor((i - 1) / 2) % 8
        yield pose(frame, 50, Math.round(lift * arc), left)
      }
    }
    yield pose(17, 1200)
    yield pose(16, 1850)
    yield pose(18, 200)
    for (const frame of [31, 30, 29, 28]) yield pose(frame, 140)
    for (let breath = 0; breath < 7; breath++) {
      for (const frame of [24, 25, 26, 27, 26, 25]) yield pose(frame, 580)
    }
    for (const frame of [28, 29, 30, 31]) yield pose(frame, 190)
    yield pose(19, 850)
    action = "settle"
  }
}
