/**
 * Street traffic: connected lane paths, car-following and intersections that
 * let every movement through that does not cross another. No rendering or
 * storage.
 *
 * Each car follows its lane with the Intelligent Driver Model (smooth
 * following, stopping at lines, pulling away), scanning ahead along its own
 * path, through the curve of a turn, for cars, people and parked rides. At a
 * junction a car asks for a grant for its movement (approach, turn, exit).
 * Movements whose paths never come close go together: opposite straights
 * share a green, a platoon follows its leader through, and a left turn waits
 * for oncoming traffic. A car enters only when its exit has room for it and
 * for every car granted to the same exit ahead of it, so a junction never
 * jams. A car that is shunted leaves its lane, slides to a stop, and either
 * eases back into its lane or is left where it stopped.
 */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const nodeId = (point) => `${point.x}|${point.z}`
const edgeId = (a, b) => [a, b].sort().join('>')
function random(fleet) { fleet.seed = (Math.imul(fleet.seed, 1664525) + 1013904223) >>> 0; return fleet.seed / 4294967296 }
function hash(text) { let n = 2166136261; for (const char of String(text)) n = Math.imul(n ^ char.charCodeAt(0), 16777619); return n >>> 0 }

/** The whole configured fleet must fit a shared route, including shape jitter. */
export function trafficEnvelope(archetypes, ids) {
  const envelope = { width: 0, length: 0 }
  for (const id of ids || []) {
    const arch = archetypes?.[id]
    for (const axis of ['width', 'length']) {
      const value = arch?.silhouette?.[axis]
      const jitter = Math.abs(arch?.jitter?.[axis] || 0)
      if (Number.isFinite(value) && value > 0 && Number.isFinite(jitter)) envelope[axis] = Math.max(envelope[axis], value * (1 + jitter))
    }
  }
  return { width: envelope.width || 1.9, length: envelope.length || 4.6 }
}

/**
 * Park parallel to the kerb, only on a straight with room to pass in
 * either direction. Keep the entire approach clear, including the space
 * needed for a truck to pull back in before the intersection (tryPass).
 */
export function parkingPose(segment, spot, body, parking) {
  const horizontal = segment.horizontal
  const along = horizontal ? spot.x : spot.z
  const a = horizontal ? segment.ax : segment.az
  const b = horizontal ? segment.bx : segment.bz
  if (along < Math.min(a, b) + parking.junctionClearance ||
      along > Math.max(a, b) - parking.junctionClearance) return null
  const side = Math.sign(horizontal ? spot.z - segment.az : spot.x - segment.ax) || 1
  const offset = segment.halfWidth - body.width / 2 - parking.curbGap
  return horizontal
    ? { x: along, z: segment.az + side * offset, yaw: Math.PI / 2 }
    : { x: segment.ax + side * offset, z: along, yaw: 0 }
}

/** Test the actual two lane centre lines; never invent a shifted safe route. */
export function trafficSegmentClear(segment, cfg, body, clearPose) {
  if (!(segment.length > 0)) return false
  const offset = Math.min(cfg.laneOffset, segment.halfWidth - 1.25)
  if (offset + body.width / 2 + .08 > segment.halfWidth) return false
  const dx = (segment.bx - segment.ax) / segment.length, dz = (segment.bz - segment.az) / segment.length
  // The earlier 8m samples could step over an entire pole between car probes.
  const count = Math.ceil(segment.length / Math.max(1, Math.min(2, body.width)))
  for (let i = 1; i < count; i++) for (const sign of [-1, 1]) {
    const pose = { x: segment.ax + dx * segment.length * i / count - dz * offset * sign, z: segment.az + dz * segment.length * i / count + dx * offset * sign, yaw: Math.atan2(dx, dz) }
    if (!clearPose(pose, body)) return false
  }
  return true
}

/** Oriented footprints plus clearance, including long parked trucks and turns. */
export function trafficBodiesOverlap(a, b, clearance = .55) {
  const dimensions = object => ({ width: object.width || object.mesh?.userData?.width || 1.8, length: object.length || object.mesh?.userData?.length || 4.5 })
  const aa = dimensions(a), bb = dimensions(b), ay = a.yaw || 0, by = b.yaw || 0
  for (const yaw of [ay, by]) for (const [x, z] of [[Math.sin(yaw), Math.cos(yaw)], [Math.cos(yaw), -Math.sin(yaw)]]) {
    const extent = (size, angle) => Math.abs(x * Math.sin(angle) + z * Math.cos(angle)) * size.length / 2 + Math.abs(x * Math.cos(angle) - z * Math.sin(angle)) * size.width / 2
    if (Math.abs((a.x - b.x) * x + (a.z - b.z) * z) >= extent(aa, ay) + extent(bb, by) + clearance) return false
  }
  return true
}

export function trafficNetwork(graph, allowed = () => true) {
  const nodes = new Map(), edges = new Map()
  for (const segment of graph.segments || []) {
    if (segment.length < 18 || !Number.isFinite(segment.halfWidth) || segment.halfWidth < 2.8 || !allowed(segment)) continue
    const edge = { ...segment, id: edgeId(segment.a, segment.b) }
    edges.set(edge.id, edge)
    for (const [id, x, z] of [[edge.a, edge.ax, edge.az], [edge.b, edge.bx, edge.bz]]) {
      if (!nodes.has(id)) nodes.set(id, { id, x, z, edges: [] })
      nodes.get(id).edges.push(edge)
    }
  }
  return { nodes, edges }
}
function between(network, a, b) { return network.edges.get(edgeId(a, b)) }
function other(edge, id) { return edge.a === id ? edge.b : edge.a }
function outgoing(fleet, from, at) {
  const choices = fleet.network.nodes.get(at)?.edges.filter((edge) => {
    const next = other(edge, at)
    return next !== from && fleet.network.nodes.get(next).edges.length > 1 && (!fleet.through || fleet.through.has(`${at}>${next}`))
  }) || []
  if (!choices.length) return null
  return other(choices[Math.floor(random(fleet) * choices.length)], at)
}
/**
 * Directed lane edges a car can always leave again without a U-turn. Pruning
 * to a fixed point removes every road that can only end in a cul-de-sac, so
 * no car is ever routed somewhere it cannot drive out of.
 */
function throughEdges(network) {
  const through = new Set()
  for (const edge of network.edges.values()) { through.add(`${edge.a}>${edge.b}`); through.add(`${edge.b}>${edge.a}`) }
  for (let changed = true; changed;) {
    changed = false
    for (const key of through) {
      const [from, to] = key.split('>')
      const onward = network.nodes.get(to).edges.some((edge) => { const next = other(edge, to); return next !== from && through.has(`${to}>${next}`) })
      if (!onward) { through.delete(key); changed = true }
    }
  }
  return through
}
function lane(edge, cfg) { return Math.min(cfg.laneOffset, edge.halfWidth - 1.25) }
function junctionTrim(network, id, cfg) { return Math.max(...network.nodes.get(id).edges.map((edge) => edge.halfWidth)) + cfg.junctionMargin }
const append = (list, p) => { const prev = list.at(-1); if (!prev || distance(prev, p) > 0.0001) list.push({ ...p, distance: (prev?.distance || 0) + (prev ? distance(prev, p) : 0) }) }

export function trafficPath(network, from, to, next, cfg) {
  const a = network.nodes.get(from), b = network.nodes.get(to), edge = between(network, from, to)
  if (!a || !b || !edge) return null
  const dx = (b.x - a.x) / edge.length, dz = (b.z - a.z) / edge.length
  const off = lane(edge, cfg), trimA = Math.min(edge.length / 3, junctionTrim(network, from, cfg)), trimB = Math.min(edge.length / 3, junctionTrim(network, to, cfg))
  const start = { x: a.x + dx * trimA - dz * off, z: a.z + dz * trimA + dx * off }
  const stop = { x: b.x - dx * trimB - dz * off, z: b.z - dz * trimB + dx * off }
  const points = []; append(points, start); append(points, stop)
  const entry = points.at(-1).distance
  let turn = 'end'
  if (next) {
    const c = network.nodes.get(next), following = between(network, to, next)
    if (!c || !following || next === from) return null
    const ux = (c.x - b.x) / following.length, uz = (c.z - b.z) / following.length
    const nextOff = lane(following, cfg), trimC = Math.min(following.length / 3, junctionTrim(network, to, cfg))
    const end = { x: b.x + ux * trimC - uz * nextOff, z: b.z + uz * trimC + ux * nextOff }
    // Tangents meet in the intersection; straight paths interpolate any lane-width change.
    const turning = Math.abs(dx * uz - dz * ux) > 0.1
    // Cars keep right, so a turn across oncoming traffic bends toward a negative cross product.
    turn = !turning ? 'straight' : dx * uz - dz * ux < 0 ? 'left' : 'right'
    const control = { x: b.x - dz * off - uz * nextOff, z: b.z + dx * off + ux * nextOff }
    for (let i = 1; i <= 18; i++) {
      const t = i / 18, u = 1 - t
      append(points, turning ? { x: u * u * stop.x + 2 * u * t * control.x + t * t * end.x, z: u * u * stop.z + 2 * u * t * control.z + t * t * end.z } : { x: stop.x + (end.x - stop.x) * t, z: stop.z + (end.z - stop.z) * t })
    }
  }
  return { from, to, next, edge, points, entry, length: points.at(-1).distance, turn, key: `${from}>${to}>${next}` }
}
export function trafficPose(path, at) {
  const d = clamp(at, 0, path.length)
  const i = Math.max(1, path.points.findIndex((point) => point.distance >= d))
  const a = path.points[i - 1], b = path.points[i], length = b.distance - a.distance
  const t = length ? (d - a.distance) / length : 0
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) }
}
/** Where a car sits at a distance along its path: past the end it carries on straight, and a lane offset pushes it toward the centre line. */
function carPose(car, at = car.progress, offset = car.offset || 0) {
  const pose = trafficPose(car.path, at)
  const beyond = at - car.path.length
  if (beyond > 0) { pose.x += Math.sin(pose.yaw) * beyond; pose.z += Math.cos(pose.yaw) * beyond }
  if (offset) { pose.x += Math.cos(pose.yaw) * offset; pose.z -= Math.sin(pose.yaw) * offset }
  return pose
}
export function createTrafficFleet(graph, cfg, seed = 'city', count = cfg.count.desktop, allowed) {
  const fleet = { network: trafficNetwork(graph, allowed), cars: [], reservations: new Map(), conflicts: new Map(), time: 0, seed: hash(seed), traversals: 0 }
  fleet.through = throughEdges(fleet.network)
  const choices = [...fleet.network.edges.values()].filter((edge) => fleet.network.nodes.get(edge.a).edges.length > 1 || fleet.network.nodes.get(edge.b).edges.length > 1)
  if (!choices.length) return fleet
  for (let i = 0; i < count; i++) {
    const opening = i === 0 && cfg.opening ? between(fleet.network, nodeId(cfg.opening.from), nodeId(cfg.opening.to)) : null
    let made = false
    for (let tries = 0; tries < 100 && !made; tries++) {
      const edge = opening && tries === 0 ? opening : choices[Math.floor(random(fleet) * choices.length)]
      let from = random(fleet) < 0.5 ? edge.a : edge.b
      if (opening && tries === 0) from = nodeId(cfg.opening.from)
      let to = other(edge, from)
      if (fleet.network.nodes.get(to).edges.length < 2 || !fleet.through.has(`${from}>${to}`)) { const old = from; from = to; to = old }
      if (!fleet.through.has(`${from}>${to}`)) continue
      const next = outgoing(fleet, from, to)
      if (!next) continue
      const path = trafficPath(fleet.network, from, to, next, cfg)
      const progress = path.entry * (opening && tries === 0 ? cfg.opening.fraction : 0.05 + random(fleet) * 0.72)
      const pose = trafficPose(path, progress)
      if (fleet.cars.some((car) => distance(pose, car) < 12)) continue
      // Every driver keeps a slightly different pace (seeded apart from placement).
      const drive = 0.9 + (hash(`${seed}:drive:${i}`) % 1000) / 1000 * 0.2
      fleet.cars.push({ id: `traffic-${i}`, ...pose, path, progress, speed: 0, width: 1.8, length: 4.4, active: true, claimed: false, waiting: 0, arrival: null, junctions: 0, reason: null, drive, offset: 0, offsetTarget: 0, yawOffset: 0, shove: null })
      made = true
    }
  }
  return fleet
}
export function trafficSignal(fleet, node, cfg) {
  if (fleet.network.nodes.get(node).edges.length < 3) return 'all'
  const span = cfg.greenSeconds + cfg.allRedSeconds
  const phase = (fleet.time + hash(node) % 11) % (span * 2)
  if (phase % span >= cfg.greenSeconds) return 'red'
  return phase < span ? 'horizontal' : 'vertical'
}
function obstructionGap(car, obstacle) {
  const dx = obstacle.x - car.x, dz = obstacle.z - car.z
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw)
  const forward = dx * fx + dz * fz
  if (forward < -0.1) return Infinity
  const angle = (obstacle.yaw || 0) - car.yaw
  const width = obstacle.width ? obstacle.width / 2 : obstacle.radius || 0.45
  const length = obstacle.length ? obstacle.length / 2 : obstacle.radius || 0.45
  const side = Math.abs(dx * fz - dz * fx)
  if (side > car.width / 2 + Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * length + 0.35) return Infinity
  return forward - car.length / 2 - Math.abs(Math.cos(angle)) * length - Math.abs(Math.sin(angle)) * width
}
/** The exit must hold this car and every car already granted the same exit ahead of it. */
function downstreamClear(fleet, car, obstacles, cfg, ahead = 0) {
  const end = trafficPose(car.path, car.path.length)
  const probe = { ...car, ...end }
  const need = (car.length + cfg.gap) * (1 + ahead)
  return [...fleet.cars.filter((other) => other.active && other.id !== car.id), ...obstacles].every((other) => obstructionGap(probe, other) > need)
}

/** Closest approach of two segments, for the paths two movements trace through a junction. */
function segmentGap(p1, p2, q1, q2) {
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x)
  const d1 = cross(q1, q2, p1), d2 = cross(q1, q2, p2), d3 = cross(p1, p2, q1), d4 = cross(p1, p2, q2)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0
  const toSegment = (p, a, b) => {
    const vx = b.x - a.x, vz = b.z - a.z, length = vx * vx + vz * vz
    const t = length ? clamp(((p.x - a.x) * vx + (p.z - a.z) * vz) / length, 0, 1) : 0
    return Math.hypot(p.x - a.x - vx * t, p.z - a.z - vz * t)
  }
  return Math.min(toSegment(p1, q1, q2), toSegment(p2, q1, q2), toSegment(q1, p1, p2), toSegment(q2, p1, p2))
}
function junctionLine(path) {
  if (!path.junctionLine) path.junctionLine = path.points.filter((point) => point.distance >= path.entry - 0.5)
  return path.junctionLine
}
/** Two movements conflict when their paths through the junction ever come closer than two half cars. Cars from the same approach lane keep their queue order instead. */
function movementsConflict(fleet, a, b, clearance) {
  if (a.from === b.from && a.to === b.to) return false
  const key = a.key < b.key ? `${a.key}|${b.key}` : `${b.key}|${a.key}`
  let hit = fleet.conflicts.get(key)
  if (hit === undefined) {
    hit = false
    const la = junctionLine(a), lb = junctionLine(b)
    for (let i = 1; i < la.length && !hit; i++) for (let j = 1; j < lb.length && !hit; j++) hit = segmentGap(la[i - 1], la[i], lb[j - 1], lb[j]) < clearance
    fleet.conflicts.set(key, hit)
  }
  return hit
}

/**
 * The nearest thing on the path ahead — along the lane and through the curve
 * of a turn, not just straight off the nose — as the bumper gap to it and its
 * speed along the path.
 */
function pathScan(car, live, obstacles, lookahead, offset = car.offset || 0, ignore = null) {
  const reach = lookahead + 8
  const candidates = []
  for (const list of [live, obstacles]) for (const other of list) {
    if (other === car || other.id === car.id || (ignore && other.id === ignore)) continue
    if (Math.abs(other.x - car.x) < reach && Math.abs(other.z - car.z) < reach) candidates.push(other)
  }
  if (!candidates.length) return null
  const step = 1.25
  const seen = new Set()
  let best = null
  for (let s = 0; s <= lookahead && seen.size < candidates.length; s += step) {
    const pose = carPose(car, car.progress + s, offset)
    const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw)
    for (const other of candidates) {
      if (seen.has(other)) continue
      const dx = other.x - pose.x, dz = other.z - pose.z
      if (dx * dx + dz * dz > 64) continue
      const along = dx * fx + dz * fz
      // Positive toward the car's left, which is the middle of the road.
      const signedSide = dx * fz - dz * fx
      const side = Math.abs(signedSide)
      const angle = (other.yaw || 0) - pose.yaw
      const halfLength = other.length ? other.length / 2 : other.radius || 0.45
      const halfWidth = other.width ? other.width / 2 : other.radius || 0.45
      const extentAlong = Math.abs(Math.cos(angle)) * halfLength + Math.abs(Math.sin(angle)) * halfWidth
      const extentSide = Math.abs(Math.sin(angle)) * halfLength + Math.abs(Math.cos(angle)) * halfWidth
      if (side > car.width / 2 + extentSide + 0.3) continue
      // At the car itself only what is level with or ahead of its centre counts.
      if (s === 0 ? along < -0.1 || along > step / 2 + extentAlong : Math.abs(along) > step / 2 + extentAlong) continue
      seen.add(other)
      const gap = Math.max(0, s + along - car.length / 2 - extentAlong)
      if (!best || gap < best.gap) {
        const pedestrian = other.type === 'pedestrian'
        // Standing still and not part of the flow: a parked, abandoned or blocking car.
        const standing = !pedestrian && !live.includes(other) && (other.speed || 0) < 0.3
        // Where it sits across the road, measured from this car's lane centre.
        const laneSide = signedSide + offset
        best = { gap, speed: Math.max(0, (other.speed || 0) * Math.cos(angle)), pedestrian, standing, id: other.id, extentAlong, extentSide, side: laneSide }
      }
    }
  }
  return best
}

export function claimTrafficCar(fleet, id) {
  const car = fleet.cars.find((item) => item.id === id)
  if (!car || car.claimed) return false
  car.claimed = true; car.active = false; car.speed = 0
  fleet.reservations.delete(id)
  return true
}

/**
 * Shunts a car out of its lane, as when another car rams it: it slides with
 * the impulse and spins, then recovers. Speeds in m/s, spin in rad/s.
 */
export function shoveTrafficCar(fleet, id, vx, vz, spin = 0, source = null) {
  const car = fleet.cars.find((item) => item.id === id)
  if (!car || !car.active || car.claimed) return false
  if (car.shove) {
    // Hit again before it stopped: the second push adds to the first.
    Object.assign(car.shove, { vx: car.shove.vx + vx, vz: car.shove.vz + vz, spin: clamp(car.shove.spin + spin, -3, 3), time: 0, source })
    return true
  }
  const pose = carPose(car)
  // Hand the lane pose over to free motion: the car keeps its forward roll.
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw)
  car.shove = { x: car.x, z: car.z, yaw: car.yaw, vx: vx + fx * car.speed, vz: vz + fz * car.speed, spin, lane: pose, time: 0, source }
  car.speed = 0
  fleet.reservations.delete(id)
  return true
}

/** One step of a shunted car's slide, then the decision to rejoin the lane or stay put. */
function slide(fleet, car, h, cfg, blocked, live, obstacles) {
  const shove = car.shove
  shove.time += h
  const friction = cfg.slideFriction ?? 7
  const speed = Math.hypot(shove.vx, shove.vz)
  const slowed = Math.max(0, speed - friction * h)
  if (speed > 1e-6) { shove.vx *= slowed / speed; shove.vz *= slowed / speed }
  shove.spin *= Math.exp(-4 * h)
  const next = { x: shove.x + shove.vx * h, z: shove.z + shove.vz * h, yaw: shove.yaw + shove.spin * h }
  // Walls and other cars stop the slide; the car that did the shunting is
  // still touching at the start and is moving on, so it does not.
  const body = { x: next.x, z: next.z, yaw: next.yaw, width: car.width, length: car.length }
  const hitsCar = [...live, ...obstacles].find((other) => other !== car && other.id !== car.id && other.id !== shove.source && Math.abs(other.x - next.x) < 9 && Math.abs(other.z - next.z) < 9 && (other.radius ? Math.hypot(other.x - next.x, other.z - next.z) < other.radius + car.width / 2 : trafficBodiesOverlap(body, other, 0)))
  if (hitsCar || blocked(next, car)) {
    // What speed it had left goes into whatever it met (traffic.js passes it on).
    if (slowed > 1.2) (fleet.knocks ||= []).push({ car, other: hitsCar || null, vx: shove.vx, vz: shove.vz })
    shove.vx = shove.vz = 0; shove.spin = 0
  }
  else Object.assign(shove, next)
  car.x = shove.x; car.z = shove.z; car.yaw = shove.yaw
  car.reason = 'shunted'; car.waiting += h
  if (slowed > 0.25 || Math.abs(shove.spin) > 0.2 || shove.time < 0.4) return
  if (car.limp === 0) { car.shove = null; car.active = false; car.speed = 0; car.abandoned = true; return } // it won't start again
  // Settled: rejoin the lane from here if the car is still roughly in it and
  // facing its way, easing back over the next few metres; otherwise the
  // driver gives up and the car stays where it stopped, as a parked car.
  let bestAt = car.progress, best = Infinity
  // A rear-end shove sends a car a long way down its own lane, so search well ahead.
  for (let at = Math.max(0, car.progress - 8); at <= Math.min(car.path.length, car.progress + 40); at += 0.5) {
    const pose = trafficPose(car.path, at), d = Math.hypot(pose.x - car.x, pose.z - car.z)
    if (d < best) { best = d; bestAt = at }
  }
  const lanePose = trafficPose(car.path, bestAt)
  const yawError = Math.atan2(Math.sin(car.yaw - lanePose.yaw), Math.cos(car.yaw - lanePose.yaw))
  const side = (car.x - lanePose.x) * Math.cos(lanePose.yaw) - (car.z - lanePose.z) * Math.sin(lanePose.yaw)
  car.shove = null
  if (best > (cfg.rejoinDistance ?? 2.6) || Math.abs(yawError) > 0.8) { car.active = false; car.speed = 0; car.abandoned = true; return }
  car.progress = bestAt; car.offset = side; car.offsetTarget = 0; car.yawOffset = yawError; car.speed = 0; car.waiting = 0
}

/** Never enter a junction until the movement is clear and the exit has room. */
export function stepTraffic(fleet, cfg, dt, obstacles = [], blocked = () => false) {
  if (!Number.isFinite(dt) || dt <= 0) return
  fleet.conflicts ||= new Map()
  const clearance = cfg.conflictClearance ?? 2.7
  for (let remaining = Math.min(dt, 0.25); remaining > 0.000001;) {
    const h = Math.min(0.05, remaining); remaining -= h; fleet.time += h
    const live = fleet.cars.filter((car) => car.active)
    const byId = new Map(live.map((car) => [car.id, car]))
    // A grant lapses once its car has left that approach, was shunted, or gave
    // up waiting short of the line (someone crossing in front of it, say).
    for (const [id, node] of fleet.reservations) {
      const owner = byId.get(id)
      if (!owner || owner.shove || owner.path.to !== node || (owner.waiting > 4 && owner.progress < owner.path.entry - 0.5)) { fleet.reservations.delete(id); if (owner) owner.arrival = fleet.time }
    }
    const holders = new Map()
    for (const [id, node] of fleet.reservations) { if (!holders.has(node)) holders.set(node, []); holders.get(node).push(byId.get(id)) }
    const requests = live.filter((car) => !car.shove && car.path.next && !fleet.reservations.has(car.id) && car.path.entry - car.progress < Math.max(16, car.speed * 3))
    for (const car of requests) if (car.arrival === null) car.arrival = fleet.time
    const allowed = (car) => { const signal = trafficSignal(fleet, car.path.to, cfg); return signal === 'all' || signal === (car.path.edge.horizontal ? 'horizontal' : 'vertical') }
    // Straights and right turns go before left turns across them; a car that
    // has waited a whole cycle goes first so nobody starves.
    const rank = (car) => fleet.time - car.arrival > (cfg.starveSeconds ?? 18) ? -1 : car.path.turn === 'left' ? 1 : 0
    const eta = (car) => Math.max(0, car.path.entry - car.progress) / Math.max(car.speed, 1.5)
    requests.sort((a, b) => rank(a) - rank(b) || a.arrival - b.arrival || a.id.localeCompare(b.id))
    for (const car of requests) {
      if (!allowed(car)) continue
      const node = car.path.to, granted = holders.get(node) || []
      if (granted.some((other) => movementsConflict(fleet, car.path, other.path, clearance))) continue
      if (requests.some((other) => other !== car && other.path.to === node && !fleet.reservations.has(other.id) && rank(other) < rank(car) && allowed(other) && eta(other) < 3 && movementsConflict(fleet, car.path, other.path, clearance))) continue
      const ahead = granted.filter((other) => other.path.next === car.path.next).length
      if (!downstreamClear(fleet, car, obstacles, cfg, ahead)) continue
      fleet.reservations.set(car.id, node); granted.push(car); holders.set(node, granted)
    }
    // Plan every car from the same pre-step poses so array order cannot make cars pass through each other.
    const moves = []
    for (const car of live) {
      if (car.shove) { moves.push({ car, shoved: true }); continue }
      moves.push(planMove(fleet, car, live, obstacles, blocked, cfg, h))
    }
    for (const move of moves) {
      const { car } = move
      if (move.shoved) { slide(fleet, car, h, cfg, blocked, live, obstacles); continue }
      const { delta, speed, reason } = move
      car.speed = speed; car.reason = reason; car.progress += delta
      car.waiting = car.speed < 0.1 ? car.waiting + h : 0
      let steerOut = 0
      if (car.lateralMode === 'pass') {
        // Passing: steer out and back like a driver, faster the faster it rolls.
        const rate = Math.min(1.6, 0.35 + 0.5 * car.speed) * h
        const shift = clamp((car.offsetTarget || 0) - car.offset, -rate, rate)
        car.offset += shift
        steerOut = Math.atan2(shift / h, Math.max(car.speed, 1.2))
        if (!car.pass && Math.abs(car.offset) < 0.02) { car.offset = 0; car.lateralMode = null }
        if (car.pass?.phase === 'back' && Math.abs(car.offset) < 0.02) { car.offset = 0; car.pass = null; car.lateralMode = null }
      } else if (car.offset || car.yawOffset) {
        // A car easing back into its lane after a shunt straightens out over a few metres.
        const ease = Math.min(1, (delta + h * 0.4) / 5)
        car.offset += (car.offsetTarget - car.offset) * ease
        car.yawOffset *= 1 - ease
        if (Math.abs(car.offset - car.offsetTarget) < 0.01) car.offset = car.offsetTarget
        if (Math.abs(car.yawOffset) < 0.002) car.yawOffset = 0
      }
      car.steerOut = (car.steerOut || 0) + (clamp(steerOut, -0.5, 0.5) - (car.steerOut || 0)) * Math.min(1, h * 6)
      if (Math.abs(car.steerOut) < 0.001) car.steerOut = 0
      const pose = carPose(car)
      car.x = pose.x; car.z = pose.z; car.yaw = pose.yaw + (car.yawOffset || 0) + car.steerOut
      if (car.progress < car.path.length - 0.001) continue
      if (fleet.reservations.get(car.id) === car.path.to) fleet.reservations.delete(car.id)
      car.junctions++; fleet.traversals++; car.arrival = null
      if (!car.path.next) { car.active = false; car.speed = 0; continue }
      const leftover = Math.max(0, car.progress - car.path.length)
      const from = car.path.to, to = car.path.next, next = outgoing(fleet, from, to)
      car.path = trafficPath(fleet.network, from, to, next, cfg)
      if (!car.path) { car.active = false; car.speed = 0; continue }
      car.progress = Math.min(leftover, car.path.entry)
      const start = carPose(car)
      car.x = start.x; car.z = start.z; car.yaw = start.yaw + (car.yawOffset || 0)
    }
  }
}

/**
 * Starts a pass round a car parked in this lane, using the other lane, only
 * when it is clear from behind this car to well past the pass and nothing
 * solid is in the way. Never into a junction, never round a queue.
 */
function tryPass(car, hit, live, obstacles, blocked, cfg) {
  const offset = 2 * lane(car.path.edge, cfg)
  const obstacleRear = car.progress + car.length / 2 + hit.gap
  const end = obstacleRear + 2 * hit.extentAlong + car.length / 2 + 3
  if (end + 10 > car.path.entry - 4) return false
  // How far out this car must be before its nose reaches the parked car.
  const clearOffset = hit.side + hit.extentSide + car.width / 2 + 0.35
  if (clearOffset > offset + 0.01) return false
  const others = [...live, ...obstacles].filter((other) => other !== car && other.id !== car.id && other.id !== hit.id)
  const probe = { ...car, offset }
  for (let s = -8; s <= end - car.progress + 40; s += 2) {
    const pose = carPose(probe, car.progress + s)
    if (s >= 0 && s <= end - car.progress && blocked(pose, car)) return false
    const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw)
    for (const other of others) {
      const dx = other.x - pose.x, dz = other.z - pose.z
      if (dx * dx + dz * dz > 49) continue
      const reach = other.radius || Math.max(other.width || 1.8, other.length || 4.5) / 2
      if (Math.abs(dx * fz - dz * fx) < car.width / 2 + reach + 0.4 && Math.abs(dx * fx + dz * fz) < 1 + reach) return false
    }
  }
  car.pass = { offset, end, clearOffset, obstacleRear, obstacle: hit.id, phase: 'out', wait: 0, edge: car.path.edge.id, from: car.path.from, zone: carPose(car, end + car.length / 2 + 2, 0) }
  car.offsetTarget = offset
  car.lateralMode = 'pass'
  car.blockedFor = 0
  return true
}

/** Intelligent Driver Model: cruise, follow, and stop at lines and for obstacles, smoothly. */
function planMove(fleet, car, live, obstacles, blocked, cfg, h) {
  const accel = cfg.acceleration * (car.automatic ? .88 : 1), comfort = cfg.comfortBraking ?? 3, emergency = cfg.emergencyBraking ?? 9
  const headway = (cfg.headway ?? 1.2) + (car.automatic ? .35 : 0), standstillGap = cfg.standstill ?? 2
  const v = car.speed
  // Passing a stopped car (see tryPass): pull out, go by, pull back in.
  const pass = car.pass
  let scanOffset = car.offset || 0, ignore = null, cap = Infinity
  if (pass) {
    if (pass.phase === 'out' && Math.abs(car.offset - pass.offset) < 0.3) pass.phase = 'by'
    if (pass.phase === 'by' && car.progress >= pass.end) { pass.phase = 'back'; car.offsetTarget = 0 }
    if (pass.phase === 'out') {
      cap = 1.8
      // Once far enough out to clear it, the passed car no longer blocks the nose.
      if (Math.abs(car.offset) >= pass.clearOffset) ignore = pass.obstacle
    } else if (pass.phase === 'by') { scanOffset = pass.offset; ignore = pass.obstacle; cap = cfg.passSpeed ?? 6 }
    else cap = 5
  }
  const cruise = Math.min(cap, (car.path.edge.local ? cfg.localSpeed : cfg.speed) * (car.drive || 1) * (car.limp ?? 1))
  let a = accel * (1 - (v / Math.max(cruise, 0.1)) ** 4)
  let reason = null
  // Slow into a turn so the curve begins at the turn speed, braking comfortably.
  if (car.path.turn === 'left' || car.path.turn === 'right') {
    const turnSpeed = car.path.turn === 'left' ? (cfg.leftTurnSpeed ?? cfg.turnSpeed) : cfg.turnSpeed
    const toCurve = car.path.entry - car.progress
    if (v > turnSpeed) a = Math.min(a, toCurve > 0.5 ? -(v * v - turnSpeed * turnSpeed) / (2 * toCurve) : -comfort)
  }
  // What to stop for: the stop line without a grant, or the nearest thing on the path.
  let gap = Infinity, leadSpeed = 0, standstill = standstillGap
  const granted = fleet.reservations.get(car.id) === car.path.to
  if (!car.path.next || !granted) { gap = Math.max(0, car.path.entry - car.progress); standstill = car.path.next ? 0.3 : 0; reason = 'intersection' }
  // A lane with nowhere to go (only if routing ever allows one): roll to its end and park.
  if (!car.path.next && gap < 0.25 && v < 1) return { car, delta: gap, speed: 0, reason }
  const lookahead = Math.max(14, v * headway + v * v / (2 * comfort) + 10)
  const hit = pathScan(car, live, obstacles, lookahead, scanOffset, ignore)
  if (hit && hit.gap < gap) {
    gap = hit.gap; leadSpeed = hit.speed; standstill = standstillGap; reason = hit.pedestrian ? 'pedestrian' : 'traffic'
    // Pulling out round it: creep up close while steering out.
    if (pass?.phase === 'out' && hit.id === pass.obstacle) standstill = 0.5
  }
  // A car passing the other way owns its stretch of this lane until it is back on its side.
  for (const other of live) {
    const theirs = other.pass
    if (!theirs || other === car || theirs.edge !== car.path.edge.id || theirs.from !== car.path.to) continue
    const start = trafficPose(car.path, 0)
    const at = (theirs.zone.x - start.x) * Math.sin(start.yaw) + (theirs.zone.z - start.z) * Math.cos(start.yaw)
    const front = car.progress + car.length / 2
    if (front < at + 0.5 && at - front - 1 < gap) { gap = Math.max(0, at - front - 1); leadSpeed = 0; standstill = 0.5; reason = 'yield' }
  }
  if (pass && pass.phase !== 'back') {
    // Something came into the other lane before we reached the parked car: give up and pull back in.
    pass.wait = v < 0.3 && hit && hit.id !== pass.obstacle ? pass.wait + h : 0
    if (pass.wait > 2.5 && car.progress + car.length / 2 < pass.obstacleRear - 0.3) { car.pass = null; car.offsetTarget = 0 }
  }
  // Stuck behind a car that is not going anywhere: go round it when the way is clear.
  if (!car.pass && hit?.standing && v < 0.3 && hit.gap < 6 && hit.gap <= gap + 0.01) {
    car.blockedFor = (car.blockedFor || 0) + h
    if (car.blockedFor > (cfg.passAfter ?? 2.5)) tryPass(car, hit, live, obstacles, blocked, cfg)
  } else if (!car.pass) car.blockedFor = 0
  // A solid fixture on the way is spotted a braking distance ahead, not one step ahead.
  if (v > 0.5) {
    const probeAt = Math.min(v * v / (2 * comfort) + 3, lookahead)
    if (probeAt - car.length / 2 < gap && blocked(carPose(car, car.progress + probeAt), car)) { gap = Math.max(0, probeAt - car.length / 2 - 1); leadSpeed = 0; standstill = 0.5; reason = 'obstacle' }
  }
  if (Number.isFinite(gap)) {
    const desired = standstill + Math.max(0, v * headway + v * (v - leadSpeed) / (2 * Math.sqrt(accel * comfort)))
    a = Math.min(a, accel * (1 - (v / Math.max(cruise, 0.1)) ** 4 - (desired / Math.max(gap, 0.05)) ** 2))
    // Settled at the stop: hold still instead of creeping by millimetres.
    if (gap - standstill < 0.2 && v < 0.4 && a < accel * 0.35) return { car, delta: 0, speed: 0, reason }
  }
  a = clamp(a, -emergency, accel)
  let speed = Math.max(0, v + a * h)
  // Hard guarantees: never past the stop line, never into what is ahead.
  const room = !Number.isFinite(gap) ? Infinity : reason === 'intersection' ? gap : Math.max(0, gap - 0.25)
  const delta = Math.min(speed * h, room)
  if (delta < speed * h) speed = delta / h
  if (delta > 0 && blocked(carPose(car, car.progress + delta), car)) return { car, delta: 0, speed: 0, reason: 'obstacle' }
  return { car, delta, speed, reason }
}

export function trafficSummary(fleet) {
  return { active: fleet.cars.filter((car) => car.active).length, claimed: fleet.cars.filter((car) => car.claimed).length, waiting: fleet.cars.filter((car) => car.active && car.speed < 0.1).length, moving: fleet.cars.filter((car) => car.active && car.speed > 0.5).length, junctions: fleet.traversals, reservations: fleet.reservations.size, time: fleet.time }
}
