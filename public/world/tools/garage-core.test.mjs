import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { carYawTarget, integrateCar } from '../engine/handling-core.js'
import { emptyProfile, LIFE_KEY, readProfile } from '../game/life-core.js'
import { GARAGE_CARS, GARAGE_PARTS, garageId, garageOwns, garageHas, garageHandling } from '../game/garage-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.document = { getElementById: () => null, querySelector: () => null }
const { data } = await import('../engine/state.js')
for (const name of ['life', 'world', 'vehicles']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const cars = data.vehicles.archetypes
const store = new Map()
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value),
} })
const a = await import('../game/life.js?garage-a')
const b = await import('../game/life.js?garage-b')

test('an old profile has the Crib starter only, never the prize car or a borrowed car', () => {
  const old = readProfile('{"version":1,"cash":41}', {})
  const starter = data.world.landmarks.find(item => item.id === 'crib-garage').rides.find(ride => ride.id === 'crib-car')
  assert.equal(garageId(starter), 'grand-tourer')
  assert.equal(garageOwns(old, garageId(starter)), true)
  assert.equal(old.cash, 41)
  for (const { id } of GARAGE_CARS) {
    assert.equal(garageId({ id: 'garage-' + id, archetypeId: id }), id)
    assert.equal(garageId({ id: 'traffic-1', archetypeId: id }), '')
    assert.equal(garageOwns(old, id), false)
  }
  for (const id of ['nightline-coupe', 'garage-track-coupe', 'garage-grand-tourer', 'crib-scooter', 'garage-__proto__']) {
    assert.equal(garageId({ id }), '')
  }
  const malformed = readProfile({ ...old, garage: {
    compact: ['brakes', 'bogus', 'brakes'], pickup: false, 'track-coupe': ['brakes'], constructor: ['intake'],
  } }, {})
  assert.deepEqual(malformed.garage, { compact: ['brakes'] })
  assert.equal(garageOwns(malformed, 'constructor'), false)
})

test('both windows share the wallet, purchases and upgrades even before storage events arrive', () => {
  const seed = { ...emptyProfile(), cash: 110, earned: 150 }
  store.set(LIFE_KEY, JSON.stringify(seed))
  a.initLife()
  b.initLife()
  b.gainSkill('wheels', 4)
  assert.equal(a.buyGarage('compact', 'brakes'), false)
  assert.equal(a.buyGarage('track-coupe'), false)
  assert.equal(a.buyGarage('grand-tourer'), false)
  assert.equal(a.buyGarage('compact'), true)
  assert.equal(b.buyGarage('compact'), false)
  assert.equal(b.buyGarage('compact', 'brakes'), true)
  assert.equal(a.buyGarage('compact', 'brakes'), false)
  assert.equal(a.buyGarage('compact', 'unknown'), false)
  assert.equal(a.buyGarage('grand-tourer', 'gearing'), true)
  assert.equal(b.buyGarage('compact', 'intake'), false)
  assert.equal(b.walletCash(), 10)
  assert.equal(store.size, 1)
  a.initLife()
  const saved = a.lifeProfile()
  assert.equal(saved.xp.wheels, 4)
  assert.equal(saved.earned, 150)
  assert.ok(garageHas(saved, 'grand-tourer', 'gearing'))
  assert.ok(garageHas(saved, 'compact', 'brakes'))
  assert.ok(!garageHas(saved, 'compact', 'intake'))
})

test('tuning applies once to only the selected slot, preserving stock data and tire grip', () => {
  store.set(LIFE_KEY, JSON.stringify({ ...emptyProfile(), cash: 1000 }))
  a.initLife()
  const profile = a.lifeProfile()
  const tune = id => garageHandling(profile, id, cars[id].handling)
  const stock = structuredClone(cars)
  for (const { id } of GARAGE_CARS) assert.ok(a.buyGarage(id))
  assert.ok(tune('compact').wheelbase < tune('grand-tourer').wheelbase)
  assert.ok(tune('pickup').mass > tune('grand-tourer').mass)
  assert.ok(tune('coupe-sport').topSpeed > tune('grand-tourer').topSpeed)
  const before = tune('compact')
  for (const { id } of GARAGE_PARTS) assert.ok(a.buyGarage('compact', id))
  const tuned = tune('compact')
  for (const key of ['accel', 'brake', 'topSpeed']) {
    assert.ok(tuned[key] > before[key] && tuned[key] <= before[key] * 1.2)
  }
  assert.equal(tuned.grip, before.grip)
  assert.deepEqual(tune('compact'), tuned)
  assert.deepEqual(tune('grand-tourer'), cars['grand-tourer'].handling)
  assert.deepEqual(garageHandling(profile, '', cars.compact.handling), cars.compact.handling)
  assert.deepEqual(cars, stock)
})

test('the starter launches faster and the garage coupe reaches a higher speed on a long straight', () => {
  const profile = { garage: { compact: [], 'coupe-sport': [] } }
  const handling = id => garageHandling(profile, id, cars[id].handling)
  const launch = id => {
    const setup = handling(id)
    const car = { speed: 0, yaw: 0, lateral: 0, angularVel: 0 }
    let sprint
    for (let tick = 1; tick <= 15 * 60; tick++) {
      Object.assign(car, integrateCar(car, setup, { throttle: 1, brake: 0, steer: 0 }, 1 / 60))
      if (tick === 120) sprint = car.speed
    }
    return { sprint, peak: car.speed }
  }
  const starter = launch('grand-tourer'), coupe = launch('coupe-sport')
  assert.ok(starter.sprint > coupe.sprint)
  assert.ok(starter.peak < coupe.peak)
  assert.ok(carYawTarget(handling('compact'), 5, 1).yaw > carYawTarget(handling('grand-tourer'), 5, 1).yaw)
})
