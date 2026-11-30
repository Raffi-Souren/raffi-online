import assert from 'node:assert/strict'
import test from 'node:test'
const { deadzone, readPad, firstPad, PAD_BUTTONS, PAD_DEADZONE } = await import('../engine/gamepad-core.js')
const pad = (over = {}) => ({ connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...over })

test('a radial deadzone that still reaches full travel', () => {
  assert.deepEqual(deadzone(0.1, 0.1), { x: 0, y: 0 })
  const full = deadzone(1, 0)
  assert.ok(Math.abs(full.x - 1) < 1e-9 && full.y === 0)
  const half = deadzone(0, 0.6)
  assert.ok(half.y > 0 && half.y < 0.6, 'rescaled from the edge of the zone')
  assert.ok(Math.hypot(...Object.values(deadzone(0.8, 0.8))) <= 1 + 1e-9)
  assert.equal(PAD_DEADZONE > 0.1 && PAD_DEADZONE < 0.3, true)
})

test('sticks: left moves (up is away from the viewer), right looks; triggers are pedals', () => {
  const read = readPad(pad({ axes: [0, -1, 0.5, 0], buttons: pad().buttons.map((b, i) => (i === 7 ? { pressed: true, value: 0.8 } : i === 6 ? { pressed: false, value: 0.03 } : b)) }))
  assert.ok(read.move.y > 0.99 && read.move.x === 0)
  assert.ok(read.look.x > 0)
  assert.equal(read.gas, 0.8)
  assert.equal(read.brake, 0, 'a resting trigger reads zero')
  assert.equal(read.active, true)
})

test('buttons become the same actions as the keyboard', () => {
  const buttons = pad().buttons.map((b, i) => ([0, 2, 9].includes(i) ? { pressed: true, value: 1 } : b))
  const read = readPad(pad({ buttons }))
  assert.deepEqual([...read.held].sort(), ['action', 'pause', 'punch'])
  assert.equal(PAD_BUTTONS[0], 'action'); assert.equal(PAD_BUTTONS[5], 'handbrake'); assert.equal(PAD_BUTTONS[8], 'phone')
})

test('only connected, standard pads count', () => {
  assert.equal(readPad(null).active, false)
  assert.equal(readPad(pad({ connected: false, axes: [1, 0, 0, 0] })).active, false)
  assert.equal(readPad(pad({ mapping: 'xr-standard', axes: [1, 0, 0, 0] })).active, false)
  assert.equal(firstPad([null, pad({ connected: false }), pad({ id: 'b' })]).id, 'b')
  assert.equal(readPad(pad()).active, false, 'an idle pad is idle')
})
