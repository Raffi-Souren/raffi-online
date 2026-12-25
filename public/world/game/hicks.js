import * as THREE from 'three'
import { resetInput } from '../engine/input.js'
import { cam, setCameraMode } from '../engine/camera.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { data, device, state } from '../engine/state.js'
import { animateVehicle } from '../gen/vehicles.js'
import { hicksTurnaround } from '../gen/shoreline.js'
import { ROAD_Y } from '../gen/roads.js'
import { setObjective, setWaypoint, toast } from './hud.js'
import { clearPassingDialogue } from './dialogue.js'
import { repairCar } from './car-damage.js'
import { setComplianceTier } from './compliance.js'
import { player, enterVehicle, teleportPlayer } from './player.js'
import { onComplianceCleared } from './pursuit.js'
import { phoneRaceLine, hookGrooves, hicksCourse, startHook, stepHook, readHookBest, hookBays, hookParking, hookFleet, hookClearance, hookTurnSpeed, hookProgress } from './hicks-core.js'
import { HICKS_TAPE, readHicksTape, tapePose } from './hicks-tape-core.js'
import { createStreetMeet } from './street-meet.js'
import { setRaceMapEvents } from './minimap-details.js'
import { initStreetRaces } from './street-race.js'

const VINYL_KEY = 'raffi-world:hicks:vinyl:v1'

// A pair of wraparound lights and short trails. One draw, no shadow or
// collision body, scaled to the chassis that set the time.
function makeGhostLights() {
  const positions = [], colors = []
  function strip(a, b, c, d, alpha) {
    for (const point of [a, b, c, a, c, d]) {
      positions.push(...point)
      colors.push(1, 1, 1, point === a || point === b ? 1 : alpha)
    }
  }
  for (const s of [-1, 1]) {
    const low = [.47 * s, .66, -.5], high = [.47 * s, .82, -.5]
    strip(low, high, [.17 * s, .82, -.5], [.17 * s, .66, -.5], 1)
    strip(low, high, [.47 * s, .76, -.18], [.47 * s, .72, -.18], 0)
    strip(low, high, [.47 * s, .64, -.95], [.47 * s, .58, -.95], 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
  }))
  mesh.userData.replayGhost = true
  return mesh
}

// One opaque, unlit road marking. No texture, shadow pass or idle draw.
export function makeHookChalk(c, missing = '') {
  const points = [], colors = []
  const amber = new THREE.Color('#ffb347'), mint = new THREE.Color('#70ffdb')
  function quad(a, b, d, e, color) {
    for (const [x, z] of [a, b, d, a, d, e]) {
      points.push(x, ROAD_Y + .025, z)
      colors.push(color.r, color.g, color.b)
    }
  }
  const rim = (i, r) => [Math.sin(i * Math.PI / 20) * r, c.z + Math.cos(i * Math.PI / 20) * r]
  for (let i = 0; i < 40; i++) {
    quad(rim(i, c.apex), rim(i + .84, c.apex), rim(i + .84, c.apex - .55), rim(i, c.apex - .55), amber)
  }
  for (const z of [c.exit - .8, c.exit, c.grid]) {
    const w = c.halfWidth - .25
    quad([-w, z], [w, z], [w, z + .36], [-w, z + .36], mint)
  }
  // Splayed strokes read as a fork from the chase camera.
  for (const side of [-1, 1]) {
    for (let z = c.z - 26; z < c.z - 10; z += 4) {
      const x = side * (2 + (z - c.z + 26) * .12)
      quad([x, z], [x + side * .6, z], [x + side * 1.4, z + 2], [x + side * .8, z + 2], amber)
    }
  }
  // Three, two, one. Use the same pair of kerbs to learn the braking
  // point in a van, then push one set deeper in a coupe.
  for (const side of [-1, 1]) {
    const edge = side * (c.halfWidth - .18), inside = edge - side * .85
    for (let n = 3; n > 0; n--) {
      for (let i = 0; i < n; i++) {
        const z = c.exit - 10 * n + i * .85
        quad([edge, z], [inside, z], [inside, z + .43], [edge, z + .43], amber)
      }
    }
  }
  // Record sleeves stencilled beside the two timing lanes. All the
  // paint is in the same batch as the clock stripes.
  for (const bay of hookBays(c)) {
    const x = bay.x - c.x, z = bay.z, side = Math.sign(x)
    for (const dz of [-2, 2]) {
      quad([x - 5.6, z + dz], [x + 5.6, z + dz], [x + 5.6, z + dz + .12], [x - 5.6, z + dz + .12], mint)
    }
    if (Math.abs(x) > 16) continue
    const point = (i, r) => [x + r * Math.cos(i * Math.PI / 8), z + r * Math.sin(i * Math.PI / 8)]
    for (let i = 0; i < 16; i++) {
      quad(point(i, 1.55), point(i + 1, 1.55), point(i + 1, 1.4), point(i, 1.4), mint)
      quad(point(i, .56), point(i + 1, .56), point(i + 1, .12), point(i, .12), side < 0 ? amber : mint)
    }
  }
  // Leave the gold pressing outside the draw range until both sides are
  // earned. The dark label and two wedges of reflected light read at speed.
  const returnCount = points.length / 3
  // Hint at both routes before the first braking marker, in the existing batch.
  const lead = new THREE.Color('#ffbe3d'), scored = new THREE.Color('#86aab1')
  for (const { gold, corners } of hookGrooves(c, missing)) {
    quad(...corners, gold ? lead : scored)
  }
  const baseCount = points.length / 3
  const gold = new THREE.Color('#ffc338'), glint = new THREE.Color('#fff09e'), ink = new THREE.Color('#142832')
  const disc = (i, r) => [r * Math.cos(i * Math.PI / 16), c.grid + 10 + r * Math.sin(i * Math.PI / 16)]
  for (let i = 0; i < 32; i++) {
    const band = (r, inner, color) => quad(disc(i, r), disc(i + 1, r), disc(i + 1, inner), disc(i, inner), color)
    band(3.7, 3.48, gold)
    band(3.3, 1.35, i % 16 < 3 ? glint : gold)
    band(1.35, .32, ink)
    band(.32, .15, glint)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setDrawRange(0, baseCount)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  mesh.userData.missing = missing
  mesh.userData.startCount = baseCount
  mesh.userData.returnCount = returnCount
  mesh.position.x = c.x
  return mesh
}

const seconds = n => n.toFixed(2) + 's'
const delta = n => (n >= 0 ? '+' : '−') + seconds(Math.abs(n))

function cue(run, car, goal) {
  switch (run.stage) {
    case 'ready': return 'Gas starts clock · ' + (goal.missing ? 'enter ' + goal.missing : 'loop either way')
    case 'approach': return run.braking ? 'Brake · aim for ' + Math.round(hookTurnSpeed(car.handling) * 2.237) + ' mph' :
      car.z >= run.course.exit - 4 ? 'Ease off · ' + (goal.missing ? 'enter ' + goal.missing : 'pick a side') : 'Go wide of amber'
    case 'round': return 'Wrap around the tip'
    case 'return': return 'Take the other side'
    case 'exit': return 'Straighten at mint'
    case 'straight': return 'Clean exit' + (run.best ? ' · ' + delta(run.split - run.best.split) : ' · gas it')
    case 'finish': {
      const result = run.personalBest ? 'New best' + (run.best ? ' · ' + delta(run.elapsed - run.best.time) : '') :
        'Finish · ' + delta(run.elapsed - run.best.time)
      if (run.earnedGold) return result + ' · Gold record unlocked'
      return goal.missing ? result + ' · Enter ' + goal.missing + ' for gold' : result
    }
    case 'miss': return run.reason
  }
}

export function initHicks({ scene, graph, vehicles, panel, available, resetClock, collision, materials, atlas }) {
  const stop = hicksTurnaround(data.world)
  const lanes = graph.nodes.get(stop.x + '|' + stop.startZ).edges[0].lanes
  const c = hicksCourse(stop, graph.halfWidthAt(lanes))
  const records = new Map()
  let goal = hookProgress()
  try { goal = hookProgress(localStorage.getItem(VINYL_KEY)) } catch { /* session only */ }
  let run, car, paint, key, lights, ghost, linger = 0
  const hud = document.createElement('section')
  hud.id = 'hicks'
  hud.hidden = true
  hud.setAttribute('aria-label', 'Hicks Hook time trial')
  hud.innerHTML = '<header><span>Hicks Hook</span> <b></b></header><span role="status"></span><small></small>' +
    '<button type="button" id="race-to-garage">Route to Crib Garage</button>' +
    '<div><button type="button" aria-keyshortcuts="T">Retry<span class="kbd-hint"> · T</span></button>' +
    '<button type="button">Free drive</button></div>'
  panel.append(hud)
  const [retry, end] = hud.querySelectorAll('div button')
  const clock = hud.querySelector('b'), hint = hud.querySelector('[role=status]'), split = hud.querySelector('small')
  const title = hud.querySelector('header span')
  const line = device.touch && document.createElement('span')
  if (line) {
    line.className = 'race-line'
    hud.append(line)
    // A result can run to several lines. Phone messages wait right under it.
    new ResizeObserver(() => document.body.style.setProperty('--result-h', hud.offsetHeight + 'px')).observe(hud)
  }
  // Render the phone line with the clock and cue. A new race can open
  // between ticks while the previous opponent's line is still on screen.
  function showLine() {
    if (!line || hud.hidden) return
    const text = phoneRaceLine(hud.dataset.street ? title.textContent : '', parseFloat(clock.textContent), hint.textContent, hud.dataset)
    if (line.textContent !== text) line.textContent = text
  }
  const offer = document.createElement('button')
  offer.id = 'hicks-offer'
  offer.type = 'button'
  offer.hidden = true
  offer.textContent = 'Run Hicks Hook'
  panel.append(offer)

  const streets = materials && atlas && initStreetRaces({
    scene, graph, vehicles, materials, atlas, collision, available, reset: clear, mount,
    hud, title, hint, clock, split, showLine,
  })
  let meet
  if (streets) {
    const events = streets.events()
    setRaceMapEvents(events, () => streets.rivalCars())
    const button = document.createElement('button')
    const home = vehicles.find(v => v.id === 'crib-car')
    meet = createStreetMeet({
      scene, button, keys: window, events, position: state.player, roadY: ROAD_Y,
      current: () => player.vehicle, defaultCar: () => home,
      available: () => !run && !streets.active() && !state.paused && available() && !document.querySelector?.('dialog[open]'),
    })
    panel.append(button)
  }
  function clear() {
    meet?.clear()
    streets?.clear()
    run = car = null
    if (paint) paint.visible = false
    if (lights) lights.visible = false
    hud.hidden = offer.hidden = true
  }
  function display() {
    const record = records.get(key)
    const text = cue(run, car, goal)
    if (hint.textContent !== text) hint.textContent = text
    const pace = seconds(run.elapsed)
    if (clock.textContent !== pace) clock.textContent = pace
    const paceNote = record ? (ghost ? 'Ghost ' : 'Best ') + seconds(record.time) : 'First run'
    const detail = (run.recorded ? 'On Room TV' : paceNote) + ' · ' + car.label
    if (split.textContent !== detail) split.textContent = detail
    if (hud.dataset.stage !== run.stage) hud.dataset.stage = run.stage
    hud.toggleAttribute('data-brake', run.stage === 'approach' && run.braking)
    showLine()
  }
  function clearBay(parked) {
    const { x, z } = parked
    const near = collision.query(x, z, 8)
    const walkers = actorCollisionBodies(scene.children, x, z, player.group, 8)
    return hookClearance(parked, near) && hookClearance(parked, walkers.filter(o => o.type === 'circle'))
  }
  function place(v, x, z, yaw) {
    Object.assign(v, {
      x, z, y: 0, yaw, speed: 0, lateral: 0, angularVel: 0,
      slip: 0, steeringAngle: 0, wheel: 0, lastImpact: 0, stuckFrames: 0,
      groundRoll: 0, groundPitch: 0, longitudinalAccel: 0, lateralAccel: 0,
      nitro: 1,
    })
    v.tireSupport?.fill(0)
    v.bumperSupport?.fill(0)
    v.mesh.position.set(x, 0, z)
    v.mesh.rotation.set(0, yaw, 0)
    animateVehicle(v.mesh, 0, 0, 0, false, v)
  }
  function mount(ride, grid, parking = []) {
    resetInput()
    resetClock()
    teleportPlayer(grid.x, grid.z, grid.yaw)
    for (const bay of parking) place(bay.vehicle, bay.x, bay.z, bay.yaw)
    place(ride, grid.x, grid.z, grid.yaw)
    enterVehicle(ride)
    setCameraMode('chase')
    cam.target.set(grid.x, 1.4, grid.z)
    cam.shake = cam.orbitHold = 0
    cam.aimY = null
  }
  function defaultRide() {
    return player.vehicle?.kind === 'car' ? player.vehicle : vehicles.find(v => v.id === 'crib-car')
  }
  function bestFor(ride) {
    const id = 'raffi-world:hicks:v1:' + ride.archetypeId
    try {
      const saved = readHookBest(localStorage.getItem(id))
      if (saved && (!records.has(id) || saved.time < records.get(id).time)) records.set(id, saved)
    } catch { /* Private browsing can be session only. */ }
    return { id, best: records.get(id) }
  }
  function loadGhost(best) {
    if (lights) lights.visible = false
    if (!best) return null
    if (!best.tape) {
      try {
        const tape = readHicksTape(localStorage.getItem(HICKS_TAPE + ':' + car.archetypeId))
        if (tape?.car === car.archetypeId && tape.time === best.time && tape.split === best.split) best.tape = tape
      } catch { /* A time can stand without footage. */ }
    }
    if (!best.tape) return null
    if (!lights) {
      lights = makeGhostLights()
      lights.visible = false
      scene.add(lights)
    }
    const { width, length } = car.mesh.userData
    lights.scale.set(width, 1, length)
    return best.tape
  }
  function moveGhost() {
    const pose = tapePose(ghost, run.elapsed)
    const x = c.x + pose.x, z = c.grid + pose.z
    const separation = Math.hypot(x - car.x, z - car.z)
    // Fade into the driver's own car when the lines coincide.
    lights.visible = separation > 1.5
    if (!lights.visible) return
    lights.position.set(x, ROAD_Y, z)
    lights.rotation.y = pose.yaw
    lights.material.color.setHex(pose.brake ? 0xff493e : 0x74ffea)
    lights.material.opacity = Math.min(1, (separation - 1.5) / 2) * (pose.brake ? 1 : .8)
  }
  function saveBest() {
    // A second tab may have beaten the time while this car was on course.
    const current = bestFor(car).best
    if (current && current.time <= run.elapsed) {
      run.best = current
      run.personalBest = false
      return
    }
    const best = { time: run.elapsed, split: run.split }
    const tape = { ...best, car: car.archetypeId, label: car.label, frames: run.frames }
    records.set(key, { ...best, tape })
    try {
      // Write the original small record first, even if quota blocks the tape.
      localStorage.setItem(key, JSON.stringify(best))
      const raw = JSON.stringify(tape)
      localStorage.setItem(HICKS_TAPE + ':' + tape.car, raw)
      localStorage.setItem(HICKS_TAPE, raw)
      run.recorded = true
    } catch { /* Retry can still race the session best. */ }
  }
  // The picker is rebuilt on demand. Keep live car references out of the UI.
  function choices() {
    const preferred = defaultRide()
    return hookFleet(vehicles, player.vehicle).map(ride => ({
      id: ride.archetypeId, label: ride.label, current: ride === preferred,
      mph: Math.round(ride.handling.topSpeed * 2.237),
      best: bestFor(ride).best?.time, start: () => start(ride),
    }))
  }
  function start(ride = defaultRide()) {
    if (!ride || (ride.occupied && ride !== player.vehicle) || !available()) return
    if (ride.damage >= 1) { toast('Wrecked · try a running car.'); return }
    const parking = hookParking(c, ride, player.vehicle, vehicles, clearBay)
    if (!parking) { toast('Starting line blocked · clear the lane and try again.'); return }
    meet?.clear()
    streets?.clear()
    car = ride
    mount(car, { x: c.x, z: c.grid, yaw: 0 }, parking)
    key = bestFor(car).id
    run = startHook(c, records.get(key))
    ghost = loadGhost(run.best)
    linger = 0
    // Rebuild only on the first retry after earning a new side.
    if (paint && paint.userData.missing !== goal.missing) {
      scene.remove(paint)
      paint.geometry.dispose()
      paint.material.dispose()
      paint = null
    }
    if (!paint) { paint = makeHookChalk(c, goal.missing); scene.add(paint) }
    paint.geometry.setDrawRange(0, goal.unlocked ? Infinity : paint.userData.startCount)
    paint.visible = true
    offer.hidden = true
    hud.hidden = false
    display()
    document.getElementById('view')?.focus({ preventScroll: true })
  }
  /** You get the run back without the dents or the patrols it earned you. An arrest still sticks. */
  function again() {
    const street = streets?.active()
    if (state.paused || !available(true) || !(street || (run && player.vehicle === car))) return
    setComplianceTier(0, 0)
    onComplianceCleared()
    clearPassingDialogue()
    if (repairCar()) toast('Patched up. Go again.', 2)
    if (street) streets.retry()
    else start(car)
  }
  hud.querySelector('#race-to-garage').onclick = () => {
    if (!streets?.active() || !hud.dataset.cars || hud.dataset.stage !== 'finish') return
    clear()
    setWaypoint(data.world.sideActivities.garage, 'THE CRIB GARAGE', 'map')
    setObjective('CRIB GARAGE · PARK TO SHOP')
    document.getElementById('view')?.focus({ preventScroll: true })
  }
  retry.addEventListener('click', again)
  offer.addEventListener('click', () => { if (!state.paused) start() })
  end.addEventListener('click', () => {
    clear()
    document.getElementById('view')?.focus({ preventScroll: true })
  })
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyT' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey &&
        !e.target?.closest?.('input, textarea, [contenteditable], dialog')) again()
  })
  function update(dt) {
    if (streets?.active()) {
      streets.update(dt)
      return
    }
    if (!run) {
      const near = player.vehicle?.kind === 'car' && Math.abs(player.vehicle.speed) < 2 &&
        Math.hypot(player.vehicle.x - c.x, player.vehicle.z - c.grid) < 12
      const show = !!near && available()
      if (show) meet?.clear()
      else meet?.update(dt, cam.reducedMotion)
      if (offer.hidden === show) offer.hidden = !show
      return
    }
    if (player.vehicle !== car || !available(true)) return clear()
    if (linger > 0) {
      linger -= dt
      if (linger <= 0) return clear()
    } else {
      const onApproach = run.stage === 'approach'
      stepHook(run, car, dt)
      // Take the directional marks out of the batch behind the camera.
      // On the return the gold hint would point to the opposite lane.
      if (onApproach && run.stage === 'round' && goal.missing) {
        paint.geometry.setDrawRange(0, paint.userData.returnCount)
      }
      if (ghost && run.elapsed < ghost.time && run.stage !== 'miss' && run.stage !== 'finish') moveGhost()
      else if (lights) lights.visible = false
      if (run.stage === 'finish' || run.stage === 'miss') {
        paint.visible = false
        linger = 15
        const next = hookProgress(goal.sides, run)
        if (next.sides !== goal.sides) {
          goal = next
          run.earnedGold = goal.unlocked
          try { localStorage.setItem(VINYL_KEY, goal.sides) } catch { /* keep this session's sides */ }
        }
        if (run.personalBest) saveBest()
      }
    }
    display()
  }
  return { start, choices, clear, retry: again, update, streets, progress: () => ({ ...goal }), active: () => !!run }
}
