import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { mapPlaces, visibleMapPlaces, setRaceMapEvents, drawRaceRivals } from '../game/minimap-details.js'

const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url)))
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { addEventListener() {}, devicePixelRatio: 1 }
globalThis.devicePixelRatio = 2
const { buildRoadGraph } = await import('../gen/roads.js')
const { streetEvent, streetPose, streetGrid } = await import('../game/street-race-core.js')
const graph = buildRoadGraph(world)
const traffic = JSON.parse(fs.readFileSync(new URL('../data/traffic.json', import.meta.url)))
const courses = world.sideActivities.streetRaces.map(spec => streetEvent(graph, traffic, spec))
const events = courses.map(c => ({ name: c.name, at: streetPose(c, c.grid, 3.6) }))
const view = { x: 0, z: 0, cx: 128, cy: 128, radius: 115, scale: 1, driving: true }

test('the phone and minimap get the exact current starts, one garage and distinct repair bays', () => {
  setRaceMapEvents(events)
  const places = mapPlaces(world)
  assert.deepEqual(places.filter(p => p.kind === 'race'), events.map(e => ({ kind: 'race', label: e.name, x: e.at.x, z: e.at.z })))
  assert.equal(places.filter(p => p.kind === 'garage').length, 1)
  const repairs = places.filter(p => p.kind === 'paint')
  assert.equal(new Set(repairs.map(p => p.label)).size, world.repaintShops.length)
  for (const shop of world.repaintShops) {
    const name = world.districts.find(d => d.id === shop.district).name
    assert.ok(repairs.some(p => p.label.includes(name) && Math.hypot(p.x - shop.at.x, p.z - shop.at.z) < world.repaint.bayRadius))
  }
  setRaceMapEvents([])
  assert.ok(!mapPlaces(world).some(p => p.kind === 'race'))
})

test('the nearest offscreen race and repair get a bearing only on a free drive, clear of the active pin', () => {
  const places = ['race','paint','race','paint'].map((kind, i) => ({ kind, x: [300,-220,500,-580][i], z: 0 }))
  const visible = visibleMapPlaces(places, view)
  assert.deepEqual(visible.map(p => p.x).sort((a,b) => a-b), [-220,300])
  for (const p of visible) {
    assert.ok(p.edge && Math.sign(p.mx) === Math.sign(p.x))
    assert.ok(Math.abs(p.mx) < view.radius - 13 && Math.abs(p.mx) > 70)
  }
  assert.deepEqual(visibleMapPlaces(places, { ...view, driving: false }), [])
  assert.deepEqual(visibleMapPlaces(places, { ...view, busy: true }), [])
  assert.deepEqual(visibleMapPlaces(places, { ...view, waypoint: { x: 999, z: 0 } }).map(p => p.kind), ['paint'])
  assert.deepEqual(visibleMapPlaces([...places, { ...places[0], x: 63 }], { ...view, waypoint: { source: 'race', x: 999, z: 0 } }), [])
})

test('only active, visible rivals get arrows, clear of the player and next gate', () => {
  const { player, rivals } = streetGrid(courses.find(c => c.cars === 5), () => true)
  const cars = rivals.map(r => ({ ...r, x: r.x - player.x, z: r.z - player.z }))
  const ctx = new Proxy({ moveTo: (x, y) => tips.push([x,y]) }, { get: (obj, key) => obj[key] || (() => {}) })
  const tips = []
  setRaceMapEvents(events, () => cars)
  drawRaceRivals(ctx, view)
  assert.equal(tips.length, 0)
  const race = { ...view, waypoint: { x: 0, z: -205, source: 'race' } }
  drawRaceRivals(ctx, race)
  assert.equal(tips.length, cars.length)
  tips.length = 0
  cars.push({ x: 0, z: -99, yaw: 0 }, { x: -190, z: 0, yaw: 0 })
  cars.shift()
  drawRaceRivals(ctx, race)
  assert.equal(tips.length, 3)
  setRaceMapEvents([])
})

test('tapping a flag or wrench routes to that place, preserving manual pins and active navigation', async () => {
  const { initWorldMap, showWorldMap } = await import('../game/world-map.js')
  const { initPhone, showPhone } = await import('../game/phone.js')
  const { data, state } = await import('../engine/state.js')
  const { getWaypoint, setWaypoint } = await import('../game/hud.js')
  data.world = world
  setRaceMapEvents(events)
  // Click where the game actually paints the symbols at phone resolution.
  const icons = [], labels = []
  let center
  const ctx = new Proxy({
    measureText(text) { return { width: 7 * devicePixelRatio * text.length } },
    fillText(text, x, y, width) {
      if (this.fillStyle === '#e7e1ce') labels.push({ text, x, y, width, font: this.font })
    },
    arc(x,y) { center = { clientX: x / devicePixelRatio, clientY: y / devicePixelRatio } },
    fill() { if (['#e73347','#74eed5','#ffce6b'].includes(this.fillStyle)) icons.push(center) },
  }, { get: (obj,key) => obj[key] || (() => {}) })
  const create = () => ({
    children: [], classList: { remove() {} }, dataset: {},
    setAttribute() {}, focus() {}, querySelector() {}, getContext: () => ctx,
    addEventListener(type, fn) { this[type] = fn },
    append(...nodes) { this.children.push(...nodes) },
    replaceChildren() { this.children = [] },
  })
  const elements = {}
  const get = id => elements[id] ||= create()
  globalThis.document = { getElementById: get, createElement: create, createElementNS: create }
  const canvas = get('world-map-canvas')
  canvas.getBoundingClientRect = () => ({ width: 270, height: 170, top: 0, left: 0 })
  initWorldMap(graph, () => {})
  icons.length = 0
  showWorldMap()
  // A short phone can only show the first couple of rows without scrolling.
  const entries = get('world-map-places').children.map(button => button.children.at(-1))
  assert.deepEqual(entries.slice(0, events.length), events.map(e => e.name))
  assert.match(get('world-map-notice').textContent, /red flag.*red smoke/i)
  // On a narrow phone, even the two long Brooklyn labels must fit in
  // their own districts at a readable CSS size on the high-density canvas.
  assert.equal(labels.length, world.districts.length)
  for (const [i, label] of labels.entries()) {
    const bounds = world.districts[i].bounds
    const scale = (canvas.height - 80) / (world.bounds.maxZ - world.bounds.minZ)
    assert.ok(label.width < (bounds.maxX - bounds.minX) * scale, label.text + ' spills into the next district')
    assert.ok(parseFloat(label.font.split(' ')[1]) >= 11 * devicePixelRatio)
  }
  const pins = mapPlaces(world).filter(p => ['race','paint','garage'].includes(p.kind))
  assert.equal(icons.length, pins.length)
  const expected = ({ x, z, label }) => ({ x, z, label, source: 'map' })
  pins.forEach((p,i) => {
    canvas.click({ type: 'click', ...icons[i] })
    assert.deepEqual(getWaypoint(), expected(p))
  })
  canvas.contextmenu({ type: 'contextmenu', ...icons[0], preventDefault() {} })
  assert.equal(getWaypoint().label, 'YOUR MAP PIN')
  setWaypoint({ x: 70, z: 100 }, 'Gate', 'race')
  canvas.click({ type: 'click', ...icons[0] })
  assert.equal(getWaypoint().source, 'race')
  setWaypoint(null)
  initPhone({ courses: () => [], close() {} })
  for (const [kind, name] of [['race', 'Nearest race'], ['paint', 'Nearest repair'], ['garage', 'Crib Garage']]) {
    const place = pins.findLast(p => p.kind === kind)
    Object.assign(state.player, { x: place.x + 10, z: place.z })
    showPhone('map')
    const shortcut = () => get('phone-panel').children.find(n => n.children[0]?.textContent.startsWith(name))
    assert.ok(!shortcut().disabled)
    shortcut().click()
    assert.deepEqual(getWaypoint(), expected(place))
    state.mission.active = 'deal-clock'
    showPhone('map')
    assert.equal(shortcut().disabled, true)
    state.mission.active = null
  }
  setWaypoint(null)
  setRaceMapEvents([])
})
