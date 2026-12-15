import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loftHint, onUpperLevel, windowArrival } from '../game/loft-controls-core.js'
import { LOFT } from '../game/loft-layout-core.js'
import { parkColliders } from '../game/park-core.js'

test('only a new window departure starts at the bridge railing', () => {
  const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)))
  const query = { fromWindow: true }
  assert.equal(windowArrival(world, {}, []), null)
  assert.equal(windowArrival(world, query, [{ valid: false }, { valid: true }]), null)
  assert.equal(windowArrival(world, { ...query, to: 'Ani' }, []), null)
  const arrival = windowArrival(world, query, [])
  const rail = world.landmarks.find(place => place.id === 'promenade').keepout
  assert.ok(arrival.x > rail.minX && arrival.x < rail.maxX)
  assert.ok(arrival.z > rail.minZ && arrival.z < rail.maxZ)
  assert.ok(Math.cos(arrival.yaw) < 0 && Math.sin(arrival.yaw) < 0)
  // The previous landing could see the river but spawned inside the
  // tennis fence. A straight walk inland must clear the net and gates.
  for (const c of parkColliders()) {
    if (c.z + (c.hz ?? c.r) < arrival.z || c.z - (c.hz ?? c.r) > rail.maxZ) continue
    assert.ok(Math.abs(arrival.x - c.x) > (c.hx ?? c.r) + 0.55, c.tag)
  }
})

test('rooftop and airborne actions stay separate from street contexts', () => {
  const player = { y: 8.25, traversal: { grounded: true, surface: 'loft' } }
  const state = { mode: 'foot', player }
  assert.equal(onUpperLevel(state), true)
  assert.equal(onUpperLevel({ ...state, mode: 'vehicle' }), false)
  assert.equal(onUpperLevel({ ...state, interior: {} }), false)
  player.traversal = { grounded: true, surface: null }
  assert.equal(onUpperLevel(state), false)
  player.traversal.grounded = false
  assert.equal(onUpperLevel(state), true)
})

test('nearby loft hints reflect the current input and stay out of normal play', () => {
  const hint = (extra, phone, pad) => loftHint({
    ...LOFT.center, traversal: { phase: 'ground', ...extra },
  }, phone, pad)
  assert.equal(hint({}), null)
  assert.equal(hint({ nearClimb: true }, true).key, 'CLIMB')
  assert.equal(hint({ nearBarrier: 'slide' }).key, 'Z')
  assert.equal(hint({ nearBarrier: 'slide' }, false, true).key, 'LT')
  assert.equal(hint({ phase: 'grab' }).key, 'SPACE')
  assert.equal(hint({ phase: 'air', nearBarrier: 'vault' }), null)
  assert.equal(loftHint({ x: 0, z: 0, traversal: { phase: 'grab' } }), null)
})
