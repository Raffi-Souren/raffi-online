import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { chromium } from "playwright"

const base = process.env.RAFFI_APP_URL || "http://localhost:3005"
const out = process.env.RAFFI_SMOKE_OUT || "/tmp/dead-wax-smoke"
await fs.mkdir(out, { recursive: true })

const SELECTOR = '[data-game="dead-wax"]'
const read = (page, key) => page.locator(SELECTOR).getAttribute(`data-${key}`)
const num = async (page, key) => Number(await read(page, key))
const until = (page, check, arg) => page.waitForFunction(check, arg, { polling: 50, timeout: 15_000 })

const browser = await chromium.launch({ headless: true })
try {
  for (const [name, width, height, touch] of [
    ["desktop", 1280, 900, false],
    ["mobile", 390, 844, true],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    const page = await context.newPage()
    const errors = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.goto(`${base}/?app=world`, { waitUntil: "domcontentloaded" })
    const world = page.locator('[role="dialog"][data-window-id="world"]')
    await world.getByRole("button", { name: "Arcade", exact: true }).click()
    await world.getByRole("button", { name: "Play Dead Wax", exact: true }).click()
    const game = world.locator(SELECTOR)
    const view = game.locator("canvas")
    await page.getByRole("button", { name: "Start a run", exact: true }).click()

    // The comic panels turn one at a time, then the first track starts.
    await until(page, (sel) => document.querySelector(sel)?.dataset.phase === "story", SELECTOR)
    assert.equal(await read(page, "panel"), "0")
    await page.getByRole("button", { name: "Next panel", exact: true }).click()
    await until(page, (sel) => document.querySelector(sel)?.dataset.panel === "1", SELECTOR)
    await page.screenshot({ path: `${out}/${name}-story.png` })
    await page.getByRole("button", { name: "Skip story", exact: true }).click()
    await until(page, (sel) => document.querySelector(sel)?.dataset.phase === "playing", SELECTOR)
    assert.equal(await read(page, "chapter"), "1", "not on Track 1")

    // The screen fits: the whole canvas is on screen.
    const box = await view.boundingBox()
    assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${name} canvas is cut off`)
    assert.ok(Math.abs(box.width / box.height - 160 / 144) < 0.02, `${name} canvas lost its shape`)

    const startX = await num(page, "player-x")
    const clip = await num(page, "clip")
    const initialFrame = await view.screenshot()
    if (touch) {
      const cdp = await context.newCDPSession(page)
      const center = async (label) => {
        const b = await page.getByRole("button", { name: label, exact: true }).boundingBox()
        assert.ok(b, `${label} pad is missing`)
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
      }
      const right = { ...(await center("Move right")), id: 1 }
      const fire = { ...(await center("Fire")), id: 2 }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [right] })
      await until(page, ([sel, x]) => Number(document.querySelector(sel)?.dataset.playerX) > x + 4, [SELECTOR, startX])
      // A second finger fires without letting go of the first.
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [right, fire] })
      await until(page, ([sel, c]) => Number(document.querySelector(sel)?.dataset.clip) < c, [SELECTOR, clip])
      const firedAt = await num(page, "player-x")
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [right] })
      await until(page, ([sel, x]) => Number(document.querySelector(sel)?.dataset.playerX) > x + 2, [SELECTOR, firedAt])
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      await page.waitForTimeout(120)
      const stopped = await read(page, "player-x")
      await page.waitForTimeout(200)
      assert.equal(await read(page, "player-x"), stopped, "a released pad kept moving")

      // B dives, and time slows while the dive is in the air.
      const dive = await center("Dive")
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...dive, id: 3 }] })
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      await until(page, (sel) => document.querySelector(sel)?.dataset.posture === "dive", SELECTOR)
      assert.equal(await read(page, "slowed"), "true", "a dive did not slow time")
      await until(page, (sel) => document.querySelector(sel)?.dataset.posture === "stand", SELECTOR)
    } else {
      await view.click()
      await page.keyboard.down("ArrowRight")
      await until(page, ([sel, x]) => Number(document.querySelector(sel)?.dataset.playerX) > x + 6, [SELECTOR, startX])
      await page.keyboard.up("ArrowRight")
      await page.keyboard.press("Space")
      await until(page, ([sel, c]) => Number(document.querySelector(sel)?.dataset.clip) < c, [SELECTOR, clip])

      await page.keyboard.down("ArrowDown")
      await until(page, (sel) => document.querySelector(sel)?.dataset.posture === "crouch", SELECTOR)
      await page.keyboard.up("ArrowDown")
      await until(page, (sel) => document.querySelector(sel)?.dataset.posture === "stand", SELECTOR)

      const meter = await num(page, "meter")
      await page.keyboard.press("x")
      await until(page, (sel) => document.querySelector(sel)?.dataset.posture === "dive", SELECTOR)
      assert.equal(await read(page, "slowed"), "true", "a dive did not slow time")
      await until(page, (sel) => document.querySelector(sel)?.dataset.posture === "stand", SELECTOR)
      assert.ok((await num(page, "meter")) < meter, "slow motion did not use the meter")

      // Shift holds the slow-down without a dive.
      await page.keyboard.down("Shift")
      await until(page, (sel) => document.querySelector(sel)?.dataset.slowed === "true", SELECTOR)
      await page.keyboard.up("Shift")
      await until(page, (sel) => document.querySelector(sel)?.dataset.slowed === "false", SELECTOR)

      await page.keyboard.press("r")
      await until(page, (sel) => document.querySelector(sel)?.dataset.clip === "8", SELECTOR)
    }
    assert.ok(!(await view.screenshot()).equals(initialFrame), "moving and firing did not change the screen")
    await page.screenshot({ path: `${out}/${name}-playing.png` })

    // Pause freezes the street; Resume picks it back up.
    if (touch) await page.getByRole("button", { name: "Pause Dead Wax" }).click()
    else await page.keyboard.press("p")
    await page.getByRole("button", { name: "Resume", exact: true }).waitFor()
    assert.equal(await read(page, "phase"), "paused")
    const pausedFrame = await view.screenshot()
    await page.waitForTimeout(350)
    assert.ok((await view.screenshot()).equals(pausedFrame), "the paused screen kept changing")
    await page.getByRole("button", { name: "Resume", exact: true }).click()
    await until(page, (sel) => document.querySelector(sel)?.dataset.phase === "playing", SELECTOR)

    // Standing in the open, the first lookout wins; a retry starts the track over.
    if (!touch) {
      await view.click()
      await page.keyboard.down("ArrowRight")
      await page.locator(`${SELECTOR}[data-phase="lost"]`).waitFor({ timeout: 60_000 })
      await page.keyboard.up("ArrowRight")
      await page.screenshot({ path: `${out}/${name}-lost.png` })
      await page.getByRole("button", { name: "Retry the track", exact: true }).click()
      await until(page, (sel) => document.querySelector(sel)?.dataset.phase === "playing", SELECTOR)
      assert.equal(await read(page, "health"), "100")
      assert.equal(await read(page, "chapter"), "1", "not on Track 1")
    }

    assert.deepEqual(errors, [], `${name} runtime errors`)
    console.info(`Dead Wax ${name}: story, input, slow motion, pause and retry passed`)
    await context.close()
  }
} finally {
  await browser.close()
}
