// The eight jobs, played the way the screen asks for them.
import { createRequire } from 'node:module'
import { run, walk, drive, E, read, wait, shot, say, where, inside, live, hold } from './city.mjs'
import { playDig } from '../public/world/tools/play-dig.mjs'
import { playRelay } from '../public/world/tools/play-relay.mjs'

const spec = (c, id) => run(c, (id) => __M.data.missions.missions.find((m) => m.id === id), id)
const snap = (c) => run(c, () => __bot.snap())
export const settle = async (c) => { await run(c, () => { __bot.frame(20); __bot.read(); __bot.frame(40); __bot.read() }) }
async function mount(c, s) {
  const { x, z } = s.startVehicle.at
  await walk(c, [[x - 1.9, z]], { near: 0.9, max: 1500 }, 'to-car')
  const got = await run(c, () => __bot.board()); say(c, 'boarded', got); return got
}
const TURNS = {
  'deal-clock': [[98, -256], [218, -286], [220, -300], [220, -306], [220, -380], [60, -380], [-100, -380], [-100, -244], [-100, -120], [-40, -120]],
  'yard-run': [[380, 68], [380, 120], [442, 116], [548, 146], [558, 142], [560, 140], [610, 260], [540, 300], [470, 330], [444, 300], [380, 300], [380, 220], [450, 138], [484, 88], [520, 40]],
  escort: [[543, 17], [525, 20], [-400, 20], [-400, -190], [-450, -190]],
  blackout: [[-355, -380], [-260, -380], [-260, 268], [-260, 300], [220, 300], [540, 300], [540, 244], [569, 170], [560, 140], [540, 110], [540, 20], [220, 20], [220, -300], [220, -380], [-410, -380], [-420, -396], [-410, -380], [-106, -380], [-100, -374], [-100, 96], [-94, 102], [-60, 104]],
}
/** The part of a known route from the car to a stop. */
function legTo(turns, from, stop) {
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]); let end = 0
  turns.forEach((p, i) => { if (d(p, stop) < d(turns[end], stop)) end = i })
  return { turns: turns.slice(from, end + 1), next: end + 1 }
}

export const jobs = {
  async 'deal-clock'(c, s) {
    await mount(c, s)
    let from = 0
    for (const [i, p] of s.objectives.find((o) => o.kind === 'goto-vehicle').points.entries()) {
      const leg = legTo(TURNS['deal-clock'], from, [p.x, p.z]); from = leg.next
      const name = p.label.toLowerCase().replace(/\W+/g, '-'), soft = c.rushed ? 11 : 5, route = [...leg.turns, [p.x, p.z]]
      const seen = await drive(c, route, { near: 5, limit: 21, soft, until: [['wave'], ['stop', i], ['over']] }, 'deal')
      const saw = await where(c); if (seen === 'met') await shot(c, name + '-wave', { frames: 1 })
      const r = await drive(c, seen === 'met' ? [[p.x, p.z]] : route, { near: 5, limit: 21, soft, until: [['stop', i], ['over']] }, 'deal')
      say(c, 'lobby', p.label, r, await where(c), 'hand up from', saw.x + ',' + saw.z)
      await run(c, () => { for (let k = 0; k < 90 && !__bot.when.air(); k++) __bot.frame(); __bot.frame(5) }); await shot(c, name + '-air', { frames: 1 })
      await run(c, () => { for (let k = 0; k < 120 && !__bot.when.landed(); k++) __bot.frame(); __bot.frame(8) }); await shot(c, name + '-landed', { frames: 1 })
      ;(c.v.report.handoffs ||= []).push({ at: p.label, handUp: [saw.x, saw.z, saw.t], ...(await run(c, () => ({ ...RAFFI_WORLD.handoffsSnapshot(), mph: __bot.where().mph, said: __bot.text('subtitle-text') }))) })
      if (!(await snap(c)).active && i < 3) break
    }
    await settle(c)
  },
  async 'crate-dig'(c) {
    const { page } = c.v
    async function stop(type, name) {
      say(c, 'at', name, await where(c)); await shot(c, 'dig-' + name + '-ask'); await E(c)
      const from = Date.now()
      const said = await live(c, async () => {
        const { said, take } = await playDig(inside(c), type)
        await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.PLAY_OUT || '/tmp/play'}/${c.v.report.name}-${String(c.n++).padStart(3, '0')}-dig-${name}-won.jpg`, type: 'jpeg', quality: 80 })
        await take(); return said
      })
      await run(c, () => { __bot.frame(20); __bot.read(); __bot.frame(60) })
      say(c, type, 'took', ((Date.now() - from) / 1000).toFixed(0) + 's', said, (await snap(c)).collected)
    }
    await walk(c, [[-60, 114.6]], { near: 0.8 }); say(c, 'shop door', await where(c)); await E(c); await shot(c, 'b-side-inside')
    await walk(c, [[0, 2], [0, -4], [-3.7, -4.3]], { near: 0.7 }); await stop('takes', 'bea')
    await walk(c, [[0, -4], [1.7, -6.8]], { near: 0.7 }); say(c, 'back door', await where(c)); await E(c); await run(c, () => __bot.frame(40)); await shot(c, 'yard')
    await walk(c, [[-59.6, 143]], { near: 0.8 }); await stop('echo', 'otis')
    await walk(c, [[-100, 143], [-100, 111], [-79, 110.9]], { near: 0.8 }); await stop('chain', 'lorna')
    await walk(c, [[-55.9, 111]], { near: 0.9 }); say(c, 'scooter', (await where(c)).prompt, await run(c, () => __bot.board()))
    for (const [type, name, park, stand, via] of [
      ['reply', 'lonnie', [146, 206.5], [144, 204], [[-40, 112], [-34, 110], [-24, 103], [54, 102], [60, 108], [60, 150], [68, 164], [114, 206]]],
      ['tuner', 'winston', [172, -121], [170, -125.8], [[197, 209], [214, 206], [220, 196], [220, -112], [212, -120]]],
      ['trace', 'tasha', [-244, 184], [-248, 190.2], [[66, -120], [60, -114], [60, 96], [54, 102], [-94, 102], [-100, 108], [-100, 154], [-106, 160], [-240, 160], [-248, 168]]]]) {
      say(c, 'ride to', name, await drive(c, [...via, park], { near: 4, limit: 19, stop: true, until: [['over']] }, 'ride'), await where(c))
      if (!(await snap(c)).active) throw new Error('the job ended on the way to ' + name)
      const parked = await run(c, () => { const v = __M.player.vehicle, p = v && [v.x, v.z]; __bot.leave(); return p })
      await walk(c, [stand], { near: 0.9 }); await stop(type, name)
      if (parked) { await walk(c, [parked], { near: 0.9, max: 1500, until: [['prompt', '^ENTER (?!B-SIDE)|^DRIVE|^GET IN']] }); await run(c, () => __bot.board()) }
    }
    say(c, 'home', await drive(c, [[-236, 184], [-232, 168], [-224, 160], [-106, 160], [-100, 154], [-100, 108], [-94, 102], [-60, 104]], { near: 4, limit: 19, stop: true, until: [['over']] }, 'ride-home'))
    await run(c, () => __bot.leave()); await walk(c, [[-60, 112], [-60, 114.6]], { near: 0.7 }); await E(c)
    await walk(c, [[0, 2], [0, -4], [-3.7, -4.3]], { near: 0.7 }); await stop('mix', 'mix')
    await run(c, () => { __bot.read(); __bot.frame(120) }); await shot(c, 'dig-slip')
    await run(c, () => { __bot.click('#job-slip button'); __bot.frame(30) })
    // Out by the front door.
    await walk(c, [[0, -4], [0, 2], [0, 6]], { near: 0.6, max: 700, until: [['prompt', 'exit|leave|street|out']] }); say(c, 'leaving the shop', await where(c)); await E(c); say(c, 'out', await where(c))
  },
  async 'set-time'(c) {
    await shot(c, 'decks')
    const res = await live(c, async () => {
      await c.v.press(c.frame.locator('#st-start'))
      const played = run(c, async () => {
        const [mod, song] = await Promise.all([import('/world/game/set-time.js'), import('/world/game/set-time-song.js')])
        const codes = ['KeyA', 'KeyS', 'KeyD']; let hits = 0, seed = 7
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
        const chart = song.songChart(), notes = (chart.notes || chart).map((n) => ({ ...n, at: n.beat + (rnd() + rnd() + rnd() - 1.5) * 0.09, skip: rnd() < 0.04 }))
        const end = Date.now() + 130_000
        while (Date.now() < end) {
          const s = mod.setTimeSnapshot(); if (!s.open || s.phase === 'done' || s.summary) break
          for (const n of notes) if (!n.hit && !n.skip && s.phase === 'playing' && s.beat >= n.at && s.beat < n.at + 0.5) { n.hit = true; hits++; for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: codes[n.lane], key: codes[n.lane].slice(3).toLowerCase(), bubbles: true })) }
          await new Promise((r) => setTimeout(r, 5))
        }
        const s = mod.setTimeSnapshot()
        return { hits, notes: notes.length, perfect: s.perfect, good: s.good, miss: s.miss, crowd: s.crowd, status: s.status, summary: s.summary }
      })
      for (const [i, ms] of [12_000, 18_000].entries()) { await c.page.waitForTimeout(ms); await c.v.shot('set-' + i) }
      return played
    })
    say(c, 'set', res); c.v.report.set = res
    await c.v.shot('set-over')
    await live(c, () => c.v.press(c.frame.locator('#st-continue')).catch((e) => say(c, 'no continue button', e.message.slice(0, 120))))
    await settle(c)
  },
  async 'cold-boot'(c) {
    await shot(c, 'vault')
    say(c, 'floor', await walk(c, [[0, 32], [0, 28], [-4, 28], [-4, 20], [4, 20], [4, 8], [0, 8], [0, -3]], { near: 0.35, run: false, until: [['station']] }, 'floor'))
    await shot(c, 'patch')
    await run(c, () => { for (let i = 0; i < 40 && document.querySelector('#relay-send')?.disabled; i++) { __bot.click('#relay-hint'); __bot.click('#patch-board .hinted') } __bot.frame(4) }); await shot(c, 'patched')
    await run(c, () => { __bot.click('#relay-send'); __bot.frame(20); __bot.read(); __bot.frame(40); __bot.read() })
  },
  async shootout(c) {
    await run(c, () => __bot.frame(30)); await shot(c, 'spot')
    for (let i = 0; i < 6; i++) {
      const going = await run(c, () => { if (__bot.snap().active !== 'shootout') return false; for (let k = 0; k < 600 && document.querySelector('#shootout-view')?.dataset.phase !== 'aim'; k++) __bot.frame(); return true })
      if (!going) break
      await run(c, () => { const d = __bot.snap().shootout?.dive || 1; __bot.click('#shot-' + (d < 0 ? 'right' : 'left')); __bot.frame(24) }); await shot(c, 'kick-' + i, { frames: 1 }); await run(c, () => __bot.frame(80))
    }
    await settle(c)
  },
  async 'yard-run'(c, s) {
    await mount(c, s)
    let from = 0
    for (const [i, p] of s.objectives.find((o) => o.kind === 'goto-vehicle').points.entries()) {
      const leg = legTo(TURNS['yard-run'], from, [p.x, p.z]); from = leg.next
      say(c, 'yard stop', i, await drive(c, [...leg.turns, [p.x, p.z]], { near: 6, limit: 23, until: [['station'], ['stop', i], ['over']] }, 'yard'), await where(c))
      if (i === 0) { await shot(c, 'crane'); await run(c, () => { for (let k = 0; k < 3600 && document.querySelector('#yard-load'); k++) { if (document.querySelector('#yard-drop[data-ready="yes"]')) __bot.click('#yard-drop'); __bot.frame() } }); await shot(c, 'loaded') }
    }
    await settle(c)
  },
  async escort(c, s) {
    await mount(c, s); await run(c, () => __bot.frame(60)); await shot(c, 'boarded')
    // Answers the engineer: turns the dial until the station they asked for is on.
    await run(c, () => { let rest = 0; window.__asked = []; __bot.watch(() => {
      if (rest-- > 0) return
      const cue = document.querySelector('#courier[data-request] span')?.textContent?.match(/^Play (\w+)/)?.[1]
      if (!cue) return
      if (__asked.at(-1) !== cue) __asked.push(cue)
      const { radio } = __M.state, on = radio.on && __M.data.radio.stations[radio.stationIndex]?.id
      if (on === cue) return
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyR', key: 'r', bubbles: true }))
      rest = 25
    }) })
    say(c, 'slow jam', await drive(c, TURNS.escort, { near: 6, limit: 19, stop: true, until: [['over']] }, 'jam'), await where(c), await run(c, () => { __bot.watch(null); return window.__asked }))
    await settle(c)
  },
  async blackout(c, s) {
    await run(c, () => __bot.frame(60)); await shot(c, 'dark'); await mount(c, s)
    let from = 0
    // Any order. The Bowl goes first: its handles hold still for the first relay of the night.
    const all = s.objectives.find((o) => o.kind === 'goto').points, order = ['bowl', 'strip', 'yards', 'downtown'], stops = [...order.map((id) => all.find((p) => p.relay === id)), ...all.filter((p) => !order.includes(p.relay))].filter(Boolean)
    for (const [i, p] of stops.entries()) {
      const last = i === stops.length - 1, goal = last ? [-60, 104] : [p.x, p.z]
      const leg = legTo(TURNS.blackout.slice(from), 0, goal), turns = leg.turns; from += leg.next
      const r = await drive(c, [...turns, goal], { near: last ? 4 : 6, limit: 21, soft: last ? 0 : 5.5, quiet: last ? 0 : 33, stop: last, until: last ? [['over']] : [['station'], ['over']] }, 'dark')
      say(c, 'relay', p.relay || 'bedford', r, await where(c))
      if (!(await snap(c)).active) break
      if (!last) {
        const open = () => run(c, () => __M.missions.stationOpen()), brake = () => run(c, () => { __bot.set(['KeyS']); __bot.frame(30); __bot.set([]); __bot.frame(30) })
        for (let k = 0; k < 4 && !(await open()); k++) await brake()
        // "Lose the patrol. Too close to work." So lead them off down the street and come back quietly.
        const away = [TURNS.blackout[from], TURNS.blackout[from + 1]].filter(Boolean), lap = [...away, ...away.slice(0, -1).reverse(), goal]
        for (let n = 0; n < 4 && !(await open()) && (await snap(c)).active; n++) {
          await shot(c, 'patrol-' + p.relay); const out = await drive(c, lap, { near: 6, limit: 26, soft: 5.5, quiet: 33, until: [['station'], ['over']] }, 'shake')
          say(c, 'led the patrol round', n + 1, out, await where(c)); for (let k = 0; k < 4 && !(await open()); k++) await brake()
        }
        await shot(c, 'relay-' + p.relay)
        await live(c, async () => { await playRelay(inside(c), p.station, i, false); await c.page.waitForTimeout(400); await c.v.shot('wave-' + p.relay) })
        await run(c, () => { for (let k = 0; k < 900 && document.querySelector('#blackout-wave'); k++) __bot.frame(); __bot.frame(30) })
      } else {
        await run(c, () => __bot.leave()); say(c, 'to the decks', await walk(c, [[-60, 106], [-60, 111.6]], { near: 0.8, until: [['over']] }), await where(c)); await run(c, () => { __bot.frame(10); __bot.read() })
        await shot(c, 'block-party'); await E(c)
        await jobs['set-time'](c)
        await wait(c, 6); await shot(c, 'end-card')
        c.v.report.end = await run(c, () => ({ card: document.querySelector('#end-card')?.innerText?.slice(0, 900), slip: document.querySelector('#job-slip')?.innerText?.slice(0, 500) }))
        say(c, 'end', c.v.report.end)
      }
    }
    await settle(c)
  },
}

/** The pixel hunt before Crate Dig, walked by holding the arrow keys down the shop's aisles. */
export async function pixelHunt(c) {
  const { page, shot: pic } = c.v
  const { QUEST_ENTITIES, canWalkCrateQuest } = createRequire(import.meta.url)('../.test-build/lib/crate-quest-engine.js')
  const quest = page.getByRole('region', { name: 'Crate Quest — record shop mission', exact: true })
  const canvas = quest.locator("canvas[aria-label^='Crate Quest']")
  await quest.waitFor(); await page.waitForTimeout(1200); await pic('hunt-intro')
  await quest.getByRole('button', { name: 'Start digging', exact: true }).click(); await page.waitForTimeout(400)
  const el = await canvas.elementHandle(), at = () => canvas.evaluate((e) => ({ x: +e.dataset.x, y: +e.dataset.y }))
  function route(start, target) {
    const queue = [{ x: Math.floor(start.x) + 0.5, y: Math.floor(start.y) + 0.5, path: [] }], seen = new Set()
    for (const { x, y, path } of queue) {
      const key = x + ',' + y; if (seen.has(key)) continue; seen.add(key)
      if (Math.hypot(x - target.x, y - target.y) <= 1) return path
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!canWalkCrateQuest(x + dx, y + dy)) continue; const axis = dx ? 'x' : 'y', next = path.at(-1)?.axis === axis ? path.slice(0, -1) : path; queue.push({ x: x + dx, y: y + dy, path: [...next, { axis, to: dx ? x + dx : y + dy }] }) }
    }
    throw new Error('no way to ' + target.label)
  }
  const dialogue = quest.getByRole('region', { name: 'Collector dialogue', exact: true }), t0 = Date.now()
  for (const id of ['warmup-bin', 'peak-bin', 'milo', 'yard-bin', 'mara']) {
    const target = QUEST_ENTITIES.find((e) => e.id === id); await canvas.focus()
    for (const { axis, to } of route(await at(), target)) for (let n = 0; n < 4; n++) {
      const d = to - (await at())[axis]; if (Math.abs(d) <= 0.18) break
      const key = axis === 'x' ? (d > 0 ? 'ArrowRight' : 'ArrowLeft') : d > 0 ? 'ArrowDown' : 'ArrowUp'
      await page.keyboard.down(key); try { await page.waitForFunction(({ el, axis, to, sign }) => sign * (to - Number(el.dataset[axis])) < 0.11, { el, axis, to, sign: Math.sign(d) }, { timeout: 15_000 }) } finally { await page.keyboard.up(key) }
    }
    await page.keyboard.press('e'); await page.waitForTimeout(700); await pic('hunt-' + id)
    if (id === 'mara') break
    await dialogue.waitFor(); await canvas.focus(); await page.keyboard.press('e'); await dialogue.waitFor({ state: 'detached' })
  }
  await quest.getByRole('region', { name: 'Set complete', exact: true }).waitFor(); await pic('hunt-done')
  say(c, 'pixel hunt', ((Date.now() - t0) / 1000).toFixed(0) + 's')
  await quest.getByRole('button', { name: 'Return to Raffi World', exact: true }).click(); await quest.waitFor({ state: 'detached' })
}
/** The hunt's canvas doesn't say where you are, so read it off the drawing, as the repo's own check does. */
export const watchHunt = (page) => page.addInitScript(() => {
  if (window !== window.top) return
  const draw = CanvasRenderingContext2D.prototype.fillRect
  CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) { if (this.fillStyle === '#cf875f' && w === 12 && h === 12) { this.canvas.dataset.x = String((x + 6) / 24); this.canvas.dataset.y = String((y + 9) / 24) } return draw.call(this, x, y, w, h) }
})

/** Goes to the marker, takes the job, plays it, and says how it went. */
export async function play(c, id, { arrive = 'pin' } = {}) {
  const s = await spec(c, id), t0 = await run(c, () => __M.state.time), was = await run(c, () => ({ ...__bot.m, lines: 0 }))
  if (arrive === 'pin') await toMarker(c, s)
  await shot(c, id + '-marker'); say(c, 'marker', id, await where(c)); await E(c)
  if (id === 'crate-dig' && await c.v.page.getByRole('region', { name: 'Crate Quest — record shop mission' }).count()) { await release_and_hunt(c) }
  for (let k = 0; k < 6 && !(await snap(c)).active; k++) {
    const said = await run(c, () => { __bot.frame(30); const t = document.getElementById('subtitle-text')?.textContent; __bot.read(); __bot.frame(20); return t })
    const { prompt } = await where(c); say(c, 'not started yet', prompt, said); if (prompt) await E(c)
  }
  const briefing = await run(c, () => ({ status: __bot.snap().status, active: __bot.snap().active, words: document.getElementById('subtitle-text')?.textContent }))
  await shot(c, id + '-briefing'); await run(c, () => { __bot.read(); __bot.frame(10) })
  const started = await run(c, () => ({ t: __M.state.time, active: __bot.snap().active, status: __bot.snap().status }))
  say(c, 'started', id, started, briefing)
  let error = null
  try { await jobs[id](c, s) } catch (e) { error = e.message.split('\n').slice(0, 3).join(' | ').slice(0, 400); say(c, 'BROKE', id, error); await hold(c).catch(() => {}); await shot(c, id + '-BROKE').catch(() => {}) }
  await run(c, () => { __bot.watch(null); __bot.set([]) })
  const end = await run(c, () => ({ t: __M.state.time, done: __bot.snap().completed, status: __bot.snap().status, offered: __bot.snap().offered, m: { ...__bot.m, lines: __bot.m.lines.slice(-8) }, slip: document.querySelector('#job-slip')?.innerText?.slice(0, 400) || null }))
  await shot(c, id + '-after')
  const result = { id, passed: end.done.includes(id), error, travel: +(started.t - t0).toFixed(0), seconds: +(end.t - started.t).toFixed(0), drove: Math.round(end.m.drive - was.drive), walked: Math.round(end.m.walk - was.walk), stuck: end.m.stuck - was.stuck, knocks: end.m.hits - was.hits, heat: end.m.heat, slip: end.slip, lines: end.m.lines }
  ;(c.v.report.jobs ||= []).push(result); say(c, 'JOB', result)
  await run(c, () => { __bot.click('#job-slip button'); __bot.frame(20); __bot.read() })
  return result
}
async function release_and_hunt(c) {
  const { release } = await import('./city.mjs'); await release(c); try { await pixelHunt(c) } finally { await c.iframe.focus(); await hold(c) }
}
/** The way a person gets across town: the gold line, in whatever they have parked. */
export async function toMarker(c, s) {
  await run(c, () => { __bot.read(); __bot.frame(30) })
  const far = await run(c, (m) => __bot.dist(__M.state.player, m), s.marker)
  if (far > 60) {
    if (!(await run(c, () => !!__M.player.vehicle))) say(c, 'on foot to the next job', Math.round(far) + 'm')
    else { say(c, 'driving', Math.round(far) + 'm', await drive(c, 'pin', { near: 9, limit: 19, stop: true }, 'across-town'), await where(c)) }
  }
  await run(c, () => { __bot.leave() })
  say(c, 'on foot', await walk(c, 'pin', { near: 1.4, max: 14000 }, 'walk-over'), await where(c))
}
