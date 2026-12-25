import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { state, data } = await import('../engine/state.js')
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const { cam, initCamera, setCameraMode, updateCamera, movementBasis, setDrivingView, setReducedMotion, addShake } = await import('../engine/camera.js')
const { initPlayer, player, updatePlayer, spawnVehicle, enterVehicle, exitVehicle, movementPrompt, teleportPlayer } =
  await import('../game/player.js')

const { queueDialogue, advanceDialogue, dismissDialogue, isDialogueBlocking } = await import('../game/dialogue.js')

for (const name of ['world', 'blocks', 'npcs', 'vehicles', 'dialogue', 'missions']) {
  data[name] = JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
}
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v] }
const material = new THREE.MeshBasicMaterial()
const materials = { actor: material }
const dt = 1 / 60
const input = (x, y, options = {}) => ({
  move: { x, y },
  throttle: 0,
  brake: 0,
  handbrake: false,
  run: false,
  ...options,
})

function setup(t) {
  state.mode = 'foot'
  Object.assign(state.player, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, vehicle: null })
  player.vehicle = null
  player.trick = null
  player.steerBias = 0
  const scene = new THREE.Scene()
  initPlayer(scene, materials, atlas)
  initCamera(16 / 9)
  setCameraMode('chase')
  updateCamera(0, state.player, { x: 0, z: 0 }, 16 / 9)
  const world = new CollisionWorld()
  t.after(() => scene.traverse((object) => object.geometry?.dispose()))
  return { scene, world }
}

function frame(world, controls) {
  updatePlayer(dt, controls, world, 0)
  updateCamera(dt, state.player, { x: state.player.vx, z: state.player.vz }, 16 / 9)
}

test('returning to Classic preserves its configured diagonal view after Chase and Birds', (t) => {
  setup(t)
  const base = data.world.camera.yawDeg * Math.PI / 180
  const snap = data.world.camera.yawSnapDeg * Math.PI / 180
  for (const mode of ['chase', 'free', 'birds']) {
    setCameraMode(mode)
    cam.currentYaw = 1.73
    setCameraMode('classic')
    const steps = (cam.desiredYaw - base) / snap
    assert.ok(Math.abs(steps - Math.round(steps)) < 1e-10, `${mode} discarded the isometric yaw offset`)
    assert.ok(Math.abs(cam.desiredYaw - 1.73) <= snap / 2, 'returning view did not select the nearest diagonal')
  }
})

test('held diagonal walking in chase view travels straight and stops promptly on release', (t) => {
  const { world } = setup(t)
  const basis = movementBasis()
  const dx = (basis.rx + basis.fx) / Math.sqrt(2)
  const dz = (basis.rz + basis.fz) / Math.sqrt(2)
  const yaw = cam.currentYaw
  for (let i = 0; i < 120; i++) frame(world, input(1, 1))
  assert.ok(state.player.x * dx + state.player.z * dz > 5.2 && state.player.x * dx + state.player.z * dz < 5.7)
  assert.ok(
    Math.abs(state.player.x * dz - state.player.z * dx) < 0.01,
    'body-relative feedback curved the walking path',
  )
  assert.ok(Math.abs(cam.currentYaw - yaw) < 0.01, 'chase camera orbited during walking')
  for (let i = 0; i < 10; i++) frame(world, input(0, 0))
  assert.ok(state.player.speed < 0.1, 'release leaves residual sliding')
})

test('held diagonal chase input cannot cross a wall while the camera recenters at contact', (t) => {
  const { world } = setup(t)
  const normal = { x: -Math.SQRT1_2, z: Math.SQRT1_2 }
  world.add({ type: 'box', x: normal.x * 3, z: normal.z * 3, hx: 30, hz: 0.1, ry: Math.PI / 4 })
  let reachedWall = false
  for (let i = 0; i < 180; i++) {
    frame(world, input(1, 1, { run: true }))
    const distance = state.player.x * normal.x + state.player.z * normal.z
    reachedWall ||= distance > 2.4
    assert.ok(distance <= 2.451, 'camera recenter let the player cross the wall')
  }
  assert.equal(reachedWall, true)
  for (let i = 0; i < 15; i++) frame(world, input(0, 0))
  assert.ok(state.player.speed < 0.1)
})

test('chase D steering turns the car nose toward screen-right', (t) => {
  const { scene, world } = setup(t)
  const vehicle = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'steering-test')
  enterVehicle(vehicle)
  setCameraMode('chase')
  updateCamera(0, state.player, { x: 0, z: 0 }, 16 / 9)
  cam.camera.updateMatrixWorld(true)
  for (let i = 0; i < 30; i++) updatePlayer(dt, input(1, 1, { throttle: 1 }), world, 0)
  const center = new THREE.Vector3(vehicle.x, 1, vehicle.z).project(cam.camera)
  const nose = new THREE.Vector3(
    vehicle.x + Math.sin(vehicle.yaw) * 2,
    1,
    vehicle.z + Math.cos(vehicle.yaw) * 2,
  ).project(cam.camera)
  assert.ok(nose.x > center.x + 0.01, 'D steered left in the chase camera projection')
  assert.ok(vehicle.speed > 1)
})

test('remounting after exiting a moving turn stays parked with neutral controls', (t) => {
  const { scene, world } = setup(t)
  const vehicle = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'remount-test')
  assert.equal(enterVehicle(vehicle), true)
  for (let i = 0; i < 60; i++) frame(world, input(1, 1, { throttle: 1 }))
  assert.ok(vehicle.speed > 1, 'setup must exit a moving car')
  assert.ok(Math.abs(vehicle.lateral) > 0.1, 'setup must include lateral motion')
  assert.ok(Math.abs(vehicle.angularVel) > 0.1, 'setup must include a turn')

  assert.equal(exitVehicle(world), true)
  assert.equal(state.mode, 'foot')
  const parked = { x: vehicle.x, z: vehicle.z, yaw: vehicle.yaw }
  assert.equal(enterVehicle(vehicle), true)
  for (let i = 0; i < 30; i++) {
    frame(world, input(0, 0))
    assert.ok(
      Math.hypot(vehicle.x - parked.x, vehicle.z - parked.z) < 1e-10,
      'remount inherited lateral drift from the previous drive',
    )
    assert.ok(
      Math.abs(vehicle.yaw - parked.yaw) < 1e-10,
      'remount inherited rotation from the previous turn',
    )
  }
})

test('every camera view steers a car the same way relative to its body, at any heading', (t) => {
  // The reported bug: in Classic, Street 3D and Bird's Eye the same key
  // steered opposite ways depending on which way the car faced on screen.
  const wrapped = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))
  for (const mode of ['chase', 'classic', 'free', 'birds']) {
    for (const heading of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      for (const backing of [false, true]) {
        const { scene, world } = setup(t)
        setCameraMode(mode)
        const vehicle = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, heading, `steer-${mode}-${heading}`)
        enterVehicle(vehicle)
        vehicle.speed = backing ? -3 : 6
        for (let i = 0; i < 20; i++) frame(world, input(1, backing ? -1 : 1, backing ? { brake: 1 } : { throttle: 1 }))
        const turned = wrapped(vehicle.yaw - heading)
        const where = `${mode} heading ${Math.round(heading * 180 / Math.PI)}° ${backing ? 'reverse' : 'forward'}`
        // D turns the nose right going forward (yaw falls) and swings the tail
        // right backing up (yaw rises), exactly as the wheels point.
        if (backing) assert.ok(turned > 0.02, `${where}: D did not swing the tail right (${turned})`)
        else assert.ok(turned < -0.02, `${where}: D did not turn the nose right (${turned})`)
      }
    }
  }
})

test('a light thumb on the stick steers a car a little, and more as it pushes further', (t) => {
  const yawAfter = (x) => {
    const { scene, world } = setup(t)
    const car = spawnVehicle(scene, materials, atlas, 'compact', 0, 0, 0, 'thumb-' + x)
    enterVehicle(car)
    for (let i = 0; i < 90; i++) updatePlayer(dt, input(0, 0, { throttle: 1, drive: { x, y: 1 } }), world, 0)
    return car.yaw
  }
  // Right turns lower the yaw in this engine.
  const light = yawAfter(0.05), firm = yawAfter(0.3)
  assert.ok(light < -0.002, 'a light right thumb did not steer at all: ' + light)
  assert.ok(firm < light * 2, `steering did not grow with the thumb (${light.toFixed(3)} then ${firm.toFixed(3)})`)
})

test('arriving at a briefing mid-sprint plants the feet until NEXT and resumes from rest', (t) => {
  const { world } = setup(t)
  t.after(dismissDialogue)
  const p = state.player
  for (const mission of data.missions.missions) {
    teleportPlayer(mission.marker.x, mission.marker.z, 0)
    for (let i = 0; i < 60; i++) frame(world, input(0, 1, { run: true }))
    const { x, y, z, yaw, stride } = p
    assert.ok(p.speed > 5)
    assert.equal(player.animState, 'run')
    queueDialogue('garage-choice')
    assert.ok(p.speed > 5, 'a passing caption must leave the run alone')
    queueDialogue(mission.startLine, { blocking: true })
    assert.ok(isDialogueBlocking(), mission.id)
    // The normal simulation skips updatePlayer for the entire briefing.
    // Both the renderer and the fallback mesh must already have stopped.
    assert.equal(p.speed, 0, mission.id + ' left the sprint running')
    assert.deepEqual([p.vx, p.vz, p.lean, p.pitch, p.runBlend], [0, 0, 0, 0, 0])
    assert.equal(player.animState, 'idle')
    assert.equal(player.ped.userData.animationState, 'idle')
    assert.equal(player.ped.userData.animationSpeed, 0)
    advanceDialogue()
    assert.ok(isDialogueBlocking())
    advanceDialogue()
    assert.equal(isDialogueBlocking(), false)
    frame(world, input(0, 0))
    assert.deepEqual([p.x, p.y, p.z, p.yaw, p.stride], [x, y, z, yaw, stride])
    frame(world, input(0, 1, { run: true }))
    assert.ok(p.speed > 0 && p.speed < .25, 'fresh input accelerates from rest')
  }
})

test('the desktop release notice still appears while the failed job call holds the player', async t => {
  setup(t)
  const { initHud, toast } = await import('../game/hud.js')
  const notice = { textContent: '', classList: { add() {}, remove() {} } }
  initHud({ toast: notice })
  t.after(dismissDialogue)
  toast('WASD move')
  queueDialogue([{ text: 'Job called off', delivery: 'call' }], { blocking: true })
  assert.equal(isDialogueBlocking(), true)
  toast('RELEASED · WATCH YOURSELF', 3)
  assert.match(notice.textContent, /RELEASED/)
})

test('news that comes round again while it waits behind a caption is shown, and old news still is not', async t => {
  setup(t)
  const { initHud, toast } = await import('../game/hud.js')
  const { device } = await import('../engine/state.js')
  const showing = new Set()
  const notice = { textContent: '', classList: { add: name => showing.add(name), remove: name => showing.delete(name) } }
  const { touch } = device, { time } = state
  t.after(() => { dismissDialogue(); device.touch = touch; state.time = time })
  initHud({ toast: notice })
  dismissDialogue()
  const waitsBehindCaption = (...said) => {
    showing.clear()
    notice.textContent = ''
    device.touch = true
    state.time = 100
    queueDialogue([{ text: 'Pull over.' }])
    for (const at of said) { state.time = 100 + at; toast('ENGINE’S DONE', 5) }
    state.time = 107
    dismissDialogue()
    return showing.has('show') && notice.textContent === 'ENGINE’S DONE'
  }
  assert.equal(waitsBehindCaption(5), true, 'two seconds old')
  assert.equal(waitsBehindCaption(0), false, 'seven seconds old')
  assert.equal(waitsBehindCaption(0, 5), true, 'said again two seconds ago')
})

test('stepping out at drop-off leaves the passenger door clear', t => {
  const { scene, world } = setup(t)
  for (const yaw of [0, 1.1, Math.PI]) {
    const car = spawnVehicle(scene, materials, atlas, 'compact', 0, 0, yaw, 'drop-off')
    const rider = new THREE.Group()
    rider.name = 'escort-passenger'
    car.mesh.add(rider)
    enterVehicle(car)
    exitVehicle(world)
    const side = state.player.x * Math.cos(yaw) - state.player.z * Math.sin(yaw)
    assert.ok(side > 1, 'driver stepped into the passenger’s path')
    car.mesh.removeFromParent()
    car.mesh.geometry.dispose()
  }
})

test('a briefing never changes the speed of a moving ride', (t) => {
  const { scene, world } = setup(t)
  t.after(dismissDialogue)
  const car = spawnVehicle(scene, materials, atlas, 'compact', 0, 0, 0, 'briefing')
  enterVehicle(car)
  for (let i = 0; i < 60; i++) frame(world, input(0, 1, { throttle: 1 }))
  const before = [car.speed, state.player.speed, state.player.vx, state.player.vz]
  assert.ok(car.speed > 2)
  queueDialogue('m-escort-start', { blocking: true })
  assert.deepEqual([car.speed, state.player.speed, state.player.vx, state.player.vz], before)
})

test('a jab plants the feet and squares up: no gliding on at a run in the jab pose', (t) => {
  const { world } = setup(t)
  const time = state.time
  t.after(() => { state.time = time; state.player.rootedUntil = -Infinity; state.player.faceYaw = null })
  state.time = 10
  const run = input(0, 1, { run: true })
  for (let i = 0; i < 60; i++) updatePlayer(dt, run, world, 0)
  const running = state.player.speed
  assert.ok(running > 4, 'never got up to a run: ' + running)
  // The jab (game/street-combat.js) roots the player and names who to face: off to the right.
  state.player.rootedUntil = state.time + 0.42
  state.player.faceYaw = state.player.yaw - Math.PI / 2
  const start = { x: state.player.x, z: state.player.z }
  for (let i = 0; i < 25; i++) { state.time += dt; updatePlayer(dt, run, world, 0) }
  const glide = Math.hypot(state.player.x - start.x, state.player.z - start.z)
  assert.ok(state.player.speed < 1.2, 'still running through the jab: ' + state.player.speed.toFixed(2))
  assert.ok(glide < running * 0.42 * 0.5, `glided ${glide.toFixed(2)} m through the jab`)
  const off = Math.atan2(Math.sin(state.player.faceYaw - state.player.yaw), Math.cos(state.player.faceYaw - state.player.yaw))
  assert.ok(Math.abs(off) < 0.1, 'did not square up to the target: ' + off.toFixed(2))
  // Once the jab is out, the run picks up again.
  for (let i = 0; i < 60; i++) { state.time += dt; updatePlayer(dt, run, world, 0) }
  assert.ok(state.player.speed > 4)
})

test('sideways steering alone never opens the throttle of either a car or a board', (t) => {
  const { scene, world } = setup(t)
  setCameraMode('classic')
  const car = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'side-car')
  enterVehicle(car)
  for (let i = 0; i < 60; i++) frame(world, input(1, 0))
  assert.equal(car.speed, 0, 'D alone drove the car')
  assert.equal(car.yaw, 0, 'a standing car rotated in place')
  exitVehicle(world)
  const board = spawnVehicle(scene, materials, atlas, 'skateboard', 20, 0, 0, 'side-board')
  enterVehicle(board)
  for (let i = 0; i < 60; i++) frame(world, input(1, 0))
  assert.equal(board.speed, 0, 'D alone pushed the board')
  assert.equal(board.x, 20)
  assert.equal(board.z, 0)
  for (let i = 0; i < 60; i++) frame(world, input(-1, 0))
  assert.equal(board.speed, 0, 'A alone pushed the board')
  for (let i = 0; i < 60; i++) frame(world, input(0, 1, { throttle: 1 }))
  assert.ok(board.speed > 4, 'W must put two pushes into the first second')
  const speed = board.speed
  for (let i = 0; i < 12; i++) frame(world, input(1, 0))
  assert.ok(board.speed < speed && board.speed > speed - .2, 'a carve must gently coast')
  assert.ok(board.lean > .1, 'the rider leans right')
})

function vehicleState(speed) {
  return { x: 0, z: 0, yaw: 0, speed, lateral: 0, angularVel: 0, slip: 0 }
}

test('a parked car cannot spin on the spot, and turns no tighter than its wheels allow', () => {
  const handling = data.vehicles.archetypes.sedan.handling
  const parked = vehicleState(0)
  for (let i = 0; i < 120; i++) stepVehicle(parked, handling, { throttle: 0, brake: 0, steer: 1, handbrake: false }, dt, new CollisionWorld())
  assert.ok(Math.abs(parked.yaw) < 1e-9, 'a standing car rotated')
  const crawl = vehicleState(2)
  const steady = { ...handling, coastFriction: 0, drag: 0 }
  for (let i = 0; i < 120; i++) stepVehicle(crawl, steady, { throttle: 0, brake: 0, steer: 1, handbrake: false }, dt, new CollisionWorld())
  const radius = Math.abs(crawl.speed / crawl.angularVel)
  assert.ok(radius > 4 && radius < 7, `full lock at a crawl turns on a ${radius.toFixed(2)} m radius`)
})

test('cornering is grip-limited, so heavier vehicles turn wider than sports cars', () => {
  const lateral = {}
  for (const id of ['coupe-sport', 'sedan', 'van', 'bus']) {
    const handling = { ...data.vehicles.archetypes[id].handling, drag: 0, coastFriction: 0 }
    const car = vehicleState(18)
    for (let i = 0; i < 90; i++) stepVehicle(car, handling, { throttle: 0, brake: 0, steer: 1, handbrake: false }, dt, new CollisionWorld())
    lateral[id] = Math.abs(car.speed * car.angularVel)
    assert.ok(lateral[id] <= (handling.lateralGrip ?? handling.grip * 1.3) + 0.05, `${id} cornered past its grip`)
    assert.ok(lateral[id] > 5 && lateral[id] < 16.5, `${id} lateral acceleration ${lateral[id].toFixed(1)} m/s²`)
  }
  assert.ok(lateral['coupe-sport'] > lateral.sedan && lateral.sedan > lateral.van && lateral.van > lateral.bus, JSON.stringify(lateral))
})

test('reverse is a gentle gear with a realistic top speed in every car', () => {
  for (const [id, archetype] of Object.entries(data.vehicles.archetypes)) {
    if ((archetype.kind || 'car') !== 'car') continue
    const handling = archetype.handling
    const car = vehicleState(0)
    stepVehicle(car, handling, { throttle: 0, brake: 1, steer: 0, handbrake: false }, 1, new CollisionWorld())
    assert.ok(car.speed > -4.6, `${id} reverses at ${-car.speed} m/s² from a standstill`)
    for (let i = 0; i < 600; i++) stepVehicle(car, handling, { throttle: 0, brake: 1, steer: 0, handbrake: false }, dt, new CollisionWorld())
    assert.ok(handling.reverse <= 8, `${id} reverse top speed ${handling.reverse} m/s`)
    assert.ok(car.speed >= -handling.reverse - 0.1, `${id} backed up at ${-car.speed} m/s`)
  }
})

test('the handbrake scrubs speed and lets the tail come round', () => {
  const handling = data.vehicles.archetypes.sedan.handling
  const rolling = vehicleState(15)
  const pulled = vehicleState(15)
  for (let i = 0; i < 60; i++) {
    stepVehicle(rolling, handling, { throttle: 0, brake: 0, steer: 0.6, handbrake: false }, dt, new CollisionWorld())
    stepVehicle(pulled, handling, { throttle: 0, brake: 0, steer: 0.6, handbrake: true }, dt, new CollisionWorld())
  }
  assert.ok(pulled.speed < rolling.speed - 3, `handbrake left ${pulled.speed.toFixed(1)} vs ${rolling.speed.toFixed(1)} m/s`)
  assert.ok(Math.abs(pulled.yaw) > Math.abs(rolling.yaw), 'the tail did not come round')
  assert.ok(Math.abs(pulled.lateral) > Math.abs(rolling.lateral))
})

test('the steering rack eases to lock and returns to centre faster than it goes out', () => {
  const handling = data.vehicles.archetypes.sedan.handling
  const car = { ...vehicleState(10), wheel: 0 }
  stepVehicle(car, handling, { throttle: 0, brake: 0, steer: 1, handbrake: false }, dt, new CollisionWorld())
  assert.ok(car.wheel > 0 && car.wheel < 0.2, 'a single frame snapped the wheels to lock')
  for (let i = 0; i < 30; i++) stepVehicle(car, handling, { throttle: 0, brake: 0, steer: 1, handbrake: false }, dt, new CollisionWorld())
  assert.equal(car.wheel, 1)
  let frames = 0
  while (car.wheel > 0 && frames < 60) { stepVehicle(car, handling, { throttle: 0, brake: 0, steer: 0, handbrake: false }, dt, new CollisionWorld()); frames++ }
  assert.ok(frames < 12, `the wheel took ${frames} frames to recentre`)
})

test('reverse steering stays continuous across the old sign-flip threshold', () => {
  const handling = { ...data.vehicles.archetypes['grand-tourer'].handling, coastFriction: 0, drag: 0 }
  const slow = vehicleState(-0.14)
  const fast = vehicleState(-0.16)
  const controls = { throttle: 0, brake: 0, steer: 1, handbrake: false }
  stepVehicle(slow, handling, controls, dt, new CollisionWorld())
  stepVehicle(fast, handling, controls, dt, new CollisionWorld())
  assert.ok(slow.angularVel < 0 && fast.angularVel < 0)
  assert.ok(
    Math.abs(fast.angularVel - slow.angularVel) < 0.1,
    'reverse rotation snapped across the speed threshold',
  )
})

test('backing up and turning creates less lateral slide than the same forward turn', () => {
  const handling = data.vehicles.archetypes['grand-tourer'].handling
  const forward = { ...vehicleState(4), angularVel: 0.4 }
  const reverse = { ...vehicleState(-4), angularVel: 0.4 }
  const controls = { throttle: 0, brake: 0, steer: 0, handbrake: false }
  stepVehicle(forward, handling, controls, dt, new CollisionWorld())
  stepVehicle(reverse, handling, controls, dt, new CollisionWorld())
  assert.ok(Math.abs(reverse.lateral) < Math.abs(forward.lateral) * 0.6)
})

test('blocked-path feedback waits for sustained contact, preserves actions and clears on release or teleport', (t) => {
  const { world } = setup(t)
  world.add({ type: 'box', x: 0, z: 2, hx: 5, hz: 0.1 })
  const none = { kind: 'none' }
  assert.equal(movementPrompt(none), none)
  for (let i = 0; i < 120 && player.blockedTime === 0; i++) frame(world, input(0, 1))
  assert.ok(player.blockedTime > 0 && player.blockedTime < 0.55)
  assert.equal(movementPrompt(none), none, 'a brief bump must stay quiet')
  for (let i = 0; i < 40; i++) frame(world, input(0, 1))
  assert.equal(movementPrompt(none).kind, 'movement-hint')
  for (const kind of ['enter', 'mission', 'transit', 'interior-enter', 'interior-exit']) {
    const action = { kind, prompt: 'Available action' }
    assert.equal(movementPrompt(action), action, `${kind} must take priority over collision feedback`)
  }
  frame(world, input(0, 0))
  assert.equal(movementPrompt(none), none, 'release must clear the hint immediately')
  for (let i = 0; i < 40; i++) frame(world, input(0, 1))
  assert.equal(movementPrompt(none).kind, 'movement-hint')
  teleportPlayer(0, 0)
  assert.equal(movementPrompt(none), none, 'a room transition must not carry a stale hint')
})


test('a stale first animation timestamp cannot launch the camera below the city', (t) => {
  setup(t)
  for (const elapsed of [-12, -0.02, NaN, Infinity, 1 / 60]) {
    updateCamera(elapsed, state.player, { x: 0, z: 0 }, 16 / 9)
    assert.ok(cam.camera.position.toArray().every(Number.isFinite))
    assert.ok(cam.camera.position.y > 0 && cam.camera.position.y < 30)
    assert.ok(cam.target.y > 0 && cam.target.y < 4)
  }
})

test('hood is explicit, car-only and stable at low and high speed; camera modes remain available', (t) => {
  const { scene, world } = setup(t)
  const vehicle = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'hood-test')
  enterVehicle(vehicle)
  setDrivingView('hood')
  for (const speed of [0, 5, 35, 0]) {
    state.player.speed = speed
    updateCamera(dt, state.player, { x: 0, z: speed }, 16 / 9, world)
    assert.ok(Math.abs(cam.camera.position.z - 1.05) < 1e-9)
    assert.ok(Math.abs(cam.camera.position.y - 1.32) < 1e-9)
    const direction = cam.camera.getWorldDirection(new THREE.Vector3())
    assert.ok(direction.z > 0.99)
  }
  setCameraMode('birds'); updateCamera(dt, state.player, { x: 0, z: 0 }, 16 / 9, world)
  assert.equal(cam.camera.isOrthographicCamera, true)
  exitVehicle(world); setCameraMode('chase'); updateCamera(dt, state.player, { x: 0, z: 0 }, 16 / 9, world)
  assert.ok(cam.camera.position.y > 2, 'hood preference must not lower the foot camera')
  setDrivingView('chase')
})

test('reduced camera motion disables shake independently of the chosen camera', (t) => {
  setup(t)
  setReducedMotion(true); addShake(1)
  assert.equal(cam.shake, 0)
  setReducedMotion(false); addShake(0.5)
  assert.equal(cam.shake, 0.5)
  setReducedMotion(true)
  assert.equal(cam.shake, 0)
})


test('a driven car stops its visible nose before another car and can reverse away', (t) => {
  const { scene, world } = setup(t)
  const driver = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'driver-contact')
  const parked = spawnVehicle(scene, materials, atlas, 'sedan', 0, 12, 0, 'parked-contact')
  enterVehicle(driver)
  for (let i = 0; i < 240; i++) frame(world, input(0, 1, { throttle: 1 }))
  const gap = parked.z - parked.mesh.userData.length / 2 - (driver.z + driver.mesh.userData.length / 2)
  assert.ok(gap >= -0.01, `visible car bodies overlap by ${-gap}m`)
  assert.ok(driver.speed < 0.1)
  const stopped = driver.z
  for (let i = 0; i < 45; i++) frame(world, input(0, -1, { brake: 1 }))
  assert.ok(driver.z < stopped - 1, 'reverse must free a stopped car')
})

test('a driven car stops before a pedestrian; its own mesh and presentation clones never block it', (t) => {
  const { scene, world } = setup(t)
  const driver = spawnVehicle(scene, materials, atlas, 'compact', 0, 0, 0, 'driver-ped')
  const ped = new THREE.Object3D(); ped.userData.rig = 'biped'; ped.position.set(0, 9, 0); scene.add(ped)
  const presentation = new THREE.Object3D(); presentation.userData = { rig: 'biped', authoredCharacter: true }; scene.add(presentation)
  enterVehicle(driver)
  for (let i = 0; i < 50; i++) frame(world, input(0, 1, { throttle: 1 }))
  assert.ok(driver.z > 2, 'own vehicle or elevated/presentation actor blocked ordinary driving')
  ped.userData.presentationReplaced = true
  ped.position.set(0, 0, driver.z + 9)
  for (let i = 0; i < 180; i++) frame(world, input(0, 1, { throttle: 1 }))
  assert.ok(driver.z + driver.mesh.userData.length / 2 <= ped.position.z - 0.39, 'car nose passed through pedestrian')
  assert.ok(driver.speed < 0.1)
})

test('scooter steering is independent of the motor and a held brake parks before reverse', t => {
  const { scene, world } = setup(t)
  const ride = spawnVehicle(scene, materials, atlas, 'scooter', 0, 0, 0, 'arc')
  enterVehicle(ride)
  for (let i = 0; i < 60; i++) frame(world, input(1, 0))
  assert.equal(ride.speed, 0)
  assert.equal(ride.yaw, 0)
  assert.ok(cam.chaseDistance < 8)
  for (let i = 0; i < 60; i++) frame(world, input(.4, .8, { drive: { x: .4 }, throttle: .8 }))
  assert.ok(ride.speed > 6 && ride.yaw < 0 && ride.lean > 0)
  assert.equal(ride.mesh.rotation.z, player.group.rotation.z)
  assert.equal(ride.mesh.userData.instancePose[1], ride.steeringAngle)
  for (let i = 0; i < 120; i++) frame(world, input(0, -1, { brake: 1 }))
  assert.equal(ride.speed, 0)
  assert.ok(ride.brakeHold)
  frame(world, input(0, 0))
  for (let i = 0; i < 90; i++) frame(world, input(-1, -1, { brake: 1 }))
  assert.equal(ride.speed, -ride.handling.reverse)
  assert.ok(ride.lean < 0)
  assert.ok(exitVehicle())
  assert.equal(ride.mesh.rotation.z, 0)
  assert.equal(ride.mesh.userData.instancePose[1], 0)
  assert.equal(ride.mesh.userData.instancePose[2], .35)
})

test('scooter stays within steering and speed limits at 30, 60 and 120 Hz with a single mesh', t => {
  const { scene, world } = setup(t)
  for (const hz of [30, 60, 120]) {
    const ride = spawnVehicle(scene, materials, atlas, 'scooter', 0, 0, 0, 'turn-' + hz)
    const { mesh, handling } = ride
    assert.equal(mesh.children.length, 0)
    assert.equal(mesh.geometry.groups.length, 0)
    assert.ok(mesh.geometry.index.count / 3 <= 1700)
    const { wheels, lights, wheelRadius, basePositions } = mesh.userData
    assert.equal(wheels.length, 2)
    assert.ok(lights.head.length && lights.tail.length)
    for (const wheel of wheels) {
      for (let i = wheel.start; i < wheel.end; i++) {
        const distance = Math.hypot(basePositions[i * 3 + 1] - wheelRadius, basePositions[i * 3 + 2] - wheel.pivot.z)
        assert.ok(distance >= wheelRadius * .58 && distance <= wheelRadius + .0001)
      }
    }
    for (let i = 0; i < hz * 4; i++) {
      stepVehicle(ride, handling, { throttle: 1, brake: 0, steer: 1 }, 1 / hz, world)
      assert.ok(ride.speed <= handling.topSpeed)
      assert.ok(Math.abs(ride.speed * ride.angularVel) <= handling.cornerAccel + 1e-6)
      assert.ok(Math.abs(ride.lean) < .47)
    }
    assert.ok(ride.speed > handling.topSpeed * .98)
    assert.ok(ride.steeringAngle < .06)
  }
})

test('both authored scooter riders plant their soles and reach the bars in a bank and under braking', async t => {
  const { scene } = setup(t)
  const ride = spawnVehicle(scene, materials, atlas, 'scooter', 0, 0, 0, 'rider-fit')
  const { GLTFLoader } = await import('../vendor/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('../vendor/utils/meshopt_decoder.module.js')
  const { createLoftPose } = await import('../game/loft-poses.js')
  const { scooterPose } = await import('../engine/player-character.js')
  const { bar } = ride.mesh.userData
  for (const lod of ['near', 'far']) {
    const bytes = fs.readFileSync(new URL('../assets/population/player-' + lod + '.glb', import.meta.url))
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    loader.register(parser => ({
      name: 'test-texture',
      beforeRoot() { parser.loadTextureImage = () => Promise.resolve(new THREE.Texture()) },
    }))
    const { scene: model, animations } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
    const body = model.getObjectByName('player_body_clothing')
    const pose = createLoftPose(model)
    const mixer = new THREE.AnimationMixer(model)
    mixer.clipAction(animations.find(clip => clip.name === 'idle')).play()
    ride.speed = 9
    for (const brake of [0, 1]) {
      pose.restore()
      mixer.update(.6)
      ride.brakePressure = brake
      ride.lean = brake ? -.3 : .34
      model.rotation.set(.156, 1.3, ride.lean, 'YXZ')
      pose.update(scooterPose(ride), false)
      model.updateMatrixWorld(true)
      const vertex = new THREE.Vector3()
      const soles = [Infinity, Infinity], palms = [Infinity, Infinity]
      for (let i = 0; i < body.geometry.attributes.position.count; i++) {
        body.getVertexPosition(i, vertex)
        model.worldToLocal(body.localToWorld(vertex))
        const side = vertex.x < 0 ? 0 : 1
        soles[side] = Math.min(soles[side], vertex.y)
        palms[side] = Math.min(palms[side], Math.hypot(Math.abs(vertex.x) - bar.grip, vertex.y + ride.riderHeight - bar.y, vertex.z - bar.z))
      }
      assert.ok(soles.every(y => Math.abs(y) < .012), lod + ' shoe heights: ' + soles)
      assert.ok(palms.every(d => d < .035), lod + ' grip gaps: ' + palms)
    }
    pose.restore()
    pose.dispose()
  }
})

test('car and rider visuals retain ramp height and ignore street actors below', (t) => {
  const { scene, world } = setup(t)
  world.add({ type: 'ramp', x: 0, z: 0, w: 20, d: 30, h: 12, ry: 0 })
  const driver = spawnVehicle(scene, materials, atlas, 'scooter', 0, 0, 0, 'ramp-rider')
  driver.y = 6
  const streetPed = new THREE.Object3D(); streetPed.userData.rig = 'biped'; streetPed.position.set(0, 0, 3); scene.add(streetPed)
  enterVehicle(driver)
  for (let i = 0; i < 45; i++) frame(world, input(0, 1, { throttle: 1 }))
  assert.ok(driver.z > 2.5, 'street pedestrian blocked a raised rider')
  assert.ok(driver.y > 3); assert.equal(driver.mesh.position.y, driver.y); assert.equal(state.player.y, driver.y)
  assert.ok(Math.abs(player.group.position.y - driver.y - driver.riderHeight) < 0.001)
  assert.ok(Math.abs(driver.mesh.rotation.x - Math.atan(12 / 30)) < .001, 'both scooter tires should follow the slope')
})

test('Raf and the deck bank into the same bend in either stance, with analog control over the arc', (t) => {
  const { scene, world } = setup(t)
  const board = spawnVehicle(scene, materials, atlas, 'skateboard', 0, 0, 0, 'edge-board')
  enterVehicle(board)
  for (const switched of [false, true]) for (const edge of [-1, 1]) {
    Object.assign(board, { x: 0, z: 0, speed: 8, yaw: 0, angularVel: 0, lean: 0, lateral: 0 })
    player.skate.switch = switched
    for (let i = 0; i < 30; i++) frame(world, input(edge, 0, { board: { carve: edge * .5 } }))
    const local = switched ? -edge : edge
    assert.ok(board.yaw * -edge > .35 && board.yaw * -edge < .65, 'ground turn used the full trick axis')
    assert.ok(player.group.rotation.z * local > .1, 'rider leans out')
    assert.ok(board.mesh.rotation.z * local > .025, 'trucks stayed flat')
    assert.ok(Math.abs(board.mesh.rotation.z) < Math.abs(player.group.rotation.z))
    for (let i = 0; i < 10; i++) frame(world, input(edge, 0, { board: { pop: i === 0, hold: true, carve: edge * .5 } }))
    assert.ok(player.group.rotation.z * local > .1, 'lean flipped while bending to ollie')
    assert.ok(Math.abs(board.angularVel) < 1.4, 'charging an ollie tightened a steady turn')
    player.skate.charge = null
  }
})
