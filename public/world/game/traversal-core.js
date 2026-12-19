/** Roof routes use the same authored surfaces for movement and rendering. */
import { createFootJump, stepFootJump } from './locomotion-core.js'
import { stairFace } from '../engine/ground-support.js'

const STEP = 0.32
const SHOULDER_RADIUS = 0.45
const GRIP_RATE = 0.225
const CLIMB_SPEED = 3.5
const HANG = 1.55
const unit = t => Math.min(1, Math.max(t, 0))
const inside = (b, x, z, extra = 0) => Math.abs(b.x - x) <= b.hx + extra && Math.abs(b.z - z) <= b.hz + extra

export function createTraversal() {
  return {
    ...createFootJump(), surface: null, route: null, stair: null, grip: 1, progress: 0,
    nearClimb: false, nearBarrier: null, move: null, sliding: false, disarm: false,
  }
}

function height(b, x, z) {
  if (b.kind !== 'stairs') return b.y
  const offset = b.axis === 'z' ? (z - b.z) / b.hz : (x - b.x) / b.hx
  return b.fromY + (b.y - b.fromY) * (1 + b.sign * offset) / 2
}

function support(layout, x, z, maxY, baseY, fromX, fromZ) {
  let surface = null
  if (layout) for (const b of layout.surfaces) {
    if (!inside(b, x, z)) continue
    const y = height(b, x, z)
    // The horizontal sweep can cross the rising stair plane before the
    // vertical jump step runs. Catch it from above, even between ticks.
    const crossed = b.kind === 'stairs' && fromX != null && inside(b, fromX, fromZ) && height(b, fromX, fromZ) <= maxY
    if ((y <= maxY || crossed) && y >= baseY) {
      surface = b
      baseY = y
    }
  }
  return surface
}

export function traversalFloor(layout, x, z, maxY, baseY = 0, fromX, fromZ) {
  const b = support(layout, x, z, maxY, baseY, fromX, fromZ)
  return b ? height(b, x, z) : baseY
}

/** Never trust a saved height. Reconstruct it only from walkable geometry. */
export function standingSurface(layout, id, x, z) {
  const b = layout.surfaces.find(s => s.id === id)
  if (!b || !inside(b, x, z)) return null
  const y = height(b, x, z)
  if (layout.obstacles.some(o => o.y <= y + 0.1 && y < o.y + o.height && inside(o, x, z))) return null
  return { y, surface: id, route: b.route || null }
}

export function nearLoft(layout, p) {
  return Math.abs(p.x - layout.center.x) < 24 && Math.abs(p.z - layout.center.z) < 24
}

const nearby = []
// The controller stays on the exact physical tread. The hips and camera
// travel along a continuous line between successive planted shoes.
export function stairStride(c, p) {
  const sin = Math.sin(c.ry || 0), cos = Math.cos(c.ry || 0)
  const dx = p.x - c.x, dz = p.z - c.z
  const depth = c.d / 2 + dx * sin - dz * cos
  if (depth < 0 || depth > c.d || Math.abs(dx * cos + dz * sin) > c.w / 2) return null
  const rise = c.h / c.steps, run = c.d / c.steps
  const along = depth / run, base = c.baseHeight || 0
  // Ease in the half-riser hip offset over the first tread so the entry
  // and exit meet the pavement without a vertical pop.
  const height = base + Math.min(c.steps, along + .5 * Math.min(1, along)) * rise
  if (Math.abs(p.y - height) > rise + .01) return null
  return { along, run, rise, height, count: c.steps, base, sin, cos }
}

export function footStairs(s, p, world, loft) {
  s.stair = null
  if (!s.grounded || s.phase !== 'ground') return
  if (s.surface === 'stairs') {
    const b = loft.surfaces.find(f => f.id === s.surface)
    s.stair = stairStride({ x: b.x, z: b.z, w: b.hx * 2, d: b.hz * 2, h: b.y, steps: b.steps }, p)
  } else if (!s.surface && p.y > 0) {
    for (const c of world.query(p.x, p.z, .05, nearby)) {
      if (c.type !== 'ramp' || !c.steps) continue
      s.stair = stairStride(c, p)
      if (s.stair) break
    }
  }
}

// Keep the existing spatial hash and ordering. Only the actor's sweep
// sees a step face, so tires and smooth slopes keep their own support.
export function traversalCollision(world, layout, p, s, bodies) {
  const clearance = p.y + (s.grounded ? STEP : 0.001)
  for (const c of world.query(p.x, p.z, 1, nearby)) {
    if (c.type !== 'ramp' || !c.steps) continue
    const face = stairFace(c, p, clearance, SHOULDER_RADIUS)
    if (face) bodies.push(face)
  }
  const ignored = s.move?.barrier
  if (!layout && !ignored) return world
  // Hagop has a custom mesh, outside the pedestrian rig registry. Keep the
  // circle on his floor and let the player brush past without a street bump.
  const keeper = layout?.keeper
  if (keeper && Math.abs(p.y - keeper.y) < 1.8) {
    bodies.push({ type: 'circle', tag: 'keeper', x: keeper.x, z: keeper.z, r: 0.35 })
  }
  for (const o of layout?.obstacles || []) {
    // A slide beam's height is the gap beneath the beam, not its top.
    // A vault stays solid when approached without engaging its guided arc.
    const top = o.y + (o.kind === 'solid' ? o.height : 1.9)
    if (o.y <= p.y + 0.4 && p.y < top && o.kind !== s.phase) bodies.push(o)
  }
  return {
    query(x, z, radius, out) {
      const items = world.query(x, z, radius, out)
      for (let i = items.length - 1; i >= 0; i--) {
        const c = items[i]
        if (c === ignored) { items.splice(i, 1); continue }
        if (c.tag !== 'loft') continue
        if (clearance >= c.height) items.splice(i, 1)
        else if (!s.grounded && c.height - p.y < SHOULDER_RADIUS) {
          // Only feet touch the wall as the heel steps off the lip. Expand
          // to the full body radius over the next 45 cm of descent instead
          // of ejecting the actor sideways by that distance in a single tick.
          const inset = SHOULDER_RADIUS - (c.height - p.y)
          items[i] = { ...c, hx: c.hx - inset, hz: c.hz - inset }
        }
      }
      return items
    },
  }
}

// Interval along a unit heading through the box, in metres. Preserve the
// same rotation convention as the player circle sweep.
function boxSpan(c, p, dx, dz, pad = 0) {
  const sin = Math.sin(c.ry || 0), cos = Math.cos(c.ry || 0)
  const x = p.x - c.x, z = p.z - c.z
  let near = -Infinity, far = Infinity
  for (const [offset, step, radius] of [
    [x * cos + z * sin, dx * cos + dz * sin, c.hx + pad],
    [z * cos - x * sin, dz * cos - dx * sin, c.hz + pad],
  ]) {
    if (Math.abs(step) < 1e-6) {
      if (Math.abs(offset) > radius) return null
      continue
    }
    const a = (-radius - offset) / step, b = (radius - offset) / step
    near = Math.max(near, Math.min(a, b))
    far = Math.min(far, Math.max(a, b))
    if (far <= near) return null
  }
  return { near, far }
}

function inPath(c, p, dx, dz, distance) {
  if (c.type === 'circle') {
    const x = c.x - p.x, z = c.z - p.z
    const along = Math.max(0, Math.min(distance, dx * x + dz * z))
    return Math.hypot(x - dx * along, z - dz * along) < c.r + SHOULDER_RADIUS
  }
  if (c.type === 'ramp') return false
  const span = boxSpan(c, p, dx, dz, SHOULDER_RADIUS)
  return span && span.far > .001 && span.near < distance
}

/** Check one deliberate jump against real solids. No vault into the river,
 * through a neighbour, or onto the far side of a second fence. */
export function findStreetVault(world, p, wantX, wantZ, bodies = [], bounds) {
  const mag = Math.hypot(wantX, wantZ)
  if (mag < .25 || !world) return null
  const dx = wantX / mag, dz = wantZ / mag
  for (const c of world.query(p.x, p.z, 1.8)) {
    if (c.type !== 'box' || c.tag === 'seawall' || c.tag === 'loft' || c.tag === 'vehicle') continue
    const top = (c.baseHeight || 0) + (c.vaultHeight ?? c.height)
    if (!(top - p.y >= .45 && top - p.y <= 1.25)) continue
    const span = boxSpan(c, p, dx, dz)
    if (!span || span.near < .3 || span.near > .9 || span.far - span.near > 2) continue
    const distance = boxSpan(c, p, dx, dz, SHOULDER_RADIUS + .1).far
    if (distance > 3.4) continue
    const x = p.x + dx * distance, z = p.z + dz * distance
    if (bounds && (x < bounds.minX + 6 || x > bounds.maxX - 6 || z < bounds.minZ + 6 || z > bounds.maxZ - 6)) continue
    const path = world.query((p.x + x) / 2, (p.z + z) / 2, distance / 2 + SHOULDER_RADIUS)
    if (path.some(item => item !== c && inPath(item, p, dx, dz, distance)) ||
        bodies.some(item => inPath(item, p, dx, dz, distance))) continue
    return { barrier: c, x, z, top, dx, dz }
  }
  return null
}

function beginMove(s, p, phase, toX, toZ, top, duration) {
  s.phase = phase
  s.progress = 0
  s.move = { x: p.x, z: p.z, y: p.y, toX, toZ, top, duration }
  s.surface = null
  s.grounded = false
  s.squash = s.airTime = s.vy = 0
  s.leftAt = s.jumpBuffer.pressedAt = -Infinity
}

/** An approach has to face an edge. A falling player can still catch it. */
function reachEdge(layout, s, p, intent) {
  for (const b of layout.surfaces) {
    const rise = b.y - p.y
    if (rise <= STEP || rise > HANG || b.kind === 'stairs') continue
    const dx = b.x - p.x, dz = b.z - p.z
    const gapX = Math.abs(dx) - b.hx, gapZ = Math.abs(dz) - b.hz
    const nx = gapX > 0 ? Math.sign(dx) : 0, nz = gapZ > 0 ? Math.sign(dz) : 0
    if (Math.max(gapX, gapZ) > 0.62 || nx * intent.x + nz * intent.z < 0.25) continue
    beginMove(s, p, 'grab', p.x + nx * (gapX + 0.65), p.z + nz * (gapZ + 0.65), b.y, 0.13)
    return
  }
}

/** Grip never replenishes in the air, even on a repeated catch. */
function guideMove(s, p, cmd, dt) {
  const m = s.move
  if (s.phase === 'climb' || s.phase === 'grab') {
    s.grip = Math.max(0, s.grip - GRIP_RATE * dt)
    if (!cmd.jump || !s.grip) {
      s.move = null
      s.phase = 'air'
      s.takeoffY = p.y
      p.vx = p.vz = 0
      return
    }
  }
  // Release the stick while holding jump to hang and plan, at a grip cost.
  const speed = s.phase === 'climb' ? unit(cmd.x * m.dx + cmd.z * m.dz) : 1
  s.progress = unit(s.progress + speed * dt / m.duration)
  const t = s.progress
  let travel = 0
  if (s.phase === 'vault') {
    // Push off first, clear the whole box, then bring the feet down.
    travel = m.barrier ? t * t * (3 - 2 * t) : t
    const lift = m.barrier ? 1 - Math.pow(2 * t - 1, 4) : 4 * t * (1 - t)
    p.y = m.y + lift * (m.top - m.y + .28)
  } else if (s.phase === 'climb') {
    travel = unit(t * m.duration / m.approach)
    p.y = m.y + (m.top - HANG - m.y) * t
  } else if (s.phase === 'pull') {
    travel = unit((t - 0.55) / 0.45)
    p.y = m.y + (m.top - m.y) * unit(t / 0.62) + 0.1 * Math.sin(Math.PI * t)
  }
  const tx = m.x + (m.toX - m.x) * travel
  const tz = m.z + (m.toZ - m.z) * travel
  p.vx = (tx - p.x) / dt
  p.vz = (tz - p.z) / dt
  if (s.phase === 'climb') p.yaw = Math.atan2(m.dx, m.dz)
  else p.yaw = Math.atan2(m.toX - m.x, m.toZ - m.z)
}

/**
 * Plan before the circle sweep so a vault, pull or climb cannot phase
 * through a neighbouring wall. Commands are already camera-relative.
 */
export function prepareTraversal(s, p, cmd, dt, layout, world = null, bodies = [], bounds) {
  const barrier = layout?.obstacles.find(o => o.kind !== 'solid' && Math.abs(p.y - o.y) < 0.4 && inside(o, p.x, p.z, 0.8))
  const climb = layout?.climbs.find(c => p.y >= c.y - STEP && p.y < c.top - HANG && Math.hypot(p.x - c.x, p.z - c.z) < 1)
  s.nearClimb = !!climb
  s.nearBarrier = barrier?.kind || null

  if (s.grounded && cmd.slide && !s.sliding && s.phase === 'ground') {
    s.phase = 'slide'
    s.progress = 0
  }
  s.sliding = cmd.slide
  if (!s.move && s.phase !== 'slide') {
    if (cmd.jump && s.grip > 0.12) {
      if (climb && cmd.x * climb.dx + cmd.z * climb.dz > 0.25) {
        // Limit sideways movement to walking pace even on the shortest ladder.
        const approach = Math.max(0.1, Math.hypot(p.x - climb.x, p.z - climb.z) / CLIMB_SPEED)
        const duration = Math.max(approach, (climb.top - HANG - p.y) / CLIMB_SPEED)
        beginMove(s, p, 'climb', climb.x, climb.z, climb.top, duration)
        Object.assign(s.move, { approach, dx: climb.dx, dz: climb.dz, landingX: climb.toX, landingZ: climb.toZ })
        s.route = climb.route
      } else if (!s.grounded && layout) reachEdge(layout, s, p, cmd)
    }
    if (!s.move && s.grounded && barrier?.kind === 'vault') {
      const sign = Math.sign(barrier.z - p.z)
      if (cmd.z * sign > 0.25 && Math.abs(p.x - barrier.x) <= barrier.hx) {
        beginMove(s, p, 'vault', p.x, barrier.z + sign * (barrier.hz + 0.65), barrier.y + barrier.height, 0.46)
      }
    }
  }
  if (cmd.jumpPressed && s.grounded && !s.move && !s.surface && !s.stair && s.phase === 'ground') {
    const target = findStreetVault(world, p, cmd.x, cmd.z, bodies, bounds)
    if (target) {
      const carry = Math.max(0, p.vx * target.dx + p.vz * target.dz) * .7
      beginMove(s, p, 'vault', target.x, target.z, target.top, .38)
      Object.assign(s.move, { barrier: target.barrier, vx: target.dx * carry, vz: target.dz * carry })
    }
  }
  if (s.move) {
    s.jumpHeld = cmd.jump
    guideMove(s, p, cmd, dt)
  }
}

/** Match the actual swept position to its highest reachable landing. */
export function finishTraversal(s, p, cmd, dt, layout, baseY, tuning, fromX, fromZ) {
  if (s.move) {
    if (s.progress < 1) return
    const m = s.move
    if (s.phase === 'climb') return beginMove(s, p, 'grab', m.landingX, m.landingZ, m.top, 0.13)
    if (s.phase === 'grab') return beginMove(s, p, 'pull', m.toX, m.toZ, m.top, 0.43)
    if (m.barrier) {
      // A moving car can enter the landing after takeoff. Never carry the
      // guided arc's (potentially very fast) correction into the next stride.
      const clear = Math.hypot(p.x - m.toX, p.z - m.toZ) < .08
      p.vx = clear ? m.vx : 0
      p.vz = clear ? m.vz : 0
    }
    // The pull's hand-to-foot distance is not a speed boost at the top.
    if (s.phase === 'pull') {
      const scale = Math.min(1, tuning.walkSpeed / Math.hypot(p.vx, p.vz))
      p.vx *= scale
      p.vz *= scale
    }
    s.phase = 'air'
    s.move = null
    s.takeoffY = p.y
  }
  const b = support(layout, p.x, p.z, p.y + (s.grounded ? STEP : 0.001), baseY, fromX, fromZ)
  const floor = b ? height(b, p.x, p.z) : baseY
  const canJump = s.phase !== 'slide'
  if (s.phase === 'slide') {
    s.progress = unit(s.progress + dt / 0.52)
    if (s.progress >= 1 && !layout?.obstacles.some(o =>
      o.kind === 'slide' && Math.abs(p.y - o.y) < 0.4 && inside(o, p.x, p.z, SHOULDER_RADIUS))) {
      s.phase = 'ground'
    }
  }
  // A jump on the tick we step up launches from the new tread.
  const from = s.grounded ? Math.max(p.y, floor) : p.y
  p.y = stepFootJump(s, from, { jump: canJump && cmd.jump, jumpPressed: canJump && cmd.jumpPressed, floor }, dt, tuning)
  s.surface = s.grounded && b ? b.id : null
  if (s.grounded) {
    s.grip = Math.min(1, s.grip + dt * 0.55)
    s.route = b ? (b.route || s.route) : null
  }
}
