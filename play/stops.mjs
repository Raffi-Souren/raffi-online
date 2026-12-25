// The four Deal Clock addresses: driven for real, then looked at from the sidewalk.
// node play/stops.mjs <hour> <tier> [rushed] [drive]
import { launch, visitor, DESKTOP } from './lib.mjs'
import { openCity, run, walk, shot, say, where, wait, finish } from './city.mjs'
import { play } from './jobs.mjs'
const [hour, tier, ...how] = process.argv.slice(2)
const browser = await launch(), v = await visitor(browser, ['stops', hour, tier, ...how].join('-'), DESKTOP, { storage: { 'raffi:welcome-dismissed': '1' } })
let c
try {
  c = await openCity(v, { every: tier === 'high' ? 5 : 2.5, tier, hour }); c.rushed = how.includes('rushed')
  await run(c, () => { for (let i = 0; i < 10; i++) { __bot.frame(30); __bot.read() } })
  say(c, 'SHORTCUT: dropped near the marker')
  await run(c, () => { __bot.read(); RAFFI_WORLD.dismissDialogue(); RAFFI_WORLD.teleport(66, -246); __bot.frame(30) })
  await walk(c, [[60, -250]], { near: 1.4, max: 1200 })
  await play(c, 'deal-clock', { arrive: 'here' })
  const cost = await run(c, () => __bot.cost); say(c, 'LAP COST', tier, cost); v.report.lap = cost
  if (!how.includes('drive')) {
    say(c, 'SHORTCUT: set down across the street from each address')
    await run(c, () => { __bot.leave() }); c.every = 0
    for (const [name, from, kerb, near] of [
      ['smith', [214, -297.5], [222.5, -297.5], [226.6, -297.4]], ['montague', [61.4, -373], [61.4, -384.6], [61.8, -388.6]],
      ['court', [-94, -238.2], [-103.4, -238.2], [-106.6, -238.6]], ['atlantic', [-40.6, -126], [-40.6, -117.4], [-41.4, -114]]]) {
      await run(c, ([x, z]) => { RAFFI_WORLD.dismissDialogue(); RAFFI_WORLD.teleport(x, z); __bot.frame(20) }, from)
      await walk(c, [kerb], { near: 0.8, run: false, max: 900 }); await shot(c, name + '-front')
      await walk(c, [near], { near: 0.6, run: false, max: 500 }); await shot(c, name + '-door'); say(c, name, await where(c))
      const talk = await run(c, () => { const p = __bot.prompt(); if (/TALK/i.test(p)) { __bot.tap('KeyE'); __bot.frame(150) } return [p, __bot.text('subtitle-text')] }); say(c, name, 'says', talk); await shot(c, name + '-talk'); await run(c, () => { __bot.read(); __bot.frame(20) })
    }
  }
} catch (e) { if (c) say(c, 'STOPPED', e.message.split('\n').slice(0, 3).join(' | ')); v.report.problems.push('stopped: ' + e.message.slice(0, 400)); await v.shot('stopped').catch(() => {}) }
if (c) await finish(c)
await v.close(); await browser.close()
