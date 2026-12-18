import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { riverArrival, riverContext, riverLanding } from '../game/landing-core.js'
import { createRiverTrip } from '../game/landing.js'
import { windowArrival } from '../game/loft-controls-core.js'
import { mapPlaces } from '../game/minimap-details.js'
import { parkColliders } from '../game/park-core.js'

globalThis.location = { search: '?entry=river' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 390, height: 844 }
const { query } = await import('../engine/state.js')
const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildLandmarks } = await import('../gen/world.js')
const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'))
const world = read('world')
const stop = riverLanding(world)
const walker = player => ({ mode: 'foot', player, mission: { active: false } })

test('the river link faces the sign within boarding range, without changing a save or invitation', () => {
  assert.deepEqual(mapPlaces(world).filter(p => p.kind === 'boat'), [{ ...stop, kind: 'boat', label: 'East River Landing' }])
  const arrival = riverArrival(world, query, [{ valid: false }])
  assert.ok(Math.cos(arrival.yaw) < 0 && arrival.z > stop.z)
  assert.equal(riverContext(walker(arrival), stop)?.label, 'BOARD')
  assert.equal(riverArrival(world, query, [{ valid: false }, { valid: true }]), null)
  assert.equal(riverArrival(world, { ...query, to: 'friend' }, []), null)
  assert.equal(riverArrival(world, { fromWindow: true }, []), null)
  assert.equal(windowArrival(world, query, []), null)
})

test('walk up to board on foot and leave other activities intact', () => {
  const state = walker(stop)
  const action = riverContext(state, stop)
  assert.equal(action.key, 'E')
  assert.equal(action.kind, 'river')
  assert.equal(riverContext(state, null), null)
  assert.equal(riverContext({ ...state, mode: 'vehicle' }, stop), null)
  assert.equal(riverContext({ ...state, interior: 'club-floor' }, stop), null)
  assert.equal(riverContext({ ...state, mission: { active: true } }, stop), null)
  assert.equal(riverContext(walker({ ...stop, x: NaN }), stop), null)
  assert.equal(riverContext(walker({ ...stop, x: stop.x + action.radius + .01 }), stop), null)
})

test('the window opens onto a clear walk to the sign with the original rail and triangle budget', () => {
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_r, u, v) => [u, v] }
  const set = makeBuilderSet({}, atlas)
  const promenade = { ...world, landmarks: world.landmarks.filter(p => p.id === 'promenade') }
  const rail = buildLandmarks(set, atlas, read('props'), promenade, 'heights')
  assert.deepEqual(rail, [{ type: 'box', x: -410, z: -439.6, hx: 210, hz: .6, tag: 'railing' }])
  assert.ok(set.emissive.triangleCount > 0, 'the sign face must be present')
  assert.ok(set.triangleCount <= 1286, 'the original ground, 106 posts and handrail')
  const collision = new CollisionWorld()
  collision.addAll(rail)
  collision.addAll(parkColliders())
  const spawn = riverArrival(world, query, [])
  assert.equal(resolveCircle(collision, spawn.x, spawn.z, .55).hit, false)
  const start = windowArrival(world, { fromWindow: true }, [])
  const end = moveCircle(collision, start.x, start.z, stop.x - start.x, stop.z - start.z, .45)
  assert.equal(end.hit, false)
  assert.equal(riverContext(walker(end), stop)?.kind, 'river')
  assert.equal(moveCircle(collision, end.x, end.z, 0, -5, .45).hit, true)
})

function pending() {
  let release
  const promise = new Promise(resolve => { release = resolve })
  return { promise, release }
}

function visit(load, canStart) {
  const events = []
  let cancel
  const trip = createRiverTrip({
    load,
    canStart,
    pause: () => events.push('pause'),
    loading: stop => {
      cancel = stop
      events.push('loading')
      return () => events.push('hide')
    },
    resume: () => events.push('resume'),
    failed: () => events.push('failed'),
  })
  return { trip, events, cancel: () => cancel() }
}

test('one pause spans loading and the entire trip even when the button is pressed twice', async () => {
  const start = pending(), end = pending()
  const { trip, events } = visit(() => ({ openEastRiver() { start.release(); return end.promise } }))
  assert.deepEqual(events, [])
  const first = trip.board()
  assert.equal(await trip.board(), false)
  await start.promise
  assert.equal(trip.active, true)
  assert.deepEqual(events, ['pause', 'loading', 'hide'])
  end.release()
  assert.equal(await first, true)
  assert.equal(trip.active, false)
  assert.deepEqual(events, ['pause', 'loading', 'hide', 'resume'])
})

test('cancelling a slow import returns to the street and a late response cannot steal focus', async () => {
  const slow = pending()
  const { trip, events, cancel } = visit(() => slow.promise)
  const first = trip.board()
  cancel()
  assert.equal(await first, false)
  let visits = 0
  slow.release({ openEastRiver() { visits++ } })
  assert.equal(await trip.board(), true)
  assert.equal(visits, 1)
  assert.deepEqual(events, ['pause', 'loading', 'hide', 'resume', 'pause', 'loading', 'hide', 'resume'])
})

test('graphics recovery aborts an active ride and releases the city', async () => {
  const ready = pending()
  const { trip, events } = visit(() => ({
    openEastRiver({ signal }) {
      ready.release(signal)
      return new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))
    },
  }))
  const result = trip.board()
  const signal = await ready.promise
  trip.abort()
  assert.equal(signal.aborted, true)
  assert.equal(await result, false)
  assert.equal(trip.active, false)
  assert.deepEqual(events, ['pause', 'loading', 'hide', 'resume'])
})

test('a boat cannot start underneath a desktop hidden while the game loads', async () => {
  const slow = pending()
  let active = true, visits = 0
  const { trip, events } = visit(() => slow.promise, () => active)
  const result = trip.board()
  active = false
  slow.release({ openEastRiver() { visits++ } })
  assert.equal(await result, false)
  assert.equal(visits, 0)
  assert.deepEqual(events, ['pause', 'loading', 'hide', 'resume'])
})

test('failed import and failed launch both remove the loading screen and resume once', async () => {
  for (const load of [
    () => Promise.reject(new Error('offline')),
    () => ({ openEastRiver: () => Promise.reject(new Error('context lost')) }),
  ]) {
    const { trip, events } = visit(load)
    assert.equal(await trip.board(), false)
    assert.equal(trip.active, false)
    assert.deepEqual(events.toSorted(), ['failed', 'hide', 'loading', 'pause', 'resume'])
    assert.equal(events.at(-1), 'resume')
  }
})

test('the pier and phone share a catch log and best run only within one city visit', async () => {
  const logs = []
  const board = () => visit(() => ({ openEastRiver({ log }) { logs.push(log) } })).trip
  const trip = board()
  await trip.board()
  logs[0].catches.set('Bluefish', 48)
  logs[0].best = 52
  await trip.board()
  assert.equal(logs[1].catches.get('Bluefish'), 48)
  assert.equal(logs[1].best, 52)
  await board().board()
  assert.equal(logs[2].catches.size, 0)
  assert.equal(logs[2].best, null)
})
