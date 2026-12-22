/**
 * RAFFI WORLD — how a pursuit car drives.
 *
 * It keeps to the streets: a route over the lane network to the street nearest
 * its target, steered by pure pursuit on the same car physics the player uses,
 * so it brakes for corners, runs wide if it overcooks one, bumps off walls and
 * other cars, makes a three-point turn when its target is behind it, and backs
 * out when it gets stuck. Only close in, with a clear line of sight, does it
 * leave the lanes and go straight for its target. No rendering or storage.
 */
import { stepVehicle } from '../engine/physics.js'
import { cameraBoomFraction } from '../engine/camera-obstruction.js'
import { trafficNetwork, trafficPath } from './traffic-core.js'
import { openGround, waysOn } from './route.js'

const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))

/**
 * The street network a pursuit car routes over. With lane settings it drives
 * the same lane curves as traffic, which keep clear of kerbs and of the
 * lights and poles on every corner.
 */
export function pursuitSpawn(nav, x, z, towardX, towardZ) {
  // A spawn on a street, facing along the shortest route to the player, clear
  // of the junction's lights and corners. (Facing the player in a straight
  // line could mean a U-turn first.)
  const node = nearestNode(nav, x, z)
  const goal = nearestNode(nav, towardX, towardZ)
  if (!node) return null
  let best = null, bestCost = Infinity
  for (const edge of node.edges) {
    const other = nav.network.nodes.get(edge.a === node.id ? edge.b : edge.a)
    const ux = (other.x - node.x) / edge.length, uz = (other.z - node.z) / edge.length
    const route = pursuitRoute(nav, other, goal)
    if (!route.length) continue
    let cost = edge.length
    for (let i = 1; i < route.length; i++) cost += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z)
    if (route.length > 1 && route[1].id === node.id) cost += 60
    if (cost < bestCost) { bestCost = cost; best = { ux, uz, edge } }
  }
  if (!best) return null
  const along = Math.min(best.edge.length * 0.4, best.edge.halfWidth + 9)
  const lane = Math.min(1.8, best.edge.halfWidth - 1.25)
  return { x: node.x + best.ux * along - best.uz * lane, z: node.z + best.uz * along + best.ux * lane, yaw: Math.atan2(best.ux, best.uz) }
}

export function createPursuitNav(graph, lanes = null) {
  const network = trafficNetwork(graph || { segments: [] })
  return { network, nodes: [...network.nodes.values()], lanes }
}

/** The street segment a point is on (within its kerbs and a little), or null. */
function streetOf(nav, p) {
  let best = null, bestD = Infinity
  for (const edge of nav.network.edges.values()) {
    const vx = edge.bx - edge.ax, vz = edge.bz - edge.az, length = vx * vx + vz * vz
    const t = length ? clamp(((p.x - edge.ax) * vx + (p.z - edge.az) * vz) / length, 0, 1) : 0
    const d = Math.hypot(edge.ax + vx * t - p.x, edge.az + vz * t - p.z)
    if (d < bestD && d < edge.halfWidth + 4) { bestD = d; best = edge }
  }
  return best
}

/** True when p lies along the street from a to b (between them, within a lane or two of it). */
function alongStreet(a, b, p, margin = 6) {
  const vx = b.x - a.x, vz = b.z - a.z, length = Math.hypot(vx, vz)
  if (length < 1e-6) return false
  const t = ((p.x - a.x) * vx + (p.z - a.z) * vz) / (length * length)
  return t > 0 && t < 1 && Math.abs((p.x - a.x) * vz - (p.z - a.z) * vx) / length < margin
}

/**
 * A drivable line along a node route: lane curves through each junction, then
 * the target. Route ends the car is already past, or that lie beyond the
 * target on its own street, are dropped, so it never doubles back to a node
 * just to come straight past again.
 */
function routeLine(nav, car, route, target, via = null) {
  route = route.slice()
  while (route.length >= 2 && alongStreet(route.at(-2), route.at(-1), target)) route.pop()
  while (route.length >= 2 && alongStreet(route[0], route[1], car)) route.shift()
  // Car (or the street it is heading out to) and target on the same street:
  // just drive along it.
  const street = via?.street || streetOf(nav, car)
  if (street && street === streetOf(nav, target)) route = []
  const line = [{ x: car.x, z: car.z }]
  if (via) line.push({ x: via.x, z: via.z })
  if (nav.lanes && route.length >= 2) {
    for (let i = 0; i + 1 < route.length; i++) {
      const path = trafficPath(nav.network, route[i].id, route[i + 1].id, route[i + 2]?.id || null, nav.lanes)
      if (!path) { line.push({ x: route[i + 1].x, z: route[i + 1].z }); continue }
      for (const point of path.points) line.push({ x: point.x, z: point.z })
    }
  } else {
    for (const node of route) line.push({ x: node.x, z: node.z })
  }
  line.push({ x: target.x, z: target.z })
  return line
}

function nearestNode(nav, x, z) {
  let best = null, bestD = Infinity
  for (const node of nav.nodes) {
    const d = (node.x - x) ** 2 + (node.z - z) ** 2
    if (d < bestD) { bestD = d; best = node }
  }
  return best
}

/**
 * Where a route should start: an end of the street the car is on, whichever
 * makes the cheaper trip, with turning back counted as a detour. (The nearest
 * node in a straight line can be on a side street, which sent the car off its
 * road and across a block.)
 */
function startNode(nav, car, goal, world = null) {
  let best = null, bestD = Infinity
  for (const edge of nav.network.edges.values()) {
    const vx = edge.bx - edge.ax, vz = edge.bz - edge.az, length = vx * vx + vz * vz
    const t = length ? clamp(((car.x - edge.ax) * vx + (car.z - edge.az) * vz) / length, 0, 1) : 0
    const d = Math.hypot(edge.ax + vx * t - car.x, edge.az + vz * t - car.z)
    if (d < bestD) { bestD = d; best = edge }
  }
  if (!best) return { node: nearestNode(nav, car.x, car.z), via: null }
  if (bestD > best.halfWidth + 8) return offStreetStart(nav, car, goal, world)
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw)
  let choice = null, cost = Infinity
  for (const id of [best.a, best.b]) {
    const node = nav.network.nodes.get(id)
    const behind = (node.x - car.x) * fx + (node.z - car.z) * fz < 0
    const trip = routeLength(pursuitRoute(nav, node, goal))
    if (trip === Infinity) continue
    const total = Math.hypot(node.x - car.x, node.z - car.z) + (behind ? 30 : 0) + trip
    if (total < cost) { cost = total; choice = node }
  }
  return { node: choice || nearestNode(nav, car.x, car.z), via: null }
}

/** Length of a node route; Infinity when there is none. */
function routeLength(route) {
  if (!route.length) return Infinity
  let total = 0
  for (let i = 1; i < route.length; i++) total += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z)
  return total
}

/**
 * Off the streets (a plaza, a car park): out to the nearest street it can
 * reach in a straight line, joining it in the lane for whichever way along
 * it makes the cheaper trip. (The nearest junction can be through a building.)
 */
function offStreetStart(nav, car, goal, world) {
  const way = waysOn([...nav.network.edges.values()], car, (a, b) => openGround(world, a, b))[0]
  if (!way) return { node: nearestNode(nav, car.x, car.z), via: null }
  let choice = null, cost = Infinity
  for (const id of [way.s.a, way.s.b]) {
    const node = nav.network.nodes.get(id)
    const total = Math.hypot(node.x - way.x, node.z - way.z) + routeLength(pursuitRoute(nav, node, goal))
    if (total < cost) { cost = total; choice = node }
  }
  if (!choice) return { node: nearestNode(nav, car.x, car.z), via: null }
  // Keep right, facing the way it will drive.
  const dx = choice.x - way.x, dz = choice.z - way.z, length = Math.hypot(dx, dz) || 1
  const lane = Math.min(1.8, way.s.halfWidth - 1.25)
  return { node: choice, via: { x: way.x - (dz / length) * lane, z: way.z + (dx / length) * lane, street: way.s } }
}

/** Shortest street route between two nodes (A*), as node positions. */
export function pursuitRoute(nav, from, to) {
  if (!from || !to) return []
  if (from === to) return [from]
  const open = new Map([[from.id, { node: from, g: 0, f: 0, parent: null }]])
  const closed = new Map()
  const h = (node) => Math.hypot(node.x - to.x, node.z - to.z)
  open.get(from.id).f = h(from)
  while (open.size) {
    let current = null
    for (const entry of open.values()) if (!current || entry.f < current.f) current = entry
    open.delete(current.node.id)
    closed.set(current.node.id, current)
    if (current.node === to) {
      const route = []
      for (let entry = current; entry; entry = entry.parent) route.unshift(entry.node)
      return route
    }
    for (const edge of current.node.edges) {
      const nextId = edge.a === current.node.id ? edge.b : edge.a
      if (closed.has(nextId)) continue
      const next = nav.network.nodes.get(nextId)
      const g = current.g + edge.length
      const known = open.get(nextId)
      if (!known || g < known.g) open.set(nextId, { node: next, g, f: g + h(next), parent: current })
    }
  }
  return []
}

/** True when a car-wide corridor between two points is clear of anything solid. */
export function clearLine(world, a, b, halfWidth = 1.15) {
  if (!world) return true
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const near = world.query((a.x + b.x) / 2, (a.z + b.z) / 2, length / 2 + 2, [])
  return cameraBoomFraction({ x: a.x, y: 1, z: a.z }, { x: b.x, y: 1, z: b.z }, near, halfWidth) >= 1
}

/** Where (x, z) projects onto a polyline: the segment index it lies on and the point. */
function project(points, x, z) {
  let index = 1, best = Infinity, px = points[0].x, pz = points[0].z
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const vx = b.x - a.x, vz = b.z - a.z, length = vx * vx + vz * vz
    const t = length ? clamp(((x - a.x) * vx + (z - a.z) * vz) / length, 0, 1) : 0
    const d = (a.x + vx * t - x) ** 2 + (a.z + vz * t - z) ** 2
    if (d < best) { best = d; index = i; px = a.x + vx * t; pz = a.z + vz * t }
  }
  return { index, x: px, z: pz }
}

/**
 * The nearest car body within 12 m either off the nose or on the way to the
 * aim point (which can already be round a corner while a queue still sits
 * dead ahead).
 */
function carAhead(car, aim, bodies) {
  let best = null
  for (const heading of [car.yaw, Math.atan2(aim.x - car.x, aim.z - car.z)]) {
    const fx = Math.sin(heading), fz = Math.cos(heading)
    for (const body of bodies) {
      if (body.tag !== 'vehicle') continue
      const dx = body.x - car.x, dz = body.z - car.z
      const along = dx * fx + dz * fz
      if (along < 1 || along > 12) continue
      const halfWidth = Math.max(body.hx, body.hz) * 0.6
      if (Math.abs(dx * fz - dz * fx) > 1 + halfWidth) continue
      if (!best || along < best.distance) best = { distance: along, halfWidth }
    }
  }
  return best
}

/** The point `ahead` metres along a polyline from a projection onto it. */
function lookAhead(points, at, ahead) {
  let i = at.index, px = at.x, pz = at.z, left = ahead
  while (i < points.length) {
    const next = points[i], d = Math.hypot(next.x - px, next.z - pz)
    if (d >= left) return { x: px + (next.x - px) * left / d, z: pz + (next.z - pz) * left / d }
    left -= d; px = next.x; pz = next.z; i++
  }
  return { x: px, z: pz }
}

/**
 * The fastest the car may go now to take every bend on the route ahead at a
 * speed that suits its curvature (about 0.7 g), braking comfortably on the
 * way. Bends are measured over a few metres, so a smooth curve made of many
 * short segments counts as the turn it is.
 */
function cornerSpeed(points, at, cruise, braking = 5, grip = 7) {
  // Resample the route ahead every 2 m.
  const samples = [{ x: at.x, z: at.z }]
  let i = at.index, px = at.x, pz = at.z, carry = 0
  while (i < points.length && samples.length < 36) {
    const next = points[i], d = Math.hypot(next.x - px, next.z - pz)
    if (carry + d >= 2) {
      const t = (2 - carry) / d
      px += (next.x - px) * t; pz += (next.z - pz) * t; carry = 0
      samples.push({ x: px, z: pz })
    } else { carry += d; px = next.x; pz = next.z; i++ }
  }
  let limit = cruise
  for (let j = 0; j + 4 < samples.length; j++) {
    const a = samples[j], b = samples[j + 1], c = samples[j + 3], d = samples[j + 4]
    const turn = Math.abs(wrap(Math.atan2(d.x - c.x, d.z - c.z) - Math.atan2(b.x - a.x, b.z - a.z)))
    if (turn < 0.05) continue
    const radius = 6 / turn
    const corner = clamp(Math.sqrt(grip * radius), 5, cruise)
    limit = Math.min(limit, Math.sqrt(corner * corner + 2 * braking * Math.max(0, j * 2 - 1)))
  }
  return limit
}

/**
 * One physics step of a pursuit car chasing `target` ({x, z, speed}).
 * `car` is a vehicle state (x, z, yaw, speed, lateral, angularVel, wheel, mesh)
 * plus the driver's own memory in `car.drive`. Returns the controls it used.
 */
export function stepPursuitCar(car, target, nav, handling, cruise, dt, world, bodies = []) {
  const driver = car.drive ||= { route: [], replan: 0, targetNode: null, stuck: 0, reverse: 0, reverseSteer: 0, tries: 0 }
  const distance = Math.hypot(target.x - car.x, target.z - car.z)
  const direct = distance < 35 && clearLine(world, car, target)
  driver.direct = direct
  driver.lastTarget = { x: target.x, z: target.z }
  // Re-route every so often, or straight away when the target changes street.
  driver.replan -= dt
  if (!direct && nav.nodes.length) {
    const goal = nearestNode(nav, target.x, target.z)
    if (driver.replan <= 0 || goal !== driver.targetNode || !driver.route.length) {
      const start = startNode(nav, car, goal, world)
      driver.route = routeLine(nav, car, pursuitRoute(nav, start.node, goal), target, start.via)
      driver.targetNode = goal
      driver.replan = 1.2
    }
  }
  const speed = car.speed
  // A short look-ahead keeps it on the street instead of cutting across blocks.
  const reach = clamp(3 + Math.abs(speed) * 0.35, 4, 12)
  const onRoute = !direct && driver.route.length >= 2
  const at = onRoute ? project(driver.route, car.x, car.z) : null
  const aim = onRoute ? lookAhead(driver.route, at, reach) : { x: target.x, z: target.z }
  // A slow car in the way: steer round it on the road-centre side, as police do.
  const blocker = carAhead(car, aim, bodies)
  driver.blocker = blocker
  let passRoom = Infinity
  if (blocker && distance > blocker.distance + 3) {
    const left = { x: Math.cos(car.yaw), z: -Math.sin(car.yaw) }
    let shift = blocker.halfWidth + 2.6
    // Never round it onto the pavement: stay inside the kerbs of this street.
    const street = streetOf(nav, car)
    if (street) {
      const vx = street.bx - street.ax, vz = street.bz - street.az, length = Math.hypot(vx, vz) || 1
      const side = ((car.x - street.ax) * vz - (car.z - street.az) * vx) / length
      const leftward = (left.x * vz - left.z * vx) / length
      const room = street.halfWidth - 1.2 - side * Math.sign(leftward || 1)
      shift = clamp(shift, 0, Math.max(0, room))
      passRoom = shift
    }
    aim.x += left.x * shift; aim.z += left.z * shift
  }
  const angle = wrap(Math.atan2(aim.x - car.x, aim.z - car.z) - car.yaw)

  // Corners and the target itself set the pace: brake before a turn, and
  // match the target instead of ramming through it.
  let desired = Math.max(5, cruise * (1 - 0.6 * clamp(Math.abs(angle) / 1.2, 0, 1)))
  if (onRoute) desired = Math.min(desired, cornerSpeed(driver.route, at, cruise))
  if (distance < 14) desired = Math.min(desired, (target.speed || 0) + (target.press || 0) + Math.max(0, distance - 2.5) * 0.6)
  const ctl = { throttle: 0, brake: 0, steer: clamp(angle * 2, -1, 1), handbrake: false }
  // Arrived next to a target that is not going anywhere: stop and hold the
  // spot. Boxed in behind a stopped car close to it counts as arrived too:
  // a surround is a loose ring, not a queue for one parking space. Further
  // out it is only a jam, and holding there would leave them all stood in it.
  const boxed = blocker && blocker.distance < 8 && (distance < 14 || (distance < 26 && passRoom < blocker.halfWidth + 1.6))
  const holding = (distance < 3 || boxed) && (target.speed || 0) < 1.5 && driver.reverse <= 0
  if (holding) {
    ctl.brake = Math.abs(speed) > 0.3 ? 1 : 0; ctl.steer = 0
    if (speed < -0.1) { ctl.brake = 0; ctl.throttle = 0.3 }
  } else if (driver.reverse > 0) {
    // Backing out of a jam, wheels the other way.
    driver.reverse -= dt
    ctl.brake = 1; ctl.steer = driver.reverseSteer
  } else if (Math.abs(angle) > 2.3 && Math.abs(speed) < 4 && distance > 6) {
    // Target behind: back round in a three-point turn.
    ctl.brake = 1; ctl.steer = -Math.sign(angle)
  } else {
    ctl.throttle = clamp((desired - speed) * 0.5, 0, 1)
    ctl.brake = speed > desired + 1 ? clamp((speed - desired) * 0.35, 0, 1) : 0
    ctl.handbrake = Math.abs(angle) > 1.9 && speed > 8
  }
  stepVehicle(car, handling, ctl, dt, world, bodies)
  // Pinned against something short of the target, at any throttle: back out.
  const pinned = (car.stuckFrames || 0) > 15 && Math.abs(car.speed) < 1 && distance > 4
  driver.stuck = driver.reverse <= 0 && (pinned || (ctl.throttle > 0.4 && Math.abs(car.speed) < 0.6)) ? driver.stuck + dt : 0
  if (driver.stuck > 0.8) {
    // Each attempt backs out a little longer, wheels the other way from the
    // last; after a few it re-plans from where it now is.
    driver.stuck = 0
    driver.tries += 1
    driver.reverse = 1.1 + Math.min(1, driver.tries * 0.3)
    driver.reverseSteer = (driver.tries % 2 ? -1 : 1) * Math.sign(ctl.steer || 1)
    if (driver.tries % 3 === 0) driver.replan = 0
  } else if (Math.abs(car.speed) > 3) driver.tries = 0
  return ctl
}
