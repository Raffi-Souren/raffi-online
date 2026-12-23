// node public/world/tools/controlled-drive.mjs [optional-trace.jsonl]
// Headless simulation, not renderer timings or a recording of human inputs.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import * as THREE from 'three'

globalThis.location = { search: '?hour=13' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
globalThis.screen = { width: 1280, height: 800 }
const { initState, state, data } = await import('../engine/state.js')
const { buildWorld } = await import('../gen/world.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { player, spawnVehicle, enterVehicle, updatePlayer, setCarContact } = await import('../game/player.js')
const { initCrashes, carContact, settleContact, corneringLoad, updateCrashes } = await import('../game/crashes.js')
const { initTraffic, updateTraffic } = await import('../game/traffic.js')
const { initPursuit, updatePursuit, pursuitBlocksControl, cancelPursuit } = await import('../game/pursuit.js')
const { initCarDamage, updateCarDamage } = await import('../game/car-damage.js')
const { feelState } = await import('../game/feel.js')
for (const name of ['world', 'vehicles', 'blocks', 'traffic', 'movement', 'props', 'life', 'npcs', 'radio', 'tapes', 'missions', 'dialogue']) {
  data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
const materials = { actor: new THREE.MeshBasicMaterial() }
initState()
const city = buildWorld({ data, atlas, scene: new THREE.Scene(), materials: {}, grade: 'dusk' })
globalThis.document = { getElementById: () => null }
initCarDamage()
setCarContact((car, dt) => {
  carContact(car, 'player')
  settleContact(car)
  corneringLoad(car, dt)
})

export const fleet = ['grand-tourer', 'coupe-sport', 'yellow-cab', 'wagon', 'delivery-truck']
const dt = 1 / 60
const round = n => +n.toFixed(3)
const clamp = n => Math.max(-1, Math.min(1, n))
let trace

// Only the static city geometry is shared. Recreate all movable objects,
// collision index, traffic, patrols, input and damage for every trial.
function trial(id, name, x, z, yaw, { block = false, traffic = false, chase = false, street = true } = {}) {
  initState()
  Object.assign(state, { frame: 0, time: 0, dt })
  Object.assign(state.player, { x, z, yaw, speed: 0, vx: 0, vz: 0, y: 0 })
  Object.assign(state.compliance, { tier: chase ? 3 : 0, heat: chase ? 30 : 0 })
  feelState.lastImpactEvent = feelState.lastPropEvent = null
  const scene = new THREE.Scene(), collision = new CollisionWorld()
  if (street) collision.addAll(city.collision)
  player.group = new THREE.Group()
  scene.add(player.group)
  const v = spawnVehicle(scene, materials, atlas, id, x, z, yaw, 'test')
  enterVehicle(v)
  const vehicles = [v]
  const deps = { scene, materials, atlas, vehicles, graph: city.graph, collision }
  initCrashes(deps)
  if (traffic) initTraffic(deps)
  const starts = vehicles.slice(1).map(ride => [ride.id, ride.archetypeId, ride.x, ride.z, ride.yaw])
  if (block) {
    const coupe = spawnVehicle(scene, materials, atlas, 'coupe-sport', -72.7, -117.6, Math.PI / 2, 'prior')
    coupe.id = 'prior'
    vehicles.push(coupe)
  }
  if (chase) {
    cancelPursuit()
    initPursuit(deps)
  }
  const stats = { traffic: starts, contacts: 0, recoveries: 0, hitCoupe: false, peakImpact: 0 }
  let touching
  function tick(throttle, brake = 0, steer = 0) {
    state.time = ++state.frame * dt
    if (traffic) updateTraffic(dt)
    updatePlayer(dt, { drive: { x: -steer }, throttle, brake }, collision, 0, vehicles)
    updateCarDamage(dt)
    if (chase) updatePursuit(dt)
    updateCrashes(dt)
    const c = v.lastCollider
    const contact = c && (vehicles.find(r => r.mesh === c.source)?.id || c.source?.userData.driver?.id || c.tag || c.type)
    if (contact && touching !== contact) stats.contacts++
    if (contact === 'prior') stats.hitCoupe = true
    touching = contact
    stats.peakImpact = Math.max(stats.peakImpact, v.lastImpact)
    if (trace && (state.frame % 6 === 0 || contact)) {
      const near = vehicles.filter(r => r !== v && Math.hypot(v.x - r.x, v.z - r.z) < 30)
        .map(r => [r.id, r.x, r.z, r.speed])
      if (chase) for (const object of scene.children) {
        const cop = object.userData.driver
        if (cop?.active && Math.hypot(v.x - cop.x, v.z - cop.z) < 30) near.push([cop.id, cop.x, cop.z, cop.speed])
      }
      trace.write(JSON.stringify({ id, name, frame: state.frame, throttle, brake, steer, x: v.x, z: v.z,
        yaw: v.yaw, speed: v.speed, contact, near, impact: v.lastImpact, damage: v.damage,
        pavement: v.pavement, heat: state.compliance.tier, recoveries: stats.recoveries }, (_, value) =>
        typeof value === 'number' ? round(value) : value) + '\n')
    }
  }
  return { v, tick, stats, collision }
}

// Same approach and target in all three runs. In 'pass' turn around the
// parked car early. In 'blocked' hold the original line even after a shunt.
export function atlantic(id, run, { traffic = true, target = 150, seconds = 32 } = {}) {
  const { v, tick, stats } = trial(id, run, -148, -117.6, Math.PI / 2, { traffic, block: run !== 'clear' })
  let stuck = 0, reversing = 0
  while (state.frame < seconds * 60 && v.x < target) {
    const change = run === 'pass' ? Math.max(0, Math.min(1, (v.x + 116) / 20, (-30 - v.x) / 20)) : 0
    const heading = Math.atan2(10, -117.6 - 3.6 * change - v.z)
    const steer = clamp(3 * (heading - v.yaw) - .2 * v.angularVel)
    const pedal = clamp(14 - v.speed)
    if (reversing) {
      tick(0, 1)
      reversing--
    } else {
      tick(Math.max(0, pedal), Math.max(0, -pedal), steer)
      stuck = Math.abs(v.speed) < .5 ? stuck + 1 : 0
      if (stuck > 42) {
        stats.recoveries++
        reversing = 48
        stuck = 0
      }
    }
  }
  return { ...stats, reached: v.x >= target, seconds: round(state.time), x: round(v.x),
    damage: round(v.damage), dent: round(Math.max(...(v.mesh.userData.crumple?.zones || [0]))) }
}

// Measure transit from rest, stopping distance and full-lock radius on a
// flat pad at matched entry speeds, then cross the generated curb on Atlantic.
export function probes(id) {
  const pad = name => trial(id, name, 0, 0, 0, { street: false })
  const run = pad('stop')
  while (run.v.speed < 12 && state.frame < 600) run.tick(1)
  assert.ok(run.v.speed >= 12, id + ' did not reach 12 m/s')
  const to12s = round(state.time), start = run.v.z
  while (run.v.speed > 0 && state.frame < 900) run.tick(0, 1)
  assert.equal(run.v.speed, 0, id + ' did not stop')
  const stopM = round(run.v.z - start)
  const turn = pad('steer')
  turn.v.speed = 5
  let halfRackMs = 0
  for (let i = 0; i < 180; i++) {
    turn.tick(Math.max(0, clamp(5 - turn.v.speed)), 0, 1)
    if (!halfRackMs && turn.v.wheel >= .5) halfRackMs = Math.round(state.time * 1000)
  }
  const radiusM = round(Math.hypot(turn.v.speed, turn.v.lateral) / Math.abs(turn.v.angularVel))
  const wall = pad('reverse')
  wall.collision.add({ type: 'box', x: 0, z: 6, hx: 10, hz: .5 })
  for (let i = 0; i < 120; i++) wall.tick(1)
  assert.ok(wall.v.stuckFrames > 0, id + ' is not up against the wall')
  const pin = wall.v.z
  const bent = [...wall.v.mesh.userData.crumple.zones]
  assert.ok(bent.some(n => n > 0), id + ' did not dent')
  for (let i = 0; i < 60; i++) wall.tick(0, 1)
  assert.deepEqual(wall.v.mesh.userData.crumple.zones, bent, id + ' lost its dents on reverse')
  const curb = trial(id, 'curb', -58, -120, Math.PI / 2 - .26)
  curb.v.speed = 10
  let wheelsUp = 0, curbY = 0
  while (curb.v.z < -112.4 && state.frame < 240) {
    curb.tick(.2)
    wheelsUp = Math.max(wheelsUp, 4 * curb.v.pavement)
    curbY = Math.max(curbY, curb.v.y)
  }
  return { to12s, stopM, halfRackMs, radiusM, reverseM: round(pin - wall.v.z), wheelsUp, curbY: round(curbY) }
}

// Separate chase, same four turns at each lap. Run on open streets so no
// unrelated traffic jam or prior parked ride can trigger an arrest.
export function pursuit(id) {
  const { v, tick, stats } = trial(id, 'pursuit', -300, -120, Math.PI / 2, { chase: true })
  const corners = [[220, -120], [220, 20], [-400, 20], [-400, -120]]
  let leg = 0, tier = 3
  const drops = []
  while (state.frame < 120 * 60 && tier && !pursuitBlocksControl()) {
    const [x, z] = corners[leg % 4]
    const along = leg % 2 ? z - v.z : x - v.x
    const ahead = Math.sign(along) * Math.min(Math.abs(along), 8)
    const dx = leg % 2 ? x - v.x : ahead
    const dz = leg % 2 ? ahead : z - v.z
    const delta = Math.atan2(dx, dz) - v.yaw
    const steer = clamp(3 * Math.atan2(Math.sin(delta), Math.cos(delta)) - .2 * v.angularVel)
    const goal = Math.min(20, Math.sqrt(36 + 13 * Math.max(0, Math.abs(along) - 10)))
    const pedal = clamp(goal - v.speed)
    tick(Math.max(pedal, 0), Math.max(-pedal, 0), steer)
    if (Math.hypot(x - v.x, z - v.z) < 6) leg++
    if (state.compliance.tier !== tier) {
      tier = state.compliance.tier
      drops.push(round(state.time))
    }
  }
  return { id, tier, drops, arrested: pursuitBlocksControl(), turns: leg, contacts: stats.contacts,
    x: round(v.x), z: round(v.z), seconds: round(state.time) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2]) trace = fs.createWriteStream(process.argv[2], { flags: 'wx' })
  let baseline
  for (const id of fleet) {
    process.stdout.write(JSON.stringify({ id, ...probes(id), pursuit: pursuit(id) }) + '\n')
    for (const run of ['clear', 'blocked', 'pass']) {
      const { traffic, ...summary } = atlantic(id, run)
      baseline ??= traffic
      assert.ok(traffic.length)
      assert.deepEqual(traffic, baseline, 'the opening fleet must match for all 15 trials')
      process.stdout.write(JSON.stringify({ id, run, cars: traffic.length, ...summary }) + '\n')
    }
  }
  trace?.end()
}
