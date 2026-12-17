import test from 'node:test'
import assert from 'node:assert/strict'
import { createHostActivity } from '../engine/host-activity-core.js'

test('a standalone city can paint immediately', async () => {
  const host = createHostActivity()
  assert.equal(host.active, true)
  await host.whenActive()
})

test('a covered boot resumes once without animation frames or duplicate wakeups', async () => {
  const host = createHostActivity(false)
  let paints = 0
  const ready = host.whenActive().then(() => paints++)
  host.setActive(false)
  await Promise.resolve()
  assert.equal(paints, 0)
  host.setActive(true)
  host.setActive(true)
  await ready
  assert.equal(paints, 1)
})

test('the city can be covered again between loading a character and the first draw', async () => {
  const host = createHostActivity()
  host.setActive(false)
  let drawn = false
  const firstFrame = host.whenActive().then(() => { drawn = true })
  host.setActive(true)
  host.setActive(false)
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(drawn, false)
  host.setActive(true)
  await firstFrame
  assert.equal(drawn, true)
})
