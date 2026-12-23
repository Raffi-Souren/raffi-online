import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { initFullscreen } from '../engine/fullscreen.js'

// Emulated Chromium doesn't reproduce the iPhone window's double-tap zoom.
// Check each non-button surface as well as its computed style in the browser.
for (const [name, file, marker] of [
  ['window', 'components/ui/WindowShell.tsx', 'data-window-id='],
  ['title bar', 'components/ui/WindowShell.tsx', 'onDoubleClick='],
  ['shelf strip', 'app/components/GameShelfNav.tsx', 'aria-label="Game navigation"'],
  ['landscape strip', 'app/components/RaffiWorldWindow.tsx', 'aria-label="Game navigation"'],
]) {
  test(`World ${name} ignores double-tap zoom while preserving pinch and pan`, () => {
    const source = readFileSync(new URL('../../../' + file, import.meta.url), 'utf8')
    const start = source.indexOf(marker)
    assert.notEqual(start, -1)
    const style = source.slice(start).match(/style=\{\{([\s\S]*?)\}\}/)?.[1]
    assert.match(style, /touchAction:\s*["']manipulation["']/, `${name} must suppress double-tap zoom`)
  })
}

function entry({ phone = true, expanded = false } = {}) {
  const start = new EventTarget()
  const view = Object.assign(new EventTarget(), {
    parent: new EventTarget(), matchMedia: () => ({ matches: phone }),
  })
  const page = Object.assign(new EventTarget(), {
    documentElement: {}, fullscreenEnabled: false,
    getElementById: id => id === 'boot-start' ? start : null,
  })
  const button = Object.assign(new EventTarget(), { setAttribute() {} })
  const actions = []
  view.addEventListener('raffi-world:enter-fullscreen', () => actions.push('enter'))
  view.addEventListener('raffi-world:toggle-fullscreen', () => actions.push('toggle'))
  initFullscreen(button, view, page)
  view.dispatchEvent(new CustomEvent('raffi-world:fullscreen', { detail: { active: expanded } }))
  const click = (pointerType, detail = 1) => start.dispatchEvent(Object.assign(new Event('click'), { pointerType, detail }))
  return { actions, button, click }
}

test('Step outside requests the host viewport synchronously on phone taps even without a native API', () => {
  for (const type of ['touch', undefined]) { // Older WebKit clicks lack pointerType.
    const { actions, click } = entry()
    assert.deepEqual(actions, [], 'boot and automatic starts leave the frame alone')
    click(type)
    assert.deepEqual(actions, ['enter'])
  }
})

test('Step outside leaves an already expanded phone and mouse, keyboard or desktop starts alone', () => {
  for (const [options, type, detail] of [
    [{ expanded: true }, 'touch', 1], [{}, 'mouse', 1], [{}, '', 0], [{ phone: false }, 'touch', 1],
  ]) {
    const { actions, click, button } = entry(options)
    click(type, detail)
    assert.deepEqual(actions, [])
    if (options.expanded) assert.equal(button.textContent, 'Exit full screen')
  }
})
