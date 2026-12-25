/**
 * RAFFI WORLD — Raf's phone (P, or the PHONE button on touch).
 *
 * The phone pauses the street like the other overlays.
 * Radio tunes any unlocked station or tape, Tapes lists and plays your finds, Missions routes
 * you to whoever has work, Lab opens a Lab room on the desktop, Map opens the
 * neighborhood map. Gigs lists paid work, Texts is what people sent you, Me is
 * your wallet and skills, Camera is photo mode, and News is today's RAF DAILY
 * and the scores, from the same feeds as the desktop. Notes keeps what people
 * and jobs taught you, with where to take each one next. Every action is an
 * ordinary button, so it works by keyboard, touch and screen reader.
 */

import { state, data, clockText, device } from '../engine/state.js'
import { currentObjective, setObjective, setWaypoint } from './hud.js'
import { raceFormat } from './street-meet-core.js'
import { mapPlaces } from './minimap-details.js'
import { openStudyCard } from './night-school.js'
import { openMissions, pointToMission, rehearse, missionSnapshot, runItBack } from './missions.js'
import { regularSpot } from './regulars.js'
import { notebook, openNote, stickersOn } from './field-notes.js'
import { foundTapes, routeTape, tapeLead, tapesSnapshot } from './tapes.js'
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
import { POINTS_PER_DOLLAR } from './life-core.js'

const APPS = [
  { id: 'radio', label: 'Radio', icon: 'M3 9h18v11H3zM4 9l14-6M6 13h5m-5 3h3m5-1.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0' },
  { id: 'contacts', label: 'Missions', icon: 'M5 3h15v18H5zM3 7h4m-4 5h4m-4 5h4M11 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0m-1 7c0-4 6-4 6 0' },
  { id: 'map', label: 'Map', icon: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15' },
  { id: 'gigs', label: 'Gigs', icon: 'M3 7h18v13H3zM9 7V4h6v3M3 12q9 4 18 0m-9 1v3' },
  { id: 'tapes', label: 'Tapes', icon: 'M3 5h18v14H3zM7 19l1-4h8l1 4M7 10h.5m9 0h.5M7 8h10a2 2 0 1 1 0 4H7a2 2 0 1 1 0-4Z' },
  { id: 'texts', label: 'Texts', icon: 'M7 4h10q4 0 4 4v6q0 4-4 4H9l-5 3v-5q-1-1-1-3V8q0-4 4-4ZM8 11h.2m3.8 0h.2m3.8 0h.2' },
  { id: 'notes', label: 'Notes', icon: 'M5 3h14v18H5zM9 3v18M12 8h4m-4 4h4m-4 4h2M3 7h4m-4 5h4m-4 5h4' },
  { id: 'me', label: 'Me', icon: 'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21c0-9 16-9 16 0' },
  { id: 'arcade', label: 'Arcade', icon: 'M4 15h16l2 5H2zM10 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0m3 3-2 6m5-3h2' },
  { id: 'lab', label: 'Lab', icon: 'M8 3h8m-6 0v6L4 19q-1 2 1 2h14q2 0 1-2L14 9V3M8 13h8' },
  { id: 'camera', label: 'Camera', icon: 'M3 7h5l2-3h4l2 3h5v13H3zM8.5 13a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0' },
  { id: 'news', label: 'News', icon: 'M6 4h15v15q0 2-2 2H5q-2 0-2-2V9h3v10M10 8h7m-7 4h7m-7 4h4' },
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
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    icon.setAttribute('viewBox', '0 0 24 24')
    icon.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS(icon.namespaceURI, 'path')
    path.setAttribute('d', app.icon)
    icon.append(path)
    button.append(icon, app.label)
    button.dataset.phoneApp = app.id
    button.setAttribute('aria-controls', 'phone-panel')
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
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (panel.dataset.phoneApp === 'cars') backToRiver()
      else if (panel.dataset.phoneApp === 'races') backToRiver('phone-races')
      else deps.close()
      return
    }
    const tab = tabs.indexOf(event.target)
    if (tab >= 0 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault()
      event.stopPropagation()
      const next = tabs[(tab + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
      next.focus()
      show(next.dataset.phoneApp)
      return
    }
    // Let the scrollable app handle these before the game's movement keys.
    if (event.key.startsWith('Arrow') || event.code === 'Space') event.stopPropagation()
    if (event.key !== 'Tab') return
    const controls = Array.from(root.querySelectorAll('button:not(:disabled), [tabindex="0"]'))
    const first = controls[0], last = controls.at(-1)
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
  root.querySelector(`[data-phone-app="${current}"]`)?.focus()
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
  panel.scrollTop = 0
  panel.dataset.phoneApp = id
  ;({ radio, river, tapes, contacts, lab, arcade, map, gigs, texts, me, camera, notes, news })[id]()
}

function heading(text, note) {
  const title = document.createElement('h3')
  if (!panel.firstChild) title.id = 'phone-app-title'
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

/** Two things to listen to: the city's stations, which play what they play, and the tapes you own. */
function radio() {
  const mine = foundTapes().reverse()
  // On a small screen let the first find take the place of the free
  // route. With a collection, keep the full dial ahead of the long list.
  const firstMix = device.touch && mine.length === 1
  heading('Radio', mine.length && !firstMix ? 'BADCO FM plays your finds. Pick a mix under Your tapes.' : null)
  const tapesAt = data.radio.stations.findIndex((station) => station.hostMixes)
  // What you can play first; each row keeps its real place on the dial.
  const stations = data.radio.stations.map((station, index) => ({ station, index })).filter(({ station }) => !station.hostMixes)
  if (firstMix) {
    tapeRow(mine[0], tapesAt, 'Tap to play your first mix', 'radio', 'BADCO FM · ').classList.add('phone-badco')
  } else if (!mine.length && !data.radio.stations[tapesAt]?.unlocked) tapeTip()
  heading('Stations')
  for (const { station, index } of stations.filter(({ station }) => station.unlocked)) {
    const tuned = state.radio.on && state.radio.stationIndex === index
    const stationRow = row(`${station.id} · ${station.name}`, tuned ? 'On air' : station.tagline, () => {
      deps.tune(index)
      show('radio')
      panel.querySelector(`[data-station="${index}"]`)?.focus()
    }, { pressed: tuned })
    stationRow.dataset.station = index
  }
  if (!firstMix && (mine.length || data.radio.stations[tapesAt]?.unlocked)) {
    heading('Your tapes · BADCO FM')
    for (const tape of mine) tapeRow(tape, tapesAt, `BADCOMPANY mix · found on ${tape.street}`, 'radio')
    // The MIXTAPE code can open the deck before the first find.
    if (!mine.length) {
      const tuned = state.radio.on && state.radio.stationIndex === tapesAt
      row('Any BADCOMPANY mix', tuned ? 'Playing' : 'Find a tape to pick your own', () => { deps.tune(tapesAt); show('radio') }, { pressed: tuned })
    }
  }
  const locked = stations.filter(({ station }) => !station.unlocked)
  if (locked.length) heading('Stations to unlock')
  for (const { station } of locked) row(`${station.id} · ${station.name}`, station.unlockHint || 'Locked for now', () => {}, { disabled: true })
  if (state.radio.on) {
    const off = row('Radio off', null, () => {
      deps.radioOff()
      show('radio')
      panel.focus()
    })
    off.classList.add('phone-off')
    panel.firstElementChild.after(off)
  }
}

/** A tape you found, ready to play. */
function tapeRow(tape, index, detail, app, number = '') {
  const tuned = state.radio.on && state.radio.stationIndex === index && state.radio.tape === tape.id
  const button = row(number + tape.title, tuned ? 'Playing' : detail, () => {
    deps.tune(index, tape.id)
    show(app)
    panel.querySelector(`[data-tape="${tape.id}"]`)?.focus()
  }, { pressed: tuned })
  button.dataset.tape = tape.id
  return button
}

function river() {
  const job = state.mission.active || gigSnapshot()
  const busy = Boolean(job || state.interior)
  heading('East River', job ? 'Finish the job first.' : state.interior ? 'Step outside first.' : deps.hicks?.progress().detail)
  if (deps.hicks) {
    const ready = deps.hicks.available()
    const cars = ready ? deps.hicks.choices() : []
    const ride = cars.find(car => car.current)
    row(deps.hicks.active() ? 'Retry Hicks Hook' : 'Run Hicks Hook',
      !ready ? 'Start on the street in free roam with no Heat.' :
        ride ? ride.label + ' · ' + bestLabel(ride) : 'Choose a running car below.',
      () => { deps.close(); ride.start() }, { disabled: !ride })
    if (cars.length) {
      row('Switch car', 'Pick a car and start at the line.', () => pickCar(cars)).id = 'phone-cars'
    }
    if (deps.hicks.streets) {
      row('Street races', ready ? 'Red smoke · duels, sprints and laps' : 'Free roam with no Heat required.',
        () => pickRace(), { disabled: !ready }).id = 'phone-races'
    }
  }
  row('Board the boat', 'Ride or fish, then return to this spot.', deps.boardRiver, { disabled: busy })
  row('Route to the landing', 'Find the orange sun on Brooklyn Heights Promenade, west of the courts.', () => {
    setWaypoint(riverLanding(data.world), 'East River Landing', 'map')
    setObjective('EAST RIVER · BOARD AT THE SIGN')
    deps.close()
  }, { disabled: busy })
}

function bestLabel(car) {
  return car.best ? 'Best ' + car.best.toFixed(2) + 's' : 'No time yet'
}

function backToRiver(id = 'phone-cars') {
  show('river')
  document.getElementById(id)?.focus()
}

function pickRace(nightline = false) {
  const { list, unlocked, events } = deps.hicks.streets
  const races = list()
  panel.replaceChildren()
  panel.dataset.phoneApp = 'races'
  const titles = races.filter(r => r.won).length
  heading('Street races', unlocked() ? 'Nightline unlocked · take your pick.' :
    titles + '/3 wins · Win on each route to unlock the Nightline coupe.')
  const back = row('Back to East River', null, () => backToRiver('phone-races'))
  let focus = back
  if (unlocked()) {
    focus = row('Use Nightline coupe', nightline ? 'Selected' : 'Off · using your ride', () => pickRace(!nightline),
      { pressed: nightline })
  }
  heading('Race the field', 'Join at the red smoke on the street or start here.')
  for (const race of events()) {
    const detail = raceFormat(race) + (race.best ? ' · Best ' + race.best : '')
    row(race.name, detail, () => {
      deps.close()
      race.start(nightline)
    }).dataset.streetEvent = race.id
  }
  heading('Head to head', 'One rival through live traffic.')
  for (const race of races) {
    const detail = [race.length + ' m', 'vs ' + race.rival, '$' + race.prize]
    if (race.best) detail.push('Best ' + race.best)
    row((race.won ? '✓ ' : '') + race.name, detail.join(' · '), () => {
      deps.close()
      race.start(nightline)
    }).dataset.streetRace = race.id
  }
  panel.scrollTop = 0
  focus.focus({ preventScroll: true })
}

function pickCar(cars) {
  panel.replaceChildren()
  panel.dataset.phoneApp = 'cars'
  heading('Hicks Hook', 'Choose a car to start a new run. Your best time stays with each model.')
  const back = row('Back to East River', null, () => backToRiver())
  for (const car of cars) {
    const detail = [car.mph + ' mph', bestLabel(car)]
    if (car.current) detail.unshift('Selected')
    const button = row(car.label, detail.join(' · '), () => {
      deps.close()
      car.start()
    })
    button.dataset.hicksCar = car.id
  }
  panel.scrollTop = 0
  back.focus({ preventScroll: true })
}

function tapeTip() {
  const lead = tapeLead(data.tapes?.tapes || [], tapesSnapshot().found, state.player)
  if (!lead) return
  const { tape, free } = lead
  const paid = lifeSnapshot().tips.includes(tape.id)
  const price = data.life.prices.tapeTip
  const busy = state.mission.active || gigSnapshot() || state.interior || deps.hicks?.active() || deps.hicks?.streets?.active()
  const label = free ? 'BADCO FM · Find your first tape' : paid ? 'Route to your last tip' : `Buy a tip · $${price}`
  const detail = free ? `Route to ${tape.street} for a free mix. Walk or drive over the tape.`
    : paid ? tape.street + ' · already paid for' : 'Lena marks the nearest tape you’re missing'
  const button = row(label, busy ? 'Finish your activity and step outside to set a route.' : detail, () => {
    if (!free && !paid) {
      if (!pay(price, 'A tip')) { button.querySelector('span').textContent = `A tip is $${price}. Gigs pay.`; return }
      noteTapeTip(tape.id)
    }
    if (routeTape(tape)) deps.close()
  }, { disabled: !!busy })
  if (free) button.classList.add('phone-badco')
}

function tapes() {
  const snapshot = tapesSnapshot()
  heading('Tapes', `${snapshot.found.length}/${snapshot.total} found. They’re on sidewalks and stoops all over. ${snapshot.found.length ? 'Tap one to play it.' : 'Find one to unlock BADCO FM.'}`)
  const found = new Set(snapshot.found)
  tapeTip()
  for (const [index, tape] of (data.tapes?.tapes || []).entries()) {
    const district = data.world.districts.find((entry) => entry.id === tape.district)?.name || tape.district
    const number = String(index + 1).padStart(2, '0')
    if (found.has(tape.id)) tapeRow(tape, data.radio.stations.findIndex((station) => station.hostMixes), `Play · ${tape.street}, ${district}`, 'tapes', `${number} · `)
    else row(`${number} · ???`, `Somewhere in ${district}`, () => {}, { disabled: true })
  }
}

const jobTips = {
  'deal-clock': 'Slow handoffs at four lobbies',
  'crate-dig': 'Borrow Bea’s scooter and find six records',
  'set-time': 'Play the records at The Club',
  'cold-boot': 'Cross the tape vault and patch the signal',
  'yard-run': 'Load three cases and protect the gear',
  shootout: 'Read the keeper and score three',
  escort: 'Drive the engineer home and play their requests',
  blackout: 'Walk or park at five relays, then DJ on Bedford',
}

function contacts() {
  const open = openMissions()
  const snapshot = missionSnapshot()
  const done = snapshot.completed.filter(id => jobTips[id]).length
  const active = data.missions.missions.find(mission => mission.id === snapshot.active)
  const busy = gigSnapshot() || deps.hicks?.active() || deps.hicks?.streets?.active()
  const note = active ? 'On the job · ' + active.name : busy ? 'Finish your activity before choosing a job.'
    : open.length ? 'Pick a job to mark the route. Start at the gold record.' : 'The whole set is on air. Run a drill anytime.'
  heading('Missions · ' + done + '/' + Object.keys(jobTips).length, note)
  if (active) {
    row(currentObjective() || jobTips[active.id], 'See the route on the map', () => deps.openMap())
  }
  for (const mission of active ? [] : open) {
    const district = data.world.districts.find((entry) => entry.id === mission.district)?.name || mission.district
    const tip = mission.id === 'crate-dig' && deps.openHunt && !snapshot.completed.includes('crate-quest')
      ? 'Mara’s three pixel records first, then Bea’s six parts in 3D' : jobTips[mission.id]
    row(mission.name, district + ' · ' + tip, () => {
      if (pointToMission(mission.id)) deps.close()
    }, { disabled: !!busy })
  }
  if (!active && !state.interior && !busy) {
    const played = snapshot.completed.includes('crate-quest')
    if (deps.openHunt && !state.compliance.tier && state.mode === 'foot' &&
        (played || !open.some(m => m.id === 'crate-dig'))) {
      row(played ? 'Replay Crate Quest' : 'Crate Quest', 'Pixel hunt · Find three records for Mara', () => {
        deps.close()
        deps.openHunt()
      })
    }
    heading('Bedford & Union', state.compliance.tier ? 'Lose the Heat before you join in.' : 'Walk up and say hello, then talk again to play.')
    for (const [id, title, detail] of [
      ['amina', 'Cook with Amina', 'Sunrise Deli · Open all night'],
      ['lorna', 'Lorna’s stoop sale', 'Two doors west of B-Side · 8 AM to 10 PM'],
      ['otis', 'Dominoes with Otis', 'Through B-Side to the yard · 8 AM to 1 AM'],
    ]) {
      const spot = regularSpot(id)
      row(title, spot ? detail : 'Away · ' + detail, () => {
        setWaypoint(spot, title, 'map')
        setObjective('GO TO · ' + title.toUpperCase())
        deps.close()
      }, { disabled: !spot })
    }
  }
  if (!active && !busy) runBack()
  const ready = practiceReady()
  heading('Practice', ready ? 'Jump in from here. No cash or story credit.' : 'Step outside on foot with no active job, race or Heat.')
  for (const [id, label, note] of [
    ['cold-boot', 'Tape vault', 'Follow gold, dodge Xs and connect the cables.'],
    ['yard-run', 'Loading crane', 'Drop the gear when the line turns green.'],
    ['shootout', 'Five kicks', 'First to three. The keeper can bluff.'],
  ]) {
    row(label, note, () => {
      deps.close()
      rehearse(id)
    }, { disabled: !ready }).id = 'practice-' + id
  }
}

const practiceReady = () => state.mode === 'foot' && deps.hicks.available() && !deps.hicks.active() && !deps.hicks.streets?.active()

/** Finished jobs, open again. Each has three stickers, and two of them take skill. */
function runBack() {
  const names = Object.fromEntries(data.missions.missions.map((mission) => [mission.id, mission.name]))
  const done = missionSnapshot().completed.filter((id) => jobTips[id]).map((id) => ({ id, name: names[id], ...stickersOn(id) }))
  if (!done.length) return
  const sum = (key) => done.reduce((total, job) => total + job[key], 0)
  heading('Run it back · ' + sum('got') + '/' + sum('total') + ' stickers', `Any job you’ve finished, as often as you like. A new sticker pays $${data['field-notes'].stickerPay}.`)
  for (const job of done) {
    // A set is as long as its song, so its time says nothing.
    const best = job.best && job.id !== 'set-time' ? 'Best ' + job.best + ' · ' : ''
    const goal = best + (job.next ? job.next.name + ': ' + job.next.how.toLowerCase() : 'all three stickers')
    const button = row(job.name, goal, () => {
      if (runItBack(job.id)) deps.close()
      else panel.querySelector('p').textContent = 'Finish the job you’re on first.'
    })
    button.dataset.stickers = '●'.repeat(job.got) + '○'.repeat(job.total - job.got)
    button.setAttribute('aria-label', `Run ${job.name} back. ${job.got} of ${job.total} stickers. ${goal}`)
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
  const busy = Boolean(state.mission.active || gigSnapshot() || state.interior || deps.hicks?.active() || deps.hicks?.streets?.active())
  const distance = p => Math.hypot(p.x - state.player.x, p.z - state.player.z)
  const nearby = mapPlaces(data.world).sort((a, b) => distance(a) - distance(b))
  for (const [kind, title, detail] of [
    ['race', 'Nearest race', 'Join at the red smoke with no Heat'],
    ['paint', 'Nearest repair', 'Stop at Reply All Repaint for a free fix'],
    ['garage', 'Crib Garage', 'Park at the garage to buy cars and parts'],
  ]) {
    const place = nearby.find(p => p.kind === kind)
    if (!place) continue
    row(title + ' · ' + Math.round(distance(place)) + ' m', place.label + ' · ' + detail, () => {
      setWaypoint(place, place.label, 'map')
      setObjective('GO TO · ' + place.label)
      deps.close()
    }, { disabled: busy })
  }
  heading('Night School · ' + earned + ' / ' + courses.length + ' wall cards',
    busy ? 'Finish your activity and step outside to map a wall.' :
      earned === courses.length ? 'Visit any wall to print your full set. Your cards are in Notes.' :
        'Choose a wall. Walk up and ' + (device.touch ? 'tap Paint' : 'press E or PAINT') + '. Finish the challenge and sign for a study card in Notes.')
  for (const { site, title, credit, issue, task, canRead, mapWall } of courses) {
    const detail = credit ? 'Card earned · Edition ' + issue : (issue ? 'Finish your print · ' : '') + task
    row('Map ' + site.short + ' · ' + title, detail, () => {
      deps.close()
      mapWall()
    }, { disabled: busy })
    if (canRead) row('Read in Notes · ' + title, null, () => {
      deps.close()
      openStudyCard(site.id)
    })
  }
}

const money = (value) => '$' + Math.round(value).toLocaleString('en-US')
const minutes = (value) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`

function gigs() {
  const board = gigBoard()
  const active = board.find((gig) => gig.active)
  heading('Gigs', active ? `You’re on ${active.name}. The timer is running.` : 'Paid work. Gold rings on the street mark where each one starts.')
  if (active) row('Drop this gig', 'No pay, no hard feelings', () => { dropGig(); show('gigs'); panel.focus() })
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
    if (id === 'board') {
      const points = life.skatePoints || 0
      const next = POINTS_PER_DOLLAR - points % POINTS_PER_DOLLAR
      detail.textContent += ` · ${points.toLocaleString('en-US')} pts · ${next} to next $1`
    }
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

let openedNote = null

/** What the neighborhood has taught you. A note opens to say why it matters and where to take it. */
function notes() {
  const { learned, missing, total } = notebook()
  heading('Field notes · ' + learned.length + '/' + total, learned.length
    ? 'What people and jobs taught you. Newest first.'
    : 'Finish a job or learn something from somebody, and it goes in here.')
  for (const note of learned) {
    const open = note.id === openedNote
    const button = row(note.fresh ? note.title + ' · new' : note.title, note.who, () => {
      openedNote = open ? null : note.id
      openNote(note.id)
      const { scrollTop } = panel
      show('notes')
      panel.scrollTop = scrollTop
      panel.querySelector(`[data-note="${note.id}"]`)?.focus({ preventScroll: true })
    })
    button.dataset.note = note.id
    button.setAttribute('aria-expanded', String(open))
    if (open) panel.append(notePage(note))
  }
  if (!missing.length) return
  heading('Still out there', 'Who to find, or which job to finish.')
  for (const note of missing) row('???', note.who, () => {}, { disabled: true })
}

function notePage(note) {
  const page = document.createElement('div')
  page.className = 'phone-note'
  const did = document.createElement('p')
  did.textContent = note.did
  const why = document.createElement('p')
  why.className = 'phone-why'
  const label = document.createElement('strong')
  label.textContent = 'Why it matters'
  why.append(label, note.why)
  page.append(did, why)
  const action = (text, detail, onClick, options) => page.append(row(text, detail, onClick, options))
  const busy = !!(state.mission.active || gigSnapshot())
  for (const step of note.next) {
    if (step.at) {
      action(step.label, busy ? 'Finish the job you’re on first' : 'Marks the route', () => {
        setWaypoint(step.at, step.to, 'map')
        setObjective('GO TO · ' + step.to)
        deps.close()
      }, { disabled: busy })
    } else if (step.practice) {
      action(step.label, practiceReady() ? 'Practice, right from here' : 'Step outside on foot, with no job or Heat', () => {
        deps.close()
        rehearse(step.practice)
      }, { disabled: !practiceReady() })
    } else if (missionSnapshot().completed.includes(step.run)) {
      const { next } = stickersOn(step.run)
      const name = data.missions.missions.find((mission) => mission.id === step.run).name
      action('Run ' + name + ' back', next ? next.name + ': ' + next.how.toLowerCase() : 'You have all three stickers', () => {
        if (runItBack(step.run)) deps.close()
      }, { disabled: busy })
    }
  }
  if (note.card) action('Open the study card', 'Talks and an exercise, in Notes on the desktop', () => { deps.close(); openStudyCard(note.card) })
  if (note.read) action(note.read.label, note.read.from + ' · opens in a new tab', () => window.open(note.read.url, '_blank', 'noopener'))
  return page
}

/** Marks the Notes tab while something in it is unread. */
export function setNotesUnread(count) {
  const tab = tabs.find((entry) => entry.dataset.phoneApp === 'notes')
  if (!tab) return
  tab.toggleAttribute('data-unread', count > 0)
  if (count > 0) tab.dataset.unread = String(count)
  tab.setAttribute('aria-label', count > 0 ? `Notes (${count} new)` : 'Notes')
}

function camera() {
  heading('Camera', 'The street holds still while you frame it. Photos save as PNG.')
  row('Open the camera', 'Five looks, from Disposable flash to Mono zine', () => deps.openCamera())
}

function news() {
  const paint = (loading) => {
    if (panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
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
  if (tab) {
    if (count > 0) tab.dataset.unread = String(count)
    else delete tab.dataset.unread
    tab.setAttribute('aria-label', count > 0 ? `Texts (${count})` : 'Texts')
  }
}
