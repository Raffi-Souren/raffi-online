// The arcade on Willow Place: the floor, the bar, every cabinet and every game.
// node play/arcade.mjs [phone|wide]
import { launch, visitor, layout, base, DESKTOP, PHONE, PHONE_WIDE } from './lib.mjs'
const kind = process.argv[2] || 'desktop', size = { desktop: DESKTOP, phone: PHONE, wide: PHONE_WIDE }[kind]
const browser = await launch(), v = await visitor(browser, 'arcade-' + kind, size, { storage: { 'raffi:welcome-dismissed': '1' } })
const { page, press, shot, step } = v
const world = page.locator('[data-window-id="world"][role="dialog"]')
const button = (name, exact = true) => world.getByRole('button', { name, exact })
const room = world.locator('iframe[title^="Walk around"]')
const rest = (ms = 900) => page.waitForTimeout(ms)
const games = [['borough-gp', 'Borough Grand Prix'], ['overtime', 'Overtime'], ['block-party-brawl', 'Block Party Brawl'], ['dockyard', 'Dockyard'], ['signal-lost', 'Signal Lost'], ['dead-wax', 'Dead Wax']]
const ready = () => button('Next cabinet').waitFor({ timeout: 90_000 })
/** Where the visitor is now, in words. */
const place = () => page.evaluate(() => {
  const dialog = document.querySelector('[data-window-id="world"][role="dialog"]')
  if (dialog?.querySelector('[aria-label="Willow Place Arcade Bar"]')) return 'arcade floor'
  const city = dialog?.querySelector('iframe[title="RAFFI WORLD"]')
  return city && getComputedStyle(city).visibility !== 'hidden' ? 'city' : dialog?.querySelector('[data-game]')?.getAttribute('data-game') || 'a game'
})
await step('open the World window', async () => {
  await page.goto(base + '/?app=world&tier=performance', { waitUntil: 'domcontentloaded' })
  await button('Arcade').waitFor({ timeout: 90_000 }); await rest(1500); await shot('world-window')
})
await step('walk in', async () => { const t = Date.now(); await press(button('Arcade')); await shot('opening'); await ready(); await rest(1600); await shot('entrance'); return { ms: Date.now() - t, layout: await layout(page, '[data-window-id="world"]') } })
await step('look along the cabinets', async () => { const seen = []; for (let i = 0; i < 6; i++) { await press(button('Next cabinet')); await rest(1300); seen.push(await world.getByRole('button', { name: /^Start · / }).textContent()); await shot('cabinet-' + i) } return seen })
await step('go to the bar', async () => { await press(button('Bar')); await button('Show me').waitFor(); await rest(1600); await shot('bar'); return await layout(page, '[data-window-id="world"]') })
await step('look at everything the bar offers', async () => ({ buttons: await world.getByRole('button').allTextContents(), text: (await world.locator('[aria-label="Willow Place Arcade Bar"]').innerText()).replace(/\s+/g, ' ').slice(0, 400) }))
await step('another pick', async () => { await press(button('Another pick')); await rest(400); await shot('pick'); return (await world.locator('[aria-label="Willow Place Arcade Bar"]').innerText()).replace(/\s+/g, ' ').slice(0, 200) })
for (const drink of ['beer', 'wine', 'soft']) if (await world.locator(`[data-drink-kind="${drink}"]`).count()) await step('order: ' + drink, async () => {
  const order = world.locator(`[data-drink-kind="${drink}"]`).first(), label = (await order.innerText()).replace(/\s+/g, ' ')
  await press(order); for (const [i, ms] of [700, 900, 1200, 1500].entries()) { await rest(ms); await shot(`${drink}-pour-${i}`) }
  const card = world.locator('[data-bar-card]'); const said = (await card.innerText().catch(() => '')).replace(/\s+/g, ' ')
  const sip = world.getByRole('button', { name: /^(Take a sip|Sip)/ }); let sips = 0
  for (; sips < 6 && await sip.count(); sips++) { if (!(await sip.first().isEnabled())) break; await press(sip.first()); await rest(700); await shot(`${drink}-sip-${sips}`); await rest(1500) }
  await shot(drink + '-done')
  return { label, said, sips, after: (await card.innerText().catch(() => '')).replace(/\s+/g, ' ') }
})
await step('house pick', async () => { await press(button('Show me the machine')); await world.getByRole('button', { name: /^Start · / }).waitFor(); await rest(1300); await shot('picked') })
await step('back to the bar and the entrance', async () => { if (!(await button('Bar').count())) { await press(button('Entrance')); await rest(1400) } await press(button('Bar')); await rest(1400); await press(button('Entrance')); await rest(1400); await shot('entrance-again') })
await step('the list of games', async () => { await press(button('Games')); await rest(500); await shot('games-list'); const l = await layout(page, '[data-window-id="world"]'); await press(button('Close')); await rest(500); return l })
if (!v.touch) await step('walk with the keys', async () => {
  const canvas = room.contentFrame().locator('canvas'); await canvas.focus()
  for (const [key, ms] of [['w', 1400], ['ArrowRight', 500], ['w', 900], ['a', 700]]) { await page.keyboard.down(key); await rest(ms); await page.keyboard.up(key); await rest(300) }
  await shot('walked'); await page.keyboard.press('b'); await rest(1500); await shot('walked-to-bar'); await press(button('Entrance')).catch(() => {}); await rest(1200)
})
for (const [id, name] of games) await step('play ' + name, async () => {
  if (await place() !== 'arcade floor') { await press(button('Arcade')); await ready() }
  if (!(await button('Play ' + name).count()) && await button('Entrance').count()) { await press(button('Entrance')); await rest(1400) }
  await press(button('Play ' + name)); await room.waitFor({ state: 'detached', timeout: 60_000 }); await rest(1500); await shot(id + '-start')
  // Whatever it asks for first: its own start button.
  const surface = world.locator('.game-surface'), start = surface.getByRole('button', { name: /^(start|play|race|begin|open the dock|drop in|kick off|hit the street|enter|open the yard|practice|drop the needle|new game|go)\b/i }).first()
  const offered = await surface.getByRole('button').allTextContents()
  if (await start.count()) await press(start)
  await rest(4200); await shot(id + '-playing')
  if (v.touch) {
    for (const re of [/^(accelerate|move forward|forward|move right|right)/i, /^(boost|jump|punch|fire|shoot|attack)/i]) { const b = surface.getByRole('button', { name: re }).first(); if (await b.count() && await b.isVisible()) { const box = await b.boundingBox(); if (box) { const cdp = await v.context.newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] }); await rest(1200); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach() } } }
  } else {
    await page.keyboard.down('w'); await page.keyboard.down('ArrowRight'); await rest(500); await page.keyboard.up('ArrowRight'); await rest(1400); await page.keyboard.press('Space'); await page.keyboard.down('ArrowLeft'); await rest(500); await page.keyboard.up('ArrowLeft'); await page.keyboard.up('w')
  }
  await rest(900); await shot(id + '-moving'); const l = await layout(page, '[data-window-id="world"]')
  const way = [await button('Back to the arcade').count() ? 'Back to the arcade' : 'Back to city'][0]
  await press(button(way)); await rest(1800); await shot(id + '-left')
  return { offered: offered.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 10), way, landed: await place(), layout: l }
})
await step('leave for the city', async () => { if (await place() === 'arcade floor') await press(button('Back to city')); await rest(1500); await shot('city'); return await place() })
await v.close(); await browser.close()
