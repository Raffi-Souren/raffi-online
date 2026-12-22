import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { deliOrder, fillings, makeSale, neighborsFree, saleFor, stackLayer } from '../game/bedford-neighbors-core.js'
import { addFlag, emptyMemory, hasNews, postAt, readMemory, talkTo, writeMemory } from '../game/regulars-core.js'

const read = id => JSON.parse(readFileSync(new URL('../data/' + id + '.json', import.meta.url)))
const config = read('regulars')
const person = id => config.people.find(p => p.id === id)

test('Sunrise is open all night, the stoop keeps daytime hours, and activities wait for a free walk', () => {
  for (let hour = 0; hour < 24; hour++) {
    assert.ok(postAt(person('amina'), hour))
    assert.equal(!!postAt(person('lorna'), hour), hour >= 8 && hour < 22)
  }
  assert.equal(person('otis').offers[0].kind, 'dominoes')
  const walking = { mode: 'foot', compliance: { tier: 0 }, mission: { active: null } }
  assert.ok(neighborsFree(walking, null))
  assert.ok(!neighborsFree(walking, { id: 'crate-run' }))
  for (const change of [{ mode: 'vehicle' }, { interior: {} }, { mission: { active: 'crate-dig' } }, { compliance: { tier: 1 } }]) {
    assert.equal(neighborsFree({ ...walking, ...change }, null), false)
  }
})

test('tickets change with the shift and return visits, and mistakes keep the good layers', () => {
  assert.deepEqual(deliOrder(0, 8).layers, ['egg', 'cheese', 'bacon'])
  assert.deepEqual(deliOrder(0, 5), deliOrder(0, 22))
  assert.deepEqual(deliOrder(0, 6), deliOrder(0, 21))
  assert.notDeepEqual(deliOrder(0, 5).layers, deliOrder(0, 6).layers)
  assert.notDeepEqual(deliOrder(0, 8).layers, deliOrder(5, 8).layers)
  for (const hour of [0, 12]) for (let count = 0; count < 30; count++) {
    let order = deliOrder(count, hour)
    assert.ok(person(order.customer).lines.some(line => line.when?.flag === 'sunrise'))
    assert.equal(!!order.request, count >= 2)
    if (order.request) for (const layer of order.layers) assert.ok(order.request.includes(layer))
    for (const [index, layer] of order.layers.entries()) {
      assert.ok(fillings.includes(layer))
      assert.equal(order.stacked, index)
      assert.equal(order.done, false)
      assert.equal(stackLayer(order, fillings.find(item => item !== layer)), order)
      order = stackLayer(order, layer)
    }
    assert.ok(order.done)
    assert.equal(stackLayer(order, order.layers[0]), order)
  }
})

test('each sale has three distinct choices, one buyer, a fair price and a remembered story', () => {
  const items = new Set()
  for (let count = 0; count < 30; count++) {
    const sale = saleFor(count)
    items.add(sale.item)
    assert.equal(new Set(sale.options).size, 3)
    assert.ok(sale.options.includes(sale.item))
    assert.equal(sale.dollars, sale.item === 'lamp' ? 2 : 1)
    for (const item of sale.options.filter(item => item !== sale.item)) assert.equal(makeSale(sale, item), sale)
    const sold = makeSale(sale, sale.item)
    assert.ok(sold.done)
    assert.equal(makeSale(sold, sale.item), sold)
    const key = 'stoop-' + sale.item
    const memory = readMemory(writeMemory(addFlag(emptyMemory(), sale.customer, key)), config)
    assert.ok(hasNews(memory, person(sale.customer)))
    assert.equal(talkTo(memory, person(sale.customer)).line.when.flag, key)
  }
  assert.equal(items.size, 5)
  assert.notDeepEqual(saleFor(0).options, saleFor(5).options)
})

test('real regular offers pause for a job, leave without scoring and remember the order and sale on reload', async t => {
  globalThis.window = new EventTarget()
  globalThis.location = { search: '?hour=12' }
  globalThis.matchMedia = () => ({ matches: false })
  const { data, state } = await import('../engine/state.js')
  const { initRegulars, regularContext, regularMemory, takeOffer, talkToRegular } = await import('../game/regulars.js')
  const { initNeighbors } = await import('../game/bedford-neighbors.js')
  const { panelOpen, closePanel } = await import('../game/panel.js')
  const { advanceDialogue, isDialogueActive } = await import('../game/dialogue.js')
  // A tiny stand-in for the panel shell. The real buttons handle their own events.
  const buttons = new Map()
  class Element extends EventTarget {
    parts = new Map()
    classList = { add() {}, toggle() {}, contains() { return false } }
    children = []
    setAttribute() {}
    append(...nodes) { for (const node of nodes) { this.children.push(node); buttons.set(node.id, node) } }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes) }
    get firstElementChild() { return this.children[0] }
    insertBefore(node) { this.append(node) }
    contains(node) { return this.children.includes(node) }
    querySelector(key) {
      if (!this.parts.has(key)) this.parts.set(key, new Element())
      return this.parts.get(key)
    }
    querySelectorAll() { return this.querySelector('.sale-table').children }
    focus() { document.activeElement = this }
    remove() { buttons.clear() }
  }
  const stored = new Map()
  globalThis.localStorage = { setItem: (key, value) => stored.set(key, value), getItem: key => stored.get(key) }
  globalThis.document = { body: new Element(), createElement: () => new Element() }
  t.after(() => { closePanel(); delete globalThis.document; delete globalThis.localStorage })
  for (const id of ['npcs', 'regulars', 'blocks', 'dialogue']) data[id] = read(id)
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const load = () => initRegulars({ scene: new THREE.Scene(), atlas, materials: { actor: new THREE.MeshBasicMaterial() } })
  load()
  initNeighbors()
  const press = id => buttons.get(id).dispatchEvent(new Event('click'))
  for (const [host, kind] of [['amina', 'sunrise-deli'], ['lorna', 'stoop-sale']]) {
    const { x, z } = person(host).posts[0]
    Object.assign(state.player, { x, z })
    assert.equal(regularContext().kind, 'regular')
    talkToRegular(host)
    while (isDialogueActive()) advanceDialogue()
    const { target } = regularContext()
    assert.equal(target.offer.kind, kind)
    state.mission.active = 'crate-dig'
    assert.equal(regularContext().kind, 'regular')
    takeOffer(target)
    assert.ok(!panelOpen(), 'a stale offer cannot take over a mission')
    state.mission.active = null
    takeOffer(target)
    press(kind + '-exit')
    assert.deepEqual(regularMemory(host).score, {})
    takeOffer(target)
    if (host === 'amina') {
      for (const layer of ['tomato', ...deliOrder(0, 12).layers]) press('deli-' + layer)
    } else {
      press('sale-' + saleFor(0).options.find(option => option !== saleFor(0).item))
      press('sale-' + saleFor(0).item)
    }
    press('neighbor-next')
    press(kind + '-exit')
    assert.equal(panelOpen(), false)
  }
  load()
  assert.equal(regularMemory('amina').score.orders, 1)
  assert.equal(regularMemory('lorna').score.sales, 1)
  assert.deepEqual(regularMemory('otis').flags, ['sunrise'])
  assert.deepEqual(regularMemory('bea').flags, ['stoop-lamp'])
})
