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
const {initBlackout,playSong,startNight,stepNight,endNight,nightSnapshot,relayDone}=await import('../game/blackout.js')
const {createMissionRun}=await import('../game/mission-core.js')
const {initParty,partySnapshot}=await import('../game/block-party.js')
const {initRegulars}=await import('../game/regulars.js')
const {closePanel}=await import('../game/panel.js')
const {loopParts}=await import('../engine/audio.js')
test('retry with one or five lights restores the right crew and mix, changing the dial returns audio control', () => {
  const scene = new THREE.Scene()
  const options = {
    scene, atlas: { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] },
    materials: { opaque: new THREE.MeshBasicMaterial(), emissive: new THREE.MeshBasicMaterial(), actor: new THREE.MeshBasicMaterial() },
  }
  initRegulars(options)
  initParty(options)
  initBlackout(options)
  const fresh = () => createMissionRun(data.missions.missions.find(m => m.id === 'blackout'))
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
