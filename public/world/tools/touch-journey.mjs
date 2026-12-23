/** Tap the unobstructed game surface. A button or the movement stick can't wake the camera tools. */
export async function wakeTools(page) {
  const point = await page.evaluate(() => {
    const view = document.getElementById('view')
    for (const u of [.62, .52, .72]) for (const v of [.44, .52, .38, .28]) {
      const x = Math.round(innerWidth * u), y = Math.round(innerHeight * v)
      if (document.elementFromPoint(x, y) === view) return { x, y }
    }
    throw new Error('No clear patch of street to wake touch controls')
  })
  await page.touchscreen.tap(point.x, point.y)
  await page.locator('#hud:not([data-quiet~="secondary"], [data-quiet~="details"]) #btn-cam').waitFor({ state: 'visible' })
}

/** Slow a moving ride with real touch input. The board's second button
 * does a trick, so pull the movement stick back instead of tapping it. */
export async function brakeToStop(page) {
  const ride = await page.evaluate(async () => {
    const { player } = await import('/world/game/player.js')
    return { kind: player.vehicle.kind, speed: player.vehicle.speed }
  })
  if (Math.abs(ride.speed) > .8) {
    const stick = ride.kind === 'skateboard'
    const selector = stick ? '#stick-zone' : ride.speed < 0 ? '#btn-action' : '#btn-second'
    const box = await page.locator(selector).boundingBox()
    if (!box) throw new Error('No braking control ' + selector)
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }
    const cdp = await page.context().newCDPSession(page)
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      // Use partial travel so even a slow render leaves time to lift the
      // thumb before rolling backwards.
      if (stick) await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ ...point, y: point.y + Math.sign(ride.speed) * 30 }],
      })
      await page.waitForFunction(async stick => {
        const { player } = await import('/world/game/player.js')
        return Math.abs(player.vehicle.speed) < (stick ? 1.15 : .8)
      }, stick)
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await cdp.detach()
    }
  }
  await page.locator('#btn-exit').waitFor({ state: 'visible' })
}
