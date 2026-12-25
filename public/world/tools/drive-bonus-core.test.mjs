import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { driveFov, driveFrame } from '../engine/drive-camera-core.js'
import { createFixedClock } from '../engine/fixed-step.js'
import { integrateCar } from '../engine/handling-core.js'
import { drawParticles, emitParticle, smokeLight } from '../engine/impact-particles.js'
import { createVehicleVfx } from '../engine/vehicle-vfx.js'
import { startDrive, openNitro, stepDriveBonus } from '../game/drive-bonus-core.js'

const coupe = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).archetypes['coupe-sport'].handling
const dt = 1 / 60
const gas = { throttle: 1, steer: 0, handbrake: false, brake: 0 }
const car = () => ({ ...startDrive(), kind: 'car', x: 0, z: 0, yaw: 0, speed: 18, lateral: 0, angularVel: 0, pedal: 1 })
const traffic = { traffic: true, id: 'cab', x: 0, z: 12, yaw: 0, speed: 10 }
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected)

test('nitrous adds engine power and speed headroom only under forward throttle', () => {
  const v = car()
  assert.equal(openNitro(v, gas, false), false)
  assert.equal(openNitro({ ...v, speed: -1 }, gas, true), false)
  assert.equal(openNitro({ ...v, nitro: .05 }, gas, true), false)
  for (const pedal of [{ throttle: .2 }, { handbrake: true }, { brake: 1 }]) {
    assert.equal(openNitro(v, { ...gas, ...pedal }, true), false)
  }
  assert.equal(openNitro(v, gas, true), true)
  assert.ok(integrateCar({ ...v, boosting: true }, coupe, gas, dt).speed > integrateCar(v, coupe, gas, dt).speed)
  v.speed = coupe.topSpeed
  v.boosting = true
  for (let i = 0; i < 120; i++) {
    Object.assign(v, integrateCar(v, coupe, gas, dt))
    Object.assign(v, stepDriveBonus(v, [], i * dt, dt))
  }
  assert.ok(v.speed > 1.20 * coupe.topSpeed && v.speed <= 1.24 * coupe.topSpeed)
  close(v.nitro, .36)
  assert.equal(startDrive(v.nitro).boosting, false)
  close(startDrive(v.nitro).nitro, .36)
})

test('draft builds in a moving wake and breaks on a lane change, impact or stationary lead', () => {
  const v = { ...car(), nitro: .25 }
  for (let i = 0; i < 90; i++) Object.assign(v, stepDriveBonus(v, [traffic], i * dt, dt))
  close(v.draft, 1)
  close(v.nitro, .43)
  for (const change of [{ speed: 0 }, { yaw: Math.PI }, { x: 2 }, { z: 18 }, { z: -6 }, { traffic: false }]) {
    assert.equal(stepDriveBonus(v, [{ ...traffic, ...change }], 2, dt).draft, 0)
  }
  assert.equal(stepDriveBonus(v, [traffic], 2, dt, true).draft, 0)
  v.speed = coupe.topSpeed
  assert.ok(integrateCar(v, coupe, gas, dt).speed > v.speed)
})

test('a near miss needs the full clean pass and pays once per vehicle per cooldown', () => {
  function pass(v, now, x, id = 'cab', contact = false) {
    const events = []
    for (let i = 0; i <= 24; i++) {
      const other = { ...traffic, x, z: 6 - i / 2, yaw: Math.PI, id }
      Object.assign(v, stepDriveBonus(v, [other], now + i * dt, dt, contact && i === 12))
      if (v.nearMiss) events.push([other.z, v.nearMiss])
    }
    return events
  }
  const v = { ...car(), nitro: 0 }
  assert.deepEqual(pass(v, 0, 2.95), [[-4.5, 1]])
  close(v.nitro, .15)
  assert.deepEqual(pass(v, .5, -2.95), [])
  assert.deepEqual(pass(v, 1, -2.95, 'bus'), [[-4.5, -1]])
  assert.deepEqual(pass(v, 3, 2.95), [[-4.5, 1]])
  close(v.nitro, .45)
  for (const x of [0, 1.5, 3.2, 6]) assert.deepEqual(pass(car(), 0, x), [])
  assert.deepEqual(pass(car(), 0, 2.95, 'cab', true), [])
  assert.deepEqual(pass({ ...car(), speed: 16 }, 0, 2.95), [])
})

function turn(hz) {
  const v = { ...car(), nitro: 0 }
  const clock = createFixedClock()
  let tick = 0, peak = 0, hold = 0, exits = 0, counter = false, slowest = v.speed
  for (let i = 0; i < hz * 3; i++) clock.advance(1 / hz, step => {
    if (v.yaw > 1.4) counter = true
    const steer = counter ? (v.angularVel > .05 ? -.6 : 0) : 1
    Object.assign(v, integrateCar(v, coupe, { ...gas, handbrake: tick < 15, steer }, step))
    Object.assign(v, stepDriveBonus(v, [], tick * step, step))
    tick++
    if (v.driftExit) {
      exits++
      close(v.surge, .6)
    }
    const angle = Math.abs(Math.atan2(v.lateral, v.speed)) * 180 / Math.PI
    peak = Math.max(peak, angle)
    slowest = Math.min(slowest, v.speed)
    if (angle >= 20 && angle <= 35) hold++
  })
  return { v, peak, hold, slowest, exits }
}

test('a quarter-second handbrake tap carries the coupe through a right angle at 30, 60 and 120 Hz', () => {
  const result = turn(60)
  assert.deepEqual(turn(30), result)
  assert.deepEqual(turn(120), result)
  const { v, peak, hold, slowest, exits } = result
  assert.ok(peak <= 35 && hold > 30)
  assert.ok(slowest > 14 && Math.abs(v.yaw - Math.PI / 2) < .2 && Math.abs(v.lateral) < .1)
  assert.equal(exits, 1)
  close(v.nitro, .18)
  assert.equal(v.surge, 0)
})

test('no exit bonus for a scrape, dropping off throttle, a short skid or a blocked car', () => {
  const v = { ...car(), nitro: 0, driftCharge: .8 }
  for (const change of [{ lastImpact: 3 }, { pedal: .2 }, { driftCharge: .7 }, { stuckFrames: 1 }]) {
    const result = stepDriveBonus({ ...v, ...change }, [], 0, dt)
    assert.equal(result.driftExit, false)
    assert.equal(result.surge, 0)
    assert.equal(result.nitro, 0)
  }
})

test('the chase follows the short arc of a slide, never flips in reverse, and respects motion intensity', () => {
  const pose = { ...car(), speed: 36, slip: .8, yaw: Math.PI - .1, vx: -Math.sin(.2), vz: -Math.cos(.2), boosting: true }
  const frame = driveFrame(null, pose, dt, .5, 1)
  close(frame.yawLead, .3 * .35)
  close(frame.rumble, .062)
  close(driveFrame(null, { ...pose, vz: 1 }, dt, .5, 1).yawLead, 0)
  close(driveFrame(null, pose, dt, .5, 0).rumble, 0)
  close(driveFov(18, 44, true, dt, 0), 0)
  close(driveFov(0, 55, false, 5, 1), 11)
  close(driveFov(0, 44, true, 5, 1), 18)
  close(driveFov(driveFov(0, 22, true, dt, 1), 22, true, dt, 1), driveFov(0, 22, true, 2 * dt, 1))
})

test('a boosted slide uses one fading rubber ribbon and one shared particle batch', () => {
  const scene = new THREE.Scene()
  const update = createVehicleVfx(scene)
  const v = { ...car(), slip: .8, boosting: true }
  const rubber = scene.getObjectByName('vehicle:rubber')
  function roll(tier, motion, handbrake = false) {
    v.z += .25
    update(v, dt, tier, motion, handbrake)
    drawParticles(scene, dt, tier, motion)
  }
  for (let i = 0; i < 3; i++) {
    roll('performance', true)
    roll('high', false)
  }
  assert.equal(rubber.visible, false)
  assert.equal(scene.children.length, 1)
  roll('performance', true, true)
  roll('performance', true, true)
  assert.equal(rubber.geometry.drawRange.count, 12)
  v.z += 20
  roll('high', true)
  assert.equal(rubber.geometry.drawRange.count, 12)
  for (let i = 0; i < 200; i++) roll('balanced', true)
  assert.equal(rubber.geometry.drawRange.count, 240 * 6)
  assert.equal(rubber.material.forceSinglePass, true)
  assert.equal(scene.children.length, 2)
  const dust = scene.getObjectByName('vehicle:road-dust')
  assert.ok(dust.count > 0 && dust.count <= 64)
  assert.ok(dust.geometry.attributes.centerSize.array.every(Number.isFinite))
  update(null, 6.1, 'high', true, false)
  assert.equal(rubber.visible, false)
  drawParticles(scene, dt, 'performance', true)
  assert.equal(dust.visible, false)
})

test('tyre smoke takes the light of the street, and knows the ground it leaves', () => {
  const scene = new THREE.Scene(), white = { color: new THREE.Color('white'), groundColor: new THREE.Color('white') }
  const under = (sun, sky) => smokeLight({ sun: { ...white, intensity: sun }, hemi: { ...white, intensity: sky } }).clone()
  const noon = under(3.8, 1.05), night = under(.7, .82)
  assert.ok(night.r > .1 && night.r < noon.r * .5, 'white smoke on a dark street')
  drawParticles(scene, dt, 'performance', true)
  emitParticle(0, 3.2, 0, 0, .7, 0, 0xb7b6b8, 1, .8, 0, 3)
  emitParticle(1, 3.2, 0, 0, .7, 0, 0xb7b6b8, 1, .8, 0, 3)
  emitParticle(2, 3.2, 0, 0, .7, 0, 0xffedac, 1, .8, 12)
  const inks = (light) => { drawParticles(scene, dt, 'high', true, light); const { ink, puff } = scene.getObjectByName('vehicle:road-dust').geometry.attributes; return [0, 1, 2].map((i) => ({ r: ink.getX(i), floor: puff.getX(i), shape: puff.getY(i) })) }
  const [day, dark] = [inks(noon), inks(night)]
  for (const i of [0, 1]) { assert.ok(dark[i].r < day[i].r * .5); assert.equal(dark[i].floor, 3) }
  assert.notEqual(dark[0].shape, dark[1].shape, 'every puff the same ball')
  assert.equal(dark[2].r, day[2].r, 'a spark makes its own light')
  assert.equal(dark[2].shape, 0)
})
