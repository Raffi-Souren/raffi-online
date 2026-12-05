import assert from 'node:assert/strict'
import test from 'node:test'
import { CAR_HIT, carHitsPeople, overlapsCar, planCarHit, carHitLine, CAR_HIT_LINES } from '../game/car-hit-core.js'
import { POLICE, heatTier, heatForTier, reportCrime, cooledHeat, canBeArrested, arrestFine } from '../game/police-core.js'
import fs from 'node:fs'
import { DAMAGE, addImpactDamage, damageStage, damagePerformance, damagedHandling, damagedControls, smokeFor } from '../game/car-damage-core.js'

// The real vehicle step, for driving a damaged car (physics.js reads a few browser globals).
globalThis.location ??= { search: '' }
globalThis.matchMedia ??= () => ({ matches: false })
globalThis.window ??= { devicePixelRatio: 1 }
globalThis.screen ??= { width: 1280, height: 720 }
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const vehicles = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url), 'utf8'))

// ------------------------------------------------------------ car hits ---

test('a car at walking pace stops for people; any faster and it goes through', () => {
  assert.equal(carHitsPeople(0), false)
  assert.equal(carHitsPeople(CAR_HIT.minSpeed - 0.1), false)
  assert.equal(carHitsPeople(CAR_HIT.minSpeed), true)
  assert.equal(carHitsPeople(-8), true, 'backing over someone counts too')
})

test('the footprint: a person beside the bumper is hit, a person a step past the side mirror is not', () => {
  const car = { x: 10, z: 5, yaw: Math.PI / 2, halfWidth: 0.95, halfLength: 2.3 }
  // Facing +x: along the x axis is the car's length.
  assert.equal(overlapsCar(car, { x: 12.5, z: 5, r: 0.4 }), true, 'just past the nose')
  assert.equal(overlapsCar(car, { x: 12.8, z: 5, r: 0.4 }), false)
  assert.equal(overlapsCar(car, { x: 10, z: 6.2, r: 0.4 }), true, 'against the door')
  assert.equal(overlapsCar(car, { x: 10, z: 6.5, r: 0.4 }), false)
})

test('a hit throws them forward and off to the side they stood on, farther the faster you were going', () => {
  const car = { x: 0, z: 0, yaw: 0, speed: 12 }
  const left = planCarHit(car, { x: -0.5, z: 2 }, 3)
  const right = planCarHit(car, { x: 0.5, z: 2 }, 3)
  assert.ok(left.bump.dirZ > 0 && right.bump.dirZ > 0, 'along the travel')
  assert.ok(Math.sign(left.bump.dirX) !== Math.sign(right.bump.dirX), 'each to their own side')
  assert.ok(Math.abs(Math.hypot(left.bump.dirX, left.bump.dirZ) - 1) < 1e-9)
  const slow = planCarHit({ ...car, speed: 4 }, { x: 0.5, z: 2 }, 3)
  const fast = planCarHit({ ...car, speed: 30 }, { x: 0.5, z: 2 }, 3)
  assert.ok(fast.bump.distance > slow.bump.distance)
  assert.ok(fast.bump.distance <= CAR_HIT.fling.max)
  assert.ok(fast.heat > slow.heat && fast.heat <= CAR_HIT.heat.max)
  // They fall away from a point behind them on the throw: knockdown-core tips them along it.
  assert.ok(Math.abs(right.fromX - (0.5 - right.bump.dirX)) < 1e-9)
  assert.equal(right.bump.start, 3)
  assert.equal(right.bump.lookUntil, 3, 'thrown, not turning to look')
})

test('reversing into someone throws them behind the car', () => {
  const hit = planCarHit({ x: 0, z: 0, yaw: 0, speed: -6 }, { x: 0.3, z: -2.4 }, 0)
  assert.ok(hit.bump.dirZ < 0)
})

test('people have something to say from the pavement, the same thing for the same moment', () => {
  assert.equal(carHitLine('npc-3', 2), carHitLine('npc-3', 2))
  assert.ok(CAR_HIT_LINES.includes(carHitLine('npc-9', 7)))
  for (const line of CAR_HIT_LINES) assert.doesNotMatch(line, /blood|dead|kill/i)
})

// -------------------------------------------------------------- police ---

test('Heat sets the tier: any Heat is a drone overhead, a patrol car comes at tier 3', () => {
  assert.equal(heatTier(0), 0)
  assert.equal(heatTier(1), 1)
  assert.equal(heatTier(POLICE.tierAt[3]), 3)
  assert.equal(heatTier(POLICE.tierAt[5] + 40), 5)
  for (let t = 1; t <= 5; t++) assert.equal(heatTier(heatForTier(t)), t)
})

test('running people over brings the police: two hard hits and a patrol car is on you', () => {
  let wanted = { tier: 0, heat: 0 }
  const hit = planCarHit({ x: 0, z: 0, yaw: 0, speed: 15 }, { x: 0.2, z: 2 }, 0)
  wanted = reportCrime(wanted, hit.heat)
  assert.equal(wanted.raised, true)
  assert.ok(wanted.tier >= 1 && wanted.tier < 3)
  wanted = reportCrime(wanted, hit.heat)
  assert.ok(wanted.tier >= 3, `tier ${wanted.tier} at Heat ${wanted.heat}`)
  for (let i = 0; i < 10; i++) wanted = reportCrime(wanted, hit.heat)
  assert.equal(wanted.tier, 5)
  assert.equal(wanted.heat, POLICE.maxHeat)
})

test('a crime never lowers a tier a mission set, and cooling off drops the Heat with the tier', () => {
  const mission = reportCrime({ tier: 4, heat: 0 }, POLICE.crimes.jab)
  assert.equal(mission.tier, 4)
  assert.equal(mission.raised, false)
  assert.equal(cooledHeat(80, 3), heatForTier(3))
  assert.equal(cooledHeat(10, 3), 10)
  assert.equal(cooledHeat(80, 0), 0)
})

test('the cuffs only go on when you stop: flooring it is how you lose them', () => {
  assert.equal(canBeArrested({ mode: 'vehicle', speed: 18 }), false)
  assert.equal(canBeArrested({ mode: 'vehicle', speed: POLICE.arrestMaxSpeed }), true)
  assert.equal(canBeArrested({ mode: 'vehicle', speed: 0 }), true)
  assert.equal(canBeArrested({ mode: 'foot', speed: 6 }), true)
})

test('the fine rises with the tier and never takes more than you have', () => {
  assert.equal(arrestFine(1, 1000), POLICE.fine.base + POLICE.fine.perTier)
  assert.ok(arrestFine(5, 1000) > arrestFine(2, 1000))
  assert.equal(arrestFine(5, 40), 40)
  assert.equal(arrestFine(3, 0), 0)
})

// -------------------------------------------------------------- damage ---

test('taps and wall scrapes cost nothing; a hard crash dents the car, harder hits more', () => {
  assert.equal(addImpactDamage(0, DAMAGE.minImpact).added, 0)
  assert.equal(addImpactDamage(0, 2).damage, 0)
  const soft = addImpactDamage(0, 8)
  const hard = addImpactDamage(0, 20)
  assert.ok(soft.added > 0 && hard.added > soft.added)
  assert.ok(addImpactDamage(0, 200).added <= DAMAGE.maxPerHit, 'one hit never wrecks a healthy car')
  assert.equal(addImpactDamage(1, 30).added, 0)
})

test('a car smokes, then burns, then quits after a few big crashes', () => {
  let damage = 0
  const stages = []
  for (let i = 0; i < 12 && damage < 1; i++) {
    damage = addImpactDamage(damage, 16).damage
    stages.push(damageStage(damage))
  }
  assert.equal(stages.at(-1), 'wrecked')
  assert.ok(stages.length >= 4, `wrecked after ${stages.length} big crashes`)
  for (const stage of ['dented', 'smoking', 'burning']) assert.ok(stages.includes(stage), stage)
})

test('a beaten car loses its top end and pull; a wrecked one goes nowhere', () => {
  assert.deepEqual(damagePerformance(0), { topSpeed: 1, accel: 1 })
  assert.deepEqual(damagePerformance(DAMAGE.lossFrom), { topSpeed: 1, accel: 1 }, 'a few dents drive like new')
  const beaten = damagePerformance(0.95)
  assert.ok(beaten.topSpeed < 0.7 && beaten.topSpeed > 0.4)
  assert.ok(beaten.accel < 0.65)
  assert.deepEqual(damagePerformance(1), { topSpeed: 0, accel: 0 })
})

test('smoke starts at the smoking stage and gets thicker and darker', () => {
  assert.equal(smokeFor(0.3).rate, 0)
  const smoking = smokeFor(0.55)
  const burning = smokeFor(0.85)
  assert.ok(smoking.rate > 0 && burning.rate > smoking.rate)
  assert.ok(burning.shade < smoking.shade)
})

/** Drives a car on `handlingFor(car)` for `seconds`, returning the distance covered. */
function drive(car, handlingFor, ctl, seconds) {
  const world = new CollisionWorld()
  const dt = 1 / 60
  const start = { x: car.x, z: car.z }
  for (let t = 0; t < seconds; t += dt) {
    const handling = handlingFor(car)
    stepVehicle(car, handling, damagedControls(ctl, handling), dt, world)
  }
  return Math.hypot(car.x - start.x, car.z - start.z)
}
const carAt = (speed) => ({ x: 0, z: 0, yaw: 0, speed, lateral: 0, angularVel: 0, slip: 0 })
const coast = { throttle: 0, brake: 0, steer: 0, handbrake: false }
const floorIt = { throttle: 1, brake: 0, steer: 0, handbrake: false }

test('a car that dies at speed rolls on and coasts down; it does not stop dead', () => {
  const handling = vehicles.archetypes['grand-tourer'].handling
  const healthy = carAt(12)
  const wrecked = carAt(12)
  const healthyRoll = drive(healthy, () => handling, coast, 1)
  const wreckedRoll = drive(wrecked, (car) => damagedHandling(handling, 1, car.speed), coast, 1)
  assert.ok(Math.abs(wreckedRoll - healthyRoll) < 0.01, `a wreck rolled ${wreckedRoll.toFixed(2)} m, a healthy car ${healthyRoll.toFixed(2)} m`)
  // Flooring a dead engine does nothing: it coasts just the same, and then sits.
  const floored = carAt(12)
  assert.ok(Math.abs(drive(floored, (car) => damagedHandling(handling, 1, car.speed), floorIt, 1) - healthyRoll) < 0.01)
  drive(floored, (car) => damagedHandling(handling, 1, car.speed), floorIt, 10)
  assert.equal(floored.speed, 0)
})

test('a beaten car tops out lower and gets there slower; it never brakes itself', () => {
  const handling = vehicles.archetypes['grand-tourer'].handling
  const beaten = 0.95
  const top = handling.topSpeed * damagePerformance(beaten).topSpeed
  const fresh = carAt(0)
  const hurt = carAt(0)
  drive(fresh, () => handling, floorIt, 2)
  drive(hurt, (car) => damagedHandling(handling, beaten, car.speed), floorIt, 2)
  assert.ok(hurt.speed < fresh.speed, 'a beaten car pulled as hard as a fresh one')
  drive(hurt, (car) => damagedHandling(handling, beaten, car.speed), floorIt, 20)
  assert.ok(hurt.speed <= top + 0.5 && hurt.speed > top - 1.5, `topped out at ${hurt.speed.toFixed(2)} of ${top.toFixed(2)} m/s`)
  // Already going faster than that when it took the damage: no sudden stop, it eases down.
  const fast = carAt(handling.topSpeed)
  drive(fast, (car) => damagedHandling(handling, beaten, car.speed), floorIt, 0.25)
  assert.ok(fast.speed > handling.topSpeed - 2, `lost ${(handling.topSpeed - fast.speed).toFixed(2)} m/s in a quarter second`)
  assert.equal(damagedHandling(handling, 0.1, 5), handling, 'a few dents drive like new')
})
