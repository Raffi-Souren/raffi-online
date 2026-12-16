/**
 * RAFFI WORLD — Raf's flip phone (P, or the PHONE button on touch).
 *
 * A small XP-styled phone that pauses the street like the other overlays:
 * Radio tunes any unlocked station, Tapes lists your finds, Contacts routes
 * you to whoever has work, Lab opens a Lab room on the desktop, Map opens the
 * neighborhood map. Gigs lists paid work, Texts is what people sent you, Me is
 * your wallet and skills, Camera is photo mode, and News is today's RAF DAILY
 * and the scores, from the same feeds as the desktop. Every action is an ordinary
 * button, so it works by keyboard, touch and screen reader.
 */

import { state, data, clockText } from '../engine/state.js'
import { setObjective, setWaypoint } from './hud.js'
import { openMissions } from './missions.js'
import { tapesSnapshot } from './tapes.js'
import { dropGig, gigBoard, gigSnapshot, startGig } from './gigs.js'
import { ARCADE, ARCADE_DOOR } from './arcade-core.js'
import { riverLanding } from './landing-core.js'
import { lifeSnapshot, markTextsRead, noteTapeTip, pay, textThread } from './life.js'
import { wardrobeSnapshot } from './wardrobe.js'
import { resolveLook } from '../engine/player-look-core.js'
import { upstateSnapshot } from './upstate.js'
import { djSnapshot } from './dj-gig.js'
import { clock as setLength } from './dj-gig-core.js'
import { dailyEdition, dailyHeadlines, dailyScores } from './daily-core.js'
import { daily, readDaily } from './daily-feed.js'

const APPS = [
  { id: 'radio', label: 'Radio' },
  { id: 'tapes', label: 'Tapes' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'lab', label: 'Lab' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'map', label: 'Map' },
  { id: 'gigs', label: 'Gigs' },
  { id: 'texts', label: 'Texts' },
  { id: 'me', label: 'Me' },
  { id: 'camera', label: 'Camera' },
  { id: 'news', label: 'News' },
]

let root = null, panel = null, clock = null, tabs = []
let current = 'radio'
let deps = null
let returnFocus = null

export function initPhone(options) {
  deps = options
  root = document.getElementById('phone')
  panel = document.getElementById('phone-panel')
  clock = document.getElementById('phone-clock')
  const nav = document.getElementById('phone-tabs')
  if (!root || !panel || !nav) return
  tabs = APPS.filter(app => app.id !== 'arcade' || deps.openArcade).map((app) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = app.label
    button.dataset.phoneApp = app.id
    button.setAttribute('aria-pressed', 'false')
    button.addEventListener('click', () => show(app.id))
    nav.append(button)
    return button
  })
  const shortcut = document.getElementById('phone-river')
  if (shortcut) {
    shortcut.addEventListener('click', () => show('river'))
    tabs.push(shortcut)
  }
  document.getElementById('phone-close')?.addEventListener('click', () => deps.close())
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); deps.close(); return }
    if (event.key !== 'Tab') return
    const buttons = Array.from(root.querySelectorAll('button:not(:disabled)'))
    const first = buttons[0], last = buttons.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  })
}

export function isPhoneOpen() {
  return !!root && !root.classList.contains('hidden')
}

export function showPhone(app = current) {
  if (!root) return
  returnFocus = document.activeElement
  root.classList.remove('hidden')
  root.setAttribute('aria-hidden', 'false')
  show(app)
  root.querySelector(`[data-phone-app="${current}"]`)?.focus({ preventScroll: true })
}

export function hidePhone() {
  if (!root || !isPhoneOpen()) return
  root.classList.add('hidden')
  root.setAttribute('aria-hidden', 'true')
  if (returnFocus?.isConnected) returnFocus.focus?.({ preventScroll: true })
}

function show(id) {
  current = id
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.phoneApp === id))
  if (clock) {
    clock.textContent = clockText()
  }
  panel.replaceChildren()
  panel.dataset.phoneApp = id
  ;({ radio, river, tapes, contacts, lab, arcade, map, gigs, texts, me, camera, news })[id]()
}

function heading(text, note) {
  const title = document.createElement('h3')
  title.textContent = text
  panel.append(title)
  if (note) {
    const line = document.createElement('p')
    line.textContent = note
    panel.append(line)
  }
}

function row(label, detail, onClick, options = {}) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'phone-row'
  if (options.pressed !== undefined) button.setAttribute('aria-pressed', String(options.pressed))
  button.disabled = !!options.disabled
  const strong = document.createElement('strong')
  strong.textContent = label
  button.append(strong)
  if (detail) {
    const small = document.createElement('span')
    small.textContent = detail
    button.append(small)
  }
  button.addEventListener('click', onClick)
  panel.append(button)
  return button
}

function radio() {
  heading('Radio', state.radio.on ? 'Tuned in. Pick a frequency.' : 'Off. Pick a frequency.')
  data.radio.stations.forEach((station, index) => {
    const tuned = state.radio.on && state.radio.stationIndex === index
    if (!station.unlocked) {
      row(`${station.id} · ${station.name}`, station.hostMixes ? 'Find a tape out on the street to tune in' : station.unlockHint || 'Locked for now', () => {}, { disabled: true })
      return
    }
    row(`${station.id} · ${station.name}`, tuned ? 'On air' : station.tagline, () => { deps.tune(index); show('radio') }, { pressed: tuned })
  })
  if (state.radio.on) row('Radio off', null, () => { deps.radioOff(); show('radio') })
}

function river() {
  const job = state.mission.active || gigSnapshot()
  const busy = Boolean(job || state.interior)
  heading('East River', job ? 'Finish the job first.' :
    state.interior ? 'Step outside first.' : 'Look for the orange sun on the promenade, west of the courts.')
  row('Board the boat', 'Take a ride or cast a line. Come back to this spot.', deps.boardRiver, { disabled: busy })
  if (deps.hicks) {
    const ready = deps.hicks.available()
    row(deps.hicks.active() ? 'Retry Hicks Hook' : 'Run Hicks Hook', ready ?
      'Take your car or the Grand Tourer to Hicks. Loop the amber island and race back.' : 'Start from street level in free roam with no Heat.', () => {
        deps.close()
        deps.hicks.start()
      }, { disabled: !ready })
  }
  row('Route to the landing', 'Brooklyn Heights Promenade', () => {
    setWaypoint(riverLanding(data.world), 'East River Landing', 'map')
    setObjective('EAST RIVER · BOARD AT THE SIGN')
    deps.close()
  }, { disabled: busy })
}

function tapes() {
  const snapshot = tapesSnapshot()
  heading('Tapes', `${snapshot.found.length}/${snapshot.total} found. They’re on sidewalks and stoops all over.`)
  const found = new Set(snapshot.found)
  // A tip routes you to the nearest tape you have not found. Each tape is paid for once.
  const missing = (data.tapes?.tapes || []).filter((tape) => !found.has(tape.id))
    .sort((a, b) => Math.hypot(a.at.x - state.player.x, a.at.z - state.player.z) - Math.hypot(b.at.x - state.player.x, b.at.z - state.player.z))
  if (missing.length) {
    const nearest = missing[0]
    const paid = lifeSnapshot().tips.includes(nearest.id)
    const price = data.life.prices.tapeTip
    row(paid ? 'Route to your last tip' : `Buy a tip · $${price}`, paid ? `${nearest.street} · already paid for` : 'Lena marks the nearest tape you’re missing', () => {
      if (state.mission.active) { panel.querySelector('p').textContent = 'Finish the job you’re on first.'; return }
      if (!paid && !pay(price, 'A tip')) { panel.querySelector('p').textContent = `A tip is $${price}. Gigs pay.`; return }
      noteTapeTip(nearest.id)
      setWaypoint(nearest.at, 'TAPE TIP')
      setObjective('TAPE TIP · ' + nearest.street.toUpperCase())
      deps.close()
    })
  }
  for (const [index, tape] of (data.tapes?.tapes || []).entries()) {
    const district = data.world.districts.find((entry) => entry.id === tape.district)?.name || tape.district
    const number = String(index + 1).padStart(2, '0')
    row(found.has(tape.id) ? `${number} · ${tape.title}` : `${number} · ???`, found.has(tape.id) ? `${tape.street}, ${district}` : `Somewhere in ${district}`, () => {}, { disabled: true })
  }
}

function contacts() {
  const open = openMissions()
  heading('Contacts', open.length ? 'Who has work for you. Pick one to get a route.' : 'Nobody’s calling right now. Check back after the next job.')
  for (const mission of open) {
    const district = data.world.districts.find((entry) => entry.id === mission.district)?.name || mission.district
    row(mission.name, district, () => {
      if (state.mission.active) { panel.querySelector('p').textContent = 'Finish the job you’re on first.'; return }
      setWaypoint(mission.marker, mission.name)
      setObjective('GO TO · ' + mission.name)
      deps.close()
    })
  }
}

function lab() {
  heading('Lab', 'Each room has a sign out on the street too. Opens in the desktop’s Lab window.')
  for (const room of data.world.labFronts || []) row(room.name, `${room.note} · sign on ${room.street}`, () => deps.openLab(room.slug))
}

function arcade() {
  const job = state.mission.active || gigSnapshot()
  const busy = Boolean(job || state.interior)
  heading(ARCADE_DOOR.name, job ? 'Finish your job to use the arcade.' :
    state.interior ? 'Step outside to play.' : 'Walk in through Spin Cycle or pick a game below.')
  const route = (point, label) => {
    setWaypoint(point, label, 'map')
    setObjective('GO TO · ' + label.toUpperCase())
    deps.close()
  }
  row('Enter the arcade bar', 'All six machines on free play', () => deps.openArcade('menu'), { disabled: busy })
  row('Route to the arcade bar', 'Spin Cycle on Willow Place', () => route(ARCADE_DOOR, ARCADE_DOOR.name), { disabled: busy })
  for (const stop of ARCADE) {
    const pair = document.createElement('div')
    pair.className = 'phone-arcade'
    const play = row(stop.name, stop.description, () => deps.openArcade(stop.id), { disabled: busy })
    play.style.borderLeftColor = stop.color
    const pin = row('Route', stop.street, () => route(stop, stop.name), { disabled: busy })
    pin.setAttribute('aria-label', 'Route to ' + stop.name + ' at ' + stop.street)
    pair.append(play, pin)
    panel.append(pair)
  }
  row('Route to Jules · Waterfront Pickup', 'Tennis, pickup soccer and friendly boxing at the park.',
    () => route(data.sports.host.at, 'Waterfront Pickup'), { disabled: busy })
}

function map() {
  heading('Map', 'The whole neighborhood. Tap a street to drop a pin.')
  row('Open the map', null, () => deps.openMap())
  const courses = deps.courses()
  const earned = courses.filter(c => c.credit).length
  heading('Night School · ' + earned + ' / ' + courses.length, earned === courses.length
    ? 'Class complete. Visit a wall to print the set or start a new edition.'
    : 'Study Virgil Abloh’s process on three Brooklyn walls. Pick a class, walk up and press E or PAINT.')
  for (const { site, title, credit, issue } of courses) {
    row(site.short + ' · ' + title, credit ? 'Credit earned · Edition ' + issue : issue ? 'Free paint · Try the lesson' : 'Set a route to the spray wall', () => {
      setWaypoint(site.at, site.name, 'map')
      setObjective('NIGHT SCHOOL · ' + site.short.toUpperCase())
      deps.close()
    }, { disabled: Boolean(state.mission.active || gigSnapshot() || state.interior) })
  }
}

const money = (value) => '$' + Math.round(value).toLocaleString('en-US')
const minutes = (value) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`

function gigs() {
  const board = gigBoard()
  const active = board.find((gig) => gig.active)
  heading('Gigs', active ? `You’re on ${active.name}. The timer is running.` : 'Paid work. Gold rings on the street mark where each one starts.')
  if (active) row('Drop this gig', 'No pay, no hard feelings', () => { dropGig(); show('gigs') })
  for (const gig of board) {
    if (gig.active) continue
    if (!gig.open) { row(gig.name, `${gig.giver} wants Hustle ${gig.hustle} first`, () => {}, { disabled: true }); continue }
    const best = gig.record?.best ? ` · best ${minutes(gig.record.best)}` : ''
    row(`${gig.name} · from ${money(gig.from)}`, `${gig.giver}: ${gig.pitch}${best}`, () => {
      if (active) { panel.querySelector('p').textContent = 'Finish or drop the gig you’re on first.'; return }
      if (gig.near) {
        const problem = startGig(gig.id)
        if (problem) { panel.querySelector('p').textContent = problem; return }
      } else {
        if (state.mission.active) { panel.querySelector('p').textContent = 'Finish the job you’re on first.'; return }
        setWaypoint(gig.start, gig.name)
        setObjective('GO TO · ' + gig.name)
      }
      deps.close()
    })
  }
}

function texts() {
  const thread = textThread()
  heading('Texts', thread.length ? 'Newest first.' : 'Nothing yet. People text when something happens.')
  for (const text of thread) {
    const bubble = document.createElement('div')
    bubble.className = 'phone-text'
    if (text.unread) bubble.dataset.unread = 'true'
    const from = document.createElement('strong')
    from.textContent = text.unread ? `${text.from} · new` : text.from
    const body = document.createElement('span')
    body.textContent = text.body
    bubble.append(from, body)
    panel.append(bubble)
  }
  markTextsRead()
}

function me() {
  const life = lifeSnapshot()
  heading('Me', `${money(life.cash)} in your pocket · ${money(life.earned)} earned all time`)
  for (const [id, skill] of Object.entries(life.skills)) {
    const info = data.life.skills[id]
    const meter = document.createElement('div')
    meter.className = 'phone-skill'
    meter.setAttribute('role', 'img')
    meter.setAttribute('aria-label', `${info.name} level ${skill.level} of 5`)
    const label = document.createElement('strong')
    label.textContent = `${info.name} ${skill.level}`
    const detail = document.createElement('span')
    detail.textContent = skill.max ? `${info.perk} · maxed` : `${info.grows} · ${skill.toNext} to level ${skill.level + 1}`
    const bar = document.createElement('i')
    bar.style.setProperty('--fill', String(skill.fraction))
    meter.append(label, detail, bar)
    panel.append(meter)
  }
  // What you're wearing, what you've dug, and the decks.
  const look = resolveLook(wardrobeSnapshot().look, data.looks)
  const fit = [look.top, look.bottom, look.shoes, look.glasses].map((piece) => piece.name).join(' · ')
  row('Wearing', `${fit} · change at the thrift’s mirror`, () => {}, { disabled: true })
  if ((state.freshUntil || 0) > state.time) row('Fresh cut', `${Math.ceil((state.freshUntil - state.time) / 60)} min left · gig clients tip ${Math.round((data.looks?.fresh?.gigBonus || 0.25) * 100)}% more`, () => {}, { disabled: true })
  const crate = upstateSnapshot().records.length, records = data.finds?.records?.length || 0
  row('Record crate', crate ? `${crate}/${records} dug upstate · each one makes your sets hit harder` : 'Empty · trains to the Hudson Antique Barn leave Atlantic Terminal', () => {}, { disabled: true })
  const dj = djSnapshot()
  const venue = (data.world.interiors || []).find((room) => room.id === 'venue')
  row('DJ sets · Casa Estrella', dj.sets ? `${dj.sets} played · best ${setLength(dj.best)} · route there` : 'Marisol on Bergen St wants you on the decks · route there', () => {
    if (!venue?.exit) return
    setWaypoint(venue.exit, 'CASA ESTRELLA', 'map')
    setObjective('DJ GIG · CASA ESTRELLA · BERGEN ST')
    deps.close()
  })
  const prices = data.life.prices
  row(`Bring my ride · ${money(prices.valet)}`, 'The valet drops your last car on the nearest street', () => {
    const problem = deps.valet()
    if (problem) { panel.querySelector('p').textContent = problem; return }
    deps.close()
  })
  row('Coffee carts', `${money(prices.coffee)} a cup · refills your sprint · look for the carts on the strip`, () => {}, { disabled: true })
}

function camera() {
  heading('Camera', 'The street holds still while you frame it. Photos save as PNG.')
  row('Open the camera', 'Five looks, from Disposable flash to Mono zine', () => deps.openCamera())
}

function news() {
  const paint = (loading) => {
    panel.replaceChildren()
    const headlines = dailyHeadlines(daily.news), scores = dailyScores(daily.sports)
    heading('RAF DAILY', dailyEdition(daily.news) || (loading ? 'Fetching today’s paper…' : 'The paper didn’t come in. Try again in a bit.'))
    for (const story of headlines) row(story.title, story.detail, () => window.open(story.url, '_blank', 'noopener'))
    if (scores.length) {
      heading('Scores', scores.some((entry) => entry.live) ? 'A game is on.' : 'Raf’s teams: last result and next game.')
      for (const entry of scores) row(entry.label, entry.detail, () => {}, { disabled: true, pressed: entry.live ? true : undefined })
    }
  }
  paint(!daily.at)
  readDaily().then(() => { if (current === 'news' && panel.dataset.phoneApp === 'news') paint(false) })
}

/** What the News tab holds right now, for tests. */
export function phoneDailySnapshot() {
  return { loaded: daily.at > 0, headlines: dailyHeadlines(daily.news).length, scores: dailyScores(daily.sports).length }
}

/** Marks the phone buttons and the Texts tab when texts are waiting. */
export function setPhoneUnread(count) {
  for (const id of ['btn-phone', 'desktop-phone']) {
    const button = document.getElementById(id)
    if (button) button.toggleAttribute('data-unread', count > 0)
  }
  const tab = tabs.find((entry) => entry.dataset.phoneApp === 'texts')
  if (tab) tab.textContent = count > 0 ? `Texts (${count})` : 'Texts'
}
