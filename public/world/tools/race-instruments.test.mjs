import assert from 'node:assert/strict'
import test from 'node:test'

class Surface extends EventTarget {
  hidden = true
  dataset = {}
  firstChild = {}
  style = { setProperty(key, value) { this[key] = value } }
  classList = { add() {}, remove() {}, toggle() {} }
  setPointerCapture() {}
  setAttribute(name, value) { this[name] = value }
  getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 200 } }
}
globalThis.window = new Surface()
globalThis.document = new Surface()
globalThis.location = { search: '' }
globalThis.screen = { width: 375, height: 507 }
globalThis.matchMedia = () => ({ matches: true })
window.devicePixelRatio = 2

const { state } = await import('../engine/state.js')
const { initHud, updateHud } = await import('../game/hud.js')
const { initInput, input, updateInput } = await import('../engine/input.js')
const { openNitro } = await import('../game/drive-bonus-core.js')
const speedo = new Surface(), hicks = new Surface(), sprint = new Surface(), button = new Surface()
const gear = new Surface(), nitro = new Surface(), limit = new Surface()
document.getElementById = id => ({ hicks, 'sprint-cancel': sprint, 'btn-nitro': button })[id]
speedo.querySelector = id => ({ '#gear': gear, '#nitro': nitro, '#race-limit': limit })[id]
const zone = new Surface(), action = new Surface()
initInput({ canvas: new Surface(), zone, action, base: new Surface(), knob: new Surface() })
initHud({ speedo }, { segments: [
  { ax: 0, bx: 100, az: 0, horizontal: true, lanes: 2 },
  { ax: 0, bx: 100, az: 100, horizontal: true, lanes: 4 },
  { ax: 0, bx: 100, az: 200, horizontal: true, lanes: 1, local: true },
] })
Object.assign(state, { mode: 'vehicle', ready: true, paused: false, frame: 60 })
function display(overrides = {}) {
  const ride = { kind: 'car', gear: 3, speed: 14, nitro: .72, ...overrides }
  state.player.speed = ride.speed
  updateHud(1 / 60, ride)
  return ride
}
function pointer(target, type, pointerId, clientX = 60, clientY = 80) {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { button: 0, pointerId, clientX, clientY }))
}

test('race instruments follow the street, gear and charge, then leave the normal speedometer alone', () => {
  hicks.hidden = false
  hicks.dataset.stage = 'ready'
  Object.assign(state.player, { x: 10, z: 0 })
  display({ speed: 0 })
  assert.equal(limit.hidden, false)
  assert.equal(limit.textContent, '25')
  assert.equal(button.hidden, true, 'keep Exit available at rest')
  hicks.dataset.stage = 'racing'
  display()
  assert.equal(speedo.firstChild.nodeValue, '31 ')
  assert.equal(gear.textContent, '3')
  assert.equal(nitro['aria-valuenow'], '72')
  assert.equal(button.hidden, false)
  assert.equal(limit.dataset.over, 'true')
  state.player.z = 100
  display()
  assert.equal(limit.textContent, '35')
  assert.equal(limit.dataset.over, 'false')
  state.player.z = 200
  display()
  assert.equal(limit.textContent, '15')
  for (const condition of [{ speed: -.9 }, { speed: .8 }, { nitro: .05 }, { damage: 1 }]) {
    display(condition)
    assert.equal(button.hidden, true)
  }
  for (const stage of ['finish', 'miss']) {
    hicks.dataset.stage = stage
    display()
    assert.ok(button.hidden && limit.hidden && !speedo.hidden)
  }
  hicks.hidden = true
  hicks.dataset.stage = 'racing'
  display()
  assert.ok(button.hidden && limit.hidden && !speedo.hidden)
})

test('hold Nitro and steer together, cancel without losing Gas, and never relaunch on a refill', () => {
  hicks.hidden = false
  hicks.dataset.stage = 'racing'
  const ride = display()
  pointer(zone, 'pointerdown', 1)
  pointer(zone, 'pointermove', 1, 150)
  pointer(button, 'pointerdown', 2)
  updateInput('vehicle', 'car')
  assert.ok(input.drive.x > .9)
  assert.ok(openNitro(ride, input, input.boost))
  pointer(action, 'pointerdown', 3)
  pointer(button, 'pointercancel', 2)
  updateInput('vehicle', 'car')
  assert.equal(input.boost, false)
  assert.equal(input.throttle, 1)
  pointer(action, 'pointermove', 3, 60, 20)
  updateInput('vehicle', 'car')
  assert.ok(openNitro(ride, input, input.boost))
  pointer(action, 'pointerup', 3)
  pointer(button, 'pointerdown', 4)
  display({ nitro: .04 })
  updateInput('vehicle', 'car')
  display()
  updateInput('vehicle', 'car')
  assert.equal(input.boost, false)
  assert.equal(input.throttle, 0)
  pointer(zone, 'pointerup', 1)
})

test('Harbor Sprint also offers the pedal and releases a keyboard hold at the finish', () => {
  hicks.hidden = true
  sprint.hidden = false
  sprint.dataset.stage = 'racing'
  const ride = display()
  assert.ok(!button.hidden && !limit.hidden)
  button.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space' }))
  updateInput('vehicle', 'car')
  assert.ok(openNitro(ride, input, input.boost))
  sprint.dataset.stage = 'won'
  display()
  updateInput('vehicle', 'car')
  assert.ok(button.hidden && limit.hidden && !input.boost)
  assert.equal(input.throttle, 0)
})
