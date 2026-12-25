// Side missions, reached the way a player reaches them: the phone sets the pin, the gold line does the rest.
// node play/sides.mjs gigs-north | gigs-south | neighbors | races | town | park
import { launch, visitor, DESKTOP } from './lib.mjs'
import { openCity, run, walk, drive, E, read, shot, say, where, wait, finish, live } from './city.mjs'
const part = process.argv[2], hour = { 'gigs-south': '20', races: '17', town: '14' }[part] || '16'
const browser = await launch(), v = await visitor(browser, 'side-' + part, DESKTOP, { storage: { 'raffi:welcome-dismissed': '1' } })
let c
const done = (v.report.side = [])
let left = null // where the car is parked
/** One activity. What breaks is written down and the next one still gets its turn. */
async function act(name, fn) {
  const t = await run(c, () => __M.state.time)
  try { const detail = await fn(); done.push({ name, ok: true, seconds: +((await run(c, () => __M.state.time)) - t).toFixed(0), detail }); say(c, 'DONE', name, detail) }
  catch (e) { const why = e.message.split('\n').slice(0, 3).join(' | ').slice(0, 300); done.push({ name, ok: false, why, at: await where(c) }); say(c, 'FAIL', name, why, await where(c)); await shot(c, 'FAIL-' + name.replace(/\W+/g, '-')) }
}
const need = (ok, why) => { if (!ok) throw new Error(why); return ok }
/** Opens the in-game phone, picks an app and taps a row. */
async function phone(app, row, picture) {
  await run(c, () => { __bot.set([]); __bot.tap('KeyP'); __bot.frame(20) })
  await run(c, (app) => { __bot.click(`[data-phone-app="${app}"]`); __bot.frame(10) }, app)
  if (picture) await shot(c, 'phone-' + app)
  const r = await run(c, (row) => { const b = [...document.querySelectorAll('#phone-panel button')].find((b) => b.textContent.toLowerCase().includes(row.toLowerCase())), text = b?.textContent?.slice(0, 140); const ok = !!b && !b.disabled; if (ok) b.click(); else __bot.click('#phone-close'); __bot.frame(20); return { ok, text } }, row)
  return need(r.ok, `phone ${app}: "${row}" ${r.text ? 'is greyed out: ' + r.text : 'is missing'}`) && r
}
const pin = () => run(c, () => RAFFI_WORLD.getWaypoint())
/** Drives the gold line to the pin, parks, and walks the rest. */
async function go(label, { near = 11, foot = 1.6, until } = {}) {
  need(await pin(), 'no pin for ' + label)
  if (!(await run(c, () => !!__M.player.vehicle))) await takeCar()
  const far = await run(c, () => { const w = RAFFI_WORLD.getWaypoint(); return Math.round(__bot.dist(__M.state.player, w)) }), mine = (await pin()).label
  let r = 'close', stops = []
  // A knock on the way means Heat, and the map sends you to the repaint shop first.
  for (let n = 0; n < 5 && far > 40; n++) {
    r = await drive(c, 'pin', { near, limit: 20, stop: true, max: 30000 }, 'drive'); await wait(c, 2)
    const now = await pin(); if (!now || (now.label === mine && r === 'there' && await run(c, () => __bot.dist(__M.state.player, RAFFI_WORLD.getWaypoint())) < near + 6)) break
    stops.push(now.label + ' ' + r); if (r === 'on foot' && !(await takeCar())) break
  }
  if (stops.length) say(c, 'on the way', stops)
  left = await run(c, () => { const v = __M.player.vehicle, p = v ? [v.x, v.z] : null; __bot.leave(); return p }) || left
  const w = await walk(c, 'pin', { near: foot, max: 14000, until }, 'walk')
  say(c, 'to', label, far + 'm', r, w, await where(c)); return { far, r, w }
}
/** Back to the car where you left it. */
async function takeCar() {
  if (await run(c, () => __bot.board())) return true
  if (!left) return false
  await walk(c, [[left[0] + 1.9, left[1]]], { near: 1.1, max: 14000 }, 'to-car')
  return !!(await run(c, () => __bot.board()))
}
/** Talks to someone until they run out of new words, then takes them up on it. */
async function chat(id, dx, dz) {
  const spot = await run(c, (id) => { const p = RAFFI_WORLD.regulars().find((p) => p.id === id)?.post; return p && { x: p.x, z: p.z } }, id)
  need(spot, id + ' is not out')
  await walk(c, [[spot.x + dx, spot.z + dz]], { near: 0.6, max: 2500 }); const asked = await where(c); await shot(c, id)
  need(asked.prompt, 'no prompt beside ' + id)
  const said = []
  for (let i = 0; i < 3 && /TALK/i.test((await where(c)).prompt); i++) { await E(c); said.push(await run(c, () => { __bot.frame(40); const t = __bot.text('subtitle-text'); __bot.read(); __bot.frame(30); return t })) }
  return { prompt: asked.prompt, said, next: (await where(c)).prompt }
}
async function gig(name, { limit = 21 } = {}) {
  await phone('gigs', name, true); if (await pin()) await go(name, { foot: 2 })
  const at = await where(c); if (!(await run(c, () => RAFFI_WORLD.gig()))) { await shot(c, 'gig-ring'); await E(c) }
  const g = need(await run(c, () => RAFFI_WORLD.gig()), 'the gig did not start: ' + at.prompt)
  await shot(c, 'gig-start'); const cash = await run(c, () => RAFFI_WORLD.life?.()?.cash ?? null)
  if (g.kind !== 'line' && !(await run(c, () => !!__M.player.vehicle))) await takeCar()
  const on = await run(c, () => __M.player.vehicle?.archetypeId || 'on foot')
  if (g.kind === 'hunt') { // Four places it can be: follow the bars from one to the next.
    for (const s of g.stops) { await run(c, (s) => RAFFI_WORLD.setWaypoint(s, 'CHECK HERE', 'map'), s); await drive(c, 'pin', { near: 7, limit, until: [['gig']] }, 'hunt'); if (!(await run(c, () => RAFFI_WORLD.gig()))) break }
  } else for (let i = 0; i < 12 && await run(c, () => !!RAFFI_WORLD.gig()); i++) {
    const r = on === 'on foot' ? await walk(c, 'pin', { near: 2, until: [['gig']] }, 'gig') : await drive(c, 'pin', { near: 2.5, limit: g.kind === 'line' ? 13 : limit, until: [['gig']], max: 14000 }, 'gig')
    if (r === 'timeout' || r === 'on foot') break
  }
  await run(c, () => { __bot.frame(40) }); await shot(c, 'gig-end')
  return { on, stops: g.stops.length, limit: g.limit, last: await run(c, () => __bot.m.toasts.slice(-3)), cash: [cash, await run(c, () => RAFFI_WORLD.life?.()?.cash ?? null)] }
}
/** Leaves whatever is open by its own way out, and says which that was. */
const out = (c) => run(c, () => {
  const shown = (b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden'
  const way = [...document.querySelectorAll('button')].filter(shown).find((b) => /^(back outside|back to the (park|street|city)|leave|close|done|×|✕)/i.test((b.getAttribute('aria-label') || b.textContent).trim()) && b.closest('dialog,[role=dialog],[aria-modal]'))
  const label = way && (way.getAttribute('aria-label') || way.textContent).trim(); if (way) __bot.click(way); __bot.frame(30)
  return label || (__M.state.paused ? 'STILL PAUSED' : 'nothing open')
})
const parts = {
  async 'gigs-north'() { await act('Flyer Drop', () => gig('Flyer Drop')); await act('Waterfront Line', () => gig('Waterfront Line')); await act('Flyer Drop again, faster', () => gig('Flyer Drop', { limit: 25 })) },
  async 'gigs-south'() { await act('Crate Run', () => gig('Crate Run')); await act('Find the DJ', () => gig('Find the DJ')); await act('Crosstown Run', async () => { try { return await gig('Crosstown', { limit: 25 }) } catch (e) { if (/Hustle/.test(e.message)) return { locked: e.message }; throw e } }) },
  async neighbors() {
    await act('Cook with Amina', async () => {
      await phone('contacts', 'Cook with Amina', true); await go('the deli', { foot: 2.2 }); const talk = await chat('amina', 0, -1.2); need(/COOK/i.test(talk.next), 'no cooking offered: ' + talk.next); await E(c); await run(c, () => __bot.frame(30)); await shot(c, 'deli')
      const rounds = []
      for (let n = 0; n < 4; n++) { const r = await run(c, () => { const order = document.querySelector('.deli-ticket')?.innerText, asked = order?.match(/Put the (\w+) between the (\w+) and the (\w+)/i); let layers = asked ? [asked[2], asked[1], asked[3]] : [...document.querySelectorAll('.deli-ticket li')].map((l) => l.textContent); for (const l of layers) { __bot.click('#deli-' + l.toLowerCase()); __bot.frame(20) } return { order, layers, done: !!document.querySelector('.roll-top') } }); rounds.push(r); await shot(c, 'deli-' + n); if (!r.done || !(await run(c, () => { const ok = __bot.click('#neighbor-next'); __bot.frame(20); return ok }))) break }
      const buttons = await run(c, () => { const b = [...document.querySelectorAll('dialog[open] button, [role=dialog]:not(.hidden) button')].map((b) => (b.id || '') + ':' + b.textContent.trim()); __bot.click('#sunrise-deli-exit') || __bot.click('#neighbor-done') || __bot.click(document.querySelector('.bedford-panel button[aria-label*="Close"], .bedford-panel button[aria-label*="Back"]')); __bot.frame(40); return b })
      return { talk, rounds, buttons, left: await where(c) }
    })
    await act('Lorna’s stoop sale', async () => { await phone('contacts', 'Lorna'); await go('the stoop', { foot: 2.4 }); const talk = await chat('lorna', 0, -1.7); need(/SELL|HELP/i.test(talk.next), 'no sale: ' + talk.next); await E(c); await run(c, () => __bot.frame(30)); await shot(c, 'sale'); const sold = await run(c, () => { const said = []; for (const b of [...document.querySelectorAll('.sale-table button')]) { __bot.click(b); __bot.frame(15); said.push(b.id + (b.classList.contains('sold') ? ' sold' : ' no')) } return said }); await shot(c, 'sold'); await run(c, () => { __bot.click('#neighbor-done'); __bot.click('#stoop-sale-exit'); __bot.frame(20) }); return { talk, sold } })
    await act('Odette and the crossword', async () => { await walk(c, [[-60, 107.6], [-57.25, 97], [-57.25, 92.2]], { near: 0.9 }); const o = await chat('odette', 0, 2); const p = await chat('pearl', 0.4, 2); return { o, p } })
    await act('Dominoes with Otis', async () => {
      await walk(c, [[-57.25, 97], [-60, 107.6], [-60, 114.4]], { near: 0.8 }); await E(c); await shot(c, 'b-side'); await walk(c, [[0, 2], [0, -4], [1.7, -6.8]], { near: 0.7 }); await E(c); await run(c, () => __bot.frame(40)); await shot(c, 'yard')
      const talk = await chat('otis', 1.5, 0); need(/PLAY/i.test(talk.next), 'no game: ' + talk.next); await E(c); await run(c, () => __bot.frame(30)); await shot(c, 'dominoes')
      await run(c, () => { __bot.click('#dominoes-lead'); __bot.frame(60) })
      const turns = await run(c, () => { let n = 0; for (; n < 20; n++) { for (let k = 0; k < 240 && !document.querySelector('#dominoes .panel-buttons button:enabled'); k++) __bot.frame(); if (document.querySelector('#dominoes-again')) break; __bot.click(document.querySelector('#dominoes .panel-buttons button:enabled')); __bot.frame(30) } return n })
      await shot(c, 'dominoes-end'); const result = await run(c, () => document.querySelector('#dominoes')?.innerText?.slice(0, 200)); await run(c, () => { __bot.click('#dominoes-exit'); __bot.frame(20) }); return { talk, turns, result }
    })
  },
  async races() {
    await act('Hicks Hook', async () => { await run(c, () => __bot.board()); await phone('river', 'Run Hicks Hook', true).catch(async () => phone('river', 'Switch car')); await run(c, () => __bot.frame(30)); await shot(c, 'hook'); // Down the spur, round the far side of the amber island at (-560, 393), and back over the line.
      const loop = [[-558, 345], [-556, 370], [-550.5, 383], [-549, 393], [-551.5, 401], [-560, 404.5], [-568.5, 401], [-571, 393], [-569.5, 383], [-564, 370], [-562, 350], [-560, 312], [-560, 296]]
      const r = await drive(c, loop, { near: 5, limit: 19, max: 9000 }, 'hook'); await shot(c, 'hook-end'); return { r, at: await where(c), toasts: await run(c, () => __bot.m.toasts.slice(-4)) } })
    for (const [name, limit] of [['Heights Sprint', 24], ['Waterfront Circuit', 25]]) await act(name, async () => {
      await run(c, () => { __bot.set([]); __bot.tap('KeyP'); __bot.frame(20); __bot.click('[data-phone-app="river"]'); __bot.frame(10); __bot.click('#phone-races'); __bot.frame(10) }); await shot(c, 'races'); need(await run(c, (name) => { const b = [...document.querySelectorAll('#phone-panel button')].find((b) => b.textContent.includes(name)); const ok = b && __bot.click(b); if (!ok) __bot.click('#phone-close'); __bot.frame(30); return ok }, name), 'race not offered')
      await shot(c, 'race-grid'); let laps = 0, r; for (; laps < 60; laps++) { r = await drive(c, 'pin', { near: 7, limit, max: 9000 }, 'race'); if (r !== 'there') break; await run(c, () => __bot.frame(6)) }
      await run(c, () => __bot.frame(60)); await shot(c, 'race-end'); return { gates: laps, r, toasts: await run(c, () => __bot.m.toasts.slice(-5)), dents: (await where(c)).dents }
    })
  },
  async town() {
    const enter = async (x, z, name, label) => { await run(c, ([x, z, label]) => RAFFI_WORLD.setWaypoint({ x, z }, label, 'map'), [x, z, label]); await go(label, { foot: 1.2 }); const at = await where(c); await E(c); await run(c, () => __bot.frame(60)); await shot(c, name); return at }
    const leave = async (x, z) => { await walk(c, [[x, z]], { near: 0.8, max: 1200, until: [['prompt', 'exit|leave|street|out|ave|home']] }); const at = await where(c); await E(c); await run(c, () => __bot.frame(40)); return at.prompt }
    const spot = async (x, z, name) => { await walk(c, [[x, z]], { near: 0.9, max: 1200 }); const at = await where(c); await E(c); await run(c, () => __bot.frame(30)); await shot(c, name); const text = await run(c, () => { const m = document.querySelector('#shop-menu:not(.hidden)'); const t = m?.innerText?.slice(0, 300); __bot.click('#shop-close'); __bot.frame(20); return t }); return { prompt: at.prompt, text } }
    await act('Barber', async () => ({ at: await enter(-330, -129.6, 'barber', 'FRESH LINE'), chair: await spot(-2.7, 1.2, 'barber-chair'), out: await leave(0, 4.9) }))
    await act('Thrift store', async () => ({ at: await enter(-180, -128.1, 'thrift', 'ATLANTIC AVE THRIFT'), racks: await spot(-3.4, 1.6, 'racks'), mirror: await spot(-7, 0, 'mirror'), out: await leave(0, 6) }))
    await act('Train upstate and a dig', async () => { await run(c, () => RAFFI_WORLD.setWaypoint({ x: 160, z: -127.6 }, 'ATLANTIC TERMINAL', 'map')); await go('ATLANTIC TERMINAL', { foot: 1.2, until: [['prompt', 'train upstate']] }); const at = await where(c); await shot(c, 'platform'); need(/train upstate/i.test(at.prompt), 'no train prompt at the terminal: ' + at.prompt); await E(c); for (let i = 0; i < 40 && !(await run(c, () => __M.state.interior?.id)); i++) { await live(c, () => c.page.waitForTimeout(700)) } await shot(c, 'upstate'); need(await run(c, () => __M.state.interior?.id === 'antique-barn'), 'never arrived upstate'); const finds = []; for (const [x, z] of [[12.6, 6.2], [12.6, -8.5], [-12.6, 6.2]]) { await walk(c, [[0, z], [x, z]], { near: 0.9, max: 1500 }); const p = (await where(c)).prompt; await E(c); await run(c, () => __bot.frame(30)); finds.push(p, (await run(c, () => __bot.m.toasts.at(-1)))) } await shot(c, 'dig'); await walk(c, [[0, 6.2]], { near: 1 }); const out = await leave(0, 9.6); for (let i = 0; i < 40 && await run(c, () => !!__M.state.interior); i++) await live(c, () => c.page.waitForTimeout(700)); return { at: at.prompt, finds, out, home: await where(c) } })
    await act('A set at Casa Estrella', async () => { const at = await enter(-20, 30.4, 'casa', 'CASA ESTRELLA'); await walk(c, [[0, -2.2]], { near: 0.7, max: 1500 }); const booth = await where(c); await shot(c, 'booth'); await E(c); await live(c, async () => { await c.page.waitForTimeout(9000); await v.shot('deck'); await c.page.waitForTimeout(3000) }); const deck = await run(c, () => ({ open: !document.getElementById('dj-set')?.classList.contains('hidden'), clock: document.getElementById('dj-clock')?.textContent, hint: document.getElementById('dj-hint')?.textContent, src: document.getElementById('dj-deck')?.src })); await run(c, () => { __bot.click('#dj-end'); __bot.frame(40) }); await shot(c, 'set-over'); return { at: at.prompt, booth: booth.prompt, deck, after: await run(c, () => __bot.m.toasts.slice(-2)) } })
    await act('A taco from Marisol', async () => { await shot(c, 'casa-floor'); const talk = await chat('marisol', -1.6, 0); need(/TACO/i.test(talk.next), 'nothing to order: ' + talk.next); await E(c); await run(c, () => __bot.frame(30)); await shot(c, 'taco'); const ate = await run(c, () => ({ toasts: __bot.m.toasts.slice(-2), said: __bot.text('subtitle-text'), cash: RAFFI_WORLD.life?.()?.cash ?? null })); return { talk, ate, out: await leave(0, 5) } })
  },
  async park() {
    await act('Mae’s print table', async () => { await phone('map', 'Night School', true).catch(() => {}); await run(c, () => { __bot.click('#phone-close'); __bot.frame(10); RAFFI_WORLD.setWaypoint({ x: -333, z: -402 }, 'MAE', 'map') }); await go('Mae', { foot: 1.6 }); const at = await where(c); await shot(c, 'mae'); await E(c); await run(c, () => __bot.frame(20)); await shot(c, 'print'); const text = await run(c, () => document.querySelector('#print-studio')?.innerText?.slice(0, 300)); await out(c); return { at: at.prompt, text } })
    await act('Jules at the courts', async () => { await run(c, () => RAFFI_WORLD.setWaypoint({ x: -310, z: -406 }, 'JULES', 'map')); await walk(c, 'pin', { near: 1.4, max: 4000 }); const at = await where(c); await shot(c, 'jules'); await E(c); await run(c, () => __bot.frame(20)); await shot(c, 'games'); const text = await run(c, () => document.querySelector('#sports:not(.hidden), .sports:not(.hidden)')?.innerText?.slice(0, 300)); await out(c); return { at: at.prompt, text } })
    await act('Night School wall', async () => { await run(c, () => RAFFI_WORLD.setWaypoint({ x: -339, z: -427 }, 'WALL', 'map')); await walk(c, 'pin', { near: 1.2, max: 5000 }); const at = await where(c); await shot(c, 'wall'); await E(c); await run(c, () => __bot.frame(30)); await shot(c, 'school'); const text = await run(c, () => document.querySelector('[role=dialog][aria-modal=true]:not(.hidden)')?.innerText?.slice(0, 300)); await out(c); return { at: at.prompt, text } })
    await act('The people of the park', async () => { const seen = await run(c, () => { window.__seen = []; __bot.watch(() => { const p = __bot.prompt(); if (p && !__seen.includes(p)) __seen.push(p) }); return 1 }); const r = await walk(c, [[-339, -418], [-360, -418], [-395, -420], [-410, -400], [-392, -384], [-370, -420], [-370, -434]], { near: 1.4, run: false }, 'stroll'); await run(c, () => __bot.watch(null)); return { r, seen: await run(c, () => window.__seen), at: await where(c) } })
  },
}
try {
  // The train costs $6 and a haircut costs more. A new player has $0, so this visitor starts with $60 (a shortcut).
  c = await openCity(v, { every: 12, tier: 'medium', hour, storage: part === 'town' ? { 'raffi-world:life:v1': JSON.stringify({ version: 1, cash: 60, earned: 60 }) } : null })
  await run(c, () => { __bot.frame(120); __bot.read() })
  if (part !== 'park') { await walk(c, [[-460, -151], [-460, -148.3]], { near: 0.5, max: 1500 }); say(c, 'took', await run(c, () => __bot.board())) }
  else { await walk(c, [[-460, -151], [-460, -148.3]], { near: 0.5, max: 1500 }); await run(c, () => __bot.board()) }
  await run(c, () => __bot.read()); await parts[part]()
} catch (e) { if (c) say(c, 'STOPPED', e.message.split('\n').slice(0, 3).join(' | ')); v.report.problems.push('stopped: ' + e.message.slice(0, 400)); await v.shot('stopped').catch(() => {}) }
if (c) await finish(c)
await v.close(); await browser.close()
