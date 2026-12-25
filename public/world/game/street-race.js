/** A rolling head-to-head through live streets. No second world or clock. */
import * as THREE from 'three'
import { data, state, bus } from '../engine/state.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { animateVehicle, paintVehicle } from '../gen/vehicles.js'
import { ROAD_Y } from '../gen/roads.js'
import { player, spawnVehicle } from './player.js'
import { bendCar, crash, repairBody, touchPoint } from './crashes.js'
import { holdsCar, pushLight } from './light-rides.js'
import { beaten } from './crumple-core.js'
import { earn } from './life.js'
import { getWaypoint, setWaypoint, toast } from './hud.js'
import { setRaceRival } from './traffic.js'
import { trafficBodiesOverlap } from './traffic-core.js'
import { hookClearance } from './hicks-core.js'
import { shoveRival, streetCourse, streetGrid, startStreet, stepStreet, streetCue, readStreetRecord, settleStreet } from './street-race-core.js'

const KEY = 'raffi-world:street-race:v1:'
const PRIZE_ID = 'nightline-coupe'
// The worst a rival can do to their own car.
const SPENT = .85
const sec = n => n.toFixed(2) + 's'
const arrows = { left: '← Left', right: 'Right →', straight: '↑ Straight', finish: 'Finish', missed: '↶ Missed gate' }

/** One unlit batch. The first pair of chevrons reads from the overhead
 * cameras, the second over the roof from the chase camera. No light pass. */
export function streetBeacon({ x, z, fx, fz, halfWidth, turn, gold }) {
  const points = [], colors = []
  const ink = new THREE.Color(turn === 'finish' ? '#ffbe46' : '#69ffe4')
  const white = new THREE.Color('#fffbeb')
  function quad(a, b, c, d, tint, start = 1, end = start) {
    for (const p of [a, b, c, a, c, d]) {
      points.push(...p)
      colors.push(tint.r, tint.g, tint.b, p === a || p === b ? start : end)
    }
  }
  const w = halfWidth + .35
  quad([-w, 0, 0], [w, 0, 0], [w, 0, .25], [-w, 0, .25], ink)
  for (const side of [-1, 1]) {
    const at = w * side
    for (const axis of [0, 2]) {
      const point = (offset, height) => [at + (axis ? 0 : offset), height, axis ? offset : 0]
      quad(point(-.09, 0), point(.09, 0), point(.09, 6.5), point(-.09, 6.5), ink, 1, 0)
      for (const s of [-1, 1]) quad(point(0, 0), point(0, 5), point(s * .85, 5), point(s * .85, 0), ink, .45, 0)
    }
  }
  if (turn === 'finish') {
    for (let i = -6; i < 6; i++) {
      const y = i % 2 ? 4 : 4.5
      quad([i * .5, y, 0], [(i + 1) * .5, y, 0], [(i + 1) * .5, y + .5, 0], [i * .5, y + .5, 0], white)
    }
  } else {
    const dir = turn === 'left' ? 1 : turn === 'right' ? -1 : 0
    for (const flat of [true, false]) for (const s of [-1, 1]) {
      const point = (u, v) => {
        const a = dir ? dir * v : u
        const b = dir ? u : v
        return flat ? [a, 0, b - 2.5] : [a, 4.3 + b, 0]
      }
      quad(point(0, .8), point(s * 1.2, -.35), point(s * 1.2, -.94), point(0, .21), white)
    }
  }
  // Keep both sill lamps, their pools on the road and the paired
  // approach chevrons in the checkpoint's original single draw.
  if (gold) {
    const { center: c, radius: r, length } = gold
    const amber = new THREE.Color('#ffad32')
    const core = new THREE.Color('#ffe49c')
    for (const s of [-1, 1]) {
      const at = c + s * r
      const rail = (u, v) => [at + s * u, .006, v]
      quad(rail(-.07, -length), rail(-.07, 0), rail(.07, 0), rail(.07, -length), amber)
      quad(rail(-.07, -length), rail(-.07, 0), rail(-1.24, 0), rail(-1.24, -length), amber, .42, .015)
      for (const z of [-length + 1, -2]) {
        quad([c, .012, z], [c + s * .94, .012, z - .65],
          [c + s * .94, .012, z - 1.1], [c, .012, z - .45], core)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
  }))
  mesh.position.set(x, ROAD_Y + .027, z)
  mesh.rotation.y = Math.atan2(fx, fz)
  return mesh
}

/** A rival is a physical actor. It sees the player, walkers and traffic
 * before accepting its next step, and is a solid to all three in return. */
function rivalBlocker(scene, ride) {
  const bodies = actorCollisionBodies(scene.children, ride.x, ride.z, ride.mesh, 26).filter(holdsCar)
  const cars = bodies.map(o => ({ body: o, racer: !!o.source && o.source === player.vehicle?.mesh, speed: Math.hypot(o.vx || 0, o.vz || 0), x: o.x, z: o.z, yaw: -(o.ry || 0), width: 2 * (o.hx || o.r), length: 2 * (o.hz || o.r) }))
  return pose => cars.find(c => Math.abs(c.x - pose.x) < 10 && Math.abs(c.z - pose.z) < 10 &&
    trafficBodiesOverlap({ ...pose, mesh: ride.mesh }, c, .1))
}

export function initStreetRaces({ scene, graph, vehicles, materials, atlas, collision, available, reset, mount, hud, title, hint, clock, split, showLine }) {
  const courses = data.world.sideActivities.streetRaces.map(spec => streetCourse(graph, data.traffic, spec)).filter(Boolean)
  const records = new Map()
  for (const course of courses) {
    try { records.set(course.id, readStreetRecord(localStorage.getItem(KEY + course.id), course)) } catch { /* session only */ }
  }
  const unlocked = () => courses.length === 3 && courses.every(c => records.get(c.id)?.won)
  let run, car, rival, beacon, previousPin, linger
  function clearBeacon() {
    if (!beacon) return
    beacon.removeFromParent()
    beacon.geometry.dispose()
    beacon.material.dispose()
    beacon = null
  }
  function showGate() {
    clearBeacon()
    const gates = run.course.gates
    const gate = gates[run.splits.length]
    beacon = streetBeacon(gate)
    scene.add(beacon)
    setWaypoint(gate, 'GATE ' + (run.splits.length + 1) + '/' + gates.length, 'race')
  }
  function retire() {
    clearBeacon()
    if (rival) rival.mesh.visible = false
    setRaceRival(null)
    // Don't clobber a new destination selected during the race or a loaded save.
    if (getWaypoint()?.source === 'race') setWaypoint(previousPin, previousPin?.label, previousPin?.source)
    previousPin = null
  }
  function clear() {
    if (!run) return
    retire()
    run = car = null
    hud.hidden = true
    delete hud.dataset.street
    hud.setAttribute('aria-label', 'Hicks Hook time trial')
    title.textContent = 'Hicks Hook'
  }
  function display() {
    const { stage, course, place, elapsed, splits } = run
    const record = records.get(course.id)
    const best = record && sec(record.splits.at(-1))
    const cue = streetCue(run, car)
    const lead = place === 1 ? '1st' : '2nd'
    const name = lead + ' · ' + splits.length + '/' + course.gates.length
    let top = name, message, detail = course.rival + (best ? ' · Best ' + best : '')
    if (stage === 'ready') {
      top = 'vs ' + course.rival
      message = course.goldTotal ? 'Gas to go · Gold = NOS' : 'Gas starts the race'
      detail = course.name
    } else if (stage === 'finish') {
      message = (run.unlock ? 'Nightline unlocked' : run.best ? 'New best' : 'Finish') + ' · +$' + run.paid
      detail = run.place === 1 && course.lines?.beaten ? course.rival + ': ' + course.lines.beaten[0] : 'Best ' + best
    } else if (stage === 'miss') message = run.reason
    else {
      const at = Math.ceil(cue.distance)
      message = (cue.brake ? 'Brake · ' : '') + arrows[cue.turn] + (at ? ' ' + at + ' m' : ' now')
      const i = splits.length - 1
      if (i >= 0) {
        const other = run.rival.splits[i] ?? elapsed
        const delta = splits[i] - other
        detail = 'Split ' + sec(splits[i]) + ' · ' + (delta <= 0 ? '−' : '+') + sec(Math.abs(delta))
      }
    }
    if (course.goldTotal) {
      const score = 'Gold ' + run.gold + '/' + course.goldTotal
      if (stage === 'racing' && elapsed - run.refillAt < 1.6) {
        top = score
        detail = car.nitro === 1 ? 'NOS full' : 'NOS refilled'
      } else if (stage === 'finish') top = lead + ' · ' + score
    }
    if (stage === 'racing' && run.said && elapsed - run.said.at < 2.2) detail = course.rival + ': ' + run.said.text
    const time = sec(elapsed)
    if (title.textContent !== top) title.textContent = top
    if (hint.textContent !== message) hint.textContent = message
    if (split.textContent !== detail) split.textContent = detail
    if (clock.textContent !== time) clock.textContent = time
    if (hud.dataset.stage !== stage) hud.dataset.stage = stage
    hud.toggleAttribute('data-brake', !!cue?.brake)
    showLine?.()
  }
  function defaultRide() {
    return player.vehicle?.kind === 'car' ? player.vehicle : vehicles.find(v => v.id === 'crib-car')
  }
  function start(course, ride = defaultRide(), prize = false) {
    if (!available()) return toast('Street races start in free roam with no Heat.')
    if (prize && unlocked()) ride = vehicles.find(v => v.id === PRIZE_ID)
    if (ride && ((ride.occupied && ride !== player.vehicle) || ride.missionId || (ride.traffic && ride !== player.vehicle))) return
    if (ride?.damage >= 1 || (!ride && !(prize && unlocked()))) return toast('Choose a running car to race.')
    if (!rival) {
      rival = spawnVehicle(scene, materials, atlas, 'coupe-sport', 0, 0, 0, 'street-rival')
      rival.mesh.visible = false
      rival.traffic = true
      rival.handling = { ...data.vehicles.archetypes['coupe-sport'].handling }
      Object.assign(rival.mesh.userData, { gives: true, driver: rival, struck: rivalStruck })
    }
    rival.damage = 0
    repairBody(rival.mesh)
    const objects = scene.children.filter(o => o !== rival.mesh && o !== ride?.mesh)
    const grid = streetGrid(course, (pose, opponent) => {
      const body = { ...pose, mesh: opponent ? rival.mesh : ride?.mesh }
      return hookClearance(body, collision.query(pose.x, pose.z, 9).filter(o => o.type !== 'ramp')) &&
        hookClearance(body, actorCollisionBodies(objects, pose.x, pose.z, player.group, 10))
    })
    if (!grid) return toast('The starting lanes are full. Try again in a moment.')
    // No world mutation until the entire grid is clear.
    reset()
    if (!ride) {
      ride = spawnVehicle(scene, materials, atlas, 'track-coupe', grid.player.x, grid.player.z, grid.player.yaw, PRIZE_ID)
      ride.id = PRIZE_ID
      vehicles.push(ride)
    }
    if (ride.id === PRIZE_ID) dressNightline(ride)
    previousPin = getWaypoint()
    car = ride
    mount(car, grid.player)
    run = startStreet(course, grid)
    rival.driverLook = courses.indexOf(course)
    paintVehicle(rival.mesh, course.paint, '#252840')
    rival.mesh.visible = true
    moveRival(0)
    setRaceRival(rival)
    hud.setAttribute('aria-label', course.name)
    hud.dataset.street = course.id
    hud.hidden = false
    showGate()
    display()
    document.getElementById('view')?.focus({ preventScroll: true })
  }
  function say(kind) {
    const lines = run.course.lines?.[kind]
    if (!lines?.length || (run.said && run.elapsed - run.said.at < 5)) return
    run.lineNo = (run.lineNo || 0) + 1
    run.said = { text: lines[run.lineNo % lines.length], at: run.elapsed }
  }
  // Either bumper can report the same contact. Share a single window
  // across both directions, matching the pair cooldown in crashes.js.
  function countRub() {
    if (run.stage !== 'racing' || run.elapsed - run.lastRubAt < .35) return
    run.lastRubAt = run.elapsed
    run.rubs++
    say('rub')
  }
  /** You got them, or something you shoved did. */
  function rivalStruck(blow, hitter, by) {
    if (!run) return
    shoveRival(run, blow.push, blow.spin)
    limpOn()
    if (by === 'player') countRub()
  }
  const limpOn = () => { run.rival.pace = rival.damage >= 1 ? 0 : 1 - .28 * rival.damage }
  /** They leaned on you, or ran into something in the road. */
  function rivalHits(hit) {
    const mesh = hit.racer ? car.mesh : hit.body?.body?.source
    if (!mesh) return
    const c = hit.racer ? null : hit.body.body
    const body = c || { type: 'box', x: car.x, z: car.z, hx: (car.mesh.userData.width || 1.8) / 2, hz: (car.mesh.userData.length || 4.5) / 2, ry: -car.yaw }
    const point = touchPoint(rival, body, { width: rival.mesh.userData.width, length: rival.mesh.userData.length })
    const dx = rival.x - mesh.position.x, dz = rival.z - mesh.position.z, away = Math.hypot(dx, dz) || 1
    const normal = hit.normal || { x: dx / away, z: dz / away }
    if (!crash(rival, mesh, { point, normal, closing: hit.closing, by: 'rival' })) return
    // What they hit, they wear, like a patrol car. Only you can finish one off.
    bendCar(rival.mesh, rival, point, hit.closing * .85)
    if (rival.damage < SPENT) rival.damage = Math.min(SPENT, beaten(rival.damage, hit.closing, .5))
    limpOn()
    if (hit.racer) countRub()
  }
  function moveRival(dt) {
    const { x, z, speed } = run.rival
    const yaw = run.rival.yaw + (run.rival.twist || 0)
    const steering = Math.sin(yaw - rival.yaw) * 10
    const braking = speed < rival.speed
    Object.assign(rival, { x, z, yaw, speed })
    rival.mesh.position.set(x, 0, z)
    rival.mesh.rotation.y = yaw
    rival.mesh.userData.speed = speed
    rival.mesh.userData.vx = Math.sin(run.rival.yaw) * speed + Math.cos(run.rival.yaw) * run.rival.slide
    rival.mesh.userData.vz = Math.cos(run.rival.yaw) * speed - Math.sin(run.rival.yaw) * run.rival.slide
    rival.slip = Math.min(1, Math.abs(run.rival.slide) / 4 + Math.abs(run.rival.twist) * 1.6 + Math.max(0, Math.abs(steering) - .35) * speed / 26)
    animateVehicle(rival.mesh, dt, speed, Math.max(-1, Math.min(1, steering)), braking)
  }
  function update(dt) {
    if (car !== player.vehicle || !available(true)) return clear()
    if (run.stage === 'miss' || run.stage === 'finish') {
      linger -= dt
      if (linger <= 0) clear()
      return
    }
    const count = run.splits.length
    const gold = run.gold
    const place = run.place
    stepStreet(run, car, dt, rivalBlocker(scene, rival), car.lastPersonAt === state.time)
    if (run.gold > gold) car.nitro = Math.min(1, (car.nitro ?? 1) + .30)
    if (run.hit) rivalHits(run.hit)
    if (place === 1 && run.place === 2 && run.stage === 'racing' && run.elapsed > 3) say('pass')
    moveRival(dt)
    pushLight(rival, dt)
    if (run.stage === 'finish' || run.stage === 'miss') {
      linger = 18
      retire()
      const id = run.course.id
      const result = settleStreet(run, records.get(id))
      if (result) {
        const wasLocked = !unlocked()
        records.set(id, result.record)
        run.paid = earn(result.cash)
        run.best = result.best
        run.unlock = wasLocked && unlocked()
        try { localStorage.setItem(KEY + id, JSON.stringify(result.record)) } catch { /* session only */ }
      }
    } else if (count !== run.splits.length) {
      showGate()
      bus.emit('sfx', 'ui-confirm')
    }
    display()
  }
  function list() {
    return courses.map(course => {
      const record = records.get(course.id)
      return {
        id: course.id, name: course.name, rival: course.rival, prize: course.prize, length: Math.round(course.length),
        best: record && sec(record.splits.at(-1)), won: !!record?.won,
        start: (prize = false, ride = defaultRide()) => start(course, ride, prize),
      }
    })
  }
  return { list, unlocked, update, clear, active: () => !!run, rivalCar: () => (run?.stage === 'racing' || run?.stage === 'ready') && rival?.mesh.visible ? rival : null,
    snapshot: () => run && { stage: run.stage, place: run.place, rubs: run.rubs, rivalDamage: rival.damage, rival: { ...run.rival }, elapsed: run.elapsed, distance: run.distance }, retry: () => start(run.course, car) }
}

export function dressNightline(ride) {
  if (ride?.id !== PRIZE_ID || ride.archetypeId !== 'track-coupe') return
  ride.label = 'Nightline coupe'
  paintVehicle(ride.mesh, '#193D63', '#F2B655')
}
