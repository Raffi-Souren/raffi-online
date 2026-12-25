// Opens Raffi World inside the real site and plays it with keys. The city runs on a
// stepped 60 Hz clock, so a machine without a graphics card plays at the right speed,
// and only draws when a picture is taken. No teleports, no saved progress, unless a
// part says so and logs it.
import fs from 'node:fs/promises'
import { base, out } from './lib.mjs'
const botSource = await fs.readFile(new URL('./bot.js', import.meta.url), 'utf8')

const lockstep = () => {
  // The game's frame keeps the window it was born with, so the clock has to be in place
  // before the frame has an address.
  if (window.top === window || window.__pilot) return
  const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window)
  let clock = now(), queue = [], id = 1, ahead = 0
  const P = window.__pilot = { live: true, drawing: true, frames: 0 }
  performance.now = () => P.live ? now() + ahead : clock
  window.requestAnimationFrame = (cb) => { if (P.live) return raf((t) => cb(t + ahead)); queue.push(cb); return id++ }
  P.hold = () => { clock = now() + ahead; P.live = false }
  P.release = () => { ahead = Math.max(ahead, clock - now()); P.live = true; const waiting = queue; queue = []; for (const cb of waiting) raf((t) => cb(t + ahead)) }
  P.waiting = () => queue.length
  P.advance = (n) => { for (let i = 0; i < n; i++) { clock += 1000 / 60; const due = queue; queue = []; for (const cb of due) cb(clock); P.frames++ } }
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear', 'blitFramebuffer']) {
    const real = WebGL2RenderingContext.prototype[name]
    WebGL2RenderingContext.prototype[name] = function (...a) { if (P.drawing) return real.apply(this, a) }
  }
}

export async function openCity(v, { hour = null, tier = 'medium', storage = null, every = 0, start = true, params = {} } = {}) {
  const { page, press } = v
  await page.addInitScript(lockstep)
  if (storage) await page.addInitScript((s) => { for (const [k, val] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, val) }, storage)
  const url = new URL(base + '/')
  for (const [k, val] of Object.entries({ app: 'world', debug: '1', seed: 'FIXED', tier, ...(hour === null ? {} : { hour }), ...params })) url.searchParams.set(k, val)
  const t0 = Date.now()
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  const iframe = page.locator('iframe[title="RAFFI WORLD"]')
  await iframe.waitFor({ timeout: 90_000 })
  const frame = await (await iframe.elementHandle()).contentFrame()
  await frame.locator('#boot-start').waitFor({ state: 'visible', timeout: 180_000 })
  const boot = Date.now() - t0
  const c = { v, page, frame, iframe, boot, lapse: 0, every, n: 0, film: [], started: Date.now() }
  await v.shot('title')
  if (start) await c_start(c, press)
  return c
}
async function c_start(c, press) {
  const { frame, iframe } = c
  await press(frame.locator('#boot-start'))
  await frame.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0, null, { timeout: 120_000 })
  await attach(c)
  await iframe.focus()
}
export async function attach(c) {
  const { frame } = c
  await frame.evaluate(async () => {
    const [state, player, camera, missions, dialogue] = await Promise.all(['engine/state.js', 'game/player.js', 'engine/camera.js', 'game/missions.js', 'game/dialogue.js'].map((p) => import('/world/' + p)))
    window.__M = { state: state.state, data: state.data, player: player.player, basis: camera.movementBasis, missions, dialogue }
  })
  if (!(await frame.evaluate(() => !!window.__pilot))) throw new Error('the stepped clock never loaded')
  await frame.addScriptTag({ content: botSource })
  await frame.addStyleTag({ content: '#debug{display:none!important}' })
  await hold(c)
}
export const run = (c, fn, arg) => c.frame.evaluate(fn, arg)
export async function hold(c) {
  await run(c, () => { window.__pilot.hold(); window.__pilot.drawing = false })
  for (let i = 0; i < 900 && !(await run(c, () => window.__pilot.waiting())); i++) await c.page.waitForTimeout(100)
}
export const release = (c) => run(c, () => { window.__pilot.drawing = true; window.__pilot.release() })
export const where = (c) => run(c, () => __bot.where())
export const say = (c, ...a) => console.log(((Date.now() - c.started) / 1000).toFixed(0).padStart(5) + 's', c.v.report.name, ...a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)))
/** Any pixel of the raw scene that is not a number: where it is, what it is on, and whether it lasts. */
async function broken(c, tag, path) {
  const look = () => run(c, async () => {
    const [{ gfx }, { cam }, THREE] = await Promise.all([import('/world/engine/render.js'), import('/world/engine/camera.js'), import('three')])
    const { rt, renderer, scene } = gfx, w = rt.width, h = rt.height
    if (rt.texture.type !== THREE.HalfFloatType) return null
    const px = new Uint16Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px)
    const spots = []; let n = 0, below = 0
    for (let i = 0; i < px.length; i++) { if ((i & 3) === 3) continue; const v = px[i]; if ((v & 0x7c00) === 0x7c00) { n++; const p = i >> 2; if (spots.at(-1)?.p !== p && spots.length < 12) spots.push({ p, x: p % w, y: (p / w) | 0, kind: v & 0x3ff ? 'nan' : v & 0x8000 ? '-inf' : 'inf' }) } else if (v & 0x8000 && v !== 0x8000) below++ }
    if (!n) return { n, below, w, h }
    const ray = new THREE.Raycaster(); ray.camera = cam.camera; for (const layer of [0, 1, 2, 3]) ray.layers.enable(layer)
    for (const s of spots.slice(0, 5)) {
      ray.setFromCamera(new THREE.Vector2((s.x + 0.5) / w * 2 - 1, (s.y + 0.5) / h * 2 - 1), cam.camera)
      let hits = []; try { hits = ray.intersectObject(scene, true) } catch (e) { s.ray = e.message.slice(0, 80) }
      s.on = hits.slice(0, 3).map((hit) => { const names = []; for (let o = hit.object; o && names.length < 4; o = o.parent) if (o.name) names.push(o.name); const m = [hit.object.material].flat()[hit.face?.materialIndex || 0] || hit.object.material; const N = hit.face && hit.face.normal.clone().transformDirection(hit.object.matrixWorld); return { d: +hit.distance.toFixed(2), at: hit.point.toArray().map((v) => +v.toFixed(2)), of: names.join(' < ') || hit.object.type, material: m?.name || m?.type, bump: !!m?.bumpMap, normal: N?.toArray().map((v) => +v.toFixed(3)), facing: N ? +N.dot(ray.ray.direction).toFixed(4) : null } })
      delete s.p
    }
    return { n, below, w, h, spots, drew: rt.samples }
  }).catch((e) => ({ error: e.message.slice(0, 160) }))
  const first = await look(); if (!first) return
  const tally = (c.v.report.pixels ||= { pictures: 0, negative: 0, broken: [] }); tally.pictures++; if (first.below) tally.negative++
  if (first.error) { tally.error = first.error; return }
  if (!first.n) return
  await run(c, () => __bot.frame(3)); const later = await look()
  const why = later?.n && (c.hunted = (c.hunted || 0) + 1) <= 3 ? await suspects(c) : null
  tally.broken.push({ picture: path.split('/').pop(), ...first, later: { n: later?.n, spots: later?.spots?.slice(0, 2) }, why })
  say(c, 'BROKEN PIXELS', tag, first.n, first.spots?.slice(0, 2), 'three frames on', later?.n, 'WHY', why)
}
/** Draws the same frozen moment again and again with one thing taken away each time. */
const suspects = (c) => run(c, async () => {
  const [{ gfx, renderFrame }, { cam }, THREE] = await Promise.all([import('/world/engine/render.js'), import('/world/engine/camera.js'), import('three')])
  const { renderer, scene } = gfx
  const count = () => { renderFrame(cam.camera); const { rt } = gfx, w = rt.width, h = rt.height, px = new Uint16Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); let n = 0; for (let i = 0; i < px.length; i++) if ((i & 3) !== 3 && (px[i] & 0x7c00) === 0x7c00) n++; return n }
  const mats = new Set(); scene.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m) mats.add(m) })
  const each = (key, value) => { const had = []; for (const m of mats) if (m[key]) { had.push([m, m[key]]); m[key] = value; m.needsUpdate = true } return () => { for (const [m, v] of had) { m[key] = v; m.needsUpdate = true } } }
  const set = (o, key, value) => { const was = o[key]; o[key] = value; return () => { o[key] = was } }
  const lights = []; scene.traverse((o) => { if (o.isLight) lights.push(o) })
  const out = { again: count() }
  if (!out.again) return out
  const tests = {
    'no bump': () => each('bumpMap', null), 'no normal map': () => each('normalMap', null), 'no roughness map': () => each('roughnessMap', null), 'no metal map': () => each('metalnessMap', null), 'no sky reflection': () => set(scene, 'environment', null),
    'no shadows': () => { const back = lights.map((l) => set(l, 'castShadow', false)); return () => back.forEach((f) => f()) },
  }
  for (const [name, off] of Object.entries(tests)) { let back; try { back = off(); out[name] = count() } catch (e) { out[name] = e.message.slice(0, 80) } finally { back?.() } }
  for (const type of new Set(lights.map((l) => l.type))) { const back = lights.filter((l) => l.type === type).map((l) => set(l, 'intensity', 0)); out['no ' + type] = count(); back.forEach((f) => f()) }
  // Which mesh: halve the ones on screen until one is left.
  let group = []; scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) group.push(o) })
  for (let n = 0; n < 11 && group.length > 1; n++) { const half = group.slice(0, group.length >> 1), back = half.map((o) => set(o, 'visible', false)), left = count(); back.forEach((f) => f()); group = left < out.again ? half : group.slice(group.length >> 1) }
  const it = group[0], m = [it?.material].flat()[0]; out.mesh = it && { name: it.name || it.parent?.name, triangles: (it.geometry.index?.count || it.geometry.attributes.position.count) / 3, material: m?.name || m?.type, bump: !!m?.bumpMap }
  count(); return out
}).catch((e) => ({ error: e.message.slice(0, 200) }))
/** A picture of this moment, with what it cost to draw. */
export async function shot(c, tag, { frames = 4 } = {}) {
  await run(c, (n) => { window.__pilot.drawing = true; __bot.frame(n) }, frames)
  const path = `${out}/${c.v.report.name}-${String(c.n++).padStart(3, '0')}-${tag}.jpg`
  await c.page.screenshot({ path, type: 'jpeg', quality: 80, timeout: 180_000 })
  await broken(c, tag, path)
  const cost = await run(c, () => { window.__pilot.drawing = false; const s = __M.state.stats; return { ...__bot.where(), draws: s.drawCalls, tris: s.visibleTriangles ?? s.triangles } })
  c.film.push({ file: path.split('/').pop(), ...cost })
  return cost
}
async function lapse(c, tag) {
  if (!c.every) return
  const t = await run(c, () => __M.state.time)
  if (t - c.lapse < c.every) return
  c.lapse = t
  await shot(c, tag || 'way')
}
/** Walks or drives until it arrives, something happens, or it gives up. */
export async function travel(c, kind, path, opts = {}, tag) {
  await run(c, ([kind, path, opts]) => __bot.begin(kind, path, opts), [kind, path, opts])
  for (;;) {
    const r = await run(c, () => __bot.go(180))
    if (r !== 'going') return r
    // Somebody is talking and waiting for you: read it and move on, as anyone would.
    if (await run(c, () => __bot.when.talk())) { await shot(c, 'said'); await read(c) }
    await lapse(c, tag)
  }
}
export const walk = (c, path, opts, tag) => travel(c, 'walk', path === 'pin' ? path : Array.isArray(path[0]) || typeof path[0] === 'object' ? path : [path], opts, tag)
export const drive = (c, path, opts, tag) => travel(c, 'drive', path === 'pin' ? path : Array.isArray(path[0]) || typeof path[0] === 'object' ? path : [path], opts, tag)
export const E = (c) => run(c, () => { __bot.tap('KeyE'); __bot.frame(12); return __bot.where() })
export const read = (c) => run(c, () => __bot.read())
export const wait = async (c, seconds, tag) => { for (let n = Math.round(seconds * 60); n > 0; n -= 180) { await run(c, (n) => __bot.frame(n), Math.min(180, n)); await lapse(c, tag) } }
/** Playwright's page as the game's own helpers expect it, but looking inside the site. */
export const inside = (c) => ({
  locator: (s) => c.frame.locator(s), evaluate: (f, a) => c.frame.evaluate(f, a), waitForSelector: (s, o) => c.frame.waitForSelector(s, o),
  waitForFunction: (f, a, o) => c.frame.waitForFunction(f, a, o), textContent: (s, o) => c.frame.textContent(s, o), waitForTimeout: (t) => c.page.waitForTimeout(t),
  keyboard: { press: async (k) => { await c.iframe.focus(); await c.page.keyboard.press(k) } },
})
/** Lets a panel that keeps its own time run in real time, then steps again. */
export async function live(c, fn) { await release(c); try { return await fn() } finally { await hold(c) } }
export async function finish(c) {
  const end = await run(c, () => ({ where: __bot.where(), stats: __bot.stats(), snap: __bot.snap() })).catch((e) => ({ error: e.message }))
  c.v.report.city = { boot: c.boot, wall: Math.round((Date.now() - c.started) / 1000), film: c.film, end }
}
