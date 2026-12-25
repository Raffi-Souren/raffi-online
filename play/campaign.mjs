// One sitting: a new game from the stoop on Willow Place to the end card.
import { launch, visitor, DESKTOP } from './lib.mjs'
import { openCity, run, walk, shot, say, where, finish } from './city.mjs'
import { play, watchHunt } from './jobs.mjs'
const browser = await launch(), v = await visitor(browser, 'campaign', DESKTOP, { storage: { 'raffi:welcome-dismissed': '1' } })
let c
try {
  await watchHunt(v.page)
  c = await openCity(v, { every: 14, tier: 'medium' })
  say(c, 'outside', c.boot + 'ms', await where(c)); await shot(c, 'stoop')
  await run(c, () => { __bot.frame(120); __bot.read() })
  // Take the car from the garage next door, like Jules says.
  await walk(c, [[-460, -151], [-460, -148.3]], { near: 0.5, max: 1500 }); say(c, 'garage', await where(c)); await shot(c, 'garage')
  say(c, 'took', await run(c, () => __bot.board())); await run(c, () => __bot.read())
  const tried = {}
  for (let n = 0; n < 14; n++) {
    const next = await run(c, () => { __bot.read(); return __bot.snap().offered })
    if (!next) break
    tried[next] = (tried[next] || 0) + 1
    if (tried[next] > 3) { say(c, 'gave up on', next); break }
    const r = await play(c, next)
    if (r.id === 'blackout' && r.passed) break
    // Nothing to ride? Take whatever the last job left standing here.
    if (!(await run(c, () => !!__M.player.vehicle))) await run(c, () => { __bot.board() })
  }
} catch (e) { if (c) say(c, 'STOPPED', e.message.split('\n').slice(0, 3).join(' | ')); v.report.problems.push('stopped: ' + e.message.slice(0, 400)); await v.shot('stopped').catch(() => {}) }
if (c) await finish(c)
await v.close(); await browser.close()
