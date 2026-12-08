#!/usr/bin/env node
import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { chromium } from "playwright"

const base = process.env.RAFFI_WORLD_URL || "http://127.0.0.1:3005/world/index.html"
const out = process.env.RAFFI_SMOKE_OUT || "/tmp/raffi-minimap-smoke"
await fs.mkdir(out, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
const errors = []
const samples = []
try {
  for (const [name, width, height] of [
    ["desktop", 1280, 800],
    ["phone", 390, 844],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: name === "phone",
      hasTouch: name === "phone",
    })
    const page = await context.newPage()
    page.on("pageerror", (error) => errors.push(error.message))
    const url = new URL(base)
    url.searchParams.set("auto", "1")
    url.searchParams.set("debug", "1")
    url.searchParams.set("seed", "FIXED")
    if (process.env.RAFFI_FUNCTIONAL_TIER) url.searchParams.set("tier", process.env.RAFFI_FUNCTIONAL_TIER)
    await page.goto(url.href, { waitUntil: "domcontentloaded" })
    await page.bringToFront()
    await page.waitForFunction(() => window.RAFFI_WORLD?.ready, null, { timeout: 120_000 })
    await page.addStyleTag({ content: "#debug { display: none !important; }" })
    await page.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
    await page.waitForTimeout(800)
    await page.bringToFront()
    await page.screenshot({ path: `${out}/${name}-initial-classic.png`, timeout: 60_000 })
    const functionalQuality = await page.evaluate(() => window.RAFFI_WORLD.stats().quality)
    await page.evaluate(() => {
      window.RAFFI_WORLD.dismissDialogue()
      window.RAFFI_WORLD.teleport(-438, -101)
      window.RAFFI_WORLD.setQuality("balanced")
    })
    await page.evaluate(async () => { window.__MINIMAP_STATE__ = (await import("/world/engine/state.js")).state })
    // 3D modes start behind the player, so the measured view depends on which
    // way they face. Face north every run instead of wherever the intro left them.
    await page.evaluate(() => { window.__MINIMAP_STATE__.player.yaw = 0 })
    for (const mode of ["classic", "chase", "free", "birds"]) {
      await page.evaluate((mode) => window.RAFFI_WORLD.setCameraMode(mode), mode)
      const frame = await page.evaluate(() => window.__MINIMAP_STATE__.frame + 3)
      await page.waitForFunction((target) => window.__MINIMAP_STATE__.frame >= target, frame, { timeout: 60_000 })
      const sample = await page.evaluate(async () => {
        const { cam } = await import("/world/engine/camera.js")
        const { state, data } = await import("/world/engine/state.js")
        const { mapViewAngle, mapPlaces, visibleMapPlaces } = await import("/world/game/minimap-details.js")
        cam.camera.updateMatrixWorld(true)
        const e = cam.camera.matrixWorld.elements
        const length = Math.hypot(e[8], e[10])
        const angle = mapViewAngle(state.camera.yaw)
        const dot = (Math.cos(angle) * -e[8]) / length + (Math.sin(angle) * -e[10]) / length
        const radius = 256 * 0.455
        const places = visibleMapPlaces(mapPlaces(data.world), {
          x: state.player.x,
          z: state.player.z,
          scale: radius / 115,
          radius,
          waypoint: state.navigation.waypoint,
        })
        return { dot, places: places.map((place) => place.label), ...window.RAFFI_WORLD.stats() }
      })
      samples.push({ name, mode, ...sample })
      assert.ok(sample.dot > 0.999, `${name}/${mode}: view sector does not match camera`)
      assert.ok(sample.places.length > 0, `${name}/${mode}: no landmarks at the garage approach`)
      // WORLD-BIBLE section 5 explicitly supersedes the old 120 draw / 60k
      // total-triangle kit. Keep the same Medium contract as camera-budget.
      assert.equal(sample.quality, "balanced", `${name}/${mode}: budget must measure Medium`)
      assert.ok(sample.drawCalls < 250 && sample.visibleTriangles < 150_000,
        `${name}/${mode}: Medium budget exceeded (${sample.drawCalls} draws, ${sample.visibleTriangles} visible triangles)`)
    }
    // A wall right behind the player pulls the chase lens in close. The view
    // must not turn as it closes in, or the sector and the screen disagree
    // (and the stick stops meaning what the screen shows).
    await page.evaluate(() => {
      window.RAFFI_WORLD.teleport(-432, -101)
      window.__MINIMAP_STATE__.player.yaw = 0
      window.RAFFI_WORLD.setCameraMode("classic")
      window.RAFFI_WORLD.setCameraMode("chase")
    })
    const walledFrame = await page.evaluate(() => window.__MINIMAP_STATE__.frame + 6)
    await page.waitForFunction((target) => window.__MINIMAP_STATE__.frame >= target, walledFrame, { timeout: 60_000 })
    const walled = await page.evaluate(async () => {
      const { cam } = await import("/world/engine/camera.js")
      const { state } = await import("/world/engine/state.js")
      const { mapViewAngle } = await import("/world/game/minimap-details.js")
      cam.camera.updateMatrixWorld(true)
      const e = cam.camera.matrixWorld.elements
      const length = Math.hypot(e[8], e[10])
      const angle = mapViewAngle(state.camera.yaw)
      return { dot: (Math.cos(angle) * -e[8]) / length + (Math.sin(angle) * -e[10]) / length, boom: cam.boomDistance / cam.chaseDistance, ...window.RAFFI_WORLD.stats() }
    })
    samples.push({ name, mode: "chase-walled", ...walled })
    assert.ok(walled.boom < 0.5, `${name}: expected a wall behind the player at the garage (boom ${walled.boom.toFixed(2)})`)
    assert.ok(walled.dot > 0.999, `${name}/chase: a wall behind the player turned the view (dot ${walled.dot.toFixed(4)})`)
    await page.evaluate(() => window.RAFFI_WORLD.teleport(-438, -101))
    // The Medium budget is measured. The rest of the run returns to the tier it
    // started in, so the waypoint redraw below does not wait on Medium frames.
    await page.evaluate((quality) => window.RAFFI_WORLD.setQuality(quality), functionalQuality)
    await page.evaluate(() => window.RAFFI_WORLD.setCameraMode("classic"))
    await page.addStyleTag({ content: "#debug { display: none !important; }" })
    await page.bringToFront()
    // Match the measured modes: wait for rendered frames after restoring the
    // camera instead of assuming a CPU-rendered CI frame fits within 500ms.
    const captureFrame = await page.evaluate(() => window.__MINIMAP_STATE__.frame + 3)
    await page.waitForFunction(
      (target) => window.__MINIMAP_STATE__.frame >= target && window.RAFFI_WORLD.getCameraMode().id === "classic",
      captureFrame,
      { timeout: 60_000 },
    )
    // Hold that frame for the evidence captures, the way the desktop pauses a
    // background World. While a CPU renderer keeps drawing, Chromium's capture
    // waits behind the queued frames and element stability checks starve.
    const setWorldActive = (active) =>
      page.evaluate((active) => window.postMessage({ type: "raffi-world:activity", active }, location.origin), active)
    await setWorldActive(false)
    await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 })
    const map = await page.locator("#minimap").boundingBox()
    assert.ok(map, `${name}: minimap is not on screen`)
    await page.screenshot({ path: `${out}/${name}-map.png`, clip: map, timeout: 60_000 })
    await setWorldActive(true)
    await page.evaluate(async () => {
      const { setWaypoint } = await import("/world/game/hud.js")
      setWaypoint(null)
    })
    // Clearing navigation updates the accessible map on its next three-frame
    // redraw. Slow software-rendered CI may not complete that redraw in 150ms.
    await page.waitForFunction(
      () => /Free roam\. Nearby:/.test(document.querySelector("#minimap")?.getAttribute("aria-label") || ""),
      null,
      { timeout: 60_000 },
    )
    assert.match(await page.locator("#minimap").getAttribute("aria-label"), /Free roam\. Nearby:/)
    await context.close()
  }
  assert.deepEqual(errors, [])
  await fs.writeFile(`${out}/results.json`, JSON.stringify(samples, null, 2))
  console.log(
    JSON.stringify({
      passed: samples.length,
      maxDraws: Math.max(...samples.map((s) => s.drawCalls)),
      maxTriangles: Math.max(...samples.map((s) => s.triangles)),
      errors,
      out,
    }),
  )
} catch (error) {
  await fs.writeFile(`${out}/failure.json`, JSON.stringify({ error: error.stack, samples, errors }, null, 2))
  throw error
} finally {
  await browser.close()
}
