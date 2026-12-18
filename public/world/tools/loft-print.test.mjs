import test from 'node:test'
import assert from 'node:assert/strict'
import { LOFT_KEY, LOFT_PRINT, loftFraming, readLoft, readLoftPrint } from '../game/loft-keeper-core.js'
import { LOFT_SPOTS } from '../game/loft-layout-core.js'

const taken = Date.UTC(2026, 11, 17)
const jpeg = 'data:image/jpeg;base64,/9j/2Q=='

test('only a small, local JPEG with a valid exposure time can replace the club print', () => {
  assert.deepEqual(readLoftPrint(JSON.stringify({ taken, jpeg })), { taken, jpeg })
  for (const bad of [null, 'bad', 'null', '{}', JSON.stringify({ taken: 1e20, jpeg })]) {
    assert.equal(readLoftPrint(bad), null)
  }
  for (const src of ['https://example.org/1.jpg', 'data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,notvalid', jpeg + '#', jpeg.repeat(2100)]) {
    assert.equal(readLoftPrint(JSON.stringify({ taken, jpeg: src })), null)
  }
})

test('portrait and landscape use the same 44° vertical field inside the 4:3 print', () => {
  for (const [width, height] of [[960, 540], [390, 844], [320, 568], [1280, 800], [640, 480]]) {
    const { x, y, w, h, fov } = loftFraming(width, height)
    assert.ok(Math.abs(4 * h - 3 * w) < 1e-6)
    assert.equal(2 * x + w, width)
    assert.equal(2 * y + h, height)
    const angle = Math.atan(Math.tan(fov * Math.PI / 360) * h / height)
    assert.ok(Math.abs(angle * 360 / Math.PI - 44) < 1e-6)
  }
})

test('a successful knock keeps one photo across calls and restores the active camera even on readback failure', async t => {
  globalThis.location = { search: '' }
  globalThis.window = Object.assign(new EventTarget(), { devicePixelRatio: 1 })
  globalThis.matchMedia = () => ({ matches: false })
  const saved = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
  })
  let primary, blocked = false, exposures = 0
  class Panel extends EventTarget {
    dataset = {}
    querySelector(id) { return id === '#loft-primary' ? (primary = new Panel()) : new Panel() }
    setAttribute() {}
    showModal() { this.open = true }
    close() { this.open = false }
    getContext() { return { drawImage() { if (blocked) throw new Error('Readback failed') } } }
    toDataURL() { exposures++; return jpeg }
  }
  globalThis.document = Object.assign(new EventTarget(), { body: { append() {} }, createElement: () => new Panel() })
  const { state } = await import('../engine/state.js')
  const { cam } = await import('../engine/camera.js')
  const { initLoftKeeper, talkToKeeper, closeKeeper, loftSnapshot } = await import('../game/loft-keeper.js')
  const frames = []
  cam.camera = { name: 'player' }
  initLoftKeeper({ canvas: { width: 390, height: 844 }, render: view => frames.push(view) })
  Object.assign(state.player, LOFT_SPOTS.keeper)
  const timers = []
  t.mock.method(globalThis, 'setTimeout', fn => timers.push(fn))
  function call(gap) {
    assert.equal(talkToKeeper('keeper'), true)
    const tap = timeStamp => primary.dispatchEvent(Object.defineProperty(new Event('click'), 'timeStamp', { value: timeStamp }))
    tap(0)
    timers.shift()()
    timers.shift()()
    tap(1500)
    tap(1500 + gap)
    timers.length = 0
    closeKeeper()
  }
  call(130)
  assert.equal(frames.length, 0)
  assert.equal(saved.has(LOFT_PRINT), false)
  call(700)
  assert.equal(readLoft(saved.get(LOFT_KEY)).called, true)
  assert.equal(readLoftPrint(saved.get(LOFT_PRINT)).jpeg, jpeg)
  assert.equal(frames[0].isPerspectiveCamera, true)
  assert.equal(frames[1], cam.camera)
  call(700)
  assert.equal(frames.length, 2)
  assert.equal(exposures, 1)
  saved.delete(LOFT_PRINT)
  blocked = true
  call(700)
  assert.equal(frames.length, 4)
  assert.equal(frames[3], cam.camera)
  assert.equal(saved.has(LOFT_PRINT), false)
  assert.equal(loftSnapshot().called, true)
})
