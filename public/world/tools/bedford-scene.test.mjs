import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }

const { makeBuilderSet, meshesFrom } = await import('../gen/builder.js')
const { uvAt } = await import('../gen/atlas.js')
const { buildMusicVenue } = await import('../gen/brooklyn.js')
const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { cutPower, feedDistrict, powerAt, restorePower } = await import('../engine/city-power.js')
const load = key => JSON.parse(readFileSync(new URL(`../data/${key}.json`, import.meta.url)))
const world = load('world')
const venue = world.landmarks.find(({ id }) => id === 'record-store')
const { sale, dominoes } = venue.frontage.bedford
const shop = world.interiors.find(room => room.id === 'b-side')
const yard = shop.doors.find(door => door.id === 'yard').out
const { people } = load('regulars')
const post = id => people.find(person => person.id === id).posts[0]

function build(landmark) {
  const atlas = {
    // Reserve the right half of the test atlas for the B-Side sign.
    uv: name => ({ u0: name === 'sign-records' ? .5 : 0, u1: name === 'sign-records' ? 1 : .5, v0: 0, v1: 1 }), uvAt,
    lightSources: [], signSources: [], signLabels: { 'shop-0': 'SUNRISE DELI' },
  }
  const set = makeBuilderSet(load('blocks').vertexLighting, atlas)
  const props = buildMusicVenue(set, atlas, load('props'), landmark)
  const materials = Object.fromEntries(['opaque', 'emissive', 'alpha'].map(key => [key, new THREE.MeshBasicMaterial()]))
  const group = meshesFrom(set, materials, landmark.id)
  return { atlas, props, group, materials, triangles: set.triangleCount }
}

const { atlas, props, group, materials, triangles } = build(venue)
const collision = new CollisionWorld()
collision.addAll(props)

test('the back door and lit B-Side sign face the yard at the actual ENTER prompt', () => {
  const row = venue.frontage.rows.find(row => row.identity === 'records')
  const wall = row.z + row.depth / 2
  function see(from, dx, y) {
    const eye = new THREE.Vector3(from.x, 1.6, from.z)
    const aim = new THREE.Vector3(yard.x + dx, y, wall)
    const [hit] = new THREE.Raycaster(eye, aim.sub(eye).normalize()).intersectObject(group)
    assert.ok(hit?.point.z > wall + .02 && hit.point.z < wall + .3, 'doorway should stand clear of the brick')
    assert.ok(hit.face.normal.z > .99, 'faces the yard')
    return hit
  }
  for (const dx of [-.5, .5]) {
    for (const y of [.3, 1.15, 2.06]) assert.equal(see(yard, dx, y).object.material, materials.opaque)
  }
  assert.equal(see(yard, .16, 1.76).object.material, materials.emissive, 'window in the door')
  for (const from of [yard, post('otis')]) {
    const sign = see(from, 0, 2.65)
    assert.equal(sign.object.material, materials.emissive)
    assert.ok(sign.uv.x > .5, 'B-Side lettering')
  }
})

test('the east bay is the only Sunrise on Bedford, with room on the sidewalk to order after midnight', () => {
  const club = build(world.landmarks.find(({ id }) => id === 'club'))
  const signs = [...atlas.signSources, ...club.atlas.signSources].filter(({ text }) => text === 'SUNRISE DELI')
  assert.equal(signs.length, 1)
  const amina = post('amina')
  assert.ok(signs[0].x > venue.at.x && Math.hypot(signs[0].x - amina.x, signs[0].z - amina.z) < 2.5)
  for (const z of [amina.z - 1, amina.z, amina.z + 1]) {
    const p = resolveCircle(collision, amina.x, z, .45)
    assert.equal(p.hit, false)
    assert.equal(p.y, amina.y)
  }
  const neon = new THREE.Raycaster(new THREE.Vector3(-34.99, 2.04, 115), new THREE.Vector3(0, 0, 1), 0, 4)
  assert.ok(neon.intersectObject(group).some(hit => hit.object.material === materials.emissive))
})

test('both solid tables leave the shop entrances, neighbours and block party aisle open', () => {
  for (const [table, tag] of [[sale, 'stoop-sale'], [dominoes, 'domino-table']]) {
    assert.equal(resolveCircle(collision, table.x, table.z, .45).hit, true)
    const top = props.find(c => c.tag === tag).height
    const down = new THREE.Raycaster(new THREE.Vector3(table.x, 2, table.z), new THREE.Vector3(0, -1, 0))
    const hits = down.intersectObject(group)
    assert.ok(hits.some(hit => Math.abs(hit.point.y - top) < 1e-5), tag + ' collider meets its top')
    assert.ok(hits.some(hit => hit.point.y > top + .01), tag + ' has goods on display')
  }
  for (const who of ['otis', 'lorna', 'amina']) {
    const p = post(who)
    assert.equal(resolveCircle(collision, p.x, p.z, .45).hit, false, who)
  }
  const routes = [
    [-60, 103, shop.exit.x, shop.exit.z], [yard.x, yard.z, -59.6, 143],
    [-59.6, 143, -94, 143], [-94, 110.9, -79, 110.9], [-37, 109, -37, 116],
  ]
  for (const [x, z, tx, tz] of routes) {
    const end = moveCircle(collision, x, z, tx - x, tz - z, .45)
    assert.equal(end.hit, false, `${x},${z} to ${tx},${tz}`)
  }
})

test('the sale lamp, domino table, yard door and 24-hour window all answer to the district grid', t => {
  t.after(restorePower)
  const district = world.districts.find(({ id }) => id === venue.district)
  cutPower(group, materials.emissive, [{ ...district, x: 220, z: 300 }])
  const spots = [sale, dominoes, yard, post('amina')]
  for (const p of spots) {
    const source = atlas.lightSources.find(light => light.type === 'shop' && Math.hypot(light.x - p.x, light.z - p.z) < 2.5)
    assert.ok(source?.power > 0)
    assert.equal(powerAt(source.x, source.z), 0)
  }
  assert.ok(feedDistrict(district.id, true))
  for (const p of spots) assert.equal(powerAt(p.x, p.z), 1)
})

test('small goods share nearby detail batches and add no texture or sign nodes', () => {
  const plain = structuredClone(venue)
  delete plain.frontage.bedford
  for (const row of plain.frontage.rows) delete row.shops
  plain.frontage.paving.length = 1
  const before = build(plain)
  assert.equal(atlas.signSources.length, before.atlas.signSources.length)
  assert.equal(atlas.lightSources.length, before.atlas.lightSources.length + 3)
  assert.ok(triangles - before.triangles < 1400)
  for (const mesh of group.children) assert.ok(Object.values(materials).includes(mesh.material))
})
