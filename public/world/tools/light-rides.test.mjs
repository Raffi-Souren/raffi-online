import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
globalThis.document ||= { getElementById: () => null, querySelector: () => null, addEventListener() {} }

const { state, data, bus } = await import('../engine/state.js')
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const { actorCollisionBodies } = await import('../engine/actor-collisions.js')
const { initCamera } = await import('../engine/camera.js')
const { initPlayer, player, updatePlayer, spawnVehicle, enterVehicle, exitVehicle, setCarContact } = await import('../game/player.js')
const { initCrashes, carContact, leanOnCar, settleContact, updateCrashes } = await import('../game/crashes.js')
const { holdsCar, initLightRides, pushLight, updateLightRides, lightSnapshot } = await import('../game/light-rides.js')

for (const name of ['world', 'blocks', 'npcs', 'vehicles', 'dialogue', 'missions']) {
  data[name] = JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
}
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v] }
const materials = { actor: new THREE.MeshBasicMaterial() }
const dt = 1 / 60
const pedal = (throttle, extra = {}) => ({ move: { x: 0, y: throttle }, drive: { x: 0 }, throttle, brake: 0, handbrake: false, run: false, ...extra })

const heard = []
bus.on('street-sfx', event => heard.push(event))

/** Your hatchback at the origin, nose to +z, with whatever is parked in front of it. */
function street(t, parked, walls = []) {
  state.mode = 'foot'
  state.time = 100
  heard.length = 0
  Object.assign(state.player, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, vehicle: null })
  player.vehicle = null
  const scene = new THREE.Scene(), vehicles = [], world = new CollisionWorld()
  initPlayer(scene, materials, atlas)
  initCamera(16 / 9)
  for (const wall of walls) world.add(wall)
  const car = spawnVehicle(scene, materials, atlas, 'compact', 0, 0, 0, 'mine')
  vehicles.push(car)
  const rides = parked.map(([kind, x, z, yaw = 0], i) => {
    const ride = spawnVehicle(scene, materials, atlas, kind, x, z, yaw, 'parked-' + i)
    vehicles.push(ride)
    return ride
  })
  initCrashes({ scene, collision: world, vehicles })
  initLightRides({ scene, collision: world, vehicles })
  setCarContact((v, step) => { carContact(v, 'player'); settleContact(v); pushLight(v, step); leanOnCar(v, step) }, holdsCar)
  enterVehicle(car)
  t.after(() => { exitVehicle(null, false); setCarContact(() => {}); scene.traverse(object => object.geometry?.dispose()) })
  const drive = (seconds, controls = pedal(1)) => {
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      state.time += dt
      updatePlayer(dt, controls, world, 0)
      updateLightRides(dt)
      updateCrashes(dt)
    }
  }
  return { car, rides, drive, world, scene }
}
const length = car => car.mesh.userData.length / 2
/** How far a ride stands clear of a car's hull, metres. Negative is inside it. */
function gap(car, ride) {
  const dx = ride.x - car.x, dz = ride.z - car.z, sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
  const across = Math.abs(dx * cos - dz * sin) - car.mesh.userData.width / 2, along = Math.abs(dx * sin + dz * cos) - length(car)
  return Math.max(across, along)
}

test('a kick scooter parked at the bumper does not hold a car at a standstill', t => {
  const { car, rides: [scooter], drive } = street(t, [['scooter', .1, 0]])
  scooter.z = length(car) + .8
  scooter.mesh.position.z = scooter.z
  drive(2)
  assert.ok(car.z > 6, `the car only moved ${car.z.toFixed(2)} m`)
  assert.ok(gap(car, scooter) > 0, 'and the scooter is not inside it')
  assert.ok(!car.mesh.userData.crumple && !scooter.mesh.userData.crumple && !car.damage, 'a scooter bends nothing')
})

test('the same goes for a skateboard, two rides at once, and backing out', t => {
  const { car, rides, drive } = street(t, [['skateboard', 0, 2.6], ['scooter', -.6, 2.9], ['scooter', .2, -3.1, 1.2]])
  drive(1.2)
  assert.ok(car.z > 2)
  drive(2, { ...pedal(0), brake: 1 })
  drive(.1, pedal(0)) // reverse is a second press
  drive(4, { ...pedal(0), brake: 1 })
  assert.ok(car.z < -2, `backed up to ${car.z.toFixed(2)}`)
  for (const ride of rides) assert.ok(gap(car, ride) > -.02, ride.kind)
})

test('at speed it is knocked clear, lands on its side with a clatter, and stops', t => {
  const { car, rides: [scooter], drive } = street(t, [['scooter', .3, 30]])
  car.speed = 17
  drive(3)
  assert.ok(car.speed > 14, 'you barely feel it')
  const at = { x: scooter.x, z: scooter.z }
  assert.ok(Math.abs(at.x) > .9 && at.z > 30 && at.z < 50, `landed at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`)
  assert.ok(Math.abs(scooter.mesh.rotation.z) > 1.2, 'on its side')
  assert.ok(heard.some(({ id }) => id === 'bumper-drop'))
  drive(1)
  assert.deepEqual({ x: scooter.x, z: scooter.z }, at)
  assert.equal(lightSnapshot().moving, 0)
  // The lowest point of it rests on the road: neither sunk in nor floating.
  const box = new THREE.Box3().setFromObject(scooter.mesh, true)
  assert.ok(Math.abs(box.min.y) < .02, `its low side is at ${box.min.y.toFixed(3)}`)
})

test('a ride pushed against a wall slides along it and never goes through', t => {
  const wall = { type: 'box', x: 0, z: 8, hx: 9, hz: 1, ry: 0 }
  const { car, rides: [scooter], drive } = street(t, [['scooter', .2, 5.4]], [wall])
  drive(3)
  assert.ok(scooter.z < 7, `the wall starts at 7 and it is at ${scooter.z.toFixed(2)}`)
  assert.ok(car.z + length(car) < 7.1 && car.z + length(car) > 6.5, 'and the car gets all the way there')
  assert.ok(gap(car, scooter) > -.05, 'squeezed out to one side')
})

test('you can still get back on it, and it stands up', t => {
  const { rides: [scooter], drive, world } = street(t, [['scooter', .3, 12]])
  drive(2)
  exitVehicle(null, false)
  assert.ok(Math.abs(scooter.mesh.rotation.z) > 1)
  enterVehicle(scooter)
  updatePlayer(dt, pedal(0), world, 0)
  updateLightRides(dt)
  assert.ok(Math.abs(scooter.mesh.rotation.z) < .01)
  assert.ok(Math.abs(scooter.mesh.position.y) < .01)
})

test('stopped cars cannot hold you for good: keep your foot down and they roll', t => {
  // A cab across the nose and a truck on the tail, both waiting for you to move.
  const { car, rides: [cab, van], drive } = street(t, [['yellow-cab', .3, 2.9, Math.PI / 2], ['box-truck', 0, -5.6]])
  drive(.8)
  const start = cab.z, scuffed = cab.damage
  drive(.3)
  assert.equal(cab.z, start, 'a tap of the gas moves nobody')
  drive(8)
  assert.ok(cab.z > start + 4, `the cab only rolled ${(cab.z - start).toFixed(2)} m`)
  assert.ok(car.z > 3, `and you followed ${car.z.toFixed(2)} m`)
  assert.ok(car.z + length(car) < cab.z, 'without driving into it')
  assert.equal(cab.damage, scuffed, 'a push is not a crash')
  const at = { cab: cab.z, van: van.z }
  drive(2, pedal(0))
  assert.ok(Math.abs(cab.z - at.cab) < .5, 'and it stops when you do')
})

test('wedged at an angle between two cars, you can still nose your way out', t => {
  // As in a late Deal Clock run: a truck along one side, a taxi closing the other.
  const { car, rides, drive } = street(t, [['box-truck', -2.3, 1.6, .16], ['yellow-cab', 2.1, 2.6, -.22]])
  drive(12)
  assert.ok(car.z > 8, `you got ${car.z.toFixed(2)} m`)
  for (const ride of rides) assert.ok(!ride.occupied && ride.damage < .1)
})

test('a car against a wall stays put, however long you push', t => {
  const { car, rides: [cab], drive } = street(t, [['yellow-cab', 0, 5]], [{ type: 'box', x: 0, z: 8.4, hx: 8, hz: 1, ry: 0 }])
  drive(6)
  assert.ok(cab.z + length(cab) < 7.45)
  assert.ok(car.z + length(car) < cab.z - length(cab) + .1)
})

test('a ride with somebody on it is still a solid, and so is every car', t => {
  const { car, rides: [scooter, cab], scene } = street(t, [['scooter', 0, 5], ['yellow-cab', 0, 12]])
  const bodies = () => actorCollisionBodies(scene.children, 0, 6, car.mesh, 20).filter(({ tag }) => tag === 'vehicle')
  assert.deepEqual(bodies().map(holdsCar), [false, true])
  scooter.occupied = true
  assert.deepEqual(bodies().map(holdsCar), [true, true])
  const at = { ...scooter }
  car.z = 2.4
  pushLight(car, dt)
  assert.equal(scooter.z, at.z, 'you are not pushed off your own ride by this')
  assert.ok(cab.z === 12)
})

test('a patrol car goes through one too', t => {
  const { car, rides: [scooter], world, scene } = street(t, [['scooter', 0, 3.4]])
  const patrol = { ...car, mesh: car.mesh, speed: 0, driven: true }
  for (let i = 0; i < 120; i++) {
    const bodies = actorCollisionBodies(scene.children, patrol.x, patrol.z, patrol.mesh, 14).filter(holdsCar)
    stepVehicle(patrol, patrol.handling, { throttle: 1, brake: 0, steer: 0, handbrake: false }, dt, world, bodies)
    pushLight(patrol, dt)
    updateLightRides(dt)
  }
  assert.ok(patrol.z > 5 && gap(patrol, scooter) > 0)
})
