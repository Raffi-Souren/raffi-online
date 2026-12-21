import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { data } = await import('../engine/state.js')
const dialogue = await import('../game/dialogue.js')
data.dialogue = JSON.parse(fs.readFileSync(new URL('../data/dialogue.json', import.meta.url)))
const ready = new Set()
const next = {
  hidden: true,
  classList: { add: name => ready.add(name), remove: name => ready.delete(name) },
  addEventListener() {},
}
const text = { textContent: '' }
dialogue.initDialogue({ next, text })
test.beforeEach(() => dialogue.dismissDialogue())

test('the full arrest call becomes readable on a slow renderer and waits for the player', () => {
  const line = data.dialogue.lines['m-arrested'].text
  for (const hz of [1, 1.8, 2, 5, 20, 60, 120]) {
    dialogue.queueDialogue('m-arrested', { blocking: true })
    assert.equal(next.hidden, false)
    assert.equal(ready.has('ready'), false)
    for (let i = 0; i < Math.ceil(8 * hz); i++) dialogue.updateDialogueFrame(1 / hz)
    assert.equal(text.textContent, line, hz + ' Hz')
    assert.equal(ready.has('ready'), true)
    assert.equal(dialogue.isDialogueBlocking(), true)
    dialogue.advanceDialogue()
    assert.equal(dialogue.isDialogueActive(), false)
  }
})

test('a suspended frame cannot skip the call or consume a passing subtitle', () => {
  dialogue.queueDialogue('m-arrested', { blocking: true })
  dialogue.updateDialogueFrame(30)
  assert.equal(text.textContent.length, 11)
  assert.equal(ready.has('ready'), false)
  dialogue.advanceDialogue()
  assert.equal(ready.has('ready'), true)
  assert.equal(dialogue.isDialogueBlocking(), true)
  dialogue.advanceDialogue()
  dialogue.queueDialogue([{ text: 'Street' }], { duration: .15 })
  dialogue.updateDialogueFrame(1)
  assert.equal(next.hidden, true)
  dialogue.updateDialogueFrame(1)
  assert.equal(text.textContent, 'Street')
  assert.equal(dialogue.isDialogueActive(), true)
})
