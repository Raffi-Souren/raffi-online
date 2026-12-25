// Willow Place on foot: the stoop, the blue door, Raffi's room, back outside, then the arcade's street door.
import { launch, visitor, DESKTOP } from './lib.mjs'
import { openCity, run, walk, shot, say, where, wait, live, release, hold, finish, E } from './city.mjs'
const hour = process.argv[2] || '15'
const browser = await launch(), v = await visitor(browser, 'willow-' + hour, DESKTOP, { storage: { 'raffi:welcome-dismissed': '1' } })
let c
try {
  c = await openCity(v, { every: 3, tier: 'high', hour })
  await run(c, () => { __bot.frame(150); __bot.read() }); say(c, 'stoop', await where(c)); await shot(c, 'stoop')
  // Every prompt you pass on the block, in order.
  await run(c, () => { window.__seen = []; __bot.watch(() => { const p = __bot.prompt(); if (p && __seen.at(-1) !== p) __seen.push(p) }) })
  say(c, 'east along the block', await walk(c, [[-440, -152], [-420, -152], [-405, -150]], { near: 1, run: false }, 'east'))
  say(c, 'and back', await walk(c, [[-405, -141.6], [-425, -141.6], [-446, -141.6], [-468, -141.6], [-468, -152], [-458, -152]], { near: 1, run: false }, 'west'))
  say(c, 'prompts passed', await run(c, () => window.__seen))
  const door = await run(c, async () => { const { data } = __M; const d = data.world.landmarks?.find?.((l) => /apartment|raffi/i.test(l.id)) || null; return d && { id: d.id, x: d.x, z: d.z } })
  say(c, 'door is at', door)
  for (const p of [[-448, -152.4], [-448, -153.4], [-448, -154]]) { const r = await walk(c, [p], { near: 0.5, run: false, max: 500, until: [["prompt", "raffi"]] }, "to-door"); if (r === "met") break }
  say(c, 'blue door', await where(c)); await shot(c, 'blue-door')
  await release(c)
  await v.step('through the blue door', async () => { const t = Date.now(); await c.iframe.focus(); await c.page.keyboard.press('e'); await c.page.getByRole('dialog', { name: 'Raffi’s room' }).waitFor({ timeout: 60_000 }); const opened = Date.now() - t; await c.page.waitForTimeout(4500); await v.shot('room'); return { opened } })
  await v.step('look around the room', async () => { for (let i = 0; i < 3; i++) { await c.page.waitForTimeout(1500) } await v.shot('room-settled'); return await c.page.getByRole('dialog', { name: 'Raffi’s room' }).getByRole('button').allTextContents() })
  await v.step('leave by Outside', async () => { const b = c.page.getByRole('button', { name: /^Outside/ }).first(); await b.click(); await c.page.getByRole('dialog', { name: 'Raffi’s room' }).waitFor({ state: 'detached', timeout: 30_000 }); await c.page.waitForTimeout(2500); await v.shot('outside-again') })
  await hold(c); say(c, 'outside again', await where(c))
  // The arcade's street door, across the road.
  await walk(c, [[-450, -152], [-446, -146], [-442.8, -141.2]], { near: 0.7, run: false, until: [['prompt', 'arcade bar']] }, 'to-arcade'); say(c, 'arcade door', await where(c)); await shot(c, 'arcade-door')
  await release(c)
  await v.step('through the arcade door', async () => { const t = Date.now(); await c.iframe.focus(); await c.page.keyboard.press('e'); await c.page.getByRole('button', { name: 'Next cabinet' }).waitFor({ timeout: 90_000 }); const opened = Date.now() - t; await c.page.waitForTimeout(1500); await v.shot('arcade'); return { opened } })
  await v.step('back out to the street', async () => { await c.page.getByRole('button', { name: 'Back to city' }).click(); await c.page.waitForTimeout(2500); await v.shot('street-again') })
  await hold(c); say(c, 'where the arcade lets you out', await where(c)); await shot(c, 'end')
  // One street cabinet, played and left.
  const cab = await walk(c, [[-444, -146], [-444, -151.4]], { near: 0.6, run: false, until: [['prompt', 'overtime|play']] }, 'to-cabinet'); say(c, 'street cabinet', cab, await where(c)); await shot(c, 'street-cabinet')
  await release(c)
  await v.step('play from the street cabinet', async () => { await c.iframe.focus(); await c.page.keyboard.press('e'); await c.page.locator('[data-window-id="world"] [data-game]').waitFor({ timeout: 60_000 }); await c.page.waitForTimeout(1500); await v.shot('street-game'); await c.page.getByRole('button', { name: /^Back to/ }).first().click(); await c.page.waitForTimeout(1500); await v.shot('street-game-left') })
  await hold(c)
} catch (e) { if (c) say(c, 'STOPPED', e.message.split('\n').slice(0, 3).join(' | ')); v.report.problems.push('stopped: ' + e.message.slice(0, 400)); await v.shot('stopped').catch(() => {}) }
if (c) await finish(c)
await v.close(); await browser.close()
