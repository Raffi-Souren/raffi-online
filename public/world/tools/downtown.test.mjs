import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { data, state } = await import('../engine/state.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildRoadGraph } = await import('../gen/roads.js')
const { layoutAllLots } = await import('../gen/blocks.js')
const { buildDistrict, buildStreets } = await import('../gen/world.js')
const { AVENUES, CINEMA, DECKS, GARAGE, MARKET, MINI, ROW, ROWS, RUN, TENTS, bays } = await import('../gen/downtown.js')
const { CLOCK, HOUSES, PATIO, frameOf } = await import('../gen/shop-houses.js')
const { MURALS, SHEET_SIZE, buildDowntownPaint, cells, paintSheet, shopPaint, streetPaint } = await import('../gen/downtown-paint.js')
const { MOVES, RUNS, SHOTS, filmAt, leapAt, roofAt } = await import('../game/cinema-core.js')
const { cinemaSnapshot, drawCard, drawFilm, initCinema, stepCinema } = await import('../game/cinema.js')
const { cutPower, feedDistrict, restorePower } = await import('../engine/city-power.js')
const { handsAt, spoolGeometry, initDowntown, downtownSnapshot, stepDowntown } = await import('../game/downtown.js')
const { POLE, initStorefronts } = await import('../game/storefronts.js')
const { CollisionWorld, moveCircle } = await import('../engine/physics.js')
const { openGround, planRoute } = await import('../game/route.js')

for (const file of readdirSync(new URL('../data/', import.meta.url))) if (file.endsWith('.json')) data[file.slice(0, -5)] = JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url)))
const { world, blocks, props } = data
const atlasFor = () => ({ uv: name => ({ name }), uvAt: (_, x, y) => [x, y], lightSources: [], signSources: [], signLabels: {}, foliageSources: [], shopCount: 10 })
const graph = buildRoadGraph(world), lots = [...layoutAllLots(blocks, graph, world).values()].flat()
const materials = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() })
const MINE = ['downtown-streets', 'shops-atlantic', 'shops-henry', 'shops-bergen']
const places = [['downtown', MINE.slice(0, 2)], ['heights', ['shops-henry']], ['strip', ['shops-bergen']]].map(([id, marks]) => {
  const atlas = atlasFor(), set = makeBuilderSet(blocks.vertexLighting, atlas), only = { ...world, landmarks: world.landmarks.filter(l => marks.includes(l.id)) }
  assert.equal(only.landmarks.length, marks.length)
  const solids = buildStreets(set, atlas, props, only, id), district = world.districts.find(d => d.id === id)
  const make = w => buildDistrict(district, { data: { ...data, world: w }, atlas: atlasFor(), graph, materials })
  return { id, atlas, set, solids, district, before: make({ ...world, landmarks: world.landmarks.filter(l => !MINE.includes(l.id)) }), after: make(world) }
})
const [town] = places, everything = places.flatMap(({ solids }) => solids)
/** How far a point is inside a solid: negative is clear of it by that much. */
function inside(c, x, z) {
  const ry = c.ry || 0, dx = x - c.x, dz = z - c.z
  if (c.type === 'circle') return c.r - Math.hypot(dx, dz)
  const ox = Math.abs(dx * Math.cos(ry) + dz * Math.sin(ry)) - c.hx, oz = Math.abs(-dx * Math.sin(ry) + dz * Math.cos(ry)) - c.hz
  return ox > 0 && oz > 0 ? -Math.hypot(ox, oz) : -Math.max(ox, oz)
}

test('nothing new stands on a street or its sidewalks', () => {
  assert.ok(everything.length > 150)
  for (const s of graph.segments) {
    const half = s.halfWidth + (s.sidewalkWidth ?? world.roadGraph.sidewalkWidth), long = Math.hypot(s.bx - s.ax, s.bz - s.az)
    for (const c of everything) {
      // The bench, planter and lamp by a shop door sit where a stoop would, at the back of the pavement.
      const slack = ['bench', 'light-pole', 'planter'].includes(c.tag) ? 1.2 : 0.25
      for (let t = 0; t <= long; t += 1.5) {
        const x = s.ax + (s.bx - s.ax) * t / long, z = s.az + (s.bz - s.az) * t / long
        assert.ok(inside(c, x, z) <= -half + slack, `${c.tag} at ${c.x}, ${c.z} reaches ${s.name || 'a street'} at ${x.toFixed()}, ${z.toFixed()}: ${(-inside(c, x, z)).toFixed(2)} of ${half}`)
      }
    }
  }
})

test('every place the game sends you can still be reached, with room to stand', () => {
  const found = []
  const walk = (o, path) => {
    if (Array.isArray(o)) { if (o.length === 2 && o.every(n => typeof n === 'number')) found.push([o[0], o[1], path]); o.forEach((v, i) => walk(v, `${path}[${i}]`)) }
    else if (o && typeof o === 'object') { if (typeof o.x === 'number' && typeof o.z === 'number') found.push([o.x, o.z, path]); for (const key in o) walk(o[key], `${path}.${key}`) }
  }
  for (const key of ['missions', 'life', 'npcs', 'tapes', 'street-stories', 'regulars', 'side-activities']) if (data[key]) walk(data[key], key)
  for (const key of ['repaintShops', 'labFronts', 'fieldNotes', 'spawn']) if (world[key]) walk(world[key], key)
  for (const d of world.districts) walk(d.spawnPoints, 'spawn:' + d.id)
  for (const room of world.interiors) if (room.exit) found.push([room.exit.x, room.exit.z, 'the step outside ' + room.id])
  let near = 0
  for (const { solids, district: { bounds: b } } of places) for (const [x, z, path] of found) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue
    near++
    for (const c of solids) assert.ok(inside(c, x, z) < -0.9, `${c.tag} at ${c.x}, ${c.z} is on ${path} (${x}, ${z}): ${inside(c, x, z).toFixed(2)}`)
  }
  assert.ok(near > 80, String(near))
})

test('new solids keep out of the old ones, and everything old is still where it was', () => {
  for (const { solids, before, after } of places) {
    const old = before.colliders.filter(c => !['pavement', 'seawall', 'stadium'].includes(c.tag) && c.type !== 'ramp')
    for (const c of solids) for (const o of old) {
      const [hx, hz] = o.type === 'circle' ? [o.r, o.r] : [o.hx, o.hz]
      // A row of shops backs onto its tower, and that is the one thing it may touch.
      if (c.tag === 'shop-row' && o.tag === 'building') continue
      assert.ok(inside(c, o.x, o.z) < -Math.min(hx, hz) * 0.7, `${c.tag} at ${c.x}, ${c.z} is in the ${o.tag} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`)
      if (c.type !== 'circle' && o.tag === 'building') for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) {
        const x = c.x + u * c.hx * Math.cos(c.ry || 0) - v * c.hz * Math.sin(c.ry || 0), z = c.z + u * c.hx * Math.sin(c.ry || 0) + v * c.hz * Math.cos(c.ry || 0)
        assert.ok(inside(o, x, z) < 0.2, `${c.tag} at ${c.x}, ${c.z} runs into a building`)
      }
    }
    const key = c => `${c.tag}:${c.x.toFixed(2)}:${c.z.toFixed(2)}`, now = new Set(after.colliders.map(key))
    for (const c of before.colliders) assert.ok(now.has(key(c)), `${key(c)} moved`)
    assert.deepEqual(after.lots.map(l => l.id), before.lots.map(l => l.id), 'every lot keeps its building')
  }
})

test('the loaner leaves the plaza for Smith the way it always did', () => {
  const job = data.missions.missions.find(({ id }) => id === 'deal-clock'), from = job.startVehicle.at
  for (const [x, z] of [[200, -258], [200, -294], [220, -250]]) for (let t = 0; t <= 1; t += 0.01) for (const c of town.solids) {
    assert.ok(inside(c, from.x + (x - from.x) * t, from.z + (z - from.z) * t) < -3, `${c.tag} at ${c.x}, ${c.z} narrows the way to ${x}, ${z}`)
  }
})

test('the gold line goes round the lawn, not through the people on it', () => {
  // Smith at Fulton to Atlantic at Vantage: the straight line runs over thirty deckchairs.
  const standing = new CollisionWorld(); standing.addAll(places.flatMap(({ after }) => after.colliders))
  const nav = { collision: standing, clear: (a, b) => openGround(standing, a, b) }
  for (const [from, to] of [[[220, -246], [120, -120]], [[120, -120], [220, -246]], [[222, -200], [130, -190]]]) {
    const line = planRoute(graph, { x: from[0], z: from[1] }, { x: to[0], z: to[1] }, nav)
    let met = 0
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); for (let j = 0; j <= n; j++) for (const c of town.solids) if (c.tag === 'deckchair' && inside(c, a.x + (b.x - a.x) * j / n, a.z + (b.z - a.z) * j / n) > -0.6) met++ }
    assert.equal(met, 0, `${from} to ${to} runs into ${met} chairs`)
  }
})

test('street trees keep a tree’s distance from each other', () => {
  const trees = town.after.colliders.filter(c => /^(street|planter)-tree$/.test(c.tag || ''))
  for (const [x, z] of AVENUES) for (const c of trees) { const d = Math.hypot(c.x - x, c.z - z); assert.ok(d < 0.01 || d > 4.5, `${x}, ${z} is ${d.toFixed(1)} from the ${c.tag} at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`) }
})

test('you can walk in off the street to every shop, the patio, the market, the dog run and the lawn', t => {
  const crowd = new CollisionWorld(), fronts = new CollisionWorld()
  crowd.addAll(places.flatMap(({ after }) => after.colliders).filter(c => c.type !== 'ramp'))
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }
  t.after(() => { delete globalThis.document })
  initStorefronts({ scene: new THREE.Group(), collision: { add: c => { crowd.add(c); fronts.add(c) } } })
  const goes = ([x, z], [tx, tz]) => { const { hit, x: ax, z: az } = moveCircle(crowd, x, z, tx - x, tz - z, 0.45); assert.ok(!hit, `stopped at ${ax.toFixed(1)}, ${az.toFixed(1)} on the way to ${tx}, ${tz}`) }
  for (const front of world.storefronts) {
    const at = frameOf(front), curb = at(0, 0, 7), step = at(0, 0, 0.95)
    goes([curb.x, curb.z], [step.x, step.z])
    // The building starts where its door is, so nothing you can see through is solid and nothing solid is invisible.
    const wall = everything.find(c => c.tag === 'storefront-house' && Math.hypot(c.x - front.x, c.z - front.z) < 8), face = at(0, 0, 0.3), behind = at(0, 0, -1)
    assert.ok(inside(wall, face.x, face.z) < 0 && inside(wall, behind.x, behind.z) > 0.9, front.id)
    assert.ok(Math.abs(wall.hx * 2 - HOUSES[front.id].w) < 0.3)
  }
  const casa = frameOf(world.storefronts.find(({ id }) => id === 'venue')), gate = casa(-14.6, 0, 3), table = casa(-14.6, 0, -5)
  goes([gate.x, gate.z], [table.x, table.z])
  goes([MARKET.arch.x, -368], [MARKET.arch.x, -335]); goes([-39.8, -358], [-39.8, -311]); goes([-12.2, -358], [-12.2, -311])
  goes([-109, -327], [-140, -324]); goes([210, -193.4], [152, -193.4]); goes([128, -371], [128, -340]); goes([MINI.x0 - 4, -95 - 6.4], [MINI.x0 + 20, -95 - 6.4])
})

test('every row of shops is on the wall behind it, inside its width, a sidewalk away from the street', () => {
  for (const row of ROWS) {
    const [ox, oz] = [-Math.sin(row.ry), Math.cos(row.ry)], wall = town.after.colliders.filter(c => c.tag === 'building').find(c => inside(c, row.x - ox * 0.6, row.z - oz * 0.6) > 0)
    assert.ok(wall, `${row.id} has a building at its back`)
    assert.ok(Math.abs(inside(wall, row.x, row.z)) < 0.35, `${row.id} is ${inside(wall, row.x, row.z).toFixed(2)} m into it`)
    const half = Math.abs(oz) > 0.5 ? wall.hx : wall.hz, all = bays(row)
    assert.ok(row.fronts.length * ROW.bay / 2 < half, `${row.id} runs past its corner`)
    assert.ok(all.every((bay, i) => !i || bay.front !== all[i - 1].front), 'nobody opens next door to themselves')
  }
})

test('paving is flush: you can drive onto all of it', () => {
  for (const { set } of places) {
    const { pos, normals } = set.opaque, wide = i => Math.hypot(pos[i] - pos[i + 6], pos[i + 2] - pos[i + 8]) > 2.4
    let flat = 0
    for (let i = 0; i < pos.length; i += 12) if (normals[i + 1] > 0.99 && pos[i + 1] < 0.119 && wide(i)) { flat++; assert.ok(pos[i + 1] > 0.005 && pos[i + 1] < 0.08, `a step of ${pos[i + 1]} m at ${pos[i].toFixed()}, ${pos[i + 2].toFixed()}`) }
    if (set === town.set) assert.ok(flat > 150, String(flat))
  }
})

/** Every corner has to say which way it faces: a zero there reaches the screen as a pixel that is not a number. */
const faceless = ({ normals }) => { let n = 0; for (let i = 0; i < normals.length; i += 3) if (!(Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) < 1e-6)) n++; return n }

test('every number is a number, and each side of town keeps to its share', () => {
  for (const [{ id, set, atlas }, cap, lamps] of [[places[0], 52000, 60], [places[1], 7000, 3], [places[2], 8000, 5]]) {
    for (const key of ['opaque', 'detail', 'emissive', 'alpha']) { assert.ok(set[key].pos.every(Number.isFinite), `${id} ${key}`); assert.equal(faceless(set[key]), 0, `${id} ${key} faces nowhere`) }
    const total = ['opaque', 'detail', 'emissive', 'alpha'].reduce((sum, key) => sum + set[key].triangleCount, 0)
    assert.ok(total > 1500 && total < cap, `${id}: ${total}`)
    assert.ok(atlas.lightSources.length <= lamps && atlas.signSources.length === 0, `${id}: ${atlas.lightSources.length} lamps`)
  }
})

test('one sheet holds all the paint, nothing on it overlaps, and all of it is hung', () => {
  const all = Object.entries(cells), used = new Set()
  for (const [name, [x, y, w, h]] of all) {
    assert.ok(x >= 0 && y >= 0 && x + w <= SHEET_SIZE && y + h <= SHEET_SIZE, name)
    for (const [other, [a, b, c, d]] of all) if (other !== name) assert.ok(x + w <= a || a + c <= x || y + h <= b || b + d <= y, `${name} is over ${other}`)
  }
  for (const g of [streetPaint(blocks.vertexLighting), shopPaint(blocks.vertexLighting, world.storefronts)]) {
    const { uv, position: p, normal: n } = g.attributes, solids = places.flatMap(({ after }) => after.colliders).filter(c => ['building', 'storefront-house', 'shop-row', 'handball-wall'].includes(c.tag))
    assert.ok(g.index.count / 3 < 400)
    for (let i = 0; i < uv.count; i += 4) {
      const u = (uv.getX(i) + uv.getX(i + 2)) / 2 * SHEET_SIZE, v = (1 - (uv.getY(i) + uv.getY(i + 2)) / 2) * SHEET_SIZE, cell = all.find(([, [x, y, w, h]]) => u > x && u < x + w && v > y && v < y + h)
      assert.ok(cell, `something hangs from an empty part of the sheet, ${u.toFixed()}, ${v.toFixed()}`)
      used.add(cell[0])
      // Half a step in front of anything painted is open air.
      const x = (p.getX(i) + p.getX(i + 2)) / 2 + n.getX(i) * 0.4, z = (p.getZ(i) + p.getZ(i + 2)) / 2 + n.getZ(i) * 0.4, y = (p.getY(i) + p.getY(i + 2)) / 2
      for (const c of solids) if (c.height > y) assert.ok(inside(c, x, z) < 0, `${cell[0]} at ${x.toFixed(1)}, ${z.toFixed(1)} looks into the ${c.tag}`)
    }
  }
  assert.deepEqual(all.map(([name]) => name).filter(name => !used.has(name)), [], 'painted and never hung')
})

test('the same brush strokes every time', () => {
  const strokes = () => { const log = [], ctx = new Proxy({}, { get: (o, key) => key in o ? o[key] : (...args) => { log.push([String(key), ...args.filter(a => typeof a === 'number').map(a => +a.toFixed(3))].join(' ')) }, set: (o, key, value) => { o[key] = value; log.push(key + '=' + value); return true } }); paintSheet(ctx); return log }
  const once = strokes()
  assert.ok(once.length > 4000)
  assert.deepEqual(strokes(), once)
})

test('murals fit the walls they are on, and the tape deck fits the garage', () => {
  for (const { x, z, w, h, y } of MURALS) {
    const wall = lots.find(l => Math.hypot(l.x - x, 0) < 0.2 && Math.abs(l.z - z) < 14), solid = town.after.colliders.find(c => c.tag === 'building' && Math.hypot(c.x - wall.x, c.z - wall.z) < 0.1)
    assert.ok(w / 2 < solid.hx && y + h / 2 < solid.height && y - h / 2 > 0.8, `${x}, ${z}`)
    assert.ok(Math.abs(z - (solid.z - solid.hz)) < 0.2)
  }
  const garage = lots.find(({ archetype }) => archetype === 'parking-structure' && true)
  assert.ok(Math.hypot(garage.x - GARAGE.x, garage.z - GARAGE.z) < 0.1)
  assert.equal(DECKS.length, 2)
})

test('the film: she is on a roof or in the air, never in between, and the last frame leads to the first', () => {
  assert.deepEqual(SHOTS.map(({ from }) => from), [...SHOTS.map(({ from }) => from)].sort((a, b) => a - b))
  assert.deepEqual(filmAt(3), filmAt(3 + RUNS)); assert.deepEqual(filmAt(3), filmAt(3 - RUNS)); assert.equal(filmAt(RUNS - 0.01).id, 'end')
  const seen = new Set(), frames = new Set()
  let leaps = 0, was = null
  for (let s = 0; s < RUNS; s += 1 / 8) {
    const f = filmAt(s); seen.add(f.id)
    if (!f.cat) continue
    assert.ok(Number.isInteger(f.cat.frame) && f.cat.frame >= 0 && f.cat.frame < 32, `frame ${f.cat.frame} at ${s}`); frames.add(f.cat.frame)
    if (f.id !== 'roofs') { was = null; continue }
    const leap = leapAt(f.cat.x); if (leap) leaps++
    assert.ok(leap || roofAt(f.cat.x) === f.cat.y, `standing on nothing at ${s}`)
    assert.ok(!leap === f.cat.frame < MOVES.dash[0], 'walks on roofs, stretches over gaps')
    if (was != null) assert.ok(Math.abs(f.cat.y - was) < 22, `jumps ${f.cat.y - was} in a frame at ${s}`)
    was = f.cat.y
  }
  assert.equal(seen.size, SHOTS.length); assert.ok(leaps > 12 && frames.size > 20)
  assert.ok(filmAt(41).lit > filmAt(30).lit, 'the city wakes up to it')
})

test('the film paints without her sheet, and with it draws only her', () => {
  const draw = sheet => { const log = [], ctx = new Proxy({}, { get: (o, key) => key in o ? o[key] : key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...a) => { log.push([key, ...a]) }, set: (o, key, v) => { o[key] = v; return true } }); for (const s of [0, 9, 23, 34, 46, 52]) drawFilm(ctx, s, sheet, s); drawCard(ctx); return log }
  assert.ok(!draw(null).some(([name]) => name === 'drawImage'))
  const shots = draw({ sheet: true }).filter(([name]) => name === 'drawImage')
  assert.equal(shots.length, 4)
  for (const [, , x, y, w, h] of shots) assert.ok(x % 128 === 0 && x < 4096 && y === 0 && w === 128 && h === 96)
})

test('with less motion asked for, the film is a slide every six seconds', t => {
  const fake = () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) })
  globalThis.document = { createElement: fake }; t.after(() => { delete globalThis.document })
  const pictures = calm => {
    initCinema({ root: new THREE.Group(), small: true, glow: { color: { r: 2.7 } }, reducedMotion: () => calm })
    const { screen } = CINEMA; Object.assign(state.player, { x: screen.x + 20, z: screen.z }); state.interior = null
    let drawn = 0
    for (let i = 0; i < 60 * 30; i++) { const was = cinemaSnapshot().drawn; stepCinema(1200 + i / 60); drawn += cinemaSnapshot().drawn - was }
    return drawn
  }
  assert.deepEqual([pictures(false), pictures(true)], [240, 5])
})

test('no power, no picture: the projector waits for the grid', t => {
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) }
  t.after(() => { delete globalThis.document; restorePower() })
  const root = new THREE.Group(), { x, z } = CINEMA.screen, { bounds, id } = town.district
  initCinema({ root, small: true, glow: { color: { r: 2.7 } } })
  Object.assign(state.player, { x: x + 20, z }); state.interior = null
  stepCinema(1000); assert.equal(cinemaSnapshot().dark, true); assert.notEqual(cinemaSnapshot().shot, 'card')
  cutPower(root, new THREE.MeshBasicMaterial(), [{ id, bounds, x, z }])
  stepCinema(1001); assert.deepEqual([cinemaSnapshot().dark, cinemaSnapshot().shot], [false, 'card'])
  feedDistrict(id, true)
  stepCinema(1002); assert.equal(cinemaSnapshot().dark, true)
})

test('strings of lights hang over the walking camera, not through it', () => {
  const { footDistance, footPitch, footFocusHeight } = world.camera, lens = footFocusHeight + footDistance * Math.sin(footPitch)
  const casa = world.storefronts.find(({ id }) => id === 'venue'), at = frameOf(casa), [a, c] = [at(PATIO.u0, 0, PATIO.v0), at(PATIO.u1, 0, PATIO.v1)]
  const yards = { market: [town.set, MARKET], patio: [places.find(({ id }) => id === 'strip').set, { x0: Math.min(a.x, c.x), x1: Math.max(a.x, c.x), z0: Math.min(a.z, c.z), z1: Math.max(a.z, c.z) }] }
  for (const [name, [set, r]] of Object.entries(yards)) {
    const p = set.emissive.pos, hung = []
    for (let i = 0; i < p.length; i += 3) if (p[i + 1] > 2 && p[i] > r.x0 && p[i] < r.x1 && p[i + 2] > r.z0 && p[i + 2] < r.z1) hung.push(p[i + 1])
    assert.ok(hung.length > 100, name + ' has no lights over it')
    assert.ok(Math.min(...hung) > lens + 0.8, `${name}: a bulb hangs at ${Math.min(...hung).toFixed(2)}, the camera is at ${lens.toFixed(2)}`)
  }
})

test('the station tells the time and the tape turns with the radio', t => {
  const { hour, minute } = handsAt('15:30')
  assert.ok(Math.abs(hour - 3.5 / 12 * Math.PI * 2) < 1e-9 && Math.abs(minute - Math.PI) < 1e-9)
  assert.deepEqual(handsAt('00:00'), { hour: 0, minute: 0 })
  assert.ok(spoolGeometry().attributes.position.count / 3 < 400)
  globalThis.document = { createElement: () => { const ctx = new Proxy({}, { get: (_, key) => key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true }); return { getContext: () => ctx } } }
  t.after(() => { delete globalThis.document })
  const root = new THREE.Group()
  initDowntown({ root, small: true, materials: { emissive: { color: new THREE.Color(0.3, 0.3, 0.3) } } })
  assert.deepEqual(root.children.map(({ name }) => name).sort(), ['cinema', 'downtown-paint', 'station-hands', 'tape-spools'])
  const spools = root.getObjectByName('tape-spools'), hands = root.getObjectByName('station-hands'), m = new THREE.Matrix4(), v = new THREE.Vector3()
  // Four spools on two walls; the hands on the clock, over the doors.
  for (let i = 0; i < 4; i++) { spools.getMatrixAt(i, m); v.setFromMatrixPosition(m); const deck = DECKS[i >> 1]; assert.ok(Math.hypot(v.x - deck.x, v.z - deck.z) < 6.2 && Math.abs(v.y - 4.9) < 1e-5) }
  const station = world.storefronts.find(({ id }) => id === 'atlantic-terminal'), pin = frameOf(station)(0, CLOCK.y, CLOCK.v)
  hands.getMatrixAt(0, m); v.setFromMatrixPosition(m); assert.ok(v.distanceTo(new THREE.Vector3(pin.x, pin.y, pin.z)) < 1e-4)
  // A quarter past, the long hand points to three: to the right, as you face it.
  assert.match(downtownSnapshot().clock, /^\d\d:\d\d$/)
  // Radio off: nothing turns.
  Object.assign(state.player, { x: GARAGE.x, z: GARAGE.z }); stepDowntown(1); assert.equal(downtownSnapshot().turn, 0)
  assert.ok(spools.boundingSphere.radius < 60 && hands.boundingSphere.radius < 3, 'culled by where they are')
})

test('the paint is one canvas and one material for the streets and the shops', t => {
  let sheets = 0
  globalThis.document = { createElement: () => { sheets++; const ctx = new Proxy({}, { get: () => () => {}, set: () => true }); return { getContext: () => ctx } } }
  t.after(() => { delete globalThis.document })
  const { group, dispose } = buildDowntownPaint(blocks.vertexLighting, world.storefronts, { small: true })
  assert.equal(sheets, 1); assert.equal(group.children.length, 2)
  assert.equal(new Set(group.children.map(({ material }) => material)).size, 1); assert.equal(group.children[0].material.map.image.width, SHEET_SIZE / 2)
  dispose()
})

test('the shops keep their doors, their pole and their train, and lose the slabs', t => {
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) }
  t.after(() => { delete globalThis.document })
  const scene = new THREE.Group(), solids = []
  initStorefronts({ scene, collision: { add: c => solids.push(c) } })
  assert.equal(solids.filter(({ tag }) => tag === 'storefront').length, world.storefronts.length)
  let meshes = 0; scene.traverse(o => { if (o.isMesh) meshes++ }); assert.equal(meshes, 2, 'a pole and its two ends')
  assert.ok(POLE.y - POLE.h / 2 > 2.05, 'clear of your head')
  assert.ok(Math.abs(POLE.x) + POLE.r < HOUSES.barber.w / 2)
  for (const front of world.storefronts) assert.ok(HOUSES[front.id], front.id)
})

test('chairs face the picture and the projector is out of its way', () => {
  const chairs = town.solids.filter(({ tag }) => tag === 'deckchair'), { screen, booth } = CINEMA
  assert.equal(chairs.length, 30)
  for (const c of chairs) assert.ok(c.x > screen.x + 12 && c.x < booth.x && Math.abs(c.z - screen.z) < 12)
  assert.ok(Math.abs(booth.z - screen.z) > screen.w / 2 + 2)
  assert.equal(TENTS.length, 20); assert.ok(RUN.x1 < -109.2)
})
