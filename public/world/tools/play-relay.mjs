/**
 * Play a live relay through its controls. Step the same panel clock as the
 * game, one tick per input, so even a slow renderer can time the breaker.
 * Only read snapshots. The actual panel throws the switch and awards credit.
 */
export async function playRelay(page, type, level, touch) {
  const root = page.locator('#' + type)
  const press = selector => page.locator(selector)[touch ? 'tap' : 'click']()
  await root.waitFor({ state: 'visible' })
  if (await root.getAttribute('data-level') !== String(level)) throw new Error('Wrong relay difficulty at ' + type)
  if (await root.locator('#relay-slow').getAttribute('aria-pressed') === 'false') await press('#relay-slow')
  if (type === 'relay-patch') {
    const slots = await page.evaluate(async () => (await import('/world/game/relay-kit.js')).relaySnapshot().order)
    for (const slot of slots) await press('#rp-plug-' + slot)
  } else {
    await page.evaluate(async type => {
      const { relaySnapshot: read } = await import('/world/game/relay-kit.js')
      const { updatePanel } = await import('/world/game/panel.js')
      const { KICK, carrierAt, holdLift, pastTwelve, stepLift } = await import('/world/game/relays-core.js')
      const key = (way, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: way, key: way, bubbles: true }))
      const tick = () => updatePanel(1 / 60)
      const until = (what, check, limit) => {
        for (let i = 0; i < limit; i++) {
          if (check(read())) return
          tick()
        }
        throw new Error(type + ' could not ' + what + ': ' + JSON.stringify(read()))
      }
      const nudge = (distance, minus, plus) => {
        const code = distance > 0 ? plus : minus
        key(code, true)
        tick()
        key(code, false)
      }
      if (type === 'relay-kick') {
        // Do the Bowl first. The first set of handles is stationary.
        for (const handle of read().handles) {
          const x = handle.x / KICK.side, y = (handle.y - KICK.low) / (KICK.high - KICK.low)
          until('aim', s => {
            if (Math.abs(s.aim - x) > 0.02) nudge(x - s.aim, 'ArrowLeft', 'ArrowRight')
            else if (Math.abs(s.rise - y) > 0.02) nudge(y - s.rise, 'ArrowDown', 'ArrowUp')
            else return true
          }, 600)
          document.querySelector('#relay-kick-it').click()
          until('throw a handle', s => s.phase === 'aim' || s.phase === 'done', 100)
        }
      } else if (type === 'relay-lift') {
        for (let piece = 0; piece < 2; piece++) {
          // Forecast the swing on a copy. Only pull the lever on a clear approach.
          until('line up with the pad', s => {
            let probe = holdLift(s, true)
            for (let i = 0; i < 120 && probe.phase === 'hang'; i++) probe = stepLift(probe)
            return probe.phase === 'set' && !probe.event.scraped
          }, 1800)
          key('ArrowDown', true)
          until('set the load', s => s.phase === 'set', 120)
          key('ArrowDown', false)
          until('settle', s => s.piece === piece + 1, 50)
        }
      } else if (type === 'relay-sync') {
        // Bring the incoming clock just above city speed and close before noon.
        until('tune the generator', s => {
          const d = s.match + 0.04 - s.fader
          if (Math.abs(d) < 0.002) return true
          nudge(d, 'ArrowLeft', 'ArrowRight')
        }, 500)
        until('meet the city clock', s => s.slip > 0.08 && s.slip < 0.22 && Math.abs(pastTwelve(s) + 6) < 2, 700)
        document.querySelector('#relay-close').click()
        until('join the grid', s => s.phase === 'done', 10)
      } else if (type === 'relay-mast') {
        // Follow the wandering carrier, tracking both axes together.
        until('hold the song', s => {
          if (s.phase === 'done') return true
          const { x, y } = carrierAt(s)
          key('ArrowUp', s.aim.y < y)
          key('ArrowDown', s.aim.y > y)
          key('ArrowLeft', s.aim.x > x)
          key('ArrowRight', s.aim.x < x)
        }, 450)
      } else throw new Error('Unknown relay ' + type)
    }, type)
  }
  await root.locator('#relay-on').waitFor({ state: 'visible' })
  if (await root.getAttribute('data-quality') !== 'clean') throw new Error('Expected clean rating at ' + type)
  await page.waitForSelector('#blackout-wave')
}
