/** Sweep the camera boom against the same static volumes as locomotion.
 * Expanding the boxes and cylinders by the lens radius covers the center
 * ray, both shoulders and everything between them in a single sweep.
 * The result is a segment fraction, independent of Three or frame rate.
 */
export function cameraBoomFraction(origin, end, colliders, padding = 0.32, driving = false) {
  let nearest = 1
  for (const c of colliders) {
    if (c.type === 'ramp') continue
    if (c.overhangs?.length) {
      nearest = Math.min(nearest, cameraBoomFraction(origin, end, c.overhangs, padding, driving))
    }
    // A thin post passes through the chase view in a few frames. Pulling
    // the camera right up to the roof for that instant looks like a flash.
    // Keep full clearance for walls, trees, broad pylons and the foot camera.
    if (driving && c.type === 'circle' && c.r <= .4 &&
        (c.tag?.startsWith('streetlight-') || c.tag === 'traffic-light' ||
        c.tag === 'neon-pole' || c.tag === 'crosswalk-signal')) continue
    const height = c.height ?? (c.type === 'circle' ? 3 : 4)
    const bottom = c.y ?? 0
    if (Math.min(origin.y, end.y) > bottom + height + padding || Math.max(origin.y, end.y) < bottom - padding) continue
    const ry = c.ry || 0
    const cos = Math.cos(ry), sin = Math.sin(ry)
    const ox = (origin.x - c.x) * cos + (origin.z - c.z) * sin
    const oz = -(origin.x - c.x) * sin + (origin.z - c.z) * cos
    const dx = (end.x - origin.x) * cos + (end.z - origin.z) * sin
    const dz = -(end.x - origin.x) * sin + (end.z - origin.z) * cos
    const dy = end.y - origin.y
    let lo = 0, hi = nearest
    if (c.type === 'circle') {
      const r = c.r + padding
      const a = dx * dx + dz * dz
      const b = 2 * (ox * dx + oz * dz)
      const d = b * b - 4 * a * (ox * ox + oz * oz - r * r)
      if (a < 1e-9) {
        if (ox * ox + oz * oz > r * r) continue
      } else {
        if (d < 0) continue
        lo = Math.max(0, (-b - Math.sqrt(d)) / (2 * a))
        hi = Math.min(hi, (-b + Math.sqrt(d)) / (2 * a))
      }
    } else {
      for (const [p, delta, min, max] of [
        [ox, dx, -c.hx - padding, c.hx + padding],
        [oz, dz, -c.hz - padding, c.hz + padding],
      ]) {
        if (Math.abs(delta) < 1e-9) {
          if (p < min || p > max) { hi = -1; break }
        } else {
          const a = (min - p) / delta, b = (max - p) / delta
          lo = Math.max(lo, Math.min(a, b))
          hi = Math.min(hi, Math.max(a, b))
        }
      }
    }
    if (Math.abs(dy) < 1e-9) {
      if (origin.y < bottom - padding || origin.y > bottom + height + padding) continue
    } else {
      const a = (bottom - padding - origin.y) / dy
      const b = (bottom + height + padding - origin.y) / dy
      lo = Math.max(lo, Math.min(a, b))
      hi = Math.min(hi, Math.max(a, b))
    }
    if (hi >= lo && lo <= nearest && hi >= 0) nearest = Math.max(0, lo)
  }
  return nearest
}

/** Ease into the last 35 cm, but never spend a frame on the far side of
 * the hit. Work in real metres along the segment including shoulder offset,
 * look-ahead and follow lag. A minimum boom length can cross a nearby wall. */
export function easedBoomFraction(previous, fraction, span, dt) {
  if (span < 1e-6) return 1
  const target = fraction < 1 ? Math.max(0, fraction - .35 / span) : 1
  const tau = target < previous ? .04 : .22
  return Math.min(fraction, target + (previous - target) * Math.exp(-dt / tau))
}

/** Where the lens looks, on the ground plane, so its heading stays on the
 * rig's yaw however far a wall has pulled it in. The lens slides along the
 * boom from the player toward its shoulder spot behind them; aiming it at a
 * fixed point beside the player would swing the whole view sideways as it
 * closes in, and the minimap and the stick would stop matching the screen.
 * With the boom fully out this is the same point the rig always looked at.
 */
export function boomLookPoint(lens, yaw, horizontal, fraction) {
  const reach = Math.max(0.05, horizontal * Math.min(1, Math.max(0, fraction)))
  return { x: lens.x - Math.sin(yaw) * reach, z: lens.z - Math.cos(yaw) * reach }
}
