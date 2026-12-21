import assert from 'node:assert/strict'
import test from 'node:test'

// input.js looks at the device as it loads.
globalThis.window = new EventTarget()
globalThis.location = { search: '' }
globalThis.screen = { width: 390, height: 844 }
globalThis.matchMedia = () => ({ matches: false })
const { pollPanelPad } = await import('../engine/input.js')

test('a panel hears a pad once per press and release, with the stick and the D-pad as directions', t => {
  const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [pad] } })
  t.after(() => previous ? Object.defineProperty(globalThis, 'navigator', previous) : delete globalThis.navigator)
  const hold = (index, pressed) => { pad.buttons[index] = { pressed, value: +pressed } }
  const poll = () => { const { down, up } = pollPanelPad(); return { down, up } }

  poll()
  hold(0, true)
  assert.deepEqual(poll(), { down: ['action'], up: [] })
  assert.deepEqual(poll(), { down: [], up: [] }, 'held is not pressed again')
  hold(0, false)
  assert.deepEqual(poll(), { down: [], up: ['action'] })
  hold(14, true); hold(12, true)
  assert.deepEqual(poll().down.sort(), ['left', 'up'])
  // The stick leaning the same way as the D-pad is one direction, not two.
  pad.axes[0] = -1
  assert.deepEqual(poll().down, [])
  hold(14, false); hold(12, false)
  assert.deepEqual(poll().up, ['up'])
  pad.axes[0] = 0.3
  assert.deepEqual(poll(), { down: [], up: ['left'] }, 'a light lean is not a press')
  assert.ok(pollPanelPad().move.x > 0, 'but it still reaches panels that slide')
})
