import assert from 'node:assert/strict'

/** Fresh touch session at 17:00 Brooklyn time. Position at the street posts,
 * then use the same conversations, offers and controls a visitor would tap. */
export async function playNeighbors(page, out) {
  const tap = selector => page.locator(selector).tap({ timeout: 10_000 })
  const waitLabel = label => page.waitForFunction(expected =>
    document.querySelector('#btn-action')?.textContent === expected, label, { timeout: 12_000 })
  const shot = name => page.screenshot({ path: out + '/bedford-' + name + '-touch.png', style: '#debug { display: none !important }' })
  const time = () => page.evaluate(async () => (await import('/world/engine/state.js')).state.time)
  const report = {}

  async function visit(host, label, id, dx, dz) {
    const post = await page.evaluate(name => window.RAFFI_WORLD.regulars().find(p => p.id === name)?.post, host)
    assert.ok(post && !post.room, host + ' missing from the street')
    await page.evaluate(([x, z]) => window.RAFFI_WORLD.teleport(x, z), [post.x + dx, post.z + dz])
    await waitLabel('TALK')
    await tap('#btn-action')
    await waitLabel('NEXT')
    assert.equal(await page.locator('#subtitle-speaker').textContent(), host.toUpperCase())
    for (let i = 0; i < 6 && await page.locator('#subtitle.show:not(.caption)').count(); i++) await tap('#subtitle-next')
    await waitLabel(label)
    await tap('#btn-action')
    const panel = page.locator('#' + id)
    await panel.waitFor({ timeout: 10_000 })
    const pausedAt = await time()
    // Wait for the slide-in to finish before checking the edges and hit areas.
    const blocked = await panel.evaluate(async root => {
      await Promise.all(root.getAnimations().map(animation => animation.finished))
      return [...root.querySelectorAll('button:enabled')].filter(button => {
        const box = button.getBoundingClientRect()
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        return box.width < 44 || box.height < 44 || box.x < 0 || box.y < 0 ||
          box.right > innerWidth || box.bottom > innerHeight || !button.contains(hit)
      }).map(button => button.id)
    })
    assert.deepEqual(blocked, [], host + ' has obscured or undersized touch controls')
    await shot(id)
    return async exit => {
      assert.equal(await time(), pausedAt, 'street kept running during ' + id)
      await tap(exit)
      await panel.waitFor({ state: 'detached', timeout: 5_000 })
      await page.waitForFunction(async t => (await import('/world/engine/state.js')).state.time > t, pausedAt, { timeout: 10_000 })
    }
  }

  await tap('#btn-phone')
  await tap('#phone-tabs [data-phone-app=contacts]')
  const cook = page.locator('#phone-panel .phone-row').filter({ hasText: 'Cook with Amina' })
  await cook.scrollIntoViewIfNeeded({ timeout: 10_000 })
  await shot('contacts')
  await cook.tap()
  const { waypoint, deli } = await page.evaluate(() => ({
    waypoint: window.RAFFI_WORLD.getWaypoint(),
    deli: window.RAFFI_WORLD.regulars().find(person => person.id === 'amina').post,
  }))
  assert.deepEqual(waypoint, { x: deli.x, z: deli.z, label: 'Cook with Amina', source: 'map' })

  const leaveDeli = await visit('amina', 'COOK', 'sunrise-deli', 0, -1)
  const ticket = () => page.locator('.deli-ticket li').allTextContents()
  const layers = await ticket()
  assert.equal(layers.length, 3)
  await tap('#deli-' + layers[1].toLowerCase())
  assert.equal(await page.locator('.deli-ticket .packed').count(), 0)
  for (const layer of layers) await tap('#deli-' + layer.toLowerCase())
  assert.equal(await page.locator('.roll-top').count(), 1)
  await shot('wrapped')
  await tap('#neighbor-next')
  assert.notDeepEqual(await ticket(), layers)
  await leaveDeli('#sunrise-deli-exit')
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.getWaypoint()), null)
  assert.doesNotMatch(await page.locator('#objective').textContent(), /cook with amina/i)

  const leaveSale = await visit('lorna', 'SELL', 'stoop-sale', 0, -1.7)
  await tap('#sale-clock')
  assert.equal(await page.locator('.sale-table .sold').count(), 0)
  await tap('#sale-lamp')
  assert.equal(await page.locator('#sale-lamp.sold:disabled').count(), 1)
  await leaveSale('#neighbor-done')

  const leaveTable = await visit('otis', 'PLAY', 'dominoes', 1.5, 0)
  assert.equal(await page.locator('.bones-hand button').count(), 7)
  await tap('#dominoes-tile-1')
  await tap('#dominoes-lead')
  // The rack preselects a legal tile. Use the first matching end, or knock.
  const move = page.locator('#dominoes .panel-buttons button:enabled').first()
  for (let turn = 1; turn <= 14; turn++) {
    await move.waitFor({ timeout: 5_000 })
    if (await move.getAttribute('id') === 'dominoes-again') break
    await move.tap()
  }
  await page.waitForSelector('#dominoes-again', { timeout: 5_000 })
  report.result = await page.locator('.bones-result strong').textContent()
  await shot('dominoes-result')
  await tap('#dominoes-again')
  await leaveTable('#dominoes-exit')

  // Read back through the boot-time decoder. Unfinished second turns must
  // leave exactly one result each and the customers must remember the work.
  const saved = await page.evaluate(async () => {
    const { REGULARS_KEY, readMemory } = await import('/world/game/regulars-core.js')
    const { data } = await import('/world/engine/state.js')
    return readMemory(localStorage.getItem(REGULARS_KEY), data.regulars).people
  })
  assert.ok(saved.otis.flags.includes('sunrise') && saved.bea.flags.includes('stoop-lamp'))
  report.orders = saved.amina.score.orders
  report.sales = saved.lorna.score.sales
  report.games = saved.otis.score.games
  assert.deepEqual([report.orders, report.sales, report.games], [1, 1, 1])
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot().active), null)
  return report
}
