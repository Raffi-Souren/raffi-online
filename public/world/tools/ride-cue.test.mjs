import assert from 'node:assert/strict'
import test from 'node:test'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 800 }
const { clearOf } = await import('../game/ride-cue.js')

test('the first HOP IN tag drops below the garage shortcut instead of hiding behind it', () => {
  // As drawn at 1280 x 800, the first thing a new player sees on a computer.
  const tag = { width: 74, height: 38 }, garage = { left: 1144, right: 1258, top: 334, bottom: 372, width: 114 }
  const y = clearOf(1196, 380, tag, garage)
  assert.ok(y - tag.height >= garage.bottom, 'the whole tag is below the shortcut')
  assert.ok(y - 380 < 60, 'and still on the car')
  assert.equal(clearOf(900, 380, tag, garage), 380, 'beside it')
  assert.equal(clearOf(1196, 300, tag, garage), 300, 'above it')
  assert.equal(clearOf(1196, 480, tag, garage), 480, 'below it')
  assert.equal(clearOf(1196, 380, tag, { left: 0, right: 0, top: 0, bottom: 0, width: 0 }), 380, 'no shortcut on screen')
  assert.equal(clearOf(1196, 380, tag, undefined), 380)
})
