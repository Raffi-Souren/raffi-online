import assert from 'node:assert/strict'
import test from 'node:test'
import { boomLookPoint, cameraBoomFraction, easedBoomFraction } from '../engine/camera-obstruction.js'

const origin = { x: 0, y: 1.5, z: 0 }
const end = { x: 0, y: 4, z: -10 }

test('driving past a lamppost keeps the chase distance without clipping the wall behind it', () => {
  const post = { type: 'circle', tag: 'streetlight-heritage', x: 0, z: -3, r: .3 }
  const wall = { type: 'box', x: 0, z: -8, hx: 7, hz: 1, height: 9 }
  const drive = items => cameraBoomFraction(origin, end, items, .32, true)
  assert.equal(drive([post]), 1)
  assert.equal(drive([post, wall]), drive([wall]))
  assert.ok(drive([wall]) < 1)
  assert.ok(cameraBoomFraction(origin, end, [post]) < .3)
  assert.ok(drive([{ ...post, tag: 'street-tree' }]) < .3)
  assert.ok(drive([{ ...post, r: 1 }]) < .3)
})

test('camera stops in front of a building and includes lens clearance', () => {
  const wall = { type: 'box', x: 0, z: -6, hx: 10, hz: 1, height: 20 }
  assert.ok(Math.abs(cameraBoomFraction(origin, end, [wall]) - 0.468) < 1e-8)
  assert.ok(Math.abs(cameraBoomFraction(origin, end, [wall, { ...wall, z: -3 }]) - 0.168) < 1e-8)
})

test('low props, ramps and buildings outside the boom do not collapse the view', () => {
  const obstacles = [
    { type: 'box', x: 0, z: -6, hx: 10, hz: 1, height: 0.5 },
    { type: 'box', x: 20, z: -6, hx: 2, hz: 1, height: 20 },
    { type: 'ramp', x: 0, z: -3, w: 4, d: 6, h: 2 },
  ]
  assert.equal(cameraBoomFraction(origin, end, obstacles), 1)
})

test('a rotated wall is swept in its local coordinates', () => {
  const angle = Math.PI / 4
  const rotate = (p) => ({ x: -p.z * Math.sin(angle), y: p.y, z: p.z * Math.cos(angle) })
  const c = { type: 'box', ...rotate({ x: 0, y: 0, z: -6 }), hx: 10, hz: 1, height: 20, ry: angle }
  assert.ok(Math.abs(cameraBoomFraction(origin, rotate(end), [c]) - 0.468) < 1e-8)
})

test('circle props and an origin close to a wall cannot be crossed', () => {
  const pole = { type: 'circle', x: 0, z: -5, r: 0.4, height: 6 }
  assert.ok(Math.abs(cameraBoomFraction(origin, end, [pole]) - 0.428) < 1e-8)
  const wall = { type: 'box', x: 0, z: 0, hx: 1, hz: 1, height: 20 }
  assert.equal(cameraBoomFraction(origin, end, [wall]), 0)
  assert.equal(cameraBoomFraction(origin, { ...origin }, []), 1)
})

test('a wall behind the player pulls the lens in without turning the view', () => {
  // The foot rig: the lens sits behind the player and half a metre to their
  // right, and slides toward them along that line when something is behind.
  const yaw = 0.7, horizontal = 6, shoulder = 0.5
  const player = { x: 12, z: -30 }
  const out = {
    x: player.x + Math.sin(yaw) * horizontal + Math.cos(yaw) * shoulder,
    z: player.z + Math.cos(yaw) * horizontal - Math.sin(yaw) * shoulder,
  }
  for (const fraction of [1, 0.6, 0.14, 0.03]) {
    const lens = { x: player.x + (out.x - player.x) * fraction, z: player.z + (out.z - player.z) * fraction }
    const look = boomLookPoint(lens, yaw, horizontal, fraction)
    const length = Math.hypot(look.x - lens.x, look.z - lens.z)
    const heading = ((look.x - lens.x) * -Math.sin(yaw) + (look.z - lens.z) * -Math.cos(yaw)) / length
    assert.ok(heading > 1 - 1e-9, `the view turned at boom ${fraction}`)
  }
  // Fully out, it is the spot beside the player the rig has always aimed at.
  const look = boomLookPoint(out, yaw, horizontal, 1)
  assert.ok(Math.abs(look.x - (player.x + Math.cos(yaw) * shoulder)) < 1e-9)
  assert.ok(Math.abs(look.z - (player.z - Math.sin(yaw) * shoulder)) < 1e-9)
})

test('a projecting shop sign catches the side of the lens even when its centre ray clears', () => {
  const overhang = { type: 'box', x: .75, z: -5, y: 2.5, height: .5, hx: .51, hz: .5 }
  const shop = { type: 'box', x: 4, z: -5, hx: 1, hz: 6, height: 12, overhangs: [overhang] }
  assert.equal(cameraBoomFraction(origin, end, [shop], 0), 1)
  assert.ok(cameraBoomFraction(origin, end, [shop], .25) < .5)
  assert.equal(cameraBoomFraction(origin, { ...end, y: 1.6 }, [shop]), 1)
  // Vertical-only recovery still tests the height of round obstacles.
  const tank = { type: 'circle', x: 0, z: 0, y: 3, height: 4, r: .7 }
  assert.equal(cameraBoomFraction(origin, { ...origin, y: 4 }, [tank], .25), .5)
})

test('a sudden wall clamps the first frame and the boom eases into clearance and out again at any frame rate', () => {
  assert.equal(easedBoomFraction(1, .3, 10, 0), .3)
  assert.equal(easedBoomFraction(0, 1, 0, 0), 1)
  for (const hz of [30, 60, 120]) {
    let reach = .3
    for (let i = 0; i < hz; i++) reach = easedBoomFraction(reach, .3, 10, 1 / hz)
    assert.ok(Math.abs(reach - .265) < 1e-8)
    for (let i = 0; i < hz / 2; i++) reach = easedBoomFraction(reach, 1, 10, 1 / hz)
    assert.ok(Math.abs(reach - (1 - .735 * Math.exp(-.5 / .22))) < 1e-8)
  }
})
