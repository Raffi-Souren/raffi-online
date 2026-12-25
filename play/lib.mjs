// Temporary: plays the production build the way a visitor does, on GitHub's machines.
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

export const base = (process.env.RAFFI_APP_URL || 'http://127.0.0.1:3100').replace(/\/$/, '')
export const out = process.env.PLAY_OUT || '/tmp/play'
await fs.mkdir(out, { recursive: true })

export const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
export const PHONE_WIDE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }

// The site's SoundCloud player, silent: no plays are added to anybody's tracks.
const soundCloud = `(() => {
  const events = { READY: 'READY', PLAY_PROGRESS: 'PLAY_PROGRESS', PLAY: 'PLAY', FINISH: 'FINISH', ERROR: 'ERROR' }
  function Widget() {
    const on = new Map(), emit = (e, v = {}) => setTimeout(() => on.get(e)?.(v), 0)
    let position = 0, timer = null
    const stop = () => { clearInterval(timer); timer = null }
    return {
      bind(e, f) { on.set(e, f); if (e === events.READY) emit(events.READY) }, unbind(e) { on.delete(e) },
      play() { emit(events.PLAY); timer ||= setInterval(() => { position += 250; on.get(events.PLAY_PROGRESS)?.({ currentPosition: position }) }, 250) },
      pause() { stop() }, seekTo(v) { position = v; emit(events.PLAY_PROGRESS, { currentPosition: v }) }, setVolume() {}, getDuration(f) { f(2400000) },
      load(url, o) { stop(); position = 0; setTimeout(o.callback, 0) }, getCurrentSound(f) { f(null) }, getPosition(f) { f(position) }, isPaused(f) { f(!timer) },
    }
  }
  Widget.Events = events
  window.SC = { Widget }
})()`

export const launch = () => chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
})

/** One visitor: a fresh browser profile, with a log of everything tried. */
export async function visitor(browser, name, options, { storage = {}, init = [] } = {}) {
  const context = await browser.newContext(options)
  await context.route(/w\.soundcloud\.com/, (route) => route.request().url().includes('/player/api.js')
    ? route.fulfill({ contentType: 'application/javascript', body: soundCloud })
    : route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Silent</title>' }))
  if (Object.keys(storage).length) await context.addInitScript((all) => { for (const [k, v] of Object.entries(all)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v) }, storage)
  for (const script of init) await context.addInitScript(script)
  const page = await context.newPage()
  page.setDefaultTimeout(45_000)
  const report = { name, steps: [], problems: [] }
  page.on('pageerror', (e) => report.problems.push('page: ' + e.message.slice(0, 300)))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) report.problems.push('console: ' + m.text().slice(0, 300)) })
  const touch = !!options.hasTouch
  let n = 0
  const v = {
    context, page, report, touch,
    press: (locator, o) => (touch ? locator.tap(o) : locator.click(o)),
    shot: async (tag, o = {}) => { const path = `${out}/${name}-${String(n++).padStart(2, '0')}-${tag}.png`; await page.screenshot({ path, timeout: 120_000, ...o }); return path },
    /** Tries one thing. A failure is written down with a picture and the visit goes on. */
    step: async (label, fn) => {
      const from = Date.now()
      try {
        const detail = await fn()
        report.steps.push({ label, ok: true, ms: Date.now() - from, ...(detail === undefined ? {} : { detail }) })
        console.log(`${name} ok   ${label} ${Date.now() - from}ms ${detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)}`)
        return true
      } catch (e) {
        const why = e.message.split('\n').slice(0, 4).join(' | ').slice(0, 500)
        report.steps.push({ label, ok: false, ms: Date.now() - from, why })
        console.log(`${name} FAIL ${label} ${Date.now() - from}ms ${why}`)
        await v.shot('FAIL-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)).catch(() => {})
        return false
      }
    },
    close: async () => { await fs.writeFile(`${out}/${name}.json`, JSON.stringify(report, null, 1)); await context.close() },
  }
  return v
}

/** React is listening: the taskbar is server-rendered, so a click can land too early. */
export async function hydrated(page) {
  await page.waitForFunction(() => { const b = document.querySelector('[aria-label="Desktop taskbar"] [aria-label="Start menu"]'); return b && Object.keys(b).some((k) => k.startsWith('__reactProps$')) }, null, { polling: 100, timeout: 60_000 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

/** Text that is cut off, controls under other things, controls off the screen, small targets. */
export const layout = (page, root = 'body') => page.evaluate((root) => {
  const scope = document.querySelector(root) || document.body, W = innerWidth, H = innerHeight, bad = []
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
  for (const e of scope.querySelectorAll('button, a[href], input, select, [role=button], [role=tab]')) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect()
    if (s.visibility === 'hidden' || s.display === 'none' || !r.width || !r.height || s.pointerEvents === 'none' || +s.opacity === 0) continue
    if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue
    const x = Math.min(W - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(H - 1, Math.max(0, r.top + r.height / 2)), hit = document.elementFromPoint(x, y)
    if (hit && !e.contains(hit) && !hit.contains(e) && e.closest('dialog,[role=dialog]') === hit.closest('dialog,[role=dialog]')) bad.push(['covered', name(e), name(hit)])
    if (e.scrollWidth > e.clientWidth + 2 && s.overflow !== 'visible' && e.clientWidth) bad.push(['cut off', name(e)])
    if (matchMedia('(pointer: coarse)').matches && (r.height < 40 || r.width < 40) && !e.closest('p, li')) bad.push(['small', name(e), Math.round(r.width) + 'x' + Math.round(r.height)])
  }
  if (document.documentElement.scrollWidth > W + 1) bad.push(['page scrolls sideways', document.documentElement.scrollWidth - W])
  return bad.slice(0, 14)
}, root)
