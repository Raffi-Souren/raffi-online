import assert from 'node:assert/strict'
import test from 'node:test'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 375, height: 507 }

const { state, data } = await import('../engine/state.js')
const { conversationCandidate, startConversation, currentNeighbor } = await import('../game/neighbor-chat.js')
const { advanceDialogue, chooseReply, dismissDialogue, initDialogue, isDialogueBlocking, updateDialogue } = await import('../game/dialogue.js')
const { neighborVoice } = await import('../game/neighbor-voices.js')
data.dialogue = { speakers: {} }
const els = { speaker: {}, text: {} }
initDialogue(els)
const voice = neighborVoice('willow-deliveries')
const actor = (x,z) => ({ x,z,activity: { id:voice.id },mesh: { visible:true, userData:{ rig:'biped' } } })
const p = { x:0,z:0,yaw:0 }
const courier = actor(0,1.5)
const line = () => { updateDialogue(10); return els.text.textContent }
test.beforeEach(() => { dismissDialogue(); state.paused=false })

test('only a visible, safe neighbor within speaking distance in front can offer TALK', () => {
  const behind = actor(0,-1)
  assert.equal(conversationCandidate([behind,courier,actor(.4,2)],p),courier)
  assert.equal(conversationCandidate([behind,actor(0,3)],p),null)
  for (const attribute of ['knockdown','scrap']) {
    const busy = actor(0,1)
    busy.mesh.userData[attribute] = {}
    assert.equal(conversationCandidate([busy],p),null)
  }
  for (const busy of [{verb:'flee'}, {activityState:{crossing:true}}, {reflex:{}}, {activity:null}, {mesh:{visible:false}}]) {
    assert.equal(conversationCandidate([{...courier,...busy}],p),null)
  }
})

test('exit, invalid input and a paused tap never pick for the player', () => {
  startConversation(courier, 23, 0)
  assert.equal(line(),voice.night)
  assert.equal(currentNeighbor(),voice.id)
  assert.equal(chooseReply(8),false)
  state.paused = true
  assert.equal(chooseReply(1),false)
  state.paused = false
  advanceDialogue()
  assert.equal(currentNeighbor(),null)
  startConversation(courier,10,0)
  assert.equal(line(),voice.day)
})

test('two different replies, one callback per visit and a separate response to Heat', () => {
  for (const index of [1,0]) {
    startConversation(courier,11,0)
    assert.equal(line(),voice.day)
    assert.ok(chooseReply(index))
    assert.equal(chooseReply(index),false)
    assert.equal(line(),voice.choices[index].reply)
    advanceDialogue()
    assert.equal(isDialogueBlocking(),false)
    startConversation(courier,11,3)
    assert.equal(line(),voice.heat)
    advanceDialogue()
    startConversation(courier,23,0)
    assert.equal(line(),voice.choices[index].again)
    advanceDialogue()
    assert.equal(currentNeighbor(),null)
  }
})
