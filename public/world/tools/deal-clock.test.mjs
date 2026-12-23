import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { activateMissionRun, createMissionRun, formatObjective, stepMissionRun } from '../game/mission-core.js'

globalThis.location = { search: '' }
globalThis.window = { devicePixelRatio: 1 }
window.parent = window
globalThis.screen = { width: 390, height: 844 }
globalThis.matchMedia = () => ({ matches: false })
globalThis.requestAnimationFrame = callback => callback()

// Exercise the same DOM updates used on the road and on the final paper slip.
class Element extends EventTarget {
  children = []
  dataset = {}
  attributes = new Map()
  classList = { add() {}, remove() {} }
  style = { getPropertyValue: () => '' }
  get firstChild() { return this.children[0] }
  get lastChild() { return this.children.at(-1) }
  get textContent() { return (this.text || '') + this.children.map(c => c.textContent).join('') }
  set textContent(text) { this.text = text; this.children = [] }
  append(...items) { this.children.push(...items) }
  after(item) { elements[item.id] = item }
  remove() { delete elements[this.id] }
  replaceChildren(...items) { this.children = items }
  hasAttribute(name) { return this.attributes.has(name) }
  setAttribute(name, value) { this.attributes.set(name, value) }
  toggleAttribute(name, on) { if (on) this.setAttribute(name, ''); else this.attributes.delete(name) }
}
const elements = { objective: new Element(), toast: new Element() }
globalThis.document = { createElement: () => new Element(), getElementById: id => elements[id] }
const { data, state } = await import('../engine/state.js')
const { closeCourier, courierStop, finishCourier, stepCourier } = await import('../game/courier.js')
const { finishJob, showSlip, updateFieldNotes } = await import('../game/field-notes.js')
for (const key of ['missions', 'field-notes', 'life']) {
  data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
}

const dt = 1 / 60
const start = () => activateMissionRun(createMissionRun(data.missions.missions.find(m => m.id === 'deal-clock')))
const ride = (run, speed, gap = 0) => {
  const next = run.route.points[run.completedPointIndexes.length]
  const car = { x: next.x - gap, z: next.z, speed, mode: 'vehicle' }
  stepCourier(run, car, dt)
  for (const event of stepMissionRun(run, car, dt)) if (event.type === 'point') courierStop(run, event)
}
const marks = strip => strip.children.map(c => c.dataset.stamp)

test('the only progress count includes rushed deliveries, even after getting out and back in', t => {
  t.after(closeCourier)
  const run = start()
  ride(run, 6.9)
  ride(run, 7)
  ride(run, 0, 90)
  const objective = formatObjective(run, data.missions.templates)
  assert.match(objective, /2\/4/)
  assert.doesNotMatch(elements.courier.textContent, /1\/4/, objective + ' versus ' + elements.courier.textContent)
  assert.match(objective, /DRIVE TO COURT.*2\/4 DROPS.*02:45/)
  assert.match(elements.courier.firstChild.textContent, /Too fast.*Heat/)
  assert.deepEqual(marks(elements.courier.lastChild), ['clean', 'rushed', undefined, undefined])
  stepCourier(run, null, dt)
  assert.equal(elements.courier, undefined)
  ride(run, 0, 90)
  assert.deepEqual(marks(elements.courier.lastChild), ['clean', 'rushed', undefined, undefined])
})

test('the speed readout prompts braking on approach and names each drop', t => {
  t.after(closeCourier)
  const run = start()
  ride(run, 22, 36)
  assert.match(elements.courier.firstChild.textContent, /Brake.*49.*15 mph/)
  assert.equal(elements.courier.hasAttribute('data-alert'), true)
  ride(run, -6.9, 14)
  assert.match(elements.courier.firstChild.textContent, /Ready.*15 mph/)
  assert.equal(elements.courier.hasAttribute('data-alert'), false)
  for (const name of ['SMITH', 'MONTAGUE', 'COURT', 'ATLANTIC']) {
    assert.match(formatObjective(run, data.missions.templates), new RegExp(name))
    ride(run, 6.9)
  }
  assert.deepEqual(marks(elements.courier.lastChild), ['clean', 'clean', 'clean', 'clean'])
  assert.equal(run.courier.tips, 22)
})

test('the fourth stamp makes the slip, the tip settles once and a retry starts with blank envelopes', t => {
  t.after(closeCourier)
  const run = start()
  for (const speed of [4, 5, 14, 6]) ride(run, speed)
  state.mission.active = 'deal-clock'
  const tip = finishCourier(run)
  assert.match(tip, /\+\$13/)
  assert.equal(finishCourier(run), '')
  finishJob(run, { tip })
  closeCourier()
  state.mission.active = null
  showSlip()
  updateFieldNotes()
  const recap = elements['job-slip'].children[1]
  assert.match(recap.textContent, /3 clean.*1 rushed/)
  assert.deepEqual(marks(recap.lastChild), ['clean', 'clean', 'rushed', 'clean'])
  ride(start(), 0, 80)
  assert.deepEqual(marks(elements.courier.lastChild), [undefined, undefined, undefined, undefined])
  assert.match(elements.courier.firstChild.textContent, /\$4/)
})

test('the live job keeps named GPS stops in step with deliveries, Heat and the final unlock', async () => {
  const THREE = await import('three')
  const { initMissions, startMission, updateMissions, missionSnapshot } = await import('../game/missions.js')
  const { advanceDialogue } = await import('../game/dialogue.js')
  const { getWaypoint, currentObjective } = await import('../game/hud.js')
  const { player } = await import('../game/player.js')
  for (const key of ['blocks', 'world', 'props', 'dialogue', 'radio', 'npcs']) {
    data[key] = JSON.parse(readFileSync(new URL('../data/' + key + '.json', import.meta.url)))
  }
  const car = { mesh: new THREE.Group(), kind: 'car', speed: 0 }
  initMissions({
    scene: new THREE.Scene(), vehicles: [], spawnVehicle: () => car,
    materials: { alpha: new THREE.MeshBasicMaterial() },
    atlas: { uv: () => ({}), uvAt: (_, u, v) => [u, v] },
  })
  assert.ok(startMission())
  advanceDialogue()
  advanceDialogue()
  state.mode = 'vehicle'
  state.compliance.tier = 0
  player.vehicle = car
  for (const [i, name] of ['SMITH ST', 'MONTAGUE', 'COURT ST', 'ATLANTIC'].entries()) {
    const { x, z, label } = getWaypoint()
    assert.equal(label, 'STOP ' + (i + 1) + ' · ' + name)
    assert.ok(currentObjective().includes(name) && currentObjective().includes(i + '/4 DROPS'))
    Object.assign(car, { x, z, speed: i === 1 ? 7 : 6.9 })
    Object.assign(state.player, { x, z })
    updateMissions(dt)
    assert.equal(state.compliance.tier, i ? 1 : 0)
  }
  assert.equal(elements.courier, undefined)
  assert.ok(missionSnapshot().completed.includes('deal-clock'))
  assert.ok(missionSnapshot().available.includes('crate-dig'))
})
