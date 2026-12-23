import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { makeVehicle, animateVehicle } = await import('../gen/vehicles.js')
const { prepareHeroVehicle } = await import('../engine/hero-vehicle.js')
const vehicles = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
const material = new THREE.MeshStandardMaterial()
const car = (id, tiles = atlas) => makeVehicle(vehicles, id, 17, material, tiles, {})
const ray = (x, y, z, sign, length) =>
  new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, 0, sign), 0, length)

function checkGrip(mesh, seat) {
  // Index fingertip joints measured from the head anchor in the seated
  // drive clip. Both grips should meet the rim even in low-roof cars.
  const scale = Math.min(1, (seat.y - .04) / 1.209, (seat.roof - seat.y - .09) / .20)
  for (const [x, y, z] of [[.154, -.182, .435], [-.171, -.203, .444]]) {
    const grip = ray(seat.x + x * scale, seat.y + y * scale, seat.z + z * scale + .04, -1, .08)
    assert.ok(grip.intersectObject(mesh).length, mesh.name + ' grip at ' + x)
  }
}

test('both ends of the body have a lower apron and the near cockpit has a steering wheel', () => {
  for (const [id, archetype] of Object.entries(vehicles.archetypes)) {
    if (archetype.kind) continue
    const vehicle = car(id)
    const { length, width, driverSeat, vehicleLods } = vehicle.userData
    checkGrip(vehicle, driverSeat)
    for (const { geometry } of vehicleLods) {
      const mesh = new THREE.Mesh(geometry, material)
      for (const side of [-1, 1]) for (const x of [-.44, 0, .44]) {
        const probe = ray(x * width, driverSeat.belt - .51, side * (length / 2 + .4), -side, .45)
        assert.ok(probe.intersectObject(mesh).length, id + ' open lower end at ' + x)
      }
    }
    vehicle.geometry.dispose()
  }
})

test('the pickup bed meets the rear cab across the full width, including below the belt', () => {
  const vehicle = car('pickup')
  const { driverSeat, vehicleLods } = vehicle.userData
  for (const { geometry } of vehicleLods) {
    const mesh = new THREE.Mesh(geometry, material)
    for (const x of [-.8, -.42, 0, .42, .8]) for (const h of [-.085, -.045, 0, .04, .11, .19]) {
      const probe = ray(x, driverSeat.belt + h, driverSeat.cabRear - 1, 1, 1.15)
      assert.ok(probe.intersectObject(mesh).length, 'cab gap at ' + [x, h])
    }
  }
  vehicle.geometry.dispose()
})

test('the Grove GT shares one steering wheel in the near trim batch across reloads', async t => {
  t.mock.method(globalThis, 'fetch', async request => {
    const bytes = readFileSync(new URL(request.url ?? request))
    return { status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }
  })
  const tiles = { ...atlas }
  await prepareHeroVehicle(tiles)
  const count = model => {
    const totals = { draws: 0, triangles: 0 }
    model.traverse(part => {
      if (!part.isMesh) return
      totals.draws += Math.max(1, part.geometry.groups.length)
      totals.triangles += part.geometry.index.count / 3
    })
    return totals
  }
  const { high, low } = tiles.heroVehicle
  const near = count(high), far = count(low)
  for (let i = 0; i < 2; i++) {
    const vehicle = car('grand-tourer', tiles)
    const model = vehicle.userData.heroVehicle.lod.levels[0].object
    const measured = count(model)
    assert.equal(measured.draws, near.draws)
    assert.ok(measured.triangles > near.triangles && measured.triangles <= near.triangles + 144)
    assert.deepEqual(count(low), far)
    checkGrip(model.getObjectByName('grove-trim'), vehicle.userData.driverSeat)
    vehicle.geometry.dispose()
  }
})

test('both wheel faces meet the tyre at a bevelled alloy rim and turn with the hub', () => {
  for (const [id, arch] of Object.entries(vehicles.archetypes)) {
    if (arch.kind || id === 'grand-tourer') continue
    const mesh = car(id)
    const rims = []
    for (const { start, end, pivot } of mesh.userData.wheels) {
      const { position: p, normal: n } = mesh.geometry.attributes
      const side = Math.sign(pivot.x)
      const hits = r => new THREE.Raycaster(
        new THREE.Vector3(pivot.x + side * .4, pivot.y * (1 + r), pivot.z),
        new THREE.Vector3(-side, 0, 0), 0, .35
      ).intersectObject(mesh).filter(h => h.face.a >= start && h.face.a < end)
      for (const r of [.62, .66, .7, .74, .76, .82]) assert.ok(hits(r).length, id + ' gap at ' + side + ' / ' + r)
      const lip = hits(.68)[0].face.a
      assert.ok((p.getX(lip) - pivot.x) * side >= arch.silhouette.wheelWidth * .49)
      assert.ok(n.getX(lip) * side > .35 && n.getX(lip) * side < .97, id + ' rim catches raking light')
      rims.push({ lip, pivot, height: p.getY(lip) - pivot.y })
    }
    animateVehicle(mesh, 1 / 60, mesh.userData.wheelRadius * Math.PI * 30, 0, false)
    for (const { lip, pivot, height } of rims) {
      const offset = mesh.geometry.attributes.position.getZ(lip) - pivot.z
      assert.ok(Math.abs(offset - height) < 1e-6, id + ' quarter turn')
    }
    mesh.geometry.dispose()
  }
})

test('paired rear lenses sit in a dark recess, only the two red rows react to braking', () => {
  for (const [id, arch] of Object.entries(vehicles.archetypes)) {
    if (arch.kind || id === 'grand-tourer') continue
    const mesh = car(id)
    const { length, width, driverSeat, lights } = mesh.userData
    const rows = []
    for (const side of [-1, 1]) for (const drop of [.055, .09, .125]) {
      const [hit] = ray(side * width * .34, driverSeat.belt - drop, -length / 2 - .3, 1, .4).intersectObject(mesh)
      assert.ok(hit, id + ' rear lamp housing')
      const i = hit.face.a
      assert.equal(lights.tail.some(range => range.start <= i && i < range.end), drop !== .09, id + ' row at ' + drop)
      rows.push(i)
    }
    const colors = brake => {
      animateVehicle(mesh, 1 / 60, 0, 0, brake)
      return rows.map(i => mesh.geometry.attributes.color.getX(i))
    }
    const coast = colors(false), stop = colors(true)
    for (let i = 0; i < rows.length; i++) {
      if (i % 3 === 1) assert.equal(stop[i], coast[i])
      else assert.ok(stop[i] > 2 * coast[i])
    }
    mesh.geometry.dispose()
  }
})

test('sport and track roofs reach the rear axle with the same seating and hood clearance', () => {
  for (const id of ['coupe-sport', 'track-coupe']) {
    const mesh = car(id)
    const { driverSeat: seat, wheels, length } = mesh.userData
    assert.ok(seat.roofFront - seat.roofRear > .9, id + ' long canopy')
    assert.ok(seat.cabRear < wheels[0].pivot.z, id + ' rear window meets deck over rear axle')
    assert.ok(Math.abs(seat.cabFront - seat.z - .95) < 1e-6, id + ' seat anchor')
    assert.ok(Math.abs(length / 2 - seat.cabFront - vehicles.archetypes[id].silhouette.hood.length) < 1e-6)
    mesh.geometry.dispose()
  }
})
