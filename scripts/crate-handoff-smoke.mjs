// Run npm test first. Use the compiled map to plan the walk, never to change the game.
import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { createRequire } from "node:module"
import { chromium } from "playwright"

const { QUEST_ENTITIES, QUEST_RECORDS, canWalkCrateQuest } = createRequire(import.meta.url)("../.test-build/lib/crate-quest-engine.js")
const base = (process.env.RAFFI_APP_URL || "http://127.0.0.1:3100").replace(/\/$/, "")
const out = process.env.RAFFI_QA_OUTPUT_DIR || "/tmp/raffi-crate-handoff"
const slot = "raffi-world:save:v1:auto"
const save = {
  version: 1, seed: "FIXED", savedAt: Date.now(), playSeconds: 120,
  player: { x: -60, z: 112, yaw: 0 }, completed: ["deal-clock"], activeMission: null,
  radio: { on: true, station: "WGRD" },
}
const report = { checks: [], errors: [] }
const pass = (message) => { report.checks.push(message); console.info("PASS " + message) }

// Walk tile centres and stop at each turn. This keeps the keyboard held through long aisles.
function route(start, target) {
  const queue = [{ x: Math.floor(start.x) + 0.5, y: Math.floor(start.y) + 0.5, path: [] }]
  const seen = new Set()
  for (const { x, y, path } of queue) {
    const key = x + "," + y
    if (seen.has(key)) continue
    seen.add(key)
    if (Math.hypot(x - target.x, y - target.y) <= 1) return path
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!canWalkCrateQuest(x + dx, y + dy)) continue
      const axis = dx ? "x" : "y"
      const next = path.at(-1)?.axis === axis ? path.slice(0, -1) : path
      queue.push({ x: x + dx, y: y + dy, path: [...next, { axis, to: dx ? x + dx : y + dy }] })
    }
  }
  assert.fail("No walkable route to " + target.label)
}

async function hold(page, key, until) {
  await page.keyboard.down(key)
  try { await until() } finally { await page.keyboard.up(key) }
}

async function check(browser, touch) {
  // Seed once per fresh context. Neither reload gets a replacement save.
  const context = await browser.newContext({
    viewport: touch ? { width: 375, height: 629 } : { width: 1280, height: 900 },
    isMobile: touch, hasTouch: touch,
    storageState: { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [{ name: slot, value: JSON.stringify(save) }] }] },
  })
  const page = await context.newPage()
  page.on("pageerror", (error) => report.errors.push(error.message))
  const iframe = page.locator('iframe[title="RAFFI WORLD"]')
  const quest = page.getByRole("region", { name: "Crate Quest — record shop mission", exact: true })
  const canvas = quest.locator("canvas[aria-label^='Crate Quest']")
  const start = quest.getByRole("button", { name: "Start digging", exact: true })
  const dialogue = quest.getByRole("region", { name: "Collector dialogue", exact: true })
  const position = () => canvas.evaluate((el) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }))
  // person() draws the shirt at (round(tileX * 24) - 6, round(tileY * 24) - 9).
  // fillRect arguments are world pixels, before the camera transform and CSS scaling.
  if (!touch) await page.addInitScript(() => {
    if (window !== window.top) return
    const draw = CanvasRenderingContext2D.prototype.fillRect
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (this.fillStyle === "#cf875f" && w === 12 && h === 12) {
        this.canvas.dataset.x = String((x + 6) / 24)
        this.canvas.dataset.y = String((y + 9) / 24)
      }
      return draw.call(this, x, y, w, h)
    }
  })

  let frame
  async function resume(reload = false) {
    if (reload) await page.reload({ waitUntil: "domcontentloaded" })
    else await page.goto(base + "/?app=world&debug=1&seed=FIXED&tier=low", { waitUntil: "domcontentloaded" })
    await iframe.waitFor({ timeout: 90_000 })
    frame = await (await iframe.elementHandle()).contentFrame()
    const button = frame.locator("#boot-continue")
    await button.waitFor({ timeout: 120_000 })
    if (touch) await button.tap()
    else await button.click()
    await frame.waitForFunction(() => window.RAFFI_WORLD?.ready, null, { timeout: 120_000 })
  }
  async function enterQuest() {
    if (touch) await frame.locator("#btn-action").filter({ hasText: /START/i }).tap()
    else {
      await frame.locator("#interaction-label").filter({ hasText: /START CRATE DIG · CRATE QUEST/i }).waitFor()
      await iframe.focus()
      await page.keyboard.press("e")
    }
    await quest.waitFor()
    if (!touch) await page.waitForFunction((el) => el.dataset.y !== undefined, await canvas.elementHandle())
  }

  async function visit(id) {
    const target = QUEST_ENTITIES.find((entity) => entity.id === id)
    const el = await canvas.elementHandle()
    await canvas.focus()
    for (const { axis, to } of route(await position(), target)) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const distance = to - (await position())[axis]
        if (Math.abs(distance) <= 0.18) break
        const key = axis === "x" ? (distance > 0 ? "ArrowRight" : "ArrowLeft") : distance > 0 ? "ArrowDown" : "ArrowUp"
        // A slow machine walks the shop in slow motion, so a long aisle can outlast any fixed wait.
        // Keep going while Raf is still getting closer. Fifteen seconds without a quarter tile is stuck.
        const sign = Math.sign(distance)
        await hold(page, key, async () => {
          for (let left = sign * distance; left >= 0.11; left = sign * (to - (await position())[axis])) await page.waitForFunction(
            ({ el, axis, to, sign, enough }) => sign * (to - Number(el.dataset[axis])) < enough,
            { el, axis, to, sign, enough: Math.max(0.11, left - 0.25) }, { timeout: 15_000 },
          )
        })
      }
      assert.ok(Math.abs(to - (await position())[axis]) <= 0.18, "Missed turn on the way to " + id)
    }
    await quest.getByRole("status").filter({ hasText: target.label }).waitFor()
    await page.keyboard.press("e")
    if (id === "mara") return
    await dialogue.waitFor()
    if (target.record) {
      const { role, artist, title, cover } = QUEST_RECORDS.find((record) => record.id === target.record)
      await quest.getByText(role + " ✓", { exact: true }).waitFor()
      const sleeve = dialogue.getByRole("img", { name: /record sleeve/ })
      await sleeve.evaluate((img) => img.decode())
      assert.equal(await sleeve.getAttribute("src"), `/world/assets/records/${cover}.webp`)
      assert.ok((await dialogue.textContent()).includes(title + " by " + artist))
    }
    await canvas.focus()
    await page.keyboard.press("e")
    await dialogue.waitFor({ state: "detached" })
  }

  const briefing = async () => {
    await frame.waitForFunction(() => {
      const m = window.RAFFI_WORLD.missionSnapshot()
      return m.completed.includes("crate-quest") && m.active === "crate-dig" && m.status === "briefing"
    })
    assert.equal(await quest.count(), 0)
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), slot)
    assert.deepEqual(saved.completed, ["deal-clock", "crate-quest"])
    assert.equal(saved.activeMission, "crate-dig")
    await frame.locator("#subtitle-next.ready:not([hidden])").waitFor({ timeout: 45_000 })
    assert.match(await frame.locator("#subtitle-text").textContent(), /Loran’s Dance.*Al Elnim.*Dolphin Dream.*Six pressings/)
  }
  try {
    await resume()
    await enterQuest()
    await start.waitFor()
    if (touch) {
      for (const [width, height] of [[375, 629], [566, 320]]) {
        await page.setViewportSize({ width, height })
        await page.waitForFunction(({ width }) => innerWidth === width, { width })
        const visible = await start.evaluate((button) => {
          const rect = button.getBoundingClientRect()
          return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
            button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        })
        assert.ok(visible, "Start digging must be tappable without scrolling")
        const bounds = await canvas.boundingBox()
        assert.ok(bounds && bounds.height >= 90, "Playable canvas " + JSON.stringify(bounds))
        await page.screenshot({ path: out + "/crate-intro-" + width + ".png" })
        pass("Touch intro " + width + "×" + height + ", canvas " + Math.round(bounds.height) + "px")
      }
      await start.tap()
      await start.waitFor({ state: "detached" })
      // The other round trip from a live World is through the apartment.
      // Reuse this touch session so the city has already survived a hunt.
      await page.setViewportSize({ width: 375, height: 629 })
      await quest.getByRole("button", { name: "Leave hunt", exact: true }).tap()
      await quest.waitFor({ state: "detached" })
      await frame.waitForFunction(() => !window.RAFFI_WORLD.getState().paused)
      const stoop = await frame.evaluate(async () => {
        const { data } = await import("/world/engine/state.js")
        const { apartmentEntrance } = await import("/world/gen/apartment.js")
        const { x, z } = apartmentEntrance(data.world)
        window.RAFFI_WORLD.teleport(x, z)
        return { x, z }
      })
      await frame.locator("#interaction-label").filter({ hasText: /ENTER RAFFI’S APARTMENT/i }).waitFor()
      await page.screenshot({ path: out + "/apartment-stoop.png", style: "#debug { display: none !important }" })
      await frame.locator("#btn-action").tap()
      const room = page.getByRole("dialog", { name: "Raffi’s room", exact: true })
      const outside = room.getByRole("button", { name: "Outside", exact: true })
      await outside.waitFor({ timeout: 60_000 })
      const clock = () => frame.evaluate(async () => (await import("/world/engine/state.js")).state.time)
      const stopped = await clock()
      await page.screenshot({ path: out + "/apartment-inside.png" })
      assert.equal(await clock(), stopped, "city clock ran inside the apartment")
      await outside.tap()
      await room.waitFor({ state: "detached" })
      await frame.waitForFunction(async before => (await import("/world/engine/state.js")).state.time > before, stopped)
      const { x, z } = await frame.evaluate(() => window.RAFFI_WORLD.getState().player)
      assert.ok(Math.hypot(x - stoop.x, z - stoop.z) < .25, "Outside must return to the same steps")
      assert.deepEqual(await frame.evaluate(() => window.RAFFI_WORLD.missionSnapshot().completed), ["deal-clock"])
      pass("A tap on Willow Place opens the Zoom Out apartment. Outside resumes the same city and save")
      return
    }
    await start.click()
    assert.deepEqual(await position(), { x: 14.5, y: 16.5 })
    await visit("warmup-bin")
    const first = await position()
    await resume(true)
    await enterQuest()
    await quest.getByText("Warm-up ✓", { exact: true }).waitFor()
    assert.equal(await start.count(), 0)
    assert.deepEqual(await position(), first)
    await page.screenshot({ path: out + "/crate-handoff-resumed.png" })
    pass("Continue and E restore the first sleeve and the exact spot in the shop without the tutorial")
    await quest.getByRole("button", { name: "Leave hunt", exact: true }).click()
    await quest.waitFor({ state: "detached" })
    await frame.waitForFunction(() => !window.RAFFI_WORLD.getState().paused)
    const left = await frame.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
    assert.deepEqual(left.completed, ["deal-clock"])
    assert.equal(left.active, null)
    await enterQuest()
    await quest.getByText("Warm-up ✓", { exact: true }).waitFor()
    assert.deepEqual(await position(), first)
    pass("Leaving by X preserves the sleeve and position without awarding mission credit")
    for (const id of ["peak-bin", "milo", "yard-bin", "mara"]) await visit(id)
    await quest.getByRole("region", { name: "Set complete", exact: true }).waitFor()
    await quest.getByRole("heading", { name: "The Long Way Home" }).waitFor()
    const tracks = quest.getByRole("list", { name: "Courtyard set" }).locator("li")
    assert.equal(await tracks.count(), 3)
    for (const [i, { artist, title, cover }] of QUEST_RECORDS.entries()) {
      const track = tracks.nth(i)
      await track.getByText(title, { exact: true }).waitFor()
      await track.getByText(artist, { exact: true }).waitFor()
      assert.equal(await track.locator("img").getAttribute("src"), `/world/assets/records/${cover}.webp`)
      await track.locator("img").evaluate((img) => img.decode())
    }
    assert.deepEqual(await frame.evaluate(() => window.RAFFI_WORLD.missionSnapshot().completed), ["deal-clock"])
    await page.screenshot({ path: out + "/crate-handoff-mara.png" })
    // Reflow the earned set in the phone layout. Even when the liner notes
    // need scrolling, returning to Bea must stay within reach.
    const back = quest.getByRole("button", { name: "Return to Raffi World", exact: true })
    const desktop = page.viewportSize()
    await page.setViewportSize({ width: 375, height: 629 })
    await page.waitForFunction(button => {
      const rect = button.getBoundingClientRect()
      return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight &&
        button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }, await back.elementHandle())
    assert.ok(await tracks.evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth + 1)))
    await page.screenshot({ path: out + "/crate-handoff-mara-375.png" })
    pass("The Long Way Home has three matching covers in order and a reachable Return button at 375×629")
    await page.setViewportSize(desktop)
    await back.click()
    await quest.waitFor({ state: "detached" })
    await briefing()
    pass("Explicit return starts the 3D briefing and checkpoints it without another keypress")
    await resume(true)
    await briefing()
    await frame.locator("#subtitle-next.ready:not([hidden])").waitFor({ timeout: 45_000 })
    assert.match(await frame.locator("#subtitle-text").textContent(), /Six pressings/i)
    await iframe.focus()
    await page.keyboard.press("e")
    await frame.locator("#interaction-label").filter({ hasText: /ENTER B-SIDE RECORDS/ }).waitFor()
    assert.equal(await frame.evaluate(() => window.RAFFI_WORLD.missionSnapshot().status), "active")
    await page.keyboard.press("e")
    await frame.waitForFunction(() => window.RAFFI_WORLD.missionSnapshot().interior === "b-side")
    // The first forward press must follow the aisle after the cut from the street.
    await frame.waitForFunction(async () => {
      const { movementBasis } = await import("/world/engine/camera.js")
      return movementBasis().fz < -0.9998
    })
    // The aisle ends at z=-2.68 and the counter starts at -4.93. Allow for a slow frame
    // and walk deceleration. Stop on the DIG prompt rather than running into the book.
    await hold(page, "w", () => frame.waitForFunction(() => {
      const { x, z } = window.RAFFI_WORLD.getState().player
      if (Math.abs(x) > .45) throw new Error("Forward left the aisle at " + JSON.stringify({ x, z }))
      return z < -3.55
    }))
    await hold(page, "a", () => frame.locator("#interaction-label").filter({ hasText: /DIG · RAY/ }).waitFor())
    await page.keyboard.press("e")
    const fronts = frame.locator("#dig-takes .crate-front")
    await fronts.waitFor()
    const count = await frame.locator("#dig-takes .crate-sleeve").count()
    for (let i = 1; i < count && !/White label/i.test(await fronts.textContent()); i++) {
      await page.keyboard.press("ArrowRight")
      await fronts.locator("small").filter({ hasText: (i + 1) + " / " + count }).waitFor()
    }
    assert.match(await fronts.textContent(), /White label/i)
    await page.keyboard.press("e")
    await frame.locator("#dig-takes .groove").waitFor()
    await frame.locator("#dig-takes .pulled").evaluate(node => Promise.all(node.getAnimations().map(a => a.finished)))
    await page.screenshot({ path: out + "/crate-handoff-bea.png" })
    pass("Second Continue skips the pixel hunt. Walk through the door and pull a white label at Bea’s counter")
  } catch (error) {
    report.errors.push(error.message)
    await page.screenshot({ path: out + "/crate-handoff-failed.png" }).catch(() => {})
    throw error
  } finally {
    await context.close()
  }
}

await fs.mkdir(out, { recursive: true })
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
try {
  await check(browser, false)
  await check(browser, true)
  assert.deepEqual(report.errors, [])
} finally {
  await browser.close()
  await fs.writeFile(out + "/crate-handoff-report.json", JSON.stringify(report, null, 2))
}
