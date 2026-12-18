// Project the pointer onto the plane through his head, in camera space.
// The cheeks extend about 10 cm either side of centre including the ruff.
export function cheekSide(x: number, width: number, headX: number, depth: number, projectionX: number) {
  const pointerX = (2 * x / width - 1) * depth / projectionX
  return Math.max(-1, Math.min(1, (pointerX - headX) / 0.1))
}

// A small tap still counts when Marni shifts under the fingertip. A longer
// drag must end on him, even if the browser captured the pointer elsewhere.
export function finishStroke(dx: number, dy: number, overCat: boolean) {
  return overCat || Math.hypot(dx, dy) < 6
}
