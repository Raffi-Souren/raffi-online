import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { BOOKINGS, clubAction, clubBar, clubChart, clubGuests, settleBooking, readClubRecord } from '../game/club-core.js'
import { createSet, lengthBeats, stepSet, tapLane, setSummary } from '../game/set-time-core.js'
import { SONG, INSTRUMENTS, songChart } from '../game/set-time-song.js'

test('return bookings use distinct patterns, scored notes match the audible hits and a held room pays', () => {
  assert.equal(new Set(BOOKINGS.map(s => s.bpm)).size, 4)
  const charts = new Set()
  for (const slot of BOOKINGS) {
    const notes = clubChart(slot)
    charts.add(JSON.stringify(notes))
    assert.equal(clubBar(slot, -1).length, 4)
    for (const note of notes) {
      const events = clubBar(slot, Math.floor(note.beat / 4))
      assert.ok(events.some(e => e.beat === note.beat && INSTRUMENTS[e.part]?.lane === note.lane))
      assert.ok(events.every(e => e.hz.every(hz => hz === null || hz > 0 && Number.isFinite(hz))))
    }
    if (slot.id === SONG.id) assert.deepEqual(notes.map(({ beat, lane }) => ({ beat, lane })), songChart())
    const set = { ...createSet(slot), notes }
    for (const note of notes) tapLane(set, note.lane, note.beat)
    stepSet(set, lengthBeats(set))
    assert.equal(set.status, 'cleared')
    assert.equal(set.perfect, notes.length)
    const first = settleBooking(slot, setSummary(set), {})
    assert.equal(first.cash, slot.fee)
    assert.equal(first.record, true)
    const next = settleBooking(slot, { status: 'cleared', score: 15 }, first.best)
    assert.equal(next.record, false)
    assert.equal(next.best[slot.id], set.score)
    assert.deepEqual(readClubRecord(JSON.stringify(next.best)), next.best)
    const ignored = { ...createSet(slot), notes }
    stepSet(ignored, lengthBeats(ignored))
    assert.equal(ignored.status, 'emptied')
    assert.equal(settleBooking(slot, setSummary(ignored), {}), null)
    assert.equal(settleBooking(slot, { status: 'walked', score: 20 }, {}), null)
  }
  assert.equal(charts.size, BOOKINGS.length)
  for (const broken of [null, '}', '{"stoop":-3,"lorimer":"3","fake":23}']) assert.deepEqual(readClubRecord(broken), {})
})

test('opening the booth needs Set Time, dancing does not, and neither can override a job or the exit', () => {
  const at = { x: 0, z: -20.3 }
  assert.equal(clubAction(at, false, false).label, 'INFO')
  assert.equal(clubAction(at, true, false).label, 'SPIN')
  assert.equal(clubAction(at, true, true), null)
  assert.equal(clubAction({ x: 0, z: 2 }, false, false).label, 'DANCE')
  assert.equal(clubAction({ x: 0, z: 34 }, true, false), null)
  assert.equal(clubAction({ x: -8, z: 2 }, true, false), null)
})

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
globalThis.screen = { width: 390, height: 844 }
const { buildInterior } = await import('../gen/interiors.js')
const { data, state } = await import('../engine/state.js')
const { createActorBatcher } = await import('../engine/actor-batching.js')
const { resolveCircle } = await import('../engine/physics.js')
const { boothView, enterClub, updateClub, leaveClub } = await import('../game/club.js')
for (const id of ['world', 'blocks', 'npcs', 'props']) data[id] = JSON.parse(fs.readFileSync(new URL('../data/' + id + '.json', import.meta.url)))

test('guests move in batches only inside, room reuses its guests and the entrance-to-booth aisle stays clear', () => {
  const scene = new THREE.Scene()
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const material = new THREE.MeshBasicMaterial()
  const materials = { opaque: material, actor: material, alpha: material, emissive: material }
  const spec = data.world.interiors.find(s => s.id === 'club-floor')
  const room = buildInterior(spec, atlas, materials, data.props, data.blocks.vertexLighting)
  room.group.visible = true
  state.interior = spec
  scene.add(room.group)
  for (let z = -20; z <= 36; z++) assert.equal(resolveCircle(room.collision, 0, z, .45).hit, false)
  for (const guest of clubGuests()) {
    assert.equal(resolveCircle(room.collision, guest.x, guest.z, .31).hit, false)
    if (guest.role === 'dance') assert.ok(Math.abs(guest.x) >= 2)
  }
  const batcher = createActorBatcher(scene)
  state.mission.active = 'set-time'
  enterClub(room, materials, atlas, false)
  const crowd = room.club.guests
  assert.equal(crowd.length, 32)
  batcher.update()
  assert.equal(batcher.stats.visible, 32)
  assert.ok(batcher.stats.batches <= 4)
  assert.ok(batcher.stats.triangles + room.triangles < 150000)
  const before = crowd[2].mesh.userData.instancePose.slice()
  state.radio.beatPhase = .25
  updateClub(room)
  assert.notDeepEqual(crowd[2].mesh.userData.instancePose, before)
  const home = crowd.map(g => g.mesh.position.clone())
  const booth = boothView(room, { beat: 4, energy: 1, cheer: true }, 390 / 844)
  assert.ok(booth.isPerspectiveCamera)
  assert.equal(room.club.patches.count, crowd.length)
  for (const [i, { mesh }] of crowd.entries()) {
    assert.equal(resolveCircle(room.collision, mesh.position.x, mesh.position.z, .31).hit, false)
    for (const peer of crowd.slice(i + 1)) assert.ok(peer.mesh.position.distanceTo(mesh.position) > .46)
  }
  updateClub(room)
  assert.deepEqual(crowd.map(g => g.mesh.position), home)
  leaveClub()
  room.group.visible = false
  batcher.update()
  assert.equal(batcher.stats.visible, 0)
  room.group.visible = true
  enterClub(room, materials, atlas, true)
  assert.equal(room.club.guests, crowd)
  leaveClub()
  batcher.dispose()
})

test('the dance floor and booth lights answer hit streaks, then cool off after a miss', async () => {
  const { floorResponse } = await import('../game/club-core.js')
  const first = floorResponse({ crowd: .85, combo: 0 }, 0)
  const hot = floorResponse({ crowd: .85, combo: 8 }, 4)
  assert.ok(hot.energy > first.energy)
  assert.equal(first.cheer, false)
  assert.equal(hot.cheer, true)
  assert.equal(floorResponse({ crowd: .85, combo: 8 }, 6).cheer, false)
  assert.equal(floorResponse({ crowd: .85, combo: 0 }, 8).cheer, false)
  assert.equal(floorResponse({ crowd: 1, combo: 100 }, 16).energy, 1)
})
