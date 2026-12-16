// Budgets only apply to the optional dressing batch. A display's first
// triangles carry its silhouette, so distance never leaves a floating accent.
const levels = [
  null,
  { near: 23, far: 48, triangles: 1680 },
  { near: 34, far: 72, triangles: 2400 },
  { near: 43, far: 90, triangles: 3200 },
]
export const MAX_STREET_INDICES = levels[3].triangles * 3

/** Repack complete index ranges nearest first into a reusable GPU buffer. */
export function selectStreetDetails(displays, eye, level, source, output) {
  const spec = levels[level]
  if (!spec) return 0
  const candidates = []
  for (const display of displays) {
    const d2 = (eye.x - display.x) ** 2 + (eye.y - display.y) ** 2 + (eye.z - display.z) ** 2
    if (d2 <= spec.far ** 2) candidates.push({ display, d2 })
  }
  candidates.sort((a, b) => a.d2 - b.d2)
  const limit = Math.min(output.length, spec.triangles * 3)
  let used = 0
  for (const { display, d2 } of candidates) {
    const { first, base, count } = display
    const size = d2 <= spec.near ** 2 && used + count <= limit ? count : base
    if (!size || used + size > limit) continue
    output.set(source.subarray(first, first + size), used)
    used += size
    if (used === limit) break
  }
  return used
}
