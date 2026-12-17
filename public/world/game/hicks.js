import * as THREE from 'three'
import { resetInput } from '../engine/input.js'
import { cam, setCameraMode } from '../engine/camera.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { trafficBodiesOverlap } from './traffic-core.js'
import { data, state } from '../engine/state.js'
import { animateVehicle } from '../gen/vehicles.js'
import { hicksTurnaround } from '../gen/shoreline.js'
import { ROAD_Y } from '../gen/roads.js'
import { toast } from './hud.js'
import { player, enterVehicle, teleportPlayer } from './player.js'
import { hicksCourse, startHook, stepHook, readHookBest, hookBays, hookParking } from './hicks-core.js'

// One opaque, unlit road marking. No texture, shadow pass or idle draw.
export function makeHookChalk(c) {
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
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  mesh.position.x = c.x
  return mesh
}

const seconds = n => n.toFixed(2) + 's'
const delta = n => (n >= 0 ? '+' : '−') + seconds(Math.abs(n))

function cue(run, car) {
  switch (run.stage) {
    case 'ready': return 'Gas starts clock · loop either way'
    case 'approach': return run.braking ? 'Brake · aim for 20 mph' : 'Go wide of amber'
    case 'round': return 'Wrap around the tip'
    case 'return': return 'Take the other side'
    case 'exit': return 'Straighten at mint'
    case 'straight': return 'Clean exit' + (run.best ? ' · ' + delta(run.split - run.best.split) : ' · gas it')
    case 'finish': return run.personalBest ? 'New best' + (run.best ? ' · ' + delta(run.elapsed - run.best.time) : '') :
      'Finish · ' + delta(run.elapsed - run.best.time)
    case 'miss': return run.reason
  }
}

export function initHicks({ scene, graph, vehicles, panel, available, resetClock, collision }) {
  const stop = hicksTurnaround(data.world)
  const lanes = graph.nodes.get(stop.x + '|' + stop.startZ).edges[0].lanes
  const c = hicksCourse(stop, graph.halfWidthAt(lanes))
  const records = new Map()
  let run, car, paint, key, linger = 0
  const hud = document.createElement('section')
  hud.id = 'hicks'
  hud.hidden = true
  hud.setAttribute('aria-label', 'Hicks Hook time trial')
  hud.innerHTML = '<header>Hicks Hook <b></b></header><span role="status"></span><small></small>' +
    '<div><button type="button" aria-keyshortcuts="T">Retry<span class="kbd-hint"> · T</span></button>' +
    '<button type="button">Free drive</button></div>'
  panel.append(hud)
  const [retry, end] = hud.querySelectorAll('button')
  const clock = hud.querySelector('b'), hint = hud.querySelector('[role=status]'), split = hud.querySelector('small')
  const offer = document.createElement('button')
  offer.type = 'button'
  offer.hidden = true
  offer.textContent = 'Run Hicks Hook'
  panel.append(offer)

  function clear() {
    run = car = null
    if (paint) paint.visible = false
    hud.hidden = offer.hidden = true
  }
  function display() {
    const record = records.get(key)
    const text = cue(run, car)
    if (hint.textContent !== text) hint.textContent = text
    const pace = seconds(run.elapsed)
    if (clock.textContent !== pace) clock.textContent = pace
    const detail = (record ? 'Best ' + seconds(record.time) : 'First run') + ' · ' + car.label
    if (split.textContent !== detail) split.textContent = detail
    if (hud.dataset.stage !== run.stage) hud.dataset.stage = run.stage
  }
  function clearBay(parked) {
    const { x, z } = parked
    const near = collision.query(x, z, 8)
    const walkers = actorCollisionBodies(scene.children, x, z, player.group, 8)
    for (const o of [...near, ...walkers.filter(o => o.type === 'circle')]) {
      const obstacle = { x: o.x, z: o.z, yaw: -(o.ry || 0),
        width: o.w || 2 * (o.hx || o.r), length: o.d || 2 * (o.hz || o.r) }
      if (trafficBodiesOverlap(parked, obstacle)) return false
    }
    return true
  }
  function place(v, x, z, yaw) {
    Object.assign(v, {
      x, z, y: 0, yaw, speed: 0, lateral: 0, angularVel: 0,
      slip: 0, steeringAngle: 0, wheel: 0, lastImpact: 0, stuckFrames: 0,
      groundRoll: 0, groundPitch: 0, longitudinalAccel: 0, lateralAccel: 0,
    })
    v.tireSupport?.fill(0)
    v.bumperSupport?.fill(0)
    v.mesh.position.set(x, 0, z)
    v.mesh.rotation.set(0, yaw, 0)
    animateVehicle(v.mesh, 0, 0, 0, false, v)
  }
  function start(ride = player.vehicle?.kind === 'car' ? player.vehicle : vehicles.find(v => v.id === 'crib-car')) {
    if (!ride || (ride.occupied && ride !== player.vehicle) || !available()) return
    if (ride.damage >= 1) { toast('Wrecked · try a running car.'); return }
    const parking = hookParking(c, ride, player.vehicle, vehicles, clearBay)
    if (!parking) { toast('Starting line blocked · clear the lane and try again.'); return }
    resetInput()
    resetClock()
    teleportPlayer(c.x, c.grid, 0)
    for (const bay of parking) place(bay.vehicle, bay.x, bay.z, bay.yaw)
    car = ride
    place(car, c.x, c.grid, 0)
    enterVehicle(car)
    setCameraMode('chase')
    cam.target.set(c.x, 1.4, c.grid)
    cam.shake = cam.orbitHold = 0
    cam.aimY = null
    key = 'raffi-world:hicks:v1:' + car.archetypeId
    try {
      const saved = readHookBest(localStorage.getItem(key))
      if (saved && (!records.has(key) || saved.time < records.get(key).time)) records.set(key, saved)
    } catch { /* Private browsing can be session only. */ }
    run = startHook(c, records.get(key))
    linger = 0
    if (!paint) { paint = makeHookChalk(c); scene.add(paint) }
    paint.visible = true
    offer.hidden = true
    hud.hidden = false
    display()
    document.getElementById('view')?.focus({ preventScroll: true })
  }
  function again() { if (run && !state.paused && player.vehicle === car) start(car) }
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
    if (!run) {
      const near = player.vehicle?.kind === 'car' && Math.abs(player.vehicle.speed) < 2 &&
        Math.hypot(player.vehicle.x - c.x, player.vehicle.z - c.grid) < 12
      const show = !!near && available()
      if (offer.hidden === show) offer.hidden = !show
      return
    }
    if (player.vehicle !== car || !available()) return clear()
    if (linger > 0) {
      linger -= dt
      if (linger <= 0) return clear()
    } else {
      stepHook(run, car, dt)
      if (run.stage === 'finish' || run.stage === 'miss') {
        paint.visible = false
        linger = 15
        if (run.personalBest) {
          const best = { time: run.elapsed, split: run.split }
          records.set(key, best)
          try { localStorage.setItem(key, JSON.stringify(best)) } catch { /* keep the session best */ }
        }
      }
    }
    display()
  }
  return { start, clear, update, active: () => !!run }
}
