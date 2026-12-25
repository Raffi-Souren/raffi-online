// Raffi's room, two ways in: Zoom Out from the desktop, and the blue door on Willow Place.
import { base, launch, visitor, hydrated, layout, DESKTOP, PHONE } from './lib.mjs'
const which = process.argv[2] === 'phone' ? 'phone' : 'desktop'
const browser = await launch()
const v = await visitor(browser, 'room-' + which, which === 'phone' ? PHONE : DESKTOP, { storage: { 'raffi:welcome-dismissed': '1' } })
const { page, press, step, shot } = v
const room = page.getByRole('dialog', { name: 'Raffi’s room', exact: true })
const button = (name) => room.getByRole('button', { name, exact: typeof name === 'string' })
const settle = (ms) => page.waitForTimeout(ms)
const still = async (ms = 3500) => settle(ms)
const at = (label) => page.waitForFunction((label) => document.querySelector('[role=dialog][aria-label="Raffi’s room"] button[aria-label="Explore"]')?.textContent.includes(label), label)
/** Uses the Explore wheel like a person: open it, find the row, press it. */
async function explore(label) {
  await press(button('Explore'))
  const list = page.getByRole('dialog', { name: 'Explore', exact: true })
  await list.waitFor()
  for (let i = 0; i < 40; i++) {
    const now = (await list.locator('[role=option][aria-selected=true]').innerText()).trim()
    if (now === label) break
    await press(list.getByRole('button', { name: 'Next option', exact: true })); await settle(60)
  }
  await press(list.getByRole('button', { name: /^(Visit|Done)$/ }))
}
await step('zoom out', async () => {
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' }); await hydrated(page); await settle(800)
  const t = Date.now(); await press(page.getByRole('button', { name: 'Zoom Out', exact: true })); await button('Explore').waitFor({ timeout: 90_000 })
  const ready = Date.now() - t; await still(2500); await shot('overview'); return { ready, layout: await layout(page) }
})
await step('explore menu', async () => { await press(button('Explore')); const list = page.getByRole('dialog', { name: 'Explore', exact: true }); await list.waitFor(); await settle(500); await shot('explore'); await press(list.getByRole('button', { name: 'Close Explore' })) })
for (const label of ['Brooklyn Heights', 'Workbench', 'Mac mini', 'iPod', 'Parking ticket', 'NY Cubans', 'BADCOMPANY flyers', 'Poster wall', 'DJ Sweeterman', 'iLoveRaffi', 'DJ booth', 'JBL L52', 'Vinyl crate', 'Bookshelf', 'RAF RADIO', 'TV', 'Car keys', 'Front door', 'Fireplace', 'Cream sectional', 'College corner', 'Home & Home', 'Room Hoops', 'Runaway', 'Liliyan rug', 'Marni']) {
  await step('spot ' + label, async () => {
    const t = Date.now(); await explore(label); await at(label); await still(3200); await shot('spot-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-'))
    const found = await layout(page)
    if (label === 'DJ booth') { await press(button('Start')); await settle(2500); await shot('booth-playing') }
    if (label === 'Vinyl crate') { for (const _ of [1, 2, 3]) { await press(button('Next record')); await settle(900) } await shot('crate-flipped'); await press(button('Load & play')); await still(4000); await shot('crate-to-deck') }
    if (label === 'TV') {
      await button(/Hicks VHS/).waitFor(); await shot('tv-scores'); await press(button('Hicks VHS')); await settle(1500); await shot('tv-vhs')
      await press(button(/Eject/)); await settle(700); await press(button(/MTV BADCO/)); await settle(5000); await shot('tv-badco'); await press(button(/Guide/)); await settle(900); await shot('tv-guide'); await press(button(/Close .* guide/)); await press(button(/MTV Teenage Angst/)); await settle(4000); await shot('tv-angst')
    }
    if (label === 'Room Hoops') { const c = room.locator('canvas').first(); await c.focus(); for (let i = 0; i < 10; i++) { await page.keyboard.press('Space'); await settle(2600) } await settle(1500); await shot('hoops-final') }
    if (label === 'Marni') { await press(button('Pet Marni')); await settle(700); await shot('marni-purr') }
    return { ms: Date.now() - t, layout: found, says: (await room.locator('footer').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160) }
  })
}
for (const light of ['Golden afternoon', 'Blue hour', 'Midnight']) await step('light ' + light, async () => {
  if (light === 'Golden afternoon') { await page.keyboard.press('Escape'); await settle(1500) }
  await press(button('Lighting')); const list = page.getByRole('dialog', { name: 'Lighting', exact: true }); await list.waitFor()
  for (let i = 0; i < 6 && (await list.locator('[role=option][aria-selected=true]').innerText()).trim() !== light; i++) { await press(list.getByRole('button', { name: 'Next option' })); await settle(80) }
  await press(list.getByRole('button', { name: /^(Apply|Done)$/ })); await still(3500); await shot('light-' + light.split(' ')[0].toLowerCase())
})
await step('front door to the city', async () => {
  await explore('Front door'); await at('Front door'); await still(2500); const t = Date.now(); await press(button(/Enter Raffi World/)); await page.locator('iframe[title="RAFFI WORLD"]').waitFor({ timeout: 60_000 })
  const frame = page.frameLocator('iframe[title="RAFFI WORLD"]'); await frame.locator('#boot-start').waitFor({ timeout: 120_000 }); await settle(3000); await shot('stoop'); return { ms: Date.now() - t }
})
await v.close(); await browser.close()
