import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { footFollow } from '../engine/foot-follow-core.js'
import { exitMomentum, exitRollPose, coastControls } from '../game/ride-exit-core.js'
import { findStreetVault } from '../game/traversal-core.js'
import { onUpperLevel } from '../game/loft-controls-core.js'
import { streetReflex } from '../game/street-reflex-core.js'
import { impactHeat, nextHeatFill } from '../game/police-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { state, data, bus } = await import('../engine/state.js')
const { CollisionWorld, penetrationDepth } = await import('../engine/physics.js')
const { cam, initCamera, setCameraMode, updateCamera, movementBasis } = await import('../engine/camera.js')
const { initPlayer, player, updatePlayer, updateCoastingCars, spawnVehicle,
  enterVehicle, exitVehicle, teleportPlayer } = await import('../game/player.js')
const { initNpcSim, updateNpcSim, resetNpcToStart, disposeNpcSim, setNpcRecording,
  snapshotNpcRun, npcActivitySnapshot, soundHorn } = await import('../game/npc-sim.js')

for (const name of ['world', 'blocks', 'npcs', 'vehicles', 'props', 'radio']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'))
}
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v] }
const materials = { actor: new THREE.MeshBasicMaterial() }
const dt = 1 / 60
const close = (n, expected, tolerance = 1e-6) => assert.ok(Math.abs(n - expected) < tolerance, n + ' vs ' + expected)
function street(t) {
  Object.assign(state, { mode: 'foot', time: 0, interior: null })
  Object.assign(state.player, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, vehicle: null })
  player.vehicle = null
  const scene = new THREE.Scene(), world = new CollisionWorld()
  initPlayer(scene, materials, atlas)
  initCamera(16 / 9)
  setCameraMode('chase')
  updateCamera(0, state.player, { x: 0, z: 0 }, 16 / 9)
  t.after(() => {
    disposeNpcSim()
    scene.traverse(object => object.geometry?.dispose())
  })
  return { scene, world }
}

test('a deliberate street vault checks the full path, rotated width, landing and bounds', () => {
  const world = new CollisionWorld()
  const rail = { type: 'box', x: 0, z: .8, ry: Math.PI / 6, hx: 1.6, hz: .1, height: .8 }
  world.add(rail)
  const p = { x: 0, y: 0, z: 0 }
  const find = (bodies, bounds) => findStreetVault(world, p, 0, 1, bodies, bounds)
  const to = find()
  assert.equal(to.barrier, rail)
  assert.ok(to.z > 1.4 && to.z < 1.7)
  assert.equal(penetrationDepth(world, to.x, to.z, .45), 0)
  assert.equal(find([{ type: 'circle', x: 0, z: to.z, r: .4 }]), null)
  assert.equal(find([], { maxZ: 7 }), null)
  for (const height of [.44, 1.26]) { rail.height = height; assert.equal(find(), null) }
  rail.height = 1.25
  assert.ok(find())
  rail.tag = 'seawall'
  assert.equal(find(), null)
  rail.tag = 'rail'
  assert.equal(findStreetVault(world, p, 0, -1), null)
  world.add({ type: 'box', x: 0, z: to.z + .22, hx: 1.2, hz: .1, height: 4 })
  assert.equal(find(), null)
})

test('jump crosses an actual bench in 23 ticks, carrying 70% momentum into the next step', t => {
  const { world } = street(t)
  const { fx, fz } = movementBasis()
  const def = data.props.props.bench.collide
  const barrier = { type: 'box', x: fx * .92, z: fz * .92, hx: 1, hz: .3, vaultHeight: def.vaultHeight, ry: -Math.atan2(fx, fz) }
  world.add(barrier)
  const p = state.player
  p.vx = fx * 2.8; p.vz = fz * 2.8
  let peak = 0
  for (let i = 0; i < 23; i++) {
    updatePlayer(dt, { move: { x: 0, y: 1 }, jumpPressed: !i, jump: !i }, world, 0)
    if (i < 22) assert.equal(p.traversal.phase, 'vault')
    peak = Math.max(peak, p.y)
  }
  assert.ok(peak > def.vaultHeight)
  assert.ok(p.traversal.grounded && p.z * fz + p.x * fx > 1.7)
  close(Math.hypot(p.vx, p.vz), 2.8 * .7)
  assert.equal(penetrationDepth(world, p.x, p.z, .45), 0)
})

test('a roll transfers longitudinal and lateral motion, and respects reduced motion', () => {
  const car = { speed: 10, yaw: Math.PI / 2, lateral: 2 }
  assert.equal(exitMomentum(car, false).coast, false)
  assert.equal(exitMomentum({ ...car, kind: 'scooter' }, true).coast, false)
  assert.equal(exitMomentum({ ...car, speed: -1 }, true).coast, false)
  assert.equal(exitMomentum({ ...car, speed: 7 }, true).roll, 0)
  const exit = exitMomentum(car, true)
  close(exit.vx, 5.5); close(exit.vz, -1.1); close(exit.roll, .45)
  assert.equal(coastControls(11).brake, .65)
  assert.equal(coastControls(-3).brake, 0)
  close(exitRollPose(.225, false).angle, Math.PI)
  assert.equal(exitRollPose(.225, true).angle, 0)
  close(exitRollPose(0, false).drop, 0)
})

test('a fast dismount lets the car run on, brakes without reversing and sweeps the wall during recovery', t => {
  const { scene, world } = street(t)
  const v = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'coast')
  enterVehicle(v)
  v.speed = 24
  world.add({ type: 'box', x: 0, z: 9, hx: 6, hz: .2 })
  assert.ok(exitVehicle(world))
  assert.equal(player.stagger, .45)
  assert.equal(v.speed, 24)
  close(player.loco.vz, .55 * 24)
  assert.ok(onUpperLevel(state))
  for (let tick = 0; tick < 120; tick++) {
    updateCoastingCars(dt, world)
    updatePlayer(dt, { move: { x: 0, y: 0 }, jumpPressed: tick === 4 }, world, 0)
    assert.ok(v.speed >= 0)
    if (!tick) assert.ok(v.speed > 23 && v.z > .38)
  }
  assert.equal(v.speed, 0)
  assert.ok(!v.coastingOut && v.z > 4 && v.z < 8)
  close(v.mesh.position.z, v.z)
  assert.equal(player.stagger, 0)
  assert.equal(state.player.y, 0)
  assert.ok(state.player.z > 1)
  assert.equal(onUpperLevel(state), false)
})

test('an unoccupied reversing car brakes to rest and a warp parks all cars immediately', t => {
  const { scene, world } = street(t)
  const v = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'coast')
  enterVehicle(v)
  v.speed = -6
  exitVehicle(world)
  for (let tick = 0; tick < 180; tick++) updateCoastingCars(dt, world)
  assert.equal(v.speed, 0)
  assert.ok(v.z < -.4 && v.z > -6)
  enterVehicle(v); v.speed = 10
  exitVehicle(world)
  teleportPlayer(10, 10)
  assert.equal(v.speed, 0)
  assert.equal(player.stagger, 0)
})

test('shoulder follow delays .4 s, scales with feel and never catches a pure strafe', () => {
  for (const hz of [30, 60, 120]) {
    let follow = null, yaw = Math.PI
    for (let i = 0; i < hz; i++) {
      follow = footFollow(follow, { x: .7, y: .7 }, 1, yaw, 1 / hz, .5)
      yaw += follow.turn
      if (i < hz * .4) close(yaw, Math.PI)
    }
    close(yaw, Math.PI + .6 * .85 * .5)
    assert.equal(footFollow(follow, { x: 1, y: 0 }, 1, yaw, dt, 1), null)
    assert.equal(footFollow(follow, { x: 1, y: 1 }, 1, yaw, dt, 0), null)
  }
})

test('a diagonal walk stays on one line while the lens eases round behind it', t => {
  const { world } = street(t)
  const basis = movementBasis(), yaw = cam.currentYaw
  const move = { x: 1, y: 1 }
  const p = state.player
  for (let i = 0; i < 120; i++) {
    updatePlayer(dt, { move }, world, 0)
    updateCamera(dt, p, { x: p.vx, z: p.vz }, 16 / 9, world, move)
  }
  close(p.x * (basis.fz + basis.rz) - p.z * (basis.fx + basis.rx), 0, .005)
  assert.ok(Math.abs(cam.currentYaw - yaw) > .6)
  cam.manualFootLook = true
  updateCamera(dt, p, { x: p.vx, z: p.vz }, 16 / 9, world, move)
  assert.equal(cam.heldBasis, null)
})

test('opening a menu arms Rewind without putting a replay notice on the street', async t => {
  const { scene, world } = street(t)
  const { initHud } = await import('../game/hud.js')
  const { initReplay, beginRecordingRun, endRecordingRun, disposeReplay } = await import('../game/replay.js')
  globalThis.document = { getElementById: () => null }
  t.after(() => { disposeReplay(); delete globalThis.document })
  const toast = { textContent: '', classList: { add() {} } }, rewindBtn = {}
  initHud({ toast })
  initReplay({ scene, materials, collision: world, atlas, seed: 'FIXED', elements: { rewindBtn } })
  beginRecordingRun()
  assert.equal(endRecordingRun({ silent: true }), false)
  assert.equal(rewindBtn.disabled, true)
  assert.equal(toast.textContent, '')
  beginRecordingRun()
  for (let i = 0; i < 120; i++) updateNpcSim(dt)
  assert.equal(endRecordingRun({ silent: true }), true)
  assert.equal(rewindBtn.disabled, false)
  assert.equal(toast.textContent, '')
})

test('32 desktop walkers, 16 on phones, extra routes wake locally and clear on reset', t => {
  const { scene, world } = street(t)
  const setup = desktop => initNpcSim({ scene, desktop, materials, atlas, collision: world, seed: 'FIXED' })
  setup(false)
  assert.equal(npcActivitySnapshot().length, 16)
  setup(true)
  const initial = npcActivitySnapshot(), extra = initial.slice(16)
  assert.equal(initial.length, 32)
  assert.equal(new Set(extra.map(a => a.activity)).size, 16)
  const walker = extra[0]
  Object.assign(state.player, { x: walker.x + 66, z: walker.z })
  updateNpcSim(dt)
  assert.equal(npcActivitySnapshot()[16].visible, false)
  Object.assign(state.player, { x: walker.x + 63 })
  for (let i = 0; i < 30; i++) updateNpcSim(dt)
  const moved = npcActivitySnapshot()[16]
  assert.ok(moved.visible && Math.abs(moved.z - walker.z) > .5)
  resetNpcToStart()
  close(npcActivitySnapshot()[16].z, walker.z)
})

test('pedestrians pick the earliest threat and clear its lane in either travel direction', () => {
  const car = { x: 0, z: 0, yaw: 0, width: 1.8, length: 4.5, speed: 10 }
  const person = { x: .5, z: 8 }
  assert.equal(streetReflex(person, [car]).dx, 1)
  const faster = { ...car, x: 1, speed: 20 }
  assert.equal(streetReflex(person, [car, faster]).dx, -1)
  assert.equal(streetReflex(person, [{ ...car, z: 16, speed: -6 }]).dx, 1)
  for (const change of [{ x: 2.71 }, { z: -4 }, { z: 10 }, { speed: 5 }, { width: .6 }, { y: 2.5 }]) {
    assert.equal(streetReflex(person, [{ ...car, ...change }]), null)
  }
  assert.equal(streetReflex(person, [], { x: .5, z: -1 }), null)
  const back = streetReflex(person, [], car)
  assert.equal(back.target, 'horn')
  assert.ok(back.dz > .98)
})

test('an approaching car triggers one 350 ms sidestep in the replay stream, then the errand resumes', t => {
  const { scene, world } = street(t)
  initNpcSim({ scene, desktop: true, materials, atlas, collision: world, seed: 'FIXED' })
  const [resident] = npcActivitySnapshot()
  const car = spawnVehicle(scene, materials, atlas, 'grand-tourer', resident.x - .3, resident.z - 10, 0, 'approach')
  setNpcRecording(true)
  updateNpcSim(dt)
  const walkX = npcActivitySnapshot()[0].x
  for (let i = 0; i < 21; i++) {
    car.mesh.position.z += 12 * dt
    updateNpcSim(dt)
    assert.equal(npcActivitySnapshot()[0].verb, 'flee')
  }
  const cleared = npcActivitySnapshot()[0]
  close(cleared.x - walkX, 4.2 * .35, .005)
  updateNpcSim(dt)
  assert.equal(npcActivitySnapshot()[0].verb, 'walk')
  const dodges = snapshotNpcRun().decisions.filter(d => d.target === 'clear-lane' && d.actorId === resident.id)
  assert.equal(dodges.length, 1)
})

test('horn sounds once per tap, turns a nearby resident and leaves distant walkers alone', t => {
  const { scene, world } = street(t)
  initNpcSim({ scene, materials, atlas, collision: world, seed: 'FIXED' })
  const [resident] = npcActivitySnapshot()
  const car = { x: resident.x - 4, z: resident.z, kind: 'car' }
  const sounds = []
  t.after(bus.on('sfx', id => sounds.push(id)))
  assert.ok(!soundHorn({ ...car, kind: 'skateboard' }))
  assert.ok(soundHorn(car))
  assert.ok(!soundHorn(car))
  for (let i = 0; i < 20; i++) updateNpcSim(dt)
  const [closeBy, beyond] = npcActivitySnapshot()
  assert.equal(closeBy.target, 'horn')
  assert.ok(closeBy.x > resident.x + .3)
  assert.notEqual(beyond.target, 'horn')
  assert.deepEqual(sounds, ['car-horn'])
  assert.equal(data.radio.sfx['car-horn'].layers.length, 2)
  for (let i = 0; i < 10; i++) updateNpcSim(dt)
  assert.ok(soundHorn(car))
})

test('Heat gains show progress, ignore parking knocks and walls, and require distinct props', () => {
  close(nextHeatFill(1, 8), .5)
  close(nextHeatFill(3, 40), .5)
  assert.equal(nextHeatFill(5, 80), 0)
  assert.equal(nextHeatFill(2, 2), 0)
  const ram = { speed: 13, car: true }
  assert.equal(impactHeat(null, 0, { ...ram, speed: 5 }).heat, 0)
  const first = impactHeat(null, 0, ram)
  assert.ok(first.heat > 0)
  assert.equal(impactHeat(first, 1, ram).heat, 0)
  assert.ok(impactHeat(first, 2, ram).heat > 0)
  const post = { speed: 8, prop: {} }
  const strike = impactHeat(first, 1, post)
  assert.equal(strike.heat, 0)
  assert.equal(impactHeat(strike, 2, { speed: 16 }).heat, 0)
  assert.equal(impactHeat(strike, 3, post).heat, 0)
  assert.ok(impactHeat(strike, 3, { ...post, prop: {} }).heat > 0)
  assert.equal(impactHeat(strike, 7, { ...post, prop: {} }).heat, 0)
})

test('desktop pursuit guidance yields to jobs and restores the original goal on escape', async t => {
  const { initHud, setCompliance, setObjective, currentObjective } = await import('../game/hud.js')
  const objective = { textContent: '' }
  const { mode, interior } = state
  const active = state.mission.active
  t.after(() => { Object.assign(state, { mode, interior }); state.mission.active = active })
  Object.assign(state, { mode: 'foot', interior: null })
  state.mission.active = null
  initHud({ compliance: { dataset: {} }, objective })
  setObjective('GO TO · CRATE DIG')
  setCompliance(2)
  assert.match(objective.textContent, /out of sight/i)
  state.mode = 'vehicle'
  setCompliance(2)
  assert.match(objective.textContent, /repaint/i)
  assert.equal(currentObjective(), 'GO TO · CRATE DIG')
  setCompliance(0)
  assert.equal(objective.textContent, currentObjective())
  state.mission.active = 'deal-clock'
  setObjective('SECOND LOBBY')
  setCompliance(2)
  assert.equal(objective.textContent, 'SECOND LOBBY')
})

test('Heat pips show a partial tier, pulse on rising Heat only and respect reduced motion', async t => {
  const { initHud, setCompliance } = await import('../game/hud.js')
  const pips = { children: [], appendChild(node) { this.children.push(node) } }
  const compliance = { dataset: {} }
  let pulses = 0
  globalThis.document = { createElement() {
    const pip = {}
    return Object.assign(pip, {
      classList: { toggle: (_, on) => { pip.on = on } },
      style: { setProperty: (_, charge) => { pip.charge = charge } },
      animate: () => { pulses++ },
    })
  } }
  t.after(() => { delete globalThis.document })
  initHud({ pips, compliance })
  cam.reducedMotion = false
  state.compliance.heat = 8
  setCompliance(1)
  assert.equal(pips.children[0].on, true)
  assert.equal(pips.children[1].on, false)
  assert.equal(pips.children[1].charge, '50%')
  setCompliance(1)
  assert.equal(pulses, 1)
  cam.reducedMotion = true
  state.compliance.heat = 22
  setCompliance(2)
  assert.equal(pulses, 1)
  setCompliance(0)
  assert.ok(pips.children.every(pip => !pip.on && pip.charge === '0%'))
})

test('a car rolling away after an exit can still strike a pole without shaking the walker', t => {
  const { scene, world } = street(t)
  const v = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'last-lamp')
  enterVehicle(v)
  v.speed = 18
  v.boosting = true
  v.longitudinalAccel = 5
  v.lateralAccel = 2
  v.brakePressure = .5
  v.surge = .4
  v.nitro = .2
  world.add({ type: 'circle', tag: 'streetlight-modern', x: 0, z: 6, r: .18 })
  const sounds = [], feedback = []
  t.after(bus.on('sfx', id => sounds.push(id)))
  t.after(bus.on('impact', event => feedback.push(event)))
  assert.ok(exitVehicle(world))
  assert.equal(v.longitudinalAccel, 0)
  assert.equal(v.lateralAccel, 0)
  assert.equal(v.brakePressure, 0)
  assert.equal(v.speed, 18)
  assert.equal(v.boosting, false)
  assert.equal(v.surge, 0)
  assert.equal(v.nitro, .2)
  for (let tick = 0; tick < 120; tick++) {
    state.time += dt
    updateCoastingCars(dt, world)
  }
  assert.equal(sounds.filter(id => id === 'pole-tonk').length, 1)
  assert.deepEqual(feedback, [])
  assert.equal(v.coastingOut, false)
})

test('a rolling car still in reach offers immediate re-entry and clears the prompt once out of range', async t => {
  const { scene, world } = street(t)
  const { contextAction } = await import('../game/player.js')
  const { initHud, setInteractionPrompt } = await import('../game/hud.js')
  const interactionLabel = {}, interactionKey = {}
  initHud({ interactionLabel, interactionKey })
  const v = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'return')
  enterVehicle(v)
  v.speed = 3
  assert.ok(exitVehicle(world))
  updateCoastingCars(dt, world)
  const prompt = contextAction([v])
  setInteractionPrompt(prompt)
  assert.ok(v.speed > 0 && v.z > 0)
  assert.equal(state.player.speed, 0)
  assert.equal(interactionLabel.textContent, 'DRIVE GRAND TOURER')
  assert.ok(prompt.target === v && enterVehicle(prompt.target))
  assert.ok(!v.coastingOut && player.vehicle === v)
  setInteractionPrompt(contextAction([v]))
  assert.equal(interactionLabel.textContent, 'EXIT GRAND TOURER')
  v.speed = 17
  assert.ok(exitVehicle(world))
  for (let i = 0; i < 120; i++) updateCoastingCars(dt, world)
  setInteractionPrompt(contextAction([v]))
  assert.equal(interactionKey.textContent, '')
  assert.equal(interactionLabel.textContent, '')
})

test('at Lonnie’s stop the horn comes first, then a reachable ride, then a chat', async t => {
  const { scene } = street(t)
  const { contextAction } = await import('../game/player.js')
  const { activateMissionRun, createMissionRun, stepMissionRun, workInReach } = await import('../game/mission-core.js')
  const { initRegulars, postRegular, regularContext } = await import('../game/regulars.js')
  for (const name of ['missions', 'regulars', 'life']) {
    data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
  }
  const mission = data.missions.missions.find(m => m.id === 'crate-dig')
  const run = activateMissionRun(createMissionRun(mission))
  const horn = run.collect.points.find(p => p.who?.id === 'lonnie')
  const previous = state.mission
  t.after(() => { state.mission = previous; player.nearbyVehicle = null })
  state.mission = { active: mission.id, data: mission, collectedIndexes: run.collectedIndexes }
  initRegulars({ scene, materials, atlas })
  postRegular('lonnie', horn.who)
  const actor = { x: horn.x, z: horn.z - 1, mode: 'foot' }
  Object.assign(state.player, { x: actor.x, z: actor.z })
  const scooter = spawnVehicle(scene, materials, atlas, 'scooter', actor.x + .5, actor.z, 0, 'ride')
  const work = workInReach(run, actor)
  const play = { ...horn, kind: 'work', target: work.key }
  const talk = regularContext()
  assert.equal(talk.target, 'lonnie')
  const prompt = () => contextAction([scooter], [workInReach(run, actor) ? play : talk])
  const before = prompt().kind
  const nearBefore = player.nearbyVehicle
  // Just outside the work circle, the conversation is still available.
  state.player.z = horn.who.z - 1
  scooter.z = state.player.z
  scooter.x = actor.x + 2
  assert.equal(contextAction([scooter], [talk]), talk)
  state.player.z = scooter.z = actor.z
  stepMissionRun(run, { ...actor, ask: work.key }, dt)
  assert.equal(run.station.type, 'reply')
  Object.assign(run.station, { open: false, cleared: true })
  stepMissionRun(run, actor, dt)
  assert.deepEqual(run.collectedIndexes, [work.index])
  scooter.x = actor.x + 2
  const after = prompt().kind
  assert.deepEqual([before, after], ['work', 'enter'])
  assert.equal(nearBefore, null)
  assert.equal(player.nearbyVehicle, scooter)
  scooter.occupied = true
  assert.equal(prompt(), talk)
  assert.equal(player.nearbyVehicle, null)
  scooter.occupied = false
  scooter.x = actor.x + scooter.enterRadius + .1
  assert.equal(prompt(), talk)
  scooter.x = actor.x + 2
  assert.equal(contextAction([scooter], [{ ...talk, target: 'otis' }]).target, 'otis')
  state.mission.active = null
  assert.equal(prompt(), talk)
})
