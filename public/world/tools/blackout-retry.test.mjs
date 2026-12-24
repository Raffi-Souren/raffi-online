import test from 'node:test'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import assert from 'node:assert/strict'
globalThis.window=new EventTarget()
window.parent=window
globalThis.matchMedia=()=>({matches:false})
globalThis.location={search:''}
globalThis.screen={width:390,height:844}
class Element extends EventTarget {
  classList={add(){},remove(){},toggle(){}}
  querySelector(){return new Element()}
  setAttribute(){}
  focus(){}
  append(){}
  remove(){}
}
globalThis.document={body:new Element(), createElement:()=>new Element(),getElementById:()=>null,addEventListener(){}}
const {data,state}=await import('../engine/state.js')
for(const k of ['world','npcs','blocks','props','vehicles','missions','regulars','street-stories','radio','dialogue'])
  data[k]=JSON.parse(readFileSync(new URL('../data/'+k+'.json', import.meta.url),'utf8'))
const {forgetNight,initBlackout,playSong,startNight,stepNight,endNight,nightSnapshot,relayDone,repainted,tailedAt}=await import('../game/blackout.js')
const {createMissionRun}=await import('../game/mission-core.js')
const {initParty,partySnapshot}=await import('../game/block-party.js')
const {initRegulars}=await import('../game/regulars.js')
const {closePanel}=await import('../game/panel.js')
const {loopParts}=await import('../engine/audio.js')
const setUp = () => {
  const scene = new THREE.Scene()
  const options = {
    scene, atlas: { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] },
    materials: { opaque: new THREE.MeshBasicMaterial(), emissive: new THREE.MeshBasicMaterial(), actor: new THREE.MeshBasicMaterial() },
  }
  initRegulars(options)
  initParty(options)
  initBlackout(options)
  return scene
}
const fresh = () => createMissionRun(data.missions.missions.find(m => m.id === 'blackout'))

test('retry with one or five lights restores the right crew and mix, changing the dial returns audio control', () => {
  const scene = setUp()
  const base = scene.children.length
  const on = state.radio.on
  let run = fresh()
  startNight(run)
  for (const index of [3, 2, 0, 4, 1]) {
    const pt = run.route.points[index]
    state.district = pt.relay
    state.compliance.tier = 3
    stepNight(1 / 60, run, { ...pt, mode: 'foot' })
    relayDone(run, index)
    closePanel()
    if (index === 3 || index === 1) {
      const lit = nightSnapshot().lit
      endNight(run, false)
      assert.equal(state.radio.on, on)
      assert.equal(loopParts(), null)
      assert.equal(scene.children.length, base)
      run = fresh()
      startNight(run)
      assert.deepEqual(nightSnapshot().lit, lit)
    }
  }
  assert.equal(partySnapshot().friends, 5)
  assert.equal(nightSnapshot().song.length, 5)
  assert.equal(loopParts().length, 5)
  state.radio.stationIndex = (state.radio.stationIndex + 1) % data.radio.stations.length
  playSong()
  assert.equal(state.radio.blackout, false)
  assert.equal(loopParts(), null)
  assert.equal(endNight(run, true).tries, 3)
  assert.equal(state.radio.on, on)
  assert.equal(scene.children.length, base)
  startNight(fresh())
  assert.deepEqual(nightSnapshot().lit, [])
  endNight(fresh(), false)
})

test('driving in loud leaves the block watched until a quiet arrival or a repaint', () => {
  setUp()
  const run = fresh()
  startNight(run)
  const arrive = (index, speed) => {
    const pt = run.route.points[index]
    state.district = pt.relay
    stepNight(1 / 60, run, { ...pt, speed, mode: 'vehicle' })
    relayDone(run, index)
    closePanel()
    return nightSnapshot().watched
  }
  state.compliance.tier = 0
  assert.deepEqual(arrive(0, 20), ['downtown'])
  assert.equal(state.compliance.tier, 2, 'one for the dark, one for the noise')
  assert.deepEqual(arrive(1, 20), ['downtown', 'yards'])
  assert.equal(state.compliance.tier, 3)
  assert.deepEqual(arrive(2, 5), ['yards'])
  assert.equal(state.compliance.tier, 3, 'a quiet arrival adds nothing')
  assert.equal(tailedAt(run.route.points[3]), false, 'nobody near, so the work can start')
  repainted()
  assert.deepEqual(nightSnapshot().watched, [])
  assert.deepEqual(nightSnapshot().quiet, ['strip'])
  endNight(run, false)
  repainted()
  state.compliance.tier = 0
})

test('skipping the second wave before the downbeat joins the bass on a night tick without player input', t => {
  let ms = 1000
  t.mock.method(performance, 'now', () => ms)
  forgetNight()
  setUp()
  const run = fresh()
  startNight(run)
  const light = index => {
    const point = run.route.points[index]
    state.district = point.relay
    const actor = { ...point, speed: 0, mode: 'vehicle' }
    stepNight(1 / 60, run, actor)
    relayDone(run, index)
    closePanel()
    return actor
  }
  try {
    light(3)
    ms += 600
    const actor = light(1)
    assert.deepEqual(nightSnapshot().lit, ['bowl', 'yards'])
    assert.deepEqual(nightSnapshot().song, ['drums'], 'wait for the next bar')
    ms += 1900
    stepNight(1 / 60, run, actor)
    assert.deepEqual(nightSnapshot().song, ['drums', 'bass'])
    assert.deepEqual(loopParts(), ['night:drums', 'night:bass'])
  } finally {
    endNight(run, true)
    state.compliance.tier = 0
  }
})

test('the dial answers in a shop too, while the street outside waits', async () => {
  data['field-notes'] = JSON.parse(readFileSync(new URL('../data/field-notes.json', import.meta.url), 'utf8'))
  const missions = await import('../game/missions.js')
  const scene = new THREE.Scene()
  const plain = () => new THREE.MeshBasicMaterial()
  const options = {
    scene, vehicles: [], spawnVehicle: () => null,
    atlas: { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] },
    materials: { opaque: plain(), emissive: plain(), actor: plain() },
  }
  // The night sky needs a renderer. Everything else runs as it does in the game.
  const job = data.missions.missions.find(m => m.id === 'blackout')
  job.forceNight = false
  forgetNight()
  initRegulars(options)
  missions.initMissions(options)
  missions.startMissionById('blackout')
  assert.equal(missions.confirmMissionBriefing(), true)
  relayDone(fresh(), 3)
  closePanel()
  state.district = 'bowl'
  missions.updateMissions(1 / 60)
  state.compliance.tier = 0
  state.district = 'strip'
  state.interior = { id: 'b-side' }
  try {
    missions.updateMissions(1 / 60)
    assert.deepEqual(loopParts(), ['night:drums'], 'stepping inside changes nothing')
    state.radio.stationIndex = (state.radio.stationIndex + 1) % data.radio.stations.length
    missions.updateMissions(1 / 60)
    assert.equal(state.radio.blackout, false, 'the station you picked is the one you hear')
    assert.equal(loopParts(), null)
    assert.equal(state.compliance.tier, 0, 'nobody looks for you in a shop')
    state.interior = null
    missions.updateMissions(1 / 60)
    assert.equal(state.compliance.tier, 1, 'they do on the dark street outside')
  } finally {
    state.interior = null
    job.forceNight = true
    endNight(fresh(), true)
    state.compliance.tier = 0
  }
})
