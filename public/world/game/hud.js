/**
 * RAFFI WORLD — HUD.
 *
 * DOM on top of the canvas rather than drawn into the 512x288 buffer, so text
 * stays legible on a phone. Everything here respects the safe-area insets set
 * up in style.css.
 */

import { state, bus, data, device, clockText } from '../engine/state.js'
import { nextHeatFill } from './police-core.js'
import { cam } from '../engine/camera.js'
import { mapPlaces, drawMapDetails, drawRelayMarkers, drawRaceRivals, drawDriverPin, isDriverPin } from './minimap-details.js'
import { planRoute, openGround } from './route.js'
import { frontDoor } from './room-core.js'
import { crateShopGuide } from './crate-quest-core.js'
import { deferNotice, streetObjective } from './touch-controls-core.js'
import { nearestRoad } from '../gen/roads.js'

let els = {}
let roomMap = false
let toastTimer = 0
let arrivalTimer = 0
let dialogueOpen = false
const pendingToasts = []
let lastDistrict = null
// The street readout: which street you are on, settled for a moment before it changes.
const street = { shown: null, candidate: null, since: 0, timer: 0 }
let roadGraph = null
let routeWorld = null
let mapContext = null
let waypoint = null
let routePoints = []
let routeOrigin = { x: Infinity, z: Infinity }
let places = []

export function initHud(elements, graph = null, collision = null, apartment = null) {
  els = elements
  els.gear = els.speedo?.querySelector?.('#gear')
  els.nitro = els.speedo?.querySelector?.('#nitro')
  els.limit = els.speedo?.querySelector?.('#race-limit')
  if (els.limit) {
    els.race = document.getElementById('hicks')
    els.sprint = document.getElementById('sprint-cancel')
    els.boostButton = document.getElementById('btn-nitro')
  }
  roadGraph = graph
  routeWorld = collision
  places = mapPlaces(data.world, apartment)
  mapContext = els.minimapCanvas?.getContext('2d') || null
  buildPips()
  if (device.touch && els.minimapLabel && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(fitMapLabel).observe(els.minimapLabel)
  }
  els.root?.classList.remove('hidden')
  bus.on('district', (d) => showDistrict(d))
  bus.on('toast', (msg) => toast(msg))
  // During races too, a tip waits for the passing subtitle to clear.
  bus.on('dialogue-state', (open, blocking) => {
    const shortPhone = matchMedia('(orientation: portrait) and (max-height: 640px)').matches
    dialogueOpen = !!open && deferNotice({
      blocking: !!blocking, touch: device.touch, shortPortrait: shortPhone,
    })
    if (dialogueOpen && toastTimer > 0 && els.toast?.textContent) {
      pendingToasts.unshift({ msg: els.toast.textContent, seconds: toastTimer, at: state.time })
      toastTimer = 0
      els.toast.classList.remove('show')
    } else if (!dialogueOpen && pendingToasts.length) {
      // Old news is dropped rather than shown long after the moment it was about.
      let next = pendingToasts.shift()
      while (next && state.time - next.at > 6) next = pendingToasts.shift()
      if (next) showToast(next.msg, next.seconds)
    }
  })

  const hub = data.world?.landmarks?.find((landmark) => landmark.type === 'mobility-hub')
  const firstMission = data.missions?.missions?.find((mission) => !mission.unlockedBy)
  if (hub?.marker) {
    setWaypoint(hub.marker, hub.name)
    setObjective('CHOOSE A RIDE OR TAKE THE SUBWAY')
  } else if (firstMission?.marker) {
    setWaypoint(firstMission.marker, firstMission.name)
    setObjective('GO TO · ' + firstMission.name)
  }
}

function buildPips() {
  if (!els.pips) return
  els.pips.innerHTML = ''
  for (let i = 0; i < 5; i++) els.pips.appendChild(document.createElement('i'))
}

export function showDistrict(district) {
  if (!district || district.id === lastDistrict) return
  lastDistrict = district.id
  if (els.district) {
    els.district.textContent = district.name
    els.district.style.color = districtAccent(district.id)
    els.district.hidden = false
  }
  arrivalTimer = 3.6
}

function districtAccent(id) {
  const accents = {
    heights: '#ffc23a',
    downtown: '#8fb4ff',
    strip: '#e5a0b2',
    yards: '#c9be8e',
    bowl: '#94c6a6',
  }
  return accents[id] || '#ffc23a'
}

export function toast(msg, seconds = 2.6) {
  if (!els.toast) return
  // The same news again just stays up a little longer.
  if (toastTimer > 0 && els.toast.textContent === msg) { toastTimer = Math.max(toastTimer, seconds); return }
  if (dialogueOpen) {
    // Said again while it waits: it is new news, not old (see the six seconds above).
    const waiting = pendingToasts.find((item) => item.msg === msg)
    if (waiting) { waiting.at = state.time; waiting.seconds = Math.max(waiting.seconds, seconds); return }
    pendingToasts.push({ msg, seconds, at: state.time })
    while (pendingToasts.length > (device.touch ? 1 : 2)) pendingToasts.shift()
    return
  }
  showToast(msg, seconds)
}

function showToast(msg, seconds) {
  els.toast.textContent = msg
  els.toast.classList.add('show')
  toastTimer = seconds
}

export function subtitle(msg, seconds = 3.4) {
  if (msg) bus.emit('dialogue', { text: msg, duration: seconds })
}

let goal = ''
export function currentObjective() { return goal }

function fitMapLabel() {
  const label = els.minimapLabel
  if (label?.clientWidth) label.toggleAttribute('data-clipped', label.scrollWidth > label.clientWidth)
}

function mapLabel(text) {
  if (!els.minimapLabel || els.minimapLabel.textContent === text) return
  els.minimapLabel.textContent = text
  if (device.touch) fitMapLabel()
}

export function setObjective(text) {
  goal = text || ''
  showGoal()
}

function showGoal() {
  if (!els.objective) return
  const tier = !state.interior && !state.mission.active ? Number(els.compliance?.dataset.tier) : 0
  const line = streetObjective(goal, tier, state.mode === 'vehicle')
  if (els.objective.textContent !== line) els.objective.textContent = line
}

export function setInteractionPrompt(action) {
  const visible = action && action.kind !== 'none'
  els.interactionPrompt?.classList.toggle('show', !!visible)
  if (!visible) {
    // Do not leave EXIT in a hidden prompt once the car rolls out of reach.
    if (els.interactionKey?.textContent) els.interactionKey.textContent = ''
    if (els.interactionLabel?.textContent) els.interactionLabel.textContent = ''
    return
  }
  if (els.interactionKey) {
    els.interactionKey.textContent = device.touch
      ? action.kind === 'movement-hint' ? 'MOVE' : action.kind === 'loft-hint' ? action.key : 'TAP'
      : action.key || 'E'
  }
  if (els.interactionLabel) els.interactionLabel.textContent = action.prompt || action.label || 'INTERACT'
}

/**
 * Points the navigator at a world-space destination. Mission code can replace
 * this marker as objectives advance without knowing anything about the HUD.
 */
export function setWaypoint(point, label = 'WAYPOINT', source = null) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) {
    waypoint = null
    state.navigation.waypoint = null
    routePoints = []
    mapLabel('FREE ROAM')
    if (els.minimapDistance) els.minimapDistance.textContent = '-- M'
    return
  }

  waypoint = { x: point.x, z: point.z, label: String(label || 'WAYPOINT') }
  if (source === 'map' || source === 'race' || source === 'gig') waypoint.source = source
  state.navigation.waypoint = { ...waypoint }
  routePoints = []
  routeOrigin = { x: Infinity, z: Infinity }
  mapLabel(waypoint.label)
  drawMinimap()
}

export function getWaypoint() {
  return waypoint ? { ...waypoint } : null
}

export function setCompliance(tier) {
  if (!els.compliance) return
  els.compliance.dataset.tier = String(tier)
  showGoal()
  const pips = els.pips?.children
  if (!pips) return
  const heat = tier ? state.compliance.heat : 0
  const fill = Math.round(nextHeatFill(tier, heat) * 100)
  const rising = heat > Number(els.compliance.dataset.heat || 0)
  els.compliance.dataset.heat = String(heat)
  for (let i = 0; i < pips.length; i++) {
    const pip = pips[i]
    pip.classList.toggle('on', i < tier)
    pip.style?.setProperty('--charge', (i === tier ? fill : 0) + '%')
    if (rising && i === tier - 1 && !cam.reducedMotion) {
      pip.animate?.([
        { transform: 'scale(1)', boxShadow: '0 0 0 transparent' },
        { transform: 'scale(1.28)', boxShadow: '0 0 12px #ffb449' },
        { transform: 'scale(1)', boxShadow: '0 0 0 transparent' },
      ], { duration: 360, easing: 'ease-out' })
    }
  }
}

/** What the dial says: a station's call sign and name, or TAPE and the title of the one you put on. */
export function radioReads(station) {
  if (!station.hostMixes) return { id: station.id, name: station.name }
  return { id: 'TAPE', name: data.tapes?.tapes.find((tape) => tape.id === state.radio.tape)?.title || 'BADCOMPANY MIX' }
}

export function setRadio(station) {
  if (!els.radio) return
  if (els.btnRadio) {
    const label = station ? radioReads(station).id : ''
    els.btnRadio.dataset.station = label
    els.btnRadio.setAttribute('aria-label', label ? 'Next station, playing ' + label : 'Turn on radio')
  }
  if (!station) {
    els.radio.classList.add('hidden')
    return
  }
  els.radio.classList.remove('hidden')
  const { id, name } = radioReads(station)
  els.radioId.textContent = id
  els.radioName.textContent = name
  els.radioBpm.textContent = String(station.bpm)
  // A mix changes tempo as it goes.
  els.radioBpm.hidden = !!station.hostMixes
}

/** The named street at (x, z) if you are on it or its pavement, else null. */
export function streetAt(graph, x, z) {
  if (!graph) return null
  const { segment, distance } = nearestRoad(graph, x, z)
  if (!segment?.name) return null
  return distance <= segment.halfWidth + (graph.sidewalkWidth || 3) + 2.5 ? segment.name : null
}

function updateStreet(dt) {
  if (!els.street) return
  if (street.timer > 0) {
    street.timer -= dt
    if (street.timer <= 0.4) els.street.classList.add('fading')
    if (street.timer <= 0) els.street.hidden = true
  }
  if (state.interior) {
    // Indoors the street readout goes, and comes back for whatever street is outside.
    if (street.shown) { street.shown = null; street.timer = 0; els.street.hidden = true }
    return
  }
  if (state.frame % 10 !== 0) return
  const here = streetAt(roadGraph, state.player.x, state.player.z)
  if (!here || here === street.shown) { street.candidate = null; return }
  // Corners flicker between two streets: the new one has to hold for a moment.
  if (here !== street.candidate) { street.candidate = here; street.since = state.time; return }
  if (state.time - street.since < 0.5) return
  street.shown = here
  street.candidate = null
  street.timer = 3.2
  els.street.textContent = here
  els.street.classList.remove('fading')
  els.street.hidden = false
}

/** Read-only, for smokes. */
export function streetSnapshot() {
  return { shown: street.shown, visible: !!els.street && !els.street.hidden, text: els.street?.textContent || '' }
}

/** Miles an hour from metres a second. */
export const mph = (metresPerSecond) => Math.round(Math.abs(metresPerSecond || 0) * 2.23694)

function updateSpeedo(ride) {
  if (!els.speedo) return
  const driving = state.mode === 'vehicle' && !state.interior
  const stage = els.race && !els.race.hidden ? els.race.dataset.stage : null
  const sprint = els.sprint && !els.sprint.hidden && els.sprint.dataset.stage === 'racing'
  const racing = driving && ride?.kind === 'car' && (sprint || (!!stage && stage !== 'finish' && stage !== 'miss'))
  // Share the vacated Exit slot as soon as the car rolls forward. Check
  // availability every frame, even between the slower dial updates.
  if (els.boostButton) {
    const available = racing && stage !== 'ready' && ride.speed > .8 &&
      (ride.damage ?? 0) < 1 && (ride.nitro ?? 1) > .05
    if (els.boostButton.hidden === available) els.boostButton.hidden = !available
  }
  if (state.frame % 6 !== 0) return
  if (els.limit && els.limit.hidden === racing) els.limit.hidden = !racing
  if (els.speedo.hidden === driving) els.speedo.hidden = !driving
  if (!driving) return
  const speed = mph(state.player.speed)
  els.speedo.firstChild.nodeValue = speed + ' '
  if (!els.gear || !els.nitro) return
  els.gear.hidden = els.nitro.hidden = ride?.kind !== 'car'
  if (els.gear.hidden) return
  els.gear.textContent = ride.speed < -.05 ? 'R' : String(ride.gear || 1)
  const level = Math.round((ride.nitro ?? 1) * 100)
  els.nitro.style.setProperty('--charge', level + '%')
  els.nitro.setAttribute('aria-valuenow', String(level))
  els.nitro.dataset.state = ride.boosting ? 'boost' : ride.draft ? 'draft' : level <= 5 ? 'empty' : ''
  if (racing) {
    // Local lanes, regular streets and divided avenues. This is street
    // guidance only; the race rules and police thresholds do not change.
    const road = roadGraph && nearestRoad(roadGraph, state.player.x, state.player.z).segment
    const limit = road?.local ? 15 : road?.lanes > 2 ? 35 : 25
    if (els.limit.textContent !== String(limit)) {
      els.limit.textContent = String(limit)
      els.limit.setAttribute('aria-label', 'Speed limit ' + limit + ' mph')
    }
    els.limit.dataset.over = String(speed > limit)
    els.speedo.style.setProperty('--pace', Math.min(270, speed * 270 / 150) + 'deg')
    els.boostButton.style.setProperty('--charge', level + '%')
  }
}

export function updateHud(dt, ride) {
  showGoal()
  updateStreet(dt)
  updateSpeedo(ride)
  if (arrivalTimer > 0) {
    arrivalTimer -= dt
    if (arrivalTimer <= 0 && els.district) els.district.hidden = true
  }
  if (toastTimer > 0) {
    toastTimer -= dt
    if (toastTimer <= 0) els.toast?.classList.remove('show')
  }
  if (els.clock && state.frame % 30 === 0) {
    // The city keeps Brooklyn time unless ?clock=local asks for the visitor's own.
    els.clock.textContent = clockText()
  }

  if (state.frame % 3 === 0) drawMinimap()
}

/** Tapes still out there, once the first has been found (game/tapes.js). */
function drawTapeMarkers(ctx, px, pz, cx, cy, scale, reach) {
  for (const tape of state.tapeMarkers || []) {
    const dx = tape.x - px, dz = tape.z - pz
    if (Math.hypot(dx, dz) > reach) continue
    const x = cx + dx * scale, y = cy + dz * scale
    ctx.fillStyle = '#23282f'; ctx.fillRect(x - 5, y - 3.5, 10, 7)
    ctx.fillStyle = '#e8692f'; ctx.fillRect(x - 3.5, y - 2.5, 7, 2.5)
    ctx.strokeStyle = '#f0e2bd'; ctx.lineWidth = 1; ctx.strokeRect(x - 5, y - 3.5, 10, 7)
  }
}

/** Where open gigs start (gold) and where coffee is (cream), from game/gigs.js and game/life.js. */
function drawLifeMarkers(ctx, px, pz, cx, cy, scale, reach) {
  // Street stories and regulars: a dot in their colour, ringed when there is something new to hear.
  for (const person of [...(state.storyMarkers || []), ...(state.regularMarkers || [])]) {
    const dx = person.x - px, dz = person.z - pz
    if (Math.hypot(dx, dz) > reach) continue
    const x = cx + dx * scale, y = cy + dz * scale
    ctx.fillStyle = person.accent || '#f0e2bd'
    ctx.beginPath(); ctx.arc(x, y, person.ready ? 3.2 : 2.4, 0, Math.PI * 2); ctx.fill()
    if (person.ready) { ctx.strokeStyle = person.accent || '#f0e2bd'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke() }
  }
  for (const cart of state.coffeeCarts || []) {
    const dx = cart.x - px, dz = cart.z - pz
    if (Math.hypot(dx, dz) > reach) continue
    ctx.fillStyle = '#f0e2bd'
    ctx.beginPath(); ctx.arc(cx + dx * scale, cy + dz * scale, 3, 0, Math.PI * 2); ctx.fill()
  }
  for (const gig of state.gigMarkers || []) {
    const dx = gig.x - px, dz = gig.z - pz
    if (Math.hypot(dx, dz) > reach) continue
    const x = cx + dx * scale, y = cy + dz * scale
    ctx.strokeStyle = '#f2bd45'; ctx.lineWidth = 2.5
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.stroke()
    ctx.fillStyle = '#f2bd45'
    ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill()
  }
}

function drawMinimap() {
  const canvas = els.minimapCanvas
  const ctx = mapContext
  if (!canvas || !ctx) return

  const w = canvas.width
  const h = canvas.height
  const cx = w / 2
  const cy = h / 2
  const radius = Math.min(w, h) * 0.455
  const worldRadius = state.mode === 'vehicle' ? state.player.mountMapRadius || 190 : 115
  const pixelsPerMetre = radius / worldRadius
  const px = state.player.x
  const pz = state.player.z
  const district = data.world?.districts?.find((item) => item.id === state.district)
  const accent = districtAccent(district?.id)

  ctx.clearRect(0, 0, w, h)
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.clip()

  ctx.fillStyle = '#101a24'
  ctx.fillRect(0, 0, w, h)
  const wash = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius)
  wash.addColorStop(0, accent + '2e')
  wash.addColorStop(1, '#07101800')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, w, h)

  // Room coordinates overlap Downtown. Show the room without modifying the
  // mission pin or rebuilding a street route from inside the building.
  if (state.interior) {
    roomMap = true
    // "Go to" means the street. In here it only reads once a job is running.
    if (els.objective) els.objective.hidden = !state.mission.active
    if (els.minimapNorth) els.minimapNorth.hidden = true
    drawRoom(ctx, state.interior, cx, cy, radius)
    ctx.restore()
    return
  }
  if (roomMap) {
    roomMap = false
    if (els.objective) els.objective.hidden = false
    if (els.minimapNorth) els.minimapNorth.hidden = false
    mapLabel(waypoint?.label || 'FREE ROAM')
    if (!waypoint && els.minimapDistance) els.minimapDistance.textContent = '-- M'
  }
  if (roadGraph?.segments) {
    // Two passes keep junctions clean: bright pavement/kerb beneath dark road.
    drawRoadPass(ctx, roadGraph.segments, px, pz, cx, cy, pixelsPerMetre, worldRadius, true)
    drawRoadPass(ctx, roadGraph.segments, px, pz, cx, cy, pixelsPerMetre, worldRadius, false)
  }

  const view = {
    x: px, z: pz, cx, cy, scale: pixelsPerMetre, radius, waypoint, cameraYaw: state.camera.yaw,
    driving: state.mode === 'vehicle' && (data.vehicles?.archetypes?.[state.player.vehicle]?.kind || 'car') === 'car',
    busy: state.mission.active || state.compliance.heat || waypoint?.source === 'gig',
  }
  if (waypoint?.source !== 'race') {
    drawTapeMarkers(ctx, px, pz, cx, cy, pixelsPerMetre, worldRadius)
    drawLifeMarkers(ctx, px, pz, cx, cy, pixelsPerMetre, worldRadius)
  }

  if (waypoint) {
    if (!routePoints.length || Math.hypot(px - routeOrigin.x, pz - routeOrigin.z) > 18) {
      rebuildRoute(px, pz)
    }
    // A gate or sidewalk turn can be much closer than the next route
    // refresh. Retire it as the player passes so the line stays ahead.
    while (routePoints.length > 2) {
      const bend = routePoints[1]
      if (Math.hypot(px - bend.x, pz - bend.z) > .9) break
      routePoints.shift()
    }
    drawRoute(ctx, cx, cy, pixelsPerMetre, px, pz)
  }
  const nearby = drawMapDetails(ctx, places, view)
  drawRaceRivals(ctx, view)
  if (waypoint) drawWaypoint(ctx, cx, cy, radius, pixelsPerMetre, px, pz)
  const dark = state.relayMarkers?.length
  if (dark) drawRelayMarkers(ctx, state.relayMarkers, { x: px, z: pz, cx, cy, radius, scale: pixelsPerMetre })
  drawPlayerArrow(ctx, cx, cy, state.player.yaw)

  ctx.restore()
  ctx.beginPath()
  ctx.arc(cx, cy, radius - 1, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
  ctx.lineWidth = 2
  ctx.stroke()

  const relays = dark ? ` ${dark} unlit ${dark === 1 ? 'relay' : 'relays'}.` : ''
  const local = nearby.filter(p => !p.edge), signs = nearby.filter(p => p.edge)
  const nearbyLabel = relays + (local.length ? ` Nearby: ${local.map(p => p.label).join(', ')}.` : '')
    + (signs.length ? ` Direction signs: ${signs.map(p => p.label).join(', ')}.` : '')
  if (waypoint) {
    const distance = routeDistance(px, pz)
    const rounded = distance >= 1000
      ? (distance / 1000).toFixed(1) + ' KM'
      : Math.max(0, Math.round(distance)) + ' M'
    if (els.minimapDistance) els.minimapDistance.textContent = rounded
    if (els.minimap) {
      els.minimap.setAttribute(
        'aria-label',
        `Local map. ${waypoint.label} waypoint, ${Math.round(distance)} metres away.` + nearbyLabel
      )
    }
  } else {
    els.minimap?.setAttribute('aria-label', 'Local map. Free roam.' + nearbyLabel)
  }
}

// The dance floor, bar and booth inside the club's shell.
const CLUB_FLOOR = { minX: -14, maxX: 14, minZ: -28, maxZ: 38 }

/** The room you are in, with the way out marked and named. */
function drawRoom(ctx, room, cx, cy, radius) {
  const club = room.id === 'club-floor'
  const { minX, maxX, minZ, maxZ } = club ? CLUB_FLOOR : room.bounds
  const { x: px, z: pz, yaw } = state.player
  const door = frontDoor(room)
  // Fits the round window, with the door clear of the distance below it.
  const k = Math.min(radius * 1.5 / Math.hypot(maxX - minX, maxZ - minZ), radius * 1.1 / (maxZ - minZ))
  const at = (x, z) => [cx + (x - (minX + maxX) / 2) * k, cy + radius * .35 + (z - maxZ) * k]
  const rect = (x, z, width, depth, color) => {
    ctx.fillStyle = color
    ctx.fillRect(...at(x, z), width * k, depth * k)
  }
  const dot = (x, z, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(...at(x, z), 4, 0, Math.PI * 2)
    ctx.fill()
  }
  const write = (text, x, y, color, size) => {
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.font = 'bold ' + Math.round(radius * size) + 'px Tahoma, sans-serif'
    ctx.fillText(text, x, y)
  }
  rect(minX, minZ, maxX - minX, maxZ - minZ, club ? '#413249' : '#2b3c4b')
  ctx.strokeStyle = '#d7c8ad'
  ctx.lineWidth = 3
  ctx.strokeRect(...at(minX, minZ), (maxX - minX) * k, (maxZ - minZ) * k)
  if (club) {
    rect(-7, -15, 14, 30, '#af4769')
    rect(-11, -6, 2, 24, '#ffc068')
    rect(-6, -24, 12, 4, '#63efd9')
    write('DJ', ...at(0, -17), '#fffbef', .15)
  }
  for (const spot of room.spots || []) dot(spot.x, spot.z, '#ffc068')

  // A job held in this room has its own stop, in the same coordinates.
  const yard = room.id === 'b-side' && room.doors?.find(d => d.id === 'yard')?.in
  const guide = yard && state.mission.active === 'crate-dig' && state.mission.data
    ? crateShopGuide(state.mission.data, state.mission.collectedIndexes) : null
  const spot = guide?.door === 'yard' ? yard : guide?.spot
  const stop = spot ? { ...spot, label: guide.label }
    : waypoint && state.mission.data?.interior === room.id ? waypoint : null
  if (yard) {
    const [x, z] = at(yard.x, minZ)
    ctx.fillStyle = spot === yard ? '#ffbd55' : '#63efd9'
    ctx.fillRect(x - radius * .28, z - radius * .16, radius * .56, radius * .2)
    write('YARD', x, z - radius * .005, '#0b1725', .16)
  }
  if (stop) dot(stop.x, stop.z, '#ff5e8a')
  const [doorX, wall] = at(door.x, maxZ)
  ctx.fillStyle = '#63efd9'
  ctx.fillRect(doorX - radius * .3, wall - 2, radius * .6, radius * .22)
  write(door.sign, doorX, wall - 2 + radius * .175, '#0b1725', .18)
  drawPlayerArrow(ctx, ...at(px, pz), yaw)

  const metres = (x, z) => Math.round(Math.hypot(px - x, pz - z))
  const out = metres(door.x, maxZ), booth = metres(0, -22)
  if (els.minimapDistance) {
    els.minimapDistance.textContent = club ? 'DJ ' + booth + ' M' : (stop ? metres(stop.x, stop.z) : out) + ' M'
  }
  mapLabel(club ? 'THE CLUB' : stop?.label || door.sign)
  els.minimap?.setAttribute('aria-label', club
    ? 'Club floor. Booth ' + booth + ' metres away. Exit at the south end.'
    : room.name + '. ' + (stop ? stop.label + ' ' + metres(stop.x, stop.z) + ' metres away. ' : '') + 'Exit ' + out + ' metres away.')
}

function drawRoadPass(ctx, segments, px, pz, cx, cy, scale, worldRadius, pavement) {
  for (const segment of segments) {
    const margin = segment.halfWidth + (roadGraph.sidewalkWidth || 0) + 6
    const minX = Math.min(segment.ax, segment.bx) - margin
    const maxX = Math.max(segment.ax, segment.bx) + margin
    const minZ = Math.min(segment.az, segment.bz) - margin
    const maxZ = Math.max(segment.az, segment.bz) + margin
    if (maxX < px - worldRadius || minX > px + worldRadius ||
        maxZ < pz - worldRadius || minZ > pz + worldRadius) continue

    ctx.beginPath()
    ctx.moveTo(cx + (segment.ax - px) * scale, cy + (segment.az - pz) * scale)
    ctx.lineTo(cx + (segment.bx - px) * scale, cy + (segment.bz - pz) * scale)
    ctx.lineCap = 'square'
    ctx.lineJoin = 'miter'
    if (pavement) {
      ctx.strokeStyle = '#d7c8ad'
      ctx.lineWidth = Math.max(4, (segment.halfWidth * 2 + (roadGraph.sidewalkWidth || 0) * 2) * scale)
    } else {
      ctx.strokeStyle = '#394d5c'
      ctx.lineWidth = Math.max(2, segment.halfWidth * 2 * scale)
    }
    ctx.stroke()
    if (segment.bulb) {
      ctx.beginPath()
      ctx.arc(cx + (segment.bx - px) * scale, cy + (segment.bz - pz) * scale, (segment.bulb + (pavement ? 1 : 0)) * scale, 0, Math.PI * 2)
      ctx.fillStyle = ctx.strokeStyle
      ctx.fill()
    }
  }
}

function drawWaypoint(ctx, cx, cy, radius, scale, px, pz) {
  const dx = waypoint.x - px
  const dz = waypoint.z - pz
  const distance = Math.hypot(dx, dz)
  const ux = distance > 0.001 ? dx / distance : 0
  const uy = distance > 0.001 ? dz / distance : -1
  const markerDistance = Math.min(distance * scale, radius - 16)
  const mx = cx + ux * markerDistance
  const my = cy + uy * markerDistance
  const pin = waypoint.source === 'map' && places.find(p => isDriverPin(p.kind) && p.x === waypoint.x && p.z === waypoint.z)
  if (pin) {
    ctx.save()
    ctx.strokeStyle = '#fff6d6'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(mx, my, 14, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    drawDriverPin(ctx, pin.kind, mx, my)
    return
  }

  ctx.save()
  ctx.beginPath()
  ctx.arc(mx, my, 10, 0, Math.PI * 2)
  ctx.fillStyle = '#ff3d8a'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#fff6d6'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(mx, my, 3.5, 0, Math.PI * 2)
  ctx.fillStyle = '#ffc23a'
  ctx.fill()
  ctx.restore()
}

function rebuildRoute(px, pz) {
  routeOrigin = { x: px, z: pz }
  if (!waypoint) {
    routePoints = []
    return
  }
  routePoints = planRoute(roadGraph, { x: px, z: pz }, waypoint, {
    collision: routeWorld,
    clear: (a, b) => openGround(routeWorld, a, b),
    keep: routePoints,
  })
}

/** The route the minimap is drawing, from the player to the waypoint. */
export function currentRoute() {
  return routePoints.map((point) => ({ x: point.x, z: point.z }))
}

function drawRoute(ctx, cx, cy, scale, px, pz) {
  if (routePoints.length < 2) return
  const points = [{ x: px, z: pz }, ...routePoints.slice(1)]
  for (const [color, width] of [['rgba(12, 15, 24, 0.9)', 8], ['#ffc23a', 4]]) {
    ctx.beginPath()
    for (let i = 0; i < points.length; i++) {
      const x = cx + (points[i].x - px) * scale
      const y = cy + (points[i].z - pz) * scale
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
}

function routeDistance(px, pz) {
  if (!waypoint) return 0
  if (routePoints.length < 2) return Math.hypot(waypoint.x - px, waypoint.z - pz)
  const points = [{ x: px, z: pz }, ...routePoints.slice(1)]
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
  }
  return total
}

function drawPlayerArrow(ctx, cx, cy, yaw) {
  const vx = Math.sin(yaw)
  const vy = Math.cos(yaw)
  const sx = -vy
  const sy = vx
  const tipX = cx + vx * 12
  const tipY = cy + vy * 12
  const baseX = cx - vx * 7
  const baseY = cy - vy * 7

  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(baseX + sx * 7, baseY + sy * 7)
  ctx.lineTo(baseX - sx * 7, baseY - sy * 7)
  ctx.closePath()
  ctx.fillStyle = '#39e6ff'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#fff'
  ctx.stroke()
}

/** Formats a mission objective line from missions.json templates. */
export function objectiveText(kind, vars = {}) {
  const tpl = data.missions.templates[kind]
  if (!tpl) return ''
  return tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
}
