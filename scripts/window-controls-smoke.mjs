import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { createRequire } from "node:module"

const require = createRequire(new URL("../package.json", import.meta.url))
const { chromium } = require("playwright")
const base = process.env.RAFFI_APP_URL || "http://127.0.0.1:3100"
const out = process.env.RAFFI_QA_OUTPUT_DIR || "/tmp/raffi-window-qa"
await fs.mkdir(out, { recursive: true })
const report = { checks: [], failures: [], errors: [], frameRecoveries: [], worldSeconds: {}, interceptedScorePosts: 0 }
const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
const shell = (page, app) => page.locator(`[role="dialog"][data-window-id="${app}"]`)
const task = (page, app) => page.locator(`[data-window-task="${app}"]`)
const actionTimeout = 15000
// CI draws the World without a graphics card. Its first start holds the whole
// page for 12 to 17 seconds, and one full-screen picture takes 12 to 16.
const worldTimeout = 60000
const pause = (page) => page.waitForTimeout(120)
async function check(name, page, run) {
  if (process.env.RAFFI_QA_FILTER && !new RegExp(process.env.RAFFI_QA_FILTER).test(name)) return
  try {
    await run()
    report.checks.push(name)
    console.info(`PASS ${name}`)
  } catch (error) {
    const dom = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]')
      const card = dialog?.querySelector('button[aria-label="Play Minesweeper"]')
      const ancestors = []
      for (let element = card ?? dialog; element; element = element.parentElement) {
        const style = getComputedStyle(element)
        ancestors.push({ tag: element.tagName, ariaHidden: element.getAttribute("aria-hidden"), inert: element.hasAttribute("inert"), display: style.display, visibility: style.visibility })
      }
      return {
        url: location.href,
        visibility: document.visibilityState,
        frameEvidence: window.__windowQaFrames && {
          ...window.__windowQaFrames,
          ageMs: performance.now() - window.__windowQaFrames.last,
        },
        minesweeperBounds: card?.getBoundingClientRect().toJSON(),
        activeApp: dialog?.dataset.windowId,
        cityBoot: dialog?.querySelector('iframe[title="RAFFI WORLD"]')?.contentDocument?.getElementById("boot-status")?.textContent,
        arcadeFloor: !!dialog?.querySelector('iframe[title="Walk around Willow Place Arcade Bar"]'),
        gameTaskState: document.querySelector(`[data-window-task="${dialog?.dataset.windowId}"]`)?.getAttribute("data-window-state"),
        gameShellModal: dialog?.getAttribute("aria-modal"),
        gameButtonLabels: Array.from(dialog?.querySelectorAll("button") ?? []).map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim()),
        minesweeperCount: dialog?.querySelectorAll('button[aria-label="Play Minesweeper"]').length,
        minesweeperHtml: card?.outerHTML,
        ancestors,
      }
    }).catch((failure) => ({ unavailable: failure.message }))
    const minesweeperRoleCount = await page.getByRole("button", { name: "Play Minesweeper", exact: true }).count().catch(() => null)
    report.failures.push({ name, error: error.stack, dom, minesweeperRoleCount })
    // Name the smoke line that failed: CI evidence artifacts are not always
    // reachable, and a bare Playwright timeout does not say which step stalled.
    const where = error.stack?.split("\n").find((line) => line.includes("window-controls-smoke.mjs"))?.trim()
    console.error(`FAIL ${name}: ${error.message}${where ? ` (${where.replace(/^at\s+/, "")})` : ""}`)
    await page.screenshot({ path: `${out}/${name.replace(/[^a-z0-9-]+/gi, "-")}-failure.png` }).catch(() => {})
  }
}
async function open(page, app, query = "") {
  await page.goto(`${base}/?app=${app}${query}`, { waitUntil: "domcontentloaded" })
  // Actionability waits need animation frames from the page under test. Claim
  // foreground ownership after navigation, including on headless CI runners.
  await page.bringToFront()
  await shell(page, app).waitFor({ state: "visible", timeout: 60000 })
  await task(page, app).waitFor()
  // Visible chrome can arrive before its activity/focus contract settles.
  // Wait for the usable app, rather than giving a role query a fixed head start.
  // This is React state, not paint, so poll on the clock: a RAF poll never
  // returns from a page whose compositor stalled right after navigation, and
  // requireLiveFrames, which recovers that stall, only runs after open().
  await page.waitForFunction((app) => {
    const dialog = document.querySelector(`[role="dialog"][data-window-id="${app}"]`)
    const button = document.querySelector(`[data-window-task="${app}"]`)
    return button?.getAttribute("data-window-state") === "active"
      && dialog?.getAttribute("aria-modal") === "true"
      && !dialog.closest('[aria-hidden="true"], [inert]')
  }, app, { polling: 100 })
  return shell(page, app)
}

async function requireLiveFrames(page, label) {
  await page.bringToFront()
  const { fullscreen, ...initial } = await page.evaluate(() => ({
    count: window.__windowQaFrames.count,
    ageMs: performance.now() - window.__windowQaFrames.last,
    fullscreen: Boolean(document.fullscreenElement),
  }))
  // Without a graphics card one World frame takes 280 to 450 ms, so how recent
  // a frame must be follows the page's own pace. A page that stopped still fails.
  const freshFrames = (count) => {
    const frames = window.__windowQaFrames
    return frames.count >= count + 2 && performance.now() - frames.last < Math.max(250, 3 * frames.gapMs)
  }
  try {
    // Wall-clock polling can observe a stalled compositor; RAF polling cannot.
    // Chromium refuses to resize a window in native full screen, so the rescue
    // below cannot help there. Give those frames the page's own limit.
    await page.waitForFunction(freshFrames, initial.count, { polling: 100, timeout: fullscreen ? undefined : 2000 })
    return
  } catch (error) {
    if (fullscreen || error.name !== "TimeoutError") throw error
  }
  // Some headless CI pages remain visible but stop producing frames. One
  // real resize invalidates that surface, then restores the tested viewport.
  // The normal click still has to pass Playwright's actionability checks.
  const viewport = page.viewportSize()
  assert.ok(viewport, "Expected a viewport for compositor recovery")
  await page.setViewportSize({ ...viewport, width: viewport.width + 1 })
  await page.setViewportSize(viewport)
  await page.bringToFront()
  const count = await page.evaluate(() => window.__windowQaFrames.count)
  await page.waitForFunction(freshFrames, count, { polling: 100 })
  report.frameRecoveries.push({ label, viewport, initial })
  console.info(`RECOVER ${label}: foreground frames resumed at the original viewport`)
}
// The outgoing launcher can supply two fresh frames, then the compositor
// stalls while React loads the board. Observe that gap on the wall clock.
// Allow one existing surface recovery inside the original action deadline.
// Never replay a click or bypass Playwright's visibility or stability checks.
async function mountBudget(page, control, label) {
  const deadline = performance.now() + actionTimeout
  while (performance.now() < deadline) {
    if (await page.evaluate(() => performance.now() - window.__windowQaFrames.last > 500)) {
      await requireLiveFrames(page, label)
      break
    }
    if (await control.isVisible()) break
    await page.waitForTimeout(100)
  }
  const remaining = Math.floor(deadline - performance.now())
  assert.ok(remaining > 0, `${label} failed to mount within ${actionTimeout}ms`)
  return { timeout: remaining }
}
async function bounds(page, dialog, name) {
  const viewport = page.viewportSize()
  const box = await dialog.boundingBox()
  const bar = await page.getByRole("region", { name: "Desktop taskbar", exact: true }).boundingBox()
  assert.ok(box && bar, `${name}: missing visible window/taskbar bounds`)
  assert.ok(box.x >= -1 && box.y >= -1, `${name}: window starts outside viewport`)
  assert.ok(box.x + box.width <= viewport.width + 1, `${name}: window exceeds viewport width`)
  assert.ok(box.y + box.height <= bar.y + 1, `${name}: window overlaps taskbar`)
  const controls = dialog.getByRole("group", { name: "Window controls", exact: true })
  assert.equal(await controls.getByRole("button").count(), 3, `${name}: expected red/yellow/green controls`)
  for (const button of await controls.getByRole("button").all()) {
    const b = await button.boundingBox()
    assert.ok(b && b.width >= 36 && b.height >= 36, `${name}: control is too small or hidden`)
    assert.ok(b.x >= box.x && b.x + b.width <= box.x + box.width + 1, `${name}: title control clipped`)
    assert.ok(b.y >= box.y && b.y + b.height <= bar.y + 1, `${name}: control is outside usable viewport`)
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  return box
}
async function worldFillsScreen(page) {
  await page.waitForFunction(() => {
    const city = document.querySelector('iframe[title="RAFFI WORLD"]')
    const box = city.getBoundingClientRect()
    return (!document.fullscreenEnabled || document.fullscreenElement === city.parentElement)
      && box.x === 0 && box.y === 0 && box.width === innerWidth && box.height === innerHeight
  }, null, { polling: 100 })
}
// Resize the same running city inside the desktop shell, including the short
// phone viewports left by browser chrome. Hit Pause and Resume through both
// documents so a clipped or covered touch target fails the check.
async function phoneWorldSizes(page, frame, expanded) {
  const original = page.viewportSize()
  try {
    for (const [width, height] of [[375, 553], [375, 629], [393, 670], [670, 393], [629, 375], [553, 375]]) {
      const label = `phone-world-${expanded ? "full" : "window"}-${width}x${height}`
      await page.setViewportSize({ width, height })
      await page.waitForFunction(({ width, height, expanded }) => {
        if (innerWidth !== width || innerHeight !== height) return false
        const world = document.querySelector('[data-window-id="world"][role="dialog"]')
        const city = world.querySelector('iframe[title="RAFFI WORLD"]')
        const box = city.getBoundingClientRect()
        const nav = world.querySelector('nav[aria-label="Game navigation"]')
        if (expanded) return !nav && box.left === 0 && box.top === 0 && box.width === width && box.height === height
        if (!nav || box.bottom > height || box.right > width || box.top < nav.getBoundingClientRect().bottom) return false
        // In landscape the controls float over the strip instead of occupying a title bar.
        const title = world.querySelector("h2")
        if (title.classList.contains("sr-only") !== (width > height)) return false
        const buttons = world.querySelectorAll('[aria-label="Window controls"] button, nav button')
        return buttons.length === 6 && [...buttons].every(button => {
          const { x, y, width: w, height: h } = button.getBoundingClientRect()
          return x >= 0 && y >= 0 && x + w <= width && y + h <= height && w >= 44 && h >= 44
            && button.contains(document.elementFromPoint(x + w / 2, y + h / 2))
        })
      }, { width, height, expanded }, { polling: 100 })
      await requireLiveFrames(page, label)
      await frame.locator("#btn-pause").tap()
      const leave = frame.locator('[data-pause="fullscreen"]')
      await leave.waitFor()
      assert.equal(await leave.getAttribute("aria-pressed"), String(expanded), label)
      await frame.locator('[data-pause="resume"]').tap()
      await frame.locator("#pause").waitFor({ state: "hidden" })
      console.info(`PASS ${label}`)
    }
  } finally {
    await page.setViewportSize(original)
    // The host switches title strips on the matchMedia change, one React
    // render after viewport resize. Check taskbar bounds on the restored
    // layout, not the last landscape frame stretched over the taller page.
    if (expanded) await worldFillsScreen(page)
    else await page.waitForFunction(() => {
      const title = document.querySelector('[data-window-id="world"][role="dialog"] h2')
      return title && title.classList.contains("sr-only") === matchMedia("(max-height: 520px)").matches
    })
  }
}
async function minimize(page, app) {
  const dialog = shell(page, app)
  await requireLiveFrames(page, `${app}-minimize`)
  await dialog.getByRole("group", { name: "Window controls" }).getByRole("button", { name: /^Minimize / }).click()
  await dialog.waitFor({ state: "hidden" })
  assert.equal(await task(page, app).getAttribute("data-window-state"), "minimized")
  assert.match(await task(page, app).getAttribute("aria-label"), /^Restore /)
  assert.equal(await dialog.count(), 1, `${app}: minimize unmounted component`)
  assert.equal(await dialog.evaluate((node) => Boolean(node.closest('[aria-hidden="true"]'))), true)
  // Focus is React state, not paint: poll on the clock so a stalled headless
  // compositor cannot hold this wait (the same rule as open()).
  await page.waitForFunction((app) => document.activeElement?.getAttribute("data-window-task") === app, app, { polling: 100 })
}
async function restore(page, app) {
  // The taskbar click needs fresh frames too, and a page whose window was just
  // hidden is where CI's headless compositor has stalled.
  await requireLiveFrames(page, `${app}-restore`)
  await task(page, app).click()
  const dialog = shell(page, app)
  await dialog.waitFor({ state: "visible" })
  await page.waitForFunction((app) => document.querySelector(`[data-window-id="${app}"]`)?.contains(document.activeElement), app, { polling: 100 })
  assert.equal(await task(page, app).getAttribute("data-window-state"), "active")
  return dialog
}
try {
  for (const [name, width, height] of [
    ["desktop", 1280, 900],
    ["phone", 393, 852],
    ["small-phone", 320, 640],
    ["landscape", 852, 393],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: name !== "desktop", hasTouch: name !== "desktop" })
    const page = await context.newPage()
    page.setDefaultTimeout(actionTimeout)
    page.on("pageerror", (error) => report.errors.push({ viewport: name, error: error.message }))
    await page.route("**/*", (route) => {
      const request = route.request(), url = new URL(request.url())
      if (url.pathname.startsWith("/api/scores")) {
        if (request.method() === "POST") report.interceptedScorePosts++
        return route.fulfill({ json: { scores: [], success: true } })
      }
      if (url.pathname === "/api/raf-os") return route.fulfill({ json: { available: false, providers: [] } })
      if (url.origin !== new URL(base).origin) return route.abort()
      return route.continue()
    })
    // Observe real render output; no production hooks or game-state changes.
    await page.addInitScript(() => {
      window.__windowQaFrames = { count: 0, last: performance.now(), gapMs: 0, maxGapMs: 0 }
      const observeFrame = (now) => {
        const frames = window.__windowQaFrames
        frames.count++
        frames.gapMs = now - frames.last
        frames.maxGapMs = Math.max(frames.maxGapMs, frames.gapMs)
        frames.last = now
        requestAnimationFrame(observeFrame)
      }
      requestAnimationFrame(observeFrame)
      const fill = CanvasRenderingContext2D.prototype.fillRect
      CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
        if (w === 20 && h === 3 && y === 426) this.canvas.dataset.qaPaddle = String(x + 10)
        return fill.call(this, x, y, w, h)
      }
      const arc = CanvasRenderingContext2D.prototype.arc
      CanvasRenderingContext2D.prototype.arc = function (x, y, radius, ...rest) {
        if (radius === 4.5) this.canvas.dataset.qaBall = JSON.stringify([x, y])
        return arc.call(this, x, y, radius, ...rest)
      }
    })
    for (const app of ["notes", "blogroll", "about", "ipod", "crates", "games", "startup", "counter", "replay", "changelog"]) {
      await check(`${name}-${app}-controls`, page, async () => {
        const dialog = await open(page, app)
        const original = await bounds(page, dialog, app)
        await dialog.getByRole("button", { name: "Maximize window", exact: true }).click()
        const expanded = await bounds(page, dialog, `${app} maximized`)
        assert.ok(expanded.width >= original.width && expanded.height >= original.height, `${app}: maximize shrank window`)
        await page.screenshot({ path: `${out}/${name}-${app}-maximized.png` })
        await dialog.getByRole("button", { name: "Restore window", exact: true }).click()
        const restored = await bounds(page, dialog, `${app} restored`)
        for (const key of ["x", "y", "width", "height"]) assert.ok(Math.abs(restored[key] - original[key]) < 2, `${app}: restore changed ${key}: ${JSON.stringify({ original, restored })}`)
        await minimize(page, app)
        await restore(page, app)
        await task(page, app).click()
        await dialog.waitFor({ state: "hidden" })
        assert.equal(await task(page, app).getAttribute("data-window-state"), "minimized")
        await restore(page, app)
        await dialog.getByRole("button", { name: "Close window", exact: true }).click()
        await task(page, app).waitFor({ state: "detached" })
        await dialog.waitFor({ state: "hidden" })
        await page.waitForFunction((app) => {
          const launcher = document.querySelector(`[data-desktop-app="${app}"] button`)
          return document.activeElement === (launcher || document.querySelector('button[aria-label="Start menu"]'))
        }, app)
      })
    }
    if (name === "phone") await check("phone-repeat-task-tap", page, async () => {
      try {
        await page.setViewportSize({ width: 390, height: 844 })
        const notes = await open(page, "notes")
        const button = task(page, "notes")
        const before = await button.boundingBox()
        // Tap near the left edge twice without relocating the finger. The
        // newly revealed question block used to occupy this exact spot.
        const x = before.x + 6, y = before.y + before.height / 2
        await page.touchscreen.tap(x, y)
        await notes.waitFor({ state: "hidden" })
        await page.locator("[data-mystery-chase] button").waitFor()
        const after = await button.boundingBox()
        assert.ok(Math.abs(after.x - before.x) < 1, "NOTES moved when the question block appeared")
        await page.touchscreen.tap(x, y)
        await notes.waitFor({ state: "visible" })
        assert.equal(await button.getAttribute("data-window-state"), "active")
        assert.equal(await task(page, "crates").count(), 0)
      } finally {
        await page.setViewportSize({ width, height })
      }
    })
    await check(`${name}-radio-over-window`, page, async () => {
      const about = await open(page, "about")
      const tray = page.locator('button[data-radio-toggle][aria-label="Radio"]')
      await tray.click()
      const radio = page.getByRole("dialog", { name: "Radio", exact: true })
      await radio.waitFor()
      await page.waitForFunction(() => document.activeElement?.matches('[data-radio-panel] button[aria-label="Close radio"]'))
      await page.keyboard.press("Shift+Tab")
      assert.ok(await radio.evaluate(panel => panel.contains(document.activeElement)), "Tab left the open tuner")
      await page.keyboard.press("Escape")
      await radio.waitFor({ state: "detached" })
      await pause(page)
      assert.ok(await about.isVisible(), "Closing Radio also closed About")
      assert.ok(await tray.evaluate(button => document.activeElement === button), "Focus did not return to the radio button")
      await page.keyboard.press("Escape")
      await about.waitFor({ state: "detached" })
    })
    if (name === "small-phone") await check("short-phone-first-visit", page, async () => {
      const feed = "**/api/news"
      // A live score intentionally replaces a headline on compact screens.
      const sports = "**/api/sports"
      await page.route(sports, route => route.fulfill({ json: {
        teams: [{ id: "liverpool", live: null }], generatedAt: Date.now(),
      } }))
      await page.route(feed, route => route.fulfill({ json: {
        edition: { dateLabel: "Wednesday, December 30", slot: "10AM", nextAt: Date.now() + 60000 },
        stories: ["music", "world", "style"].map((lane, i) => ({
          id: lane, lane, title: "A headline long enough to wrap onto two lines on a very small phone",
          publishedAt: Date.now() - i, source: "Resident Advisor",
        })),
      } }))
      try {
        for (const [w, h] of [[320, 568], [375, 667], [390, 710]]) {
          await page.setViewportSize({ width: w, height: h })
          await page.goto(base, { waitUntil: "domcontentloaded" })
          await page.locator('[data-welcome-headlines="ready"]').waitFor({ state: "attached" })
          assert.equal(await page.locator(".welcome-headline:visible").count(), w === 320 ? 1 : 3)
          const drive = page.getByRole("button", { name: "Drive Brooklyn in Raffi World", exact: true })
          assert.ok(await drive.evaluate(button => {
            const rect = button.getBoundingClientRect()
            return rect.height >= 44 && button.scrollWidth <= button.clientWidth &&
              button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
          }), "World must be directly reachable from the welcome card")
          // Return from an app to reveal the block with the card still expanded.
          await page.locator('[data-desktop-app="about"] button').click()
          const about = shell(page, "about")
          await about.getByRole("button", { name: "Close window", exact: true }).click()
          await about.waitFor({ state: "hidden" })
          const mystery = page.locator("[data-mystery-chase] button")
          await mystery.focus()
          const fits = await page.evaluate(() => {
            const grid = document.querySelector("[data-desktop-icons]")
            const welcome = document.querySelector("[data-desktop-welcome]")
            const block = document.querySelector("[data-mystery-chase] button").getBoundingClientRect()
            const bar = document.querySelector('[aria-label="Desktop taskbar"]').getBoundingClientRect()
            const apps = [...grid.querySelectorAll("[data-desktop-app] button")].map(el => el.getBoundingClientRect())
            const tips = [...grid.querySelectorAll('[role="tooltip"]')].map(el => el.getBoundingClientRect())
            return {
              grid: grid.scrollHeight <= grid.clientHeight + 1 && grid.scrollWidth <= grid.clientWidth + 1,
              card: welcome.scrollHeight <= welcome.clientHeight + 1,
              apps: apps.length === 8 && apps.every(box => box.top >= welcome.getBoundingClientRect().bottom && box.bottom <= bar.top),
              tips: tips.every(box => box.left >= 0 && box.right <= innerWidth),
              dock: block.top >= bar.top && block.bottom <= innerHeight && block.left >= 0 && block.right <= innerWidth,
            }
          })
          assert.ok(Object.values(fits).every(Boolean), `${w}×${h}: ${JSON.stringify(fits)}`)
        }
        await page.setViewportSize({ width: 667, height: 375 })
        const expanded = page.locator('[data-desktop-welcome][data-collapsed="false"]')
        assert.ok(await expanded.evaluate(card => card.scrollHeight <= card.clientHeight + 1),
          "the landscape welcome card must show the World shortcut without scrolling")
      } finally {
        await page.unroute(feed)
        await page.unroute(sports)
        await page.setViewportSize({ width, height })
      }
    })
    await check(`${name}-show-desktop`, page, async () => {
      const about = await open(page, "about")
      await page.getByRole("button", { name: "Digging in the Crates", exact: true }).click()
      const crates = shell(page, "crates")
      await crates.waitFor({ state: "visible" })
      // Quick Launch and the tray must leave the window buttons room to be
      // tapped: swipe each one into view, and its middle is the button.
      const room = await page.evaluate(() => {
        const group = document.querySelector('[aria-label="Open windows"]')
        return Array.from(group.querySelectorAll("[data-window-task]"), (button) => {
          button.scrollIntoView({ block: "nearest", inline: "nearest" })
          const b = button.getBoundingClientRect()
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
          return { task: button.dataset.windowTask, group: Math.round(group.getBoundingClientRect().width), button: Math.round(b.width), hit: button.contains(hit) }
        })
      })
      for (const entry of room) assert.ok(entry.group >= entry.button && entry.hit, `the taskbar has no room for a window button: ${JSON.stringify(entry)}`)
      const showDesktop = page.getByRole("button", { name: "Show desktop", exact: true })
      await showDesktop.click()
      await about.waitFor({ state: "hidden" })
      await crates.waitFor({ state: "hidden" })
      for (const app of ["about", "crates"]) assert.equal(await task(page, app).getAttribute("data-window-state"), "minimized")
      // The secret level lives in Quick Launch, even on a wide desktop
      // with motion enabled. A reveal cannot push a minimized task aside.
      const shortcut = page.locator("[data-mystery-chase] button")
      await shortcut.waitFor()
      const docked = await shortcut.evaluate((button) => {
        const bar = button.closest('[aria-label="Desktop taskbar"]').getBoundingClientRect()
        const b = button.getBoundingClientRect()
        return b.top >= bar.top && b.bottom <= bar.bottom && b.left >= bar.left && b.right <= bar.right
          && b.width >= 32 && b.height >= 32 && getComputedStyle(button).animationName === "none"
          && button.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))
      })
      assert.ok(docked, "the secret level must stay still and clickable in the taskbar")
      if (name === "desktop") await page.screenshot({ path: `${out}/desktop-secret-shortcut.png` })
      assert.equal(await showDesktop.getAttribute("aria-disabled"), null, "nothing to bring back")
      await showDesktop.click()
      await about.waitFor({ state: "visible" })
      await crates.waitFor({ state: "visible" })
      assert.equal(await task(page, "crates").getAttribute("data-window-state"), "active", "the window on top came back on top")
      assert.equal(await task(page, "about").getAttribute("data-window-state"), "background")
      for (const app of ["crates", "about"]) {
        await shell(page, app).getByRole("button", { name: "Close window", exact: true }).click()
        await task(page, app).waitFor({ state: "detached" })
      }
      assert.equal(await showDesktop.getAttribute("aria-disabled"), "true", "an empty desktop has nothing to show")
    })
    // On a phone the icons are a home screen: four to a row (three on the
    // narrowest), low on the screen, straight on the sky, each the same tile.
    if (name === "phone" || name === "small-phone") await check(`${name}-handheld-home`, page, async () => {
      await page.goto(`${base}/`, { waitUntil: "domcontentloaded" })
      await page.locator('[data-desktop-app="about"] button').waitFor()
      const layout = await page.evaluate(() => {
        const grid = document.querySelector("[data-desktop-icons]")
        const apps = Array.from(document.querySelectorAll("[data-desktop-app] button"), (button) => button.getBoundingClientRect())
        const tiles = Array.from(document.querySelectorAll("[data-desktop-app] .desktop-icon-art"), (art) => {
          const box = art.getBoundingClientRect()
          return `${Math.round(box.width)}x${Math.round(box.height)} r${getComputedStyle(art).borderTopLeftRadius}`
        })
        return {
          apps: Array.from(document.querySelectorAll("[data-desktop-app]"), (app) => app.dataset.desktopApp),
          columns: new Set(apps.map((box) => Math.round(box.left))).size,
          top: Math.min(...apps.map((box) => box.top)),
          deck: getComputedStyle(grid, "::after").content,
          tiles: Array.from(new Set(tiles)),
          wallpaper: getComputedStyle(document.querySelector("[data-desktop-bg] img")).display,
          barTop: document.querySelector('[aria-label="Desktop taskbar"]').getBoundingClientRect().top,
          sideways: document.documentElement.scrollWidth - innerWidth,
        }
      })
      assert.equal(layout.columns, name === "phone" ? 4 : 3, JSON.stringify(layout))
      // The extras live in the Start menu, not on the home screen.
      assert.deepEqual(layout.apps, ["about", "news", "ipod", "games", "lab", "blogroll", "notes", "startup"])
      assert.equal(layout.deck, "none", "nothing should cover the sky behind the apps")
      assert.equal(layout.tiles.length, 1, `every app should be the same rounded tile: ${layout.tiles}`)
      assert.notEqual(layout.wallpaper, "none", "the original wallpaper should be visible underneath the phone icons")
      assert.ok(layout.sideways <= 1, "the home screen scrolls sideways")
      if (name === "phone") assert.ok(layout.top > layout.barTop / 2, `the apps should sit low, within a thumb's reach: ${JSON.stringify(layout)}`)
      await page.screenshot({ path: `${out}/${name}-handheld-home.png` })
      await page.getByRole("button", { name: "Start menu", exact: true }).click()
      for (const item of ["Projects", "REPLAY.EXE", "CHANGELOG.txt"]) await page.getByRole("menuitem", { name: item, exact: true }).waitFor()
      const fits = await page.getByRole("menu", { name: "Start menu", exact: true }).evaluate((menu) => {
        const list = [...menu.querySelectorAll("div")].find((el) => getComputedStyle(el).overflowY === "auto")
        return { scroll: list.scrollHeight, client: list.clientHeight }
      })
      assert.ok(fits.scroll <= fits.client + 1, `the Start menu should fit without scrolling: ${JSON.stringify(fits)}`)
      await page.getByRole("button", { name: "Close Start menu", exact: true }).click()
    })
    await check(`${name}-blogroll-filter-and-notes-tab`, page, async () => {
      const blog = await open(page, "blogroll")
      await blog.getByRole("textbox", { name: "Search sites", exact: true }).fill("music")
      await minimize(page, "blogroll")
      await restore(page, "blogroll")
      assert.equal(await blog.getByRole("textbox", { name: "Search sites", exact: true }).inputValue(), "music")
      // Notes has category tabs, rather than a text filter.
      const notes = await open(page, "notes")
      await notes.getByRole("button", { name: "🎓 Papers", exact: true }).click()
      await minimize(page, "notes")
      await restore(page, "notes")
      assert.equal(await notes.getByRole("button", { name: "🎓 Papers", exact: true }).getAttribute("aria-pressed"), "true")
    })
    await check(`${name}-crate-quick-launch-preserves-session`, page, async () => {
      const dialog = await open(page, "crates")
      const currentTitle = () => dialog.locator("h2").last().innerText()
      const before = await currentTitle()
      const handle = await dialog.elementHandle()
      await minimize(page, "crates")
      await page.getByRole("button", { name: "Digging in the Crates", exact: true }).click()
      await dialog.waitFor({ state: "visible" })
      assert.equal(await currentTitle(), before, "restoring crate selected another track")
      assert.ok(await dialog.evaluate((node, old) => node === old, handle))
      await page.getByRole("button", { name: "Digging in the Crates", exact: true }).click()
      assert.equal(await task(page, "crates").getAttribute("data-window-state"), "active", "quick launch minimized active crate")
    })
    await check(`${name}-background-window-switching`, page, async () => {
      const notes = await open(page, "notes")
      await notes.getByRole("button", { name: "🎓 Papers", exact: true }).click()
      await page.getByRole("button", { name: "Start menu", exact: true }).click()
      await page.getByRole("menuitem", { name: "Blogroll", exact: true }).click()
      const blog = shell(page, "blogroll")
      await blog.waitFor({ state: "visible" })
      await blog.getByRole("textbox", { name: "Search sites", exact: true }).fill("music")
      assert.equal(await task(page, "notes").getAttribute("data-window-state"), "background")
      await task(page, "notes").click()
      assert.equal(await task(page, "notes").getAttribute("data-window-state"), "active")
      assert.equal(await notes.getByRole("button", { name: "🎓 Papers", exact: true }).getAttribute("aria-pressed"), "true")
      await notes.getByRole("group", { name: "Window controls" }).getByRole("button", { name: /^Minimize / }).click()
      await notes.waitFor({ state: "hidden" })
      assert.equal(await task(page, "blogroll").getAttribute("data-window-state"), "active")
      await page.waitForFunction(() => document.querySelector('[data-window-id="blogroll"]')?.contains(document.activeElement))
      assert.equal(await blog.getByRole("textbox", { name: "Search sites", exact: true }).inputValue(), "music")
      await page.screenshot({ path: `${out}/${name}-taskbar-switching.png` })
    })
    // Exercise the board before the World runs. On CI, tearing down the 3D
    // iframe can stall the next page's compositor past the board's mount deadline.
    await check(`${name}-minesweeper-timer-on-hide`, page, async () => {
      const dialog = await open(page, "games")
      await requireLiveFrames(page, `${name}-minesweeper-launcher`)
      // This card swaps React content without navigating. In CI the click
      // completed, but Playwright's implicit navigation wait stalled. Wait for
      // the actual board below, while preserving normal click actionability.
      await page.getByRole("button", { name: "Play Minesweeper", exact: true }).click({ noWaitAfter: true })
      // Every click below needs fresh frames for actionability, and CI's desktop
      // compositor has stalled after the card swaps in the board. Recover first.
      const cell = dialog.getByRole("button", { name: "Row 4, column 4: hidden", exact: true })
      await cell.waitFor(await mountBudget(page, cell, `${name}-minesweeper-mount`))
      await requireLiveFrames(page, `${name}-minesweeper-board`)
      await cell.click()
      const clock = dialog.locator('[aria-label^="Elapsed time "]')
      await page.waitForTimeout(350)
      const seconds = async () => Number((await clock.getAttribute("aria-label")).match(/[\d.]+/)[0])
      assert.ok(await seconds() > 0, "Minesweeper timer did not start")
      await minimize(page, "games")
      const before = await seconds()
      await page.waitForTimeout(750)
      assert.equal(await seconds(), before, "hidden Minesweeper timer advanced")
      await restore(page, "games")
      assert.ok(await seconds() - before < 0.3, "Minesweeper included minimized time")
      await page.waitForTimeout(350)
      assert.ok(await seconds() > before, "Minesweeper timer did not resume")
    })
    await check(`${name}-game-shelf-and-world-arcade`, page, async () => {
      const shelf = await open(page, "games")
      const button = (host, name) => host.getByRole("button", { name, exact: true })
      const cards = shelf.getByRole("button", { name: /^Play / })
      for (const title of ["Snake", "Brick Breaker", "Minesweeper", "Raffi World"]) {
        await button(shelf, `Play ${title}`).waitFor()
      }
      assert.equal(await cards.count(), 4, "the desktop shelf should contain only four games")
      const links = shelf.getByRole("link")
      assert.equal(await links.count(), 0, "web games must stay off the Desktop tab")
      await button(shelf, "On the web").click()
      await links.first().waitFor()
      assert.equal(await cards.count(), 0, "web games should be links")
      const games = await links.evaluateAll(nodes => nodes.map(a => ({ host: a.hostname, target: a.target })))
      assert.deepEqual(games.map(game => game.host).sort(), ["defjamfightforny.fun", "pes6.optijuegos.net"])
      assert.ok(games.every(game => game.target === "_blank"), "external games must preserve the desktop")
      await button(shelf, "Desktop").click()
      await button(shelf, "Play Raffi World").click()
      const world = shell(page, "world")
      const city = world.locator('iframe[title="RAFFI WORLD"]')
      await city.waitFor()
      const frame = await city.elementHandle()
      if (name !== "desktop") {
        const gestures = await world.evaluate(dialog => {
          const title = dialog.querySelector('[aria-label="Window controls"]').parentElement
          const strip = dialog.querySelector('nav[aria-label="Game navigation"]')
          return [dialog, title, strip].map(node => getComputedStyle(node).touchAction)
        })
        assert.deepEqual(gestures, ["manipulation", "manipulation", "manipulation"], "double-tap zoom must be off across the whole World frame")
      }
      await button(world, "Arcade").click()
      for (const title of ["Borough Grand Prix", "Overtime", "Alien vs Predator", "Super Mash Bros", "Dead Wax", "Block Party Brawl"]) {
        await button(world, `Play ${title}`).waitFor()
      }
      assert.equal(await world.getByRole("button", { name: /^Play / }).count(), 6)
      await button(world, "Back to city").click()
      await city.waitFor()
      assert.ok(await city.evaluate((node, old) => node === old, frame), "browsing the Arcade replaced the city")
    })
    await check(`${name}-game-pause-and-input-isolation`, page, async () => {
      const dialog = await open(page, "games")
      await page.getByRole("button", { name: "Play Brick Breaker", exact: true }).click()
      const game = dialog.locator('[aria-label="Brickbreaker arcade"]')
      await game.getByRole("button", { name: "Start campaign", exact: true }).click()
      const canvas = game.locator("canvas"), handle = await canvas.elementHandle()
      await game.getByRole("button", { name: "Launch or fire", exact: true }).click()
      await page.waitForTimeout(250)
      await minimize(page, "games")
      await pause(page)
      const pose = () => canvas.evaluate((node) => ({ paddle: node.dataset.qaPaddle, ball: node.dataset.qaBall }))
      const before = await pose()
      await page.keyboard.down("ArrowRight")
      await page.waitForTimeout(220)
      await page.keyboard.up("ArrowRight")
      assert.deepEqual(await pose(), before, "hidden game moved after keyboard input")
      await restore(page, "games")
      assert.ok(await canvas.evaluate((node, old) => node === old, handle), "restoring replaced the selected game")
      await game.getByRole("button", { name: "Resume Brickbreaker", exact: true }).waitFor()
      assert.equal(await dialog.getByRole("button", { name: "Play Brick Breaker", exact: true }).count(), 0)
      await game.getByRole("button", { name: "Resume Brickbreaker", exact: true }).click()
      await game.getByRole("button", { name: "Pause Brickbreaker", exact: true }).waitFor()
      await page.screenshot({ path: `${out}/${name}-game-restored.png` })
      await dialog.getByRole("button", { name: "Close window", exact: true }).click()
      await task(page, "games").waitFor({ state: "detached" })
      await dialog.waitFor({ state: "hidden" })
    })
    await check(`${name}-signal-lost-pause-on-hide`, page, async () => {
      const world = await open(page, "world")
      await world.getByRole("button", { name: "Arcade", exact: true }).click()
      const cabinet = world.getByRole("button", { name: "Play Alien vs Predator", exact: true })
      await cabinet.waitFor()
      const city = await world.locator('iframe[title="RAFFI WORLD"]').elementHandle()
      const painted = () => city.evaluate(node => !!node.contentDocument?.querySelector("#boot.scene-ready"))
      const alreadyPainted = await painted()
      await requireLiveFrames(page, `${name}-signal-lost-launcher`)
      await cabinet.evaluate(button => button.addEventListener("click", () => {
        window.__floorMountedAtClick = !!document.querySelector('iframe[title="Walk around Willow Place Arcade Bar"]')
      }, { once: true, capture: true }))
      await cabinet.click()
      console.info(name, "Arcade shortcut", await page.evaluate(() => window.__floorMountedAtClick) ? "with floor" : "before floor")
      // Let the camera finish entering the cabinet. Frames from the floor
      // don't establish that the new game surface is painting.
      await cabinet.waitFor({ state: "detached" })
      await requireLiveFrames(page, `${name}-signal-lost-board`)
      const game = world.locator('[data-game="signal-lost"]')
      const start = game.getByRole("button", { name: "Enter the substation", exact: true })
      await start.click(await mountBudget(page, start, `${name}-signal-lost-mount`))
      await page.waitForTimeout(200)
      await minimize(page, "world")
      await page.waitForFunction(() => document.querySelector('[data-game="signal-lost"]')?.getAttribute("data-phase") === "paused")
      const pausedHud = await game.textContent()
      await page.keyboard.down("w")
      await page.waitForTimeout(300)
      await page.keyboard.up("w")
      assert.equal(await game.textContent(), pausedHud, "hidden Alien vs Predator HUD changed")
      await restore(page, "world")
      assert.equal(await game.getAttribute("data-phase"), "paused")
      await game.getByRole("button", { name: "Resume transmission", exact: true }).click()
      await game.getByRole("button", { name: "Pause Alien vs Predator", exact: true }).waitFor()
      assert.equal(await painted(), alreadyPainted, "the hidden city submitted its first frame under Alien vs Predator")
      if (name === "phone") {
        await world.getByRole("button", { name: "Back to city", exact: true }).click()
        const frame = await city.contentFrame()
        await frame.locator("#boot.scene-ready").waitFor({ state: "attached", timeout: 120000 })
        assert.equal(await city.evaluate(node => node.isConnected && !node.hasAttribute("aria-hidden")), true,
          "Back to city must resume the same visible iframe")
        console.info("PASS phone city return", alreadyPainted ? "warm" : "deferred first frame")
      }
    })
    page.setDefaultTimeout(worldTimeout)
    if (name === "desktop" || name === "phone") await check(`${name}-world-frame-preservation`, page, async () => {
      const dialog = await open(page, "world", "&debug=1&auto=1&seed=FIXED&lowfi=1")
      const iframe = dialog.locator('iframe[title="RAFFI WORLD"]'), handle = await iframe.elementHandle()
      const frame = await handle.contentFrame()
      await frame.waitForFunction(() => window.RAFFI_WORLD?.ready, undefined, { timeout: 120000 })
      const seconds = report.worldSeconds[name] = await page.evaluate(() => ({ ready: performance.now() / 1000, longestFreeze: window.__windowQaFrames.maxGapMs / 1000 }))
      const token = await frame.evaluate(() => {
        window.__windowQaToken = `session-${Math.random()}`
        window.RAFFI_WORLD.dismissDialogue()
        return window.__windowQaToken
      })
      await bounds(page, dialog, "World")
      const expand = dialog.getByRole("button", { name: "Full screen", exact: true })
      const phone = name === "phone"
      // Exercise the in-window fallback on a phone. Desktop uses the browser's
      // native API. Neither transition may replace the running city.
      if (phone) await page.evaluate(() => {
        Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: false })
      })
      await requireLiveFrames(page, `${name}-world-expand`)
      if (phone) await expand.tap()
      else await expand.click()
      await worldFillsScreen(page)
      assert.equal(await dialog.getByRole("navigation", { name: "Game navigation" }).count(), 0)
      assert.equal(await dialog.getByRole("group", { name: "Window controls" }).count(), 0)
      assert.equal(await frame.evaluate(() => window.__windowQaToken), token)
      const framesStart = performance.now()
      await requireLiveFrames(page, `${name}-world-fullscreen`)
      const pictureStart = performance.now()
      seconds.fullscreenFrames = (pictureStart - framesStart) / 1000
      await page.screenshot({ path: `${out}/${name}-world-fullscreen.png` })
      seconds.fullscreenPicture = (performance.now() - pictureStart) / 1000
      console.info(`TIME ${name}-world`, Object.entries(seconds).map(([what, time]) => `${what} ${time.toFixed(1)}s`).join(", "))
      if (phone) await phoneWorldSizes(page, frame, true)
      if (phone) await frame.locator("#btn-pause").tap()
      else await frame.locator("#desktop-pause").click()
      const leave = frame.locator('[data-pause="fullscreen"]')
      await leave.waitFor()
      assert.match(await leave.innerText(), /exit|window/i)
      if (phone) await leave.tap()
      else await leave.click()
      await expand.waitFor()
      await page.waitForFunction(() => !document.fullscreenElement, null, { polling: 100 })
      if (phone) await page.evaluate(() => { delete document.fullscreenEnabled })
      assert.equal(await frame.locator("#pause").isVisible(), true, "leaving fullscreen unpaused the city")
      await frame.locator('[data-pause="resume"]').click()
      if (phone) await phoneWorldSizes(page, frame, false)
      assert.equal(await frame.evaluate(() => window.__windowQaToken), token)
      await bounds(page, dialog, "World after fullscreen")
      await minimize(page, "world")
      await pause(page)
      const position = () => frame.evaluate(() => {
        const { x, y, z } = window.RAFFI_WORLD.getState().player
        return { x, y, z }
      })
      const before = await position()
      await page.keyboard.down("ArrowUp")
      await page.waitForTimeout(250)
      await page.keyboard.up("ArrowUp")
      assert.deepEqual(await position(), before, "hidden World accepted movement")
      await restore(page, "world")
      assert.ok(await iframe.evaluate((node, old) => node === old, handle), "World iframe DOM node changed")
      assert.equal(await frame.evaluate(() => window.__windowQaToken), token, "World browsing context reloaded")
      assert.deepEqual(await position(), before, "World restore changed player position")
      await dialog.getByRole("button", { name: "Maximize window", exact: true }).click()
      await bounds(page, dialog, "World maximized")
      // Maximizing resizes the World's WebGL canvas, and a headless compositor
      // can stall on that: make sure frames flow before asking for a screenshot.
      await requireLiveFrames(page, `${name}-world-maximized`)
      await page.screenshot({ path: `${out}/${name}-world-restored.png` })
      await dialog.getByRole("button", { name: "Close window", exact: true }).click()
      await task(page, "world").waitFor({ state: "detached" })
      assert.ok(await handle.evaluate((node) => node.isConnected), "World close destroyed persistent iframe")
      await dialog.waitFor({ state: "hidden" })
      if (name === "phone") {
        // A fresh tape should put this same World on the grid. A hidden,
        // closed window has no active gamepad or keyboard to drive it there.
        const button = (host, name) => host.getByRole("button", { name, exact: true })
        await button(page, "Zoom Out").tap()
        const room = page.getByRole("dialog", { name: "Raffi’s room", exact: true })
        await button(room, "Explore").tap({ timeout: 90000 })
        const list = page.getByRole("listbox", { name: "Explore" })
        await list.press("t")
        await list.press("Enter")
        await button(room, "Hicks VHS").tap({ timeout: 60000 })
        await button(room, "Run Hicks Hook").tap()
        await frame.locator('#hicks[data-stage="ready"]').waitFor({ timeout: 60000 })
        assert.equal(await frame.evaluate(() => window.__windowQaToken), token, "the tape reloaded World")
        await requireLiveFrames(page, "phone-tv-to-hicks")
        await page.screenshot({ path: `${out}/phone-tv-to-hicks.png` })
      }
    })
    page.setDefaultTimeout(actionTimeout)
    if (name === "phone") await check("phone-arcade-before-city-start", page, async () => {
      // A fast runner can paint the whole city before the first Arcade tap.
      // Hold only the real map request until the player has covered the city.
      const map = "**/world/data/world.json"
      let release, mapHeld = false
      const covered = new Promise(resolve => { release = resolve })
      await page.route(map, async route => {
        mapHeld = true
        await covered
        await route.continue()
      })
      try {
        const world = await open(page, "world", "&lowfi=1&seed=FIXED")
        const city = await world.locator('iframe[title="RAFFI WORLD"]').elementHandle()
        const frame = await city.contentFrame()
        await frame.waitForFunction(() => document.getElementById("boot-progress")?.style.width,
          null, { polling: 100, timeout: 60000 })
        // Repeat while the map is held. Chromium checks the gesture and
        // bounds here, but cannot reproduce Safari's double-tap page zoom.
        const title = world.getByRole("heading", { name: "RAFFI WORLD", exact: true })
        for (let pair = 0; pair < 20; pair++) {
          const { x, y, width, height } = await title.boundingBox()
          await page.touchscreen.tap(x + width / 2, y + height / 2)
          await page.touchscreen.tap(x + width / 2, y + height / 2)
        }
        assert.equal(await page.evaluate(() => visualViewport.scale), 1, "title taps zoomed the page")
        assert.ok(await title.evaluate(node => node.parentElement.getBoundingClientRect().top >= visualViewport.offsetTop),
          "title bar slipped above the visible viewport")
        // Before the city loads, the player needs a way out without Pause.
        await world.getByRole("button", { name: "Full screen", exact: true }).tap()
        await world.getByRole("button", { name: "Exit full screen", exact: true }).tap()
        await page.waitForFunction(() => !document.fullscreenElement, null, { polling: 100 })
        await world.getByRole("button", { name: "Arcade", exact: true }).click()
        await world.getByRole("button", { name: "Play Alien vs Predator", exact: true }).waitFor()
        assert.equal(await city.getAttribute("aria-hidden"), "true")
        assert.ok(mapHeld, "cold launch must exercise the pending map request")
        release()
        // The hidden iframe can still build the menus, but has no RAF clock.
        await frame.waitForFunction(() => parseFloat(document.getElementById("boot-progress").style.width) >= 94,
          null, { polling: 100, timeout: 120000 })
        // Staying on the floor must still open the walkable room. The six
        // shortcuts alone are available even if WebGL never starts.
        await world.getByRole("button", { name: "Next cabinet", exact: true }).waitFor({ timeout: 60000 })
        await page.screenshot({ path: `${out}/phone-cold-arcade.png`, timeout: 60000 })
        await requireLiveFrames(page, "phone-cold-arcade")
        assert.equal(await frame.locator("#boot.scene-ready").count(), 0, "city drew under the Arcade")
        await world.getByRole("button", { name: "Back to city", exact: true }).click()
        await frame.locator("#boot.scene-ready").waitFor({ state: "attached", timeout: 120000 })
        assert.equal(await city.evaluate(node => node.isConnected && !node.hasAttribute("aria-hidden")), true)
        // Unlike the auto-start route, a real phone tap should fill the page
        // without a separate trip through the nav. Pause must get us back.
        await frame.locator("#boot-start").tap()
        await worldFillsScreen(page)
        await frame.locator("#btn-pause").tap()
        await frame.getByRole("button", { name: "Exit full screen", exact: true }).tap()
        await world.getByRole("button", { name: "Full screen", exact: true }).waitFor()
        assert.ok(await city.evaluate(node => node.isConnected), "Step outside replaced the city")
      } finally {
        release()
        await page.unroute(map)
      }
    })
    await context.close()
  }
  if (report.failures.length || report.errors.length) process.exitCode = 1
} finally {
  await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
