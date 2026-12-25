import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { DANCERS } from '../game/dj-gig-core.js'
import { offerFrom, postAt, talkTo, emptyMemory } from '../game/regulars-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { buildInterior } = await import('../gen/interiors.js')
const { casaBar } = await import('../gen/casa.js')
const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'))
const looks = JSON.parse(fs.readFileSync(new URL('../data/looks.json', import.meta.url), 'utf8'))
const rooms = new Map(world.interiors.map((room) => [room.id, room]))

test('every shopfront opens a room or runs its action, from a doorstep in front of it', () => {
  assert.ok(world.storefronts.length >= 4)
  for (const front of world.storefronts) {
    assert.ok(front.interior || front.action, front.id)
    assert.ok(front.title && front.map, `${front.id} named on the sign and the map`)
    if (!front.interior) continue
    const room = rooms.get(front.interior)
    assert.ok(room, `${front.id} → ${front.interior}`)
    // The doorstep is a couple of metres out from the face, on the street side.
    const out = { x: Math.sin(front.ry || 0), z: Math.cos(front.ry || 0) }
    const along = (room.exit.x - front.x) * out.x + (room.exit.z - front.z) * out.z
    assert.ok(along > 0.5 && along < 3, `${front.id}: doorstep ${along.toFixed(2)} m out`)
    assert.ok(room.doorRadius >= 3 && room.doorRadius <= 6, `${front.id}: a door you have to walk up to`)
  }
  const thrift = world.storefronts.find((front) => front.style === 'thrift')
  assert.equal(Math.round(thrift.z / 10), Math.round(world.roadGraph.arterials.zs[world.roadGraph.streetNames.zs.indexOf('ATLANTIC AVE')] / 10) - 1, 'the thrift is on Atlantic Ave')
})

test('shop spots sit inside their rooms and every shop has something on its shelves', () => {
  const kinds = new Set()
  for (const room of world.interiors) {
    for (const spot of room.spots || []) {
      kinds.add(spot.kind)
      const b = room.bounds
      assert.ok(spot.x > b.minX && spot.x < b.maxX && spot.z > b.minZ && spot.z < b.maxZ, `${room.id}/${spot.kind} inside`)
      assert.ok(spot.radius > 0.8 && spot.prompt && spot.label)
    }
  }
  for (const kind of ['barber', 'thrift', 'consignment', 'mirror']) assert.ok(kinds.has(kind), kind)
  for (const shop of ['barber', 'thrift', 'consignment']) {
    const priced = Object.values(looks).flatMap((list) => (list && typeof list === 'object' ? Object.values(list) : [])).filter((piece) => piece?.shop === shop)
    assert.ok(priced.length >= 3, `${shop} stocked`)
  }
})

test('the train goes somewhere with no street door, and back', () => {
  const barn = world.interiors.find((room) => room.train)
  assert.ok(barn, 'a room reached by train')
  assert.ok(world.storefronts.some((front) => front.action === 'train'), 'a station on the street')
})

test('the shops that talk to you have somebody in them, clear of the furniture, the till and the way out', () => {
  const { people, talkRadius } = read('regulars')
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v] }
  const material = new THREE.MeshBasicMaterial()
  const materials = { opaque: material, emissive: material, alpha: material, actor: material }
  for (const [id, name] of [['barber', 'DRE'], ['thrift', 'PILAR'], ['venue', 'MARISOL']]) {
    const room = rooms.get(id), who = people.find((person) => person.name === name)
    assert.ok(who, name + ' works at ' + id)
    // The door is never locked, so there is always somebody to open it for.
    for (let hour = 0; hour < 24; hour++) assert.equal(postAt(who, hour)?.room, id, name + ' at ' + hour)
    const post = postAt(who, 12), away = (at) => Math.hypot(at.x - post.x, at.z - post.z)
    assert.ok(away(room.spawn) > talkRadius + 1, name + ' leaves you the door')
    for (const spot of room.spots || []) assert.ok(away(spot) > 0.9, name + ' keeps clear of ' + spot.prompt)
    const { colliders } = buildInterior(room, atlas, materials, read('props'), read('blocks').vertexLighting)
    for (const c of colliders) {
      const gap = c.type === 'circle' ? Math.hypot(post.x - c.x, post.z - c.z) - c.r
        : Math.hypot(Math.max(0, Math.abs(post.x - c.x) - c.hx), Math.max(0, Math.abs(post.z - c.z) - c.hz))
      assert.ok(gap > 0.24, `${name} stands ${gap.toFixed(2)} m from the ${c.tag}`)
    }
  }
})

test('Casa Estrella keeps the floor clear to dance, and you order across the bar', () => {
  const room = rooms.get('venue'), { people, talkRadius } = read('regulars'), her = postAt(people.find((p) => p.id === 'marisol'), 12)
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v] }, material = new THREE.MeshBasicMaterial()
  const built = buildInterior(room, atlas, { opaque: material, emissive: material, alpha: material, actor: material }, read('props'), read('blocks').vertexLighting)
  const gap = (x, z) => Math.min(...built.colliders.map((c) => c.type === 'circle' ? Math.hypot(x - c.x, z - c.z) - c.r : Math.hypot(Math.max(0, Math.abs(x - c.x) - c.hx), Math.max(0, Math.abs(z - c.z) - c.hz))))
  for (const [x, z] of DANCERS) assert.ok(gap(x, z) > 0.4, `the dancer at ${x}, ${z} has ${gap(x, z).toFixed(2)} m`)
  // From the door to the decks, and from the door to the bar.
  const order = { x: casaBar(room.bounds).stool, z: her.z }
  assert.ok(Math.hypot(order.x - her.x, order.z - her.z) < talkRadius - 0.5, 'close enough to order')
  for (const to of [{ x: 0, z: room.booth.z + 1.25 }, order]) for (let t = 0; t <= 1; t += 0.05) {
    const x = room.spawn.x + (to.x - room.spawn.x) * t, z = room.spawn.z + (to.z - room.spawn.z) * t
    assert.ok(gap(x, z) > 0.35, `the way is ${gap(x, z).toFixed(2)} m wide at ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
  assert.ok(built.triangles < 16_000, `${built.triangles} triangles`)
})

test('a taco has a price until you have played the patio, then never again', () => {
  const marisol = read('regulars').people.find((p) => p.id === 'marisol')
  for (const sets of [0, 1]) {
    const facts = { day: 'today', patioSets: sets }
    assert.equal(offerFrom(emptyMemory(), marisol, facts), null, 'a word first')
    const met = talkTo(emptyMemory(), marisol, facts).memory
    assert.equal(offerFrom(met, marisol, facts).prompt, sets ? 'TACO · ON THE HOUSE' : `TACO · $${read('life').prices.taco}`)
  }
})
