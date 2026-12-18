/** Real city inputs through a whole boat ride and a catch. No teleports or clock overrides. */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'

const url = new URL(process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html')
url.searchParams.set('entry', 'river')
url.searchParams.set('auto', '1')
if (process.env.RAFFI_FUNCTIONAL_TIER) url.searchParams.set('tier', process.env.RAFFI_FUNCTIONAL_TIER)
const out = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-east-river'
await fs.mkdir(out, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.RAFFI_AUDIT_CHROME,
  args: ['--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
})
try {
  for (const [name, width, height, phone] of [['desktop', 1280, 800, false], ['phone', 390, 844, true]]) {
    const context = await browser.newContext({
      viewport: { width, height }, hasTouch: phone, isMobile: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(240_000)
    const touch = phone && await context.newCDPSession(page)
    const errors = []
    const requests = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.text().includes('THREE.WebGLProgram')) errors.push(msg.text()) })
    page.on('request', request => {
      if (/\/game\/(?:east-river|river[-.])/.test(request.url())) requests.push(request.url())
    })
    const capture = tag => page.screenshot({ path: out + '/' + name + '-' + tag + '.png' })
    const press = el => phone ? el.tap() : el.click()
    const panel = page.locator('#east-river')
    const control = id => panel.locator('[data-do="' + id + '"]:visible')
    const phase = id => page.locator('#east-river[data-phase="' + id + '"]').waitFor()
    const readCity = () => page.evaluate(async () => {
      const { state } = await import('/world/engine/state.js')
      return { x: state.player.x, z: state.player.z, time: state.time, paused: state.paused }
    })
    const loseContext = el => el.evaluate(canvas =>
      canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
    async function boardFromStreet() {
      const enter = () => phone ? page.locator('#btn-action').tap() : page.keyboard.press('e')
      await enter()
      // During a slow first paint the city may still be settling focus.
      // Only repeat the physical input if the street still owns it.
      try {
        await page.locator('#river-boarding, #east-river').first().waitFor({ timeout: 30_000 })
      } catch (error) {
        if (!await page.locator('#interaction-prompt.show').isVisible() || await page.locator('#stage').evaluate(el => el.inert)) throw error
        await enter()
      }
      await phase('ride')
    }
    // Playwright tap does not support holding a touch. Use a real Chromium
    // touch sequence for throttle and reeling, including pointer capture.
    async function hold(id, key) {
      if (phone) {
        const box = await control(id).boundingBox()
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
        return () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      await page.keyboard.down(key)
      return () => page.keyboard.up(key)
    }
    try {
      await page.goto(url.href, { waitUntil: 'domcontentloaded' })
      await page.locator('#interaction-prompt.show', { hasText: 'EAST RIVER' }).waitFor()
      const city = await page.locator('#view').elementHandle()
      const start = await readCity()
      assert.equal(start.paused, false)
      assert.deepEqual(requests, [], 'the boat must load only on boarding')
      await capture('landing')
      console.log(name, 'arrived on foot', start)
      if (phone) assert.equal(await page.locator('#btn-action').textContent(), 'BOARD')
      await boardFromStreet()
      assert.ok(requests.length > 0)
      const frozen = await readCity()
      assert.equal(frozen.paused, true)
      assert.ok(await page.locator('#stage').evaluate(el => el.inert))
      assert.equal(await control('cruise').getAttribute('aria-pressed'), 'true')
      await page.waitForFunction(() => parseInt(document.getElementById('river-speed').textContent) >= 13)
      await capture('cruise')
      assert.match(await panel.locator('#river-guide').textContent(), /Bridge shade.*Bluefish/)
      assert.match(await control('log').textContent(), /0\/3 fish/)
      const throttleOff = await hold('fast', 'w')
      await page.waitForFunction(() => parseInt(document.getElementById('river-speed').textContent) > 22)
      await throttleOff()
      assert.equal(await control('cruise').getAttribute('aria-pressed'), 'false')
      const steerOff = await hold('left', 'a')
      await page.waitForFunction(() => document.querySelector('#river-guide b').textContent.includes('↗'))
      await steerOff()
      await press(control('pause'))
      await control('resume').waitFor()
      const speed = await panel.locator('#river-speed').textContent()
      await capture('pause')
      assert.equal(await panel.locator('#river-speed').textContent(), speed)
      await press(control('resume'))
      await press(control('fish'))
      await phase('aim')
      console.log(name, 'throttle, steer, pause, resume and fishing controls reached')
      await capture('aim')
      await press(control('log'))
      await control('resume').waitFor()
      assert.equal(await page.evaluate(() => document.activeElement.dataset.do), 'resume')
      await page.keyboard.press('Space')
      await control('resume').waitFor({ state: 'hidden' })
      await phase('aim')
      await press(control('reel'))
      await phase('wait')
      await capture('float')
      await phase('bite')
      await press(control('reel'))
      await phase('fight')
      // Release at the warning, then wait until the tension bar drops
      // below half. No assumptions about device refresh or wall time.
      for (let cycle = 0; cycle < 18; cycle++) {
        await page.waitForFunction(() =>
          document.getElementById('east-river').dataset.phase !== 'fight' ||
          (document.getElementById('river-meter').dataset.alert === 'false' &&
           parseFloat(document.querySelector('#river-meter i').style.width) < 44), null, { polling: 25 })
        if (await panel.getAttribute('data-phase') !== 'fight') break
        const ease = await hold('reel', 'Space')
        await page.waitForFunction(() =>
          document.getElementById('east-river').dataset.phase !== 'fight' ||
          document.getElementById('river-meter').dataset.alert === 'true', null, { polling: 25 })
        await ease()
      }
      assert.equal(await panel.getAttribute('data-phase'), 'caught', await panel.locator('#river-tip').textContent())
      assert.match(await panel.locator('#river-log').textContent(), /1\/3 fish/)
      await capture('caught')
      await press(control('log'))
      await control('resume').waitFor()
      const stamp = panel.locator('#river-card .landed')
      const size = await stamp.textContent()
      assert.match(size, /^\d+ cm$/)
      await capture('log')
      await press(control('resume'))
      console.log(name, await panel.locator('#river-tip').textContent())
      await press(control('drive'))
      await phase('ride')
      assert.deepEqual(await readCity(), frozen, 'city clock and position stay frozen throughout')
      await page.keyboard.press('Escape')
      async function backOnShore() {
        await panel.waitFor({ state: 'detached' })
        await page.waitForFunction(() => document.activeElement === document.getElementById('view'))
        const back = await readCity()
        assert.deepEqual([back.x, back.z, back.paused], [start.x, start.z, false])
        assert.ok(await city.evaluate(original => original === document.getElementById('view')))
        await page.locator('#interaction-prompt.show', { hasText: 'EAST RIVER' }).waitFor()
      }
      await backOnShore()
      if (phone) await page.locator('#btn-phone').tap()
      else await page.keyboard.press('p')
      await press(page.locator('#phone-river'))
      await capture('phone')
      await press(page.getByRole('button', { name: /Board the boat/ }))
      await phase('ride')
      await press(control('log'))
      assert.equal(await stamp.textContent(), size, 'reboarding keeps the catch')
      await press(control('reset'))
      await panel.locator('#river-guide', { hasText: '0/6' }).waitFor()
      await capture('run')
      await press(control('pause'))
      await press(control('tour'))
      await panel.locator('#river-guide', { hasText: 'Bluefish' }).waitFor()
      assert.match(await control('log').textContent(), /1\/3 fish/)
      await loseContext(panel.locator('canvas'))
      await backOnShore()
      assert.equal(await page.locator('#graphics-error').isVisible(), false)
      await capture('returned')
      console.log(name, 'Escape, phone shortcut, boat context loss and return to the same city passed')
      await boardFromStreet()
      await loseContext(city)
      await panel.waitFor({ state: 'detached' })
      await page.locator('#graphics-retry').waitFor()
      assert.ok(await page.locator('#graphics-error').evaluate(el => el.contains(document.activeElement)))
      await capture('recovery')
      assert.deepEqual(errors, [])
      console.log(name, 'city context recovery passed')
    } catch (error) {
      await capture('failure').catch(() => {})
      console.error(name, errors)
      throw error
    } finally {
      await context.close()
    }
  }
} finally {
  await browser.close()
}
