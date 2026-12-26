/** Production integration test for the embedded World and the six existing games. */
import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { chromium } from "playwright"
import { ARCADE } from "../public/world/game/arcade-core.js"
import { DRINKS, HOUSE_LIMIT, SIPS } from "../public/arcade/drinks.js"

const base = process.env.RAFFI_APP_URL || "http://127.0.0.1:3100"
const out = process.env.RAFFI_SMOKE_OUT || "/tmp/willow-arcade"
await fs.mkdir(out, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"],
})
try {
  for (const [name, width, height, phone] of [["desktop", 1280, 800, false], ["phone", 390, 844, true]]) {
    const context = await browser.newContext({
      viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: "reduce",
    })
    const page = await context.newPage()
    page.setDefaultTimeout(60_000)
    const errors = []
    const observed = new Set()
    page.on("request", request => {
      const path = new URL(request.url()).pathname
      if (path.startsWith("/arcade/")) observed.add(path)
    })
    page.on("pageerror", e => errors.push(e.message))
    page.on("console", msg => {
      if (msg.text().includes("THREE.WebGLProgram")) errors.push(msg.text())
    })
    const world = page.locator('[data-window-id="world"][role="dialog"]')
    const city = world.locator('iframe[title="RAFFI WORLD"]')
    const room = world.locator('iframe[title^="Walk around"]')
    const action = label => world.getByRole("button", { name: label, exact: true })
    const press = label => phone ? action(label).tap() : action(label).click()
    const capture = tag => world.screenshot({ path: out + "/" + name + "-" + tag + ".png" })
    // From the street, or back from a game that was started in here.
    const open = async (from = "Arcade") => {
      await press(from)
      await action("Next cabinet").waitFor()
      assert.equal(await world.getByRole("button", { name: /^Play / }).count(), 6)
    }
    const card = world.locator('[data-bar-card="drink"]')
    const full = card.locator('[data-left="true"]')
    const order = async id => {
      const drink = DRINKS.find(d => d.id === id)
      await press(`Order ${drink.name}, ${drink.style}`)
      return drink
    }
    const served = async words => {
      await card.getByRole("status").filter({ hasText: words }).waitFor()
      await full.nth(SIPS - 1).waitFor()
    }
    try {
      await page.goto(base + "/?app=blogroll", { waitUntil: "domcontentloaded" })
      const roll = page.locator('[data-window-id="blogroll"][role="dialog"]')
      await roll.getByRole("button", { name: "Inspiration", exact: true }).click()
      const search = roll.getByRole("textbox", { name: "Search sites" })
      await roll.screenshot({ path: out + "/" + name + "-blogroll.png" })
      for (const [term, url] of [["The Arcade", "https://arcade.dude.work/"], ["Vibe2Vibe", "https://www.vibe2vibe.it/"]]) {
        await search.fill(term)
        const link = roll.getByRole("link", { name: "Visit Site" })
        await link.waitFor()
        assert.equal(await link.count(), 1)
        assert.equal(await link.getAttribute("href"), url)
        assert.equal(await link.getAttribute("target"), "_blank")
      }
      console.log(name, "passed Blogroll category, search and link checks")
      await page.goto(base + "/?app=world&tier=performance", { waitUntil: "domcontentloaded" })
      const original = await city.elementHandle()
      assert.equal(observed.size, 0)
      await open()
      await capture("aisle")
      for (const { id } of ARCADE) assert.ok(observed.has("/arcade/screens/" + id + ".webp"), id)
      assert.ok(!observed.has("/arcade/screens/borough-gp.mp4"))
      await press("Bar")
      await action("Show me").waitFor()
      await capture("bar")
      // Three beers and three wines, each with its own machine. A sip is a quarter of the glass.
      for (const kind of ["beer", "wine"]) assert.equal(await world.locator(`[data-drink-kind="${kind}"]`).count(), 3, kind)
      const lager = await order("last-lap-lager")
      await served(lager.note)
      await capture("beer")
      for (let left = SIPS - 1; left >= 0; left--) {
        await press("Take a sip")
        await card.locator(`[data-left="false"]`).nth(SIPS - 1 - left).waitFor()
        assert.equal(await full.count(), left)
      }
      await card.getByText("All gone. Same again?").waitFor()
      await order("extra-time")
      await served("Orange wine")
      const red = await order("test-pressing")
      await served(red.note)
      await capture("wine")
      // The next strong one after the house limit is water.
      assert.equal(HOUSE_LIMIT, 3)
      await order("scrapheap-amber")
      await served("On the house")
      await order("test-pressing")
      await served(red.note)
      // The glass goes with you, and is still there after a game.
      await press("Take it to Dead Wax")
      await action("Start · Dead Wax").waitFor()
      await action("Take a sip of Test Pressing").waitFor()
      await capture("glass")
      await press("Bar")
      await action("Show me").waitFor()
      await press("Another pick")
      await press("Show me")
      await action("Start · Overtime").waitFor()
      await capture("cabinet")
      if (phone) {
        const canvas = room.contentFrame().locator("canvas")
        const box = await canvas.boundingBox()
        await canvas.tap({ position: { x: box.width / 2, y: box.height / 2 } })
      } else {
        await room.contentFrame().locator("canvas").press("Enter")
      }
      await world.locator('[data-game="overtime"]').waitFor()
      await room.waitFor({ state: "detached" })
      // The arrow leads back to the floor, beside the same machine.
      await open("Back to the arcade")
      await action("Start · Overtime").waitFor()
      await press("Previous cabinet")
      await action("Start · Borough Grand Prix").waitFor()
      await press("Previous cabinet")
      await action("Start · Dead Wax").waitFor()
      await action("Take a sip of Test Pressing").waitFor()
      await press("Next cabinet")
      await action("Start · Borough Grand Prix").waitFor()
      await press("Games")
      await press("Play Borough Grand Prix")
      await world.locator('[data-game="borough-gp"]').waitFor()
      await press("Back to city")
      await city.waitFor({ state: "visible" })
      assert.ok(await city.evaluate((node, old) => node === old, original))
      // Lose the arcade context only. The city iframe must survive.
      await open()
      await room.contentFrame().locator("canvas").evaluate(canvas =>
        canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext())
      await action("Retry 3D").waitFor()
      assert.equal(await world.getByRole("button", { name: /^Play / }).count(), 6)
      await capture("recovery")
      await press("Retry 3D")
      await action("Next cabinet").waitFor()
      await press("Back to city")
      assert.ok(await city.evaluate((node, old) => node === old, original))
      assert.deepEqual(errors, [])
      console.log(name, "passed drinks, cabinet controls, two game launches, return, context loss and retry")
    } catch (err) {
      await page.screenshot({ path: out + "/" + name + "-failure.png" }).catch(() => {})
      console.error(errors)
      throw err
    } finally {
      await context.close()
    }
  }
  // The runs above ask for reduced motion, which serves at once. Watch one real pour too.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" })
  const page = await context.newPage()
  page.setDefaultTimeout(90_000)
  try {
    await page.goto(base + "/?app=world&arcade=1&tier=performance", { waitUntil: "domcontentloaded" })
    const world = page.locator('[data-window-id="world"][role="dialog"]')
    await world.getByRole("button", { name: "Bar", exact: true }).click()
    await world.getByRole("button", { name: /^Order Guinness Draught/ }).click()
    await world.getByText("Coming right up.").waitFor()
    await page.screenshot({ path: out + "/pour.png" })
    await world.getByRole("button", { name: "Take a sip", exact: true }).click()
    await world.locator('[data-bar-card="drink"] [data-left="false"]').first().waitFor()
    await page.screenshot({ path: out + "/sip.png" })
    console.log("passed a pour and a sip in real time")
  } catch (err) {
    await page.screenshot({ path: out + "/pour-failure.png" }).catch(() => {})
    throw err
  } finally {
    await context.close()
  }
} finally {
  await browser.close()
}
