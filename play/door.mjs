// From Raffi's room straight to the bar: Zoom Out, front door, "Arcade bar", a drink, a game, and back again.
// node play/door.mjs [phone|desktop]
import { base, launch, visitor, hydrated, layout, DESKTOP, PHONE } from './lib.mjs'
const which = process.argv[2] === 'phone' ? 'phone' : 'desktop'
const browser = await launch()
const v = await visitor(browser, 'door-' + which, which === 'phone' ? PHONE : { ...DESKTOP, viewport: { width: 1024, height: 640 } }, { storage: { 'raffi:welcome-dismissed': '1' } })
const { page, press, step, shot } = v
page.setDefaultTimeout(240_000)
const room = page.getByRole('dialog', { name: 'Raffi’s room', exact: true }), world = page.locator('[data-window-id="world"][role="dialog"]')
const inRoom = (name) => room.getByRole('button', { name, exact: typeof name === 'string' }), button = (name) => world.getByRole('button', { name, exact: typeof name === 'string' })
const rest = (ms) => page.waitForTimeout(ms), since = (t) => Date.now() - t
const place = () => page.evaluate(() => {
  const d = document.querySelector('[data-window-id="world"][role="dialog"]'); if (!d) return 'no world window'
  if (d.querySelector('[aria-label="Willow Place Arcade Bar"]')) return 'arcade floor'
  const game = d.querySelector('[data-game]')?.getAttribute('data-game'); if (game) return game
  const f = d.querySelector('iframe[title="RAFFI WORLD"]'); return f && getComputedStyle(f).visibility !== 'hidden' ? (f.contentDocument?.querySelector('#boot:not(.hidden)') ? 'city title' : 'city street') : 'nothing'
})
await step('zoom out to the room', async () => { await page.goto(base + '/?tier=performance', { waitUntil: 'domcontentloaded' }); await hydrated(page); await rest(800); const t = Date.now(); await press(page.getByRole('button', { name: 'Zoom Out', exact: true })); await inRoom('Explore').waitFor(); await rest(3000); return { ms: since(t) } })
await step('walk to the front door', async () => {
  const t = Date.now(); await press(inRoom('Front door')).catch(async () => { await press(inRoom('Explore')); await press(page.getByRole('option', { name: 'Front door' })) })
  await inRoom(/Arcade bar/).waitFor(); await rest(4000); await shot('front-door'); return { ms: since(t), buttons: await room.getByRole('button').allTextContents(), layout: await layout(page) }
})
await step('through to the bar', async () => { const t = Date.now(); await press(inRoom(/Arcade bar/)); await button('Next cabinet').waitFor(); const ms = since(t); await rest(2500); await shot('arcade'); return { ms, at: await place() } })
await step('order at the bar', async () => { await press(button('Bar')); await button('Show me').waitFor(); await rest(1500); await shot('bar'); await press(button(/^Order Stoop Bubbles/)); await rest(1500); await shot('pouring'); await press(button('Take a sip')); await rest(1500); await shot('sip'); return (await world.locator('[data-bar-card]').innerText()).replace(/\s+/g, ' ') })
await step('one game, then back to that machine', async () => { await press(button(/^Take it to /)); await button(/^Start · /).waitFor(); await rest(1800); await shot('glass-by-the-machine'); await press(button(/^Start · /)); await rest(3500); await shot('game'); const game = await place(); await press(button('Back to the arcade')); await button('Next cabinet').waitFor(); await rest(2000); await shot('back'); return { game, at: await place(), start: await button(/^Start · /).textContent(), glass: await button(/^Take a sip of /).count() } })
await step('out to the city', async () => { const t = Date.now(); await press(button('Back to city')); await rest(4000); await shot('city'); return { ms: since(t), at: await place() } })
await v.close(); await browser.close()
