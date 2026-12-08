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

/** Evenly spaced approach angles for multi-unit box attempts. */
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

/** Roster summary for snapshots / tests. */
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
 * @returns {{ keep: Array<{ id, slot }>, spawn: object[], leave: Array<string|number> }}
 */
export function reconcileRoster(units, roster) {
  const order = [...units.filter((unit) => !unit.leaving), ...units.filter((unit) => unit.leaving)]
  const taken = new Set()
  const keep = [], spawn = []
  for (const slot of roster) {
    const unit = order.find((candidate) => !taken.has(candidate.id) && candidate.kind === slot.kind)
    if (unit) { taken.add(unit.id); keep.push({ id: unit.id, slot }) } else spawn.push(slot)
  }
  const leave = units.filter((unit) => !taken.has(unit.id) && !unit.leaving).map((unit) => unit.id)
  return { keep, spawn, leave }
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

/**
 * Who a pedestrian makes room for (npc-sim's threatNear). An officer on foot,
 * or a patrol car pulled up or crawling, counts within the pedestrian's own
 * flee radius. A car driving past only counts up close: people step back off
 * the kerb, they don't run from traffic. Below `crawl` m/s a car counts in
 * full, past `cruise` only within `passing` metres, and in between it eases
 * from one to the other so a car slowing to a stop doesn't flick people away
 * at one exact speed. Drones don't count: one hovers over your shoulder
 * wherever you go, and people scattering from under it would follow you down
 * every street.
 */
export const POLICE_THREAT = { passing: 3.2, crawl: 3, cruise: 8 }

/** How far from a unit's centre a pedestrian with flee radius `radius` makes room for it (0: never). */
export function policeThreatReach(kind, speed, radius) {
  const r = Math.max(0, Number(radius) || 0)
  if (kind === 'foot') return r
  if (kind !== 'vehicle') return 0
  const passing = Math.min(r, POLICE_THREAT.passing)
  const t = Math.max(0, Math.min(1, (Math.abs(Number(speed) || 0) - POLICE_THREAT.crawl) / (POLICE_THREAT.cruise - POLICE_THREAT.crawl)))
  return r + (passing - r) * t
}

/**
 * The nearest unit still on the chase that a pedestrian at (x, z) with flee
 * radius `radius` would make room for, as { kind, x, z, yaw, speed, distance,
 * reach }, or null. Units heading off (`leaving`) are done with you and
 * don't count.
 * No allocation unless one is near: it runs per pedestrian per step.
 */
export function nearestPoliceThreat(units, x, z, radius) {
  let best = null, bestDistance = Infinity, bestReach = 0
  for (const unit of units) {
    if (!unit.active || unit.leaving) continue
    const reach = policeThreatReach(unit.kind, unit.speed, radius)
    if (reach <= 0) continue
    const dx = unit.x - x, dz = unit.z - z
    if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue
    const distance = Math.hypot(dx, dz)
    if (distance < reach && distance < bestDistance) { best = unit; bestDistance = distance; bestReach = reach }
  }
  return best ? { kind: best.kind, x: best.x, z: best.z, yaw: best.yaw || 0, speed: best.speed || 0, distance: bestDistance, reach: bestReach } : null
}

/** A unit heading off is gone once it is out of sight and a way off, or simply far. */
export function goneFromView(x, z, { px, pz, view = null, clear = 30, far = 160 }) {
  const d = Math.hypot(x - px, z - pz)
  if (d >= far) return true
  return d >= clear && (!view || outOfSight(x, z, view))
}
