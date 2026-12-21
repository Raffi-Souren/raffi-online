import test from 'node:test'
import assert from 'node:assert/strict'
import { createMissionRun, activateMissionRun, stepMissionRun } from '../game/mission-core.js'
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
for (const name of ['world', 'props', 'blocks', 'traffic', 'vehicles', 'life', 'npcs', 'radio', 'tapes', 'missions']) {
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
    [-40, 112], [-34, 110], [-28, 110], [-4, 144], [114, 204], [148, 205],
    [197, 209], [208, 212], [210, 235], [214, 245], [224, 242], [232, 218],
    [270, 220], [280, 228], [384, 226], [442, 170], [460, 164], [585, 70],
    [594, 59], [590, 44], [580, 40], [540, 20], [220, 20], [220, -250],
    [64, -246], [-54, -254], [-390, -244], [-430, -205], [-432, -196], [-408, -180],
    [-402, -148], [-402, 32], [-415, 96], [-415, 112], [-406, 118], [-316, 118],
    [-166, 86], [-82, 88], [-60, 112],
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
    [-260, 268], [-260, -380], [-410, -380], [-420, -396],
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
const routes = data.missions.missions.filter(m => m.startVehicle)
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
