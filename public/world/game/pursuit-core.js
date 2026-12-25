/**
 * Pure COMPLIANCE pursuit rules. Runtime pooling / meshes live in pursuit.js.
 * Every tier count, speed, radius, and hold time is compiled from data.
 */

/**
 * Compile the active pursuer roster for a compliance tier from npcs.json.
 * @returns {Array<{
 *   key: string,
 *   tier: number,
 *   label: string,
 *   kind: 'drone'|'foot'|'vehicle',
 *   behaviour: string,
 *   speed: number,
 *   interceptRadius: number,
 *   canCatch: boolean,
 *   hoverY?: number,
 *   archetype?: string,
 *   vehicle?: string,
 *   lines: string[],
 * }>}
 */
export function compilePursuitRoster(npcData, tier) {
  const t = Math.max(0, Math.floor(Number(tier) || 0))
  if (t <= 0) return []
  const pursuers = npcData?.pursuers || {}
  const roster = []

  for (const [key, def] of Object.entries(pursuers)) {
    if (!def || def.tier !== t) continue
    if (def.kind === 'mixed') {
      const carCount = Math.max(0, Math.floor(Number(def.count) || 0))
      for (let i = 0; i < carCount; i++) {
        roster.push(slotFromDef(key + ':car:' + i, def, {
          kind: 'vehicle',
          behaviour: def.behaviour || 'block-intersections',
          vehicle: def.vehicle,
        }))
      }
      const drones = Math.max(0, Math.floor(Number(def.drones) || 0))
      for (let i = 0; i < drones; i++) {
        const droneDef = pursuers['notification-drone'] || {
          kind: 'drone',
          speed: def.speed || 4,
          hoverY: 5.5,
          interceptRadius: 0,
          behaviour: 'follow-only',
          lines: def.lines || [],
          label: def.label,
          tier: def.tier,
        }
        roster.push(slotFromDef(key + ':drone:' + i, droneDef, {
          kind: 'drone',
          behaviour: 'follow-only',
          canCatch: false,
        }))
      }
      continue
    }

    const count = Math.max(1, Math.floor(Number(def.count) || 1))
    for (let i = 0; i < count; i++) {
      roster.push(slotFromDef(key + ':' + i, def, {}))
    }
  }

  return roster
}

function slotFromDef(key, def, overrides) {
  const kind = overrides.kind || def.kind
  const interceptRadius = Number(def.interceptRadius)
  const canCatch = overrides.canCatch !== undefined
    ? overrides.canCatch
    : (kind !== 'drone' && Number.isFinite(interceptRadius) && interceptRadius > 0)
  return {
    key,
    tier: def.tier,
    label: def.label || key,
    kind,
    behaviour: overrides.behaviour || def.behaviour || 'chase-foot',
    speed: Number(def.speed) || 0,
    interceptRadius: Number.isFinite(interceptRadius) ? interceptRadius : 0,
    canCatch: !!canCatch,
    hoverY: Number(def.hoverY) || 5.5,
    archetype: def.archetype || null,
    vehicle: overrides.vehicle || def.vehicle || null,
    lines: Array.isArray(def.lines) ? def.lines.slice() : [],
  }
}

export function complianceTuning(npcData) {
  const c = npcData?.compliance
  if (!c || typeof c !== 'object') {
    throw new Error('npcs.compliance tuning is required')
  }
  if (!Number.isFinite(c.caughtHoldSeconds) || c.caughtHoldSeconds <= 0) {
    throw new Error('npcs.compliance.caughtHoldSeconds must be > 0')
  }
  if (!Number.isFinite(c.decaySecondsPerTier) || c.decaySecondsPerTier <= 0) {
    throw new Error('npcs.compliance.decaySecondsPerTier must be > 0')
  }
  if (!Number.isFinite(c.decayRequiresNoContact) || c.decayRequiresNoContact < 0) {
    throw new Error('npcs.compliance.decayRequiresNoContact must be >= 0')
  }
  const spawn = c.spawnDistance || {}
  if (!Number.isFinite(spawn.min) || !Number.isFinite(spawn.max) || spawn.min <= 0 || spawn.max < spawn.min) {
    throw new Error('npcs.compliance.spawnDistance.{min,max} required with max >= min > 0')
  }
  return {
    caughtHoldSeconds: c.caughtHoldSeconds,
    decaySecondsPerTier: c.decaySecondsPerTier,
    decayRequiresNoContact: c.decayRequiresNoContact,
    repaintClearsAll: c.repaintClearsAll !== false,
    spawnDistance: { min: spawn.min, max: spawn.max },
    catchLines: ['caught-1', 'caught-2'],
  }
}

export function createContactTracker() {
  return { hold: 0, inContact: false, caught: false }
}

/**
 * Sustained-contact catch. Tier-1 / interceptRadius 0 never catch.
 * Breaking contact zeros the hold timer.
 */
export function stepContactTracker(tracker, {
  canCatch,
  distance,
  interceptRadius,
  dt,
  holdSeconds,
}) {
  if (!canCatch || !(interceptRadius > 0)) {
    return { hold: 0, inContact: false, caught: false }
  }
  const inRange = Number.isFinite(distance) && distance <= interceptRadius
  if (!inRange) {
    return { hold: 0, inContact: false, caught: false }
  }
  const hold = (tracker?.hold || 0) + Math.max(0, dt)
  return {
    hold,
    inContact: true,
    caught: hold >= holdSeconds,
  }
}

/**
 * No-contact tier decay. Requires continuous no-contact for decayRequiresNoContact
 * before decaySecondsPerTier starts burning tiers.
 */
export function stepNoContactDecay(state, {
  inContactWithAny,
  dt,
  decayRequiresNoContact,
  decaySecondsPerTier,
  tier,
}) {
  let noContact = state?.noContactSeconds || 0
  let decay = state?.decaySeconds || 0
  let nextTier = Math.max(0, Math.floor(Number(tier) || 0))

  if (inContactWithAny || nextTier <= 0) {
    return { noContactSeconds: 0, decaySeconds: 0, tier: nextTier, decayed: false }
  }

  noContact += Math.max(0, dt)
  if (noContact < decayRequiresNoContact) {
    return { noContactSeconds: noContact, decaySeconds: 0, tier: nextTier, decayed: false }
  }

  decay += Math.max(0, dt)
  let decayed = false
  while (decay >= decaySecondsPerTier && nextTier > 0) {
    decay -= decaySecondsPerTier
    nextTier -= 1
    decayed = true
  }
  return { noContactSeconds: noContact, decaySeconds: decay, tier: nextTier, decayed }
}

/**
 * A surround is a ring, and nobody makes an arrest from the ring: once you
 * have stopped, the nearest car leaves it and pulls up beside you.
 */
export function leadCar(cars, x, z, stopped) {
  let lead = null, nearest = Infinity
  for (const car of stopped ? cars : []) {
    const d = Math.hypot(car.x - x, car.z - z)
    if (d < nearest) { nearest = d; lead = car }
  }
  return lead
}

/**
 * Radioing ahead, in metres: a car this far `behind` you may be sent to wait
 * `near` to `far` from where they expect you, no more than `cars` of them, and
 * sets off once you are within `wake` of the place or `spot` of the car itself.
 */
export const POST = { behind: 120, near: 16, far: 70, cars: 2, wake: 60, spot: 40 }

/** Whether a car waiting at its post still has nobody to go after. */
export const waitsAtPost = (car, x, z) =>
  !!car.post && Math.hypot(car.post.x - x, car.post.z - z) > POST.wake && Math.hypot(car.x - x, car.z - z) > POST.spot

/** Where to wait: the spot nearest the post that is not on top of it, taken, or in view. Null when there is none. */
export function postSpot(spots, post, { taken = [], seen = () => false } = {}) {
  let best = null, nearest = Infinity
  for (const spot of spots) {
    const d = Math.hypot(spot.x - post.x, spot.z - post.z)
    if (d < POST.near || d > POST.far || d >= nearest || seen(spot)) continue
    if (taken.some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 12)) continue
    nearest = d; best = spot
  }
  return best
}

/**
 * The way on foot through stopped traffic: straight over while the next step
 * or two are clear, otherwise along whatever is in the way, always round the
 * same end of it. `clear(dx, dz, far)` says whether a direction is open.
 */
export function wayAround(dx, dz, gap, clear, side = 0) {
  if (clear(dx, dz, Math.min(gap, 1.3))) return { dx, dz, side: 0 }
  let best = null
  for (const s of side ? [side] : [1, -1]) {
    for (const turn of [.5, .9, 1.3, 1.6, 2, 2.6]) {
      const cos = Math.cos(turn), sin = Math.sin(turn) * s
      const x = dx * cos + dz * sin, z = dz * cos - dx * sin
      if (!clear(x, z, .7)) continue
      if (!best || turn < best.turn) best = { dx: x, dz: z, side: s, turn }
      break
    }
  }
  return best || { dx, dz, side: 0 }
}

/** Evenly spaced approach angles for multi-unit box attempts. */
export const RAM = {
  tier: 3,        // below this they only follow
  playerSpeed: 6, // m/s: nobody rams a car that is stopping
  reach: 16,      // how close before one goes for it
  wait: 2.6,      // seconds between one car's tries
  closing: 6.5,   // m/s it leans in with
}

/**
 * Should this patrol car lean on you now, and where? They go for the back
 * corner on their own side: a tap there steps the tail out, which stops a car
 * without anybody hitting anything head on. Null to keep following.
 */
export function ramPoint(unit, target, { tier, time }) {
  if (tier < RAM.tier || !(Math.abs(target.speed) > RAM.playerSpeed) || time < (unit.ramAt || 0)) return null
  const dx = unit.x - target.x, dz = unit.z - target.z
  if (Math.hypot(dx, dz) > RAM.reach) return null
  const sin = Math.sin(target.yaw), cos = Math.cos(target.yaw)
  // Only from behind or alongside. One that has got ahead waits to be passed.
  if (dx * sin + dz * cos > 2.5) return null
  const side = dx * cos - dz * sin >= 0 ? 1 : -1
  const lead = .18 * target.speed
  return {
    x: target.x + sin * (lead - 1.7) + cos * side * .8,
    z: target.z + cos * (lead - 1.7) - sin * side * .8,
    speed: Math.abs(target.speed), press: RAM.closing,
  }
}

/** Left behind, a patrol car digs deeper than its usual pace, but never past yours by much. */
export function chasePace(cruise, distance, playerSpeed) {
  if (distance < 20 || !(playerSpeed > cruise - 3)) return cruise
  return Math.min(cruise * 1.3, playerSpeed + 3)
}

export function approachAngles(count, baseYaw = 0) {
  const n = Math.max(0, Math.floor(count))
  if (n === 0) return []
  const out = []
  for (let i = 0; i < n; i++) {
    out.push(baseYaw + (i * Math.PI * 2) / n)
  }
  return out
}

/**
 * Pick a spawn point around the player within [min,max] distance on a
 * direction ring. Pure — caller must validate road / collision.
 */
export function spawnPointOnRing(playerX, playerZ, angle, distance) {
  return {
    x: playerX + Math.sin(angle) * distance,
    z: playerZ + Math.cos(angle) * distance,
    yaw: angle + Math.PI, // face toward player
  }
}

export function distance2d(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz)
}

/** Match the 2.2 m separation used by actor collisions. A street jump
 * stays in reach, but a patrol below a scaffold cannot hold contact. */
export function canReachForArrest(slot, unitY, playerY) {
  return slot.canCatch && slot.interceptRadius > 0 && Math.abs(playerY - unitY) <= 2.2
}

/** Roster summary for snapshots / tests. */
/** True when an officer on foot or a patrol car is within `r` of a spot.
 * Bystanders clear out of their way. Drones fly over the street and frighten
 * no one, and a unit that has given up and is driving off is no threat.
 */
export function groundUnitNear(units, x, z, r) {
  const r2 = r * r
  for (const unit of units) {
    if (!unit.active || unit.leaving || unit.kind === 'drone') continue
    const dx = unit.x - x, dz = unit.z - z
    if (dx * dx + dz * dz < r2) return true
  }
  return false
}

export function rosterSummary(roster) {
  const kinds = { drone: 0, foot: 0, vehicle: 0 }
  for (const slot of roster) {
    if (kinds[slot.kind] !== undefined) kinds[slot.kind] += 1
  }
  return {
    total: roster.length,
    kinds,
    canCatch: roster.filter((s) => s.canCatch).length,
    behaviours: roster.map((s) => s.behaviour),
  }
}

/**
 * Who stays when the tier changes: units already out keep chasing under the
 * new tier's slots, kind for kind (one on its way out turns back if it is
 * needed); slots nobody fills are new arrivals; the rest head off. Nobody
 * vanishes in plain sight and nobody appears out of nowhere.
 * @param units [{ id, kind, leaving }]
 * @param pending Replacement calls for wrecked units, with their due times.
 * @returns {{ keep: Array<{ id, slot }>, spawn: object[], leave: Array<string|number>, refills: Array<{ slot, at }> }}
 */
export function reconcileRoster(units, roster, pending = []) {
  const order = [...units.filter((unit) => !unit.leaving), ...units.filter((unit) => unit.leaving)]
  const taken = new Set()
  const keep = [], spawn = []
  for (const slot of roster) {
    const unit = order.find((candidate) => !taken.has(candidate.id) && candidate.kind === slot.kind)
    if (unit) { taken.add(unit.id); keep.push({ id: unit.id, slot }) } else spawn.push(slot)
  }
  const leave = units.filter((unit) => !taken.has(unit.id) && !unit.leaving).map((unit) => unit.id)
  // A pending replacement reserves one vacancy in the new tier, retaining
  // its deadline but taking the new assignment. Cancel any surplus calls.
  const refills = []
  for (const call of [...pending].sort((a, b) => a.at - b.at)) {
    const index = spawn.findIndex(slot => slot.kind === call.slot.kind)
    if (index < 0) continue
    const [slot] = spawn.splice(index, 1)
    refills.push({ slot, at: call.at })
  }
  return { keep, spawn, leave, refills }
}

/**
 * Whether a point is out of the player's sight: outside the camera's
 * horizontal field of view (with a margin for a car's length), or too far
 * off to make out. `view`: { x, z, dirX, dirZ, halfFov, far }.
 */
export function outOfSight(x, z, view, margin = 0.12) {
  const dx = x - view.x, dz = z - view.z, d = Math.hypot(dx, dz)
  if (d >= view.far) return true
  if (d < 1e-6) return false
  const dot = (dx * view.dirX + dz * view.dirZ) / d
  return Math.acos(Math.max(-1, Math.min(1, dot))) > view.halfFov + margin
}

/**
 * How good a spawn point is (lower is better; Infinity is never): out of
 * sight above all, then in the [min, max] band from the player, nearest its
 * middle, and clear of units already `avoid`ed. Never closer than most of `min`.
 */
export function spawnScore(candidate, { px, pz, min, max, view = null, avoid = [] }) {
  const d = Math.hypot(candidate.x - px, candidate.z - pz)
  if (d < min * 0.7) return Infinity
  let score = Math.abs(d - (min + max) / 2) / Math.max(1, max - min)
  if (d < min || d > max) score += 2
  if (view && !outOfSight(candidate.x, candidate.z, view)) score += 10
  for (const other of avoid) if (Math.hypot(candidate.x - other.x, candidate.z - other.z) < 15) score += 4
  return score
}

/** The best of `candidates` ({ x, z }) by spawnScore, or null. */
export function pickSpawn(candidates, options) {
  let best = null, bestScore = Infinity
  for (const candidate of candidates) {
    if (!candidate) continue
    const score = spawnScore(candidate, options)
    if (score < bestScore) { bestScore = score; best = candidate }
  }
  return best
}

/** A unit heading off is gone once it is out of sight and a way off, or simply far. */
export function goneFromView(x, z, { px, pz, view = null, clear = 30, far = 160 }) {
  const d = Math.hypot(x - px, z - pz)
  if (d >= far) return true
  return d >= clear && (!view || outOfSight(x, z, view))
}
