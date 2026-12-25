import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

// The generators share their seeded RNG with the browser state module.
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { data, state } = await import('../engine/state.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildRoadGraph } = await import('../gen/roads.js')
const { layoutAllLots } = await import('../gen/blocks.js')
const { buildDistrict } = await import('../gen/world.js')
const { cutOut, storeLayout } = await import('../gen/grounds.js')
const { RAILS, buildHarborYard, eased, FARM, FIELD, MURAL, SHIP, SILOS, STORES, TRUCKS, siloAt } = await import('../gen/red-hook.js')
const { buildMatchDay, DOORS, GATE, PUB, RING, SOCIAL, VIEW, standAt } = await import('../gen/match-day.js')
const { SHEET_SIZE, buildGroundsPaint, cells, matchDayPaint, paintSheet, redHookPaint, underBand } = await import('../gen/grounds-paint.js')
const { CollisionWorld, moveCircle } = await import('../engine/physics.js')
const { BARS, harborLevels } = await import('../game/harbor-meter-core.js')
const { initHarborMeter, harborMeterSnapshot, meterGeometry, stepHarborMeter } = await import('../game/harbor-meter.js')
const { cutPower, feedDistrict, restorePower, updateCityPower } = await import('../engine/city-power.js')

for (const file of readdirSync(new URL('../data/', import.meta.url))) if (file.endsWith('.json')) data[file.slice(0, -5)] = JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url)))
const { world, blocks, props } = data
const atlasFor = () => ({ uv: name => ({ name }), uvAt: (_, x, y) => [x, y], lightSources: [], signSources: [], signLabels: {}, foliageSources: [], shopCount: 10 })
const graph = buildRoadGraph(world), lots = [...layoutAllLots(blocks, graph, world).values()].flat()
const materials = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() })
/** Each neighborhood twice: what this work adds, and the whole district it goes into. */
const places = [['yards', 'red-hook', buildHarborYard], ['bowl', 'match-day', buildMatchDay]].map(([id, landmark, build]) => {
  const atlas = atlasFor(), set = makeBuilderSet(blocks.vertexLighting, atlas), solids = build(set, atlas, props)
  const district = world.districts.find(d => d.id === id)
  const without = { ...world, landmarks: world.landmarks.filter(l => l.id !== landmark) }
  const make = w => buildDistrict(district, { data: { ...data, world: w }, atlas: atlasFor(), graph, materials })
  return { id, landmark, atlas, set, solids, district, before: make(without), after: make(world) }
})
const [hook, bowl] = places
const reach = (c, grow = 0) => c.type === 'circle' ? [c.r + grow, c.r + grow, 0] : [c.hx + grow, c.hz + grow, c.ry || 0]
/** How far a point is inside a solid: negative is clear of it by that much. */
function inside(c, x, z) {
  const [hx, hz, ry] = reach(c), dx = x - c.x, dz = z - c.z, u = dx * Math.cos(ry) + dz * Math.sin(ry), v = -dx * Math.sin(ry) + dz * Math.cos(ry)
  if (c.type === 'circle') return c.r - Math.hypot(dx, dz)
  const ox = Math.abs(u) - hx, oz = Math.abs(v) - hz
  return ox > 0 && oz > 0 ? -Math.hypot(ox, oz) : -Math.max(ox, oz)
}

test('nothing new stands on a street or its sidewalks', () => {
  for (const { solids } of places) {
    assert.ok(solids.length > 60)
    for (const s of graph.segments) {
      const half = s.halfWidth + (s.sidewalkWidth ?? world.roadGraph.sidewalkWidth), long = Math.hypot(s.bx - s.ax, s.bz - s.az)
      for (const c of solids) for (let t = 0; t <= long; t += 1.5) {
        const x = s.ax + (s.bx - s.ax) * t / long, z = s.az + (s.bz - s.az) * t / long
        assert.ok(inside(c, x, z) <= -half + 0.25, `${c.tag} at ${c.x}, ${c.z} reaches ${s.name || 'a street'} at ${x.toFixed()}, ${z.toFixed()}`)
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
  for (const key of ['repaintShops', 'labFronts', 'fieldNotes', 'spawn', 'storefronts']) if (world[key]) walk(world[key], key)
  for (const d of world.districts) walk(d.spawnPoints, 'spawn:' + d.id)
  let near = 0
  for (const { solids, district: { bounds: b } } of places) for (const [x, z, path] of found) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue
    near++
    for (const c of solids) assert.ok(inside(c, x, z) < -0.9, `${c.tag} at ${c.x}, ${c.z} is on ${path} (${x}, ${z})`)
  }
  assert.ok(near > 40, String(near))
})

test('the Yard Run can be driven straight from stop to stop, as wide as it ever was', () => {
  const run = data.missions.missions.find(({ id }) => id === 'yard-run'), { points } = run.objectives.find(o => o.points?.length > 3)
  const stops = [run.startVehicle?.at || run.marker, ...points]
  let clear = 0
  for (let i = 1; i < stops.length; i++) {
    const [ax, az] = [stops[i - 1].x ?? stops[i - 1][0], stops[i - 1].z ?? stops[i - 1][1]], [bx, bz] = [stops[i].x ?? stops[i][0], stops[i].z ?? stops[i][1]], long = Math.hypot(bx - ax, bz - az)
    for (let t = 0; t <= long; t += 1) {
      const x = ax + (bx - ax) * t / long, z = az + (bz - az) * t / long
      // Three meters each side of the van, unless an old warehouse was already in the way there.
      if (hook.before.colliders.some(c => c.tag !== 'pavement' && c.type !== 'ramp' && inside(c, x, z) > -4)) continue
      clear++
      for (const c of hook.solids) assert.ok(inside(c, x, z) < -4, `${c.tag} at ${c.x}, ${c.z} narrows leg ${i} at ${x.toFixed()}, ${z.toFixed()}`)
    }
  }
  assert.ok(clear > 600, String(clear))
})

test('the old rails lead from stop to stop, and never into a wall', () => {
  const run = data.missions.missions.find(({ id }) => id === 'yard-run'), { points } = run.objectives.find(o => o.points?.length > 3)
  const lines = RAILS.map(path => eased(path)), [loop, up, siding] = lines
  const near = (line, { x, z }) => Math.min(...line.slice(1).map((b, i) => { const a = line[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) }))
  for (const p of [run.startVehicle.at, ...points.slice(0, 5)]) assert.ok(near(loop, p) < 8, `${p.x}, ${p.z} is ${near(loop, p).toFixed(1)} from the line`)
  assert.ok(near(up, points[5]) < 8)
  assert.ok(near(siding, hook.solids.find(c => c.tag === 'boxcar')) < 0.1, 'the boxcar is off its rails')
  const standing = hook.after.colliders.filter(c => c.tag !== 'pavement' && c.type !== 'ramp' && c.tag !== 'boxcar')
  for (const line of lines) for (let i = 1; i < line.length; i++) for (let t = 0; t <= 1; t += 1 / 24) {
    const x = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, z = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t
    for (const c of standing) assert.ok(inside(c, x, z) < -1.3, `${c.tag} at ${c.x.toFixed(1)}, ${c.z.toFixed(1)} is ${(-inside(c, x, z)).toFixed(1)} from the rails at ${x.toFixed()}, ${z.toFixed()}`)
  }
})

test('new solids keep out of the ones that were there, and everything old is still where it was', () => {
  for (const { solids, before, after, landmark } of places) {
    const replaced = new Set(world.landmarks.find(l => l.id === landmark).replaces)
    const old = before.colliders.filter(c => !['pavement', 'seawall', 'stadium'].includes(c.tag) && c.type !== 'ramp')
    const gone = before.lots.filter(l => replaced.has(l.id))
    assert.equal(gone.length, replaced.size)
    for (const c of solids) for (const o of old) {
      if (gone.some(l => Math.hypot(l.x - o.x, l.z - o.z) < 0.1) || c.tag === 'stadium' || c.tag === 'stadium-gate') continue
      const [hx, hz] = reach(o)
      assert.ok(inside(c, o.x, o.z) < -Math.min(hx, hz) * 0.7, `${c.tag} at ${c.x}, ${c.z} is in the ${o.tag} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`)
    }
    const key = c => `${c.tag}:${c.x.toFixed(2)}:${c.z.toFixed(2)}`, now = new Set(after.colliders.map(key))
    for (const c of before.colliders) if (!gone.some(l => Math.hypot(l.x - c.x, l.z - c.z) < 0.1)) assert.ok(now.has(key(c)), `${key(c)} moved`)
  }
})

test('the brick stores, the pub and the social club stand on their own lots', () => {
  const turned = (w, d, ry) => Math.abs(Math.cos(ry)) > 0.7 ? [w, d] : [d, w]
  for (const store of [...STORES, PUB, SOCIAL]) {
    const lot = lots.find(({ id }) => id === store.lot), [w, d] = turned(store.w, store.d, store.ry || 0), [lw, ld] = turned(lot.w, lot.d, lot.ry)
    assert.ok(Math.hypot(lot.x - store.x, lot.z - store.z) < 0.1, store.lot)
    assert.ok(Math.abs(w - lw) < 0.2 && Math.abs(d - ld) < 0.2, `${store.lot}: ${w}x${d} on ${lw.toFixed(1)}x${ld.toFixed(1)}`)
    const { openings, height } = storeLayout(store)
    for (const o of openings) assert.ok(o.y + 1.2 < height - 0.3, 'a window runs into the cornice')
  }
  for (const store of STORES) {
    const under = underBand(store), hidden = storeLayout(store).openings.filter(under)
    assert.ok(hidden.length >= 5 && hidden.every(({ floor, side }) => floor === store.floors - 1 && side === store.face), 'the name covers one stretch of one floor')
  }
})

test('you walk from Bergen St to the gate, into the farm and up to every truck', () => {
  const crowd = new CollisionWorld()
  crowd.addAll([...hook.after.colliders, ...bowl.after.colliders].filter(c => c.type !== 'ramp'))
  const goes = ([x, z], [tx, tz]) => !moveCircle(crowd, x, z, tx - x, tz - z, 0.45).hit
  assert.ok(goes([-420, 28], [-420, 119.5]), 'the walk to the gate')
  assert.ok(goes([-446.6, 28], [-446.6, 46]), 'into the beer garden')
  assert.ok(goes([(FARM.gate[0] + FARM.gate[1]) / 2, 206.5], [(FARM.gate[0] + FARM.gate[1]) / 2, 285]), 'through the farm')
  assert.ok(goes([487, 9], [487, FIELD.z]), 'onto the field')
  for (const { x } of TRUCKS) assert.ok(goes([x + 0.9, 10], [x + 0.9, 3]), 'up to a truck')
})

test('paving is flush: you can drive onto all of it', () => {
  for (const { set } of places) {
    const { pos, normals } = set.opaque
    let flat = 0
    const wide = i => Math.hypot(pos[i] - pos[i + 6], pos[i + 2] - pos[i + 8]) > 2.4
    for (let i = 0; i < pos.length; i += 12) if (normals[i + 1] > 0.99 && pos[i + 1] < 0.12 && wide(i)) { flat++; assert.ok(pos[i + 1] > 0.005 && pos[i + 1] < 0.08, `a step of ${pos[i + 1]} m at ${pos[i].toFixed()}, ${pos[i + 2].toFixed()}`) }
    assert.ok(flat > 400)
  }
  // Holes come out of a surface without overlaps or gaps.
  const area = { x0: 0, x1: 10, z0: 0, z1: 8 }, parts = cutOut(area, [{ x0: 2, x1: 5, z0: 1, z1: 3 }, { x0: 4, x1: 12, z0: 2, z1: 6 }])
  const size = parts.reduce((sum, p) => sum + (p.x1 - p.x0) * (p.z1 - p.z0), 0)
  assert.ok(Math.abs(size - (80 - (6 + 24 - 1))) < 1e-9)
})

test('triangles face out, every number is a number, and each neighborhood keeps to its share', () => {
  for (const [{ set, atlas, landmark }, cap] of [[hook, 40000], [bowl, 24000]]) {
    for (const key of ['opaque', 'detail', 'emissive', 'alpha']) {
      const { pos, normals } = set[key]
      assert.ok(pos.every(Number.isFinite), `${landmark} ${key}`)
      // A corner that faces nowhere reaches the screen as a pixel that is not a number.
      for (let i = 0; i < normals.length; i += 3) assert.ok(Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) < 1e-6, `${landmark} ${key} faces nowhere at ${pos.slice(i, i + 3).map(v => v.toFixed(1))}`)
    }
    const total = ['opaque', 'detail', 'emissive', 'alpha'].reduce((sum, key) => sum + set[key].triangleCount, 0)
    assert.ok(total > 5000 && total < cap, `${landmark}: ${total}`)
    assert.ok(atlas.lightSources.length < 12 && atlas.signSources.length === 0)
  }
})

test('one sheet holds all the paint, with nothing overlapping', () => {
  const all = Object.entries(cells)
  for (const [name, [x, y, w, h]] of all) {
    assert.ok(x >= 0 && y >= 0 && x + w <= SHEET_SIZE && y + h <= SHEET_SIZE, name)
    for (const [other, [a, b, c, d]] of all) if (other !== name) assert.ok(x + w <= a || a + c <= x || y + h <= b || b + d <= y, `${name} is over ${other}`)
  }
  const used = new Set()
  for (const paint of [redHookPaint, matchDayPaint]) {
    const g = paint(blocks.vertexLighting), uv = g.attributes.uv
    assert.ok(g.index.count / 3 < 3000)
    for (let i = 0; i < uv.count; i += 4) {
      const u = (uv.getX(i) + uv.getX(i + 2)) / 2 * SHEET_SIZE, v = (1 - (uv.getY(i) + uv.getY(i + 2)) / 2) * SHEET_SIZE
      const cell = all.find(([, [x, y, w, h]]) => u > x && u < x + w && v > y && v < y + h)
      assert.ok(cell, `something hangs from an empty part of the sheet, ${u.toFixed()}, ${v.toFixed()}`)
      used.add(cell[0])
    }
  }
  assert.deepEqual(all.map(([name]) => name).filter(name => !used.has(name)), [], 'painted and never hung')
})

test('the mural faces the start of the Yard Run, and the shutters face the street they are on', () => {
  const g = redHookPaint(blocks.vertexLighting), { position, normal } = g.attributes
  assert.deepEqual([0, 1, 2].map(i => Math.round(normal.array[i])), [-1, 0, 0].map(v => v || 0))
  assert.ok(position.getX(0) < MURAL.x - 1.22 && position.getX(0) > MURAL.x - 1.6)
  // From every painted thing, a step forward is outside every solid in the neighborhood.
  for (const [paint, { after }] of [[g, hook], [matchDayPaint(blocks.vertexLighting), bowl]]) {
    const p = paint.attributes.position, n = paint.attributes.normal, solids = after.colliders.filter(c => ['building', 'container', 'food-truck', 'coach'].includes(c.tag))
    for (let i = 0; i < p.count; i += 4) {
      const x = (p.getX(i) + p.getX(i + 2)) / 2 + n.getX(i) * 0.2, z = (p.getZ(i) + p.getZ(i + 2)) / 2 + n.getZ(i) * 0.2
      for (const c of solids) if (c.height > p.getY(i)) assert.ok(inside(c, x, z) < 0, `paint at ${x.toFixed(1)}, ${z.toFixed(1)} looks into the ${c.tag}`)
    }
  }
})

test('the same brush strokes every time', () => {
  const strokes = () => {
    const log = [], ctx = new Proxy({}, { get: (o, key) => key in o ? o[key] : (...args) => { log.push([String(key), ...args.filter(a => typeof a === 'number').map(a => +a.toFixed(3))].join(' ')) }, set: (o, key, value) => { o[key] = value; log.push(key + '=' + value); return true } })
    paintSheet(ctx)
    return log
  }
  const once = strokes()
  assert.ok(once.length > 4000)
  assert.deepEqual(strokes(), once)
})

test('the stadium still opens where it did', () => {
  const north = standAt(16)
  assert.ok(Math.abs(north.x - RING.x) < 1e-6 && Math.abs(north.z - (RING.z - RING.r)) < 1e-6)
  const shootout = data.missions.missions.find(({ id }) => id === 'shootout'), at = shootout.marker || shootout.at
  assert.ok(Math.abs(at.x - GATE.x) < GATE.half - 3, 'the marker is between the towers')
  for (const c of bowl.solids) assert.ok(inside(c, at.x, at.z) < -4, `${c.tag} crowds the gate`)
})

test('through the gate: the picture hangs in front of its light, and the grass is lit green', () => {
  assert.deepEqual(cells.tunnel.slice(2), [VIEW.w, VIEW.h])
  assert.ok(Math.abs(DOORS.w / DOORS.h - VIEW.w / VIEW.h) < 0.01, 'the picture is not stretched')
  const quads = (g, keep) => { const p = g.attributes.position, out = []; for (let i = 0; i < p.count; i += 4) { const at = [0, 1, 2, 3].map(j => [p.getX(i + j), p.getY(i + j), p.getZ(i + j)]), lo = k => Math.min(...at.map(v => v[k])), hi = k => Math.max(...at.map(v => v[k])); const q = { x0: lo(0), x1: hi(0), y0: lo(1), y1: hi(1), z: lo(2) }; if (hi(2) - q.z < 1e-4 && keep(q)) out.push(q) } return out }
  const doorway = q => q.z > GATE.z && q.z < GATE.z + 0.5 && q.x1 - q.x0 > 3 && q.x0 > GATE.x - 8 && q.x1 < GATE.x + 8 && q.y1 < 12
  const [picture, ...more] = quads(matchDayPaint(blocks.vertexLighting), doorway), lights = quads(bowl.set.emissive.build(), doorway)
  assert.equal(more.length, 0); assert.equal(lights.length, 3)
  for (const l of lights) {
    assert.ok(l.z > picture.z + 0.02 && l.z < picture.z + 0.12, 'just behind the paint')
    assert.ok(l.x0 >= picture.x0 - 0.01 && l.x1 <= picture.x1 + 0.01 && l.y0 >= picture.y0 - 0.01 && l.y1 <= picture.y1 + 0.01, 'inside the frame')
  }
  // The green is as tall as the grass, and stops where the grass does.
  const px = (picture.y1 - picture.y0) / VIEW.h, green = lights.find(l => Math.abs(l.y1 - l.y0 - (VIEW.floor - VIEW.grass) * px) < 0.01)
  assert.ok(green && Math.abs(green.y1 - (picture.y1 - VIEW.grass * px)) < 0.01)
})

test('silos: the radio moves them, silence is the tide, and nothing asks for more than ten numbers', () => {
  const max = beat => harborLevels(beat, 9), all = []
  for (let b = 0; b < 8; b += 0.05) { const l = max(b); all.push([...l]); assert.equal(l.length, BARS); for (const v of l) assert.ok(v >= 0 && v <= 1) }
  // On the beat the low end is up; just before the next one it has dropped.
  assert.ok(harborLevels(4, 9)[0] > harborLevels(4.9, 9)[0] + 0.3)
  // The middle answers on two and four.
  assert.ok(harborLevels(5, 9)[4] > harborLevels(4, 9)[4] + 0.3)
  // Quiet: slow, small, and never flat.
  const rest = [0, 0.1].map(t => [...harborLevels(null, 20 + t)])
  for (let i = 0; i < BARS; i++) assert.ok(Math.abs(rest[0][i] - rest[1][i]) < 0.02 && rest[0][i] > 0.08 && rest[0][i] < 0.6)
  assert.ok(new Set(rest[0].map(v => v.toFixed(2))).size > 4)
  // Reduced motion never jumps.
  for (let b = 0; b < 4; b += 0.05) assert.ok(Math.abs(harborLevels(b, 9, undefined, { calm: true })[0] - harborLevels(b + 0.05, 9, undefined, { calm: true })[0]) < 1e-6)
})

test('the meter is one mesh on the silos and goes out with the power', () => {
  const g = meterGeometry(), { position, bar } = g.attributes
  assert.ok(g.index.count / 3 <= 1300)
  for (let i = 0; i < position.count; i++) {
    const { x, z } = siloAt(Math.round(bar.getX(i)))
    assert.ok(Math.abs(Math.hypot(position.getX(i) - x, position.getZ(i) - z) - SILOS.r - 0.07) < 1e-3)
    assert.ok(position.getX(i) < x && bar.getY(i) > 0 && bar.getY(i) < 1)
  }
  const root = new THREE.Group(), mesh = initHarborMeter({ root, glow: { color: new THREE.Color(2.7, 2.7, 2.7) } })
  assert.equal(root.children.length, 1)
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }
  mesh.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader, /vLit = step/); assert.match(shader.fragmentShader, /vLit > 0\.5/); assert.match(shader.fragmentShader, /uCut > 0\.5/)
  assert.equal(shader.uniforms.uLevels.value.length, BARS)
  data.state = undefined
  stepHarborMeter()
  assert.equal(harborMeterSnapshot().levels.length, BARS)
})

test('in a power cut the silos go out, and come back as the lights reach them', () => {
  const root = new THREE.Group(), here = { x: 560, z: 240 }, { bounds, id } = hook.district
  initHarborMeter({ root, glow: { color: { r: 1.9 } } })
  Object.assign(state.player, here); state.interior = null
  const lit = () => { stepHarborMeter(); return harborMeterSnapshot().levels.filter(v => v > 0).length }
  assert.equal(lit(), BARS)
  cutPower(root, new THREE.MeshBasicMaterial(), [{ id, bounds, x: 556.5, z: 135.4 }])
  assert.equal(lit(), 0)
  feedDistrict(id)
  const seen = new Set([0])
  for (let i = 0; i < 60 * 40 && lit() < BARS; i++) { updateCityPower(1 / 60, here); seen.add(lit()) }
  assert.ok(seen.has(BARS) && seen.size > 4, [...seen].join())
  restorePower()
  assert.equal(lit(), BARS)
})

test('the paint is one canvas and one material for both neighborhoods', t => {
  let sheets = 0
  globalThis.document = { createElement: () => { sheets++; const ctx = new Proxy({}, { get: () => () => {}, set: () => true }); return { getContext: () => ctx } } }
  t.after(() => { delete globalThis.document })
  const { group, dispose } = buildGroundsPaint(blocks.vertexLighting, { small: true })
  assert.equal(sheets, 1)
  assert.deepEqual(group.children.map(({ name }) => name), ['grounds-paint:red-hook', 'grounds-paint:match-day'])
  assert.equal(new Set(group.children.map(({ material }) => material)).size, 1)
  assert.equal(group.children[0].material.map.image.width, SHEET_SIZE / 2)
  dispose()
})

test('the ship is out of reach and out of the way', () => {
  assert.ok(SHIP.x - SHIP.wide / 2 > world.bounds.maxX, 'she lies outside the sea wall')
  assert.ok(!hook.solids.some(c => c.x > world.bounds.maxX))
})

test('nothing as big as a car park is laid in the asphalt of the street', async () => {
  // On Performance that tile is nearly black, and a phone shows a hole where the lot should be.
  const { buildStreets } = await import('../gen/world.js'), asked = new Set(), atlas = { ...atlasFor(), uv: name => { asked.add(name); return { name } } }
  buildHarborYard(makeBuilderSet(blocks.vertexLighting, atlas), atlas, props); buildMatchDay(makeBuilderSet(blocks.vertexLighting, atlas), atlas, props)
  for (const { id } of world.districts) buildStreets(makeBuilderSet(blocks.vertexLighting, atlas), atlas, props, world, id)
  assert.ok(asked.has('sidewalk') && !asked.has('road'))
  for (const [id, { ground }] of Object.entries(blocks.districts)) assert.notEqual(ground?.tile, 'road', id)
})
