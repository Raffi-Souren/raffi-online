/**
 * Desktop extras smoke: the 404 page and its tape deck, System Properties
 * (opened three ways, reading this device's World progress and scores), the
 * Konami balloon, and finger-sized targets on a phone. SoundCloud is stubbed
 * at its public widget API, so this checks the shared player's wiring, not
 * that a stream is audible.
 */
import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { createRequire } from "node:module"
import { HICKS_TAPE } from "../public/world/game/hicks-tape-core.js"
import { LESSONS } from "../public/world/game/school-core.js"

const require = createRequire(new URL("../package.json", import.meta.url))
const { chromium } = require("playwright")
const base = (process.env.RAFFI_APP_URL || "http://127.0.0.1:3100").replace(/\/$/, "")
const origin = new URL(base).origin
const out = process.env.RAFFI_QA_OUTPUT_DIR || "/tmp/raffi-desktop-extras"
await fs.mkdir(out, { recursive: true })

const soundCloudFixture = `(() => {
  const events = { READY: "READY", PLAY_PROGRESS: "PLAY_PROGRESS", PLAY: "PLAY", FINISH: "FINISH", ERROR: "ERROR" };
  const evidence = window.__deckFixture = { calls: [], lastUrl: null, blockPlayback: false, widgets: [] };
  // Behaves like the real widget: a playing stream reports a position that moves. A start
  // the browser holds (blockPlayback) still reports PLAY, then a position that never moves.
  function Widget(iframe) {
    const listeners = new Map();
    try { evidence.lastUrl = new URL(iframe.src).searchParams.get("url"); } catch {}
    const emit = (event, value = {}) => setTimeout(() => listeners.get(event)?.(value), 0);
    let position = 0;
    let ticker = null;
    const stop = () => { clearInterval(ticker); ticker = null; };
    const widget = {
      bind(event, listener) { listeners.set(event, listener); if (event === events.READY) emit(events.READY); },
      unbind(event) { listeners.delete(event); },
      play() {
        evidence.calls.push("play");
        emit(events.PLAY);
        if (evidence.blockPlayback) return emit(events.PLAY_PROGRESS, { currentPosition: position });
        if (!ticker) ticker = setInterval(() => { position += 250; listeners.get(events.PLAY_PROGRESS)?.({ currentPosition: position }); }, 250);
      },
      pause() { evidence.calls.push("pause"); stop(); },
      seekTo(value) { evidence.calls.push("seek"); position = value; emit(events.PLAY_PROGRESS, { currentPosition: value }); },
      setVolume(value) { evidence.volume = value; },
      getDuration(callback) { callback(180000); },
      load(url, options) { stop(); position = 0; evidence.lastUrl = url; evidence.calls.push("load"); setTimeout(options.callback, 0); },
      // The test's hand on the stream: the song ends, as SoundCloud reports it.
      finish() { stop(); listeners.get(events.FINISH)?.({}); }
    };
    evidence.widgets.push(widget);
    return widget;
  }
  Widget.Events = events;
  window.SC = { Widget };
})();`

// The World's own skill table. Stubbed so the card reads the same whether or
// not this build of the World ships street life yet.
const lifeFixture = { skills: { thresholds: [0, 100, 300, 700, 1500], legs: { name: "Legs" }, wheels: { name: "Wheels" }, board: { name: "Board" }, hustle: { name: "Hustle" } } }

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] })
const report = { checks: [], errors: [] }
const check = (name) => report.checks.push(name)

/**
 * The taskbar is server-rendered, so it shows before React hydrates the
 * desktop, and a key or click in that gap is dropped for good (no listener
 * yet). On a slow runner the whole Konami code fit in the gap. Wait for
 * React's props on the Start button, as lab-smoke does, then two frames so
 * effects that attach key listeners have run.
 */
async function desktopHydrated(page) {
  await page.waitForFunction(
    (button) => Object.keys(button).some((key) => key.startsWith("__reactProps$")),
    await page.getByRole("region", { name: "Desktop taskbar", exact: true }).getByRole("button", { name: "Start menu", exact: true }).elementHandle(),
    { polling: 100, timeout: 60_000 },
  )
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

async function open(options, { storage = {} } = {}) {
  const context = await browser.newContext(options)
  await context.addInitScript((entries) => {
    try { for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value) } catch {}
  }, { "raffi:welcome-dismissed": "1", ...storage })
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === "w.soundcloud.com" && url.pathname === "/player/api.js") return route.fulfill({ contentType: "application/javascript", body: soundCloudFixture })
    if (url.hostname === "w.soundcloud.com") return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Silent audio fixture</title>" })
    if (url.origin === origin && url.pathname === "/api/scores") {
      const game = url.searchParams.get("game")
      return route.fulfill({ json: { scores: [{ player_name: game === "snake" ? "Snake visitor" : "Arcade visitor", score: 120, level: 1, created_at: "2026-12-04T12:00:00Z" }] } })
    }
    if (url.origin === origin && url.pathname === "/world/data/life.json") return route.fulfill({ contentType: "application/json", body: JSON.stringify(lifeFixture) })
    if (url.origin !== origin || url.pathname.startsWith("/api/")) return route.abort()
    return route.continue()
  })
  const page = await context.newPage()
  page.on("pageerror", (error) => report.errors.push(error.message))
  return { context, page }
}

try {
  // ------------------------------------------------------------- 404
  {
    const { context, page } = await open({ viewport: { width: 1280, height: 800 } })
    const response = await page.goto(`${base}/crates/that-never-existed`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    assert.equal(response.status(), 404, "a missing page must still answer 404")
    const box = page.locator("[data-not-found]")
    await box.waitFor({ timeout: 30_000 })
    // The path is filled in once the page is live, which also means the deck answers presses.
    await page.waitForFunction(() => document.querySelector("[data-not-found-path]")?.textContent === "/crates/that-never-existed", null, { timeout: 30_000 })
    assert.match(await page.title(), /Page not found/)
    const mix = (await page.locator("[data-not-found-mix]").innerText()).trim()
    assert.match(mix, /^404 · .+/)
    const deck = page.locator("button.welcome-deck")
    assert.equal(await deck.getAttribute("data-deck"), "idle", "the 404 must not start sound by itself")
    assert.deepEqual(await page.evaluate(() => window.__deckFixture?.calls ?? []), [], "the 404 touched the player before a press")
    await deck.click()
    await page.waitForFunction(() => document.querySelector("button.welcome-deck")?.getAttribute("data-deck") === "playing", null, { timeout: 30_000 })
    assert.match(await deck.getAttribute("aria-label"), /^Pause the mix: /)
    await page.screenshot({ path: `${out}/not-found.png` })
    await deck.click()
    await page.waitForFunction(() => document.querySelector("button.welcome-deck")?.getAttribute("data-deck") === "idle", null, { timeout: 30_000 })
    // The same address always gets the same mix; the ways back are real links.
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForFunction(() => document.querySelector("[data-not-found-path]")?.textContent === "/crates/that-never-existed", null, { timeout: 30_000 })
    assert.equal((await page.locator("[data-not-found-mix]").innerText()).trim(), mix)
    assert.deepEqual(await page.locator("[data-not-found] nav a").evaluateAll((links) => links.map((link) => link.getAttribute("href"))), ["/lab/tape-shelf", "/?app=world", "/"])
    await page.locator("[data-not-found] nav a", { hasText: "Back to the desktop" }).click()
    await page.waitForURL(`${base}/`, { timeout: 60_000 })
    await page.locator('[aria-label="Desktop taskbar"]').waitFor({ timeout: 60_000 })
    check("404 answers 404, names the path, plays only on a press, and leads back to the desktop")
    await context.close()
  }

  // ------------------------------------------------- System Properties
  {
    const { context, page } = await open({ viewport: { width: 1280, height: 800 } }, {
      storage: {
        "raffi:tapes-found": '["bc-1","bc-2","nope"]',
        "raffi-world:life:v1": JSON.stringify({ version: 1, cash: 81, earned: 105, photos: 1, xp: { legs: 200, wheels: 0, board: 0, hustle: 50 }, gigs: { "crate-run": { runs: 2, wins: 2, best: 88 } } }),
        "raffi-best:overtime": "1200",
        "raffi-best:minesweeper-easy": "41",
      },
    })
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    await page.locator('[aria-label="Desktop taskbar"]').waitFor({ timeout: 60_000 })
    await desktopHydrated(page)
    // Start menu → My Computer.
    await page.locator('[aria-label="Desktop taskbar"] [aria-label="Start menu"]').click()
    await page.getByRole("menuitem", { name: /My Computer/ }).click()
    const sheet = page.locator("[data-system-properties]")
    await sheet.waitFor({ timeout: 30_000 })
    assert.match(await sheet.innerText(), /raffi\.computer/)
    assert.match(await page.locator("[data-system-session]").innerText(), /^1 window open · up /)
    assert.equal(await page.locator('[data-window-task="system"]').count(), 1, "System Properties has no taskbar button")
    // Raffi World tab: this device's tapes, cash and skills.
    await page.getByRole("tab", { name: "Raffi World" }).click()
    assert.match(await page.locator("[data-system-tapes]").innerText(), /^2 of \d+ tapes found$/)
    await page.locator("[data-system-cash]").waitFor({ timeout: 30_000 })
    assert.match(await page.locator("[data-system-cash]").innerText(), /^\$81 in your pocket · 2 gigs finished · 1 photo$/)
    assert.equal(await page.getByRole("img", { name: "Legs level 2 of 5" }).count(), 1)
    await page.screenshot({ path: `${out}/system-world.png` })
    // High scores tab, by arrow key.
    await page.keyboard.press("ArrowRight")
    const scores = await page.locator("#system-panel-scores").innerText()
    assert.match(scores, /Minesweeper Easy\s+41 s/)
    assert.match(scores, /Overtime\s+1,200 pts/)
    await page.getByText("Snake visitor", { exact: true }).waitFor()
    await page.getByLabel("Game", { exact: true }).selectOption("overtime")
    await page.getByText("Arcade visitor", { exact: true }).waitFor()
    await page.screenshot({ path: `${out}/system-scores.png` })
    // The World button opens the World window.
    await page.getByRole("tab", { name: "Raffi World" }).click()
    await page.getByRole("button", { name: "Open Raffi World" }).click()
    await page.locator('[data-window-task="world"]').waitFor({ timeout: 30_000 })
    check("System Properties opens from Start, reads World progress and scores, and opens the World")
    await context.close()
  }
  {
    // Deep link and right-click → Properties, with nothing saved.
    const { context, page } = await open({ viewport: { width: 1280, height: 800 } })
    await page.goto(`${base}/?app=system`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    await page.locator("[data-system-properties]").waitFor({ timeout: 60_000 })
    await page.getByRole("tab", { name: "Raffi World" }).click()
    assert.match(await page.locator("[data-system-tapes]").innerText(), /^0 of \d+ tapes found$/)
    assert.equal(await page.locator("[data-system-cash]").count(), 0, "a profile appeared from empty storage")
    await page.getByRole("tab", { name: "High scores" }).click()
    assert.match(await page.locator("#system-panel-scores").innerText(), /Nothing yet/)
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" })
    await page.locator('[aria-label="Desktop taskbar"]').waitFor({ timeout: 60_000 })
    // A real right-click on empty desktop, wherever the icon grid's box reaches.
    // The taskbar is server-rendered, so retry until the page is live and the menu answers.
    const properties = page.getByText("Properties", { exact: true })
    for (let attempt = 0; attempt < 20 && !(await properties.count()); attempt++) {
      await page.mouse.click(700, 300, { button: "right" })
      await properties.waitFor({ timeout: 1_000 }).catch(() => {})
    }
    await properties.click()
    await page.locator("[data-system-properties]").waitFor({ timeout: 30_000 })
    check("System Properties opens by deep link and from the desktop's Properties, and is honest when empty")

    // ---------------------------------------------------------- Konami
    await page.keyboard.press("Escape")
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" })
    await page.locator('[aria-label="Desktop taskbar"]').waitFor({ timeout: 60_000 })
    await desktopHydrated(page)
    const code = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"]
    for (const key of code.slice(0, -1)) await page.keyboard.press(key)
    assert.equal(await page.locator("[data-konami-balloon]").count(), 0, "the balloon appeared before the last key")
    await page.keyboard.press("a")
    const balloon = page.locator("[data-konami-balloon]")
    await balloon.waitFor({ timeout: 10_000 })
    const link = balloon.getByRole("link", { name: "Open the emulator" })
    assert.equal(await link.getAttribute("href"), "/games/emulator")
    assert.equal(await link.getAttribute("target"), "_blank", "the emulator must not replace the desktop")
    await page.screenshot({ path: `${out}/konami.png` })
    await page.keyboard.press("Escape")
    await balloon.waitFor({ state: "detached", timeout: 10_000 })
    // With a game shelf in front, arrow keys belong to it.
    await page.goto(`${base}/?app=games`, { waitUntil: "domcontentloaded" })
    await page.locator('[data-window-task="games"]').waitFor({ timeout: 60_000 })
    await desktopHydrated(page)
    for (const key of code) await page.keyboard.press(key)
    await page.waitForTimeout(400)
    assert.equal(await page.locator("[data-konami-balloon]").count(), 0, "the code fired while Games was in front")
    check("the Konami code pops the emulator balloon on the desktop only")
    await context.close()
  }

  // -------------------------------------------- Downtown Dig's grail
  {
    const source = await fs.readFile(new URL("../data/audio-library.ts", import.meta.url), "utf8")
    const grailUrl = source.slice(source.indexOf("export const GRAIL_MIX")).match(/url:\s*"([^"]+)"/)[1]
    // Check the taskbar shortcut with reduced motion. An earlier run here
    // left the grail behind, so this one finds the spot chalked.
    const { context, page } = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" }, { storage: { "raffi:dig-grail-hint": "1" } })
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    await desktopHydrated(page)
    // Three tapes on the deck until the grail is pulled.
    await page.locator("[data-radio-toggle]").click()
    const tapes = page.getByRole("group", { name: "Stations", exact: true })
    await tapes.waitFor({ timeout: 30_000 })
    assert.equal(await tapes.getAttribute("data-tapes"), "3")
    await page.keyboard.press("Escape")
    // The dig starts by going back: run to the wall behind the start and jump.
    await page.getByRole("button", { name: "Question block: unlock a secret level", exact: true }).click()
    const game = page.locator('[data-game="brooklyn-dig"]')
    await game.getByRole("button", { name: "Start", exact: true }).click()
    await page.waitForTimeout(250)
    // The chalk: an arrow on the brick under the start, pointing up at the hidden block.
    const chalk = await game.locator("canvas").first().evaluate((canvas) => {
      const scale = canvas.width / 256
      const [r, g, b] = canvas.getContext("2d").getImageData(Math.floor(5.5 * scale), Math.floor(148.5 * scale), 1, 1).data
      return { r, g, b }
    })
    assert.ok(chalk.r > 200 && chalk.g > 200 && chalk.b > 180, `the spot should be chalked: ${JSON.stringify(chalk)}`)
    await page.keyboard.down("ArrowLeft")
    await page.waitForTimeout(900)
    await page.keyboard.up("ArrowLeft")
    await page.keyboard.down("ArrowUp")
    await page.waitForTimeout(400)
    await page.keyboard.up("ArrowUp")
    await game.locator("[data-grail-found]").waitFor({ timeout: 5_000 })
    const pass = game.getByRole("button", { name: /^Use crate pass/ })
    assert.equal(await pass.count(), 0, "finding the grail alone cannot unlock the crate")
    // The World runs in a same-origin iframe. Completing its finale updates the open Dig.
    const world = await context.newPage()
    await world.goto(base)
    await world.evaluate(() => localStorage.setItem("raffi:crate-pass", "1"))
    await world.close()
    await pass.click()
    const receipt = page.getByRole("region", { name: "Your receipt", exact: true })
    await receipt.waitFor()
    assert.equal(await receipt.getAttribute("data-dig-rank"), "window-shopper")
    assert.equal(await receipt.getAttribute("data-dig-grail"), "false")
    assert.equal(await page.getByRole("button", { name: "Pull the grail and play it", exact: true }).count(), 0)
    await page.screenshot({ path: `${out}/dig-receipt.png` })
    await context.close()

    // Once pulled, the grail is a gold tape on the deck, and it plays the grail.
    const unlocked = await open({ viewport: { width: 1280, height: 800 } }, { storage: { "raffi:grail": "1" } })
    await unlocked.page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    await desktopHydrated(unlocked.page)
    await unlocked.page.locator("[data-radio-toggle]").click()
    const deck = unlocked.page.getByRole("group", { name: "Stations", exact: true })
    await deck.waitFor({ timeout: 30_000 })
    assert.equal(await deck.getAttribute("data-tapes"), "4")
    await deck.locator('[data-tape="grail"]').click()
    await unlocked.page.waitForFunction((url) => window.__deckFixture?.lastUrl === url, grailUrl, { timeout: 30_000 })
    await unlocked.page.screenshot({ path: `${out}/grail-tape.png` })
    check("Downtown Dig hides a grail behind the start, chalked after a run that missed it; skipping leaves it; once pulled it's a gold tape that plays the grail")
    await unlocked.context.close()
  }

  // A study card opens NOTES in place and survives a fresh page. A direct
  // link to somebody else's mural must never award credit on this device.
  {
    const { context, page } = await open({ viewport: { width: 320, height: 568 } })
    const shelf = page.getByRole("region", { name: "Night School study cards" })
    await page.goto(`${base}/?app=notes&tab=lectures&card=rail-wall`)
    await shelf.getByText("0 of 10 cards · 0 picks").waitFor()
    assert.equal(await shelf.getByRole("link").count(), 0)
    await page.screenshot({ path: `${out}/lectures-locked.png` })
    await shelf.getByRole("button", { name: /Open Blogroll/ }).click()
    await page.getByRole("button", { name: /Collect study card/ }).click()
    await shelf.getByText("1 of 10 cards · 2 picks").waitFor()
    await shelf.getByRole("link", { name: /The Codes/ }).waitFor()
    assert.equal(await shelf.locator("iframe").count(), 0, "no unsolicited video requests")
    await page.reload()
    await shelf.getByRole("link", { name: /Naomi Campbell/ }).waitFor()
    assert.equal(await shelf.getByRole("link").count(), 2)
    // It sits in Notes, so it has to say plainly that it is not Raffi's own work.
    await page.getByRole("group", { name: "By RAF", exact: true }).getByRole("button", { name: /Talks/ }).waitFor()
    await page.getByRole("group", { name: "By others, curated by RAF" }).getByRole("button", { name: /Night School/, pressed: true }).waitFor()
    await shelf.getByText("Other people’s lectures, interviews and sets, curated by RAF.").waitFor()
    assert.ok((await shelf.getByRole("link").allInnerTexts()).every(text => text.startsWith("Virgil Abloh")), "each pick leads with who is speaking")
    assert.ok(await shelf.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "lecture shelf fits narrow phones")
    const serialLines = await shelf.locator("article h3 > span").first().evaluate(serial => {
      const range = document.createRange()
      range.selectNodeContents(serial)
      return new Set(Array.from(range.getClientRects(), rect => rect.top)).size
    })
    assert.equal(serialLines, 1, "the two-digit lesson number stays together on a narrow phone")
    await page.screenshot({ path: `${out}/lectures-collected.png` })
    const paths = shelf.getByRole("group", { name: "Night School paths" }).getByRole("button")
    assert.equal(await paths.count(), 3)
    await shelf.getByRole("button", { name: "I tried it" }).click()
    await shelf.getByText("1/10 tried").waitFor()
    await page.reload()
    await shelf.getByText("1/10 tried").waitFor()
    await shelf.getByRole("button", { name: /^Next ·/ }).click()
    assert.equal(await shelf.locator("iframe").count(), 0)
    await page.screenshot({ path: `${out}/lectures-practice.png` })
    await context.close()
    check("night school card from Blogroll, reload and narrow layout")
  }

  // A new visitor starts on the first card. Choose the actual mural to
  // exercise its canvas, then load the signed two-ink print at the same size.
  {
    const { context, page } = await open({ viewport: { width: 320, height: 568 }, hasTouch: true })
    const shelf = page.getByRole("region", { name: "Night School study cards" })
    await page.goto(`${base}/?app=notes&tab=lectures`)
    await shelf.getByRole("button", { name: /A rail in two inks/ }).tap()
    const wall = shelf.getByRole("img", { name: /open wall at Skate Park/i })
    await wall.waitFor()
    await shelf.getByRole("button", { name: "Go to the Skate Park wall" }).waitFor()
    await shelf.getByText("0 of 10 cards · 0 picks").waitFor()
    assert.equal(await shelf.getByRole("link").count(), 0)
    assert.equal(await shelf.locator("iframe").count(), 0)
    assert.ok(await shelf.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "locked mural fits at 320px")
    await wall.screenshot({ path: `${out}/mural-locked.png` })
    const signed = { issue: 4, name: 1, strokes: [
      { ink: 0, cap: 1, points: LESSONS[1].path.flat() },
      { ink: 1, cap: 1, points: [115, 290] },
    ] }
    await page.evaluate(piece => localStorage.setItem("raffi-world:wall:v1:rail-wall", JSON.stringify(piece)), signed)
    await page.goto(`${base}/?app=notes&tab=lectures&card=rail-wall`)
    const print = shelf.getByRole("img", { name: /Your print at Skate Park: SLIDE, edition 4/ })
    await print.waitFor()
    await shelf.getByRole("button", { name: "Back to the Skate Park wall" }).waitFor()
    await shelf.getByText("1 of 10 cards · 2 picks").waitFor()
    assert.equal(await shelf.getByRole("link").count(), 2)
    assert.ok(await shelf.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "earned mural fits at 320px")
    await print.screenshot({ path: `${out}/mural-signed.png` })
    // A card taught in the World reads the World's own notebook as its receipt.
    await shelf.getByRole("group", { name: "Night School paths" }).getByRole("button", { name: /Sound/ }).tap()
    await shelf.getByRole("button", { name: /The part that fits/ }).tap()
    await shelf.getByRole("button", { name: "Go to Crate Dig" }).waitFor()
    await page.evaluate(() => localStorage.setItem("raffi-world:notes:v1", JSON.stringify({ version: 1, notes: ["break"], read: [], jobs: {} })))
    await page.goto(`${base}/?app=notes&tab=lectures&card=groove`)
    await shelf.getByRole("button", { name: "Back to Crate Dig" }).waitFor()
    await shelf.getByText("2 of 10 cards · 4 picks").waitFor()
    await shelf.getByRole("link", { name: /Questlove/ }).waitFor()
    assert.ok(await shelf.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "a World card fits at 320px")
    await page.screenshot({ path: `${out}/lectures-world-card.png` })
    await context.close()
    check("locked and signed Skate Park prints at 320px, and a card earned in the World")
  }

  // ------------------------------------------------------ phone targets
  {
    const { context, page } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
    const sizes = {}
    for (const app of ["about", "games", "notes", "projects", "blogroll"]) {
      // Projects is a room in the Lab now; its old link still opens it there.
      await page.goto(`${base}/?app=${app}`, { waitUntil: "domcontentloaded", timeout: 120_000 })
      await page.locator(`[data-window-task="${app === "projects" ? "lab" : app}"]`).waitFor({ timeout: 60_000 })
      if (app === "projects") await page.locator("[data-project-bench]").waitFor({ timeout: 60_000 })
      // The taskbar button shows before the window's own chunk has loaded and rendered.
      const targets = app === "games"
        ? page.locator('[role="dialog"][data-window-id="games"]').getByRole("button", { name: /^(Desktop|On the web|Play .+)$/ })
        : page.locator(".tap-target")
      if (app !== "notes") await targets.first().waitFor({ timeout: 60_000 })
      await page.waitForTimeout(300)
      sizes[app] = await targets.evaluateAll(nodes => nodes.map((el) => {
        const box = el.getBoundingClientRect()
        return { text: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 24), height: Math.round(box.height), shown: box.width > 0 && box.height > 0 }
      }).filter((entry) => entry.shown))
      if (app === "games") assert.equal(sizes[app].length, 6, "expected two shelf controls and four Desktop games")
      assert.ok(sizes[app].length > 0 || app === "notes", `${app} has no marked targets`)
      for (const entry of sizes[app]) assert.ok(entry.height >= 44, `${app}: "${entry.text}" is ${entry.height}px tall`)
    }
    const tabs = await page.goto(`${base}/?app=notes`, { waitUntil: "domcontentloaded" }).then(async () => {
      await page.locator('[data-window-task="notes"]').waitFor({ timeout: 60_000 })
      const notesTabs = page.locator('button[aria-pressed]', { hasText: /Articles|Papers|Talks/ })
      await notesTabs.first().waitFor({ timeout: 30_000 })
      return notesTabs.evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().height)))
    })
    assert.ok(tabs.length >= 3 && tabs.every((height) => height >= 44), "Notes tabs under 44px: " + tabs.join(","))
    // A taskbar button answers a touch anywhere in the bar's height, not just on its 32px face.
    const bar = await page.evaluate(() => {
      const taskbar = document.querySelector('[aria-label="Desktop taskbar"]').getBoundingClientRect()
      const start = document.querySelector('[aria-label="Desktop taskbar"] [aria-label="Start menu"]')
      const box = start.getBoundingClientRect()
      const hit = (y) => document.elementFromPoint(box.left + box.width / 2, y)?.closest("button") === start
      // Just inside the bar's top edge, and the last pixel row on screen.
      const top = taskbar.top + 3, bottom = Math.min(taskbar.bottom, innerHeight) - 1
      return { face: Math.round(box.height), bar: Math.round(taskbar.height), top: hit(top), bottom: hit(bottom), middle: hit(box.top + box.height / 2) }
    })
    assert.deepEqual({ top: bar.top, bottom: bar.bottom, middle: bar.middle }, { top: true, bottom: true, middle: true }, "Start's touch area does not fill the bar: " + JSON.stringify(bar))
    await page.screenshot({ path: `${out}/phone-notes.png` })
    // Tapping a game on a phone is a press, never a text selection: buttons
    // and the game screen take no selection (and, on iOS, no copy callout),
    // and a quick second tap on a button is a press, not a zoom.
    await page.goto(`${base}/?app=games`, { waitUntil: "domcontentloaded" })
    await page.getByRole("button", { name: "Play Snake", exact: true }).click()
    await page.locator(".game-surface canvas").first().waitFor({ timeout: 60_000 })
    const selection = await page.evaluate(() => {
      const label = (el) => (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 24)
      const surface = document.querySelector(".game-surface")
      const words = [...surface.querySelectorAll("*")].filter((el) =>
        !el.matches("input, textarea, select") && [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()))
      const buttons = [...document.querySelectorAll("button")].filter((button) => button.getBoundingClientRect().width > 0)
      return {
        words: words.length,
        selectableWords: words.filter((el) => getComputedStyle(el).userSelect !== "none").map(label),
        buttons: buttons.length,
        selectableButtons: buttons.filter((button) => getComputedStyle(button).userSelect !== "none").map(label),
        zoomableButtons: buttons.filter((button) => getComputedStyle(button).touchAction === "auto").map(label),
      }
    })
    assert.ok(selection.words > 0 && selection.buttons > 0, "no game screen to check: " + JSON.stringify(selection))
    assert.deepEqual(selection.selectableWords, [], "text a press can select on the game screen")
    assert.deepEqual(selection.selectableButtons, [], "buttons whose label a press can select")
    assert.deepEqual(selection.zoomableButtons, [], "buttons a quick second tap zooms")
    report.phone = { sizes, tabs, bar, selection }
    await page.screenshot({ path: `${out}/phone-snake.png` })
    check("marked controls are at least 44px on a phone, and taskbar buttons take taps across the bar")
    check("on a phone, game buttons and the game screen never start a text selection")
    await context.close()
  }

  // A quick Games choice avoids waiting for a second 3D context on phones.
  {
    const { context, page } = await open({
      viewport: { width: 375, height: 629 }, hasTouch: true, isMobile: true, reducedMotion: "reduce",
    }, { storage: { "raffi-world-muted": "1" } })
    // The arcade may be open while the real city loads behind it.
    await context.route("**/world/data/life.json*", route => route.continue())
    const world = page.locator('[data-window-id="world"][role="dialog"]')
    const button = name => world.getByRole("button", { name, exact: true })
    const tap = name => button(name).tap()
    const capture = name => page.screenshot({ path: `${out}/arcade-phone-${name}.png` })
    try {
      await page.goto(`${base}/?app=world&arcade=1&tier=performance`, { waitUntil: "domcontentloaded" })
      await button("Games").waitFor()
      assert.equal(await button("Stoop Fighter").count(), 1, "Stoop Fighter is directly on the floor")
      await tap("Stoop Fighter")
      await world.getByRole("group", { name: "Choose your fighter" }).waitFor()
      await tap("Stripes")
      await tap("Stoop Ball")
      const court = world.locator('[data-stoop-mode="ball"][data-pick="Stripes"][data-fighters="ready"]')
      await court.waitFor()
      await capture("ball-ready")
      await tap("Start rally")
      await page.keyboard.down("l")
      await world.locator('[data-stoop-mode="ball"][data-stoop-phase="fight"][data-stoop-rally]:not([data-stoop-rally="0"])').waitFor()
      await page.keyboard.up("l")
      assert.equal(await court.getByRole("meter").count(), 2)
      assert.ok(await court.getByRole("progressbar", { name: "Ball charge" }).isVisible())
      await capture("ball-rally")
      await tap("Kick")
      await tap("Pause fight")
      await tap("Resume")
      await court.locator('[role="meter"]:not([aria-valuenow="100"])').first().waitFor()
      await tap("Pause fight")
      await tap("Change fighter")
      await world.getByRole("group", { name: "Choose your fighter" }).waitFor()
      assert.equal(await button("Stripes").getAttribute("aria-pressed"), "true")
      check("phone arcade: Stoop Ball returns a serve, resumes, scores and keeps the fighter")
      await tap("Leave fight")
      await world.locator("button:focus").filter({ hasText: "Stoop Fighter" }).waitFor()
      check("phone arcade: open Stoop Fighter from the floor and return focus to its shortcut")
      await tap("Games")
      assert.equal(await button("Stoop Fighter").count(), 1, "the directory replaces the shortcut")
      assert.equal(await world.getByRole("button", { name: /^Play / }).count(), 6)
      await tap("Pocket Prizes")
      await tap(/^Play Night shift,/)
      await button("Stop on gold").waitFor()
      await capture("prizes")
      await tap("Stop on gold")
      await button(/^(Spin again|Try again)$/).waitFor()
      await tap("Close Pocket Prizes")
      await world.locator("button:focus").filter({ hasText: "Pocket Prizes" }).waitFor()

      await tap("Stoop Fighter")
      const roster = world.getByRole("group", { name: "Choose your fighter" })
      await roster.waitFor()
      assert.equal(await roster.getByRole("button").count(), 12)
      await tap("Stripes")
      const bout = world.locator("[data-stoop-phase]")
      const bars = bout.getByRole("meter")
      async function checkScore(left, right) {
        assert.equal(await bars.count(), 2)
        for (const name of [left, right]) {
          const meter = bout.getByRole("meter", { name: name + " health", exact: true })
          assert.ok(await meter.isVisible(), name + " health missing")
          const box = await meter.boundingBox()
          assert.ok(box.width >= 100 && box.height >= 9, name + " health too small")
        }
        assert.ok(await bout.getByRole("timer").isVisible(), "missing clock")
      }
      assert.equal(await bout.getAttribute("data-pick"), "Stripes")
      await bout.getByLabel("Stripes · Arcade ladder: Vega, Knox, Jet, Circuit", { exact: true }).waitFor()
      // Fighters arrive one file each. The bell waits until both have.
      const arrived = pick => world.locator(`[data-stoop-phase="ready"][data-pick="${pick}"][data-fighters="ready"]`)
      await arrived("Stripes").waitFor()
      await capture("select")
      await tap("Roar")
      await arrived("Roar").waitFor()
      await capture("select-roar")
      await tap("Fight")
      assert.equal(await bout.getAttribute("data-pick"), "Roar")
      await world.locator('[data-stoop-phase="fight"]').waitFor()
      const fightView = await world.locator("[data-stoop-phase]").getAttribute("data-view")
      assert.match(fightView, /^(3d|illustrated)$/)
      check("phone arcade: Stoop Fighter rendering in " + fightView)
      await checkScore("Roar", "Vega")
      await tap("Punch")
      await capture("stoop")
      await tap("Pause fight")
      await tap("Leave fight")
      await world.locator("button:focus").filter({ hasText: "Stoop Fighter" }).waitFor()
      check("phone arcade: stop the red crank, throw a punch, leave both extras and restore the launcher focus")

      await tap("Play Borough Grand Prix")
      await world.locator('[data-game="borough-gp"][data-mode="cup"][data-round="1"][data-phase="ready"]').waitFor()
      await button("Start race").tap({ trial: true })
      await capture("cup-menu")
      await tap("Waterfront sprint against Tess")
      await tap("Five Borough Cup")
      await tap("Start race")
      await world.locator('[data-game="borough-gp"][data-mode="cup"][data-round="1"][data-phase="racing"]').waitFor()
      await button("Gas").tap({ trial: true })
      await capture("cup")
      check("phone arcade: start round one of the Five Borough Cup with reachable Gas")

      await page.goto(`${base}/?app=world&arcade=1&tier=performance`, { waitUntil: "domcontentloaded" })
      await tap("Games")
      await tap("Play Super Mash Bros")
      const mash = world.locator('[data-game="super-mash-bros"]')
      await mash.getByRole("button", { name: "Start a mix", exact: true }).tap()
      await mash.getByRole("button", { name: "Jump", exact: true }).tap()
      await mash.getByRole("button", { name: "Mash", exact: true }).tap()
      const pad = name => mash.getByRole("button", { name, exact: true })
      const jump = await pad("Jump").boundingBox()
      const punch = await pad("Mash").boundingBox()
      assert.ok(jump && punch)
      // A thumb can land on the seam. Safari can also blur a canvas on a
      // button tap without focusing the button itself.
      await page.touchscreen.tap((jump.x + jump.width + punch.x) / 2, punch.y + punch.height / 2)
      assert.equal(await mash.getAttribute("data-phase"), "playing")
      await mash.locator("canvas").evaluate(canvas => { canvas.focus(); canvas.blur() })
      for (let i = 0; i < 4; i++) await pad("Mash").tap()
      assert.equal(await mash.getAttribute("data-phase"), "playing")
      await capture("mash")
      await mash.getByRole("button", { name: "Pause", exact: true }).tap()
      await mash.getByRole("button", { name: "Resume", exact: true }).waitFor()
      assert.equal(await mash.getAttribute("data-phase"), "paused")
      await tap("Play Dockyard")
      await button("Open the dock").waitFor()
      await tap("Back to Super Mash Bros")
      await button("Start a mix").waitFor()
      await tap("Duel Pip")
      await button("Mash").tap()
      assert.equal(await mash.getAttribute("data-phase"), "playing")
      await mash.getByRole("button", { name: "Pause", exact: true }).tap()
      await mash.getByRole("button", { name: "Resume", exact: true }).waitFor()
      check("phone arcade: jump, mash, pause, reach Dockyard and return to the new cabinet")

      // One building: the stoop is on the Mash menu, and it is the way back
      // after falling off the roof. Fall by walking off, fight the real round.
      await tap("Play Stoop Fighter")
      await roster.waitFor()
      assert.equal(await bars.count(), 0, "keep health off the face-off")
      await tap("Fight")
      await world.locator('[data-stoop-phase="fight"]').waitFor()
      // Reproduce the phone report: the transparent effects canvas is invisible.
      const effects = bout.getByLabel("Sonny Wax versus Tempo Lin", { exact: true })
      if (await bout.getAttribute("data-view") === "3d") await effects.evaluate(canvas => { canvas.style.visibility = "hidden" })
      await checkScore("Sonny Wax", "Tempo Lin")
      await capture("stoop-mash-health")
      await effects.evaluate(canvas => { canvas.style.visibility = "" })
      await bout.locator('[role="meter"]:not([aria-valuenow="100"])').first().waitFor()
      await tap("Pause fight")
      await checkScore("Sonny Wax", "Tempo Lin")
      await tap("Leave fight")
      await world.locator('button[aria-label="Play Stoop Fighter"]:focus').waitFor()
      await capture("mash-menu")
      await tap("Resume")
      const down = button("Fight on the stoop")
      await page.keyboard.down("ArrowLeft")
      await down.waitFor({ timeout: 120000 })
      await page.keyboard.up("ArrowLeft")
      await capture("off-the-roof")
      await down.tap()
      const landed = world.locator('[data-stoop-phase][data-bout="true"][data-fighters="ready"]')
      await landed.waitFor()
      assert.equal(await landed.getByRole("button", { name: "Stoop Ball" }).count(), 0)
      assert.ok(await mash.evaluate(root => root.inert), "the roof controls must be inert during the bout")
      assert.equal(await landed.getAttribute("data-pick"), "Sonny Wax")
      await capture("landed")
      await tap("Fight")
      await world.locator('[data-stoop-phase="fight"]').waitFor()
      const climb = button("Climb to the roof"), stay = button("Leave it there"), draw = button("Fight")
      const over = climb.or(stay).or(draw)
      for (const start = Date.now(); !await over.count();) {
        assert.ok(Date.now() - start < 240000, "a round on the stoop ends")
        await page.keyboard.press("k", { delay: 60 })
        await page.keyboard.press("j", { delay: 60 })
      }
      assert.equal(await bars.count(), 2)
      await capture("stoop-settled")
      if (await climb.count()) {
        await climb.tap()
        await world.locator('[data-game="super-mash-bros"][data-phase="playing"]').waitFor()
        await capture("back-up")
        check("phone arcade: fell off the roof, won the round on the stoop and climbed back into the same match")
      } else if (await stay.count()) {
        await stay.tap()
        await button("Rematch").waitFor()
        assert.equal(await down.count(), 0, "one trip downstairs a match")
        check("phone arcade: fell off the roof, lost the round on the stoop and got a rematch")
      } else {
        check("phone arcade: fell off the roof and drew the round on the stoop")
      }
    } catch (error) {
      await capture("failure")
      throw error
    } finally {
      await context.close()
    }
  }

  // A fresh visit keeps the fighter files from the earlier matches out of the cache.
  {
    const { context, page } = await open({
      viewport: { width: 375, height: 629 }, hasTouch: true, isMobile: true, reducedMotion: "reduce",
    }, { storage: { "raffi-world-muted": "1" } })
    const world = page.locator('[data-window-id="world"][role="dialog"]')
    const tap = name => world.getByRole("button", { name, exact: true }).tap()
    let blocked = false, release
    const held = new Promise(resolve => { release = resolve })
    const sheet = "**/arcade/stoop/tempo.webp"
    try {
      await context.route("**/world/data/life.json*", route => route.continue())
      await context.route("**/arcade/stoop/sonny.bin", route => {
        blocked = true
        return route.abort()
      })
      await context.route(sheet, async route => {
        await held
        await route.continue()
      })
      await page.goto(`${base}/?app=world&arcade=1&tier=performance`, { waitUntil: "domcontentloaded" })
      await Promise.all([page.waitForRequest(sheet), tap("Stoop Fighter")])
      const illustrated = world.locator('[data-stoop-phase][data-view="illustrated"]')
      await illustrated.waitFor()
      if (!blocked) {
        const supports3D = await page.evaluate(() => "DecompressionStream" in window && "createImageBitmap" in window &&
          !!document.createElement("canvas").getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" }))
        assert.ok(!supports3D, "a 3D-capable visit should have requested Sonny’s model")
      }
      await tap("Fight")
      await world.locator('[data-stoop-phase="intro"][data-fighters="arriving"]').waitFor()
      // A normal intro runs for 90 ticks (1.5s). Tempo is still in transit.
      await page.waitForTimeout(2_000)
      assert.equal(await illustrated.getAttribute("data-stoop-phase"), "intro", "the bell rang before Tempo arrived")
      assert.equal(await illustrated.getAttribute("data-fighters"), "arriving")
      const response = page.waitForResponse(sheet)
      release()
      assert.ok((await response).ok(), "Tempo’s illustrated sheet must load")
      await world.locator('[data-view="illustrated"][data-fighters="ready"][data-stoop-phase="fight"]').waitFor()
      assert.equal(await illustrated.getByRole("meter").count(), 2)
      assert.ok(await illustrated.getByRole("timer").isVisible())
      await tap("Punch")
      await tap("Pause fight")
      await tap("Leave fight")
      await tap("Stoop Fighter")
      await tap("Stoop Ball")
      await tap("Start rally")
      await world.locator('[data-stoop-mode="ball"][data-view="illustrated"][data-stoop-phase="fight"]').waitFor()
      await page.screenshot({ path: `${out}/arcade-phone-ball-illustrated.png` })
      check("phone arcade: illustrated Stoop Ball works without the 3D model")
      check(`phone arcade: ${blocked ? "missing fighter model" : "3D unavailable"}, illustrated combat waits for both fighters`)
    } finally {
      release()
      await context.close()
    }
  }

  // ------------------------------------------- phone: the deck and the apps
  {
    const { context, page } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    await page.locator('[data-desktop-app="about"] button').waitFor({ timeout: 60_000 })
    await desktopHydrated(page)
    // A loaded tape docks its now-playing bar just above the taskbar.
    await page.locator('[aria-label="Desktop taskbar"] [data-radio-toggle]').click()
    const tapes = page.getByRole("group", { name: "Stations", exact: true })
    await tapes.waitFor({ timeout: 30_000 })
    await tapes.getByRole("button").first().click()
    await page.keyboard.press("Escape")
    await page.locator("[data-radio-tuner]").waitFor({ timeout: 30_000 })
    const covered = await page.evaluate(() => {
      // Scrolled to the end, the way a thumb reaches the bottom row.
      const home = document.querySelector(".desktop-shortcuts")
      home.scrollTop = home.scrollHeight
      const deck = document.querySelector("[data-radio-tuner]").getBoundingClientRect()
      return [...document.querySelectorAll("[data-desktop-app]")].filter((app) => {
        const box = app.getBoundingClientRect()
        return box.bottom > deck.top && box.top < deck.bottom && box.right > deck.left && box.left < deck.right
      }).map((app) => app.dataset.desktopApp)
    })
    assert.deepEqual(covered, [], "the now-playing bar covers apps on the home screen")
    await page.screenshot({ path: `${out}/phone-deck-home.png` })
    check("on a phone, a loaded tape's now-playing bar leaves every app uncovered")
    await context.close()
  }

  // ------------------------------------------- radio: the next song, held
  {
    // Safari and iOS hold a song no tap started, like the next one on the radio. The widget
    // still reports PLAY, so the deck used to say Pause over silence until a pause and a
    // play. Now it asks for the tap, and one tap (or any tap on the page) starts it.
    const { context, page } = await open({ viewport: { width: 1280, height: 800 } })
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    await desktopHydrated(page)
    await page.locator("[data-radio-toggle]").first().click()
    await page.getByRole("button", { name: "Tune in", exact: true }).first().click()
    await page.keyboard.press("Escape")
    const key = page.locator(".radio-bar-play")
    const label = (name) => page.waitForFunction((want) => document.querySelector(".radio-bar-play")?.getAttribute("aria-label") === want, name, { timeout: 30_000 })
    await label("Pause")
    const held = async () => {
      const before = await page.evaluate(() => window.__deckFixture.lastUrl)
      await page.evaluate(() => {
        window.__deckFixture.blockPlayback = true
        window.__deckFixture.widgets.at(-1).finish()
      })
      await page.waitForFunction((url) => window.__deckFixture.lastUrl !== url, before, { timeout: 30_000 })
      // Cueing first, then, once the song has not moved, the ask.
      await page.waitForFunction(() => /press play/i.test(document.querySelector("[data-radio-tuner]")?.textContent ?? ""), null, { timeout: 30_000 })
      assert.equal(await key.getAttribute("aria-label"), "Play", "a held song must not offer Pause")
      assert.equal(await page.locator('.radio-bar-play[data-down="true"]').count(), 0, "a held song must not look live")
      await page.evaluate(() => { window.__deckFixture.blockPlayback = false })
    }
    await held()
    await page.screenshot({ path: `${out}/radio-held.png` })
    await key.click()
    await label("Pause")
    // Any tap on the page is the tap, not only the deck's button.
    await held()
    const spot = await page.evaluate(() => {
      for (const [x, y] of [[1100, 140], [900, 260], [700, 200]]) {
        const hit = document.elementFromPoint(x, y)
        if (hit && !hit.closest("button, a, input, textarea, select, [role=button], [data-radio-tuner], iframe")) return { x, y }
      }
      return null
    })
    assert.ok(spot, "no plain spot on the desktop to tap")
    await page.mouse.click(spot.x, spot.y)
    await label("Pause")
    check("radio: when the browser holds the next song, the deck says Press play, and one tap (the deck's or any) starts it")
    await context.close()
  }

  // A phone visit to the booth, using this suite's silent SoundCloud widget.
  // The canvas shortcut also works in the still room when WebGL is unavailable.
  {
    // A previous visit to the waterfront. Only this browser context owns the tape.
    const tape = JSON.stringify({
      car: "grand-tourer", label: "Grand Tourer", time: 12.5, split: 9,
      frames: [
        [0, 0, 0, 0, 0], [3500, 240, 5400, 0, 1], [5000, 750, 8100, 0, 1],
        [6000, 0, 9000, -1571, 0], [7000, -750, 8100, -3142, 0],
        [9000, -250, 4900, -3142, 0], [12500, 0, 0, -3142, 0],
      ],
    })
    const { context, page } = await open(
      { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" },
      { storage: { "raffi-world-muted": "1", "raffi:downtown-record": "1", [HICKS_TAPE]: tape } },
    )
    await page.goto(`${base}/?app=room`, { waitUntil: "domcontentloaded", timeout: 120_000 })
    const room = page.getByRole("dialog", { name: "Raffi’s room", exact: true })
    const button = (name) => room.getByRole("button", { name, exact: true })
    await button("Desktop").waitFor({ timeout: 90_000 })
    const canvas = room.locator("canvas[tabindex]").first()
    const still = (await canvas.getAttribute("aria-label")).startsWith("Still view")
    await canvas.press("Enter")
    await button("Vinyl crate").tap()
    await button("Next record").tap()
    await button("Load & play").tap()
    const deck = button("Deck B, records")
    await page.waitForFunction(el => el.dataset.playing === "true", await deck.elementHandle(), { timeout: 30_000 })
    assert.equal(await deck.getAttribute("aria-pressed"), "true")
    assert.equal(await button("Deck A, mixes").getAttribute("data-playing"), "false")
    const mixer = room.getByRole("slider", { name: "Mixer volume" })
    const output = value => page.waitForFunction(level => window.__deckFixture.volume === level, value)
    await mixer.press("End")
    await mixer.press("ArrowLeft")
    assert.equal(await mixer.inputValue(), "99")
    await output(99)
    await button("Mute mixer").tap()
    assert.equal(await mixer.inputValue(), "0")
    await output(0)
    await button("Unmute mixer").tap()
    assert.equal(await mixer.inputValue(), "99")
    await output(99)
    await page.screenshot({ path: `${out}/room-phone-vinyl.png` })
    // The platter changes state before the audio fades. Let the widget
    // actually stop before testing that Start continues the same record.
    const offset = await page.evaluate(() => window.__deckFixture.calls.length)
    await button("Stop").tap()
    await page.waitForFunction(el => el.dataset.playing === "false", await deck.elementHandle())
    await page.waitForFunction(i => window.__deckFixture.calls.slice(i).includes("pause"), offset)
    await button("Start").tap()
    await page.waitForFunction(el => el.dataset.playing === "true", await deck.elementHandle(), { timeout: 30_000 })
    await page.waitForFunction(i => window.__deckFixture.calls.slice(i).includes("play"), offset)
    await output(99)
    const replay = await page.evaluate(i => window.__deckFixture.calls.slice(i), offset)
    assert.ok(replay.indexOf("play") > replay.indexOf("pause") && !replay.includes("seek") && !replay.includes("load"),
      "Start must resume the same groove without a seek or reload")
    assert.equal(await button("Deck A, mixes").getAttribute("data-playing"), "false")
    const beforeChangingSides = await page.evaluate(() => window.__deckFixture.calls.length)
    await button("Stop").tap()
    await page.waitForFunction(el => el.dataset.playing === "false", await deck.elementHandle())
    await page.waitForFunction(i => window.__deckFixture.calls.slice(i).includes("pause"), beforeChangingSides)
    assert.equal(await page.evaluate(() => localStorage.getItem("raffi-world-muted")), "1")
    check(`room (${still ? "still" : "3D"}): load a sleeve on B, adjust and recall the mixer, stop and restart B, preserve World mute`)

    await button("Vinyl crate").tap()
    await button("Previous record").tap()
    await room.getByText("FTS V1 Dinner", { exact: true }).waitFor()
    await button("Flip to B").tap()
    await room.getByText("FTS V1 Late Night Snacc", { exact: true }).waitFor()
    await page.screenshot({ path: `${out}/room-phone-downtown-b.png` })
    await button("Load & play").tap()
    await page.waitForFunction(el => el.dataset.playing === "true", await deck.elementHandle())
    assert.match(await page.evaluate(() => window.__deckFixture.lastUrl), /\/ftsv1latenightsnacc$/)
    await button("Stop").tap()
    await page.waitForFunction(el => el.dataset.playing === "false", await deck.elementHandle())
    await button("Vinyl crate").tap()
    await button("Flip to A").waitFor()
    check("room: flip the Downtown pressing, play side B and keep that side up on return")

    // The picker has three copies for wrapping. Select the active option
    // by type-ahead and verify Enter opens it before testing touch controls.
    await button("Explore").tap()
    const explore = page.getByRole("listbox", { name: "Explore" })
    await explore.press("t")
    await explore.getByRole("option", { name: "TV", exact: true, selected: true }).waitFor()
    await explore.press("Enter")
    await button("Hicks VHS").waitFor()
    // Capture both sides of the TV transition at the same two widths,
    // retaining the touch context and restoring it for each real tap.
    const captureTV = async name => {
      await page.screenshot({ path: `${out}/room-phone-${name}.png` })
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await page.screenshot({ path: `${out}/room-wide-${name}.png` })
      await page.setViewportSize({ width: 390, height: 844 })
    }
    await captureTV("tv")
    await button("Hicks VHS").tap()
    const tapePlayer = room.getByRole("region", { name: "Hicks Hook replay" })
    const position = tapePlayer.getByRole("slider", { name: "Replay position in seconds" })
    const picture = () => tapePlayer.locator("canvas").evaluate(canvas => {
      const sample = document.createElement("canvas").getContext("2d")
      sample.drawImage(canvas, 0, 0, 32, 24)
      return Array.from(new Uint32Array(sample.getImageData(0, 0, 32, 24).data.buffer))
    })
    assert.equal(await position.inputValue(), "0", "reduced motion must wait for Play")
    const grid = await picture()
    await button("Play replay").tap()
    await page.waitForFunction(el => el.valueAsNumber > 0, await position.elementHandle())
    await button("Pause replay").tap()
    await position.press("End")
    await button("Replay").waitFor()
    assert.equal(await position.inputValue(), "12.5")
    const finish = await picture()
    assert.ok(new Set(finish).size > 4 && finish.some((pixel, i) => grid[i] !== pixel), "the TV must draw the run")
    // Verify a thumb can reach the race button without booting the World.
    await button("Race ghost").tap({ trial: true })
    await captureTV("hicks-vhs")
    await button("Eject").tap()
    await tapePlayer.waitFor({ state: "detached" })
    await button("Scores in NEWS").waitFor()
    if (!still) {
      const channels = room.getByRole("group", { name: "Channels" })
      assert.equal(await channels.getByRole("button", { name: /Scores/ }).getAttribute("aria-pressed"), "true")
      assert.equal(await channels.getByRole("button", { name: /MTV/ }).count(), 2)
    }
    assert.equal(await page.evaluate(key => localStorage.getItem(key), HICKS_TAPE), tape)
    assert.equal(await page.evaluate(() => localStorage.getItem("raffi-world-muted")), "1")
    check(`room (${still ? "still" : "3D"}): replay a local Hicks Hook tape, reach Race ghost and eject back to Scores`)
    await context.close()
  }

  assert.deepEqual(report.errors, [], "page errors")
  report.ok = true
} finally {
  await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
