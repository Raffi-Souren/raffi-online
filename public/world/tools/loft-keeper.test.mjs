import test from 'node:test'
import assert from 'node:assert/strict'
import {
  KNOCK_MS, discoverLoft, judgeEcho, loftGreeting, keeperHint, nearestLoftSpot, readLoft,
} from '../game/loft-keeper-core.js'

test('Blue Loft only remembers real finds and a completed call, even after a damaged or older save', () => {
  const empty = { version: 1, found: [], called: false }
  for (const raw of [undefined, null, 'bad JSON', '{}', { version: 2, found: ['note'] }, { version: 1, found: 'note', called: true }]) {
    assert.deepEqual(readLoft(raw), empty)
  }
  assert.deepEqual(readLoft({ ...empty, found: ['note', 'stairs', 'note', null], called: 1 }), { ...empty, found: ['note'] })
  const done = { ...empty, found: ['feather'], called: true }
  assert.deepEqual(readLoft(JSON.stringify(done)), done)
})

test('the keeper recognizes all three approaches and remembers the call', () => {
  const lines = ['stairs', 'escape', 'pipe', null].map(route => loftGreeting(route, false))
  assert.equal(new Set(lines).size, 4)
  assert.ok(lines.every(line => line.endsWith('Want to call my birds?')))
  assert.match(loftGreeting('stairs', true), /knows your knock/)
})

test('a muted or late-starting player gets the same two-knock timing at 30, 60 and 120 Hz', () => {
  for (const hz of [30, 60, 120]) {
    const at = 87000
    const step = 1000 / hz
    const gap = Math.round(KNOCK_MS / step) * step
    assert.equal(judgeEcho(at, at + gap), 'matched')
  }
  for (const [gap, expected] of [[0, 'early'], [479, 'early'], [480, 'matched'], [920, 'matched'], [921, 'late']]) {
    assert.equal(judgeEcho(0, gap), expected)
  }
  for (const pair of [[NaN, 700], [null, 700], [1, Infinity], [100, 99]]) assert.equal(judgeEcho(...pair), 'retry')
})

test('a visitor can find the secrets before meeting the keeper and only gets paid once across reloads', () => {
  let profile = readLoft()
  for (const id of ['keeper', 'other']) assert.equal(discoverLoft(profile, id, 'dusk').reward, 0)
  for (const grade of ['haze', 'night', undefined]) {
    assert.deepEqual(discoverLoft(profile, 'garden', grade), { progress: profile, reward: 0, waiting: true })
  }
  for (const id of ['garden', 'note', 'feather']) {
    const { progress, reward } = discoverLoft(profile, id, 'dusk')
    assert.equal(reward, 5)
    assert.ok(!profile.found.includes(id))
    profile = readLoft(JSON.stringify(progress))
    assert.deepEqual(profile.found, progress.found)
    assert.deepEqual(discoverLoft(profile, id, 'haze'), { progress: profile, reward: 0 })
  }
  assert.equal(profile.called, false)
  assert.equal(profile.found.length, 3)
})

test('hints point at the next missing object and acknowledge a complete set', () => {
  let progress = readLoft()
  for (const [id, clue] of [['note', /rail/], ['feather', /water tank/], ['garden', /Dusk/]]) {
    assert.match(keeperHint(progress), clue)
    progress = discoverLoft(progress, id, 'dusk').progress
  }
  assert.match(keeperHint(progress), /whole set/)
})

test('loft prompts require the right roof, a landing and a nearby object', () => {
  const spots = { keeper: { x: 0, z: 2, y: 8 }, note: { x: 3, z: 2, y: 8 } }
  const target = (x, y = 8, grounded = true) => nearestLoftSpot(spots, { x, y, z: 2, traversal: { grounded } })?.id
  assert.equal(target(0, 0), undefined)
  assert.equal(target(0, NaN), undefined)
  assert.equal(target(0, 8, false), undefined)
  assert.equal(target(0, 9), undefined)
  assert.equal(target(-2.7), 'keeper')
  assert.equal(target(-2.71), undefined)
  assert.equal(target(2), 'note')
  assert.equal(target(4.7), undefined)
})

test('the keeper, hand and roof finds stay within three meshes near the loft and cost no draws elsewhere', async () => {
  globalThis.location = { search: '' }
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.matchMedia = () => ({ matches: false })
  const { readFileSync } = await import('node:fs')
  const { Scene, MeshBasicMaterial } = await import('three')
  const { state, data } = await import('../engine/state.js')
  const { LOFT_SPOTS } = await import('../game/loft-layout-core.js')
  const { initLoftKeeper, updateLoftKeeper, loftKeeperContext } = await import('../game/loft-keeper.js')
  data.blocks = JSON.parse(readFileSync(new URL('../data/blocks.json', import.meta.url), 'utf8'))
  const scene = new Scene()
  initLoftKeeper({
    scene, materials: { actor: new MeshBasicMaterial() },
    atlas: { uv: key => key, uvAt: (_, u, v) => [u, v] },
  })
  updateLoftKeeper(1 / 60)
  assert.equal(scene.children.length, 0)
  for (const [id, spot] of Object.entries(LOFT_SPOTS)) {
    Object.assign(state.player, spot)
    updateLoftKeeper(1 / 60)
    assert.equal(loftKeeperContext()?.target, id)
  }
  let draws = 0, triangles = 0
  scene.traverseVisible(mesh => {
    if (!mesh.isMesh) return
    draws++
    triangles += mesh.geometry.index.count / 3
    for (const attr of ['position', 'normal']) assert.ok(mesh.geometry.attributes[attr].array.every(Number.isFinite))
  })
  assert.ok(draws > 0 && draws <= 3)
  assert.ok(triangles > 0 && triangles <= 1500)
  state.interior = { id: 'crib' }
  updateLoftKeeper(1 / 60)
  assert.equal(loftKeeperContext(), null)
  assert.ok(scene.children.every(mesh => !mesh.visible))
  state.interior = null
  state.player.x += 100
  updateLoftKeeper(1 / 60)
  assert.ok(scene.children.every(mesh => !mesh.visible))
})

test('a pad can talk, ask for clues and leave without repeating A or sending actions to the street', async t => {
  class Element extends EventTarget {
    dataset = {}
    querySelector() { return new Element() }
    setAttribute() {}
    focus() {}
    click() { this.dispatchEvent(new Event('click')) }
    showModal() { this.open = true }
    close() { this.open = false }
  }
  globalThis.location = { search: '' }
  globalThis.window = Object.assign(new EventTarget(), { devicePixelRatio: 1 })
  globalThis.document = Object.assign(new EventTarget(), { body: { append() {} }, createElement: () => new Element() })
  globalThis.matchMedia = () => ({ matches: false })
  const pad = { buttons: [] }
  const press = (...indices) => { pad.buttons = Array.from({ length: 16 }, (_, i) => +indices.includes(i)) }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [pad] } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous)
    else delete globalThis.navigator
  })
  const { readFileSync } = await import('node:fs')
  const { Scene, MeshBasicMaterial } = await import('three')
  const { state, data } = await import('../engine/state.js')
  const { updateInput, consume, input } = await import('../engine/input.js')
  const { LOFT_SPOTS } = await import('../game/loft-layout-core.js')
  const { initLoftKeeper, updateLoftKeeper, talkToKeeper, loftSnapshot } = await import('../game/loft-keeper.js')
  data.blocks = JSON.parse(readFileSync(new URL('../data/blocks.json', import.meta.url), 'utf8'))
  initLoftKeeper({
    scene: new Scene(), materials: { actor: new MeshBasicMaterial() },
    atlas: { uv: key => key, uvAt: (_, u, v) => [u, v] },
  })
  Object.assign(state.player, LOFT_SPOTS.keeper)
  const frame = (...buttons) => {
    press(...buttons)
    updateLoftKeeper(1 / 60)
    return loftSnapshot().stage
  }
  for (const leave of [1, 9]) { // B and Start
    press(0)
    updateInput('foot')
    assert.ok(consume('action'))
    assert.ok(talkToKeeper('keeper'))
    assert.equal(frame(0), 'greet', 'the opening A must be released')
    assert.equal(frame(2), 'hint')
    assert.equal(frame(0), 'greet')
    assert.equal(frame(0), 'greet')
    assert.equal(frame(3, 12, 13), 'greet')
    assert.equal(input.pinch, 1)
    assert.equal(input.pressed.size, 0)
    assert.equal(frame(0), 'demo')
    assert.equal(frame(2), 'demo', 'X cannot open a hidden hint')
    assert.equal(frame(leave), 'closed')
    updateInput('foot')
    assert.equal(input.pressed.size, 0)
    assert.equal(input.run, false)
  }
})
