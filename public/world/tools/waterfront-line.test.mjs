import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Group, Scene } from 'three'

globalThis.location = { search: '' }
globalThis.window = { devicePixelRatio: 1 }
globalThis.matchMedia = () => ({ matches: false })
const { data, state } = await import('../engine/state.js')
const { enterVehicle, exitVehicle, player } = await import('../game/player.js')
const { initHud } = await import('../game/hud.js')
const { initGigs, gigContext, startGig, gigSnapshot, dropGig, updateGigs } = await import('../game/gigs.js')

for (const name of ['life', 'vehicles']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'))
}
const line = data.life.gigs.find(gig => gig.id === 'skate-line')
const objective = {}
initHud({ objective })
player.group = new Group()

// Use the real mount and gig controller. The pure gig tests already supply
// the correct ride kind, bypassing the conversion from the player's saved ID.
function mount(id) {
  const vehicle = { ...data.vehicles.archetypes[id], archetypeId: id, ...line.start, yaw: 0 }
  assert.equal(enterVehicle(vehicle), true)
  return vehicle
}
initGigs({ scene: new Scene(), deliverRide(id) { mount(id); return null } })
test.beforeEach(() => Object.assign(state.player, line.start))
test.afterEach(() => {
  dropGig()
  exitVehicle()
})

function tick(frames = 1) {
  for (let i = 0; i < frames; i++) {
    state.time += 1 / 60
    state.frame++
    updateGigs(1 / 60)
  }
}

test('Jules’s starting ring cannot intercept a visit to Mae’s print table', () => {
  const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'))
  const mae = world.activityPlaces.find(place => place.kind === 'print').at
  const ring = gigContext()
  assert.equal(ring.target, 'skate-line')
  assert.ok(Math.hypot(ring.x - mae.x, ring.z - mae.z) > ring.radius + 3.5)
  for (const position of [mae, { x: -331, z: -404 }, { x: -333, z: -405 }]) {
    Object.assign(state.player, position)
    assert.equal(gigContext(), null)
  }
})

test('Waterfront Line counts the delivered board at the gate and keeps the run alive', () => {
  assert.equal(startGig(gigContext().target), null)
  assert.equal(state.player.vehicle, line.ride)
  Object.assign(state.player, line.stops[0])
  tick()
  assert.equal(gigSnapshot().step, 1, 'the first gate must count while mounted')
  assert.equal(state.navigation.waypoint.label, line.stops[1].label)
  tick(line.offRideSeconds * 60)
  assert.equal(gigSnapshot()?.step, 1, 'a mounted rider cannot time out as off-board')
  assert.doesNotMatch(objective.textContent, /GET BACK ON THE BOARD/)
})

test('starting the gig on a board keeps it, and actually leaving it still cancels the run', () => {
  const board = mount(line.ride)
  assert.equal(startGig(line.id), null)
  assert.equal(player.vehicle, board, 'already riding, no second delivery')
  assert.equal(exitVehicle(), true)
  Object.assign(state.player, line.stops[0])
  tick()
  assert.equal(gigSnapshot().step, 0)
  assert.match(objective.textContent, /GET BACK ON THE BOARD/)
  tick(line.offRideSeconds * 60)
  assert.equal(gigSnapshot(), null)
})
