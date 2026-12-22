import test from 'node:test'
import assert from 'node:assert/strict'
import { bend, bumperState, carCrash, carFrame, crumple, CRUMPLE, freshBody, isBent, lampsLeft, limp, strikeWeights, throwHubcap, ZONE } from '../game/crumple-core.js'

const size = { width: 1.82, length: 4.5 }

test('the car frame has the nose at +z and the driver at +x, whichever way it faces', () => {
  for (const yaw of [0, .7, Math.PI / 2, -2.4]) {
    const car = { x: 10, z: -4, yaw }
    const nose = carFrame(car, 10 + Math.sin(yaw) * 2, -4 + Math.cos(yaw) * 2)
    assert.ok(Math.abs(nose.x) < 1e-9 && Math.abs(nose.z - 2) < 1e-9)
    const driver = carFrame(car, 10 + Math.cos(yaw), -4 - Math.sin(yaw))
    assert.ok(Math.abs(driver.x - 1) < 1e-9 && Math.abs(driver.z) < 1e-9)
  }
})

test('a car bends where it was hit and nowhere else', () => {
  const at = (x, z) => strikeWeights({ x, z }, size.width, size.length)
  assert.deepEqual(at(0, 2.25), [1, 1, 0, 0, 0, 0], 'head on folds both front corners')
  const clip = at(.9, 2.25)
  assert.equal(clip[ZONE.frontLeft], 1)
  assert.equal(clip[ZONE.frontRight], 0, 'the far corner is spared')
  const door = at(-.91, 0)
  assert.equal(door[ZONE.right], 1)
  assert.equal(door.filter(Boolean).length, 1)
  assert.ok(at(0, -2.25)[ZONE.rearLeft] === 1 && at(0, -2.25)[ZONE.frontLeft] === 0)
})

test('metal gives before the engine minds, and a parking nudge leaves nothing', () => {
  assert.equal(bend(1.9), 0)
  assert.ok(bend(4) > 0 && bend(4) < .2)
  assert.ok(bend(9) > bend(4) && bend(30) === 1)
  assert.equal(bend(NaN), 0)
  const body = freshBody()
  assert.deepEqual(crumple(body, { x: 0, z: 2.2 }, 1.5, size), [])
  assert.equal(isBent(body), false)
})

test('lamps, hubcaps and bumpers break once, in the order metal reaches them', () => {
  const body = freshBody()
  assert.equal(bumperState(body, 'front'), 0)
  assert.equal(lampsLeft(body, 'front'), 2)
  const broke = crumple(body, { x: .9, z: 2.25 }, 8, size)
  assert.deepEqual(broke, [{ part: 'hubcap', at: 'front-left' }, { part: 'lamp', at: 'front-left' }])
  assert.equal(lampsLeft(body, 'front'), 1)
  assert.equal(lampsLeft(body, 'rear'), 2)
  assert.equal(bumperState(body, 'front'), 1, 'hanging on by one end')
  const again = crumple(body, { x: .9, z: 2.25 }, 14, size)
  assert.deepEqual(again, [{ part: 'bumper', at: 'front' }])
  assert.equal(bumperState(body, 'front'), 2)
  assert.deepEqual(crumple(body, { x: .9, z: 2.25 }, 14, size), [], 'nothing left to lose on that corner')
  assert.ok(body.zones.every((zone) => zone >= 0 && zone <= 1))
})

test('a hard corner throws one hubcap per wheel', () => {
  const body = freshBody()
  assert.deepEqual(throwHubcap(body, 1), { part: 'hubcap', at: 'front-left' })
  assert.equal(throwHubcap(body, 1), null)
  assert.deepEqual(throwHubcap(body, -1, false), { part: 'hubcap', at: 'rear-right' })
  assert.equal(isBent(body), false, 'without a scratch')
})

test('a tap on the rear quarter steps the tail out; square on the bumper only pushes', () => {
  const struck = { x: 0, z: 0, yaw: 0, mass: 1400, damage: 0, ...size }
  const hitter = { mass: 1400 }
  // From behind and to the left, pushing the tail to the right (-x).
  const tap = carCrash({ hitter, struck, point: { x: .9, z: -2 }, normal: { x: 1, z: 0 }, closing: 5 })
  assert.ok(tap.push.x < 0)
  // Tail to -x with the nose at +z means the nose swings to +x: yaw goes up.
  assert.ok(tap.spin > .6, `spin ${tap.spin}`)
  const square = carCrash({ hitter, struck, point: { x: 0, z: -2.25 }, normal: { x: 0, z: -1 }, closing: 5 })
  assert.ok(square.push.z > 0)
  assert.ok(Math.abs(square.spin) < 1e-9)
})

test('the lighter car goes further and comes off worse', () => {
  const hit = (heavy, light) => carCrash({
    hitter: { mass: heavy }, struck: { x: 0, z: 0, yaw: 0, mass: light, damage: 0, ...size },
    point: { x: 0, z: -2.25 }, normal: { x: 0, z: -1 }, closing: 14,
  })
  const van = hit(2600, 1100), compact = hit(1100, 2600)
  assert.ok(van.push.z > 1.8 * compact.push.z)
  assert.ok(van.struckDamage > compact.struckDamage)
  assert.ok(van.struckDamage < 1, 'one hit never wrecks a healthy car')
  assert.equal(hit(1400, 1400).struckDamage > 0, true)
})

test('a hurt car limps and a wrecked one stops', () => {
  assert.equal(limp(0), 1)
  assert.equal(limp(.35), 1)
  assert.ok(limp(.6) < 1 && limp(.9) < limp(.6) && limp(.9) > .4)
  assert.equal(limp(1), 0)
  assert.ok(CRUMPLE.hang < CRUMPLE.drop)
})
