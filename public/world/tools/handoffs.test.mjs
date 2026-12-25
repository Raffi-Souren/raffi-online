import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as THREE from 'three'

globalThis.self ??= globalThis
globalThis.location = { search: '?hour=12' }
globalThis.window = new EventTarget()
globalThis.matchMedia = () => ({ matches: false })
globalThis.screen = { width: 1280, height: 720 }
const paper = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) }

const { GLTFLoader } = await import('../vendor/loaders/GLTFLoader.js')
const { MeshoptDecoder } = await import('../vendor/utils/meshopt_decoder.module.js')
const { ANSWER, HOLD, LEVEL, aimFor, answer, hail, letGo, toss, tossAt, wave, windowOf } = await import('../game/handoffs-core.js')
const { handOver, handoffsSnapshot, initHandoffs, stepHandoffs } = await import('../game/handoffs.js')
const { initRegulars, regularMemory, regularSpot, updateRegulars } = await import('../game/regulars.js')
const { createCharacterAccessory, createHat } = await import('../engine/character-accessories.js')
const { createResidentRig } = await import('../engine/near-characters.js')
const { createReachPose } = await import('../engine/reach-pose.js')
const { residentStyle } = await import('../engine/resident-core.js')
const { HANDOFF_MPH } = await import('../game/courier-core.js')
const { bus, data, state } = await import('../engine/state.js')
for (const key of ['npcs', 'world', 'blocks', 'vehicles', 'regulars', 'radio', 'missions']) data[key] = JSON.parse(readFileSync(new URL(`../data/${key}.json`, import.meta.url)))

const DT = 1 / 60, MPH = 1 / 2.23694
const stops = data.missions.missions.find(({ id }) => id === 'deal-clock').objectives.find(({ kind }) => kind === 'goto-vehicle').points
const crew = stops.map(({ receiver }) => data.regulars.people.find(({ id }) => id === receiver))
const standing = { x: 0, y: 0.222, z: 0, palm: 1.5 }

test('the driver lets go at the closest they will get, and never sits on it', () => {
  const past = (mph, off, ahead = 12) => {
    for (let s = -ahead, held = 0, before = Infinity; ; s += mph * MPH * DT, held += DT) {
      const distance = Math.hypot(s, off)
      if (letGo({ held, distance, before })) return { s, held, distance }
      before = distance
    }
  }
  for (const mph of [1, 5, 10, HANDOFF_MPH, 30, 45]) for (const off of [3, 5, 7]) {
    const { s, held, distance } = past(mph, off)
    assert.ok(held <= HOLD + DT * 1.01, `${mph} mph, ${off} m away: held for ${held.toFixed(2)} s`)
    assert.ok(s < 0.2 + mph * MPH * DT, 'not over their shoulder')
    if (held < HOLD - DT) assert.ok(distance <= LEVEL || s > -mph * MPH * DT - 1e-9, 'either close enough or as close as it gets')
  }
  // Stopped at the kerb, there is nothing to wait for.
  assert.ok(letGo({ held: DT, distance: 6, before: 6 }))
  assert.ok(!letGo({ held: 0, distance: 6 }))
})

test('it leaves by the window on their side, whichever way the car is facing', () => {
  const seat = { x: 0.4, y: 1.15, z: 0.1 }
  for (let yaw = 0; yaw < 6.3; yaw += 0.35) for (const [x, z] of [[5, 0], [-5, 0], [0, 5], [3, -4]]) {
    const car = { x: 10, y: 0.05, z: -20, yaw, width: 1.9, seat }, at = { x: 10 + x, z: -20 + z }, from = windowOf(car, at)
    const dx = from.x - car.x, dz = from.z - car.z, across = dx * Math.cos(yaw) - dz * Math.sin(yaw), along = dx * Math.sin(yaw) + dz * Math.cos(yaw)
    assert.ok(Math.abs(Math.abs(across) - 0.95) < 1e-9 && Math.abs(along - seat.z) < 1e-9)
    assert.ok(across * (x * Math.cos(yaw) - z * Math.sin(yaw)) >= -1e-9, 'their side')
    assert.equal(from.y, 0.05 + seat.y)
  }
  // On a scooter there is no window, and it still leaves from about where a hand would be.
  const { x, y, z } = windowOf({ x: 0, y: 0, z: 0, yaw: 0 }, { x: 4, z: 0 })
  assert.ok(x > 0.2 && x < 0.6 && y > 0.9 && y < 1.4 && Math.abs(z) < 0.4)
})

test('slow enough it lands in their hand, and too fast it skids along the pavement past them', () => {
  for (const reach of [2.2, 4.6, 7, 9]) {
    const from = { x: reach, y: 1.2, z: 1 }
    const kind = toss(from, aimFor(standing, from, true), true), rude = toss(from, aimFor(standing, from, false, Math.PI), false)
    for (const flight of [kind, rude]) {
      assert.ok(flight.time >= 0.4 && flight.time <= 0.95, `${flight.time} s in the air`)
      const start = tossAt(flight, 0), end = tossAt(flight, flight.time)
      assert.ok(Math.hypot(start.x - from.x, start.y - from.y, start.z - from.z) < 1e-9)
      assert.ok(Math.hypot(end.x - flight.to.x, end.y - flight.to.y, end.z - flight.to.z) < 1e-9, 'it gets there')
      assert.ok(!tossAt(flight, flight.time - DT).landed && end.landed)
      for (let t = 0; t < flight.time; t += DT) {
        const now = tossAt(flight, t), next = tossAt(flight, t + DT)
        assert.ok(now.y > standing.y && now.y < 2.9, 'over the pavement and under the canopy')
        assert.ok(Math.hypot(next.x - now.x, next.y - now.y, next.z - now.z) < 0.5, 'you can follow it')
      }
      assert.ok(tossAt(flight, flight.time * 0.4).flat > 0.4, 'and see its face')
    }
    // In front of them, a little to their left, at the height of their own hand.
    assert.ok(Math.hypot(kind.to.x, kind.to.z) < 0.6 && kind.to.y === standing.y + standing.palm)
    assert.equal(tossAt(kind, kind.time).flat, 0, 'upright for a hand')
    const still = tossAt(rude, rude.time + 0.6)
    assert.deepEqual({ ...tossAt(rude, rude.time + 30) }, { ...still }, 'it stops')
    assert.ok(still.flat === 1 && still.y - standing.y < 0.05 && Math.hypot(still.x, still.z) < 3)
    assert.ok(still.z < 0, 'the way the car was going')
  }
})

test('a catch gets a look and a nod, a miss gets a shake of the head, and then they are done with you', () => {
  for (const time of [0.4, 0.95]) {
    const caught = t => answer({ smooth: true, time }, t), missed = t => answer({ smooth: false, time }, t)
    assert.equal(caught(0).up, 0)
    assert.ok(caught(time).up > 0.99 && caught(time).holds && !caught(time - DT).holds, 'the hand is out before it arrives, and full when it does')
    assert.ok(caught(time + 1).read > 0.99)
    let nodded = 0, shook = 0
    for (let t = 0; t < time + ANSWER; t += DT) {
      nodded = Math.max(nodded, caught(t).nod); shook = Math.max(shook, Math.abs(missed(t).shake))
      assert.equal(caught(t).shake, 0)
      assert.equal(missed(t).holds, false)
      for (const [now, next] of [[caught(t), caught(t + DT)], [missed(t), missed(t + DT)]]) for (const key of ['up', 'read', 'nod', 'shake']) assert.ok(Math.abs(next[key] - now[key]) < 0.16, `${key} jumps at ${t.toFixed(2)}`)
    }
    assert.ok(nodded > 0.25 && shook > 0.2)
    for (const end of [caught(time + ANSWER), missed(time + ANSWER)]) assert.ok(end.up === 0 && Math.abs(end.nod) < 1e-6 && Math.abs(end.shake) < 1e-6 && !end.holds, 'nothing left over')
  }
})

test('an arm goes up as you turn into the street, at the same speed on any screen', () => {
  const drive = hz => { let raise = 0; for (let i = 0; i < hz; i++) raise = hail(raise, 30, 1 / hz); return raise }
  assert.ok(drive(60) > 0.95)
  assert.ok(Math.abs(drive(60) - drive(120)) < 1e-9)
  assert.equal(hail(0, 60, DT), 0, 'not from the next neighborhood')
  assert.equal(hail(0, 5, DT), 0, 'not in your face')
  let raise = 1
  for (let i = 0; i < 90; i++) raise = hail(raise, 5, DT)
  assert.equal(raise, 0, 'and all the way down')
  assert.ok(Math.abs(wave(1, 0.25).sway - wave(1, 0.75).sway) > 0.6, 'a wave, not a raised hand')
})

async function body(look, lod) {
  const bytes = await readFile(new URL(`../assets/population/${look}-${lod}.glb`, import.meta.url)), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(parser => ({ name: 'test-texture', beforeRoot() { parser.loadTextureImage = () => Promise.resolve(new THREE.Texture()) } }))
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
}

test('all four really have a hand where the envelope is going, near and far, and get their arm back', async () => {
  for (const { id, look, outfit, posts: [{ palm }] } of crew) for (const lod of ['near', 'far']) {
    const style = residentStyle({ npcId: 'regular:' + id, outfit, appearanceId: look }), rig = createResidentRig(await body(look, lod), { id: look }, lod, style), { model } = rig
    rig.actions.get('idle').play(); rig.mixer.setTime(0.4)
    const pose = createReachPose(model), spot = name => model.getObjectByName(name).getWorldPosition(new THREE.Vector3())
    for (const yaw of [0, 2.1]) {
      model.position.set(3, 0.222, -7); model.rotation.y = yaw; model.updateMatrixWorld(true)
      const before = ['hand_r', 'foot_l', 'foot_r', 'pelvis'].map(spot), arm = model.getObjectByName('upperarm_l').quaternion.clone(), head = spot('head')
      const from = { x: 3 + Math.sin(yaw) * 5, y: 1.2, z: -7 + Math.cos(yaw) * 5 }, flight = toss(from, aimFor({ x: 3, y: 0.222, z: -7, palm }, from, true), true)
      pose.update(answer(flight, flight.time)); model.updateMatrixWorld(true)
      const hand = spot('hand_l'), gap = hand.distanceTo(new THREE.Vector3(flight.to.x, flight.to.y, flight.to.z))
      assert.ok(gap < 0.09, `${id} ${lod}: caught ${(gap * 100).toFixed(0)} cm from the hand`)
      assert.deepEqual(['hand_r', 'foot_l', 'foot_r', 'pelvis'].map(name => spot(name).toArray()), before.map(p => p.toArray()), 'only the left arm and the head')
      pose.restore()
      assert.deepEqual(model.getObjectByName('upperarm_l').quaternion.toArray(), arm.toArray())
      pose.update(wave(1, 0)); model.updateMatrixWorld(true)
      assert.ok(spot('hand_l').y > head.y + 0.05, `${id} ${lod} waves above the head`)
      pose.restore()
      // Reading it, it is up in front of them and clear of the chest.
      pose.update(answer(flight, flight.time + 1.2)); model.updateMatrixWorld(true)
      const held = spot('hand_l').sub(spot('spine_03')).applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw)
      assert.ok(held.z > 0.2 && Math.abs(held.x) < 0.3, `${id} ${lod}: holding it at ${held.toArray().map(n => n.toFixed(2))}`)
      pose.restore()
    }
  }
})

test('every hat fits the head it is on, moves with it, and costs next to nothing', async () => {
  const hatted = crew.filter(({ outfit }) => outfit.hat)
  assert.equal(hatted.length, 3)
  assert.equal(createHat({ kind: 'crown', y: 0, w: 0.1, d: 0.1 }), null)
  for (const { id, look, outfit } of hatted) for (const lod of ['near', 'far']) {
    const rig = createResidentRig(await body(look, lod), { id: look }, lod, residentStyle({ npcId: 'regular:' + id, outfit, appearanceId: look })), { model, hat } = rig
    model.updateMatrixWorld(true)
    assert.equal(hat.parent.name, 'head')
    assert.ok(hat.userData.triangles < 420 && hat.children.length === 1, `${id}: ${hat.userData.triangles}`)
    const crown = model.getObjectByName('head').getWorldPosition(new THREE.Vector3()), skull = new THREE.Box3(), v = new THREE.Vector3()
    model.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); if (v.y > crown.y + outfit.hat.y - 0.01 && Math.hypot(v.x - crown.x, v.z - crown.z) < 0.2) skull.expandByPoint(v) }
    })
    const brim = new THREE.Box3().setFromObject(hat, true)
    assert.ok(brim.max.y > skull.max.y - 0.005, `${id} ${lod}: hair through the top`)
    assert.ok(brim.min.x <= skull.min.x + 0.02 && brim.max.x >= skull.max.x - 0.02, `${id} ${lod}: too small`)
    assert.ok(brim.max.x - brim.min.x < 0.36, 'and not a sombrero')
    const level = hat.getWorldQuaternion(new THREE.Quaternion())
    model.getObjectByName('head').rotation.x += 0.4; model.updateMatrixWorld(true)
    assert.ok(hat.getWorldQuaternion(new THREE.Quaternion()).angleTo(level) > 0.3, 'it nods along')
    hat.dispose()
  }
  const envelope = createCharacterAccessory('envelope')
  assert.ok(envelope.userData.triangles <= 150, `${envelope.userData.triangles}`)
  assert.equal(envelope.children.length, 1)
})

/** The street, with nobody driving yet. */
function street() {
  const scene = new THREE.Scene(), root = new THREE.Group(), sounds = []
  scene.add(root)
  Object.assign(state, { mode: 'vehicle', interior: null, time: 0 })
  Object.assign(state.player, { x: 222.6, z: -250, y: 0 })
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }, materials = { opaque: new THREE.MeshBasicMaterial(), actor: new THREE.MeshBasicMaterial() }
  initRegulars({ scene, materials, atlas })
  let next = 'earl'
  initHandoffs({ scene, root, small: true, next: () => next })
  const off = bus.on('street-sfx', ({ id }) => sounds.push(id)), mesh = new THREE.Group()
  mesh.position.set(222.6, 0.05, -250); mesh.rotation.y = Math.PI
  Object.assign(mesh.userData, { width: 1.9, driverSeat: { x: 0.4, y: 1.15, z: 0.1 } })
  return {
    scene, sounds, ride: { mesh }, ped: regularSpot('earl').ped, stop: () => { if (typeof off === 'function') off() },
    after: id => { next = id },
    drive(seconds, mph) {
      for (let t = 0; t < seconds; t += DT) {
        mesh.position.z -= mph * MPH * DT
        Object.assign(state.player, { x: mesh.position.x, z: mesh.position.z })
        state.time += DT
        stepHandoffs(DT)
        updateRegulars(DT)
      }
    },
  }
}

test('Earl sees you coming, catches it, and thinks better of you for it', t => {
  const { ped, ride, sounds, drive, after, stop } = street()
  t.after(stop)
  const facing = ped.rotation.y
  drive(1.5, 20)
  assert.ok(handoffsSnapshot().waving && ped.userData.reach.hail === 1)
  assert.notEqual(ped.rotation.y, facing, 'he turns to look')
  while (ride.mesh.position.z > -293) drive(DT, 14)
  after('moss')
  handOver('earl', true, ride)
  assert.equal(sounds.length, 0)
  drive(0.3, 14)
  assert.deepEqual(sounds, ['envelope-throw'])
  drive(0.9, 14)
  assert.deepEqual(sounds, ['envelope-throw', 'envelope-catch'])
  assert.ok(ped.userData.reach.holds && ped.userData.carriedItem === 'envelope', 'it is in his hand now')
  assert.ok(!handoffsSnapshot().onTheGround)
  drive(ANSWER, 14)
  assert.equal(ped.userData.reach, null)
  assert.equal(ped.userData.carriedItem, null)
  assert.ok(regularMemory('earl').flags.includes('handoff-smooth'))
  assert.ok(!handoffsSnapshot().waving, 'the next one is round the corner')
})

test('too fast, and it stays on the sidewalk until you are well away', t => {
  const { ped, ride, sounds, drive, after, stop } = street()
  t.after(stop)
  while (ride.mesh.position.z > -293) drive(DT, 30)
  after('moss')
  handOver('earl', false, ride)
  drive(1.8, 30)
  assert.deepEqual(sounds, ['envelope-throw', 'envelope-drop'])
  assert.ok(ped.userData.carriedItem !== 'envelope' && !ped.userData.reach?.holds)
  drive(1.2, 5)
  const { at } = handoffsSnapshot()
  assert.ok(at.y < 0.3 && Math.hypot(at.x - ped.position.x, at.z - ped.position.z) < 3.2, 'at his feet, more or less')
  assert.ok(regularMemory('earl').flags.includes('handoff-rushed'))
  drive(3, 5)
  assert.ok(handoffsSnapshot().onTheGround)
  drive(6, 40)
  assert.ok(!handoffsSnapshot().onTheGround, 'somebody has picked it up by the time you come back')
})

test('a stop with nobody at it, a restart and a missing car are all fine', t => {
  const { ped, ride, drive, stop } = street()
  t.after(stop)
  handOver(undefined, true, ride)
  handOver('nobody', true, ride)
  handOver('earl', true, null)
  drive(0.5, 10)
  assert.ok(!handoffsSnapshot().thrown)
  handOver('earl', true, ride)
  drive(1.2, 0)
  bus.emit('start')
  assert.equal(ped.userData.reach?.holds ?? false, false)
  assert.deepEqual([handoffsSnapshot().thrown, handoffsSnapshot().onTheGround], [false, false])
})
