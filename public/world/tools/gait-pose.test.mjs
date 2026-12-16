import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { createFootJump, stepFootJump } from '../game/locomotion-core.js'
import { createJumpFrame, traversalPose } from '../engine/loft-poses-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { data } = await import('../engine/state.js')
const { createPlayerCharacter } = await import('../engine/player-character.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const { prepareHeroVehicle } = await import('../engine/hero-vehicle.js')
const json = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
data.looks = json('looks')

// Load the actual meshes, weights and animation channels in Node. Omit just
// the embedded texture references in memory so the loader needs no canvas.
async function localAsset(request) {
  const url = new URL(request.url ?? request)
  assert.equal(url.protocol, 'file:')
  const bytes = readFileSync(url)
  if (url.pathname.endsWith('.json')) return { ok: true, json: () => JSON.parse(bytes) }
  if (url.pathname.includes('/population/')) {
    const length = bytes.readUInt32LE(12)
    const header = JSON.parse(bytes.subarray(20, 20 + length))
    for (const mat of header.materials) delete mat.pbrMetallicRoughness.baseColorTexture
    bytes.fill(32, 20, 20 + length)
    bytes.write(JSON.stringify(header), 20)
  }
  return { status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }
}

async function actor(t, tier) {
  const group = new THREE.Group(), ped = new THREE.Group()
  group.add(ped)
  new THREE.Scene().add(group)
  const player = { group, ped, vehicle: null }
  const state = { mode: 'foot', time: 0, player: { x: 0, y: 0, z: 0, yaw: 0, speed: 0, stride: 0 } }
  const hero = await createPlayerCharacter(player, { tier, look: { cap: 'beanie' } })
  t.after(() => hero.dispose())
  function step(count = 1, reduced = false, camera = null) {
    for (let i = 0; i < count; i++) {
      state.time += 1 / 60
      state.player.stride += state.player.speed / 90
      hero.update(1 / 60, state, reduced, camera)
    }
    hero.model.updateMatrixWorld(true)
  }
  const joint = name => hero.model.getObjectByName(name).getWorldPosition(new THREE.Vector3())
  return { player, state, hero, step, joint }
}

for (const tier of ['medium', 'performance']) {
  test(tier + ' a wall pulling the lens into the body clears the view without stopping the gait', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { player, state, hero, step, joint } = await actor(t, tier)
    const camera = new THREE.PerspectiveCamera()
    const mount = new THREE.Group()
    mount.add(camera)
    mount.position.set(-18, 7, 91)
    Object.assign(state.player, { x: -18, y: 7, z: 91, speed: 3 })
    camera.position.set(0, 1.5, .51)
    step(20, false, camera)
    assert.ok(hero.model.visible)
    camera.position.z = .2
    step(1, false, camera)
    assert.equal(hero.model.visible, false)
    assert.equal(hero.stats.lensHidden, true)
    assert.equal(player.ped.visible, false)
    const foot = joint('foot_l')
    camera.position.z = .51
    step(10, false, camera)
    assert.equal(hero.model.visible, false, 'the easing boom stays inside the release margin')
    assert.ok(foot.distanceTo(joint('foot_l')) > .05)
    camera.position.z = .68
    step(1, false, camera)
    assert.ok(hero.model.visible)
    camera.position.set(0, 1.67, .15)
    step(1, true, camera)
    assert.equal(hero.model.visible, false)
    // Even with the animation paused, a camera change must restore the body.
    camera.position.set(0, 3, 0)
    hero.update(0, state, true, camera)
    assert.ok(hero.model.visible)
    camera.position.y = 1.5
    hero.update(0, state, true, camera)
    assert.equal(hero.model.visible, false)
    hero.update(0, state, true, new THREE.OrthographicCamera())
    assert.ok(hero.model.visible)
    step(1, true, camera)
    step()
    assert.ok(hero.model.visible, 'the optional camera leaves the character visible')
    player.vehicle = { mesh: new THREE.Group(), riderVisible: false }
    player.vehicle.mesh.position.copy(mount.position)
    state.mode = 'vehicle'
    step(1, true, camera)
    assert.ok(hero.model.visible, 'the driver remains visible')
  })

  test(tier + ' gait transfers weight opposite the stride, preserving foot positions and restoring held clips', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const full = await actor(t, tier), base = await actor(t, tier)
    let front = 0, back = 0
    for (const speed of [2.8, 4, 6]) {
      full.state.player.speed = base.state.player.speed = speed
      let change = 0
      for (let i = 0; i < 75; i++) {
        full.step()
        base.step(1, true)
        for (const bone of ['pelvis', 'foot_l', 'foot_r']) {
          assert.ok(full.joint(bone).distanceTo(base.joint(bone)) < 1e-6, bone)
        }
        const hand = full.joint('hand_l')
        change = Math.max(change, hand.distanceTo(base.joint('hand_l')))
        if (speed === 2.8) {
          const stride = full.joint('foot_l').z - full.joint('foot_r').z
          if (stride > .5) back = Math.min(back, hand.z - full.joint('hand_r').z)
          if (stride < -.5) front = Math.max(front, hand.z - full.joint('hand_r').z)
        }
      }
      assert.ok(change > .02 && change < .32, 'bounded counter-swing at ' + speed)
    }
    assert.ok(back < -.26 && front > .26)
    full.hero.playInteraction()
    base.hero.playInteraction()
    full.step(10)
    base.step(10, true)
    assert.ok(full.joint('hand_l').distanceTo(base.joint('hand_l')) < 1e-5)
  })

  test(tier + ' jump keeps both ankles clear of the pavement through the whole landing crouch', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { state, step, joint, hero } = await actor(t, tier)
    const p = state.player
    for (const reduced of [false, true]) {
      p.traversal = createFootJump()
      let landings = 0
      for (let i = 0; i < 60; i++) {
        p.y = stepFootJump(p.traversal, p.y, { jump: true, jumpPressed: i === 0, floor: 0 }, 1 / 60)
        step(1, reduced)
        if (hero.stats.animation === 'land') {
          landings++
          for (const ankle of ['foot_l', 'foot_r']) {
            const height = joint(ankle).y
            assert.ok(height >= .059 && height <= .085, ankle + ' at ' + height)
          }
        }
      }
      assert.ok(landings >= 10)
      assert.equal(hero.stats.animation, 'idle')
    }
  })

  test(tier + ' driver fits the generated cabs at entry, while seated and on a banked turn', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { player, state, hero, step, joint } = await actor(t, tier)
    const vehicles = json('vehicles')
    const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })
    for (const [id, arch] of Object.entries(vehicles.archetypes)) {
      if (arch.riderVisible) continue
      const car = makeVehicle(vehicles, id, 17, mat, atlas, {})
      const seat = car.userData.driverSeat
      player.vehicle = { mesh: car, riderVisible: false }
      state.mode = 'vehicle'
      for (const frames of [1, 10, 12, 35]) {
        step(frames)
        const box = new THREE.Box3().setFromObject(hero.model, true)
        assert.ok(box.min.y > 0 && box.max.y < seat.roof - .085, id + ' shoe and hat clearance')
        assert.ok(box.min.z > seat.cabRear && box.max.z < seat.cabFront, id + ' stays in the cab')
      }
      assert.equal(hero.stats.animation, 'drive')
      assert.ok(hero.model.visible)
      const head = joint('head')
      for (const view of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]) {
        const ray = new THREE.Raycaster(head.clone().addScaledVector(view, 8), view.negate(), 0, 8)
        assert.equal(ray.intersectObject(car, false).length, 0, id + ' clear view of the driver')
      }
      car.position.set(21, 4, -17)
      car.rotation.set(.05, 2.9, -.08, 'YXZ')
      step()
      assert.ok(car.worldToLocal(joint('head')).distanceTo(seat) < .012, id + ' local seat')
      player.vehicle = null
      state.mode = 'foot'
      step(32)
      assert.equal(hero.stats.animation, 'idle')
      car.geometry.dispose()
    }
    mat.dispose()
  })
}

test('Grove GT windshield and side windows show the driver, retaining lamp and mirror opacity', async t => {
  t.mock.method(globalThis, 'fetch', localAsset)
  const atlas = {}
  await prepareHeroVehicle(atlas)
  for (const model of Object.values(atlas.heroVehicle)) {
    let glass
    model.traverse(part => { if (part.material?.name === 'grove-glass') glass = part })
    assert.ok(glass.material.transparent && glass.material.vertexColors && glass.material.forceSinglePass)
    const { position, color } = glass.geometry.attributes
    const head = new THREE.Vector3(.4, 1.065, -.16)
    model.updateMatrixWorld(true)
    for (const view of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]) {
      const ray = new THREE.Raycaster(head.clone().addScaledVector(view, 8), view.negate(), 0, 8)
      const hits = ray.intersectObject(model)
      assert.ok(hits.length > 0 && hits.every(hit => hit.object === glass && color.getW(hit.face.a) < .6))
    }
    for (let i = 0; i < position.count; i++) {
      const pane = Math.abs(position.getX(i)) < .9 && position.getY(i) > .85
      assert.ok(pane ? color.getW(i) > .1 && color.getW(i) < .6 : color.getW(i) === 1)
    }
  }
})

test('jump follows the leading knee, opens both arms, then absorbs the landing within the movement timer', () => {
  for (const hz of [30, 60, 120]) for (const phase of [0, .5]) {
    const frame = createJumpFrame(), move = createFootJump()
    frame.phase = phase
    frame.speed = 6
    let y = 0, peak = 0, firstDrop = null, maxDrop = 0, lastPose = null
    for (let i = 0; i < hz; i++) {
      y = stepFootJump(move, y, { jump: true, jumpPressed: i === 0, floor: 0 }, 1 / hz)
      const pose = traversalPose(move, y, frame)
      if (pose) assert.equal(pose, frame.pose)
      if (y > peak) {
        peak = y
        if (y > 1.1) {
          const lead = phase === 0 ? 0 : 1
          assert.ok(pose.feet[lead][1] > pose.feet[1 - lead][1] + .1)
          assert.ok(pose.hands[1 - lead][2] > pose.hands[lead][2])
          assert.ok(pose.hands[0][0] + pose.hands[1][0] > 1)
        }
      }
      if (move.grounded && pose) {
        firstDrop ??= pose.drop
        maxDrop = Math.max(maxDrop, pose.drop)
        assert.equal(pose.feet[0][1] + pose.feet[1][1], 0)
      }
      lastPose = pose
    }
    assert.ok(peak > 1.15 && maxDrop > firstDrop && maxDrop <= .24)
    assert.equal(lastPose, null)
  }
})
