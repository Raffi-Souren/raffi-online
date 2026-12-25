import assert from 'node:assert/strict'

// A fresh profile keeps the campaign, the previous wrecks and Heat out of
// this drive. Seed a wallet and skip the walk across town. The rest is touch.
export async function checkStreetMeetTouch(browser, url, out) {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, deviceScaleFactor: 1, viewport: { width: 375, height: 507 } })
  page.setDefaultTimeout(90_000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const shot = name => page.screenshot({ path: out + '/street-' + name + '-375x507.png' })
  const tap = selector => page.locator(selector).tap()
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0)
    await page.addStyleTag({ content: '#debug { display:none !important }' })
    const start = await page.evaluate(async () => {
      const { data, state } = await import('/world/engine/state.js')
      const { player } = await import('/world/game/player.js')
      const { mapPlaces } = await import('/world/game/minimap-details.js')
      const { getWaypoint } = await import('/world/game/hud.js')
      const { earn, walletCash, lifeProfile } = await import('/world/game/life.js')
      window.layout = { player, state, getWaypoint, walletCash, lifeProfile }
      earn(75, { quiet: true })
      window.RAFFI_WORLD.dismissDialogue()
      const course = data.world.sideActivities.streetRaces.find(c => c.id === 'waterfront')
      return mapPlaces(data.world).find(p => p.kind === 'race' && p.label === course.name)
    })
    assert.ok(start, 'Waterfront start missing from the map')
    await page.locator('#btn-action', { hasText: /^garage$/i }).tap()
    await tap('#garage-next')
    await tap('#garage-buy')
    await shot('garage-confirm')
    await tap('#garage-buy')
    assert.equal(await page.evaluate(() => window.layout.walletCash()), 30)
    await tap('#garage-part-brakes')
    await tap('#garage-part-brakes')
    await shot('garage-fitted')
    await tap('#garage-drive')
    await page.waitForFunction(() => window.layout.player.vehicle?.id === 'garage-compact')
    assert.deepEqual(await page.evaluate(() => {
      const { player, lifeProfile, walletCash } = window.layout
      return { cash: walletCash(), parts: lifeProfile().garage.compact, brake: player.vehicle.handling.brake }
    }), { cash: 10, parts: ['brakes'], brake: 14 * 1.12 })

    await tap('#btn-pause')
    await tap('[data-pause=map]')
    const places = page.locator('#world-map-places')
    await places.getByRole('button', { name: start.label, exact: true }).tap()
    assert.deepEqual(await page.evaluate(() => window.layout.getWaypoint()),
      { x: start.x, z: start.z, label: start.label, source: 'map' })
    await shot('map')
    await tap('#world-map-back')
    await tap('[data-pause=resume]')
    // First approach in the hatchback. Face north along the same lane as
    // the Waterfront grid. The road marker has to be in view, not just in range.
    const join = page.locator('#street-join')
    const approach = await page.evaluate(async ({ x, z }) => {
      const { cam } = await import('/world/engine/camera.js')
      const { player, state } = window.layout
      const pose = { x, z: z + 21, yaw: Math.PI, speed: 0 }
      Object.assign(player.vehicle, pose)
      Object.assign(state.player, pose)
      player.vehicle.mesh.position.set(x, 0, pose.z)
      cam.target.set(x, 1.4, pose.z)
      window.RAFFI_WORLD.setCameraMode('chase')
      return state.time + 1
    }, start)
    await page.waitForFunction(t => window.layout.state.time >= t, approach)
    await join.waitFor()
    const visible = await page.evaluate(async () => {
      const { gfx } = await import('/world/engine/render.js')
      const { cam } = await import('/world/engine/camera.js')
      const flare = gfx.scene.getObjectByName('Red smoke · street race')
      if (!flare?.visible) return false
      const p = flare.position.clone()
      p.y += 2.5
      p.project(cam.camera)
      return Math.abs(p.x) < .75 && Math.abs(p.y) < .7 && Math.abs(p.z) < 1
    })
    assert.ok(visible, 'smoke missing from the chase view')
    await shot('approach')
    await join.tap()
    await page.locator('#hicks[data-stage=ready][data-street=waterfront]').waitFor()
    assert.equal(await page.evaluate(() => window.layout.player.vehicle.id), 'garage-compact')
    await tap('#btn-pause')
    await tap('[data-pause=race-free]')
    await page.locator('#hicks').waitFor({ state: 'hidden' })

    const until = await page.evaluate(async ({ x, z }) => {
      const { teleportPlayer } = await import('/world/game/player.js')
      // Park clear of the line, then look along the sidewalk, not back
      // into the wall behind the storefront.
      const car = window.layout.player.vehicle
      Object.assign(car, { x, z: z + 21 })
      car.mesh.position.set(x, 0, z + 21)
      teleportPlayer(x - 7, z + 9, Math.atan2(7, -9))
      const { cam } = await import('/world/engine/camera.js')
      cam.target.set(x - 7, 1.45, z + 9)
      window.RAFFI_WORLD.setCameraMode('chase')
      return window.layout.state.time + 1
    }, start)
    await page.waitForFunction(t => window.layout.state.time >= t, until)
    assert.equal(await page.evaluate(() => window.layout.state.mode), 'foot')
    await join.waitFor()
    assert.equal(await join.locator('strong').textContent(), start.label)
    assert.match(await join.locator('small').textContent(), /5 cars.*2 laps/)
    await shot('join')
    await join.tap()
    await page.locator('#hicks[data-stage=ready][data-street=waterfront]').waitFor()
    const grid = await page.evaluate(() => window.RAFFI_WORLD.streetRace())
    assert.deepEqual([grid.stage, grid.cars, grid.laps, grid.rivals.length], ['ready', 5, 2, 4])
    const limit = page.locator('#race-limit')
    await limit.waitFor()
    assert.match(await limit.textContent(), /^\d+$/)
    assert.equal(await page.locator('#btn-nitro').isVisible(), false)
    await shot('grid')
    const { drawCalls, visibleTriangles } = await page.evaluate(() => window.RAFFI_WORLD.stats())
    console.info('Waterfront grid:', drawCalls, 'draws,', visibleTriangles, 'visible triangles')
    assert.ok(drawCalls > 0 && drawCalls < 250 && visibleTriangles > 0 && visibleTriangles < 150000)

    // Hold each real pedal until the simulation responds, independent of
    // renderer speed. Nitro alone must own the throttle on the second press.
    const touch = await page.context().newCDPSession(page)
    const hold = async (selector, check) => {
      const pedal = page.locator(selector)
      await pedal.waitFor()
      const box = await pedal.boundingBox()
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      try {
        await check()
      } finally {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
    }
    try {
      await hold('#btn-action', async () => {
        await page.waitForFunction(() => window.layout.player.vehicle.speed > 5)
        await page.locator('#btn-nitro').waitFor()
        assert.equal(await page.locator('#btn-exit').isVisible(), false)
      })
      const before = await page.evaluate(() => window.layout.player.vehicle.nitro)
      await hold('#btn-nitro', async () => {
        await page.waitForFunction(level => {
          const car = window.layout.player.vehicle
          return car.boosting && car.nitro < level && window.RAFFI_WORLD.streetRace()?.stage === 'racing'
        }, before)
        await page.locator('#nitro[data-state=boost]').waitFor()
        await shot('boost')
      })
    } finally {
      await touch.detach()
    }
    await tap('#btn-pause')
    await tap('[data-pause=race-free]')
    await page.locator('#hicks').waitFor({ state: 'hidden' })
    await page.locator('#btn-nitro').waitFor({ state: 'hidden' })
    await page.locator('#race-limit').waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => window.RAFFI_WORLD.streetRace()), null)
    assert.deepEqual(errors, [])
    console.info('Waterfront touch: bought a compact, fitted brakes, map, red smoke, five cars, two laps, speed limit, boost and free drive passed')
  } catch (error) {
    await shot('failure').catch(() => {})
    throw error
  } finally {
    await page.close()
  }
}
