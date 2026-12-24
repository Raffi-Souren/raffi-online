import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { makeVehicle, animateVehicle, paintVehicle, swingDriverDoor } = await import('../gen/vehicles.js')
const { createActorBatcher } = await import('../engine/actor-batching.js')
const data = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const traffic = JSON.parse(fs.readFileSync(new URL('../data/traffic.json', import.meta.url)))
const tiles = new Set()
const atlas = { uv: name => { tiles.add(name); return { u0: 0, v0: 0, u1: 1, v1: 1 } }, uvAt: (_, u, v) => [u, v] }
const material = new THREE.MeshStandardMaterial({ vertexColors: true })
const normalTypes = Object.entries(data.archetypes).filter(([, arch]) => arch.weight > 0).map(([id]) => id)

test('all spawned traffic and parked archetypes have clean shaped geometry and a cheaper distance variant', () => {
  for (const id of new Set([...normalTypes, ...traffic.archetypes])) {
    const car = makeVehicle(data, id, 'fleet-audit', material, atlas, {})
    const [near, far] = car.userData.vehicleLods
    assert.equal(near.wheels.length, 4)
    assert.equal(far.wheels.length, 4)
    assert.ok(near.geometry.index.count / 3 < 4500)
    assert.ok(far.geometry.index.count / 3 < 1300)
    assert.ok(far.geometry.index.count < near.geometry.index.count * .35)
    for (const { geometry: g } of [near, far]) {
      const p = g.attributes.position, n = g.attributes.normal, indices = g.index.array
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cross = new THREE.Vector3(), normal = new THREE.Vector3()
      for (let i = 0; i < p.count; i++) {
        assert.ok(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i)))
        assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-5, `${id} unit normal`)
        assert.ok(p.getY(i) >= -1e-5, `${id} tire contact does not bury the model`)
      }
      for (let i = 0; i < indices.length; i += 3) {
        a.fromBufferAttribute(p, indices[i]); b.fromBufferAttribute(p, indices[i + 1]); c.fromBufferAttribute(p, indices[i + 2])
        cross.crossVectors(b.sub(a), c.sub(a))
        assert.ok(cross.lengthSq() > 1e-20, `${id} no degenerate triangles`)
        normal.fromBufferAttribute(n, indices[i])
        assert.ok(cross.dot(normal) > -1e-8, `${id} smooth normals face outward`)
      }
    }
    const copy = makeVehicle(data, id, 'different-paint', material, atlas, {})
    assert.deepEqual(near.basePositions, copy.userData.basePositions, `${id} shares topology across paint variants`)
    assert.equal(car.userData.length, copy.userData.length, 'collision dimensions remain independent of paint')
  }
  assert.ok(tiles.has('car-glass') && tiles.has('car-rubber') && tiles.has('car-chrome'))
  assert.ok(!tiles.has('blob'), 'body has no detached translucent shadow quad')
})

test('the driver opening clears a seated hip without stretching the body or opening a neighbouring cab', () => {
  for (const id of new Set(traffic.archetypes)) {
    const car = makeVehicle(data, id, 'hinge', material, atlas, {})
    const { driverSeat, width, basePositions, driverDoor } = car.userData
    const ray = new THREE.Raycaster(new THREE.Vector3(width / 2 + .18, driverSeat.belt - .25, driverSeat.z),
      new THREE.Vector3(-1, 0, 0), 0, .46)
    assert.ok(ray.intersectObject(car).length, id + ' has a closed door')
    swingDriverDoor(car, 1.46)
    assert.equal(ray.intersectObject(car).length, 0, id + ' clear seat opening')
    const { position } = car.geometry.attributes
    const hinge = new THREE.Vector3().copy(driverDoor.pivot)
    for (const { start, end } of driverDoor.ranges) for (let i = start; i < end; i++) {
      const before = new THREE.Vector3().fromArray(basePositions, i * 3)
      const after = new THREE.Vector3().fromBufferAttribute(position, i)
      assert.ok(Math.abs(before.distanceTo(hinge) - after.distanceTo(hinge)) < 1e-5)
    }
    swingDriverDoor(car, 0)
    assert.deepEqual(position.array, basePositions, id + ' closes flush')
    car.geometry.dispose()
  }

  const scene = new THREE.Scene(), batcher = createActorBatcher(scene)
  const cars = [1, 2].map(seed => makeVehicle(data, 'yellow-cab', seed, material, atlas, {}))
  scene.add(...cars)
  batcher.update()
  swingDriverDoor(cars[1], 1.46)
  assert.equal(batcher.update().batches, 1)
  const batch = scene.children.find(o => o.isInstancedMesh && o.visible)
  const { actorRig } = batch.geometry.attributes
  const indices = batch.geometry.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const door = actorRig.getW(indices[i]) === 13
    for (const k of [1, 2]) assert.equal(actorRig.getW(indices[i + k]) === 13, door, 'no face bridges the seam')
  }
  const pane = cars[0].userData.panes.find(p => p.corners.every(v => v.x > 0))
  assert.equal(actorRig.getW(pane.start), 13, 'driver glass follows the hinge')
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader }
  batch.material.onBeforeCompile(shader, {})
  const { data: texels, width } = shader.uniforms.actorData.value.image
  assert.equal(texels[3], 0)
  assert.ok(Math.abs(texels[width * 4 + 3] - 1.46) < 1e-6)
  batcher.dispose()
  for (const car of cars) car.geometry.dispose()
})

test('Arc 22 ring motors take the same accent as the mast in a shared batch', () => {
  const scene = new THREE.Scene(), batcher = createActorBatcher(scene)
  const scooter = makeVehicle(data, 'scooter', 'ring', material, atlas, {})
  scene.add(scooter)
  paintVehicle(scooter, '#331122', '#2255ff')
  assert.equal(batcher.update().batches, 1)
  const batch = scene.children.find(o => o.isInstancedMesh)
  const { actorRegion } = batch.geometry.attributes
  for (const { start, end } of scooter.userData.wheels) {
    const painted = []
    for (let i = start; i < end; i++) if (actorRegion.getX(i) === 1) painted.push(i)
    assert.ok(painted.length > 0 && painted.length < (end - start) / 4, 'only the inset bands take the accent')
    for (const i of painted) assert.equal(scooter.geometry.attributes.color.getZ(i), 1)
  }
  batcher.dispose()
  scooter.geometry.dispose()
})

test('distance handoff preserves one traffic instance, collision handle, paint and wheel rig', () => {
  const scene = new THREE.Scene(), car = makeVehicle(data, 'compact', 17, material, atlas, {})
  scene.add(car); car.position.z = -20
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 200), batcher = createActorBatcher(scene)
  assert.equal(batcher.update(camera).nearVehicles, 1)
  paintVehicle(car, '#e85024', '#1e252e'); animateVehicle(car, .25, 7, .3, true)
  car.position.z = -60
  const farStats = batcher.update(camera)
  assert.equal(farStats.visible, 1); assert.equal(farStats.farVehicles, 1)
  const far = scene.children.find(mesh => mesh.isInstancedMesh && mesh.visible)
  assert.equal(far.geometry.index.count, car.userData.vehicleLods[1].geometry.index.count)
  assert.ok(Array.from(far.geometry.attributes.actorRig.array).some((value, i) => i % 4 === 3 && value === 11), 'front wheels retain their steering pivots')
  assert.ok(Array.from(far.geometry.attributes.actorRegion.array).some((value, i) => i % 2 === 0 && value === 0), 'disjoint painted panels retain their semantic palette region')
  assert.equal(car.visible, true, 'source remains present for gameplay/collision')
  car.position.z = -34
  assert.equal(batcher.update(camera).farVehicles, 1, 'hysteresis prevents repeated handoff around the threshold')
  car.position.z = -28
  assert.equal(batcher.update(camera).nearVehicles, 1)
  assert.equal(batcher.stats.visible, 1, 'handoff never duplicates a traffic actor')
  batcher.dispose()
  assert.equal(car.layers.mask, 1)
})

test('fleet handling and motor voices distinguish sports, service and heavy rides in the actual simulation', async () => {
  const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
  const { vehicleMotorSignature } = await import('../engine/audio-core.js')
  const result = {}
  for (const id of ['coupe-sport', 'yellow-cab', 'rideshare-sedan', 'delivery-truck']) {
    const arch = data.archetypes[id], world = new CollisionWorld()
    const car = { x:0,z:0,yaw:0,speed:0,lateral:0,angularVel:0,slip:0 }
    for(let i=0;i<240;i++)stepVehicle(car,arch.handling,{throttle:1,brake:0,steer:0},1/60,world)
    const accelerated=car.speed
    car.speed=15;car.x=car.z=0
    let brakeDistance=0
    while(car.speed>.2 && brakeDistance<100){const prev=car.z;stepVehicle(car,arch.handling,{throttle:0,brake:1,steer:0},1/60,world);brakeDistance+=Math.abs(car.z-prev)}
    const turn={x:0,z:0,yaw:0,speed:9,lateral:0,angularVel:0,slip:0}
    for(let i=0;i<60;i++)stepVehicle(turn,arch.handling,{throttle:0,brake:0,steer:.5},1/60,world)
    result[id]={accelerated,brakeDistance,yaw:turn.yaw,motor:vehicleMotorSignature(arch.sound,15,.6)}
  }
  assert.ok(result['coupe-sport'].accelerated>result['yellow-cab'].accelerated+5)
  assert.ok(result['yellow-cab'].accelerated>result['delivery-truck'].accelerated+5)
  assert.ok(result['coupe-sport'].brakeDistance<result['delivery-truck'].brakeDistance)
  assert.ok(result['yellow-cab'].yaw>result['delivery-truck'].yaw)
  assert.ok(result['coupe-sport'].motor.hz>result['delivery-truck'].motor.hz*2)
  assert.ok(result['rideshare-sedan'].motor.gain<result['yellow-cab'].motor.gain)
  assert.ok(data.parked.curated.yards.includes('track-coupe'))
  assert.equal(Object.values(data.parked.curated).filter(list=>list.includes('track-coupe')).length,1)
  for(const id of ['yellow-cab','rideshare-sedan','rideshare-suv','coupe-sport','delivery-truck','pickup'])assert.ok(traffic.archetypes.includes(id),`${id} ordinary traffic`)
})

test('mixed traffic seats one human at the left wheel or a roof pod, both retire on claim', async () => {
  const { createTrafficCabins } = await import('../gen/traffic-cabins.js')
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
  const cabins = createTrafficCabins(scene, atlas, traffic.archetypes.length)
  const [humans, pods] = scene.children
  const rides = traffic.archetypes.map((id, i) => {
    const mesh = makeVehicle(data, id, i, material, atlas, {})
    scene.add(mesh)
    mesh.position.set(2 * i, 0, -7)
    mesh.rotation.y = .72 * i
    mesh.updateMatrixWorld()
    return { mesh, traffic: true, automatic: id === 'rideshare-sedan', driverLook: i % 4 }
  })
  cabins.update(rides, camera)
  let human = 0, pod = 0
  for (const { mesh, automatic } of rides) {
    const matrix = new THREE.Matrix4()
    if (automatic) pods.getMatrixAt(pod++, matrix)
    else humans.getMatrixAt(human++, matrix)
    const point = mesh.worldToLocal(new THREE.Vector3().setFromMatrixPosition(matrix))
    const seat = mesh.userData.driverSeat
    if (automatic) assert.ok(Math.abs(point.x) < .001 && point.y > seat.roof)
    else {
      assert.ok(point.x > 0 && point.y > seat.belt && point.y < seat.roof)
      assert.ok(point.z > seat.cabRear && point.z < seat.cabFront)
    }
  }
  assert.equal(humans.count, human)
  assert.equal(pods.count, pod)
  assert.ok(human > pod && pod > 0)
  for (const i of [0, 2]) animateVehicle(rides[i].mesh, .1, 5, i ? -1 : 1, false)
  cabins.update(rides, camera)
  const look = humans.geometry.attributes.driverSkin
  assert.ok(look.getW(0) > .2 && look.getW(1) < -.2, 'drivers look into their own turns')
  rides[0].occupied = true
  rides[1].traffic = false
  cabins.update(rides, camera)
  assert.equal(humans.count, human - 1)
  assert.equal(pods.count, pod - 1)
  camera.position.z = 100
  cabins.update(rides, camera)
  assert.equal(humans.visible || pods.visible, false)
  cabins.dispose()
  assert.equal(scene.children.length, rides.length)
})

test('smooth traffic drivers follow chassis pitch, touch the actual wheel and clear the roof', async () => {
  const { createTrafficCabins, driverAppearance } = await import('../gen/traffic-cabins.js')
  const { identities, reservedConversationIdentities } = JSON.parse(fs.readFileSync(new URL('../data/population.json', import.meta.url)))
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
  const cabins = createTrafficCabins(scene, atlas, 1)
  const [drivers, pods] = scene.children
  const { geometry } = drivers
  assert.ok(drivers.isInstancedMesh && geometry.groups.length === 0 && geometry.index.count <= 3000)
  const { position, normal, driverSkin, driverShirt } = geometry.attributes
  let rounded = 0
  for (let i = 0; i < position.count; i++) {
    const n = new THREE.Vector3().fromBufferAttribute(normal, i)
    assert.ok(Math.abs(n.length() - 1) < 1e-5)
    if (position.getY(i) > -.11 && Math.abs(n.x * n.y * n.z) > .03) rounded++
  }
  assert.ok(rounded > 50, 'oblique, interpolated face and hair normals')
  const face = new THREE.Mesh(geometry, drivers.material)
  const probe = (x, y) => new THREE.Raycaster(new THREE.Vector3(x, y, .3), new THREE.Vector3(0, 0, -1))
    .intersectObject(face)[0]?.point.z
  assert.ok(probe(0, -.027) > probe(.047, -.027) + .025, 'nose projects ahead of both cheeks')
  assert.ok(probe(.072, -.011) && !probe(.072, -.098), 'jaw narrows below the cheek')
  geometry.computeBoundingBox()
  for (const [i, id] of traffic.archetypes.entries()) {
    const car = makeVehicle(data, id, i, material, atlas, {})
    scene.add(car)
    car.position.set(-4, .1, -12)
    car.rotation.set(.02, .77, -.07)
    car.updateMatrixWorld()
    const { driverSeat: seat, bodyMatrix } = car.userData
    bodyMatrix.makeRotationFromEuler(new THREE.Euler(.025, 0, -.05)).setPosition(0, -.023, 0)
    const ride = { mesh: car, traffic: true, automatic: id === 'rideshare-sedan', driverLook: i % 4 }
    cabins.update([ride], camera)
    assert.equal(drivers.count, +!ride.automatic)
    assert.equal(pods.count, +ride.automatic)
    if (!ride.automatic) {
      const look = driverAppearance(ride.driverLook), actual = identities.find(identity => identity.id === look.id)
      assert.ok(actual && !reservedConversationIdentities.includes(look.id))
      for (const [attribute, color] of [[driverSkin, actual.skin], [driverShirt, actual.colors[0]]]) {
        assert.equal(new THREE.Color().fromBufferAttribute(attribute, 0).getHexString(), color.slice(1))
      }
      const local = new THREE.Matrix4()
      drivers.getMatrixAt(0, local)
      local.premultiply(car.matrixWorld.clone().multiply(bodyMatrix).invert())
      const bounds = geometry.boundingBox.clone().applyMatrix4(local)
      assert.ok(bounds.max.y < seat.roof - .05 && bounds.max.z < seat.cabFront && bounds.min.z > seat.cabRear)
      const shell = new THREE.Mesh(car.geometry, material)
      for (const side of [-1, 1]) {
        const angle = side === 1 ? .32 : .19
        const grip = new THREE.Vector3(side * .17 * Math.cos(angle), -.23 + .17 * Math.sin(angle) * Math.cos(.38), .43 + .17 * Math.sin(angle) * Math.sin(.38))
        const ray = new THREE.Raycaster(grip.clone().add(new THREE.Vector3(0, 0, .08)), new THREE.Vector3(0, 0, -1))
        const knuckles = ray.intersectObject(face)[0]?.point
        assert.ok(knuckles && knuckles.distanceTo(grip) < .05, id + ' hand encloses rim')
        const contact = new THREE.Raycaster(knuckles.applyMatrix4(local), ray.ray.direction, 0, .02)
        assert.ok(contact.intersectObject(shell).length, id + ' grip touches wheel')
      }
    }
    scene.remove(car)
    car.geometry.dispose()
  }
  cabins.dispose()
})

test('the engineer’s window and passenger door swing independently on the same car and in a shared batch', async () => {
  const { swingPassengerDoor } = await import('../gen/vehicles.js')
  const scene = new THREE.Scene(), batcher = createActorBatcher(scene)
  const cars = [1, 2].map(seed => makeVehicle(data, 'compact', seed, material, atlas, {}))
  const { driverSeat, width, basePositions } = cars[0].userData
  const ray = new THREE.Raycaster(new THREE.Vector3(-width / 2 - .18, driverSeat.belt - .25, driverSeat.z),
    new THREE.Vector3(1, 0, 0), 0, .46)
  assert.ok(ray.intersectObject(cars[0]).length)
  swingPassengerDoor(cars[0], 1.46)
  assert.equal(ray.intersectObject(cars[0]).length, 0, 'clear through the open right door')
  assert.equal(cars[0].userData.driverDoor.angle, 0)
  swingPassengerDoor(cars[0], 0)
  assert.deepEqual(cars[0].geometry.attributes.position.array, basePositions)
  scene.add(...cars)
  batcher.update()
  swingPassengerDoor(cars[0], 1.46)
  assert.equal(batcher.update().batches, 1)
  const batch = scene.children.find(o => o.isInstancedMesh && o.visible)
  const pane = cars[0].userData.panes.find(p => p.corners.every(v => v.x < 0))
  assert.equal(batch.geometry.attributes.actorRig.getW(pane.start), 14)
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader }
  batch.material.onBeforeCompile(shader, {})
  const { data: texels, width: stride } = shader.uniforms.actorData.value.image
  assert.equal(texels[3], 0)
  assert.ok(Math.abs(texels[7] - 1.46) < 1e-6)
  assert.equal(texels[stride * 4 + 7], 0)
  batcher.dispose()
  for (const car of cars) car.geometry.dispose()
})
