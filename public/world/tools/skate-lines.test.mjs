import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { createFixedClock } from '../engine/fixed-step.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
globalThis.document = { getElementById: () => null, querySelector: () => null }

const { state, data } = await import('../engine/state.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { player, enterVehicle, updatePlayer, teleportPlayer, exitVehicle } = await import('../game/player.js')
const { initLife, lifeProfile } = await import('../game/life.js')
const { boardReadout } = await import('../game/skate-hud.js')
for (const name of ['life', 'world', 'vehicles']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'))
}
initLife()
player.group = new THREE.Group()
const dt = 1 / 60

function mount(speed = 6, yaw = 0) {
  teleportPlayer(0, 0)
  player.railBests.clear()
  const v = {
    ...data.vehicles.archetypes.skateboard, archetypeId: 'skateboard',
    mesh: new THREE.Group(), riderVisible: false, x:0, y:0, z:0, yaw, speed, lateral:0, angularVel:0,
  }
  enterVehicle(v)
  const world = new CollisionWorld()
  const { cash, skatePoints } = lifeProfile()
  const start = player.trickScore
  function tick(board = {}, x = 0, y = 0) {
    state.time += dt
    updatePlayer(dt, { move:{ x, y }, throttle:Math.max(0, y), brake:Math.max(0, -y), board }, world)
    assert.ok([v.x, v.y, v.z, v.yaw, v.speed, v.mesh.rotation.x].every(Number.isFinite))
  }
  function until(done, limit = 120) {
    for (let i=0; i<limit && !done(); i++) tick()
    assert.ok(done(), 'timed out waiting for ' + done)
  }
  function roll(n) {
    for (let i=0; i<n; i++) tick()
  }
  return {
    v, world, tick, until, roll, skatePoints,
    points: () => player.trickScore - start,
    paid: () => lifeProfile().cash - cash,
  }
}

const rail = { id:'curb-1', x1:0, z1:3.5, x2:0, z2:15, height:.55 }

test('a long line stays live through a flip, rail, pop-out and manual until the final wheels-down bank', () => {
  const { world, v, tick, roll, until, points, paid, skatePoints } = mount()
  world.skateRails = [rail]
  for (let i=0; i<21; i++) tick({ pop:i===0, hold:true })
  assert.equal(boardReadout(player).charge, 1)
  assert.ok(player.skatePose.crouch >= .27)
  tick()
  assert.ok(v.boardAirborne)
  tick({ flip:true }, 0, -1)
  assert.equal(player.trick.flip.name, '360 FLIP')
  until(() => player.grind)
  assert.equal(player.grind.kind, '50–50')
  assert.equal(player.grind.rail, rail)
  until(() => player.grind.distance > 2.1)
  assert.ok(v.grinding)
  assert.match(boardReadout(player).title, /360 FLIP \+ 50–50/)
  assert.equal(points(), 0)
  assert.equal(paid(), 0)
  tick({ pop:true, flip:true })
  assert.ok(!v.grinding && v.boardAirborne)
  assert.equal(player.trick.flip.name, 'KICKFLIP')
  until(() => player.trick.vy < 0 && player.trick.height < 1.25)
  tick({ manual:true })
  until(() => player.skate.manual)
  roll(24)
  const preview = boardReadout(player)
  assert.match(preview.title, /50–50 \+ KICKFLIP \+ MANUAL/)
  assert.ok(Number.isFinite(preview.balance))
  assert.equal(player.skatePose.pitch, -.22)
  assert.equal(points(), 0)
  tick({ flip:true }, 1)
  assert.equal(player.trick.flip.name, 'POP SHUVIT')
  until(() => player.skate.rollout)
  const line = player.skate.line
  assert.deepEqual(line.names, ['360 FLIP', '50–50', 'KICKFLIP', 'MANUAL', 'POP SHUVIT'])
  assert.equal(line.multiplier, 5)
  assert.equal(points(), 0)
  assert.equal(player.railBests.size, 0)
  roll(10)
  const score = line.base * line.multiplier
  assert.equal(points(), score)
  assert.equal(paid(), Math.floor((skatePoints % 100 + score) / 100))
  assert.ok(player.railBests.get(rail.id) >= 2)
  assert.equal(boardReadout(player), null)
  roll(60)
  assert.equal(points(), score)
  assert.equal(lifeProfile().skatePoints, skatePoints + score)
})

test('a grab held right through touchdown wipes an unbanked line with a visible fall', () => {
  const { tick, roll, points, paid, world } = mount()
  tick({ manual:true })
  roll(30)
  tick({ pop:true })
  assert.ok(player.skate.line.base > 0)
  tick({ grab:true, grabbing:true }, -1)
  assert.equal(player.skatePose.grab, 'MELON')
  for (let i=0; i<80 && player.trick; i++) tick({ grabbing:true })
  assert.ok(player.skateLanding?.bail)
  assert.equal(exitVehicle(world), false)
  assert.ok(boardReadout(player).warn)
  assert.equal(player.skate.line.base, 0)
  roll(16)
  assert.ok(player.skatePose.spill > .7)
  roll(40)
  assert.ok(exitVehicle(world))
  assert.equal(points(), 0)
  assert.equal(paid(), 0)
})

test('a grab released in time counts once with a bonus for holding it', () => {
  const { tick, points, until, roll } = mount()
  tick({ pop:true })
  for (let i=0; i<15; i++) tick({ grab:i===0, grabbing:true })
  until(() => player.skate.rollout)
  assert.deepEqual(player.skate.line.names, ['INDY'])
  roll(10)
  assert.equal(points(), 112)
})

test('a short down-up flick enters a nose manual, while a long brake cannot trigger it', () => {
  const { tick, roll, points } = mount(8)
  tick({}, 0, -1)
  roll(15)
  tick({}, 0, 1)
  assert.equal(player.skate.manual, null)
  tick({}, 0, -1)
  roll(7)
  tick({}, 0, 1)
  assert.equal(player.skate.manual.sign, 1)
  assert.equal(player.skatePose.pitch, .22)
  roll(24)
  tick({ manual:true })
  assert.equal(player.skate.manual, null)
  assert.ok(points() > 0)
})

test('a rail exit by a wall cannot teleport the rider to its far side', () => {
  const { v, world, tick, until, points } = mount()
  world.skateRails = [rail]
  tick({ pop:true })
  until(() => player.grind)
  until(() => player.grind.distance > 2)
  const start = v.z
  world.add({ type:'box', x:0, z:start + .53, hx:1, hz:.04, tag:'wall' })
  tick({ flip:true })
  assert.ok(v.z <= start + .05)
  assert.equal(player.grind, null)
  assert.equal(points(), 0)
  assert.ok(player.skateLanding?.bail)
})

test('an unassisted rail exit gives a brief second chance to pop without scoring twice', () => {
  const { world, tick, until, points } = mount()
  world.skateRails = [{ ...rail, z2:6.5 }]
  tick({ pop:true })
  until(() => player.grind)
  until(() => player.trick?.leftRail)
  tick({ pop:true })
  assert.ok(player.trick.vy > 5)
  tick({ pop:true })
  assert.ok(player.trick.vy < 6.8)
  until(() => points() > 0)
  assert.equal(player.railBests.size, 1)
})

test('kicker pitch, launch, landing and a timed revert into a manual are reachable on a real collider', () => {
  const { v, world, tick, until, roll, points } = mount(9, Math.PI)
  world.add({ type:'ramp', x:0, z:-2.175, w:2.4, d:2.35, h:.95, ry:0, tag:'skate-kicker' })
  roll(14)
  assert.ok(v.mesh.rotation.x < -.35)
  until(() => player.trick)
  assert.ok(player.trick.ramp && player.trick.vy > 2 && v.boardAirborne)
  until(() => player.skate.rollout)
  assert.equal(player.skateLanding, null)
  assert.ok(v.speed > 9)
  roll(4)
  tick({ pop:true })
  assert.ok(player.skate.revert)
  until(() => player.skate.manual)
  assert.ok(player.skate.switch)
  assert.equal(points(), 0)
  roll(20)
  tick({ manual:true })
  assert.ok(points() > 100)
})

test('a narrow quarterpipe lip sends the board back down at front-truck contact, even when charged', () => {
  for (const charge of [false, true]) {
    const { v, world, tick, until } = mount(10, Math.PI)
    world.add({ type:'ramp', x:0, z:-1.8, w:3, d:3, h:1.9, ry:0, tag:'skate-quarter-6' })
    world.add({ type:'ramp', x:0, z:-3.33, w:3, d:.06, h:.3, baseHeight:1.9, ry:0, tag:'skate-quarter-7', quarterLip:true })
    world.add({ type:'box', x:0, z:-4, hx:2, hz:.06 })
    for (let i=0; i<30 && !player.trick; i++) tick({ pop:i===0 && charge, hold:charge })
    assert.ok(player.trick?.ramp)
    assert.ok(Math.cos(v.yaw) > .9)
    assert.ok(v.z >= -3.4)
    if (charge) assert.ok(player.trick.vy > 10)
    until(() => player.skate.rollout, 180)
    assert.ok(v.z > 0 && v.speed > 5)
    assert.equal(player.skateLanding, null)
  }
})

test('a recorded press and release produces the same line and reward at all three frame rates', () => {
  function replay(hz) {
    const { v, tick, points } = mount()
    const clock = createFixedClock()
    let i = 0
    for (let frame=0; frame<2*hz; frame++) clock.advance(1/hz, () => {
      tick({ pop:i===0, hold:i<20, flip:i===25 }, i===25 ? -1 : 0)
      i++
    })
    return [points(), v.z, v.speed, v.y]
  }
  assert.equal(replay(60)[0], 100)
  assert.deepEqual(replay(120), replay(30))
  assert.deepEqual(replay(30), replay(60))
})

test('a clean flight still needs a clear rollout to earn any cash or XP', () => {
  const { world, tick, until, v, points, paid, roll } = mount(3)
  const before = lifeProfile().xp.board
  tick({ pop:true, flip:true }, -1)
  until(() => player.skate.rollout)
  world.add({ type:'box', x:0, z:v.z + .55, hx:3, hz:.05 })
  roll(5)
  assert.ok(player.skateLanding)
  assert.equal(player.skate.line.base, 0)
  roll(60)
  assert.equal(lifeProfile().xp.board, before)
  assert.equal(points(), 0)
  assert.equal(paid(), 0)
})

test('the deck stays pitched uphill while riding switch after a half turn', () => {
  const { v, tick, until, world, roll } = mount(7)
  tick({ pop:true })
  for (let i=0; i<39; i++) tick({}, 1)
  until(() => player.skate.rollout)
  assert.ok(player.skate.switch)
  roll(12)
  world.add({ type:'ramp', x:0, z:v.z + 1.45, w:2, d:2.35, h:.95, ry:Math.PI, tag:'skate-kicker' })
  roll(11)
  const nose = v.mesh.localToWorld(new THREE.Vector3(0,0,-.20))
  const tail = v.mesh.localToWorld(new THREE.Vector3(0,0,.20))
  assert.ok(nose.z > tail.z && nose.y > tail.y + .1)
})
