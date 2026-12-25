import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { createRenderPoses } from '../engine/render-poses.js'
import { createFootJump, stepFootJump } from '../game/locomotion-core.js'
import { createJumpFrame, traversalPose } from '../engine/loft-poses-core.js'
import { surfaceHeight } from '../engine/ground-support.js'
import { LOFT } from '../game/loft-layout-core.js'
import { stairStride } from '../game/traversal-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { data } = await import('../engine/state.js')
const { createPlayerCharacter } = await import('../engine/player-character.js')
const { loadPopulationTemplate } = await import('../engine/population.js')
const { createResidentRig, disposeResidentRig } = await import('../engine/near-characters.js')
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

function soleClearance(hero) {
  const mesh = hero.model.getObjectByName('player_body_clothing')
  const vertices = mesh.geometry.attributes.position
  const shoes = []
  for (let i = 0; i < vertices.count; i++) if (vertices.getY(i) < -.85) shoes.push(i)
  const point = new THREE.Vector3()
  return stairs => {
    let low = Infinity
    for (const index of shoes) {
      mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld)
      low = Math.min(low, point.y - (stairs ? surfaceHeight(stairs, point.x, point.z) : 0))
    }
    return low
  }
}

for (const tier of ['medium', 'performance']) {
  test(tier + ' boarding from the side keeps the skater over the trucks without sitting down', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { player, state, hero, step, joint } = await actor(t, tier)
    state.player.x = 1
    step(10)
    state.mode = 'vehicle'
    state.player.x = 0
    player.vehicle = { kind: 'skateboard', riderVisible: true, mesh: new THREE.Group() }
    player.group.position.y = .105
    for (let i = 0; i < 36; i++) {
      step()
      assert.ok(Math.abs(joint('pelvis').x - hero.model.position.x) < .07, 'hips moved toward a car seat')
      assert.ok(joint('pelvis').y > .8, 'rider sat down on the way to the board')
      if (i < 20) continue
      for (const name of ['foot_l', 'foot_r']) {
        const ankle = joint(name)
        assert.ok(Math.abs(ankle.x) < .04 && Math.abs(Math.abs(ankle.z) - .225) < .03)
      }
    }
  })

  test(tier + ' feet stay on the deck through interpolation and restore', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { player, state, hero, step, joint } = await actor(t, tier)
    const mesh = new THREE.Group()
    mesh.userData.archetype = 'skateboard'
    const scene = player.group.parent
    scene.add(mesh)
    player.group.name = 'player'
    player.vehicle = { kind: 'skateboard', riderVisible: true, mesh }
    state.mode = 'vehicle'
    player.group.position.y = .105
    step(30)
    const poses = createRenderPoses()
    poses.capture(scene)
    mesh.position.x = player.group.position.x = .16
    poses.apply(.25)
    step()
    function check(x) {
      assert.equal(mesh.position.x, x)
      for (const foot of ['foot_l', 'foot_r']) {
        const point = mesh.worldToLocal(joint(foot))
        assert.ok(Math.abs(point.x) < .04, 'foot offset: ' + point.x)
      }
    }
    check(.04)
    poses.restore()
    hero.restoreBoardContact()
    check(.16)
  })

  test(tier + ' a quick remount follows the rendered deck even between physics frames', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { player, state, hero, step, joint } = await actor(t, tier)
    const mesh = new THREE.Group()
    const board = { kind: 'skateboard', riderVisible: true, mesh }
    state.mode = 'vehicle'
    player.vehicle = board
    player.group.position.y = .105
    step(30)
    state.mode = 'foot'
    player.vehicle = null
    state.player.x = -1.6
    step(2)
    // A quick reversal can put the root within 12 cm while still stepping.
    assert.ok(Math.abs(hero.model.position.x) < .12)
    state.mode = 'vehicle'
    player.vehicle = board
    state.player.x = 0
    step()
    assert.equal(hero.stats.boardMounted, false)
    step(20)
    assert.equal(hero.stats.boardMounted, true)
    // The interpolated rider proxy can still carry a lateral offset from
    // the previous frame. The ground contact belongs to the deck.
    player.group.position.x = -.194
    step()
    for (const foot of ['foot_l', 'foot_r']) {
      const point = mesh.worldToLocal(joint(foot))
      assert.ok(Math.abs(point.x) < .04 && Math.abs(Math.abs(point.z) - .225) < .03)
    }
  })

  test(tier + ' street gait makes sole contact at a walk, run and in between', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { state, hero, step } = await actor(t, tier)
    const measure = soleClearance(hero)
    for (const speed of [0, .5, 1.85, 2.8, 3.2, 3.5, 4, 5, 6]) {
      state.player.speed = speed
      let contact = Infinity
      for (let i = 0; i < 60; i++) {
        step()
        const low = measure()
        if (speed <= 2.8) assert.ok(low < .04, 'both soles airborne at a walk')
        contact = Math.min(contact, low)
      }
      assert.ok(Math.abs(contact) < .025, `sole at ${contact} m during ${speed} m/s stride`)
    }
  })

  test(tier + ' a running shoe bears weight in one spot before pushing off on each side', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { state, hero, step, joint } = await actor(t, tier)
    const measure = soleClearance(hero)
    for (const speed of [4, 5, 6]) {
      state.player.speed = speed
      // Follow the moving actor, so the measurement catches shoes sliding
      // over the pavement even if they reach the right height.
      const contacts = { l: 0, r: 0 }
      let planted, spot, frames = 0, air = 0
      for (let i = 0; i < 120; i++) {
        state.player.z += speed / 60
        step()
        const height = measure()
        assert.ok(height > -.02, `sole under the pavement at ${speed} m/s`)
        if (height > .05) air++
        if (height > .015) { planted = null; continue }
        const side = joint('foot_l').y < joint('foot_r').y ? 'l' : 'r'
        const toe = joint('ball_' + side)
        if (planted !== side || spot.distanceTo(toe) > .025) {
          planted = side
          spot = toe
          frames = 0
        }
        if (++frames === 4) contacts[side]++
      }
      assert.ok(contacts.l >= 2 && contacts.r >= 2, `${speed} m/s sustained contacts ${JSON.stringify(contacts)}`)
      assert.ok(air > 8, 'the flight phase stays in the stride')
    }
  })

  test(tier + ' running arms pump fore and aft without swinging wide of the shoulders', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { state, step, joint } = await actor(t, tier)
    for (const speed of [4, 6]) {
      state.player.speed = speed
      let width = 0, reach = 0
      for (let i = 0; i < 60; i++) {
        step()
        const left = joint('hand_l'), right = joint('hand_r')
        width = Math.max(width, left.x, -right.x)
        reach = Math.max(reach, Math.abs(left.z - right.z))
      }
      assert.ok(width < .38, `wrist ${width} m off centre at ${speed} m/s`)
      assert.ok(reach > .45, 'the arms still drive the stride')
    }
  })

  test(tier + ' planted soles stay on the treads through turns, landings and diagonal travel', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { state, hero, step, joint } = await actor(t, tier)
    const p = state.player
    const measure = soleClearance(hero)
    const { hx, hz, steps, y } = LOFT.surfaces.find(f => f.id === 'stairs')
    const stoop = json('blocks').archetypes.brownstone.stoop
    for (const c of [
      { x: 0, z: 0, w: hx * 2, d: hz * 2, steps, h: y, ry: 0 },
      { x: 0, z: 0, w: stoop.width, d: stoop.depth, steps: stoop.steps, h: 1.1, ry: Math.PI / 2 },
    ]) for (const turn of [0, Math.PI / 4, Math.PI, -3 * Math.PI / 4, Math.PI / 2]) {
      const sin = Math.sin(c.ry), cos = Math.cos(c.ry)
      const downhill = Math.cos(turn) < 0
      p.yaw = Math.PI - c.ry + turn
      p.speed = 2
      p.traversal = createFootJump()
      step(30)
      for (let i = 0; i < 24; i++) {
        const along = turn === Math.PI / 2 ? 2.1 : downhill ? 3.96 - i / 12 : 2.04 + i / 12
        const depth = (along / c.steps - .5) * c.d
        p.x = depth * sin
        p.z = -depth * cos
        p.y = surfaceHeight(c, p.x, p.z)
        p.traversal.stair = stairStride(c, p)
        p.traversal.squash = Math.max(0, 1 - i / 6)
        step(1, tier === 'performance')
        const ankle = joint(Math.floor(along) % 2 ? 'foot_r' : 'foot_l')
        if (turn !== Math.PI / 2) {
          assert.ok(Math.abs(ankle.y - .1 - p.y) < .01)
          assert.ok(Math.abs(ankle.x * sin - ankle.z * cos + .065 * Math.cos(turn) -
            ((Math.floor(along) + .5) / c.steps - .5) * c.d) < .005, 'support foot slid across a tread')
        }
        // A correct ankle position can still leave the toe inside a riser.
        const clearance = measure(c)
        assert.ok(clearance > -.02 && clearance < .025, `sole clearance ${clearance} at yaw ${p.yaw}`)
      }
    }
  })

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

  test(tier + ' a jump keeps the elbows soft and the palms follow the forearms through takeoff and landing', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    for (const [speed, approach, reduced] of [[0, 39], [4, 20, true], [4, 28], [6, 20], [6, 39]]) {
      const { state, step, joint, hero } = await actor(t, tier)
      const p = state.player
      p.speed = speed
      step(approach, reduced)
      p.traversal = createFootJump()
      const previous = {}
      for (let i = 0; i < 54; i++) {
        p.y = stepFootJump(p.traversal, p.y, { jump: true, jumpPressed: !i, floor: 0 }, 1 / 60)
        step(1, reduced)
        for (const side of ['l', 'r']) {
          const [shoulder, elbow, wrist, knuckle] = ['upperarm', 'lowerarm', 'hand', 'middle_01']
            .map(name => joint(name + '_' + side).sub(hero.model.position))
          const forearm = wrist.clone().sub(elbow)
          const palm = knuckle.sub(wrist)
          const label = `${side} at frame ${i}, speed ${speed}`
          assert.ok(palm.angleTo(forearm) < .65, `bent wrist ${label}`)
          if (i >= 9 && i <= 35) {
            const bend = forearm.angleTo(elbow.clone().sub(shoulder))
            assert.ok(bend > .4 && bend < 2.25, `elbow bend ${bend} ${label}`)
          }
          if (previous[side]) {
            assert.ok(elbow.distanceTo(previous[side].elbow) < .16, `elbow snapped ${label}`)
            assert.ok(wrist.distanceTo(previous[side].wrist) < .16, `hand snapped ${label}`)
            assert.ok(palm.angleTo(previous[side].palm) < .85, `palm flipped ${label}`)
          }
          previous[side] = { elbow, palm, wrist }
        }
      }
    }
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

test('taking a stopped cab keeps one driver, makes hand contact, recovers and releases the rig', async t => {
  t.mock.method(globalThis, 'fetch', localAsset)
  const { prepareDriver, beginDriverHandoff } = await import('../engine/driver-handoff.js')
  const { CollisionWorld } = await import('../engine/physics.js')
  const { state } = await import('../engine/state.js')
  const { initPlayer, player, enterVehicle, exitVehicle, updatePlayer, teleportPlayer } = await import('../game/player.js')
  const { initTraffic, updateTraffic, trafficSnapshot } = await import('../game/traffic.js')
  const { buildRoadGraph } = await import('../gen/roads.js')
  for (const name of ['world', 'blocks', 'npcs', 'vehicles', 'traffic']) data[name] = json(name)
  const scene = new THREE.Scene(), collision = new CollisionWorld()
  const materials = { actor: new THREE.MeshStandardMaterial() }
  const atlas = { uv: () => ({ u0: 0, u1: 1, v0: 0, v1: 1 }), uvAt: (_, u, v) => [u, v] }
  Object.assign(state, { mode: 'foot', time: 0, paused: false, seed: 'FIXED' })
  initPlayer(scene, materials, atlas)
  const hero = await createPlayerCharacter(player, { tier: 'performance' })
  const vehicles = []
  initTraffic({ scene, materials, atlas, graph: buildRoadGraph(data.world), vehicles, collision })
  const ride = vehicles.find(v => v.id === 'traffic-0')
  t.after(() => {
    hero.dispose()
    scene.traverse(o => o.geometry?.dispose())
    materials.actor.dispose()
  })
  const approach = () => teleportPlayer(ride.x + Math.cos(ride.yaw) * 2.5, ride.z - Math.sin(ride.yaw) * 2.5, ride.yaw - Math.PI / 2)
  approach()
  hero.update(1 / 60, state)
  const residents = scene.children.length
  const { driverSeat: seat } = ride.mesh.userData
  const joint = (model, name) => model.getObjectByName(name).getWorldPosition(new THREE.Vector3())
  const start = (vehicle = ride, world = collision) => beginDriverHandoff(vehicle, state.player, world, state.time)
  const loading = prepareDriver(ride)
  assert.equal(start(), null, 'a late template never blocks entry')
  await loading
  for (const changes of [{ traffic: false }, { occupied: true }, { automatic: true }, { speed: 2 }]) {
    assert.equal(start({ ...ride, ...changes }), null)
  }
  const wall = new CollisionWorld()
  wall.add({ type: 'circle', x: ride.x + Math.cos(ride.yaw) * 1.6, z: ride.z - Math.sin(ride.yaw) * 1.6, r: .3 })
  assert.equal(start(ride, wall), null, 'no pulling the driver into a wall')
  const { driverDoor } = ride.mesh.userData
  const post = new CollisionWorld()
  const tip = ride.mesh.localToWorld(new THREE.Vector3(driverDoor.pivot.x + 1.1, 0, driverDoor.pivot.z - .12))
  post.add({ type: 'circle', x: tip.x, z: tip.z, r: .05 })
  assert.equal(start(ride, post), null, 'a bollard in the door swing blocks the handoff')
  const parked = new THREE.Object3D()
  parked.userData = { width: 1.8, length: 4.4 }
  parked.position.set(state.player.x, 0, state.player.z)
  scene.add(parked)
  assert.equal(start(), null, 'adjacent parked car blocks the exit')
  parked.removeFromParent()
  const interrupted = start()
  assert.ok(interrupted)
  scene.add(parked)
  assert.equal(interrupted.update(state.time + .1), false, 'moving traffic can interrupt the reach')
  interrupted.dispose()
  parked.removeFromParent()
  const handoff = start()
  assert.ok(handoff)
  assert.ok(enterVehicle(ride, handoff))
  assert.equal(state.mode, 'vehicle')
  updateTraffic(1 / 60)
  assert.equal(trafficSnapshot().cars.find(c => c.id === ride.id).claimed, true)
  assert.equal(scene.children.length, residents + 1)
  let draws = 0, triangles = 0, released = 0
  handoff.model.traverse(mesh => {
    if (!mesh.isMesh) return
    draws++
    triangles += mesh.geometry.index.count / 3
    mesh.material.addEventListener('dispose', () => released++)
  })
  assert.ok(draws <= 4 && triangles < 6500)
  let contact = 0, low = Infinity, stood = false, jogged = false
  const controls = { throttle: 1, brake: 0, move: { x: 0, y: 1 } }
  const startPose = ride.mesh.position.clone()
  for (let i = 1; i <= 312; i++) {
    state.time = i / 60
    const elapsed = state.time - handoff.controlsAt
    updatePlayer(1 / 60, controls, collision, 0)
    hero.update(1 / 60, state)
    if (!player.handoff) break
    const head = joint(handoff.model, 'head')
    if (i === 1) {
      const initial = ride.mesh.worldToLocal(head.clone())
      assert.ok(initial.distanceTo(new THREE.Vector3(seat.x, seat.y, seat.z)) < .01)
    }
    if (i === 60) assert.ok(ride.speed > 0, 'a held throttle starts the cab within a second')
    if (elapsed < -.16) {
      assert.ok(ride.mesh.position.distanceTo(startPose) < .01)
      const arm = joint(handoff.model, 'lowerarm_l').lerp(joint(handoff.model, 'upperarm_l'), .68)
      if (joint(hero.model, 'hand_l').distanceTo(arm) < .08) contact++
    }
    if (elapsed > .3) assert.equal(hero.stats.animation, 'drive')
    if (elapsed > -.58 && elapsed < -.08) assert.ok(driverDoor.angle > 1.35)
    if (elapsed > .15) assert.equal(driverDoor.angle, 0)
    // Both actors lift their shoes as each ankle crosses the metal sill.
    if (elapsed > -.6 && elapsed < 0) {
      const crossing = elapsed < -.3 ? handoff.model : hero.model
      for (const foot of ['foot_l', 'foot_r']) {
        const ankle = ride.mesh.worldToLocal(joint(crossing, foot))
        if (Math.abs(ankle.x - ride.mesh.userData.width / 2) < .08) assert.ok(ankle.y > .34)
      }
    }
    low = Math.min(low, head.y)
    if (elapsed > .74 && head.y > 1.3) stood = true
    if (elapsed > 2 && head.distanceTo(startPose) > 8) jogged = true
  }
  assert.ok(contact >= 3 && low < .3 && stood && jogged, JSON.stringify({ contact, low, stood, jogged }))
  assert.ok(ride.speed > 2)
  assert.equal(player.handoff, null)
  assert.equal(scene.children.length, residents)
  assert.equal(released, draws)
  assert.ok(exitVehicle(collision))
  assert.equal(ride.traffic, false)
  // Exit, fast travel and a reduced-motion change must each clean up mid-reach.
  for (const interrupt of ['exit', 'warp', 'reduced']) {
    approach()
    const copy = { ...ride, traffic: true }
    const active = start(copy)
    assert.ok(active && enterVehicle(copy, active))
    state.time = active.controlsAt - .55
    hero.update(1 / 60, state)
    const before = active.model.position.clone()
    assert.ok(driverDoor.angle > 1.35)
    hero.update(0, state)
    assert.ok(active.model.position.equals(before), 'paused rig stays in place')
    if (interrupt === 'exit') exitVehicle(collision)
    if (interrupt === 'warp') teleportPlayer(1, 1)
    if (interrupt === 'reduced') hero.update(1 / 60, state, true)
    assert.equal(driverDoor.angle, 0)
    assert.equal(player.handoff, null)
    assert.equal(scene.children.length, residents)
    if (player.vehicle) exitVehicle(collision)
    hero.update(1 / 60, state)
  }
})

test('an exit roll braces on the pavement, tucks and plants both shoes on recovery', async t => {
  t.mock.method(globalThis, 'fetch', localAsset)
  const { hero, state, step, joint } = await actor(t, 'performance')
  step(6)
  const move = state.player.traversal = { roll: .45, phase: 'ground', grounded: true }
  let hand = Infinity, low = Infinity, inverted = false
  for (let i = 0; i <= 27; i++) {
    move.roll = (27 - i) / 60
    step()
    hand = Math.min(hand, joint('hand_l').y)
    low = Math.min(low, joint('head').y)
    if (joint('head').y < joint('foot_l').y) inverted = true
    assert.ok(joint('pelvis').y > .13 && joint('foot_l').y > .025 && joint('foot_r').y > .025)
  }
  assert.ok(hand > .035 && hand < .23 && low > .12 && inverted)
  assert.ok(joint('head').y > 1.5 && joint('foot_r').y < .13)
  move.roll = .225
  step(1, true)
  assert.equal(Math.abs(hero.model.rotation.x), 0)
  assert.ok(joint('head').y > 1.1 && joint('foot_r').y < .13)
})

test('the sports polo covers both shoulders and the waistband through the walk', async t => {
  t.mock.method(globalThis, 'fetch', localAsset)
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -.32, 1).normalize())
  // The baked shirt is one contiguous vertex run in each pinned GLB, even
  // though it shares the body material with the underlying skin and trousers.
  for (const [lod, start, end] of [['far', 678, 935], ['near', 1689, 2713]]) {
    const rig = createResidentRig(await loadPopulationTemplate('malik', lod), { id: 'malik' }, lod)
    t.after(() => disposeResidentRig(rig))
    const body = rig.model.getObjectByName('malik_body_clothing')
    const walk = rig.actions.get('walk').play()
    for (const phase of [0, .5]) {
      rig.mixer.setTime(walk.getClip().duration * phase)
      rig.model.updateMatrixWorld(true)
      body.computeBoundingSphere()
      for (const [x, y] of [[-.21, 1.43], [.21, 1.43], [-.09, .96]]) {
        ray.ray.origin.set(x, y + .32, -1)
        const [hit] = ray.intersectObject(body, false)
        assert.ok(hit && hit.face.a >= start && hit.face.a < end, `${lod} shirt pierced at ${x}, ${y} on step ${phase}`)
      }
    }
  }
})

test('club guests lift their hands on the beat without stretching, sliding or accumulating drift', async t => {
  t.mock.method(globalThis, 'fetch', localAsset)
  const { createClubPose } = await import('../engine/club-pose.js')
  for (const lod of ['near', 'far']) {
    const rig = createResidentRig(await loadPopulationTemplate('malik', lod), { id: 'malik' }, lod)
    t.after(() => disposeResidentRig(rig))
    rig.model.rotation.y = 1.8
    rig.actions.get('idle').play()
    rig.mixer.update(.3)
    const pose = createClubPose(rig.model)
    const joint = name => rig.model.getObjectByName(name).getWorldPosition(new THREE.Vector3())
    const idle = joint('hand_l'), foot = joint('foot_l')
    const forearm = idle.distanceTo(joint('lowerarm_l'))
    for (let i = 0; i < 20; i++) {
      pose.update({ index: 2, role: 'dance', energy: 1, cheer: true, step: i * .314 })
      const wrist = joint('hand_l')
      assert.ok(wrist.y > joint('head').y, lod + ' hand clears head')
      assert.ok(foot.distanceTo(joint('foot_l')) < 1e-5)
      assert.ok(Math.abs(wrist.distanceTo(joint('lowerarm_l')) - forearm) < .001)
      pose.restore()
      assert.ok(idle.distanceTo(joint('hand_l')) < 1e-5)
    }
  }
})

async function parkedPassenger(t) {
  t.mock.method(globalThis, 'fetch', localAsset)
  const { beginDropOff, preparePassenger, updatePassenger } = await import('../game/passenger.js')
  const { makePed } = await import('../gen/peds.js')
  const { CollisionWorld } = await import('../engine/physics.js')
  const atlas = { uv: () => ({ u0: 0, u1: 1, v0: 0, v1: 1 }), uvAt: (_, u, v) => [u, v] }
  const scene = new THREE.Scene(), collision = new CollisionWorld()
  const material = new THREE.MeshStandardMaterial()
  const mesh = makeVehicle(json('vehicles'), 'compact', 'escort', material, atlas, {})
  const person = makePed(json('npcs'), 'suit', 'escort-passenger', material, atlas, {})
  const ride = { mesh, speed: 0 }, deps = { scene, vehicles: [ride], collision }
  mesh.position.set(-450, 0, -190)
  mesh.rotation.y = 2.9
  scene.add(mesh, person)
  await preparePassenger(person)
  updatePassenger(person, { escortBoarded: true, escortCar: { id: mesh.id } }, ride, deps)
  const exit = beginDropOff(person, ride, deps)
  t.after(() => { exit.dispose(); material.dispose(); mesh.geometry.dispose() })
  return { scene, mesh, person, ride, exit }
}

test('the Slow Jam engineer steps over the sill, stands up and walks away in the same outfit', async t => {
  const { scene, mesh, person, exit } = await parkedPassenger(t)
  const engineer = json('missions').missions.find(m => m.id === 'blackout').objectives
    .flatMap(o => o.points || []).find(p => p.who?.id === 'engineer').who
  assert.equal(person.userData.appearanceId, engineer.look)
  assert.deepEqual(person.userData.outfit, engineer.outfit)
  let crossing = 0, stood = false, draws = 0
  const { width, driverSeat } = mesh.userData
  for (let i = 0; i < 180; i++) {
    assert.ok(exit.update(1 / 60))
    const model = scene.getObjectByName('leaving-engineer')
    if (!model) continue
    const local = name => mesh.worldToLocal(model.getObjectByName(name).getWorldPosition(new THREE.Vector3()))
    const head = local('head')
    if (i >= 48 && i < 70) {
      const { pivot, angle, span } = mesh.userData.passengerDoor
      const x = head.x - pivot.x, z = head.z - pivot.z
      const d = THREE.MathUtils.clamp(-x * Math.sin(angle) - z * Math.cos(angle), 0, span)
      const room = Math.hypot(x + d * Math.sin(angle), z + d * Math.cos(angle))
      assert.ok(room > .32, 'the door swings clear of the engineer')
    }
    if (head.x > -width * .45) assert.ok(head.y < driverSeat.roof - .075, 'head stays under roof')
    for (const side of ['l', 'r']) {
      const foot = local('foot_' + side)
      if (Math.abs(foot.x + width / 2) < .075) {
        crossing++
        assert.ok(foot.y > .32, 'shoe clears the sill')
      }
    }
    if (head.x < -width / 2 - .3 && head.y > 1.35) stood = true
    if (i === 179) {
      assert.ok(Math.hypot(head.x, head.z) > 3)
      model.traverse(o => { if (o.isMesh) draws++ })
    }
  }
  assert.ok(crossing >= 2 && stood && draws > 0 && draws <= 4)
})

test('accelerating while the engineer is still inside defers the step to the next stop', async t => {
  const { scene, mesh, ride, exit } = await parkedPassenger(t)
  for (let i = 0; i < 16; i++) exit.update(1 / 60)
  ride.speed = 3
  for (let i = 0; i < 10; i++) exit.update(1 / 60)
  assert.ok(mesh.getObjectByName('escort-passenger'))
  assert.equal(mesh.userData.passengerDoor.angle, 0)
  assert.equal(scene.getObjectByName('leaving-engineer'), undefined)
  ride.speed = 0
  for (let i = 0; i < 80; i++) exit.update(1 / 60)
  assert.ok(scene.getObjectByName('leaving-engineer'))
  assert.equal(mesh.getObjectByName('escort-passenger'), undefined)
})

for (const tier of ['performance', 'medium']) {
  test(tier + ' changing from tee to open work coat adds sleeve and back volume on the same skin', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { hero, step } = await actor(t, tier)
    const mesh = hero.model.getObjectByName('player_body_clothing')
    const tee = mesh.geometry
    step(10)
    hero.setLook({ top: 'chore-navy' })
    const coat = mesh.geometry
    hero.setLook({ top: 'polo' })
    const polo = mesh.geometry
    assert.equal(coat.index.count, tee.index.count)
    assert.ok(coat.index.count < polo.index.count, 'polo collar still poking out')
    assert.equal(coat.attributes.skinWeight, tee.attributes.skinWeight)
    assert.equal(coat.attributes.uv, tee.attributes.uv)
    const { position, color } = tee.attributes
    let sleeve = 0, back = 0, shadow = 0
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i)
      const offset = coat.attributes.position.getZ(i) - z
      if (x > .53 && x < .7 && Math.abs(offset) > .003) sleeve++
      if (x < .18 && y > .12 && y < .56 && z < -.06) {
        if (offset < -.004) back++
        if (color.getX(i) < .93) shadow++
      }
      if (x > .82 || y > .78 || y < -.76) {
        assert.ok(Math.abs(offset) < 1e-6)
        assert.equal(color.getX(i), 1)
      }
    }
    assert.ok(sleeve > 12, 'jacket painted directly onto bare arms')
    assert.ok(back > 12 && shadow > 5, 'no outer layer or folds on the back')
    hero.setLook({ top: 'tee' })
    assert.equal(mesh.geometry, tee, 'mirror reused the wrong silhouette')
  })

  test(tier + ' resting stance shifts a little above the hips and respects reduced motion', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { step, joint } = await actor(t, tier)
    step(15)
    const range = reduced => {
      const values = []
      for (let i = 0; i < 60; i++) {
        step(6, reduced)
        values.push(joint('head').x)
      }
      return Math.max(...values) - Math.min(...values)
    }
    const sway = range(false)
    assert.ok(sway > .012 && sway < .04, 'head travelled ' + sway)
    assert.ok(range(true) < .002)
  })
}

for (const tier of ['medium', 'performance']) {
  test(tier + ' carving keeps both shoes planted as the hips bank and the eyes follow the line', async t => {
    t.mock.method(globalThis, 'fetch', localAsset)
    const { player, state, hero, step, joint } = await actor(t, tier)
    const mesh = new THREE.Group()
    player.vehicle = { kind: 'skateboard', riderVisible: true, mesh }
    player.group.position.y = .105
    state.mode = 'vehicle'
    state.player.speed = 9
    const local = name => mesh.worldToLocal(joint(name))
    const orientation = name => mesh.quaternion.clone().invert().multiply(hero.model.getObjectByName(name).getWorldQuaternion(new THREE.Quaternion()))
    step(36)
    for (const lead of [1, -1]) {
      player.skate = { switch: lead < 0 }
      function frame(yaw, carve, pitch = 0, push = 0) {
        state.player.yaw = yaw
        const heading = yaw + (lead < 0 ? Math.PI : 0)
        mesh.rotation.set(pitch, heading, .32 * carve, 'YXZ')
        player.group.rotation.set(0, heading, carve, 'YXZ')
        player.skatePose = { carve, pitch, push }
        step()
      }
      frame(0, 0)
      step(15)
      const straight = ['foot_l', 'foot_r'].map(name => ({ name, at: local(name), rotation: orientation(name) }))
      // A shoe extends farther in front of the ankle than behind it.
      assert.ok(straight.every(foot => foot.at.x < -.03 && foot.at.x > -.08))
      const look = () => new THREE.Vector3(0, 0, 1).applyQuaternion(orientation('head'))
      assert.ok(look().z * lead > .85, 'look over the leading shoulder')
      const eyes = []
      let yaw = 1.7
      for (const carve of [-.26, .26]) {
        for (let i = 0; i < 45; i++) {
          yaw += .05 * Math.sign(-carve) * lead
          frame(yaw, carve, -.10)
          for (const { name, at, rotation } of straight) {
            assert.ok(at.distanceTo(local(name)) < .006, name + ' drifted off its truck')
            assert.ok(rotation.angleTo(orientation(name)) < .01, name + ' rolled through the grip')
          }
        }
        assert.ok(local('pelvis').x * Math.sign(-carve) > .10, 'weight moves inside the turn')
        const flex = ['l', 'r'].map(side => {
          const elbow = local('lowerarm_' + side)
          return local('hand_' + side).sub(elbow).angleTo(elbow.sub(local('upperarm_' + side)))
        })
        assert.ok(flex.every(angle => angle > .34 && angle < 1.2), 'arms should stay loose')
        assert.ok(Math.abs(flex[0] - flex[1]) > .20, 'one forearm reaches, the other tucks')
        eyes.push(look().x)
      }
      assert.ok(eyes[0] > .10 && eyes[1] < -.10, 'eyes lead the carve in either stance')
      frame(yaw, .16, 0, 1)
      const planted = straight[lead > 0 ? 1 : 0]
      assert.ok(local(planted.name).distanceTo(planted.at) < .006, 'leading foot moves during push')
      assert.ok(Math.abs(local(straight[lead > 0 ? 0 : 1].name).x) > .17, 'trailing foot clears deck during push')
      frame(yaw, 0)
      const heading = look()
      player.skatePose = { crouch: .12 }
      step()
      assert.ok(look().angleTo(heading) < .3, 'head snapped on crouch')
      step(12)
      assert.ok(look().x > .98, 'turning overlay did not release for trick')
    }
  })
}
