import assert from 'node:assert/strict'
import test from 'node:test'
import { initFullscreen } from '../engine/fullscreen.js'
import { deferNotice, jumpGesture, stickSprint, touchActions } from '../game/touch-controls-core.js'

const street = {
  foot: true, traversal: true, boarding: false, dialogue: false, busy: false,
  mission: null, interaction: false, motion: null, extras: false, upstairs: false,
}
const actions = changes => touchActions({ ...street, ...changes })

test('sprint starts beyond the usual walking radius and releases at a lower threshold', () => {
  assert.equal(stickSprint(71, false), false)
  assert.equal(stickSprint(72, false), true)
  assert.equal(stickSprint(54, true), true)
  assert.equal(stickSprint(53, true), false)
})

test('Jump accepts a quick tap or a hold and gives deliberate downward travel time to become a slide', () => {
  assert.equal(jumpGesture(1, 3, 30, true), 'jump')
  assert.equal(jumpGesture(0, 0, 69), null)
  assert.equal(jumpGesture(1, 2, 70), 'jump')
  assert.equal(jumpGesture(0, 9, 80), null)
  assert.equal(jumpGesture(0, 9, 170), 'jump')
  assert.equal(jumpGesture(2, 19, 85), null)
  assert.equal(jumpGesture(2, 20, 90), 'slide')
  assert.equal(jumpGesture(-8, 21, 50, true), 'slide')
  assert.equal(jumpGesture(25, 20, 60, true), 'jump')
  assert.equal(jumpGesture(3, -24, 30), 'jump')
})

test('a clear street has no empty action button, and a nearby action takes priority over slide', () => {
  assert.deepEqual(actions(), { action: false, jump: true, slide: false, punch: false })
  for (const motion of [{ surface: 'scaffold' }, { nearBarrier: 'slide' }, { phase: 'slide' }]) {
    assert.deepEqual(actions({ motion }), { action: false, jump: true, slide: true, punch: false })
    assert.deepEqual(actions({ motion, interaction: true }), { action: true, jump: true, slide: false, punch: false })
  }
  assert.deepEqual(actions({ extras: true }), { action: false, jump: true, slide: true, punch: true })
  assert.deepEqual(actions({ mission: 'PATCH', extras: true, upstairs: true }),
    { action: true, jump: true, slide: false, punch: false })
})

test('a mission prompt, a blocking line, transit and a mounted ride show only the appropriate actions', () => {
  const primary = { action: true, jump: false, slide: false, punch: false }
  assert.deepEqual(actions({ traversal: false, mission: 'OPEN' }), primary)
  assert.deepEqual(actions({ traversal: false, dialogue: true, extras: true }), primary)
  assert.deepEqual(actions({ traversal: false, busy: true, mission: 'OPEN', interaction: true, extras: true }),
    { ...primary, action: false })
  assert.deepEqual(actions({ traversal: false, foot: false }), primary)
  assert.deepEqual(actions({ traversal: false, foot: false, boarding: true }),
    { action: true, jump: true, slide: true, punch: true })
})

test('touch captions take priority over notices even during a race', () => {
  const context = { blocking: false, touch: true, shortPortrait: false, race: false }
  assert.equal(deferNotice(context), true)
  assert.equal(deferNotice({ ...context, touch: false }), false)
  assert.equal(deferNotice({ ...context, race: true }), true)
  assert.equal(deferNotice({ ...context, race: true, shortPortrait: true }), true)
  assert.equal(deferNotice({ ...context, touch: false, blocking: true }), true)
})

function screenFixture(embedded = false) {
  const view = new EventTarget()
  view.parent = embedded ? new EventTarget() : view
  const page = Object.assign(new EventTarget(), { documentElement: {} })
  const button = Object.assign(new EventTarget(), {
    hidden: false,
    setAttribute(name, value) { this[name] = value },
  })
  return { view, page, button, click: () => button.dispatchEvent(new Event('click')) }
}

test('standalone fullscreen hides unavailable controls and reports a rejected request without claiming success', async () => {
  const { view, page, button } = screenFixture()
  initFullscreen(button, view, page)
  assert.ok(button.hidden)

  const other = screenFixture()
  other.page.documentElement.requestFullscreen = async () => { throw new Error('Denied') }
  other.page.exitFullscreen = () => {}
  initFullscreen(other.button, other.view, other.page)
  other.click()
  await Promise.resolve()
  assert.equal(other.button.textContent, 'Full screen unavailable')
  assert.equal(other.button['aria-pressed'], 'false')
})

test('standalone view follows native and WebKit fullscreen changes, including browser exit', () => {
  for (const webkit of [false, true]) {
    const { view, page, button, click } = screenFixture()
    const root = page.documentElement
    const change = active => {
      page[webkit ? 'webkitFullscreenElement' : 'fullscreenElement'] = active ? root : null
      page.dispatchEvent(new Event(webkit ? 'webkitfullscreenchange' : 'fullscreenchange'))
    }
    root[webkit ? 'webkitRequestFullscreen' : 'requestFullscreen'] = () => change(true)
    page[webkit ? 'webkitExitFullscreen' : 'exitFullscreen'] = () => change(false)
    initFullscreen(button, view, page)
    click()
    assert.equal(button.textContent, 'Exit full screen')
    assert.equal(button['aria-pressed'], 'true')
    click()
    assert.equal(button['aria-pressed'], 'false')
    click()
    change(false)
    assert.equal(button.textContent, 'Full screen')
  }
})

test('an embedded game can toggle the host viewport synchronously with native fullscreen disabled', () => {
  const { view, page, button, click } = screenFixture(true)
  page.fullscreenEnabled = false
  let nativeCalls = 0
  page.documentElement.requestFullscreen = page.exitFullscreen = () => { nativeCalls++ }
  let expanded = false
  view.addEventListener('raffi-world:toggle-fullscreen', event => {
    event.preventDefault()
    expanded = !expanded
    view.dispatchEvent(new CustomEvent('raffi-world:fullscreen', { detail: { active: expanded } }))
  })
  initFullscreen(button, view, page)
  assert.equal(button.hidden, false)
  click()
  assert.equal(button['aria-pressed'], 'true')
  assert.equal(button.textContent, 'Exit full screen')
  click()
  assert.equal(button['aria-pressed'], 'false')
  assert.equal(nativeCalls, 0)
})
