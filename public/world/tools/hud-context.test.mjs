import assert from 'node:assert/strict'
import test from 'node:test'
const { createHudContext, HUD_CONTEXT } = await import('../game/hud-context-core.js')

/** Run a context forward at 60 Hz from `from` to `to`, feeding the same moment. */
function run(ctx, from, to, moment) {
  let show
  for (let t = from; t <= to + 1e-9; t += 1 / 60) show = ctx.update(t, moment)
  return show
}

test('driving clears the secondary HUD and stopping brings back only Phone', () => {
  const ctx = createHudContext()
  const driving = { speed: 12, mode: 'vehicle', cash: '$0', objective: 'GO TO · DEAL CLOCK' }
  assert.equal(ctx.update(0).phone, true)
  assert.equal(run(ctx, 0, 2, driving).secondary, false)
  const quiet = run(ctx, 2, 9, driving)
  assert.deepEqual(quiet, { secondary: false, phone: false, heat: false, details: false, objective: false })
  const stopped = { ...driving, speed: 0 }
  assert.equal(run(ctx, 10, 10 + HUD_CONTEXT.stop - 0.2, stopped).phone, false, 'not at the first instant of a stop')
  assert.deepEqual(run(ctx, 11, 12, stopped), { ...quiet, phone: true }, 'only Phone returns once stopped')
  assert.equal(run(ctx, 12, 12.2, driving).secondary, false, 'gone again on moving off')
})

test('a tap on the view wakes everything for a few seconds', () => {
  const ctx = createHudContext()
  const walking = { speed: 3, mode: 'foot', cash: '$0', objective: 'x' }
  run(ctx, 0, 20, walking)
  ctx.wake(20)
  assert.equal(run(ctx, 20, 20 + HUD_CONTEXT.wake - 0.1, walking).secondary, true)
  assert.equal(run(ctx, 24.2, 25, walking).secondary, false)
})

test('getting in or out of a ride stays quiet until a tap', () => {
  const ctx = createHudContext()
  run(ctx, 0, 20, { speed: 3, mode: 'foot' })
  assert.equal(run(ctx, 20, 21, { speed: 3, mode: 'vehicle' }).secondary, false)
  ctx.wake(21)
  assert.deepEqual(ctx.update(21, { mode: 'vehicle' }), { secondary: true, phone: true, heat: false, details: true, objective: true })
  assert.equal(run(ctx, 21, 26, { speed: 9, mode: 'vehicle' }).secondary, false)
})

test('heat, an unread text, new cash and a new objective each show their own piece', () => {
  const ctx = createHudContext()
  const moving = { speed: 10, mode: 'vehicle', cash: '$0', objective: 'GO TO · A', heat: 0, unread: false }
  run(ctx, 0, 20, moving)
  assert.equal(run(ctx, 20, 21, { ...moving, heat: 2 }).heat, true, 'heat stays up while wanted')
  assert.equal(run(ctx, 21, 22, moving).heat, false)
  const unread = run(ctx, 22, 30, { ...moving, unread: true })
  assert.equal(unread.phone, true)
  assert.equal(unread.secondary, false, 'only the phone, not everything')
  const paid = run(ctx, 30, 31, { ...moving, cash: '$40' })
  assert.equal(paid.details, true, 'cash shows on a change')
  assert.equal(paid.heat, false, 'a payout does not reveal empty Heat')
  assert.equal(run(ctx, 31, 30 + HUD_CONTEXT.cash + 0.5, { ...moving, cash: '$40' }).details, false)
  assert.equal(run(ctx, 40, 41, { ...moving, cash: '$40', objective: 'GO TO · B' }).objective, true, 'a new objective shows')
  assert.equal(run(ctx, 41, 40 + HUD_CONTEXT.objective + 0.5, { ...moving, cash: '$40', objective: 'GO TO · B' }).objective, false)
})

test('the pause menu keeps everything up', () => {
  const ctx = createHudContext()
  run(ctx, 0, 20, { speed: 10, mode: 'vehicle' })
  assert.equal(run(ctx, 20, 21, { speed: 10, mode: 'vehicle', paused: true }).secondary, true)
})

test('closing Pause returns to simple controls even when tapping the view just before pausing', () => {
  const ctx = createHudContext()
  const idle = { mode: 'foot', speed: 0 }
  ctx.update(0, idle)
  ctx.wake(10)
  assert.equal(ctx.update(10, idle).secondary, true)
  assert.equal(ctx.update(10, { ...idle, paused: true }).secondary, true)
  // Game time does not advance in the menu.
  assert.deepEqual(ctx.update(10, idle), { secondary: false, phone: true, heat: false, details: false, objective: false })
  ctx.wake(10)
  assert.equal(ctx.update(10, idle).secondary, true)
})
