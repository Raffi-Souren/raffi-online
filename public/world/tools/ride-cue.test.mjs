import assert from 'node:assert/strict'
import test from 'node:test'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 800 }
const { clearOf, pastMap } = await import('../game/ride-cue.js')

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

test('at the side of the screen the tag never sits on the map', () => {
  // A computer: the map is at the bottom left, the car behind you to the left.
  const wide = { top: 0, bottom: 640 }, low = { left: 12, right: 170, top: 410, bottom: 600, width: 158 }
  const above = pastMap(464, 28, low, wide)
  assert.ok(above + 14 <= low.top && above > 340, 'just above it')
  assert.equal(pastMap(300, 28, low, wide), 300, 'already clear')
  // A phone held upright: the map is at the top left, so it goes below.
  const tall = { top: 0, bottom: 780 }, high = { left: 10, right: 130, top: 90, bottom: 210, width: 120 }
  const below = pastMap(150, 28, high, tall)
  assert.ok(below - 14 >= high.bottom && below < 260, 'just below it')
  assert.equal(pastMap(150, 28, undefined, tall), 150)
  assert.equal(pastMap(150, 28, { top: 0, bottom: 0, width: 0 }, tall), 150, 'a hidden map takes no room')
})
