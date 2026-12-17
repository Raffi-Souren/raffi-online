import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { catchGrind, stepGrind, gradeKickflip } from '../game/skate-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { bus, state, data, device } = await import('../engine/state.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { player, enterVehicle, tryKickflip, updatePlayer, teleportPlayer } = await import('../game/player.js')
const { initLife, lifeProfile } = await import('../game/life.js')
const { scoreTrick, readProfile, emptyProfile, MAX_CASH } = await import('../game/life-core.js')
const { initGigs, startGig, dropGig, gigSnapshot } = await import('../game/gigs.js')
for (const name of ['life', 'world', 'vehicles']) {
  data[name] = JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
}
const rail = data.world.skatePark.rails[0]
const dt = 1 / 60
const xp = data.life.skills.board.xpPerFlip

// Exercise both reward listeners. Only the HUD and models are stand-ins.
globalThis.document = { getElementById: () => null, querySelector: () => null }
initLife()
player.group = new THREE.Group()
initGigs({
  scene: new THREE.Scene(),
  deliverRide(id) {
    enterVehicle({
      ...data.vehicles.archetypes[id], archetypeId: id, mesh: new THREE.Group(), riderVisible: false,
      x: 0, y: 0, z: 0, yaw: 0, speed: 6, lateral: 0, angularVel: 0,
    })
  },
})

function setup(t) {
  dropGig()
  teleportPlayer(0, 0)
  player.railBests.clear()
  assert.equal(startGig('skate-line'), null)
  const world = new CollisionWorld()
  const before = lifeProfile().xp.board
  const score = player.trickScore
  const messages = []
  t.after(bus.on('toast', message => messages.push(message)))
  return {
    world, messages,
    rewards: () => [lifeProfile().xp.board - before, gigSnapshot().flips],
    points: () => player.trickScore - score,
    roll(frames, steer = 0, padActive = false) {
      for (let i = 0; i < frames; i++) {
        state.time += dt
        updatePlayer(dt, { move: { x: steer, y: 0 }, throttle: 0, brake: 0, padActive }, world)
      }
    },
  }
}

test('points carry across reloads without replaying a payout or changing old wallets', () => {
  const legacy = { ...emptyProfile(), cash: 40, earned: 90 }
  delete legacy.skatePoints
  const profile = readProfile(legacy, {})
  assert.equal(profile.skatePoints, 0)
  assert.equal(scoreTrick(profile, 75), 0)
  const next = readProfile(JSON.stringify(profile), {})
  assert.equal(next.cash, 40)
  assert.equal(scoreTrick(next, 50), 1)
  assert.equal(scoreTrick(next, 500), 5)
  for (const bad of [-5, 0, .5, NaN, Infinity, '100']) assert.equal(scoreTrick(next, bad), 0)
  assert.equal(next.skatePoints, 625)
  next.cash = MAX_CASH
  assert.equal(scoreTrick(next, 100), 0)
})

test('a kickflip pays board XP and the Waterfront Line bonus once, on landing', t => {
  const { roll, rewards } = setup(t)
  const cash = lifeProfile().cash
  assert.ok(tryKickflip())
  roll(55)
  assert.ok(player.trick)
  assert.deepEqual(rewards(), [0, 0])
  roll(1)
  assert.deepEqual(rewards(), [xp, 1])
  roll(60)
  assert.deepEqual(rewards(), [xp, 1])
  assert.equal(lifeProfile().cash, cash + 1)
})

test('a second clean flip banks the chain once without turning the pop into a motor', t => {
  const { roll, rewards, points } = setup(t)
  const { cash, skatePoints } = lifeProfile()
  const start = player.vehicle.speed
  for (let i = 0; i < 2; i++) {
    assert.ok(tryKickflip())
    roll(56)
  }
  assert.ok(player.vehicle.speed < start)
  assert.equal(points(), 300)
  assert.equal(lifeProfile().skatePoints, skatePoints + 300)
  assert.equal(lifeProfile().cash, cash + 3)
  assert.deepEqual(rewards(), [xp * 2, 2])
})

test('the world edge cannot pay for popping on the spot', t => {
  const { roll, rewards, points } = setup(t)
  const { cash, skatePoints } = lifeProfile()
  player.vehicle.z = data.world.bounds.maxZ - 6
  assert.ok(tryKickflip())
  roll(60)
  assert.equal(player.vehicle.z, data.world.bounds.maxZ - 6)
  assert.equal(points(), 0)
  assert.equal(lifeProfile().skatePoints, skatePoints)
  assert.equal(lifeProfile().cash, cash)
  assert.deepEqual(rewards(), [0, 0])
})

test('speed and catch timing distinguish a clean landing, a scrape and a fall', () => {
  const flat = { speed: 6, yaw: 0, lateral: 0, spin: 0, descent: 3.7, impact: 0, caught: true }
  assert.equal(gradeKickflip(flat).grade, 'clean')
  assert.equal(gradeKickflip({ ...flat, yaw: .5 }).grade, 'rough')
  assert.equal(gradeKickflip({ ...flat, speed: 12, yaw: .5 }).grade, 'bail')
  assert.equal(gradeKickflip({ ...flat, caught: false }).grade, 'bail')
})

test('steering sideways turns the deck, preserves airborne momentum and breaks the chain', t => {
  const { roll, rewards, messages, points } = setup(t)
  const cash = lifeProfile().cash
  assert.ok(tryKickflip())
  roll(12)
  const { speed, yaw } = player.vehicle
  roll(20, 1)
  assert.equal(player.vehicle.speed, speed)
  assert.equal(player.vehicle.yaw, yaw)
  assert.ok(Math.abs(player.skatePose.yaw) > .3)
  roll(20, 1)
  assert.match(messages.at(-1), /LANDED SIDEWAYS/)
  assert.ok(player.skateLanding.bail)
  assert.equal(tryKickflip(), false)
  roll(60)
  assert.equal(player.skateLanding, null)
  assert.equal(player.trickChain, 0)
  assert.equal(points(), 0)
  assert.equal(lifeProfile().cash, cash)
  assert.deepEqual(rewards(), [0, 0])
})

test('a wall stopping the board mid-flip earns neither XP nor a bonus', t => {
  const { world, roll, rewards, messages } = setup(t)
  const cash = lifeProfile().cash
  world.add({ type: 'box', x: 0, z: 4, hx: 3, hz: 0.2 })
  assert.ok(tryKickflip())
  roll(60)
  assert.match(messages.at(-1), /ROUGH LANDING/)
  assert.equal(lifeProfile().cash, cash)
  assert.deepEqual(rewards(), [0, 0])
})

test('even a slow wall contact during rollout spoils the landing and recovery allows a fresh try', t => {
  const { world, roll, rewards, points } = setup(t)
  const { cash } = lifeProfile()
  player.vehicle.speed = 2
  world.add({ type: 'box', x: 0, z: 2.7, hx: 3, hz: .2 })
  assert.ok(tryKickflip())
  roll(47)
  assert.equal(player.trick.contact.grade, 'clean')
  roll(10)
  assert.equal(player.vehicle.speed, 0)
  assert.equal(player.skateLanding?.bail, false)
  assert.equal(tryKickflip(), false)
  assert.equal(lifeProfile().cash, cash)
  assert.deepEqual(rewards(), [0, 0])
  roll(20)
  assert.equal(player.skateLanding, null)
  world.clear()
  player.vehicle.speed = 6
  assert.ok(tryKickflip())
  roll(60)
  assert.equal(points(), 100)
  assert.equal(lifeProfile().cash, cash + 1)
  assert.deepEqual(rewards(), [xp, 1])
})

test('teleporting during the flip discards the attempt', t => {
  const { roll, rewards } = setup(t)
  const cash = lifeProfile().cash
  assert.ok(tryKickflip())
  roll(15)
  teleportPlayer(0, 0)
  assert.equal(lifeProfile().cash, cash)
  assert.equal(player.trick, null)
  assert.deepEqual(rewards(), [0, 0])
})

function flatbar() {
  return catchGrind({ x: rail.x1, z: rail.z1 + 1, speed: 6, yaw: 0 }, { t: 0.7, duration: 0.92 }, [rail])
}

test('a long enough slide can still fail on balance or speed', () => {
  for (const [steer, brake] of [[1, 0], [0, 0.75]]) {
    const grind = flatbar()
    let result
    for (let i = 0; i < 180 && !result?.done; i++) result = stepGrind(grind, dt, steer, brake)
    assert.ok(result.done && grind.distance >= 2)
    assert.equal(result.points, 0)
  }
})

test('only the length left on the rail counts, in either direction at every refresh rate', () => {
  for (const hz of [30, 60, 120]) {
    for (const direction of [-1, 1]) {
      for (const metres of [1.99, 2, 4.99]) {
        const z = direction === 1 ? rail.z2 - metres : rail.z1 + metres
        const grind = catchGrind({ x: rail.x1, z, speed: 12.5, yaw: direction === 1 ? 0 : Math.PI },
          { t: 0.7, duration: 0.92 }, [rail])
        let ride
        for (let i = 0; i < hz && !ride?.done; i++) ride = stepGrind(grind, 1 / hz)
        assert.ok(ride.done)
        assert.equal(ride.points, metres < 2 ? 0 : Math.floor(metres) * 25)
        assert.ok(Math.abs(grind.distance - metres) < 1e-8)
      }
    }
  }
})

function flipOntoRail(roll) {
  Object.assign(player.vehicle, { x: rail.x1, z: rail.z1 - 3 })
  assert.ok(tryKickflip())
  roll(40)
  assert.ok(player.grind)
  return player.grind
}

test('losing balance on the waterfront flatbar earns no clean grind credit', t => {
  const { roll, rewards, points, messages } = setup(t)
  const grind = flipOntoRail(roll)
  roll(60, 1)
  assert.ok(grind.balance > 1 && grind.distance > 2)
  assert.equal(player.grind, null)
  assert.ok(player.skateLanding?.fromRail)
  assert.equal(tryKickflip(), false, 'a balance loss must not enable the rail exit grace period')
  assert.equal(points(), 0)
  assert.doesNotMatch(messages.at(-1), /CLEAN GRIND/)
  assert.match(messages.at(-1), /LOST BALANCE/)
  assert.equal(player.railBests.size, 0)
  assert.deepEqual(rewards(), [0, 0])
})

test('a clean rail exit still allows a quick pop and pays each landing once', t => {
  const { roll, rewards, points } = setup(t)
  const { cash, skatePoints } = lifeProfile()
  const grind = flipOntoRail(roll)
  while (player.grind && grind.time < 4) roll(1)
  assert.equal(player.grind, null)
  const slide = Math.floor(grind.distance) * 25
  assert.equal(points(), slide)
  assert.ok(tryKickflip())
  assert.equal(tryKickflip(), false)
  roll(60)
  assert.equal(points(), slide + 100)
  assert.equal(lifeProfile().cash, cash + Math.floor((skatePoints % 100 + slide) / 100) + 1)
  assert.deepEqual(rewards(), [2 * xp, 2])
})

for (const exit of ['hop off', 'ride to the end']) {
  test(`a clean rail pays for the slide and its entry flip once on exit (${exit})`, t => {
    const { roll, rewards, points, messages } = setup(t)
    const { cash, skatePoints } = lifeProfile()
    const grind = flipOntoRail(roll)
    roll(15)
    assert.ok(grind.distance >= 2)
    assert.deepEqual(rewards(), [0, 0])
    if (exit === 'hop off') assert.ok(tryKickflip())
    roll(180)
    assert.equal(points(), Math.floor(grind.distance) * 25)
    assert.equal(lifeProfile().skatePoints, skatePoints + points())
    assert.equal(lifeProfile().cash, cash + Math.floor((skatePoints % 100 + points()) / 100))
    assert.match(messages.at(-1), /CLEAN GRIND/)
    assert.deepEqual(rewards(), [xp, 1])
  })
}

test('leaving a rail before two metres earns no points or bonus', t => {
  const { roll, rewards, points, messages } = setup(t)
  const grind = flipOntoRail(roll)
  assert.ok(grind.distance < 2)
  assert.ok(tryKickflip())
  roll(40)
  assert.equal(points(), 0)
  assert.match(messages.at(-1), /HOLD FOR 2 M/)
  assert.equal(player.railBests.size, 0)
  assert.deepEqual(rewards(), [0, 0])
})

test('a long slide hints once, banks on the hop and sets a target only on that rail', t => {
  const { roll, rewards, points, messages } = setup(t)
  const grind = flipOntoRail(roll)
  assert.match(messages.at(-1), /2 M TO SCORE/)
  roll(46)
  assert.equal(messages.filter(message => message.includes('TO BANK')).length, 1)
  assert.match(messages.at(-1), /\d+\+ PTS · F TO BANK/)
  assert.equal(points(), 0)
  assert.equal(player.railBests.size, 0)
  assert.deepEqual(rewards(), [0, 0])
  assert.ok(tryKickflip())
  const best = Math.floor(grind.distance * 10) / 10
  assert.equal(player.railBests.get(rail.id), best)
  assert.ok(messages.at(-1).includes(`${best.toFixed(1)} M BEST`))
  assert.equal(points(), Math.floor(grind.distance) * 25)
  assert.deepEqual(rewards(), [xp, 1])

  roll(30)
  Object.assign(player.vehicle, { speed: 6, yaw: 0 })
  flipOntoRail(roll)
  assert.ok(messages.at(-1).includes(`BEAT ${best.toFixed(1)} M`))
  roll(15)
  assert.ok(tryKickflip())
  assert.doesNotMatch(messages.at(-1), /BEST/)
  assert.equal(player.railBests.get(rail.id), best)
  assert.deepEqual(rewards(), [2 * xp, 2])

  roll(30)
  const short = data.world.skatePark.rails[1]
  Object.assign(player.vehicle, { x: short.x1 - 3, z: short.z1, speed: 6, yaw: Math.PI / 2 })
  assert.ok(tryKickflip())
  roll(40)
  assert.equal(player.grind.rail.id, short.id)
  assert.match(messages.at(-1), /2 M TO SCORE/)
})

for (const steer of [-1, 1]) {
  test(`the rider leans and gets one correction cue before falling (${steer})`, t => {
    const { roll, messages, rewards } = setup(t)
    player.vehicle.speed = 4 // leave enough rail to steer back before the end
    flipOntoRail(roll)
    player.vehicle.riderVisible = true
    const pad = steer > 0
    const touch = device.touch
    t.after(() => { device.touch = touch })
    device.touch = !pad
    roll(46, steer, pad)
    assert.equal(Math.sign(player.group.rotation.z), steer)
    assert.equal(player.vehicle.mesh.rotation.z, 0)
    assert.match(messages.at(-1), pad ? /STEER LEFT · B TO HOP OFF/ : /STEER RIGHT · FLIP TO HOP OFF/)
    assert.equal(messages.filter(message => message.includes('HOP OFF')).length, 1)
    roll(46, -steer, pad)
    assert.ok(player.grind)
    assert.match(messages.at(-1), pad ? /B TO BANK/ : /FLIP TO BANK/)
    assert.ok(Math.abs(player.group.rotation.z) < .04)
    teleportPlayer(0, 0)
    assert.equal(player.group.rotation.z, 0)
    assert.equal(player.railBests.size, 0)
    assert.deepEqual(rewards(), [0, 0])
  })
}
