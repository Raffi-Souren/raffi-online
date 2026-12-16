import test from 'node:test'
import assert from 'node:assert/strict'
import { createFirstFrameGate } from '../engine/boot-recovery.js'

function fixture() {
  const state = { active: true, hidden: false, failed: false }
  const view = {
    document: { hidden: false },
    frameElement: { getAttribute: name => name === 'aria-hidden' && state.hidden ? 'true' : null },
  }
  const gate = createFirstFrameGate(view, () => state.active, () => state.failed)
  return { state, view, gate }
}

const flush = () => new Promise(resolve => setImmediate(resolve))

test('a visible city starts without a host event, including standalone and inaccessible parents', async () => {
  const { view, gate } = fixture()
  view.frameElement = null
  Object.defineProperty(view, 'parent', { get() { throw new Error('parent is inaccessible') } })
  assert.equal(await gate.wait(), true)
})

test('Arcade can cover the iframe before its first activity message', async () => {
  const { state, gate } = fixture()
  state.hidden = true
  const frames = []
  const waiting = gate.wait().then(show => frames.push(show))
  await flush()
  assert.deepEqual(frames, [])
  state.active = false
  gate.changed()
  state.hidden = false
  await flush()
  assert.deepEqual(frames, [])
  state.active = true
  gate.changed()
  await waiting
  assert.deepEqual(frames, [true])
})

test('a background tab resumes on visibility alone without an embedding host', async () => {
  const { view, gate } = fixture()
  view.frameElement = null
  view.document.hidden = true
  let settled = false
  const waiting = gate.wait().then(show => { settled = true; return show })
  await flush()
  assert.equal(settled, false)
  view.document.hidden = false
  gate.changed()
  assert.equal(await waiting, true)
})

test('a hidden tab and quick switches keep the first frame pending until both surfaces are visible', async () => {
  const { state, view, gate } = fixture()
  state.active = false
  gate.changed() // Activity can arrive before boot reaches the first frame.
  let settled = false
  const waiting = gate.wait().then(show => { settled = true; return show })
  await flush()
  assert.equal(settled, false)
  view.document.hidden = true
  state.active = true
  gate.changed()
  await flush()
  assert.equal(settled, false)
  view.document.hidden = false
  gate.changed()
  state.active = false
  gate.changed()
  await flush()
  assert.equal(settled, false)
  state.active = true
  gate.changed()
  assert.equal(await waiting, true)
})

test('context loss before or during a hidden boot leaves recovery in control without waiting for Back', async () => {
  const { state, gate } = fixture()
  state.active = false
  const waiting = gate.wait()
  state.failed = true
  gate.changed()
  assert.equal(await waiting, false)
  state.active = true
  gate.changed()
  assert.equal(await gate.wait(), false)
})
