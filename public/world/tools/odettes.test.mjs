import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

// The generators share their seeded RNG with the browser state module.
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { makeBuilderSet, meshesFrom } = await import('../gen/builder.js')
const { buildRoadGraph, buildRoadGeometry } = await import('../gen/roads.js')
const { layoutAllLots } = await import('../gen/blocks.js')
const { SHOP_FRONTS } = await import('../gen/shop-rooms.js')
const { buildShopRow, dayThings, nightThings } = await import('../gen/odettes.js')
const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { cutPower, feedDistrict, powerAt, restorePower } = await import('../engine/city-power.js')

const load = key => JSON.parse(readFileSync(new URL(`../data/${key}.json`, import.meta.url)))
const world = load('world'), blocks = load('blocks'), props = load('props')
const landmark = world.landmarks.find(({ id }) => id === 'odettes')
const { rows, yard, works, trees, lamps } = landmark.frontage
const BEDFORD = world.roadGraph.localStreets.find(({ name }) => name === 'BEDFORD STREET')
const CURB = BEDFORD.from.z - BEDFORD.width / 2, WALK = CURB - BEDFORD.sidewalkWidth
const BODY = 0.45

const atlasFor = () => ({ uv: () => [0, 0, 1, 1], uvAt: (_, x, y) => [x, y], lightSources: [], signSources: [], signLabels: {} })
const materials = Object.fromEntries(['opaque', 'emissive', 'alpha'].map(key => [key, new THREE.MeshBasicMaterial()]))
function draw(paint) {
  const atlas = atlasFor(), set = makeBuilderSet(blocks.vertexLighting, atlas)
  const solids = paint(set, atlas)
  return { atlas, set, solids, group: meshesFrom(set, materials, 'odettes') }
}
const block = draw((set, atlas) => buildShopRow(set, atlas, props, landmark))
const day = draw((set, atlas) => dayThings(set, atlas, landmark.frontage))
const night = draw((set, atlas) => nightThings(set, atlas, landmark.frontage))
const solid = block.solids.filter(({ type }) => type !== 'ramp')

const graph = buildRoadGraph(world)
const streets = draw((set, atlas) => buildRoadGeometry(set, atlas, graph, world, world.districts.find(({ id }) => id === landmark.district)))
const collision = new CollisionWorld()
collision.addAll([...streets.solids, ...block.solids])

const ray = (from, to, far = Infinity) => {
  const origin = new THREE.Vector3(...from), aim = new THREE.Vector3(...to).sub(origin)
  return new THREE.Raycaster(origin, aim.normalize(), 0, far)
}
/** What a ray stops at. Glass and shadows are in the see-through batch. */
const stops = (group, from, to, far) => ray(from, to, far).intersectObject(group).find(hit => hit.object.material !== materials.alpha)
const reach = c => c.type === 'circle' ? [c.r, c.r] : [c.hx, c.hz]
const covers = (c, x, z, slack = 0) => { const [hx, hz] = reach(c); return Math.abs(x - c.x) <= hx + slack && Math.abs(z - c.z) <= hz + slack }
const triangles = function* (builder) {
  for (let t = 0; t < builder.idx.length; t += 3) yield [0, 1, 2].map(i => { const v = builder.idx[t + i] * 3; return builder.pos.slice(v, v + 3) })
}

test('nothing solid stands on a street, on its sidewalk or in the walking line', () => {
  assert.ok(solid.length > 15)
  for (const c of solid) {
    const [hx, hz] = reach(c)
    for (const s of graph.segments) {
      const half = s.halfWidth + (s.sidewalkWidth ?? world.roadGraph.sidewalkWidth)
      const [along, off, ex, ez, lo, hi] = s.horizontal
        ? [c.x, Math.abs(c.z - s.az), hx, hz, Math.min(s.ax, s.bx), Math.max(s.ax, s.bx)]
        : [c.z, Math.abs(c.x - s.ax), hz, hx, Math.min(s.az, s.bz), Math.max(s.az, s.bz)]
      if (along + ex > lo && along - ex < hi) assert.ok(off - ez >= half - 1e-6, `${c.tag} at ${c.x}, ${c.z} is on ${s.name || s.a + '>' + s.b}`)
    }
  }
  // Both lanes of the walk, end to end, then the length of it with a friend beside you.
  for (const z of [WALK + 0.5, 96.2, CURB - 0.5]) {
    const end = moveCircle(collision, -92, z, 66, 0, BODY)
    assert.equal(end.hit, false, `walking along z ${z}`)
  }
})

test('the measured walk in front of B-Side and across to the block stays clear', () => {
  const walk = [[-60, 111.4], [-60, 107.6], [-30, 107.6], [-30, 96.4], [-92, 96.2], [-92, 107.6], [-92.8, 150]]
  for (let i = 1; i < walk.length; i++) {
    const [x, z] = walk[i - 1], [tx, tz] = walk[i]
    assert.equal(moveCircle(collision, x, z, tx - x, tz - z, BODY).hit, false, `${x},${z} to ${tx},${tz}`)
  }
})

test('you can walk up to every shop door, the window, the yard chairs and the side door', () => {
  for (const row of rows) {
    const front = SHOP_FRONTS[row.shops[0]], face = row.z + row.depth / 2
    for (const o of front.openings.filter(({ door, hatch }) => door || hatch)) {
      const x = row.x + o.x
      assert.equal(moveCircle(collision, x, 96, 0, face + (o.hatch ? 1.05 : 0.6) - 96, BODY).hit, false, `${row.shops[0]} at x ${x}`)
    }
  }
  const inYard = [[[-47.7, 96.2], [-47.7, 88.9]], [[-47.7, 88.9], [-52.4, 88.9]], [[-52.4, 88.9], [-52.4, 82.2]], [[-52.4, 82.2], [-53.7, 82.2]], [[-30.6, 96.4], [-30.6, 92]]]
  for (const [[x, z], [tx, tz]] of inYard) assert.equal(moveCircle(collision, x, z, tx - x, tz - z, BODY).hit, false, `${x},${z} to ${tx},${tz}`)
})

test('every shop window and work bay looks into a real, closed room', () => {
  const look = (x, y, w, h, face) => {
    let deep = 0, looks = 0
    for (let i = 1; i < 8; i++) for (let j = 1; j < 6; j++) {
      const at = [x + (i / 8 - 0.5) * w, y + (j / 6 - 0.5) * h, face - 0.12]
      const hit = stops(block.group, at, [at[0], at[1], at[2] - 1], 14)
      assert.ok(hit && hit.distance < 5.4, `the room behind x ${at[0].toFixed(2)} has no back wall`)
      looks++
      if (hit.distance > 1.5) deep++
    }
    return deep / looks
  }
  for (const row of rows) for (const o of SHOP_FRONTS[row.shops[0]].openings.filter(({ shop }) => shop)) {
    assert.ok(look(row.x + o.x, o.y, o.w - 0.3, o.h - 0.3, row.z + row.depth / 2) > 0.25, `${row.shops[0]} window at ${o.x} is a shallow display`)
  }
  const bay = works.w / 4
  for (let i = 0; i < 3; i++) assert.ok(look(works.x - works.w / 2 + (i + 0.5) * bay, 2.2, bay - 2, 2, works.z + works.d / 2) > 0.25, `work bay ${i}`)
})

test('the block closes every gap and carries nothing above its own roofline', () => {
  // From the yard, the only way back past the luncheonette used to be a slot between two walls.
  const deli = rows.at(-1), back = deli.z - deli.depth / 2, east = deli.x + deli.bayWidth / 2, west = works.x - works.w / 2
  assert.ok(west > east && works.z + works.d / 2 > back)
  for (const x of [east + 0.3, (east + west) / 2, west - 0.3]) {
    assert.equal(moveCircle(collision, x, 81.2, 0, -6, 0.3).z > back, true, `you can slip through at x ${x}`)
    for (const y of [0.5, 1.6, 2.3]) {
      const seen = stops(block.group, [x, y, 82], [x, y, 70], 12)
      assert.ok(seen && seen.point.z > back - 0.01, `you can see through at x ${x}, y ${y}`)
    }
  }
  // Lamps belong to the wall they light.
  const face = works.z + works.d / 2
  for (const builder of [block.set.detail, block.set.emissive]) for (const points of triangles(builder)) {
    const near = points.every(([x, y, z]) => Math.abs(x - works.x) < works.w / 2 && z > face - 1 && z < face + 2 && y > 5)
    if (near) assert.ok(Math.max(...points.map(p => p[1])) < works.h - 0.2, `a lamp at ${points[0].map(n => n.toFixed(1))} stands over the roof edge`)
  }
})

test('the trash cans are cans, from above as well', () => {
  for (const bin of yard.bins) for (const i of [-1, 0, 1]) {
    for (const [dx, dz] of [[0, 0], [0.12, 0], [0, -0.12]]) {
      const hit = stops(block.group, [bin.x + i * 0.62 + dx, 4, bin.z + dz], [bin.x + i * 0.62 + dx, 0, bin.z + dz])
      assert.ok(hit.point.y > 0.4, `can ${i} at ${bin.x} is open to the pavement (y ${hit.point.y.toFixed(2)})`)
    }
    // Leaning over it, you see the far side of the inside, not straight through it.
    const inside = stops(block.group, [bin.x + i * 0.62, 1.5, bin.z + 0.9], [bin.x + i * 0.62, 0.8, bin.z - 0.1])
    assert.ok(Math.hypot(inside.point.x - bin.x - i * 0.62, inside.point.z - bin.z) < 0.3)
  }
})

test('the sidewalk has a face wherever a curb cut ends it', () => {
  for (const street of world.roadGraph.localStreets) for (const cut of street.curbCuts || []) {
    const local = draw((set, atlas) => buildRoadGeometry(set, atlas, graph, world))
    const edge = street.from.z + cut.side * street.width / 2
    for (const [x, inward] of [[cut.from, -1], [cut.to, 1]]) for (const across of [0.05, 1.5, 2.9]) {
      const z = edge + cut.side * across, mid = (cut.from + cut.to) / 2
      const hit = stops(local.group, [mid, 0.12, z], [mid + inward, 0.12, z], 40)
      assert.ok(hit && Math.abs(hit.point.x - x) < 0.02, `${street.name}: open end at x ${x}, ${across} m in from the curb`)
    }
  }
})

test('umbrellas, chairs and night bags all sit on something that is solid at any hour', () => {
  assert.equal(day.solids, undefined)
  assert.equal(night.solids, undefined)
  for (const [when, { set }] of Object.entries({ day, night })) {
    assert.equal(set.detail.triangleCount + set.emissive.triangleCount + set.alpha.triangleCount, 0, `${when} dressing is one batch`)
    let low = 0
    for (const points of triangles(set.opaque)) {
      for (const [x, y, z] of points) {
        assert.ok(y > 0.02, `${when} dressing is underground at ${x}, ${z}`)
        if (y > 2.1) continue
        low++
        assert.ok(solid.some(c => covers(c, x, z, 0.13)), `${when} dressing at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)} is on nothing solid`)
      }
    }
    assert.ok(low > 500)
  }
  // Up is up: the canvas clears a tall walker, and the shop's own canvas belongs to the camera.
  for (const t of yard.tables.filter(({ umbrella }) => umbrella)) {
    const c = solid.find(({ x, z }) => x === t.x && z === t.z)
    assert.equal(c.overhangs[0].tag, 'awning')
    const under = ray([t.x + 0.7, 1, t.z + 0.4], [t.x + 0.7, 9, t.z + 0.4]).intersectObject(day.group)[0]
    assert.ok(under.point.y > 2.2)
    assert.equal(ray([t.x + 0.7, 1.4, t.z + 0.4], [t.x + 0.7, 9, t.z + 0.4]).intersectObject(night.group).length, 0)
  }
})

test('every light on the block answers to the district grid', t => {
  t.after(restorePower)
  const district = world.districts.find(({ id }) => id === landmark.district)
  assert.ok(block.atlas.lightSources.length >= 4)
  assert.equal(block.atlas.signSources.length, 0, 'signs have their own sheet')
  cutPower(block.group, materials.emissive, [{ ...district, x: 220, z: 300 }])
  for (const light of block.atlas.lightSources) {
    assert.ok(light.power > 0 && light.type)
    assert.equal(powerAt(light.x, light.z), 0, `the lamp at ${light.x}, ${light.z} is on its own supply`)
  }
  assert.ok(feedDistrict(district.id, true))
  for (const light of block.atlas.lightSources) assert.equal(powerAt(light.x, light.z), 1)
})

test('the block takes one lot, and every other lot and street stays where it was', () => {
  const plain = structuredClone(world)
  plain.landmarks = plain.landmarks.filter(({ id }) => id !== landmark.id)
  delete plain.roadGraph.localStreets.find(({ name }) => name === BEDFORD.name).curbCuts
  const before = [...layoutAllLots(blocks, buildRoadGraph(plain), plain).values()].flat()
  const now = [...layoutAllLots(blocks, graph, world).values()].flat()
  assert.deepEqual(now, before)
  assert.equal(landmark.keepout, undefined)
  assert.deepEqual(landmark.replaces, ['strip-24'])
  const buildings = solid.filter(({ tag, hx }) => tag !== 'gate' && hx > 3)
  for (const lot of now) {
    const c = Math.abs(Math.cos(lot.ry)), s = Math.abs(Math.sin(lot.ry))
    const hx = (lot.w * c + lot.d * s) / 2, hz = (lot.w * s + lot.d * c) / 2
    const met = buildings.some(b => Math.abs(b.x - lot.x) < b.hx + hx - 0.01 && Math.abs(b.z - lot.z) < b.hz + hz - 0.01)
    assert.equal(met, landmark.replaces.includes(lot.id), `${lot.id} and the block`)
  }
})

test('the whole block, dressed, stays inside its share of a phone frame', () => {
  const permanent = block.set.triangleCount, near = block.set.detail.triangleCount
  for (const [when, { set }] of Object.entries({ day, night })) assert.ok(set.triangleCount < 9000, `${when}: ${set.triangleCount}`)
  assert.ok(permanent < 30000, `permanent: ${permanent}`)
  assert.ok(near / permanent > 0.4, 'small stock stops drawing when you are too far off to tell')
  assert.ok(trees.length + lamps.length < 8)
})
