import { initHicks } from './hicks.js'
import { hookClearance } from './hicks-core.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import * as THREE from 'three'
import { state, data, device } from '../engine/state.js'
import { player, enterVehicle, teleportPlayer } from './player.js'
import { onUpperLevel } from './loft-controls-core.js'
import { resetInput, input } from '../engine/input.js'
import { initGarageShop } from './garage.js'
import { fitGarageParts } from './garage-delivery.js'
import { lifeProfile } from './life.js'
import { raceFormat } from './street-meet-core.js'
import { cam, setCameraMode } from '../engine/camera.js'
import { createVehicleVfx } from '../engine/vehicle-vfx.js'
import { setWaypoint, toast } from './hud.js'
import { createSprint, stepSprint, createHandheld, stepHandheld, garageCar, garageAccess } from './side-activities-core.js'

let garage,
  panel,
  shop,
  marker,
  sprint,
  finishSeen = false,
  best = null
let handheld = createHandheld(),
  direction = 0,
  screen,
  status,
  startButton
const handheldOwners = new Map()
let handheldPointer = null, handheldTarget = null
function resetHandheldInput() { direction = 0; handheldOwners.clear(); handheldPointer = null; handheldTarget = null }
let garagePoint, cars, launchPoint, route, curb, freeToShop
let vehicleVfx
export function sideActivityOpen() {
  return !!garage?.open
}

export function initSideActivities(scene, vehicles, { graph, freeDrive, resetClock, collision, materials, atlas }) {
  cars = vehicles
  for (const ride of vehicles) if (ride.id === 'crib-car') fitGarageParts(ride, lifeProfile())
  vehicleVfx = createVehicleVfx(scene)
  const config = data.world.sideActivities
  garagePoint = config.garage
  launchPoint = config.sprint.start
  route = config.sprint.route
  marker = new THREE.Mesh(
    new THREE.TorusGeometry(7, 0.18, 5, 24),
    new THREE.MeshBasicMaterial({ color: '#a4fce3', transparent: true, opacity: 0.8, depthWrite: false })
  )
  marker.rotation.x = Math.PI / 2
  marker.visible = false
  scene.add(marker)
  panel = document.createElement('div')
  panel.id = 'side-activities'
  // The separate desktop shortcut stays hidden on phones. At spawn,
  // the ordinary gold action opens the same garage dialog.
  panel.innerHTML =
    '<button type="button" id="garage-open" hidden aria-keyshortcuts="G">Crib Garage<span class="kbd-hint"> · G</span></button><div id="sprint-status" role="status"></div><button type="button" id="sprint-cancel" hidden>End sprint</button>'
  document.body.append(panel)
  const available = racing => !sprint && !onUpperLevel(state) && !state.mission.active && !state.interior && freeDrive(racing)
  const hicks = initHicks({ scene, graph, vehicles, panel, available, resetClock, collision, materials, atlas })
  freeToShop = () => !hicks.active() && !hicks.streets?.active() && available()
  curb = document.createElement('button')
  curb.id = 'garage-service'
  curb.hidden = true
  curb.textContent = 'Crib Garage · Shop'
  curb.addEventListener('click', openGarage)
  panel.append(curb)
  panel.querySelector('#garage-open').addEventListener('click', openGarage)
  panel.querySelector('#sprint-cancel').addEventListener('click', () => {
    sprint = null
    marker.visible = false
    setWaypoint(null)
    toast('Sprint ended. Free roam.')
    updateSideActivities(0)
  })
  garage = document.createElement('dialog')
  garage.id = 'crib-garage'
  garage.setAttribute('aria-labelledby', 'garage-title')
  garage.innerHTML = `<header><div><small>SALES / REPAIRS / CUSTOMS</small><h2 id="garage-title">The Crib Garage</h2></div><button type="button" id="garage-close" aria-label="Return to World">×</button></header>
    <div id="garage-showroom"></div>
    <p id="garage-note" role="status"></p>
    <div id="garage-parts"><h3>Performance</h3></div>
    <fieldset id="garage-finish"><legend>House specials · Free</legend><div id="garage-paints"></div>
      <button type="button" id="garage-tune">Fit street tires</button></fieldset>
    <div id="garage-runs">
    <section id="garage-events"><h3>Race the field</h3><p>Start here or pull up to the red smoke on the street.</p></section>
    <section><h3>Harbor Sprint</h3><p>Six checkpoints. 90 seconds. Your customized car moves to the start. Follow the mint rings; brake before corners.</p><button type="button" id="garage-race">Start street time trial</button></section>
    <section><h3>Hicks Hook</h3><p>Take this car to the water. Loop either way around amber, straighten up at the mint bars and beat your time back to the line.</p><button type="button" id="garage-hook">Run Hicks Hook</button></section>
    <section id="garage-streets"><h3>Head to head</h3><p>Win on each route, in a duel or against the field, to unlock the Nightline coupe on your phone.</p></section></div>
    <details id="glovebox"><summary>Open the glovebox</summary><div class="pocket-console"><div class="pocket-label">RAF PORTABLE · 01</div><canvas width="480" height="272" aria-label="Night Shift hover racer. Drag to steer, or use arrow buttons."></canvas><p id="pocket-status" role="status">NIGHT SHIFT · an original WipEout-inspired hover run. Survive 60 seconds. ${device.touch ? 'Drag the screen or hold the buttons to steer.' : 'Drag the screen, use arrow keys, or hold the buttons to steer.'}</p><div class="pocket-controls"><button type="button" id="pocket-left" aria-label="Steer handheld left">◀</button><button type="button" id="pocket-start">Play Night Shift</button><button type="button" id="pocket-pause">Pause run</button><button type="button" id="pocket-right" aria-label="Steer handheld right">▶</button></div></div></details>`
  shop = initGarageShop(garage, { scene, vehicles, materials, atlas, collision }, ride => {
    closeGarage()
    teleportPlayer(ride.x, ride.z, ride.yaw)
    enterVehicle(ride)
    setCameraMode('chase')
    resetClock()
  })
  const races = hicks.streets ? [...hicks.streets.list(), ...hicks.streets.events()] : []
  for (const race of races) {
    const button = document.createElement('button')
    button.type = 'button'
    const pack = race.cars > 2
    if (pack) {
      button.innerHTML = '<span></span><b>Race ›</b>'
      const details = button.querySelector('span')
      details.textContent = race.name
      const format = document.createElement('small')
      format.textContent = raceFormat(race)
      details.append(format)
    } else button.textContent = race.name + ' · $' + race.prize
    button.addEventListener('click', () => {
      const ride = shop.take()
      if (!ride) return
      closeGarage()
      race.start(false, ride)
    })
    garage.querySelector(pack ? '#garage-events' : '#garage-streets').append(button)
  }
  document.body.append(garage)
  screen = garage.querySelector('canvas')
  status = garage.querySelector('#pocket-status')
  startButton = garage.querySelector('#pocket-start')
  garage.querySelector('#garage-close').addEventListener('click', closeGarage)
  garage.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeGarage()
  })
  garage.addEventListener('keydown', (event) => {
    event.stopPropagation()
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault()
      if (handheld.phase === 'playing') handheldOwners.set(event.code, event.code === 'ArrowLeft' ? -1 : 1)
    }
  })
  garage.addEventListener('keyup', (event) => {
    event.stopPropagation()
    handheldOwners.delete(event.code)
  })
  garage.addEventListener('close', () => {
    resetHandheldInput()
    resetInput()
  })
  garage.querySelector('#glovebox').addEventListener('toggle', (event) => {
    if (!event.target.open) resetHandheldInput()
  })
  for (const [id, value] of [
    ['pocket-left', -1],
    ['pocket-right', 1],
  ]) {
    const button = garage.querySelector('#' + id)
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault()
      if (handheld.phase !== 'playing' || event.button !== 0) return
      button.setPointerCapture(event.pointerId)
      handheldOwners.set(event.pointerId, value)
    })
    for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'])
      button.addEventListener(kind, (event) => handheldOwners.delete(event.pointerId))
  }
  screen.style.touchAction = 'none'
  const steerScreen = (event) => {
    const rect = screen.getBoundingClientRect()
    handheldTarget = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width * 480 - 240) / 170))
  }
  screen.addEventListener('pointerdown', (event) => {
    if (handheld.phase !== 'playing' || handheldPointer !== null || event.button !== 0) return
    event.preventDefault(); handheldPointer = event.pointerId; screen.setPointerCapture(event.pointerId); steerScreen(event)
  })
  screen.addEventListener('pointermove', (event) => { if (event.pointerId === handheldPointer) steerScreen(event) })
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) screen.addEventListener(kind, (event) => {
    if (event.pointerId === handheldPointer) { handheldPointer = null; handheldTarget = null }
  })
  startButton.addEventListener('click', () => {
    handheld = createHandheld()
    handheld.phase = 'playing'
    resetHandheldInput()
    startButton.textContent = 'Restart run'
    screen.focus()
  })
  garage.querySelector('#pocket-pause').addEventListener('click', () => {
    if (handheld.phase === 'playing') handheld.phase = 'paused'
    else if (handheld.phase === 'paused') handheld.phase = 'playing'
    resetHandheldInput()
    drawHandheld()
  })
  screen.tabIndex = 0
  garage.querySelector('#garage-hook').addEventListener('click', () => {
    if (!available()) { toast('Finish the job and let the heat cool first.'); return }
    const vehicle = shop.take()
    if (!vehicle) return
    closeGarage()
    hicks.start(vehicle)
  })
  garage.querySelector('#garage-race').addEventListener('click', () => {
    const vehicle = shop.take()
    if (!vehicle) return
    const grid = { ...launchPoint, mesh: vehicle.mesh, yaw: Math.PI / 2 }
    const bodies = actorCollisionBodies(scene.children, grid.x, grid.z, vehicle.mesh, 10)
    if (!hookClearance(grid, bodies)) {
      garage.querySelector('#garage-note').textContent = 'Harbor start blocked. Try a different race or clear the lane.'
      garage.querySelector('#garage-note').scrollIntoView({ block: 'nearest' })
      return
    }
    hicks.clear()
    vehicle.x = grid.x
    vehicle.z = grid.z
    vehicle.yaw = grid.yaw
    vehicle.speed = 0
    vehicle.nitro = 1
    vehicle.lateral = 0
    vehicle.angularVel = 0
    teleportPlayer(vehicle.x, vehicle.z, vehicle.yaw)
    enterVehicle(vehicle)
    setCameraMode('chase')
    sprint = createSprint(route, config.sprint.seconds)
    finishSeen = false
    setWaypoint(route[0], 'HARBOR SPRINT · 1/6')
    closeGarage()
  })
  window.addEventListener('keydown', (event) => {
    if (
      event.code !== 'KeyG' ||
      !state.ready ||
      document.getElementById('view')?.inert ||
      event.repeat ||
      garage.open ||
      /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)
    )
      return
    if (canVisit()) {
      event.preventDefault()
      openGarage()
    }
  })
  window.addEventListener('blur', resetHandheldInput)
  window.addEventListener('resize', resetHandheldInput)
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetHandheldInput() })
  drawHandheld()
  function clear() {
    hicks.clear()
    // A save load can also interrupt Harbor Sprint. Leave the new route intact.
    sprint = null
    marker.visible = false
    panel.querySelector('#sprint-cancel').hidden = true
    panel.querySelector('#sprint-status').textContent = ''
    curb.hidden = true
  }
  return { ...hicks, clear, available, garageContext, openGarage }
}
function canVisit() {
  return (
    garagePoint &&
    !onUpperLevel(state) &&
    !state.paused &&
    !state.interior &&
    Math.hypot(state.player.x - garagePoint.x, state.player.z - garagePoint.z) < garagePoint.radius &&
    freeToShop()
  )
}
function garageContext() {
  if (!garageAccess(canVisit(), device.touch, state.mode).action) return null
  return { kind: 'garage', label: 'GARAGE', prompt: 'CRIB GARAGE' }
}
function openGarage() {
  if (!canVisit()) return
  resetInput()
  const near = garageCar(cars, player.vehicle, state.player, garagePoint)
  const visiting = near && !near.missionId && (near === player.vehicle || near.driven)
  shop.open(visiting ? near : cars.find(c => c.id === 'crib-car'))
  garage.showModal()
  garage.scrollTop = 0
  garage.querySelector('#garage-close').focus()
}
function closeGarage() {
  if (handheld.phase === 'playing') handheld.phase = 'paused'
  garage.close()
  resetHandheldInput()
  resetInput()
  document.querySelector('#view')?.focus()
}
export function updateSideActivities(dt) {
  if (!panel) return
  if (!garage.open) vehicleVfx(player.vehicle, dt, state.stats.quality, !cam.reducedMotion && cam.feelIntensity > 0, input.handbrake)
  panel.querySelector('#garage-open').hidden = !garageAccess(canVisit(), device.touch, state.mode).shortcut
  const atCurb = device.touch && player.vehicle?.kind === 'car' && Math.abs(player.vehicle.speed) < .8 &&
    Math.hypot(player.vehicle.x - garagePoint.x, player.vehicle.z - garagePoint.z) < 9 && canVisit()
  if (curb.hidden === atCurb) curb.hidden = !atCurb
  if (garage.open) {
    if (garage.querySelector('#glovebox').open) {
      direction = Math.max(-1, Math.min(1, [...handheldOwners.values()].reduce((sum, value) => sum + value, 0)))
      if (handheldTarget !== null && dt > 0) direction = Math.max(-1, Math.min(1, (handheldTarget - handheld.x) / (Math.min(dt, .05) * 2.5)))
      stepHandheld(handheld, direction, dt)
      drawHandheld()
    }
    return
  }
  const label = panel.querySelector('#sprint-status'),
    cancel = panel.querySelector('#sprint-cancel')
  cancel.hidden = !sprint
  if (!sprint) {
    label.textContent = ''
    return
  }
  const previous = sprint.checkpoint
  stepSprint(sprint, state.player, dt, state.mode === 'vehicle' && player.vehicle?.kind === 'car')
  cancel.dataset.stage = sprint.status
  const target = route[sprint.checkpoint]
  if (sprint.status === 'racing' && target) {
    marker.visible = true
    marker.position.set(target.x, 1.1, target.z)
    label.textContent = `${device.touch ? 'Sprint' : 'HARBOR SPRINT'} · ${sprint.checkpoint}/6 · ${(sprint.limit - sprint.elapsed).toFixed(1)}s`
    if (previous !== sprint.checkpoint) {
      setWaypoint(target, `HARBOR SPRINT · ${sprint.checkpoint + 1}/6`)
      toast('Checkpoint!')
    }
  } else if (!finishSeen) {
    finishSeen = true
    marker.visible = false
    setWaypoint(null)
    if (sprint.status === 'won') best = best === null ? sprint.elapsed : Math.min(best, sprint.elapsed)
    label.textContent =
      sprint.status === 'won'
        ? `FINISH · ${sprint.elapsed.toFixed(1)}s · session best ${best.toFixed(1)}s`
        : 'SPRINT ENDED · return to the garage to retry'
  }
}
function drawHandheld() {
  const ctx = screen.getContext('2d'),
    t = handheld.time
  ctx.fillStyle = '#080d20'
  ctx.fillRect(0, 0, 480, 272)
  const sky = ctx.createLinearGradient(0, 0, 0, 150)
  sky.addColorStop(0, '#0d1531')
  sky.addColorStop(1, '#713866')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 480, 125)
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = '#1a2139'
    ctx.fillRect(i * 27, 70 - ((i * 17) % 50), 21, 65 + ((i * 17) % 50))
    ctx.fillStyle = '#ae78a9'
    ctx.fillRect(i * 27 + 5, 80 - ((i * 17) % 50), 3, 9)
  }
  ctx.fillStyle = '#1b2b46'
  ctx.beginPath()
  ctx.moveTo(195, 110)
  ctx.lineTo(285, 110)
  ctx.lineTo(470, 272)
  ctx.lineTo(10, 272)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#55efd5'
  ctx.lineWidth = 2
  for (const x of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(240 + x * 45, 110)
    ctx.lineTo(240 + x * 230, 272)
    ctx.stroke()
  }
  for (let i = 0; i < 12; i++) {
    const z = ((i / 12 + t * 0.5) % 1) ** 2,
      y = 110 + z * 162,
      w = 45 + 185 * z
    ctx.strokeStyle = '#38607a'
    ctx.beginPath()
    ctx.moveTo(240 - w, y)
    ctx.lineTo(240 + w, y)
    ctx.stroke()
  }
  for (const item of handheld.obstacles) {
    const z = 1 - item.z,
      y = 110 + z * z * 146,
      w = 8 + z * 23,
      x = 240 + item.x * (45 + z * z * 175)
    ctx.fillStyle = '#fb887d'
    ctx.fillRect(x - w, y - w, w * 2, w)
    ctx.fillStyle = '#ffd3a8'
    ctx.fillRect(x - w, y - w, w * 2, 3)
  }
  const x = 240 + handheld.x * 170
  ctx.fillStyle = handheld.cooldown > 0 ? '#fff0b7' : '#a5fff0'
  ctx.beginPath()
  ctx.moveTo(x, 218)
  ctx.lineTo(x + 18, 252)
  ctx.lineTo(x, 244)
  ctx.lineTo(x - 18, 252)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#7cb3ff'
  ctx.fillRect(x - 5, 246, 10, 12 + Math.sin(t * 30) * 4)
  ctx.fillStyle = '#e4ffed'
  ctx.font = '13px monospace'
  ctx.fillText(`SHIELD ${handheld.shield}    ${Math.floor(t)} / 60    ${handheld.score} PTS`, 14, 22)
  garage.querySelector('#pocket-pause').textContent = handheld.phase === 'paused' ? 'Resume run' : 'Pause run'
  garage.querySelector('#pocket-pause').disabled = !['playing', 'paused'].includes(handheld.phase)
  if (handheld.phase === 'paused') status.textContent = 'Paused. Your run will wait.'
  if (handheld.phase === 'playing')
    status.textContent = device.touch ? 'Dodge the coral barriers. Drag to steer, or hold ◀ ▶.' : 'Dodge the coral barriers. Drag to steer, or use arrow keys / ◀ ▶.'
  else if (handheld.phase === 'won' || handheld.phase === 'lost') {
    status.textContent = `${handheld.phase === 'won' ? 'RUN COMPLETE' : 'SIGNAL OUT'} · ${handheld.score} points`
    startButton.textContent = 'Play again'
  }
}
