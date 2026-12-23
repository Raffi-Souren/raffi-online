import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { bumperResponse, carYawTarget, integrateCar } from '../engine/handling-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const { archetypes } = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const fleet = Object.entries(archetypes).filter(([, a]) => (a.kind || 'car') === 'car')
const car = (speed = 0) => ({ kind: 'car', x: 0, z: 0, yaw: 0, speed, lateral: 0, angularVel: 0 })
const road = new CollisionWorld()
const gt = archetypes['grand-tourer'].handling
const coast = { throttle: 0, brake: 0, steer: 0, serviceBrake: true }
const gas = { ...coast, throttle: 1 }, brake = { ...coast, brake: 1 }
const dt = 1 / 60

test('the rack follows each car’s falloff unless an explicit fade speed takes precedence', () => {
  const coupe = archetypes['coupe-sport'].handling
  const angle = h => carYawTarget(h, 22, .5).angle
  assert.ok(angle(gt) > angle(coupe))
  assert.equal(angle(gt), angle({ ...gt, steerFadeSpeed: 10 + (1 - gt.steerFalloff) * 22 }))
  const bus = archetypes.bus.handling
  assert.equal(angle(bus), angle({ ...bus, steerFalloff: 1 }))
})

test('each car reaches fifth through four distinct power cuts with falling revs', () => {
  for (const [id, { handling }] of fleet) {
    const v = car()
    const gears = []
    for (let i = 0; i < 10 * 60; i++) {
      const { rpm, gear, shiftTimer, speed } = v
      stepVehicle(v, handling, gas, dt, road)
      if (v.gear !== gear) {
        gears.push(v.gear)
        if (gear) {
          assert.ok(v.rpm < rpm, id)
          assert.ok(v.shiftTimer > .09 - dt && v.shiftTimer <= .09, id)
        }
      } else if (shiftTimer > dt) {
        assert.ok(v.speed <= speed && v.shiftTimer < shiftTimer, id)
      }
      assert.ok(v.rpm >= .2 && v.rpm <= 1, id)
    }
    assert.deepEqual(gears, [1, 2, 3, 4, 5], id)
    assert.equal(v.shiftTimer, 0)
  }
})

test('a moving takeover starts in gear, braking works mid-shift and reverse clears the cut', () => {
  const v = car(25)
  stepVehicle(v, gt, gas, dt, road)
  assert.equal(v.gear, 3)
  assert.equal(v.shiftTimer, 0)
  const changing = { ...v, shiftTimer: .09 }
  assert.equal(integrateCar(v, gt, brake, dt).speed, integrateCar(changing, gt, brake, dt).speed)
  const backing = integrateCar({ ...changing, speed: -4 }, gt, brake, dt)
  assert.equal(backing.gear, 1)
  assert.equal(backing.shiftTimer, 0)
  assert.ok(backing.speed < -4)
})

test('a player stop holds on flat ground and grades until brake is released and pressed again', () => {
  for (const [id, { handling }] of fleet) {
    for (const pitch of [-.18, 0, .18]) {
      const v = { ...car(15), groundPitch: pitch }
      stepVehicle(v, handling, brake, dt, road)
      assert.ok(v.brakePressure > 0 && v.brakePressure < 1)
      for (let i = 0; i < 180; i++) {
        stepVehicle(v, handling, brake, dt, road)
        assert.ok(v.speed >= 0, id)
      }
      const atRest = v.z
      assert.equal(v.speed, 0, id)
      stepVehicle(v, handling, { ...brake, throttle: 1 }, dt, road)
      assert.equal(v.z, atRest)
      stepVehicle(v, handling, coast, dt, road)
      assert.equal(v.brakePressure, 0)
      for (let i = 0; i < 60; i++) stepVehicle(v, handling, brake, dt, road)
      assert.ok(v.speed < 0 && v.z < atRest, id)
    }
  }
})

test('a steep grade cannot roll a weak motor into the opposite gear at launch', () => {
  const bus = archetypes.bus.handling
  for (const [pedal, pitch] of [[gas, -.5], [brake, .5]]) {
    const v = { ...car(), groundPitch: pitch }
    for (let i = 0; i < 60; i++) stepVehicle(v, bus, pedal, dt, road)
    assert.equal(v.z, 0)
    assert.equal(v.speed, 0)
  }
})

test('the bus can follow the waterfront bend at city speed while grip still limits fast turns', () => {
  const bus = archetypes.bus.handling
  const crawl = carYawTarget(bus, 2, 1)
  const bend = carYawTarget(bus, 8, 1)
  const fast = carYawTarget(bus, 18, 1)
  assert.ok(crawl.angle > .7 && crawl.angle < Math.PI / 4)
  assert.ok(8 / bend.yaw < 10)
  assert.ok(fast.yaw * 18 <= bus.grip * 1.3 && fast.push > 0)
})

test('a scripted driver can still brake straight through into a three-point turn', () => {
  const v = car(3)
  for (let i = 0; i < 60; i++) stepVehicle(v, gt, { ...brake, serviceBrake: false }, dt, road)
  assert.ok(v.speed < -1 && !v.brakeHold)
})

test('the full fleet follows the same launch, left bend and right exit at 30, 60 and 120 Hz', () => {
  for (const [id, { handling }] of fleet) {
    const run = hz => {
      const v = car()
      for (const steer of [0, .85, -.7]) {
        for (let i = 0; i < hz; i++) stepVehicle(v, handling, { ...gas, steer }, 1 / hz, road)
      }
      return [v.x, v.z, v.yaw, v.speed, v.angularVel, v.lateral, v.wheel]
    }
    const reference = run(120)
    for (const hz of [30, 60]) run(hz).forEach((n, i) => assert.ok(Math.abs(n - reference[i]) < 1e-8, id))
  }
})

test('braking loads the front tyres, power plants the tail and cornering uses available thrust', () => {
  const v = Object.freeze({ ...car(14), wheel: .2, lateral: -.8 })
  const steer = .25
  const loaded = integrateCar(v, gt, { ...brake, steer }, dt)
  const planted = integrateCar(v, gt, { ...gas, steer }, dt)
  assert.ok(loaded.angularVel > planted.angularVel)
  assert.ok(Math.abs(loaded.lateral) > Math.abs(planted.lateral))
  const corner = Object.freeze({ ...car(18), wheel: 1 })
  const turning = integrateCar(corner, gt, { ...gas, steer: 1 }, dt)
  const straight = integrateCar(car(18), gt, gas, dt)
  assert.ok(turning.speed < straight.speed && turning.slip > 0)
  assert.ok(carYawTarget(gt, 18, 1).angle < carYawTarget(gt, 3, 1).angle)
  assert.ok(carYawTarget(gt, -5, 1).yaw < 0)
})

test('one lifted diagonal loses grip, a planar ramp retains all four contacts', () => {
  const v = { ...car(18), wheel: 1 }, input = { ...gas, steer: 1 }
  const level = integrateCar(v, gt, input, dt)
  const ramp = integrateCar({ ...v, tireSupport: [0, .5, 0, .5] }, gt, input, dt)
  const lifted = integrateCar({ ...v, tireSupport: [0, 1, 0, 0] }, gt, input, dt)
  assert.deepEqual(ramp, level)
  assert.ok(lifted.speed < level.speed && lifted.angularVel < level.angularVel)
})

test('a handbrake slide spends momentum, then stays still without a reverse twitch', () => {
  for (const [id, { handling }] of fleet) {
    const v = car(16)
    for (let i = 0; i < 240; i++) {
      const before = Math.hypot(v.speed, v.lateral)
      stepVehicle(v, handling, { ...coast, handbrake: true, steer: 1 }, dt, road)
      assert.ok(Math.hypot(v.speed, v.lateral) <= before + 1e-9, id)
      assert.ok(v.speed >= 0, id)
    }
    assert.equal(v.speed, 0)
    const yaw = v.yaw
    stepVehicle(v, handling, { ...gas, handbrake: true, steer: 1 }, dt, road)
    assert.equal(v.yaw, yaw)
  }
})

test('scraping either flank steers the car parallel to the wall without adding speed', () => {
  for (const sign of [-1, 1]) {
    const wall = new CollisionWorld()
    wall.add({ type: 'box', x: 0, z: 2.71, hx: 100, hz: 1 })
    const v = { ...car(17), yaw: 1.2 * sign, mesh: { userData: archetypes.sedan.silhouette } }
    const { handling } = archetypes.sedan
    stepVehicle(v, handling, coast, dt, wall)
    assert.ok(v.lastImpact > 5 && sign * v.angularVel > 0)
    assert.ok(Math.hypot(v.speed, v.lateral) < 17 && v.speed > 12)
    assert.ok(v.longitudinalAccel < 0 && sign * v.lateralAccel > 0)
    for (let i = 0; i < 120; i++) stepVehicle(v, handling, gas, dt, wall)
    assert.ok(v.speed > 12 && sign * v.yaw > 1.45 && v.z <= .011)
  }
})

test('opposite bumper hits twist opposite ways and a heavier obstacle absorbs more speed', () => {
  const strike = (bumper, struckMass) => bumperResponse(gt, { bumper, struckMass }, 5, .6, .8, 0)
  const light = strike(1, 1000), truck = strike(1, 3000), rear = strike(-1, 3000)
  assert.equal(truck.spin, -rear.spin)
  assert.ok(light.spin < truck.spin && truck.retained < light.retained)
  assert.equal(bumperResponse(gt, { bumper: 1 }, 18, 0, 1, 0).spin, 0)
})

test('the brake holds through contact, a sideswipe or a moving impact', () => {
  const blocked = { ...car(.01), stuckFrames: 12, impactFace: 1 }
  for (const condition of [{ brakeHold: true }, { impactFace: .2 }, { lateral: 3 }, { speed: 1 }]) {
    const motion = integrateCar({ ...blocked, ...condition }, gt, brake, dt)
    assert.ok(motion.brakeHold && motion.speed >= 0)
  }
})

test('a last inch of forward roll still engages the brake, never reverse on the same press', () => {
  for (const [id, { handling }] of fleet) {
    for (const hz of [30, 60, 120]) {
      const vehicle = car(.008)
      for (let frame = 0; frame < hz; frame++) stepVehicle(vehicle, handling, brake, 1 / hz, road)
      assert.equal(vehicle.speed, 0, id)
      stepVehicle(vehicle, handling, coast, 1 / hz, road)
      stepVehicle(vehicle, handling, brake, 1 / hz, road)
      assert.ok(vehicle.speed < 0, id)
    }
  }
})
