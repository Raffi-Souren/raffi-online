import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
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
