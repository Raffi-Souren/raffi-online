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
const { DOOR, KERB, buildLobbyRow, lobbyFrame } = await import('../gen/lobbies.js')
const { SHEET_SIZE, buildLobbySigns, cells, paintSheet, signGeometry } = await import('../gen/lobby-paint.js')
const { CollisionWorld, moveCircle } = await import('../engine/physics.js')
const { cutPower, feedDistrict, powerAt, restorePower } = await import('../engine/city-power.js')
const { HOLD, LEVEL, aimFor, letGo, toss, tossAt, windowOf } = await import('../game/handoffs-core.js')

const load = key => JSON.parse(readFileSync(new URL(`../data/${key}.json`, import.meta.url)))
const world = load('world'), blocks = load('blocks'), props = load('props'), { people, talkRadius } = load('regulars')
const landmarks = world.landmarks.filter(({ type }) => type === 'lobby-row')
const missions = load('missions').missions
const { points, radius } = missions.find(({ id }) => id === 'deal-clock').objectives.find(({ kind }) => kind === 'goto-vehicle')
const BODY = 0.45, EYE = 1.35, LIMIT = 15 / 2.23694

const atlasFor = () => ({ uv: () => [0, 0, 1, 1], uvAt: (_, x, y) => [x, y], lightSources: [], signSources: [], signLabels: {}, foliageSources: [] })
const materials = Object.fromEntries(['opaque', 'emissive', 'alpha'].map(key => [key, new THREE.MeshBasicMaterial({ side: key === 'alpha' ? THREE.DoubleSide : THREE.FrontSide })]))
function draw(paint) {
  const atlas = atlasFor(), set = makeBuilderSet(blocks.vertexLighting, atlas), solids = paint(set, atlas)
  return { atlas, set, solids, group: meshesFrom(set, materials, 'lobbies') }
}
const graph = buildRoadGraph(world)
const streets = draw((set, atlas) => buildRoadGeometry(set, atlas, graph, world, world.districts.find(({ id }) => id === 'downtown')))
/** The four, in the order the job visits them, each with its house's own frame and whoever is waiting there. */
const stops = points.map((point) => {
  const landmark = landmarks.toSorted((a, b) => near(a, point) - near(b, point))[0], { rows, lobby } = landmark.frontage
  const house = rows.find(({ shops }) => shops), built = draw((set, atlas) => buildLobbyRow(set, atlas, props, landmark))
  const collision = new CollisionWorld()
  collision.addAll([...streets.solids, ...built.solids])
  const [mark] = lobby.marks, ahead = [Math.sin(mark.yaw), Math.cos(mark.yaw)]
  // Down the lane the 15 is painted in, `m` metres past the paint.
  const lane = m => ({ x: mark.x + ahead[0] * m, z: mark.z + ahead[1] * m, yaw: mark.yaw })
  let fires = 0
  while (Math.hypot(lane(fires).x - point.x, lane(fires).z - point.z) > radius && fires < 90) fires += 0.1
  return { ...point, landmark, house, built, collision, mark, ahead, lane, fires, person: people.find(({ id }) => id === point.receiver), ...lobbyFrame(house) }
})
function near({ frontage: { rows } }, { x, z }) { const row = rows.find(({ shops }) => shops); return Math.hypot(row.x - x, row.z - z) }
/** A point on the street in the house's metres: how far along the wall, and how far out from it. */
const local = ({ place }, { x, z }) => {
  const o = place(0, 0, 0), u = place(1, 0, 0), v = place(0, 0, 1)
  return { u: (x - o.x) * (u.x - o.x) + (z - o.z) * (u.z - o.z), v: (x - o.x) * (v.x - o.x) + (z - o.z) * (v.z - o.z) }
}
const ray = (from, to, far) => {
  const origin = new THREE.Vector3(...from), aim = new THREE.Vector3(...to).sub(origin)
  return new THREE.Raycaster(origin, aim.clone().normalize(), 0, far ?? aim.length())
}
/** What a ray stops at. Glass and shadows are in the see-through batch. */
const seen = (group, from, to, far) => ray(from, to, far).intersectObject(group).find(hit => hit.object.material !== materials.alpha)

test('each envelope has its own address, and somebody with a name outside it', () => {
  assert.equal(landmarks.length, 4)
  assert.equal(new Set(stops.map(({ landmark }) => landmark.id)).size, 4)
  assert.equal(new Set(stops.map(({ person }) => person.id)).size, 4)
  for (const { label, person, landmark, x, z } of stops) {
    assert.ok(near(landmark, { x, z }) < 26, `${label} is outside its building`)
    assert.ok(person.posts.length === 1 && person.posts[0].from === 0 && person.posts[0].to === 24, `${person.name} is there whenever the job is`)
  }
  // Nobody at a door has the face of somebody else at a door, or of the two who give out the work.
  const relay = missions.flatMap(({ objectives }) => objectives).flatMap(({ points = [] }) => points).find(({ who }) => who?.id === 'nico').who
  const faces = [...stops.map(({ person }) => person.look), people.find(({ id }) => id === 'sol').look, relay.look].filter(Boolean)
  assert.equal(new Set(faces).size, faces.length, faces.join())
})

test('the rows leave the road empty and a walk along every pavement', () => {
  for (const { label, built, collision, landmark } of stops) {
    for (const c of built.solids) for (const s of graph.segments) {
      const hx = c.r ?? (Math.abs(Math.cos(c.ry || 0)) * c.hx + Math.abs(Math.sin(c.ry || 0)) * c.hz), hz = c.r ?? (Math.abs(Math.sin(c.ry || 0)) * c.hx + Math.abs(Math.cos(c.ry || 0)) * c.hz)
      const [along, off, ex, ez, lo, hi] = s.horizontal
        ? [c.x, Math.abs(c.z - s.az), hx, hz, Math.min(s.ax, s.bx), Math.max(s.ax, s.bx)]
        : [c.z, Math.abs(c.x - s.ax), hz, hx, Math.min(s.az, s.bz), Math.max(s.az, s.bz)]
      if (along + ex > lo && along - ex < hi) assert.ok(off - ez >= s.halfWidth - 1e-6, `${label}: ${c.tag} at ${c.x.toFixed(1)}, ${c.z.toFixed(1)} is in the road`)
    }
    for (const row of landmark.frontage.rows) {
      const { place } = lobbyFrame(row), half = row.count * row.bayWidth / 2
      for (const v of [3.1, 3.8, 4.5]) {
        const a = place(-half, 0, v), b = place(half, 0, v)
        assert.equal(moveCircle(collision, a.x, a.z, b.x - a.x, b.z - a.z, BODY).hit, false, `${label}: walking ${v} m out from the wall at ${row.x}, ${row.z}`)
      }
    }
  }
})

test('you can walk from the kerb to the door, and the car always has the bay', () => {
  for (const { label, collision, place, built } of stops) {
    const kerb = place(DOOR, 0, KERB - 0.6), door = place(DOOR, 0, 0.7)
    assert.equal(moveCircle(collision, kerb.x, kerb.z, door.x - kerb.x, door.z - kerb.z, BODY).hit, false, label)
    // The bay is along this kerb. The trees over the road are nobody's parking space.
    for (const c of built.solids) { const { u, v } = local({ place }, c); assert.ok(v < KERB || v > KERB + 3 || Math.abs(u) > 5.2, `${label}: ${c.tag} stands in the bay`) }
  }
})

test('Nico keeps his corner on a Blackout night, and Earl does not answer for him', () => {
  const { who, x, z, props: things = [] } = missions.find(({ id }) => id === 'blackout').objectives.flatMap(({ points = [] }) => points).find(({ who }) => who?.id === 'nico')
  const [smith] = stops, earl = smith.person.posts[0]
  assert.equal(moveCircle(smith.collision, 222.5, z, who.x - 1 - 222.5, who.z - z, BODY).hit, false, 'from the car to Nico')
  for (const at of [who, { x: 229.5, z: -302 }, ...things]) for (const c of smith.built.solids.filter(({ type }) => type !== 'ramp')) {
    const d = c.r ? Math.hypot(at.x - c.x, at.z - c.z) - c.r : Math.hypot(Math.max(0, Math.abs(at.x - c.x) - c.hx), Math.max(0, Math.abs(at.z - c.z) - c.hz))
    assert.ok(d > 0.55 || c.hx > 3 && d > 0.3, `${c.tag} is on top of his work at ${at.x}, ${at.z}`)
  }
  assert.ok(Math.hypot(earl.x - who.x, earl.z - who.z) > talkRadius + 1)
  assert.ok(Math.abs(x - smith.x) < 1 && Math.abs(z - smith.z) < 1, 'the relay and the stop are the same corner')
})

test('whoever is waiting can be seen from the lane, all the way in', () => {
  for (const { label, person, lane, fires, built, place } of stops) {
    const [post] = person.posts, { v } = local({ place }, post)
    assert.ok(v > 3.6 && v < KERB - 0.6, `${person.name} is on the pavement, near the kerb (${v.toFixed(2)})`)
    for (const c of built.solids) { const d = c.r ? Math.hypot(post.x - c.x, post.z - c.z) - c.r : Infinity; assert.ok(d > 0.6, `${person.name} is inside ${c.tag}`) }
    let clear = 0, looks = 0
    for (let back = 34; back >= 0; back -= 2) {
      const from = lane(fires - back)
      looks++
      if (!seen(built.group, [from.x, EYE, from.z], [post.x, post.y + 1.35, post.z])) clear++
    }
    assert.ok(clear / looks > 0.9, `${label}: ${person.name} is hidden for ${looks - clear} of ${looks} looks`)
    // Still there when the stop is scored, and near enough to throw to.
    const at = lane(fires)
    assert.equal(seen(built.group, [at.x, EYE, at.z], [post.x, post.y + 1.3, post.z]), undefined, label)
    assert.ok(Math.hypot(at.x + Math.sin(at.yaw) * LIMIT * 0.9 - post.x, at.z + Math.cos(at.yaw) * LIMIT * 0.9 - post.z) < 9.5, `${label} is too long a throw`)
  }
})

test('an envelope thrown at any speed crosses nothing on its way, and a missed one stays on the pavement', () => {
  for (const { label, person, lane, fires, built, collision, place } of stops) for (const mph of [6, 14, 25, 40]) {
    const [post] = person.posts, smooth = mph <= 15
    let s = fires, held = 0, before = Infinity, from
    for (;; s += mph / 2.23694 / 60, held += 1 / 60) {
      from = windowOf({ ...lane(s), y: 0.05, width: 1.9, seat: { x: 0.4, y: 1.15, z: 0.1 } }, post)
      const distance = Math.hypot(from.x - post.x, from.z - post.z)
      if (letGo({ held, distance, before })) break
      before = distance
    }
    assert.ok(held <= HOLD + 0.02 && Math.hypot(from.x - post.x, from.z - post.z) < LEVEL * 2, `${label} at ${mph}: a ${Math.hypot(from.x - post.x, from.z - post.z).toFixed(1)} m throw`)
    const flight = toss(from, aimFor(post, from, smooth, lane(0).yaw), smooth)
    for (let t = 0; t < flight.time; t += 1 / 30) {
      const a = tossAt(flight, t), b = tossAt(flight, t + 1 / 30)
      assert.equal(seen(built.group, [a.x, a.y, a.z], [b.x, b.y, b.z]), undefined, `${label} at ${mph}: through something at ${a.x.toFixed(1)}, ${a.y.toFixed(1)}, ${a.z.toFixed(1)}`)
    }
    const { x, z } = tossAt(flight, flight.time + 1), { v } = local({ place }, { x, z })
    assert.ok(v > 1.5 && v < KERB - 0.15, `${label} at ${mph}: ${v.toFixed(2)} m out from the wall`)
    if (!smooth) for (const c of built.solids) assert.ok(c.r === undefined || Math.hypot(x - c.x, z - c.z) > c.r, `${label} at ${mph}: inside ${c.tag}`)
    assert.ok(collision)
  }
})

test('every lobby window looks into a real, closed room', () => {
  for (const { label, house, built, place } of stops) for (const o of SHOP_FRONTS[house.shops[0]].openings.filter(({ shop }) => shop)) {
    let deep = 0, looks = 0
    for (let i = 1; i < 8; i++) for (let j = 1; j < 6; j++) {
      const a = place(o.x + (i / 8 - 0.5) * (o.w - 0.3), o.y + (j / 6 - 0.5) * (o.h - 0.3), -0.12), b = place(o.x + (i / 8 - 0.5) * (o.w - 0.3), o.y + (j / 6 - 0.5) * (o.h - 0.3), -1.12)
      const hit = seen(built.group, [a.x, a.y, a.z], [b.x, b.y, b.z], 14)
      assert.ok(hit && hit.distance < 6.5, `${label}: the room at ${o.x} has no back wall`)
      looks++
      if (hit.distance > 1.4) deep++
    }
    assert.ok(deep / looks > 0.25, `${label} is a shallow display`)
  }
})

test('the 15 is in your lane, the right way up, before you have to be slow', () => {
  for (const { label, mark, fires, x, z, lane } of stops) {
    const road = graph.segments.find(s => {
      const [along, off, lo, hi] = s.horizontal ? [mark.x, Math.abs(mark.z - s.az), Math.min(s.ax, s.bx), Math.max(s.ax, s.bx)] : [mark.z, Math.abs(mark.x - s.ax), Math.min(s.az, s.bz), Math.max(s.az, s.bz)]
      return along > lo && along < hi && off < s.halfWidth
    })
    assert.ok(road, `${label}: the paint is on a road`)
    // Drive on the right: the lane is to the right of the middle line, whole.
    const right = [-Math.cos(mark.yaw), Math.sin(mark.yaw)], across = road.horizontal ? (mark.z - road.az) * right[1] : (mark.x - road.ax) * right[0]
    assert.ok(across > 1.35 && across + 1.35 < road.halfWidth, `${label}: ${across.toFixed(2)} m right of the line`)
    // At 30 mph a hard stop to 15 takes about 11 m; nobody should need one.
    assert.ok(fires > 10.5 && fires < 30, `${label}: ${fires.toFixed(1)} m of warning`)
    const at = lane(fires)
    assert.ok(Math.hypot(at.x - x, at.z - z) <= radius, 'that lane does reach the stop')
  }
})

/** Each painted panel as its corners and the cell of the sheet it shows. */
const panelsOf = (landmark) => {
  const { position, uv } = signGeometry(landmark, blocks.vertexLighting).attributes
  return Array.from({ length: position.count / 4 }, (_, q) => {
    const at = [0, 1, 2, 3].map(i => new THREE.Vector3().fromBufferAttribute(position, q * 4 + i))
    const px = [0, 1, 2, 3].map(i => [uv.getX(q * 4 + i) * SHEET_SIZE, (1 - uv.getY(q * 4 + i)) * SHEET_SIZE])
    const name = Object.keys(cells).find(key => { const [x, y, w, h] = cells[key]; return px.every(([u, v]) => u >= x && u <= x + w && v >= y && v <= y + h) })
    return { name, at, normal: at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])).normalize(), middle: at[0].clone().add(at[2]).multiplyScalar(0.5) }
  })
}

test('one sheet holds all the lettering, with nothing overlapping and nothing left over', () => {
  const boxes = Object.entries(cells), hung = new Set(landmarks.flatMap(panelsOf).map(({ name }) => name))
  for (const [a, [x, y, w, h]] of boxes) {
    assert.ok(x >= 0 && y >= 0 && x + w <= SHEET_SIZE && y + h <= SHEET_SIZE, `${a} runs off the sheet`)
    for (const [b, [X, Y, W, H]] of boxes) if (a < b) assert.ok(x + w <= X || X + W <= x || y + h <= Y || Y + H <= y, `${a} and ${b} overlap`)
    assert.ok(hung.has(a), `${a} is painted and never hung`)
  }
  assert.ok(!hung.has(undefined), 'every panel shows exactly one cell')
})

test('the wall signs are on their walls, inside them, and turned to the road you arrive by', () => {
  for (const { label, landmark, built, lane } of stops) {
    const wall = panelsOf(landmark).find(({ name }) => name.startsWith('wall-')), { at, normal, middle } = wall
    for (const corner of at) {
      const near = corner.clone().lerp(middle, 0.02), hit = seen(built.group, near.clone().addScaledVector(normal, 0.3).toArray(), near.clone().addScaledVector(normal, -0.4).toArray())
      assert.ok(hit && Math.abs(hit.distance - 0.3) < 0.08, `${label}: a corner of the sign is off the brick`)
    }
    assert.ok(Math.min(...at.map(({ y }) => y)) > 2.4, 'above anybody leaning on it')
    // Somewhere on the way in you get a square enough look at it.
    const best = Math.max(...Array.from({ length: 70 }, (_, m) => { const { x, z } = lane(m - 60), d = middle.clone().sub(new THREE.Vector3(x, EYE, z)); return d.length() < 75 && d.dot(new THREE.Vector3(Math.sin(lane(0).yaw), 0, Math.cos(lane(0).yaw))) > 0 ? -d.normalize().dot(normal) : -1 }))
    assert.ok(best > 0.7, `${label}: the sign never faces the road (${best.toFixed(2)})`)
  }
})

test('the paint is one canvas and one material, lit like the wall it is on and dark when the street is', t => {
  const made = []
  globalThis.document = { createElement: () => {
    const own = {}, ctx = new Proxy(own, { get: (_, key) => key in own ? own[key] : () => ({ addColorStop() {} }), set: (_, key, value) => { own[key] = value; return true } })
    made.push({ width: 0, height: 0, getContext: () => ctx })
    return made.at(-1)
  } }
  t.after(() => { delete globalThis.document })
  const { group, dispose } = buildLobbySigns(landmarks, blocks.vertexLighting, { small: true })
  t.after(dispose)
  assert.equal(made.length, 1)
  assert.equal(made[0].width, SHEET_SIZE / 2, 'phones carry a quarter of it')
  assert.equal(group.children.length, 4, 'four meshes, so three of them are always out of sight')
  assert.equal(new Set(group.children.map(({ material }) => material)).size, 1)
  const [{ material }] = group.children
  assert.ok(material.isMeshStandardMaterial && material.emissive.getHex() === 0, 'a painted sign makes no light of its own')
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <opaque_fragment>' }
  material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.uCut, 'the grid reaches it')
  assert.ok(group.children.reduce((sum, { geometry }) => sum + geometry.index.count / 3, 0) < 60)
})

test('the same brush strokes every time', () => {
  const read = () => {
    const calls = [], own = {}
    paintSheet(new Proxy(own, { get: (_, key) => key in own ? own[key] : (...args) => { calls.push([key, ...args]) }, set: (_, key, value) => { own[key] = value; calls.push(['set', key, value]); return true } }))
    return calls
  }
  const first = read()
  assert.ok(first.length > 3000)
  assert.deepEqual(read(), first)
})

test('every lamp outside a lobby answers to the grid, and the windows upstairs come on one at a time', t => {
  t.after(restorePower)
  const district = world.districts.find(({ id }) => id === 'downtown')
  for (const { label, built } of stops) {
    const { lightSources, signSources } = built.atlas
    assert.ok(lightSources.length >= 1, `${label} has a lit door`)
    assert.equal(signSources.length, 0, 'signs have their own sheet')
    cutPower(built.group, materials.emissive, [{ ...district, x: 220, z: -300 }])
    for (const light of lightSources) assert.equal(powerAt(light.x, light.z), 0, `${label}: a lamp at ${light.x.toFixed(1)}, ${light.z.toFixed(1)} is on its own supply`)
    assert.ok(feedDistrict(district.id, true))
    for (const light of lightSources) assert.equal(powerAt(light.x, light.z), 1)
    restorePower()
    const times = built.set.emissive.lightAt.filter(Boolean)
    assert.ok(times.length > 20, `${label}: ${times.length} lit panes`)
    assert.ok(new Set(times).size > 8 && Math.min(...times) > 0.1 && Math.max(...times) < 0.9, 'people get home at different times')
  }
})

test('the rows take empty ground: every lot and street stays where it was', () => {
  const plain = structuredClone(world)
  plain.landmarks = plain.landmarks.filter(({ type }) => type !== 'lobby-row')
  const before = [...layoutAllLots(blocks, buildRoadGraph(plain), plain).values()].flat(), now = [...layoutAllLots(blocks, graph, world).values()].flat()
  assert.deepEqual(now, before)
  for (const { label, landmark, built } of stops) {
    assert.equal(landmark.keepout, undefined)
    for (const b of built.solids.filter(({ hx }) => hx > 3)) for (const lot of now) {
      const c = Math.abs(Math.cos(lot.ry)), s = Math.abs(Math.sin(lot.ry)), hx = (lot.w * c + lot.d * s) / 2, hz = (lot.w * s + lot.d * c) / 2
      const bc = Math.abs(Math.cos(b.ry || 0)), bs = Math.abs(Math.sin(b.ry || 0)), bx = b.hx * bc + b.hz * bs, bz = b.hx * bs + b.hz * bc
      assert.ok(Math.abs(b.x - lot.x) >= bx + hx - 0.01 || Math.abs(b.z - lot.z) >= bz + hz - 0.01, `${label}: a house at ${b.x}, ${b.z} is inside ${lot.id}`)
    }
  }
})

test('one street of it stays inside its share of a phone frame', () => {
  for (const { label, built } of stops) {
    const { triangleCount, detail } = built.set
    assert.ok(triangleCount < 34000, `${label}: ${triangleCount}`)
    assert.ok(detail.triangleCount / triangleCount > 0.4, 'small trim stops drawing when you are too far off to tell')
    assert.ok(built.atlas.lightSources.length <= 3)
  }
})
