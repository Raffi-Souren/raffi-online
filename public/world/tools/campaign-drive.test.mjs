import test from 'node:test'
import assert from 'node:assert/strict'
import { createMissionRun, activateMissionRun, stepMissionRun, PARKED_SPEED } from '../game/mission-core.js'
import { createNight, stepApproach, relight } from '../game/blackout-core.js'
import { scoreDrive, scoreHandoff, claimTip } from '../game/courier-core.js'
import { missionStation } from '../game/signal-core.js'
import * as THREE from 'three'
import fs from 'node:fs'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
globalThis.screen = { width: 390, height: 844 }
const { spawnVehicle } = await import('../game/player.js')
const { data } = await import('../engine/state.js')
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const { buildWorld } = await import('../gen/world.js')
for (const name of ['world', 'props', 'blocks', 'traffic', 'vehicles', 'life', 'npcs', 'radio', 'tapes', 'missions', 'movement']) {
  data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
const city = buildWorld({ data, atlas, scene: new THREE.Scene(), materials: {}, grade: 'dusk' })
const collision = new CollisionWorld()
collision.addAll(city.collision)
const { initStorefronts } = await import('../game/storefronts.js')
const ctx = new Proxy({}, { get: () => () => ({ width: 0 }) })
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
initStorefronts({ scene: new THREE.Scene(), collision })

// The browser suite advances between jobs. Independently drive each route
// through the generated streets using only steering, gas and service brake.
// Static geometry only. The browser exercises the crew, chase and stations.
const turns = {
  'crate-dig': [
    [-40, 112], [-34, 110], [-24, 103], [54, 102], [60, 108], [60, 150], [68, 164], [114, 206], [148, 206.5],
    [197, 209], [214, 206], [220, 196], [220, -112], [212, -120],
    [172, -121], [66, -120], [60, -114], [60, 96], [54, 102], [-94, 102], [-100, 108], [-100, 154],
    [-106, 160], [-240, 160], [-248, 168], [-244, 184], [-236, 184], [-232, 168], [-224, 160],
    [-106, 160], [-100, 154], [-100, 108], [-94, 102], [-60, 104],
  ],
  'deal-clock': [
    [98, -256], [218, -286], [220, -306], [220, -380], [60, -380], [-100, -380],
    [-100, -250], [-100, -120], [-40, -120],
  ],
  'yard-run': [
    [380, 68], [380, 120], [442, 116], [548, 146], [558, 142], [560, 140],
    [610, 260], [540, 300], [470, 330], [444, 300], [380, 300], [380, 220],
    [450, 138], [484, 88], [520, 40],
  ],
  'escort': [
    [543, 17], [525, 20], [-400, 20], [-400, -190], [-450, -190],
  ],
  'blackout': [
    [-355, -380], [220, -380], [220, -300], [220, 20], [540, 20], [540, 110],
    [560, 140], [569, 170], [540, 244], [540, 300], [220, 300], [-260, 300],
    [-260, 268], [-260, -380], [-410, -380], [-420, -396], [-410, -380], [-106, -380],
    [-100, -374], [-100, 96], [-94, 102], [-60, 104],
  ],
}

function drivingLine(start, corners) {
  const line = [start]
  for (const [x, z] of corners) {
    const a = line.at(-1)
    const steps = Math.ceil(Math.hypot(x - a.x, z - a.z))
    for (let i = 1; i <= steps; i++) {
      line.push({ x: a.x + (x - a.x) * i / steps, z: a.z + (z - a.z) * i / steps })
    }
  }
  return line
}

const clamp = (x, min = -1) => Math.min(1, Math.max(min, x))
const dt = 1 / 60
const routes = data.missions.missions.filter(m => m.startVehicle && m.id !== 'crate-dig' && m.id !== 'blackout')
for (const mission of routes) checkRoute(mission)
checkRoute(routes.find(m => m.id === 'escort'), true)

function checkRoute(mission, fastRide = false) {
  test(fastRide ? 'Slow Jam leaves time to tune after missing the first request at 49 mph'
    : mission.id + ' can be driven in the loaner before time runs out', () => {
    const radio = fastRide ? { on: true, station: 'SUNS', choices: ['WGRD', 'SUNS', 'MNFR'] } : null
    let secondAt = null
    const { at, yaw, archetype } = mission.startVehicle
    const v = spawnVehicle(new THREE.Scene(), { actor: new THREE.MeshBasicMaterial() }, atlas,
      archetype, at.x, at.z, yaw, 'mission:' + mission.id)
    const run = activateMissionRun(createMissionRun(mission))
    run.station = missionStation(mission.id)
    const path = drivingLine(at, turns[mission.id])
    const sample = index => path[Math.min(path.length - 1, index)]
    const gap = p => Math.hypot(p.x - v.x, p.z - v.z)
    let d = 0
    for (let k = 0; k < mission.targetSeconds * 60 && run.status === 'active'; k++) {
      while (d + 1 < path.length && gap(sample(d + 1)) < gap(sample(d))) d++
      const aim = sample(d + Math.max(5, Math.round(v.speed * .45)))
      const angle = Math.atan2(aim.x - v.x, aim.z - v.z) - v.yaw
      const steer = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)) * 3.4 - v.angularVel * .2)
      let pace = fastRide ? 21.9 : run.collect ? 15 : run.escort ? 17 : 23
      // Anticipate bends and aim for a clean handoff before the lobby radius.
      for (let i = 2; i < 48; i += 2) {
        const a = sample(d + i - 2), b = sample(d + i + 4)
        const turn = Math.abs(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - v.yaw))
        if (turn > .22) pace = Math.min(pace, Math.sqrt(28 / turn + Math.max(0, i - 6) * 13))
      }
      if (mission.id === 'deal-clock') {
        const stop = run.route.points[run.completedPointIndexes.length]
        pace = Math.min(pace, Math.sqrt(26 + Math.max(0, gap(stop) - 12) * 13))
      }
      const throttle = clamp((pace - v.speed) * 1.5, 0)
      const brake = clamp((v.speed - pace) * .95, 0)
      stepVehicle(v, v.handling, { throttle, brake, steer, serviceBrake: true }, dt, collision)
      const score = scoreDrive(run, v, dt, radio)
      if (fastRide && score?.event?.type === 'request' && !score.event.first) secondAt = run.elapsed
      if (secondAt !== null && run.elapsed >= secondAt + 10 && score.requests.want) radio.station = score.requests.want
      const actor = { x: v.x, z: v.z, speed: v.speed, mode: 'vehicle', vehicleKind: v.kind,
        vehicleId: v.mesh.id, compliance: run.evade && k < 200 ? 5 : 0 }
      const events = stepMissionRun(run, actor, dt)
      if (run.station?.open) {
        // Station time is paused. Model a successful drop or link at rest.
        v.speed = v.lateral = v.angularVel = 0
        run.station.open = false
        run.station.cleared = true
        events.push(...stepMissionRun(run, actor, 0))
      }
      for (const event of events) scoreHandoff(run, event)
    }
    assert.equal(run.status, 'complete', 'Stopped at ' + v.x + ', ' + v.z)
    if (run.collect) assert.equal(run.collectedIndexes.length, 6)
    if (run.station) assert.equal(run.station.cleared, true)
    if (fastRide) {
      assert.ok(secondAt !== null && run.elapsed - secondAt >= 15)
      assert.equal(run.courier.requests.played, 1)
    }
    // Four smooth handoffs in a row: $4 + $5 + $6 + $7.
    if (mission.id === 'deal-clock') assert.equal(claimTip(run), 22)
    if (mission.id === 'yard-run' || run.escort) assert.ok(claimTip(run) > 0)
  })
}

/** Steering, gas and service brake along a line, easing off for its bends. Returns where on the line the ride is. */
function follow(v, path, d, cruise) {
  const sample = index => path[Math.min(path.length - 1, index)]
  const gap = p => Math.hypot(p.x - v.x, p.z - v.z)
  while (d + 1 < path.length && gap(sample(d + 1)) < gap(sample(d))) d++
  const aim = sample(d + Math.max(5, Math.round(v.speed * .45)))
  const angle = Math.atan2(aim.x - v.x, aim.z - v.z) - v.yaw
  let pace = cruise
  for (let i = 2; i < 48; i += 2) {
    const a = sample(d + i - 2), b = sample(d + i + 4)
    const turn = Math.abs(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - v.yaw))
    if (turn > .22) pace = Math.min(pace, Math.sqrt(28 / turn + Math.max(0, i - 6) * 13))
  }
  stepVehicle(v, v.handling, {
    throttle: clamp((pace - v.speed) * 1.5, 0), brake: clamp((v.speed - pace) * .95, 0),
    steer: clamp(Math.atan2(Math.sin(angle), Math.cos(angle)) * 3.4 - v.angularVel * .2), serviceBrake: true,
  }, dt, collision)
  return d
}

test('BLACKOUT: drive the loaner quietly to all five relays, then park on Bedford and walk to the decks', () => {
  const mission = data.missions.missions.find(m => m.id === 'blackout')
  const { at, yaw, archetype } = mission.startVehicle
  const v = spawnVehicle(new THREE.Scene(), { actor: new THREE.MeshBasicMaterial() }, atlas, archetype, at.x, at.z, yaw, 'mission:blackout')
  const run = activateMissionRun(createMissionRun(mission))
  const relays = run.route.points.filter(point => point.relay)
  assert.equal(relays.length, 5)
  const night = createNight(relays.map(({ x, z, relay }) => ({ x, z, id: relay })))
  const path = drivingLine(at, turns.blackout)
  let d = 0
  const park = path.at(-1)
  for (const stop of [...relays, park]) {
    const near = () => Math.hypot(stop.x - v.x, stop.z - v.z)
    for (let k = 0; k < 120 * 60; k++) {
      // Brake before we're heard, then pull up within range of the cabinet.
      const pace = Math.min(23, Math.sqrt(25 + Math.max(0, near() - 35) * 12), Math.sqrt(1 + Math.max(0, near() - 5) * 8))
      d = follow(v, path, d, pace)
      const actor = { mode: 'vehicle', x: v.x, z: v.z, speed: v.speed, compliance: 1 }
      stepApproach(night, actor)
      stepMissionRun(run, actor, dt)
      if (run.station?.open || (stop === park && near() <= 3 && Math.abs(v.speed) <= PARKED_SPEED)) break
    }
    const where = 'at ' + v.x + ', ' + v.z + ' on the way to ' + (stop.relay || 'Bedford')
    assert.ok(Math.abs(v.speed) <= PARKED_SPEED, where)
    v.speed = v.lateral = v.angularVel = 0
    if (stop === park) {
      assert.ok(near() <= 3, where)
      assert.equal(run.station.open, false)
      break
    }
    assert.equal(run.station?.open, true, where)
    assert.equal(run.station.type, stop.station)
    run.station.open = false
    run.station.cleared = true
    const events = stepMissionRun(run, { mode: 'vehicle', x: v.x, z: v.z, speed: 0, compliance: 1 }, 0)
    assert.equal(events[0].type, 'point')
    assert.equal(relight(night, stop.relay).quiet, true, where)
  }
  assert.equal(run.completedPointIndexes.length, 5)
  const decks = run.route.points.at(-1)
  const walk = drivingLine(v, [[decks.x, decks.z]])
  for (const { x, z } of walk) {
    stepMissionRun(run, { mode: 'foot', x, z, compliance: 0 }, 1 / data.movement.walkSpeed)
    assert.equal(run.station.open, false)
  }
  const here = { mode: 'foot', x: decks.x, z: decks.z, compliance: 0 }
  assert.equal(stepMissionRun(run, { ...here, ask: 'route:5' }, dt)[0].station.type, 'block-party')
  run.station.open = false
  run.station.cleared = true
  stepMissionRun(run, here, 0)
  assert.equal(run.status, 'complete')
})

test('crate-dig: three parts on the block on foot, three by scooter, and the mix, before time runs out', () => {
  const mission = data.missions.missions.find(m => m.id === 'crate-dig')
  const { at, yaw, archetype } = mission.startVehicle
  const v = spawnVehicle(new THREE.Scene(), { actor: new THREE.MeshBasicMaterial() }, atlas, archetype, at.x, at.z, yaw, 'mission:crate-dig')
  const run = activateMissionRun(createMissionRun(mission))
  const collect = run.collect.points
  const foot = { x: mission.marker.x, z: mission.marker.z }
  /** Every metre on foot runs the clock, at a walk, and nothing opens by itself on the way. */
  function walk(to, room = null) {
    const far = Math.hypot(to.x - foot.x, to.z - foot.z), from = { ...foot }
    const steps = Math.ceil(far / data.movement.walkSpeed * 60)
    for (let i = 1; i <= steps; i++) {
      foot.x = from.x + (to.x - from.x) * i / steps
      foot.z = from.z + (to.z - from.z) * i / steps
      assert.deepEqual(stepMissionRun(run, { mode: 'foot', room, ...foot }, dt), [])
    }
  }
  function work(stage, index, room = null) {
    const events = stepMissionRun(run, { mode: 'foot', room, ...foot, ask: `${stage}:${index}` }, dt)
    assert.deepEqual(events.map(({ type }) => type), ['station'], `nobody to ask at ${stage} ${index}`)
    run.station.open = false
    run.station.cleared = true
    return stepMissionRun(run, { mode: 'foot', room, ...foot }, 0)
  }
  const shop = data.world.interiors.find(({ id }) => id === 'b-side')
  const yard = shop.doors.find(({ id }) => id === 'yard')
  function through(door) { foot.x = door.x; foot.z = door.z }

  // In at the front for Ray's bass, out the back to Otis, round the corner to Lorna.
  walk(shop.exit); through(shop.spawn)
  walk({ x: 0, z: -4 }, 'b-side'); walk(collect[0].room, 'b-side'); work('collect', 0, 'b-side')
  walk({ x: 0, z: -4 }, 'b-side'); walk(yard.in, 'b-side'); through(yard.out)
  walk(collect[2]); work('collect', 2)
  walk({ x: -100, z: 143 }); walk({ x: -100, z: 111 }); walk(collect[1]); work('collect', 1)
  walk(at)
  assert.deepEqual([...run.collectedIndexes].sort(), [0, 1, 2])

  const path = drivingLine(at, turns['crate-dig'])
  let d = 0
  for (const [index, park] of [[5, [148, 206.5]], [4, [172, -121]], [3, [-244, 184]], [null, [-60, 104]]]) {
    const near = () => Math.hypot(park[0] - v.x, park[1] - v.z)
    for (let k = 0; k < 120 * 60 && near() > 3; k++) {
      d = follow(v, path, d, Math.min(17, Math.sqrt(9 + near() * 11)))
      stepMissionRun(run, { x: v.x, z: v.z, speed: v.speed, mode: 'vehicle', vehicleKind: v.kind, vehicleId: v.mesh.id, compliance: 0 }, dt)
      assert.equal(run.status, 'active', `out of time at ${Math.round(v.x)}, ${Math.round(v.z)}`)
    }
    assert.ok(near() <= 3, `never got to ${park}: stuck at ${v.x}, ${v.z}`)
    v.speed = v.lateral = v.angularVel = 0
    foot.x = v.x; foot.z = v.z
    if (index === null) break
    walk(collect[index]); work('collect', index); walk({ x: v.x, z: v.z })
  }
  assert.equal(run.collectedIndexes.length, 6)
  walk(shop.exit); through(shop.spawn)
  walk({ x: 0, z: -4 }, 'b-side'); walk(run.route.points[0].room, 'b-side')
  assert.ok(work('route', 0, 'b-side').some(({ type }) => type === 'complete'))
  assert.equal(run.status, 'complete')
  // Walking every step and driving at a sane pace still leaves time to spare.
  assert.ok(run.elapsed < mission.targetSeconds - 45, `took ${run.elapsed.toFixed(1)} s`)
})
