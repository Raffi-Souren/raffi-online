// One job, starting a few steps from its marker with the jobs before it already done (a labelled shortcut).
import { launch, visitor, DESKTOP } from './lib.mjs'
import { openCity, run, walk, say, where, finish } from './city.mjs'
import { play, watchHunt } from './jobs.mjs'
const id = process.argv[2], hour = process.argv[3] || null
const ORDER = ['deal-clock', 'crate-dig', 'set-time', 'cold-boot', 'shootout', 'yard-run', 'escort', 'blackout']
const browser = await launch(), v = await visitor(browser, 'job-' + id, DESKTOP, { storage: { 'raffi:welcome-dismissed': '1' } })
let c
try {
  await watchHunt(v.page)
  c = await openCity(v, { every: 8, tier: 'medium', hour })
  await run(c, () => { for (let i = 0; i < 10; i++) { __bot.frame(30); __bot.read() } }) // Jules has something to say first.
  say(c, 'SHORTCUT: jobs before this one marked done, dropped near the marker')
  await run(c, ([done, id]) => { __bot.read(); __M.missions.restoreMissionProgress({ completed: done, unlocked: [...done, id] }); RAFFI_WORLD.dismissDialogue(); const { marker, interior } = __M.data.missions.missions.find((m) => m.id === id); RAFFI_WORLD.teleport(marker.x + 6, marker.z + (interior === 'mainframe' ? 11 : 4)); __bot.frame(30) }, [ORDER.slice(0, ORDER.indexOf(id)), id])
  const m = await run(c, (id) => __M.data.missions.missions.find((m) => m.id === id).marker, id)
  await walk(c, [[m.x, m.z]], { near: 1.4, max: 1200 }); say(c, 'at the marker', await where(c))
  let r = await play(c, id, { arrive: 'here' })
  // Again from the marker, on foot or by whatever is left standing, as anyone would.
  for (let n = 2; n <= 3 && !r.passed; n++) { say(c, 'try', n); if (!(await run(c, () => !!__M.player.vehicle))) await run(c, () => { __bot.board() }); r = await play(c, id) }
} catch (e) { if (c) say(c, 'STOPPED', e.message.split('\n').slice(0, 3).join(' | ')); v.report.problems.push('stopped: ' + e.message.slice(0, 400)); await v.shot('stopped').catch(() => {}) }
if (c) await finish(c)
await v.close(); await browser.close()
