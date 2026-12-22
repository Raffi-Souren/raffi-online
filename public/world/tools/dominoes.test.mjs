import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '?hour=13' }
globalThis.window = new EventTarget()
globalThis.matchMedia = () => ({ matches: false })
globalThis.screen = { width: 390, height: 844 }

const { initDominoes } = await import('../game/dominoes.js')
const { closePanel, panelOpen, updatePanel } = await import('../game/panel.js')
const { initRegulars, regularContext, regularMemory, takeOffer, talkToRegular } = await import('../game/regulars.js')
const { REGULARS_KEY } = await import('../game/regulars-core.js')
const { dismissDialogue } = await import('../game/dialogue.js')
const { state, data } = await import('../engine/state.js')

// Exercise the actual conversation, panel actions and passage of turns.
// This stand-in supplies button events, not browser layout or hit testing.
class Element extends EventTarget {
  children = []
  parts = new Map()
  classes = new Set()
  classList = { add: name => this.classes.add(name), contains: name => this.classes.has(name) }
  setAttribute(name, value) { this[name] = value }
  set innerHTML(value) { this.parts.clear(); this.markup = value }
  querySelector(name) {
    if (!this.parts.has(name)) this.parts.set(name, new Element())
    return this.parts.get(name)
  }
  replaceChildren(...els) { this.children = els }
  append(el) { this.children.push(el) }
  contains(el) { return this.children.includes(el) }
  focus() { document.activeElement = this }
  remove() { document.body.children = [] }
  press() {
    assert.ok(!this.disabled)
    this.dispatchEvent(Object.assign(new Event('pointerdown'), { isPrimary: true, button: 0 }))
    this.dispatchEvent(new Event('pointerup'))
  }
}

test('one chat seats you at the table. Play, rematch, walk away, and return with the score intact', t => {
  const saved = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => saved.get(k), setItem: (k, v) => saved.set(k, v),
  } })
  globalThis.document = { createElement: () => new Element(), body: new Element() }
  t.after(() => {
    closePanel()
    delete globalThis.document
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
  for (const name of ['npcs', 'blocks', 'regulars', 'dialogue']) {
    data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
  }
  const seat = () => initRegulars({
    scene: new THREE.Scene(), materials: { actor: new THREE.MeshBasicMaterial() },
    atlas: { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] },
  })
  seat()
  initDominoes()
  Object.assign(state.player, { x: -59.6, z: 143 })
  assert.equal(regularContext().target, 'otis')
  talkToRegular('otis')
  dismissDialogue()
  const { target } = regularContext()
  assert.equal(target.offer.kind, 'dominoes')
  state.mission.active = 'crate-dig'
  assert.equal(regularContext().kind, 'regular')
  takeOffer(target)
  assert.equal(panelOpen(), false, 'a stale offer cannot steal a mission input')
  state.mission.active = null
  takeOffer(target)
  const root = document.body.children[0]
  assert.equal(root.id, 'dominoes')
  const stage = root.querySelector('.panel-stage')
  const rack = () => stage.querySelector('.bones-hand').children
  const primary = () => root.querySelector('.panel-buttons').children.find(button => button.classList.contains('primary'))
  assert.equal(rack().length, 7)
  rack()[4].press()
  assert.equal(rack()[4]['aria-pressed'], 'true')
  primary().press()
  assert.equal(rack().length, 6)
  assert.equal(primary(), undefined, 'no second play during the reply')
  assert.equal(document.activeElement, stage.querySelector('.bones-result'), 'another press cannot exit while Otis thinks')
  const wait = () => { for (let tick = 0; tick < 60; tick++) updatePanel(1 / 60) }
  for (let i = 0; i < 28 && primary()?.id !== 'dominoes-again'; i++) {
    wait()
    if (primary()?.id !== 'dominoes-again') primary().press()
  }
  assert.equal(primary().id, 'dominoes-again')
  assert.equal(regularMemory('otis').score.games, 1)
  assert.equal(JSON.parse(saved.get(REGULARS_KEY)).people.otis.score.games, 1)
  primary().press()
  assert.equal(primary(), undefined, 'Otis leads the rematch')
  wait()
  assert.equal(rack().length, 7)
  assert.ok(primary())
  closePanel()
  wait()
  seat()
  assert.equal(regularMemory('otis').score.games, 1, 'leaving a rematch records no result')
  takeOffer(regularContext().target)
  document.body.children[0].querySelector('.panel-stage').querySelector('.bones-score').children[0].press()
  assert.equal(panelOpen(), false)
  assert.equal(regularMemory('otis').met, 2, 'stories are still available while the table is open')
})
