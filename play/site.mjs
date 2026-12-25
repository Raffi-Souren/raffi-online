// The whole desktop, end to end: every icon, every window, the Start menu and the shelf.
import { base, launch, visitor, hydrated, layout, DESKTOP, PHONE } from './lib.mjs'
const which = process.argv[2] === 'phone' ? 'phone' : 'desktop'
const browser = await launch()
const v = await visitor(browser, 'site-' + which, which === 'phone' ? PHONE : DESKTOP)
const { page, press, step, shot, touch } = v
const taskbar = page.getByRole('region', { name: 'Desktop taskbar', exact: true })
const win = (id) => page.locator(`[data-window-id="${id}"][role="dialog"]`)
const close = async (id) => { await press(win(id).getByRole('group', { name: 'Window controls' }).getByRole('button', { name: /^Close/ })); await win(id).waitFor({ state: 'hidden' }) }
const slug = (t) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const settle = (ms = 1200) => page.waitForTimeout(ms)

await step('front page', async () => {
  const t = Date.now(); await page.goto(base + '/', { waitUntil: 'domcontentloaded' }); await hydrated(page)
  const ready = Date.now() - t; await settle(2500); await shot('front'); return { ready, layout: await layout(page) }
})
await step('welcome card: press play', async () => { const deck = page.locator('button.welcome-deck'); await press(deck); await page.waitForFunction(() => document.querySelector('button.welcome-deck')?.dataset.deck === 'playing'); await settle(800); await shot('welcome-playing'); await press(deck) })
await step('dismiss welcome', async () => { await press(page.getByRole('button', { name: 'Dismiss welcome' })); await settle(900); await shot('bare-desktop'); return { layout: await layout(page) } })
const apps = [['about', 'About'], ['news', 'News'], ['ipod', 'iPod'], ['games', 'Games'], ['lab', 'Lab'], ['blogroll', 'Blogroll'], ['notes', 'Notes'], ['startup', 'RAF OS']]
for (const [id] of apps) {
  await step('icon ' + id, async () => {
    const t = Date.now()
    await press(page.locator(`[data-desktop-app="${id}"] button`).first())
    await win(id).waitFor(); await settle(id === 'news' || id === 'lab' ? 5000 : 2200)
    await shot('app-' + id)
    const found = await layout(page, `[data-window-id="${id}"]`)
    const words = (await win(id).innerText()).replace(/\s+/g, ' ').slice(0, 260)
    return { opened: Date.now() - t, layout: found, words }
  })
  if (id === 'notes') for (const tab of await win('notes').locator('.notes-tabs button').allInnerTexts()) await step('notes ' + slug(tab), async () => { await press(win('notes').locator('.notes-tabs button', { hasText: tab.trim() }).first()); await settle(1500); await shot('notes-' + slug(tab)); return { layout: await layout(page, '[data-window-id="notes"]') } })
  if (id === 'games') {
    for (const game of ['Snake', 'Brick Breaker', 'Minesweeper']) await step('shelf ' + game, async () => {
      await press(win('games').getByRole('button', { name: new RegExp(game, 'i') }).first()); await settle(2200); await shot('game-' + game.toLowerCase().replace(/\W+/g, '-'))
      const found = await layout(page, '[data-window-id="games"]')
      await press(win('games').getByRole('button', { name: /Game shelf|^Back/ }).first()); await settle(600); return { layout: found }
    })
    await step('shelf On the web', async () => { await press(win('games').getByRole('button', { name: /On the web/ }).first()); await settle(500); await shot('games-web') })
  }
  if (id === 'lab') { const rooms = win('lab').getByRole('navigation', { name: 'Lab collection' }).locator('a'); for (let i = 0; i < await rooms.count(); i++) await step('lab room ' + (await rooms.nth(i).getAttribute('href')), async () => { await press(rooms.nth(i)); await settle(4500); await shot('lab-' + slug((await rooms.nth(i).getAttribute('href')).split('/').pop())) }) }
  if (id === 'startup') await step('RAF OS help', async () => { const input = win('startup').locator('input[type=text], input:not([type]), textarea').first(); await input.fill('help'); await input.press('Enter'); await settle(1500); await shot('rafos-help') })
  await step('close ' + id, () => close(id))
}
await step('radio', async () => { await press(taskbar.getByRole('button', { name: 'Radio', exact: true })); await settle(1800); await shot('radio'); const found = await layout(page); await page.keyboard.press('Escape'); await settle(500); return { layout: found } })
for (const item of ['My Computer', 'Projects', 'REPLAY.EXE', 'CHANGELOG.txt', 'welcome.txt']) await step('Start → ' + item, async () => {
  const start = taskbar.getByRole('button', { name: 'Start menu', exact: true }), row = page.getByRole('button', { name: new RegExp('^' + item.replace('.', '\\.')) }).first()
  if (!(await row.isVisible())) { await press(start); await settle(500) }
  if (item === 'My Computer') await shot('start-menu')
  await press(row); await settle(2600); await shot('start-' + item.toLowerCase().replace(/\W+/g, '-'))
  const id = { 'My Computer': 'system', Projects: 'lab', 'REPLAY.EXE': 'replay', 'CHANGELOG.txt': 'changelog' }[item], found = await layout(page)
  if (id && await win(id).isVisible()) await close(id)
  return { layout: found, open: await page.locator('[data-window-id][role="dialog"]:visible').evaluateAll((all) => all.map((d) => d.dataset.windowId)) }
})
await step('Digging in the Crates', async () => {
  await page.goto(base + '/?app=crates', { waitUntil: 'domcontentloaded' }); await hydrated(page); await win('crates').waitFor(); await settle(2500); await shot('crates')
  return { layout: await layout(page, '[data-window-id="crates"]') }
})
await step('404', async () => { await page.goto(base + '/crates/never-was', { waitUntil: 'domcontentloaded' }); await settle(1500); await shot('404') })
await v.close(); await browser.close()
