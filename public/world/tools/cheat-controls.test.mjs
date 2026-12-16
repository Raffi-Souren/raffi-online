import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const html = source('index.html')
const guide = html.split('<div class="pause-controls">')[1].split('<div class="pause-foot">')[0]
const sheet = html.split('id="cheat-menu"')[1].split('</section>')[0]

test('the yellow question box teaches sprinting before opening the shared guide', () => {
  assert.match(html, /id="game-question" aria-label="Controls.*radio"/)
  assert.match(sheet, /Sprint.*Shift.*while moving.*RUN.*gamepad/)
  assert.match(sheet, /<button id="cheat-controls-toggle" type="button" aria-controls="cheat-controls" aria-expanded="false"/)
  assert.match(sheet, /<div id="cheat-controls" hidden><\/div>/)
  assert.doesNotMatch(guide, /\bid=/, 'cloning the guide must not duplicate an ID')
  for (const word of ['Walk', 'sprint', 'Jump', 'climb', 'Slide', 'Steer', 'brake', 'kickflip', 'camera', 'Phone', 'map', 'Touch', 'Gamepad']) {
    assert.ok(guide.includes(word), word)
  }
})

test('expanding the guide preserves modal keyboard navigation, codes, shortcuts and radio', async () => {
  class Element extends EventTarget {
    children = []
    dataset = {}
    classList = { add() {}, remove() {} }
    append(...items) { this.children.push(...items) }
    setAttribute(name, value) { this[name] = value }
    focus() { document.activeElement = this }
    click() { this.dispatchEvent(new Event('click')) }
  }
  const nodes = Object.fromEntries([...sheet.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, new Element()]))
  const root = new Element(), panel = new Element()
  const close = nodes['cheat-close'], toggle = nodes['cheat-controls-toggle'], controls = nodes['cheat-controls']
  const buttons = nodes['cheat-actions'].children, stations = nodes['cheat-stations'].children
  root.querySelector = () => panel
  root.querySelectorAll = selector => selector === '[data-station]' ? stations : [close, toggle, nodes['cheat-code'], ...stations, ...buttons]
  nodes['cheat-menu'] = root
  globalThis.document = Object.assign(new EventTarget(), {
    getElementById: id => nodes[id], createElement: () => new Element(),
    querySelector: selector => selector === '#pause .pause-controls' && { cloneNode: deep => deep && guide },
  })
  const listeners = {}
  globalThis.window = { devicePixelRatio: 1, addEventListener: (name, fn) => { listeners[name] = fn } }
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  const { state, data } = await import('../engine/state.js')
  const { initInput, input } = await import('../engine/input.js')
  const { initCheats, showCheats, hideCheats } = await import('../game/cheats.js')
  data.radio = JSON.parse(source('data/radio.json'))
  data.cheats = JSON.parse(source('data/cheats.json'))
  state.ready = state.paused = true
  initInput({ canvas: new Element() })
  const used = []
  initCheats({ apply: item => used.push(item.code), station: i => used.push(i) })
  showCheats()
  assert.equal(document.activeElement, close)
  assert.equal(controls.hidden, true)
  toggle.focus()
  for (const code of ['Space', 'Enter', 'Tab']) {
    listeners.keydown({ code, target: { tagName: 'BUTTON' }, preventDefault: () => assert.fail(code) })
  }
  assert.equal(input.pressed.size, 0)
  toggle.click()
  assert.equal(toggle['aria-expanded'], 'true')
  assert.equal(document.activeElement, toggle)
  assert.deepEqual(controls.children, [guide])
  const tab = shiftKey => root.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Tab', shiftKey }))
  assert.equal(tab(false), true)
  close.focus()
  assert.equal(tab(true), false)
  assert.equal(document.activeElement, buttons.at(-1))
  assert.equal(tab(false), false)
  assert.equal(document.activeElement, close)
  nodes['cheat-code'].value = 'board'
  nodes['cheat-form'].dispatchEvent(new Event('submit'))
  buttons[0].click()
  const unlocked = data.radio.stations.findIndex(station => station.unlocked)
  stations[unlocked].click()
  assert.deepEqual(used, ['BOARD', 'WHIP', unlocked])
  hideCheats()
  showCheats()
  assert.equal(controls.hidden, true)
  assert.equal(toggle['aria-expanded'], 'false')
  assert.equal(document.activeElement, close)
})
