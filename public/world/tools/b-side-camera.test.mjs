import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.window = { devicePixelRatio: 1 }
globalThis.matchMedia = () => ({ matches: false })

const { state, data } = await import('../engine/state.js')
const { buildInterior } = await import('../gen/interiors.js')
const { sheet } = await import('../gen/b-side-print.js')
const { cam, initCamera, setCameraMode, updateCamera, alignShopView, movementBasis } = await import('../engine/camera.js')
const { resolveCircle, slideCircle } = await import('../engine/physics.js')
for (const key of ['world', 'blocks', 'crate', 'missions']) {
  data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}
const shop = data.world.interiors.find(room => room.id === 'b-side')
const { group, collision } = buildInterior(shop, null, null, null, data.blocks.vertexLighting)
const counter = data.missions.missions.find(m => m.id === 'crate-dig').objectives[0].points[0]
const shelf = shop.spots.find(s => s.id === 'own')
const radius = .45

function face(x, z, yaw, aspect) {
  assert.equal(resolveCircle(collision, x, z, radius).hit, false, 'walkable approach')
  state.mode = 'foot'
  state.interior = shop
  const p = Object.assign(state.player, { x, z, y: 0, yaw, speed: 0 })
  initCamera(aspect)
  setCameraMode('chase')
  cam.target.set(x, data.world.camera.footFocusHeight, z)
  for (let tick = 0; tick < 90; tick++) updateCamera(1 / 60, p, { x: 0, z: 0 }, aspect, collision)
  cam.camera.updateMatrixWorld()
}

// A point can be on screen but hidden behind a pendant light. Cast against
// the actual room including its fixtures, ignoring the decorative light rays.
function visible(point, sleeve) {
  const ndc = point.clone().project(cam.camera)
  if (Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) >= 1) return false
  const lens = cam.camera.position
  const ray = new THREE.Raycaster(lens, point.clone().sub(lens).normalize(), .01, lens.distanceTo(point) + .02)
  const [hit] = ray.intersectObject(group.getObjectByName('b-side:shop'))
  if (!hit) return !sleeve
  if (hit.point.distanceTo(point) > .02) return false
  if (!sleeve) return true
  const { u0, v0, u1, v1 } = sheet.uv(sleeve)
  return hit.uv.x >= u0 && hit.uv.x <= u1 && hit.uv.y >= v0 && hit.uv.y <= v1
}

for (const [width, height] of [[375, 507], [1280, 720], [390, 844]]) {
  test(`B-Side shelf stays visible from the end of the bin through the LOOK prompt at ${width}×${height}`, () => {
    const own = data.crate.records.flatMap((record, i) => record.own ? ['sleeve' + i] : [])
    const perRow = Math.ceil(own.length / 2)
    for (const x of [4.4, 4.9, shelf.x, 6.4]) {
      assert.ok(Math.abs(x - shelf.x) <= shelf.radius)
      face(x, shelf.z, Math.PI / 2, width / height)
      for (const [row, y] of [2.02, 1.5].entries()) {
        let count = 0
        for (let i = 0; i < perRow; i++) {
          const z = shelf.z + (i - (perRow - 1) / 2) * .52
          if (visible(new THREE.Vector3(shop.bounds.maxX - .05, y, z), own[row * perRow + i])) count++
        }
        // In tall full screen the outside edges can leave frame at arm's length.
        assert.ok(count >= (width / height < .5 ? perRow - 2 : perRow), `x=${x} y=${y} shows ${count}/${perRow} sleeves`)
      }
    }
  })

  test(`the approach to Bea keeps her and the decks in view at ${width}×${height}`, () => {
    for (const z of [-3.3, -3.8, counter.room.z]) {
      assert.ok(Math.abs(z - counter.room.z) <= counter.room.radius)
      face(counter.room.x, z, Math.PI, width / height)
      assert.ok(visible(new THREE.Vector3(counter.who.x, 1.6, counter.who.z)), 'Bea')
      for (const x of [-3.27, -2.23]) assert.ok(visible(new THREE.Vector3(x, 1.21, -5.42)), 'deck')
    }
  })
}

test('both aisles are reachable but the bins, counter and store walls stay solid', () => {
  const walk = (x, z, dx, dz) => slideCircle(collision, x, z, dx, dz, radius)
  assert.ok(!walk(0, shop.spawn.z, shelf.x, 0).hit)
  assert.ok(!walk(shelf.x, shop.spawn.z, 0, shelf.z - shop.spawn.z).hit)
  assert.ok(!walk(0, shop.spawn.z, 0, counter.room.z - shop.spawn.z).hit)
  assert.ok(!walk(0, counter.room.z, counter.room.x, 0).hit)
  for (const sign of [-1, 1]) {
    assert.ok(Math.abs(walk(0, 0, sign * 6, 0).x) < 2)
    assert.ok(Math.abs(walk(0, shop.spawn.z, sign * 9, 0).x) < shop.bounds.maxX)
    assert.ok(Math.abs(walk(0, 0, 0, sign * 10).z) < shop.bounds.maxZ)
  }
  assert.ok(walk(counter.room.x, counter.room.z, 0, -3).z > -5)
})

test('B-Side keeps the touch exit all the way to the front glass during Crate Dig', async () => {
  const { frontDoor } = await import('../game/room-core.js')
  const { contextAction } = await import('../game/player.js')
  const { touchActions } = await import('../game/touch-controls-core.js')
  const door = { ...frontDoor(shop, data.missions.missions.find(m => m.id === 'crate-dig')), kind: 'interior-exit' }
  state.mode = 'foot'
  state.interior = shop
  for (const x of [0, -.7, .7]) {
    const wall = slideCircle(collision, x, shop.spawn.z, 0, 4, radius)
    assert.ok(wall.hit && Math.round(shop.bounds.maxZ - wall.z) === 1)
    for (const z of [shop.spawn.z, wall.z - .3, wall.z]) {
      Object.assign(state.player, { x, z })
      const action = contextAction([], [door])
      assert.equal(action.kind, 'interior-exit', `front door at x=${x}, z=${z}`)
      assert.ok(touchActions({ foot: true, interaction: action.kind !== 'none' }).action)
    }
  }
  Object.assign(state.player, { x: 0, z: 1 })
  assert.equal(contextAction([], [door]).kind, 'none', 'no exit in the middle of the aisle')
})

test('a forward press at either B-Side entrance follows the aisle immediately, even mid-orbit', () => {
  for (const entrance of [shop.spawn, shop.doors[0].in]) {
    for (const aspect of [375 / 507, 1280 / 720]) {
      state.interior = null
      state.mode = 'foot'
      const p = Object.assign(state.player, { x: -60, z: 112, y: 0, yaw: 0, speed: 0 })
      initCamera(aspect)
      setCameraMode('chase')
      cam.currentYaw = 0
      cam.desiredYaw = Math.PI / 2
      cam.orbitHold = 1
      cam.target.set(p.x, 1.45, p.z)
      state.interior = shop
      Object.assign(p, entrance)
      alignShopView()
      assert.equal(cam.target.x, p.x)
      assert.equal(cam.target.z, p.z)
      for (let i = 0; i < 10; i++) {
        updateCamera(0.1, p, { x: 0, z: 0 }, aspect, collision)
        const { fx, fz } = movementBasis()
        assert.ok(Math.abs(fx) < .01 && fz * Math.cos(entrance.yaw) > .99, JSON.stringify({ i, fx, fz }))
        assert.ok(Math.abs(cam.target.x - p.x) < .01, 'the follow spring stays in the aisle')
        p.speed = 2
        p.z += .2 * fz
      }
    }
  }
})

for (const [width, height] of [[375, 507], [1280, 720]]) {
  test(`the yard entrance frames Raf and looks down the aisle at ${width}×${height}`, () => {
    const aspect = width / height
    const yard = shop.doors.find(door => door.id === 'yard').in
    state.mode = 'foot'
    state.interior = shop
    const p = Object.assign(state.player, { x: yard.x, z: yard.z, y: 0, yaw: yard.yaw, speed: 0 })
    initCamera(aspect)
    setCameraMode('chase')
    alignShopView()
    const angles = []
    for (let tick = 0; tick < 120; tick++) {
      if (tick >= 60) {
        p.speed = 2
        p.z += p.speed / 60
      }
      updateCamera(1 / 60, p, { x: 0, z: p.speed }, aspect, collision)
      const direction = cam.camera.getWorldDirection(new THREE.Vector3())
      angles.push(THREE.MathUtils.radToDeg(Math.asin(-direction.y)))
      assert.ok(cam.camera.position.z > shop.bounds.minZ + .31, 'the lens stays inside the back wall')
      const head = new THREE.Vector3(p.x, 1.76, p.z).project(cam.camera)
      assert.ok(Math.max(Math.abs(head.x), Math.abs(head.y), Math.abs(head.z)) < 1, 'Raf stays in frame')
    }
    assert.ok(angles.every(angle => angle >= 0 && angle < 30),
      `downward pitch at entry ${angles[0]}°, settled ${angles[59]}°, worst ${Math.max(...angles)}°`)
  })
}
