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
const { SHEET_SIZE, buildSigns, cells, paintSheet, signGeometry } = await import('../gen/odettes-paint.js')
const { brush, brushWidth } = await import('../gen/brush.js')
const { residentStyle } = await import('../engine/resident-core.js')
const { appearanceForActor } = await import('../engine/population.js')
const { withinHours } = await import('../game/regulars-core.js')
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

/** A canvas that only remembers what was asked of it. */
function sketchpad() {
  const calls = [], own = {}
  const ctx = new Proxy(own, {
    get: (_, key) => key in own ? own[key] : (...args) => { calls.push([key, ...args]) },
    set: (_, key, value) => { own[key] = value; calls.push(['set', key, value]); return true },
  })
  return { calls, canvas: { width: 0, height: 0, getContext: () => ctx }, ctx }
}
const signs = signGeometry(landmark, blocks.vertexLighting)
const { position, uv } = signs.attributes
/** Each painted panel as its corners and the cell of the sheet it shows, in drawing order. */
const panels = Array.from({ length: position.count / 4 }, (_, q) => {
  const at = [0, 1, 2, 3].map(i => new THREE.Vector3().fromBufferAttribute(position, q * 4 + i))
  const px = [0, 1, 2, 3].map(i => [uv.getX(q * 4 + i) * SHEET_SIZE, (1 - uv.getY(q * 4 + i)) * SHEET_SIZE])
  const name = Object.keys(cells).find(key => { const [x, y, w, h] = cells[key]; return px.every(([u, v]) => u >= x && u <= x + w && v >= y && v <= y + h) })
  const normal = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])).normalize()
  return { name, at, normal, middle: at[0].clone().add(at[2]).multiplyScalar(0.5), index: q * 6 }
})
const drawn = when => { const [start, count] = signs.userData[when]; return panels.filter(({ index }) => index >= start && index < start + count).map(({ name }) => name) }

test('every sign has its own place on the one sheet, and nothing on it overlaps', () => {
  const boxes = Object.entries(cells)
  for (const [a, [x, y, w, h]] of boxes) {
    assert.ok(x >= 0 && y >= 0 && x + w <= SHEET_SIZE && y + h <= SHEET_SIZE, `${a} runs off the sheet`)
    for (const [b, [X, Y, W, H]] of boxes) if (a < b) assert.ok(x + w <= X || X + W <= x || y + h <= Y || Y + H <= y, `${a} and ${b} overlap`)
    assert.ok(panels.some(({ name }) => name === a), `${a} is painted and never hung`)
  }
  assert.ok(panels.every(({ name }) => name), 'every panel shows exactly one cell')
  assert.ok(signs.index.count / 3 < 80)
})

test('signs hang flat on something, face the street, and do not block it', () => {
  const van = landmark.frontage.yard.truck
  for (const { name, middle, normal, at } of panels) {
    if (name === 'truck') { assert.ok(Math.abs(middle.x - van.x) < 3 && Math.abs(middle.z - van.z) < 1.2); continue }
    const back = middle.clone().addScaledVector(normal, -0.6), front = middle.clone().addScaledVector(normal, 0.02)
    if (name === 'wall') assert.ok(normal.x > 0.99, 'the Regulars face the yard')
    else if (name === 'kitchen') assert.ok(normal.x > 0.99)
    else assert.ok(normal.z > 0.9, `${name} faces the street`)
    assert.ok(front.z < WALK, `${name} leans over the sidewalk`)
    if (name === 'open' || name.startsWith('gate')) continue
    const hit = stops(block.group, front.toArray(), back.toArray(), 0.3)
    assert.ok(hit, `${name} is hung on air`)
    for (const corner of at) {
      const seen = stops(block.group, corner.clone().lerp(middle, 0.04).addScaledVector(normal, 0.03).toArray(), corner.clone().lerp(middle, 0.04).addScaledVector(normal, -0.6).toArray(), 0.4)
      assert.ok(seen && seen.distance > 0.031, `a corner of ${name} is ${seen ? 'inside' : 'off'} its board`)
    }
  }
})

test('gates come down over every opening of the four shops that shut, and never over Odette', () => {
  for (const row of rows) {
    const shop = row.shops[0], face = row.z + row.depth / 2
    for (const o of SHOP_FRONTS[shop].openings) {
      const gate = panels.find(({ name, middle }) => name === 'gate-' + shop && Math.abs(middle.x - row.x - o.x) < 0.01)
      assert.equal(!!gate, shop !== 'luncheonette', `${shop} at ${o.x}`)
      if (!gate) continue
      const xs = gate.at.map(p => p.x), ys = gate.at.map(p => p.y)
      assert.ok(Math.max(...xs) - Math.min(...xs) > o.w - 0.01 && Math.max(...ys) - Math.min(...ys) > o.h - 0.01)
      assert.ok(gate.middle.z < face && gate.middle.z > face - 0.3)
    }
  }
  assert.ok(!drawn('day').some(name => name.startsWith('gate')))
  assert.ok(drawn('day').includes('truck') && !drawn('night').includes('truck'))
  for (const name of Object.keys(cells).filter(key => key !== 'truck')) assert.ok(drawn('night').includes(name), name)
})

test('Odette is in plain sight at her window, and the crossword has two chairs', () => {
  const { people } = load('regulars')
  const at = id => people.find(person => person.id === id).posts[0]
  const odette = at('odette'), deli = rows.at(-1), hatch = SHOP_FRONTS.luncheonette.openings.find(o => o.hatch)
  assert.deepEqual([odette.from, odette.to], [6, 24])
  assert.ok(Math.abs(odette.x - deli.x - hatch.x) < 0.1)
  // From the counter, from the curb and from across the street, day and night.
  for (const eye of [[odette.x, 1.6, 92.1], [odette.x + 1, 1.6, 95.5], [odette.x - 2, 1.7, 107]]) {
    for (const group of [block.group, day.group, night.group]) assert.equal(stops(group, eye, [odette.x, 1.55, odette.z + 0.2], Math.hypot(eye[0] - odette.x, eye[2] - odette.z) - 0.3), undefined, `from ${eye}`)
  }
  assert.ok(Math.hypot(0, 92.05 - odette.z) < load('regulars').talkRadius, 'close enough to talk over the counter')
  const table = yard.tables.find(({ things }) => things?.some(([, , what]) => what === 'crossword'))
  for (const [i, id] of ['dez', 'pearl'].entries()) {
    const post = at(id), [dx, dz, turn] = table.seats[i]
    assert.equal(post.pose, 'sit')
    assert.ok(post.from >= 6 && post.to <= 19 && post.fixed)
    // Seated, the hips are a quarter of a metre behind the feet and over the chair.
    const hips = [post.x - Math.sin(post.yaw) * 0.25, post.z - Math.cos(post.yaw) * 0.25]
    assert.ok(Math.hypot(hips[0] - table.x - dx, hips[1] - table.z - dz) < 0.05, id)
    assert.ok(Math.abs(Math.sin(post.yaw + turn)) < 0.01 && Math.cos(post.yaw + turn) > 0.99, `${id} sits the way the chair faces`)
  }
})

test('no two people on this street have the same face, in the city everybody visits', () => {
  const { people } = load('regulars'), { neighborhoodActivities, streetWalks } = load('npcs')
  const near = people.filter(({ posts }) => posts.some(({ x, z, room }) => !room && Math.abs(x + 58) < 45 && z > 80 && z < 150)).map(({ look }) => look)
  assert.ok(near.length >= 5)
  for (const id of ['yard-shift', 'bedford-bins']) {
    const index = streetWalks.findIndex(walk => walk.id === id), npcId = 'npc-' + (neighborhoodActivities.length + index), { look: appearanceId, outfit } = streetWalks[index]
    near.push(appearanceForActor({ userData: { npcId, appearanceId } }, 'port-vantage-v1', load('population')).id)
    assert.equal(residentStyle({ npcId, appearanceId, outfit, activityId: id }).print, id === 'yard-shift' ? 'work' : 'vinyl', 'a chosen face keeps the clothes the errand calls for')
  }
  assert.equal(new Set(near).size, near.length, near.join())
})

test('Dusty has a clear way from the tailgate to the side door, and Cal to the window and the flowers', () => {
  const { streetWalks } = load('npcs'), van = yard.truck
  const parked = new CollisionWorld()
  parked.addAll([...streets.solids, ...block.solids, { type: 'box', x: van.x, z: van.z, hx: 2.95, hz: 1.12, height: 3, tag: 'vehicle' }])
  for (const id of ['yard-shift', 'bedford-bins']) {
    const { points } = streetWalks.find(walk => walk.id === id)
    for (const hour of [12, 22]) {
      const stops = points.filter(({ hours }) => !hours || withinHours(hour, ...hours))
      assert.ok(stops.length > 1)
      stops.forEach((from, i) => {
        const to = stops[(i + 1) % stops.length]
        assert.equal(moveCircle(parked, from.x, from.z, to.x - from.x, to.z - from.z, 0.4).hit, false, `${id} at ${hour}: ${from.x},${from.z} to ${to.x},${to.z}`)
      })
    }
  }
  const [pallet, , door] = streetWalks.find(({ id }) => id === 'yard-shift').points
  assert.ok(Math.hypot(pallet.x - yard.pallet.x, pallet.z - yard.pallet.z) < 1.5 && Math.hypot(door.x - yard.door.x, door.z - yard.door.z) < 1)
  // Cal keeps to the shop side, so the measured walk past him stays yours.
  for (const { z } of streetWalks.find(({ id }) => id === 'bedford-bins').points) assert.ok(z < 96.2 - BODY - 0.4)
})

test('the paint is one canvas and one mesh, lit by the street and changed only when it has to be', t => {
  const made = []
  globalThis.document = { createElement: () => { const pad = sketchpad(); made.push(pad); return pad.canvas } }
  t.after(() => { delete globalThis.document })
  const painted = buildSigns(landmark, blocks.vertexLighting, { small: true })
  t.after(painted.dispose)
  assert.equal(made.length, 1)
  assert.equal(made[0].canvas.width, SHEET_SIZE / 2, 'phones carry a quarter of it')
  assert.ok(painted.mesh.isMesh && painted.mesh.material.isMeshStandardMaterial)
  assert.equal(painted.mesh.material.emissiveMap, null)
  assert.equal(painted.mesh.material.emissive.getHex(), 0, 'a painted sign makes no light of its own')
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <opaque_fragment>' }
  painted.mesh.material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.uCut, 'the grid reaches it')
  painted.show('night')
  assert.deepEqual([painted.mesh.geometry.drawRange.start, painted.mesh.geometry.drawRange.count], signs.userData.night)
  const { version } = painted.mesh.material.map
  assert.equal(painted.repaint(false), false)
  assert.equal(painted.mesh.material.map.version, version, 'no upload for nothing')
  const before = made[0].calls.length
  assert.equal(painted.repaint(true), true)
  assert.ok(painted.mesh.material.map.version > version)
  // Only the wall and her own sign are touched.
  const clips = made[0].calls.slice(before).filter(([key]) => key === 'rect').map(([, ...box]) => box)
  assert.deepEqual(clips, [cells.wall, cells['sign-luncheonette']])
})

test('Crate Dig puts a name on the wall that the old sign does not have', () => {
  const read = (options) => { const { ctx, calls } = sketchpad(); paintSheet(ctx, options); return calls }
  const old = read({ repainted: false }), now = read({ repainted: true })
  // Painted on brick at the edge of a yard, the fresh one is a different sign, not a filter over the first.
  assert.notDeepEqual(now, old)
  assert.deepEqual(read({ repainted: true }), now, 'the same brush strokes every time')
  assert.deepEqual(read({ repainted: false }), old)
  assert.ok(old.length > now.length, 'forty summers is a lot of chips')
  const moved = []
  const pen = new Proxy({}, { get: (_, key) => key === 'moveTo' ? (...at) => moved.push(at) : () => {}, set: () => true })
  brush(pen, 'hummed by Odette', 0, 0, 27, '#fff')
  assert.ok(moved.length > 14 && brushWidth('hummed by Odette', 27) > brushWidth('hummed', 27))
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
