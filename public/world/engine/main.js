import { initNightSchool } from '../game/night-school.js'
import { navigationMap } from '../game/waterfront-map.js'
import { createFirstFrameGate, recoveryFor } from './boot-recovery.js'
import { createHostActivity } from './host-activity-core.js'
import { createStreetCombat } from '../game/street-combat.js'
import { buildSkateRails } from '../gen/skate-park.js'
import { buildBlueLoft, buildFlock } from '../gen/blue-loft.js'
import { LOFT } from '../game/loft-layout-core.js'
import { initLoftKeeper, loftKeeperContext, talkToKeeper, updateLoftKeeper, isKeeperOpen, keeperPoseChanged, closeKeeper, loftSnapshot } from '../game/loft-keeper.js'
import { apartmentContext, loftHint, onUpperLevel, windowArrival } from '../game/loft-controls-core.js'
import { apartmentEntrance } from '../gen/apartment.js'
import { riverLanding, riverArrival, riverContext } from '../game/landing-core.js'
import { createRiverTrip } from '../game/landing.js'
/**
 * RAFFI WORLD — boot and main loop.
 *
 * Load data → paint atlas → compile the city → hand control to the player.
 * The engine is a compiler for /data; if you want a different city, edit JSON.
 */

import {
  state, data, query, device, bus, loadData, initState,
  districtAt, gradeForHour, currentHour, clamp,
} from './state.js'
import { askForLight, fadeLight } from './atmosphere-core.js'
import { initRenderer, initMaterials, applyGrade, refreshDusk, resize, renderFrame, gfx, getQuality, cycleQuality, setQuality, feedQualityGovernor } from './render.js'
import {
  initCamera, updateCamera, rotateView, setPinch, cam,
  cycleCameraMode, getCameraMode, setCameraMode, alignShopView, orbitView, getDrivingView, setDrivingView, setReducedMotion,
} from './camera.js'
import { initInput, updateInput, updateBoardInput, updateTraversalInput, endInputFrame, input, consume, resetInput, setActionLabel, setSecondLabel, setCamLabel } from './input.js'
import { CollisionWorld, resolveCircle, moveCircle, clampToBounds, slideStats } from './physics.js'
import { updateBoardHud } from '../game/skate-hud.js'
import { PROP_REACTIONS, feelSnapshot, feelState, setFeelIntensity, updateFeel, feelPunch } from '../game/feel.js'
import { bumpReaction, landJab, scrapLine, startScrap, temperament } from '../game/scrap-core.js'
import { KNOCKDOWN, knockdownLine, shouldKnockDown, startKnockdown, knockdownEnds } from '../game/knockdown-core.js'
import { updatePropWobble } from './prop-wobble.js'
import { impactDust, drawParticles, smokeLight } from './impact-particles.js'
import { initWreckBits, updateWreckBits, wreckBitCount } from './wreck-bits.js'
import { foundTapes, initTapes, tapesSnapshot, updateTapes } from '../game/tapes.js'
import { dialStops, nextStop } from '../game/tapes-core.js'
import { initStreetStories, streetStoriesSnapshot, streetStoryContext, talkToStreetStory, updateStreetStories } from '../game/street-stories.js'
import { buildAtlas } from '../gen/atlas.js'
import { buildWorld } from '../gen/world.js'
import { parkingPose, trafficBodiesOverlap, trafficEnvelope } from '../game/traffic-core.js'
import { findOpenSpots } from '../gen/blocks.js'
import { nearestRoad } from '../gen/roads.js'
import { makeRng } from './state.js'
import {
  initPlayer, updatePlayer, updateCoastingCars, setCarContact, settlePlayerContacts, spawnVehicle, contextAction, movementPrompt,
  enterVehicle, exitVehicle, teleportPlayer, plantFeet, player, carHitCount,
  isBoardTrickActive,
} from '../game/player.js'
import {
  initHud, updateHud, streetSnapshot, setCompliance, radioReads, setRadio, setWaypoint, setObjective, getWaypoint, currentRoute,
  setInteractionPrompt, toast,
} from '../game/hud.js'
import { initHudContext, updateHudContext } from '../game/hud-context.js'
import { touchActions } from '../game/touch-controls-core.js'
import { initFullscreen } from './fullscreen.js'
import {
  initDialogue, queueDialogue, updateDialogueFrame, advanceDialogue, choosingReply, chooseReply,
  isDialogueBlocking, dismissDialogue,
} from '../game/dialogue.js'
import {
  initMissions, updateMissions, finaleOpen, dismissFinale, missionContext, patchContext, practicePatch, penaltyContext, rehearse, startMission,
  focusFirstMission, nextReceiver, pointToMission, missionSnapshot, startMissionById, confirmMissionBriefing,
  missionWantsAction, missionActionLabel, noteMissionKick, noteAimLane,
  completeCrateQuest, failMissionForArrest, leaveMissionRoom, stationOpen, workContext, askForWork,
} from '../game/missions.js'
import { shootoutCamera } from '../game/shootout-view.js'
import { updateStations } from '../game/stations.js'
import { initDominoes } from '../game/dominoes.js'
import { initNeighbors } from '../game/bedford-neighbors.js'
import { nightOn, repainted, songPulse } from '../game/blackout.js'
import { waveOpen } from '../game/blackout-view.js'
import { isPartySet, partyContext, partyView, playEncore, stepParty } from '../game/block-party.js'
import { updateCityPower } from './city-power.js'
import { panelOpen, panelView, updatePanel } from '../game/panel.js'
import { digSnapshot, enterShop, initDig, shopSpotContext, updateDig, useShopSpot } from '../game/dig.js'
import { initRegulars, regularContext, regularsSnapshot, takeOffer, talkToRegular, updateRegulars } from '../game/regulars.js'
import { initSideActivities, updateSideActivities, sideActivityOpen } from '../game/side-activities.js'
import { startConversation } from '../game/neighbor-chat.js'
import { soundHorn, neighborContext, bumpAside } from '../game/npc-sim.js'
import { beatenCars, carContact, corneringLoad, crashSnapshot, initCrashes, leanOnCar, settleContact, updateCrashes } from '../game/crashes.js'
import { holdsCar, initLightRides, pushLight, updateLightRides } from '../game/light-rides.js'
import { initTraffic, updateTraffic, updateTrafficCabins, trafficSnapshot } from '../game/traffic.js'
import { prepareDriver, beginDriverHandoff } from './driver-handoff.js'
import { CRATE_QUEST_MESSAGE, crateQuestContext, isCrateQuestReturn } from '../game/crate-quest-core.js'
import {
  initInteriors, enterInterior, exitInterior, interiorDoorContext, interiorSnapshot, activeInterior, interiorById, streetGrade,
} from '../game/interiors.js'
import {
  initCompliance, updateCompliance, setComplianceTier, complianceSnapshot, addHeat,
} from '../game/compliance.js'
import { POLICE, arrestFine, impactHeat } from '../game/police-core.js'
import { initCarDamage, updateCarDamage, carDamageSnapshot, debugCrashCar } from '../game/car-damage.js'
import { chaseNoise,
  initPursuit, updatePursuit, onComplianceCleared, onComplianceTierChange,
  pursuitSnapshot, pursuitBlocksControl, pursuerNear,
} from '../game/pursuit.js'
import { initDebug, updateDebugCamera, updateDebugReadout, debugState, exposeAuditApi } from './debug.js'
import { updateOpaqueFogCull } from './cull-opaque.js'
import { setFootstepRoads, unlockAudio, updateAudio, setAudioActive, audioBeat, audioSnapshot, toggleMute, playSfx, setHostMusicPlaying, requestMusicFocus, resetAudioTransport, getVolume, getOutputVolume, setVolume } from './audio.js'
import { hostPlaysStation } from './audio-core.js'
import { initWorldMap, showWorldMap, hideWorldMap, isWorldMapOpen } from '../game/world-map.js'
import { initCheats, showCheats, hideCheats, cheatsOpen } from '../game/cheats.js'
import { initPhone, showPhone, hidePhone, isPhoneOpen, setPhoneUnread, setNotesUnread } from '../game/phone.js'
import { fieldNotesSnapshot, initFieldNotes, updateFieldNotes } from '../game/field-notes.js'
import { initLabFronts, labFrontContext, labFrontsSnapshot } from '../game/lab-fronts.js'
import { ARCADE, arcadeContext, arcadeStop } from '../game/arcade-core.js'
import { initLastRecord, raceCabinetContext, lastRecordContext, openFlyerTag, isFlyerTagOpen, requestRace } from '../game/last-record.js'
import { initArcade } from '../game/arcade.js'
import { initNewsstand, newsstandContext, updateNewsstand } from '../game/newsstand.js'
import { initOdettes, odettesSnapshot, stepOdettes } from '../game/odettes.js'
import { handoffsSnapshot, initHandoffs, stepHandoffs } from '../game/handoffs.js'
import { harborMeterSnapshot, initGrounds, stepHarborMeter } from '../game/grounds.js'
import { cinemaSnapshot, downtownSnapshot, initDowntown, stepDowntown } from '../game/downtown.js'
import { initStorefronts, updateStorefronts, storefrontContext, storefrontsSnapshot } from '../game/storefronts.js'
import { initShops, shopContext, openShop, hideShop, isShopOpen, updateShops, shopsSnapshot } from '../game/shops.js'
import { initUpstate, rideTrain, digContext, dig, upstateSnapshot } from '../game/upstate.js'
import { initDjGig, boothContext, startSet, endSet, isSetOpen, updateDjGig, patioSets, djSnapshot } from '../game/dj-gig.js'
import { boothView, clubContext, enterClub, leaveClub, playClub, updateClub, danceBeat } from '../game/club.js'
import { liveFloor, initSetTime, isSetTimeOpen, updateSetTime, setTimeSnapshot, debugPlaySetTime, debugSetTimePress } from '../game/set-time.js'
import { initLife, updateLife, coffeeContext, buyCoffee, lifeSnapshot, notePhoto, pay, payFine, walletCash } from '../game/life.js'
import { initGigs, updateGigs, gigContext, startGig, dropGig, gigSnapshot } from '../game/gigs.js'
import { initPhoto, showPhoto, hidePhoto, isPhotoOpen, photoCamera, snapPhoto, photoSnapshot } from '../game/photo.js'
import { initRideCue, updateRideCue } from '../game/ride-cue.js'
import { initPoliceCallouts, updatePoliceCallouts, policeCalloutSnapshot } from '../game/police-callouts.js'
import { createPlayerCharacter } from './player-character.js'
import { initWardrobe, dressCharacter, wardrobeSnapshot } from '../game/wardrobe.js'
import { createNearCharacters } from './near-characters.js'
import { prepareHeroVehicle } from './hero-vehicle.js'
import { prepareUrbanSurfaces, addUrbanProps } from './urban-assets.js'
import { createActorBatcher } from './actor-batching.js'
import { createFixedClock, interpolatePlayer } from './fixed-step.js'
import { createRenderPoses } from './render-poses.js'
import { initSaves, saveGame, loadGame, saveSlots, updateSaves, saveStatus } from '../game/saves.js'
import { initStory, storyContext, openStory, closeStory, updateStory, isStoryOpen, isStoryPerforming, storySnapshot, focusStory } from '../game/story.js'
import { initSports, registerSport, sportsContext, openSports, isSportsOpen, updateSports, sportsSnapshot } from '../game/sports.js'
import { createTennis } from '../game/sports-tennis.js'
import { createSoccer } from '../game/sports-soccer.js'
import { createBoxing } from '../game/sports-boxing.js'
import { initPrintStudio, printStudioContext, openPrintStudio, isPrintStudioOpen, updatePrintStudio, printStudioSnapshot } from '../game/print-studio.js'
import { initSaveMenu, showSaveMenu, hideSaveMenu } from '../game/save-menu.js'
import {
  initReplay, disposeReplay, beginRecordingRun, endRecordingRun,
  startRewindCompare, stopCompare, updateReplay, hasValidRun,
  getReplayPhase, getLastMetrics, replaySnapshot,
} from '../game/replay.js'

import { HICKS_TAPE, readHicksTape } from '../game/hicks-tape-core.js'

let hicks
let pendingHicks = false
let pendingCard = query.card
const embedded = window.parent !== window
const host = createHostActivity(!embedded || window.frameElement?.getAttribute('aria-hidden') !== 'true')
let graphicsFailed = false
const firstFrame = createFirstFrameGate(window, () => host.active, () => graphicsFailed)
let behindAt = -Infinity
let actorBatcher = null
let playerCharacter = null
let nearCharacters = null
let streetCombat = null
let presentationTier = null
let pausedFrameDirty = true
let gameStarted = false
let pendingCheat = null
let lastCheatRequest = 0
const simulation = createFixedClock()
const renderPoses = createRenderPoses()
let previousPlayer = null
window.addEventListener('message', (event) => {
  if (event.origin === location.origin && event.source === window.parent && event.data?.type === 'raffi-world:cheats') {
    const value = event.data
    if (Object.keys(value).length !== 4 || value.action !== 'open' || !Number.isSafeInteger(value.requestId) || value.requestId <= lastCheatRequest || (value.code !== null && (typeof value.code !== 'string' || value.code.length > 24))) return
    lastCheatRequest = value.requestId
    pendingCheat = { code: value.code }
    if (state.ready && !river.active) {
      if (!gameStarted) startGame()
      else { openCheatMenu(pendingCheat.code); pendingCheat = null }
    }
    return
  }
  if (event.source !== window.parent || event.origin !== location.origin) return
  const value = event.data
  if (embedded && value?.type === 'raffi-world:hicks' && value.action === 'race' && Object.keys(value).length === 2) {
    if (!host.active || graphicsFailed) return
    pendingHicks = true
    if (state.ready) {
      if (!gameStarted) startGame()
      else startTapeRace()
    }
    return
  }
  if (embedded && value?.type === 'raffi-world:route-card' && typeof value.id === 'string' && Object.keys(value).length === 2) {
    pendingCard = value.id
    if (gameStarted) routeToCard()
    return
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 2 && value.type === 'raffi-world:host-audio' && typeof value.playing === 'boolean') { setHostMusicPlaying(value.playing); return }
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 2 && value.type === 'raffi-world:radio-now' && typeof value.title === 'string' && value.title.length <= 140) {
    const station = data.radio?.stations?.[state.radio.stationIndex]
    if (state.radio.on && station?.hostMixes) {
      // The desktop chose, or carried a mix over: the dial follows it, unless you have already turned it on.
      const tape = state.radio.tape === hostedTape && foundTapes().find((entry) => entry.title === value.title)
      if (tape) { state.radio.tape = hostedTape = tape.id; setRadio(station) }
      toast('TAPE — ' + value.title)
    }
    return
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2 || value.type !== 'raffi-world:activity' || typeof value.active !== 'boolean') return
  if (host.active !== value.active) resetFrameClock()
  host.setActive(value.active)
  firstFrame.changed()
  setAudioActive(host.active && !document.hidden && (!state.paused || state.storyPlayingMusic || state.sportsPlayingSound))
  // A hidden iframe may stop receiving animation frames entirely.
  syncHostedMix()
  if (!host.active) { pendingHicks = false; resetInput() }
})

const els = {}
const world = {
  loft: null,
  apartment: null,
  promenade: null,
  riverStop: null,
  atLanding: false,
  flight: null,
  flockUntil: 0,
  collision: null,
  graph: null,
  vehicles: [],
  districts: null,
  mobilityHub: null,
  transitBusy: false,
  managerBriefed: false,
  crateQuestActive: false,
  /** When the player last got into a ride, and whether it is under way (the exit prompt hides). */
  mountedAt: null,
  cruising: false,
}

const river = createRiverTrip({
  canStart: () => host.active && !document.hidden && !graphicsFailed,
  pause() {
    hidePhone()
    setPaused(true)
    els.pause?.classList.add('hidden')
    document.getElementById('stage').inert = true
  },
  resume() {
    document.getElementById('stage').inert = false
    if (graphicsFailed) {
      document.querySelector('#graphics-error button:not([hidden])')?.focus()
      return
    }
    setPaused(false)
    if (pendingCheat) { openCheatMenu(pendingCheat.code); pendingCheat = null }
  },
  failed: () => toast('Boat interrupted. Try again from the landing or phone.', 4),
})

function boardRiver() {
  if (!host.active || !state.ready || state.interior || world.transitBusy || river.active) return
  if (state.mission.active || gigSnapshot()) { toast('Finish the job first.', 2.5); return }
  hicks?.clear()
  void river.board()
}

function recordShopQuest() {
  if (window.parent === window || world.transitBusy) return null
  const point = data.world.districts.find((district) => district.id === 'strip')?.spawnPoints.find((spawn) => spawn.id === 'record-store')
  const { completed, available } = missionSnapshot()
  return crateQuestContext(state, point, world.crateQuestActive, completed.includes('crate-quest'), available)
}

// The job clock starts after Mara hands the set back. An ordinary DIG
// outside the shop or a replay on the phone does not start another job.
let afterHunt = null
function openCrateQuest(mission = null) {
  if (!embedded || world.crateQuestActive || world.transitBusy || state.paused ||
      state.mode !== 'foot' || state.mission.active || state.interior) return false
  afterHunt = mission
  if (mission) saveGame('auto', { quiet: true }) // Continue returns to the same street marker.
  world.crateQuestActive = true
  setAudioActive(false)
  state.paused = true
  resetInput()
  setInteractionPrompt(null)
  window.parent.postMessage({ type: CRATE_QUEST_MESSAGE, action: 'open' }, location.origin)
  return true
}

window.addEventListener('message', (event) => {
  if (!isCrateQuestReturn(event, window.parent, location.origin, world.crateQuestActive)) return
  world.crateQuestActive = false
  setAudioActive(host.active && !document.hidden)
  resetInput()
  state.paused = false
  const mission = afterHunt
  afterHunt = null
  if (event.data.action !== 'complete') return
  completeCrateQuest(mission)
})

function grab() {
  const $ = (id) => document.getElementById(id)
  Object.assign(els, {
    canvas: $('view'),
    boot: $('boot'),
    bootBar: $('boot-progress'),
    bootStatus: $('boot-status'),
    bootStart: $('boot-start'),
    hud: $('hud'),
    district: $('district-name'),
    street: $('street-name'),
    speedo: $('speedo'),
    objective: $('objective'),
    compliance: $('compliance'),
    pips: document.querySelector('.cl-pips'),
    clock: $('clock'),
    catchFade: $('catch-fade'),
    catchLabel: $('catch-label'),
    minimap: $('minimap'),
    minimapCanvas: $('minimap-canvas'),
    minimapNorth: $('minimap-north'),
    minimapDistance: $('minimap-distance'),
    minimapLabel: $('minimap-label'),
    radio: $('radio'),
    radioId: $('radio-id'),
    radioName: $('radio-name'),
    radioBpm: $('radio-bpm'),
    toast: $('toast'),
    interactionPrompt: $('interaction-prompt'),
    interactionKey: $('interaction-key'),
    interactionLabel: $('interaction-label'),
    subtitle: $('subtitle'),
    subtitleKicker: $('subtitle-kicker'),
    subtitleSpeaker: $('subtitle-speaker'),
    subtitleText: $('subtitle-text'),
    subtitleNext: $('subtitle-next'),
    touchRoot: $('touch'),
    pauseButton: $('btn-pause'),
    phoneButton: $('btn-phone'),
    zone: $('stick-zone'),
    base: $('stick-base'),
    knob: $('stick-knob'),
    action: $('btn-action'),
    boardHud: $('skate-line'),
    jump: $('btn-jump'),
    slide: $('btn-slide'),
    grip: $('loft-grip'),
    gripLeft: $('grip-left'),
    second: $('btn-second'),
    punch: $('btn-punch'),
    handbrake: $('btn-handbrake'),
    btnRadio: $('btn-radio'),
    cam: $('btn-cam'),
    exit: $('btn-exit'),
    travel: $('travel'),
    travelDestination: $('travel-destination'),
    debugRoot: $('debug'),
    debugReadout: $('debug-readout'),
    debugButtons: $('debug-buttons'),
    pause: $('pause'),
  })
}

function setBoot(fraction, label) {
  if (els.bootBar) els.bootBar.style.width = Math.round(fraction * 100) + '%'
  if (els.bootStatus && label) els.bootStatus.textContent = label
}

// --------------------------------------------------------------- traffic ---

/** Scatters parked, enterable cars along the kerb in every district. */
function spawnParkedCars(scene, materials, atlas) {
  const rng = makeRng('parked:' + state.seed)
  const weights = {}
  for (const [id, a] of Object.entries(data.vehicles.archetypes)) {
    if (a.spawnable === false || !a.weight) continue
    weights[id] = a.weight
  }

  // Each parked car is a full merged mesh + runtime animate — keep sparse.
  const perDistrict = device.mobile ? 3 : 5
  for (const district of data.world.districts) {
    const lots = world.districts.get(district.id)?.lots || []
    const spots = findOpenSpots(district, lots, world.graph, data.world, perDistrict * 16, 'cars', 6)
    let placed = 0
    let archetype, body
    for (const spot of spots) {
      if (placed >= perDistrict) break
      const { segment, distance } = nearestRoad(world.graph, spot.x, spot.z)
      if (!segment || segment.local || distance > 26) continue
      // Consume one weighted pick per ride, even for curated models. A
      // rejected berth must not change later cars, their seeds or paints.
      if (!body) {
        const weighted = rng.weighted(weights)
        archetype = data.vehicles.parked.curated?.[district.id]?.[placed] || weighted
        body = trafficEnvelope(data.vehicles.archetypes, [archetype])
      }
      const pose = parkingPose(segment, spot, body, data.vehicles.parked)
      if (!pose || world.vehicles.some(other => trafficBodiesOverlap({ ...pose, ...body }, other))) continue
      const v = spawnVehicle(scene, materials, atlas, archetype, pose.x, pose.z, pose.yaw, rng.int(0, 999999))
      body = null
      if (v) {
        world.vehicles.push(v)
        placed++
      }
    }
  }
}

/** Spawns the authored crib rides; geometry/handling/placement all live in data. */
function spawnMobilityHub(scene, materials, atlas) {
  const hub = data.world.landmarks.find((landmark) => landmark.type === 'mobility-hub')
  world.mobilityHub = hub || null
  if (!hub) return
  for (const [index, ride] of (hub.rides || []).entries()) {
    const vehicle = spawnVehicle(
      scene,
      materials,
      atlas,
      ride.archetype,
      ride.at.x,
      ride.at.z,
      ride.yaw || 0,
      'hub:' + hub.id + ':' + ride.id + ':' + index
    )
    if (!vehicle) continue
    vehicle.id = ride.id
    vehicle.homeHub = hub.id
    world.vehicles.push(vehicle)
  }
}

// ------------------------------------------------------------ radio clock ---

/**
 * The transport. Audio arrives in Phase 5, but the clock exists now because
 * streetlights, crosswalk signals and walk cycles all subscribe to it.
 */
const transport = { time: 0, beat: 0, bar: 0, phase: 0 }

/** Everyone else's engines, tyres and sirens, heard from where the camera looks. */
function streetNoise() {
  const noise = chaseNoise()
  for (const ride of world.vehicles) {
    if ((ride.traffic || ride.coastingOut) && !ride.occupied && ride.mesh.visible && ride.damage < 1 &&
        Math.abs(ride.x - state.player.x) < 46 && Math.abs(ride.z - state.player.z) < 46) noise.cars.push(ride)
  }
  const rivals = hicks?.streets?.rivalCars()
  for (let i = 0; i < rivals?.length; i++) {
    const rival = rivals[i]
    noise.cars.push({ id: i ? 'rival-' + i : 'rival', x: rival.x, z: rival.z, speed: rival.speed, slip: rival.slip || 0, pedal: .9, archetypeId: rival.archetypeId })
  }
  return { ...noise, ear: { x: state.player.x, z: state.player.z, yaw: cam.currentYaw + Math.PI } }
}

function updateTransport(dt) {
  const station = data.radio.stations[state.radio.stationIndex]
  const bpm = station?.bpm || 96
  state.radio.bpm = bpm
  transport.time += dt
  const beatsPerSecond = bpm / 60
  const totalBeats = audioBeat() ?? transport.time * beatsPerSecond
  transport.beat = Math.floor(totalBeats) % 4
  transport.bar = Math.floor(totalBeats / 4)
  transport.phase = totalBeats % 1
  state.radio.beat = transport.beat
  state.radio.bar = transport.bar
  state.radio.beatPhase = transport.phase
}

function cycleStation(dir = 1) {
  // A passenger's request is a race round the stations, so the tapes count as one there.
  const tapes = state.mission.active === 'escort' ? [] : foundTapes().map((tape) => tape.id)
  const stop = nextStop(dialStops(data.radio.stations, tapes), { index: state.radio.stationIndex, tape: state.radio.tape }, dir)
  if (!stop) return
  state.radio.picked = true
  const next = data.radio.stations[stop.index]
  // A tape plays through the desktop's player, so it keeps the host's focus.
  if (!next.hostMixes) requestMusicFocus()
  state.radio.stationIndex = stop.index
  if (stop.tape) state.radio.tape = stop.tape
  state.radio.on = true
  setRadio(next)
  // A station may override the world grade while it plays.
  if (next.grade && !state.grade.forced) requestGrade(next.grade)
  toast(onDial(next))
}

const onDial = (station) => { const { id, name } = radioReads(station); return id + ' — ' + name }

/**
 * Your tapes: real BADCOMPANY mixes through the desktop's shared player. The
 * World names the tape you tuned to; the host plays it and reports its title.
 * Opened on its own page there is no host, and the station's synth plays instead.
 */
let hostedMix = false
let hostedTape = null
let hostedVolume = null
function syncHostedMix() {
  const station = data.radio?.stations[state.radio.stationIndex]
  const want = host.active && !document.hidden && !graphicsFailed && !world.crateQuestActive && state.radio.on && !state.radio.blackout && hostPlaysStation(station, { hosted: window.parent !== window, storyPlayingMusic: state.storyPlayingMusic })
  if (!want) hostedTape = null
  else if (state.radio.tape && state.radio.tape !== hostedTape) {
    hostedTape = state.radio.tape
    window.parent.postMessage({ type: 'raffi-world:radio-tape', id: hostedTape }, location.origin)
  }
  if (want !== hostedMix) {
    hostedMix = want
    hostedVolume = null
    window.parent.postMessage({ type: 'raffi-world:radio-mix', action: want ? 'play' : 'stop' }, location.origin)
  }
  if (want && hostedVolume !== getOutputVolume()) {
    hostedVolume = getOutputVolume()
    window.parent.postMessage({ type: 'raffi-world:radio-volume', volume: hostedVolume }, location.origin)
  }
}

// ----------------------------------------------------------------- grade ---

// Stations, jobs and the clock light the street. A room keeps its own lamps.
const requestGrade = (id) => askForLight(streetGrade(), id)
const updateGrade = (dt) => fadeLight(state.grade, dt / (data.world.timeOfDay.transitionSeconds || 3), applyGrade)

const PAUSE_GRADES = [null, 'dusk', 'haze', 'night']

function syncPauseGradeLabel() {
  const button = els.pause?.querySelector('[data-pause="grade"]')
  const grade = state.grade.forced || 'auto'
  if (button) button.textContent = device.touch ? 'Colour grade: ' + grade : 'COLOUR GRADE: ' + grade.toUpperCase()
}

function automaticGrade() {
  const station = state.radio.on ? data.radio.stations[state.radio.stationIndex] : null
  return station?.grade || gradeForHour(currentHour())
}

function cyclePauseGrade() {
  const current = PAUSE_GRADES.indexOf(state.grade.forced)
  const next = PAUSE_GRADES[(current + 1) % PAUSE_GRADES.length]
  state.grade.forced = next
  askForLight(state.grade, next || state.interior?.grade || automaticGrade())
  syncPauseGradeLabel()
}

/** Refreshes the pause menu's Graphics button (set by initPauseMenu). */
let syncPauseQuality = () => {}

function setPaused(paused) {
  state.paused = !!paused
  simulation.reset()
  previousPlayer = null
  renderPoses.reset()
  pausedFrameDirty = true
  resetInput()
  setAudioActive(!state.paused && host.active && !document.hidden)
  els.pause?.classList.toggle('hidden', !state.paused)
  els.pause?.setAttribute('aria-hidden', String(!state.paused))
  if (!state.paused) hideWorldMap()
  if (!state.paused) hideCheats()
  if (!state.paused) hidePhone()
  if (!state.paused) hidePhoto()
  if (!state.paused) hideSaveMenu()
  if (!state.paused) hideShop()
  if (!state.paused && isSetOpen()) endSet()
  if (state.paused) {
    player.blockedTime = 0
    document.getElementById('race-pause').hidden = !(device.touch && (hicks?.active() || hicks?.streets?.active()))
    const sound = els.pause?.querySelector('[data-pause="sound"]')
    document.getElementById('zoom-amount').textContent = Math.round(100 / input.pinch) + '%'
    if (sound) sound.textContent = audioSnapshot().muted ? 'Sound: Off' : 'Sound: On'
    syncPauseQuality()
    setInteractionPrompt(null)
    // Opening Phone and other menus also pauses play. Rewind shows its own status.
    if (getReplayPhase() === 'recording') endRecordingRun({ silent: true })
    const panel = els.pause?.querySelector('.pause-panel')
    if (panel && device.touch) panel.scrollTop = 0
    els.pause?.querySelector('[data-pause="resume"]')?.focus({ preventScroll: true })
  } else {
    els.canvas?.focus({ preventScroll: true })
  }
  if (device.touch) updateHudContext()
}

function initPauseMenu() {
  syncPauseGradeLabel()
  const extras = els.pause.querySelector('[data-pause="extras"]')
  const controlsKey = 'raffi-world:touch-extras'
  const showExtras = on => {
    els.touchRoot.toggleAttribute('data-extras', on)
    extras.setAttribute('aria-pressed', String(on))
    extras.textContent = on ? 'Touch controls · All' : 'Touch controls · Simple'
  }
  if (device.touch) {
    els.pause.querySelector('.touch-help').hidden = false
    els.pause.querySelector('.pause-controls').hidden = true
    els.pause.querySelector('.pause-panel > .pause-foot:last-child').hidden = true
    els.canvas.setAttribute('aria-label', 'Raffi World. Drag left to move, drag right to look around. Tap the street for more controls.')
    extras.hidden = false
    let expanded = false
    try { expanded = localStorage.getItem(controlsKey) === '1' } catch {}
    showExtras(expanded)
    extras.addEventListener('click', () => {
      const on = !els.touchRoot.hasAttribute('data-extras')
      showExtras(on)
      try { localStorage.setItem(controlsKey, on ? '1' : '0') } catch {}
    })
  }
  for (const [id, delta] of [['btn-zoom-in', -.12], ['btn-zoom-out', .12]]) {
    document.getElementById(id).addEventListener('click', () => {
      input.pinch = Math.max(.75, Math.min(1.6, input.pinch + delta))
      bus.emit('pinch', input.pinch)
      document.getElementById('zoom-amount').textContent = Math.round(100 / input.pinch) + '%'
    })
  }
  const syncCameraPreferences = () => {
    const view = els.pause.querySelector('[data-pause="driving-view"]')
    view.textContent = 'Driving view: ' + (getDrivingView() === 'hood' ? 'Hood' : 'Chase')
    const motion = els.pause.querySelector('[data-pause="motion"]')
    motion.textContent = 'Camera motion: ' + (cam.reducedMotion ? 'Reduced' : 'Normal')
  }
  syncCameraPreferences()
  const volume = document.getElementById('sound-volume')
  const volumeValue = document.getElementById('sound-volume-value')
  const syncVolume = () => { volume.value = String(Math.round(getVolume() * 100)); volumeValue.value = volume.value + '%' }
  syncVolume()
  volume.addEventListener('input', () => { setVolume(Number(volume.value) / 100); syncVolume() })
  const syncQuality = () => {
    const q = getQuality()
    const name = (id) => id.charAt(0).toUpperCase() + id.slice(1)
    // Auto says what it settled on, so the choice is never a mystery.
    const label = q.preset === 'auto' ? `Auto (${name(q.tier)})` : name(q.preset)
    const button = els.pause?.querySelector('[data-pause="quality"]')
    if (button) button.textContent = 'Graphics: ' + label
    const note = document.getElementById('quality-description')
    if (note) note.textContent = q.preset === 'auto'
      ? 'The best picture this device holds smoothly. Resolution and detail adjust while you play.'
      : q.preset === 'ultra' ? 'Native resolution, sharper shadows and the widest view. For strong graphics cards.'
      : q.preset === 'high' ? 'Full detail, soft shadows and richer reflections.'
        : q.preset === 'balanced' ? 'Detailed streets with a lighter graphics budget.'
          : 'A lighter scene for smoother play on smaller devices.'
  }
  syncQuality()
  syncPauseQuality = syncQuality
  document.getElementById('desktop-pause')?.addEventListener('click', () => setPaused(true))
  document.getElementById('desktop-phone')?.addEventListener('click', () => openPhone())
  document.getElementById('game-question')?.addEventListener('click', () => openCheatMenu())
  document.getElementById('desktop-camera')?.addEventListener('click', () => {
    if (!state.paused) toast(cycleCameraMode().label, 2)
    els.canvas?.focus({ preventScroll: true })
  })
  els.pause?.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return
    const buttons = Array.from(els.pause.querySelectorAll('button:not(:disabled), input:not(:disabled)'))
    const first = buttons[0], last = buttons.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  })
  els.pause?.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest('button[data-pause]')
    if (!button || button.disabled) return
    if (button.dataset.pause === 'resume') setPaused(false)
    else if (button.dataset.pause === 'race-retry') { setPaused(false); hicks.retry() }
    else if (button.dataset.pause === 'race-free') { setPaused(false); hicks.clear() }
    else if (button.dataset.pause === 'map') openWorldMap()
    else if (button.dataset.pause === 'cheats') openCheatMenu()
    else if (button.dataset.pause === 'saves') { els.pause.classList.add('hidden'); showSaveMenu() }
    else if (button.dataset.pause === 'grade') cyclePauseGrade()
    else if (button.dataset.pause === 'quality') { cycleQuality(); syncQuality() }
    else if (button.dataset.pause === 'driving-view') { setDrivingView(getDrivingView() === 'hood' ? 'chase' : 'hood'); setCameraMode('chase'); syncCameraPreferences() }
    else if (button.dataset.pause === 'motion') { setReducedMotion(!cam.reducedMotion); syncCameraPreferences() }
    else if (button.dataset.pause === 'sound') {
      const muted = toggleMute()
      button.textContent = muted ? 'Sound: Off' : 'Sound: On'
    }
    else if (button.dataset.pause === 'rewind') {
      if (!hasValidRun() && getReplayPhase() === 'recording') endRecordingRun()
      if (startRewindCompare()) setPaused(false)
    }
  })
}

function openWorldMap() {
  hideSaveMenu()
  hideCheats()
  hidePhone()
  setPaused(true)
  els.pause?.classList.add('hidden')
  showWorldMap()
}

/** The valet brings the last car you drove (or a hatchback) to the nearest street. Null on success. */
function callValet() {
  const price = data.life.prices.valet
  const short = price - lifeSnapshot().cash
  if (short > 0) return `The valet is $${price}. You’re $${short} short.`
  const delivery = deliverVehicle(lastCar || data.life.valet.vehicle, 'valet')
  if (delivery.error) return delivery.error
  pay(price, 'The valet')
  onRideMounted(delivery.vehicle)
  toast(`${data.life.valet.label} is here · −$${price}`, 3)
  return null
}

function openPhotoMode() {
  hideSaveMenu()
  hideCheats()
  hideWorldMap()
  hidePhone()
  setPaused(true)
  els.pause?.classList.add('hidden')
  showPhoto()
}

/** Draws one frame from any camera, with the same culling the game loop does. */
function renderView(camera) {
  camera.updateMatrixWorld(true)
  if (world.cityRoot) updateOpaqueFogCull(camera, world.cityRoot)
  nearCharacters?.update(0, state, camera, cam.reducedMotion, camera === cam.camera && cam.modeId === 'chase')
  actorBatcher?.update(camera)
  updateTrafficCabins(camera)
  renderFrame(camera)
}

function openPhone(app) {
  hideSaveMenu()
  hidePhoto()
  hideCheats()
  hideWorldMap()
  setPaused(true)
  els.pause?.classList.add('hidden')
  showPhone(app)
}

/** Lab rooms open in the desktop's Lab window; on its own page, in a new tab. */
function openLabRoom(slug) {
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'raffi-world:open-lab', slug }, location.origin)
    toast('Opened in the Lab', 2)
  } else {
    window.open('/lab/' + encodeURIComponent(slug), '_blank', 'noopener')
  }
}

/** Stepping up to Tess's cabinet challenges her at once; the phone opens her ready card. */
function openArcade(id, atCabinet = false) {
  if (!embedded || !host.active || state.mission.active || state.interior) return
  if (id !== 'menu' && !arcadeStop(id)) return
  if (id === 'menu' && gigSnapshot()) { toast('Finish your gig to use the arcade.', 2); return }
  resetInput()
  if (id === 'borough-gp' && requestRace(atCabinet)) return
  window.parent.postMessage({ type: 'raffi-world:arcade', game: id }, location.origin)
}

function tuneStation(index, tape = null) {
  const station = data.radio.stations[index]
  if (!station?.unlocked) return
  state.radio.picked = true
  if (!station.hostMixes) requestMusicFocus()
  state.radio.stationIndex = index
  if (tape) state.radio.tape = tape
  state.radio.on = true
  setRadio(station)
  if (station.grade && !state.grade.forced) requestGrade(station.grade)
}

/** Your set on Ghost Deck (dj-gig.js), over a paused, quiet city. */
function openDjSet() {
  hideWorldMap()
  hidePhone()
  setPaused(true)
  els.pause?.classList.add('hidden')
  startSet()
}

/** A shop's panel (shops.js) over a paused game. */
function openShopPanel(kind) {
  hideWorldMap()
  hidePhone()
  setPaused(true)
  els.pause?.classList.add('hidden')
  openShop(kind)
}

function openCheatMenu(code = null) {
  hideSaveMenu()
  if (world.crateQuestActive) return
  hideWorldMap()
  hidePhone()
  setPaused(true)
  els.pause?.classList.add('hidden')
  showCheats(code)
}

const cheatRides = []
/**
 * Drops a ride on the nearest open stretch of street and puts the player on
 * it: the cheat sheet, the valet and board gigs all deliver this way.
 * Returns { vehicle } or { error } with the reason in plain words.
 */
function deliverVehicle(archetype, tag) {
  if (state.interior) return { error: 'Step outside to have your ride delivered.' }
  const road = nearestRoad(world.graph, state.player.x, state.player.z).segment
  if (!road) return { error: 'Find a street for your delivery.' }
  let position = null
  for (const offset of [8, -8, 16, -16, 24]) {
    const x = road.horizontal ? clamp(state.player.x + offset, Math.min(road.ax, road.bx) + 4, Math.max(road.ax, road.bx) - 4) : road.ax + 2.6
    const z = road.horizontal ? road.az + 2.6 : clamp(state.player.z + offset, Math.min(road.az, road.bz) + 4, Math.max(road.az, road.bz) - 4)
    const safe = resolveCircle(world.collision, x, z, 2.2, 5)
    if (Math.hypot(safe.x - x, safe.z - z) < 0.2 && world.vehicles.every((v) => Math.hypot(v.x - x, v.z - z) > 5)) { position = { x, z }; break }
  }
  if (!position) return { error: 'The street is busy. Move to an open stretch and try again.' }
  if (player.vehicle) exitVehicle(world.collision, false)
  while (cheatRides.length >= 3) {
    const old = cheatRides.shift()
    old.mesh.removeFromParent()
    old.mesh.geometry.dispose()
    const index = world.vehicles.indexOf(old)
    if (index >= 0) world.vehicles.splice(index, 1)
  }
  const vehicle = spawnVehicle(gfx.scene, gfx.materials, world.atlas, archetype, position.x, position.z, road.horizontal ? Math.PI / 2 : 0, tag)
  if (!vehicle) return { error: 'That ride is not available.' }
  world.vehicles.push(vehicle)
  cheatRides.push(vehicle)
  enterVehicle(vehicle)
  cam.target.set(vehicle.x, 0, vehicle.z)
  setCameraMode('chase')
  playSfx('ui-confirm')
  return { vehicle }
}

function applyCheat(cheat) {
  if (cheat.action === 'vehicle') {
    const delivery = deliverVehicle(cheat.vehicle, 'cheat:' + cheat.code)
    return delivery.error || cheat.label + ' delivered. Back to the block to drive.'
  }
  if (cheat.action === 'clear') {
    setComplianceTier(0)
    onComplianceCleared({ leave: true })
    return 'Lost them. Take a different street.'
  }
  if (cheat.action === 'radio') {
    for (const station of data.radio.stations) station.unlocked = true
    state.radio.on = true
    state.radio.stationIndex = 0
    setRadio(data.radio.stations[0])
    return 'Every station unlocked. Choose a frequency below.'
  }
  if (cheat.action === 'grade') {
    state.grade.forced = cheat.grade
    state.grade.current = cheat.grade
    state.grade.target = cheat.grade
    state.grade.blend = 1
    applyGrade(cheat.grade)
    syncPauseGradeLabel()
    return cheat.label + ' set.'
  }
  if (cheat.action === 'home') {
    if (state.mission.active) return 'Finish this mission before heading home.'
    if (state.interior) exitInterior()
    const pose = collisionSafeArrival(data.world.spawn)
    teleportPlayer(pose.x, pose.z, data.world.spawn.yaw)
    cam.target.set(pose.x, 0, pose.z)
    return 'Back at the crib. Your garage is around the corner.'
  }
}

// ------------------------------------------------------------ navigation ---

function transitAction() {
  const transit = world.mobilityHub?.transit
  if (!transit || world.transitBusy || state.mode === 'vehicle') return null
  return {
    x: transit.at.x,
    z: transit.at.z,
    radius: transit.useRadius || 4,
    label: 'SUBWAY',
    prompt: 'TAKE ' + transit.name,
    kind: 'transit',
    target: transit,
  }
}

function collisionSafeArrival(target, offset = { x: 0, z: 0 }) {
  const candidates = [
    { x: target.x + (offset.x || 0), z: target.z + (offset.z || 0) },
    { x: target.x, z: target.z },
    { x: target.x, z: target.z - 6 },
    { x: target.x + 6, z: target.z },
    { x: target.x - 6, z: target.z },
    { x: target.x, z: target.z + 6 },
    { x: target.x + 8, z: target.z + 8 },
    { x: target.x - 8, z: target.z - 8 },
  ]
  for (const candidate of candidates) {
    const bounded = clampToBounds(candidate.x, candidate.z, data.world.bounds, 6)
    const resolved = resolveCircle(world.collision, bounded.x, bounded.z, 0.55, 3)
    if (Math.hypot(resolved.x - bounded.x, resolved.z - bounded.z) < 0.12) return resolved
  }
  return resolveCircle(world.collision, target.x, target.z, 0.55, 4)
}

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

async function beginFastTravel(transit) {
  if (world.transitBusy) return
  world.transitBusy = true

  if (!state.mission.active && !gigSnapshot() && getWaypoint()?.source !== 'map') {
    if (storySnapshot().branch) focusStory()
    else focusFirstMission()
  }
  const destination = getWaypoint()
  if (!destination) {
    toast('NO ACTIVE DESTINATION', 2.4)
    world.transitBusy = false
    return
  }

  queueDialogue('subway-depart', { duration: 1.4 })
  await delay(420)
  if (els.travelDestination) els.travelDestination.textContent = 'NEXT STOP · ' + destination.label
  els.travel?.classList.remove('hidden')
  requestAnimationFrame(() => els.travel?.classList.add('show'))
  await delay(720)

  const arrival = collisionSafeArrival(destination, transit.arrivalOffset)
  teleportPlayer(arrival.x, arrival.z, state.player.yaw)
  cam.target.set(arrival.x, 0, arrival.z)
  await delay(360)
  els.travel?.classList.remove('show')
  await delay(260)
  els.travel?.classList.add('hidden')
  world.transitBusy = false
  queueDialogue('subway-arrive', { duration: 4.4 })
}

let lastCar = null
function onRideMounted(vehicle) {
  if (vehicle.kind === 'car') lastCar = vehicle.archetypeId
  const remembered = data.radio.stations[vehicle.radioStation]
  // A car only turns its own station on when you haven't chosen one yourself.
  if (remembered?.unlocked && (!state.radio.on || (!state.radio.picked && remembered !== data.radio.stations[state.radio.stationIndex]))) {
    state.radio.stationIndex = vehicle.radioStation
    state.radio.on = true
    if (!remembered.hostMixes) requestMusicFocus()
    setRadio(remembered)
    toast(onDial(remembered))
  }
  // Choosing a crib ride begins navigation. Mounting a mission loaner must
  // preserve the active stop and an explicit map choice, including park/print pins.
  const keepRoute = getWaypoint()?.source === 'map' || !!gigSnapshot()
  if (!state.mission.active && !keepRoute) {
    if (storySnapshot().branch) focusStory()
    else focusFirstMission()
  }
  // A ride's tip plays the first time you take that kind of ride, not every
  // time you get in.
  if (vehicle.mountLine) queueDialogue(vehicle.mountLine, { duration: 3.5, once: 'mount:' + (vehicle.kind || 'car') })
  if (!world.managerBriefed && !state.mission.active && !storySnapshot().branch && !keepRoute) {
    world.managerBriefed = true
    queueDialogue('onboard-manager-call', { duration: 4.5 })
  }
  world.mountedAt = state.time
}

function startMissionPresentation(mission) {
  world.managerBriefed = true
  // The vault applies its own grade on entry. Never capture it as the
  // exterior lighting to restore when the lift opens back onto the street.
  if (mission.grade && mission.grade !== 'mainframe') requestGrade(mission.grade)
  const stationIndex = data.radio.stations.findIndex((station) => station.id === mission.station)
  // A job's station is a suggestion: it never talks over one you picked.
  if (stationIndex >= 0 && !(state.radio.picked && state.radio.on)) {
    state.radio.stationIndex = stationIndex
    state.radio.on = true
    // The city's radio and the desktop's mix never play over each other.
    if (!data.radio.stations[stationIndex].hostMixes) requestMusicFocus()
    setRadio(data.radio.stations[stationIndex])
  }
}

// ------------------------------------------------------------------ boot ---

async function boot() {
  grab()
  initFullscreen(els.pause.querySelector('[data-pause="fullscreen"]'))

  setBoot(0.02, 'reading /data…')
  await loadData((f, name) => setBoot(0.02 + f * 0.28, 'loaded ' + name))

  initState()
  setBoot(0.34, 'starting renderer…')
  await initRenderer(els.canvas)

  setBoot(0.4, 'painting atlas…')
  const atlas = buildAtlas(data.blocks, data.dialogue, state.seed + ':atlas')
  await Promise.all([prepareUrbanSurfaces(atlas, getQuality().tier), prepareHeroVehicle(atlas)])
  world.atlas = atlas
  const materials = initMaterials(atlas.texture, atlas)

  setBoot(0.5, 'building the city…')
  await new Promise((r) => setTimeout(r, 0)) // let the boot bar paint

  const built = buildWorld({
    data,
    atlas,
    materials,
    scene: gfx.scene,
    grade: state.grade.current,
  })
  world.graph = built.graph
  setFootstepRoads(world.graph)
  world.districts = built.districts
  world.cityRoot = built.root
  world.fogCards = built.fogCards
  gfx.city = world

  setBoot(0.78, 'building collision…')
  const collision = new CollisionWorld()
  collision.addAll(built.collision)
  world.collision = collision
  const streamUrbanProps = addUrbanProps(world.cityRoot, collision)
  world.loft = buildBlueLoft(world.cityRoot, collision, atlas, materials)

  setBoot(0.85, 'parking cars…')
  const canvasAspect = () => els.canvas.clientWidth / Math.max(els.canvas.clientHeight, 1)
  initCamera(canvasAspect())
  setCameraMode('chase')
  initPlayer(gfx.scene, materials, atlas)
  initTapes(gfx.scene)
  initStreetStories({ scene: gfx.scene, materials, atlas, collision, graph: world.graph })
  initLabFronts({ scene: world.cityRoot, collision })
  if (embedded) initArcade({ scene: world.cityRoot, atlas, materials, collision })
  initNewsstand({ scene: world.cityRoot, collision })
  initStorefronts({ scene: world.cityRoot, collision })
  initShops({ close: () => setPaused(false) })
  initUpstate()
  initDjGig({ close: () => setPaused(false) })
  initSetTime()
  initLife({ collision, textArrived: setPhoneUnread })
  initLoftKeeper({ scene: gfx.scene, materials, atlas, canvas: els.canvas, render: renderView, onCall: () => { world.flockUntil = state.time + 9 } })
  initGigs({
    scene: gfx.scene, cityRoot: world.cityRoot, freeToRoute, patioSets,
    deliverRide: (archetype) => deliverVehicle(archetype, 'gig:' + archetype).error || null,
  })
  initPhoto({
    close: () => setPaused(false),
    gameCamera: () => cam.camera,
    canvas: () => els.canvas,
    collision: () => world.collision,
    redraw: () => { pausedFrameDirty = true },
    render: renderView,
    taken: notePhoto,
  })
  playerCharacter = await createPlayerCharacter(player, { tier: getQuality().tier, surfaceRoot: world.cityRoot, look: initWardrobe() })
  dressCharacter(playerCharacter)
  streetCombat = createStreetCombat({scene:gfx.scene,state,collision,moveCircle,character:playerCharacter,onHit:(mesh) => {
    const scrap = mesh?.userData.scrap, who = mesh?.userData.npcId || mesh?.uuid
    // In a scrap they started, a jab is your side of it: no Heat, and no running off.
    const p = state.player
    if (scrap && !scrap.ended) {
      landJab(scrap, state.time)
      if (mesh.userData.streetReaction) mesh.userData.streetReaction.until = state.time
      bus.emit('sfx', 'boxing-touch')
      if (scrap.by === 'jab') addHeat(POLICE.crimes.scrapJab)
      // The jab that wins it puts them on the pavement for a beat.
      if (scrap.ended === 'beaten') {
        mesh.userData.knockdown = startKnockdown(state.time, mesh.position.x, mesh.position.z, p.x, p.z)
        scrap.floored = true
        bus.emit('knockdown', { id: who, by: 'scrap', heat: 0 })
      }
      return
    }
    // A tough one squares up to a jab instead of running; you started it, so it still costs Heat.
    if (mesh && !mesh.userData.patrolOfficer && !mesh.userData.storyCharacter && bumpReaction(temperament(who), { jabbed: true }) === 'square') {
      mesh.userData.scrap = startScrap(state.time, 'jab')
      if (mesh.userData.streetReaction) mesh.userData.streetReaction.until = state.time
      bus.emit('scrap', { event: 'start', id: who, by: 'jab' })
      bus.emit('sfx', 'boxing-touch')
      addHeat(POLICE.crimes.jab)
      return
    }
    // Caught clean, some people go down (always on a second jab); they get up and keep away.
    const lastJabAt = mesh?.userData.lastJabAt ?? -Infinity
    if (mesh) mesh.userData.lastJabAt = state.time
    if (mesh && !mesh.userData.knockdown && shouldKnockDown({ by: 'jab', temper: temperament(who), lastJabAt, now: state.time, id: who, salt: Math.floor(state.time * 10), story: !!mesh.userData.storyCharacter })) {
      mesh.userData.knockdown = startKnockdown(state.time, mesh.position.x, mesh.position.z, p.x, p.z)
      mesh.userData.streetReaction = { start: state.time, until: knockdownEnds(mesh.userData.knockdown) + 2.5, x: p.x, z: p.z, strength: 3 }
      bus.emit('knockdown', { id: who, by: 'jab', heat: KNOCKDOWN.heat.jab, label: mesh.userData.patrolOfficer ? 'PATROL' : 'PASSER-BY' })
    }
    bus.emit('sfx','ui-deny');toast('BACK OFF. · Give them some space.',2);addHeat(POLICE.crimes.jab)
  }})
  const strikes = new WeakMap()
  bus.on('impact', ({ kind, speed } = {}) => {
    const v = player.vehicle
    if (kind !== 'car' || !v || (v.kind && v.kind !== 'car') || speed < 6) return
    const c = v.lastCollider
    const next = impactHeat(strikes.get(v), state.time, {
      speed, car: v.struckMass > 0 || c?.tag === 'vehicle',
      prop: PROP_REACTIONS[c?.tag] ? c : null,
    })
    strikes.set(v, next)
    if (next.heat) addHeat(next.heat)
  })
  // Someone hit the pavement (knockdown-core): the thud as they land, then a word from the ground.
  // A car through them (car-hit-core) brings its own line and real Heat.
  let knockdowns = 0
  bus.on('knockdown', ({ id, heat = 0, line = null, label = 'PASSER-BY' } = {}) => {
    knockdowns++
    feelPunch()
    bus.emit('sfx', 'bump-thud')
    const landed = state.time + KNOCKDOWN.land, salt = knockdowns
    const later = () => {
      if (state.time < landed) return void requestAnimationFrame(later)
      bus.emit('sfx', 'body-fall')
      bus.emit('dialogue', { text: line || knockdownLine(id, salt), label, accent: '#E8B07A', duration: 2.2 })
    }
    requestAnimationFrame(later)
    if (heat) addHeat(heat)
  })
  // An arrest (pursuit.js, police-core): a fine out of the wallet, out of the
  // car, and whatever job you were on is off. You walk from where you stand.
  let lastFine = 0
  bus.on('pursuit', ({ type, tier = 0 } = {}) => {
    if (type === 'arrested') {
      lastFine = payFine(arrestFine(tier, walletCash()))
      if (player.vehicle) exitVehicle(world.collision, false)
      failMissionForArrest()
    } else if (type === 'released') {
      toast(lastFine ? `RELEASED · $${lastFine} FINE` : 'RELEASED · WATCH YOURSELF', 3)
    }
  })
  // A scrap's moments (scrap-core): a word to start and finish, and their jab landing on you.
  let scraps = 0
  bus.on('scrap', ({ event, id, x, z } = {}) => {
    const say = (kind) => { const text = scrapLine(kind, id, scraps); if (text) bus.emit('dialogue', { text, label: 'PASSER-BY', accent: '#E8B07A', duration: 2.2 }) }
    if (event === 'start') { scraps++; say('square') }
    else if (event === 'shout' && !bumpAside(id)) say('mouthy')
    else if (event === 'swing') bus.emit('sfx', 'boxing-guard')
    else if (event === 'hit' && state.mode === 'foot') {
      // Knocked back a step, never down.
      const p = state.player, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1
      p.vx = (p.vx || 0) + dx / d * 2.4
      p.vz = (p.vz || 0) + dz / d * 2.4
      player.stagger = Math.max(player.stagger, 0.35)
      feelPunch()
      bus.emit('sfx', 'boxing-touch')
    } else if (event?.end) say(event.end === 'beaten' ? 'beaten' : event.end === 'won' ? 'won' : 'walked')
  })
  spawnParkedCars(gfx.scene, materials, atlas)
  spawnMobilityHub(gfx.scene, materials, atlas)
  hicks = initSideActivities(gfx.scene, world.vehicles, {
    collision, materials, atlas,
    graph: world.graph,
    freeDrive: (racing = false) => host.active && state.ready && !graphicsFailed && !document.hidden &&
      !world.transitBusy && !world.crateQuestActive && !river.active && (racing ? !pursuitBlocksControl() : !state.compliance.tier) &&
      !isDialogueBlocking() && !isBoardTrickActive() && !gigSnapshot() && getReplayPhase() !== 'comparing',
    resetClock: () => { endArrivalFlight(); resetFrameClock() },
  })
  initCrashes({ scene: gfx.scene, collision, vehicles: world.vehicles })
  initLightRides({ scene: gfx.scene, collision, vehicles: world.vehicles })
  setCarContact((v, dt) => {
    carContact(v, v === player.vehicle ? 'player' : 'loose')
    settleContact(v)
    corneringLoad(v, dt)
    pushLight(v, dt)
    leanOnCar(v, dt)
  }, holdsCar)
  initTraffic({ scene: gfx.scene, materials, atlas, graph: world.graph, collision, vehicles: world.vehicles })

  setBoot(0.94, 'setting up the menus…')
  initPauseMenu()
  const navigation = navigationMap(world.graph, data.world)
  world.apartment = embedded ? apartmentEntrance(data.world) : null
  initWorldMap(navigation, () => { hideWorldMap(); setPaused(true) }, world.apartment)
  initCheats({ close: () => setPaused(false), apply: applyCheat, station: tuneStation })
  initPhone({
    close: () => setPaused(false),
    boardRiver,
    hicks,
    tune: tuneStation,
    radioOff: () => {
      state.radio.on = false
      setRadio(null)
      if (!state.grade.forced) requestGrade(automaticGrade())
    },
    openLab: openLabRoom,
    openArcade: embedded ? openArcade : null,
    openHunt: embedded ? openCrateQuest : null,
    openMap: openWorldMap,
    courses: () => world.school.courses(),
    openCamera: openPhotoMode,
    valet: callValet,
  })
  initHud({
    root: els.hud, district: els.district, street: els.street, speedo: els.speedo, objective: els.objective,
    compliance: els.compliance, pips: els.pips, clock: els.clock,
    interactionPrompt: els.interactionPrompt,
    interactionKey: els.interactionKey,
    interactionLabel: els.interactionLabel,
    minimap: els.minimap, minimapCanvas: els.minimapCanvas,
    minimapNorth: els.minimapNorth, minimapDistance: els.minimapDistance, minimapLabel: els.minimapLabel,
    radio: els.radio, radioId: els.radioId, radioName: els.radioName, radioBpm: els.radioBpm, btnRadio: els.btnRadio,
    toast: els.toast, subtitle: els.subtitle,
  }, navigation, collision, world.apartment)
  initRideCue(els.hud)
  initPoliceCallouts(els.hud)
  initHudContext({
    hud: els.hud, view: els.canvas, touch: els.touchRoot,
    compliance: els.compliance, wallet: document.getElementById('wallet'),
    objective: els.objective, phone: els.phoneButton,
  })
  initDialogue({
    root: els.subtitle,
    kicker: els.subtitleKicker,
    speaker: els.subtitleSpeaker,
    text: els.subtitleText,
    next: els.subtitleNext,
    replies: document.getElementById('neighbor-replies'),
  })
  let streetView
  initInteriors({
    scene: gfx.scene,
    materials,
    atlas,
    cityRoot: built.root,
    cityCollision: collision,
    world,
    exteriorRoot: gfx.scene,
    playerRoot: player.group,
    // The HUD names the room you walked into, and the district again on the way out.
    perspective: () => getCameraMode().kind === 'persp',
    onEnter: (room, steppedIn) => {
      bus.emit('district', { id: 'interior:' + room.spec.id, name: room.spec.name })
      const vault = room.spec.id === 'mainframe'
      if (steppedIn || (room.spec.id === 'b-side' && getCameraMode().kind === 'persp')) {
        // Leave most rooms and you are back as you were. B-Side's two doors each face their own way out.
        streetView = room.spec.doors ? null : [cam.desiredYaw, cam.currentYaw, cam.manualFootLook, cam.desiredPitch, cam.pitch]
        alignShopView()
      } else if (vault || room.spec.id === 'pitch') {
        // Cut to the far end rather than swinging round from the street.
        streetView = [cam.desiredYaw, cam.currentYaw, cam.manualFootLook, cam.desiredPitch, cam.pitch]
        cam.target.set(state.player.x, state.player.y, state.player.z)
        if (cam.modeId === 'chase' || cam.modeId === 'free') {
          cam.desiredYaw = cam.currentYaw = 0
          if (vault) {
            cam.desiredPitch = cam.pitch = .36
            // Hold the floor's forward axis through sideways steps and stops.
            cam.manualFootLook = true
          }
        }
        // Replace any advice from the last venue with the room's own cue.
        if (vault) toast('MNFR · Follow the gold path to the reels', 2.4)
      }
      if (room.spec.id === 'b-side') void enterShop()
      if (room.spec.id === 'club-floor') enterClub(room, materials, atlas, missionSnapshot().completed.includes('set-time'))
    },
    onExit: (room) => {
      if (streetView) {
        [cam.desiredYaw, cam.currentYaw, cam.manualFootLook, cam.desiredPitch, cam.pitch] = streetView
        cam.target.set(state.player.x, state.player.y, state.player.z)
        streetView = null
      } else if (getCameraMode().kind === 'persp') alignShopView()
      // Cut to the street rather than swinging out to it from the room.
      cam.target.set(state.player.x, state.player.y + (data.world.camera.footFocusHeight ?? 1.45), state.player.z)
      if (room.spec.id === 'club-floor') leaveClub()
      const d = districtAt(state.player.x, state.player.z)
      if (d) { state.district = d.id; bus.emit('district', d) }
    },
  })
  initDig({
    facts: () => {
      const { active, completed, collected = [] } = missionSnapshot(), hour = currentHour()
      return { small: device.mobile || device.touch, done: completed.includes('crate-dig'), parts: active === 'crate-dig' ? collected : [], night: state.grade.forced === 'night' || hour < 6.5 || hour >= 19, busy: !!workContext() }
    },
  })
  // After the rooms, since some of them are indoors.
  initFieldNotes({ unreadChanged: setNotesUnread })
  initRegulars({
    scene: gfx.scene, materials, atlas, room: (id) => interiorById(id)?.group,
    facts: () => { const { active, completed } = missionSnapshot(); return { active, completed, patioSets: patioSets() } },
  })
  initDominoes()
  initNeighbors()
  initMissions({
    scene: gfx.scene,
    collision,
    materials,
    atlas,
    vehicles: world.vehicles,
    spawnVehicle,
    cityRoot: built.root,
    onStart: startMissionPresentation,
  })
  initOdettes({ scene: gfx.scene, root: world.cityRoot, materials, atlas, small: device.mobile, completed: () => missionSnapshot().completed })
  initHandoffs({ scene: gfx.scene, root: world.cityRoot, small: device.mobile, next: nextReceiver })
  initGrounds({ root: world.cityRoot, small: device.mobile, materials, reducedMotion: () => cam.reducedMotion })
  initDowntown({ root: world.cityRoot, small: device.mobile, materials, reducedMotion: () => cam.reducedMotion })
  initPursuit({
    scene: gfx.scene,
    materials,
    atlas,
    graph: world.graph,
    collision,
    catchEl: els.catchFade,
    catchLabel: els.catchLabel,
    // What the player can see, so patrols arrive and leave out of sight.
    camera: () => cam.camera,
  })
  initCarDamage({ scene: gfx.scene, beatenCars })
  initWreckBits(gfx.scene)
  bus.on('impact-dust', impactDust)
  initCompliance({
    // Repainted: they lose you and drive off.
    onClear: () => {
      repainted()
      onComplianceCleared({ leave: true })
    },
    onTierChange: (next) => onComplianceTierChange(next),
  })
  initReplay({
    scene: gfx.scene,
    materials,
    atlas,
    collision,
    seed: state.seed,
    elements: {
      rewind: document.getElementById('rewind'),
      rewindBtn: document.querySelector('[data-pause="rewind"]'),
    },
  })
  initStory({ scene: gfx.scene, materials, atlas, onOpen: () => {
    setPaused(true)
    els.pause?.classList.add('hidden')
    playerCharacter?.playInteraction()
  }, onClose: () => setPaused(false) })
  world.school = initNightSchool(data.world, world.cityRoot, collision, {
    pause: () => {
      setPaused(true)
      els.pause?.classList.add('hidden')
    },
    resume: () => {
      if (world.atSchool) { world.atSchool = false; setObjective('') }
      setPaused(false)
    },
    route: site => {
      if (!freeToRoute()) return false
      world.atSchool = false
      setWaypoint(site.at, site.name, 'map')
      setObjective('NIGHT SCHOOL · ' + site.short.toUpperCase())
      return true
    },
  })
  registerSport('tennis', createTennis)
  registerSport('soccer', createSoccer)
  registerSport('boxing', createBoxing)
  initSports({ scene: world.cityRoot, materials, atlas, collision, getQuality, onOpen: () => {
    setPaused(true)
    els.pause?.classList.add('hidden')
    playerCharacter?.playInteraction()
  }, onClose: () => setPaused(false) })
  initPrintStudio({ scene: world.cityRoot, actorScene: gfx.scene, materials, atlas, collision, saveStatus, onOpen: () => {
    setPaused(true)
    els.pause?.classList.add('hidden')
    playerCharacter?.playInteraction()
  }, onClose: () => setPaused(false) })
  if (embedded) initLastRecord({ scene: world.cityRoot, actorScene: gfx.scene, materials, atlas, collision, onOpen: () => {
    setPaused(true)
    els.pause?.classList.add('hidden')
    playerCharacter?.playInteraction()
  }, onClose: () => setPaused(false) })
  playerCharacter?.refreshGroundSurfaces()
  const slots = initSaves({ scene: gfx.scene, materials, atlas, vehicles: world.vehicles, collision, world, onLoad: () => {
    hicks.clear()
    endArrivalFlight()
    world.atLanding = false
    world.atSchool = false
    cam.bridgeView = 0
    world.flockUntil = 0
    if (isKeeperOpen()) closeKeeper()
    streetCombat?.reset()
    world.transitBusy = false
    world.crateQuestActive = false
    afterHunt = null
    resetAudioTransport()
    transport.time = 0
    transport.beat = 0
    transport.bar = 0
    syncPauseGradeLabel()
    setPaused(false)
  } })
  initSaveMenu({ close: () => { hideSaveMenu(); setPaused(true) }, start: startGame })
  presentationTier = getQuality().tier
  updateLoftScene(presentationTier)
  buildSkateRails(world.cityRoot, materials, atlas, data.blocks.vertexLighting, collision, data.world.skatePark)
  const parkBoard=spawnVehicle(gfx.scene,materials,atlas,'skateboard',data.world.skatePark.board.x,data.world.skatePark.board.z,data.world.skatePark.board.yaw,state.seed+':park-board')
  parkBoard.id='park-board';parkBoard.y=data.world.skatePark.ground.height;parkBoard.mesh.position.y=parkBoard.y;world.vehicles.push(parkBoard)
  // Keep the race bridge above live for Tess. Defer character work, shader
  // warmup and the first draw when the player is already in the Arcade.
  if (!host.active) await host.whenActive()
  if (graphicsFailed) return
  nearCharacters = await createNearCharacters(gfx.scene, { tier: presentationTier, surfaceRoot: world.cityRoot })
  if (!host.active) await host.whenActive()
  if (graphicsFailed) return
  actorBatcher = createActorBatcher(gfx.scene)
  world.riverStop = riverLanding(data.world)
  const landing = riverArrival(data.world, query, slots)
  const school = query.fromSchool && !query.to
    ? data.world.activityPlaces.find(place => place.kind === 'mural' && place.id === query.schoolWall)
      ?? data.world.activityPlaces.find(place => place.id === 'garage-school') : null
  const arrival = landing || (school && { ...school.at, yaw: school.yaw - Math.PI }) || windowArrival(data.world, query, slots)
  if (arrival && !pendingCheat) {
    const start = collisionSafeArrival(arrival)
    if (school) world.atSchool = school
    else if (landing) world.atLanding = true
    else world.promenade = start
    teleportPlayer(start.x, start.z, arrival.yaw)
    cam.target.set(start.x, data.world.camera.footFocusHeight ?? 1.45, start.z)
    setCameraMode('chase')
    if (!landing && !school) cam.bridgeView = 1
  }
  initDebug({ root: els.debugRoot, readout: els.debugReadout, buttons: els.debugButtons }, collision)

  // Keep race results and saves wired while the Arcade is open. Compile the
  // first frame only when there's a visible city to show it in.
  if (!(await firstFrame.wait())) return
  applyGrade(state.grade.current, 1)
  setCompliance(0)
  resize()
  updateCamera(0, state.player, { x: 0, z: 0 }, canvasAspect(), world.collision)
  actorBatcher?.update(cam.camera)
  updateTrafficCabins(cam.camera)
  renderFrame(cam.camera)
  els.boot?.classList.add('scene-ready')
  window.addEventListener('resize', () => { resize(); pausedFrameDirty = true })
  bus.on('pinch', (v) => setPinch(v))

  exposeAuditApi({
    ready: true,
    stats: () => state.stats,
    traversal: () => ({ ...player.traversal }),
    loftSnapshot,
    /** Read-only game-feel evidence: last bump, pole sways, impacts, shake. */
    feel: () => ({ ...feelSnapshot(), stuckEvents: slideStats.stuckEvents }),
    setFeelIntensity,
    /** The live static collision world, for smokes that place test fixtures. */
    collision: () => world.collision,
    /** The route the minimap is drawing to the current waypoint. */
    route: currentRoute,
    tapes: tapesSnapshot,
    streetStories: streetStoriesSnapshot, regulars: regularsSnapshot, fieldNotes: fieldNotesSnapshot, wardrobe: wardrobeSnapshot, street: streetSnapshot, storefronts: storefrontsSnapshot, shops: shopsSnapshot, upstate: upstateSnapshot, dj: djSnapshot, endSet, carDamage: carDamageSnapshot, crashCar: debugCrashCar, crashes: crashSnapshot, wreckBits: wreckBitCount, streetRace: () => hicks?.streets?.snapshot() || null, carHits: carHitCount, setTime: setTimeSnapshot, playSetTime: debugPlaySetTime, pressSetTime: debugSetTimePress,
    labFronts: labFrontsSnapshot,
    arcadeStops: () => embedded ? ARCADE.map(stop => ({ ...stop })) : [],
    life: lifeSnapshot,
    gig: gigSnapshot,
    startGig,
    dropGig,
    buyCoffee,
    photo: photoSnapshot,
    openPhotoMode,
    snapPhoto,
    phone: () => ({ open: isPhoneOpen() }),
    triangleTotal: built.triangles,
    setWaypoint,
    getWaypoint,
    focusFirstMission,
    startMission,
    startMissionById,
    confirmMissionBriefing,
    missionSnapshot,
    odettesSnapshot,
    handoffsSnapshot,
    harborMeterSnapshot,
    downtownSnapshot,
    cinemaSnapshot,
    enterInterior,
    exitInterior,
    interiorSnapshot,
    noteMissionKick,
    noteAimLane,
    dismissDialogue,
    setComplianceTier,
    complianceSnapshot,
    pursuitSnapshot,
    policeCallouts: policeCalloutSnapshot,
    cycleCameraMode,
    getCameraMode,
    getDrivingView,
    setCameraMode,
    getQuality,
    setQuality,
    feedQualityGovernor,
    audioSnapshot,
    getVolume,
    trafficSnapshot,
    storySnapshot, focusStory, openStory, isStoryOpen, sportsSnapshot, printStudioSnapshot,
    characterStats: () => playerCharacter?.stats,
    nearCharacterStats: () => nearCharacters?.stats,
    streetCombatSnapshot: () => streetCombat?.snapshot(),
    saveGame, loadGame, saveSlots, saveStatus,
    actorBatchStats: () => actorBatcher?.stats,
    renderAuditView: (camera) => {
      updateOpaqueFogCull(camera, world.cityRoot)
      nearCharacters?.update(0, state, camera, cam.reducedMotion, camera === cam.camera && cam.modeId === 'chase')
      actorBatcher?.update(camera)
      updateTrafficCabins(camera)
      renderFrame(camera)
      return { ...state.stats }
    },
    beginRecordingRun,
    endRecordingRun,
    startRewindCompare,
    stopCompare,
    hasValidRun,
    getReplayPhase,
    getLastMetrics,
    replaySnapshot,
    debugPullPursuersToPlayer: async () => {
      const mod = await import('../game/pursuit.js')
      mod.debugPullPursuersToPlayer()
    },
  })

  if (graphicsFailed) return
  setBoot(1, 'ready')
  state.ready = true
  // Street furniture is already visible and solid. Its authored models can
  // arrive independently of both the start button and the player's save.
  void streamUrbanProps()
  bus.emit('saves-changed')

  if (query.debug) console.info(
    `[raffi-world] compiled — ${built.triangles.toLocaleString()} tris generated, ` +
    `${built.collision.length} colliders, ${world.vehicles.length} cars, seed "${state.seed}"`
  )

  if (query.auto || pendingCheat || pendingHicks) {
    startGame()
  } else {
    els.bootStart?.classList.remove('hidden')
    els.bootStart?.addEventListener('click', startGame, { once: true })
  }
}

const freeToRoute = () => !(state.mission.active || state.interior || gigSnapshot() || world.transitBusy || hicks?.active() || hicks?.streets?.active() || river.active)

/** A card on the desktop's study shelf sends you to the job or the person who teaches it. */
function routeToCard() {
  const { jobs, notes } = data['field-notes']
  const note = notes.find((item) => item.card === pendingCard)
  pendingCard = null
  if (!note) return
  if (!freeToRoute()) return toast('Finish your activity and step outside first.', 4)
  if (pointToMission(Object.keys(jobs).find((id) => jobs[id].note === note.id))) return
  const { at, to } = note.next.find((step) => step.at)
  setWaypoint(at, to, 'map')
  setObjective('GO TO · ' + to)
}

function startTapeRace() {
  pendingHicks = false
  if (state.paused || !hicks.available() || sideActivityOpen() || isStoryOpen() || isKeeperOpen()) {
    toast('Return to free roam, then pick Hicks Hook on the East River phone page.', 4)
    return
  }
  let tape
  try { tape = readHicksTape(localStorage.getItem(HICKS_TAPE)) } catch { /* First run. */ }
  const ride = hicks.choices().find(car => tape ? car.id === tape.car : car.current)
  if (!ride) return toast('Car unavailable. Pick a ride on the East River phone page.', 4)
  ride.start()
}

function startGame() {
  if (gameStarted || graphicsFailed) return
  gameStarted = true
  // Let Tab, Space and Enter work on Step outside and Continue. Only bind
  // gameplay keys once the player has left those buttons behind.
  initInput({
    canvas: els.canvas,
    zone: els.zone, base: els.base, knob: els.knob,
    action: els.action, second: els.second, radio: els.btnRadio, cam: els.cam,
    jump: els.jump, slide: els.slide,
    exit: els.exit, punch: els.punch, handbrake: els.handbrake,
    pauseButton: els.pauseButton,
    phoneButton: els.phoneButton,
    touchRoot: els.touchRoot,
  })
  els.boot?.classList.add('hidden')
  els.canvas.inert = false
  els.hud.inert = false
  els.debugRoot.inert = false
  els.hud?.setAttribute('aria-hidden', 'false')
  els.canvas?.focus({ preventScroll: true })
  setCameraMode('chase')
  void unlockAudio()
  bus.emit('start')
  beginRecordingRun()
  const d = districtAt(state.player.x, state.player.z)
  if (d) bus.emit('district', d)
  if (!device.touch && !query.auto && !pendingHicks) toast('WASD move · Drag to look · E interact · R radio · P phone', 4.5)
  if (pendingHicks) startTapeRace()
  else if (pendingCard) routeToCard()
  else if (world.atSchool) {
    setWaypoint(null)
    setObjective('NIGHT SCHOOL · ' + world.atSchool.short.toUpperCase())
  } else if (world.atLanding) {
    setWaypoint(null)
    setObjective('')
  } else if (world.promenade) {
    setWaypoint(LOFT.starts.stairs, 'Blue Loft', 'map')
    setObjective('BLUE LOFT · BEHIND CRIB GARAGE')
    queueDialogue('promenade-arrival', { duration: 6 })
    if (presentationTier !== 'performance' && !cam.reducedMotion) {
      world.flight = buildFlock(world.atlas, gfx.materials.opaque)
      gfx.scene.add(world.flight.mesh)
    }
  } else if (query.to) {
    queueDialogue(['greeter-hello', 'greeter-brief', 'greeter-quest'], {
      substitutions: { name: query.to },
      duration: 4.5,
    })
  } else {
    queueDialogue('garage-choice', { duration: 5.5 })
  }
  last = performance.now()
  requestAnimationFrame(loop)
  if (pendingCheat) { openCheatMenu(pendingCheat.code); pendingCheat = null }
}

// ------------------------------------------------------------------ loop ---

let last = performance.now()
let hourCheck = 0
let frameElapsed = 0
let frameCount = 0

function resetFrameClock() {
  last = performance.now()
  frameElapsed = frameCount = 0
  simulation.reset()
  previousPlayer = null
  renderPoses.reset()
}

function endArrivalFlight() {
  if (!world.flight) return
  world.flight.mesh.removeFromParent()
  world.flight.mesh.geometry.dispose()
  world.flight = null
}

function updateLoftScene(tier) {
  if (world.flight) {
    const t = state.time
    if (t > 7 || tier === 'performance' || cam.reducedMotion || state.interior) endArrivalFlight()
    else {
      const { mesh, animate } = world.flight
      mesh.position.set(world.promenade.x - 8 - t * 1.9, 7 + 0.4 * t, world.promenade.z - 21 + 3.8 * t)
      mesh.rotation.y = -0.46
      animate(t)
    }
  }
  const { x, z } = state.player
  world.loft.update({
    x, z, tier, time: state.time, reducedMotion: cam.reducedMotion,
    called: state.time < world.flockUntil, hidden: Boolean(state.interior),
  })
}

function updateFootControls(enabled, ctx, skating, dialogue, mission, upstairs) {
  const motion = player.traversal
  const grip = enabled && motion && (motion.phase === 'climb' || motion.grip < 0.99)
  els.grip.classList.toggle('hidden', !grip)
  if (grip) els.gripLeft.value = motion.grip
  if (!device.touch) return
  const extras = els.touchRoot.hasAttribute('data-extras')
  const actions = touchActions({
    foot: state.mode === 'foot', traversal: enabled, boarding: skating, dialogue,
    busy: world.transitBusy, mission, interaction: ctx.kind !== 'none', motion, upstairs,
    extras,
  })
  els.touchRoot.classList.toggle('on-foot', enabled)
  els.touchRoot.classList.toggle('skating', skating)
  els.jump.classList.toggle('hidden', !actions.jump)
  els.slide.classList.toggle('hidden', !actions.slide)
  els.action.classList.toggle('hidden', !actions.action)
  els.punch.classList.toggle('hidden', !actions.punch)
  const manual = skating ? 'MANUAL' : 'SLIDE'
  if (els.slide.textContent !== manual) els.slide.textContent = manual
  const punch = skating ? 'GRAB' : 'PUNCH'
  if (els.punch.textContent !== punch) {
    els.punch.textContent = punch
    els.punch.setAttribute('aria-label', skating ? 'Hold a grab in the air' : 'Punch')
  }
  const label = skating ? 'OLLIE' : motion?.phase === 'climb' || motion?.nearClimb ? 'CLIMB'
    : motion?.phase === 'drift' ? 'COAST' : motion?.phase === 'grab' ? 'PULL' : 'JUMP'
  if (els.jump.textContent !== label) els.jump.textContent = label
  const swipe = enabled && !extras && label === 'JUMP' && motion?.phase === 'ground' && motion.grounded
  els.jump.toggleAttribute('data-swipe', !!swipe)
  const help = skating ? 'Hold and release to ollie' : swipe ? 'Jump, swipe down to slide' : 'Jump, hold to climb or slow a fall'
  if (els.jump.getAttribute('aria-label') !== help) els.jump.setAttribute('aria-label', help)
}

/**
 * The scene behind a panel or the decks, from its own camera. The hands and
 * the sound run on every frame; the picture is budgeted separately, leaving
 * the quality governor on the street clock.
 */
function drawBehind(from, now, aspect, fullRate = false) {
  if (!fullRate && now - behindAt < (aspect < 1 ? 65 : 45)) return
  const view = from()
  if (!view) return
  const wasVisible = playerCharacter?.model.visible
  if (playerCharacter) playerCharacter.model.visible = false
  try {
    // Pausing for a relay bypasses the street camera's visibility pass.
    // Re-evaluate the neighborhood from the aerial lens, including on a skip.
    if (world.cityRoot && !state.interior) {
      view.updateMatrixWorld(true)
      updateOpaqueFogCull(view, world.cityRoot)
    }
    nearCharacters?.update(Math.min(0.1, (now - behindAt) / 1000), state, view, cam.reducedMotion)
    actorBatcher?.update(view)
    renderFrame(view)
    behindAt = now
  } finally {
    if (playerCharacter) playerCharacter.model.visible = wasVisible
  }
}

function loop(now) {
  requestAnimationFrame(loop)

  const realDt = Math.max(0, (now - last) / 1000)
  const dt = Math.min(realDt, 0.05)
  last = now
  // Every frame, paused or not: picking a tape on the phone plays it at once, and a hidden World stops it.
  syncHostedMix()
  if (!host.active || graphicsFailed || document.hidden || world.crateQuestActive || river.active) { simulation.reset(); previousPlayer = null; renderPoses.reset(); return }
  state.stats.frameMs = realDt * 1000
  frameElapsed += realDt
  frameCount++
  if (frameElapsed >= 0.5) { state.stats.fps = Math.round(frameCount / frameElapsed); frameElapsed = 0; frameCount = 0 }
  state.dt = dt
  state.frame++
  let renderAlpha = 1
  let displayedPlayer = state.player

  const aspect = els.canvas.clientWidth / Math.max(els.canvas.clientHeight, 1)

  updateLoftKeeper(state.paused ? 0 : dt, player.traversal?.route)
  if (panelOpen()) {
    simulation.reset()
    updatePanel(realDt)
    drawBehind(() => panelView(aspect), now, aspect, waveOpen())
    updateAudio({ dialogue: false, vehicle: null })
    endInputFrame()
    return
  }
  if (stationOpen() && !isSetTimeOpen()) {
    simulation.reset()
    updateStations(realDt)
    updateAudio({ dialogue: true, vehicle: null })
    endInputFrame()
    return
  }
  if (isKeeperOpen()) {
    simulation.reset()
    updateAudio({ dialogue: true, vehicle: null })
    // The city is paused. Keep the main thread free for the two taps
    // between changes to the keeper's demonstration.
    if (keeperPoseChanged()) {
      actorBatcher?.update(cam.camera)
      updateTrafficCabins(cam.camera)
      renderFrame(cam.camera)
    }
    endInputFrame()
    return
  }

  if (world.school?.active) { endInputFrame(); return }
  if (sideActivityOpen()) {
    simulation.reset()
    updateSideActivities(document.hidden ? 0 : dt)
    endInputFrame()
    return
  }

  // SET TIME owns the screen, the keys and the pads while the decks are up; the
  // mission hears the verdict the frame after the result card closes.
  if (isSetTimeOpen()) {
    simulation.reset()
    updateSetTime()
    const floor = liveFloor()
    if (floor && state.interior?.id === 'club-floor') drawBehind(() => boothView(activeInterior(), floor, aspect), now, aspect)
    else if (floor && isPartySet()) drawBehind(() => partyView(floor, aspect), now, aspect)
    updateAudio({ dialogue: false, vehicle: null })
    endInputFrame()
    return
  }

  updateInput(state.mode, player.vehicle?.kind || null)
  // The Engineer waits for the player to turn over the tape. Do not consume
  // the same tap as NEXT or let an unseen line type under the end card.
  if (finaleOpen()) {
    simulation.reset()
    if (consume('action') || consume('primary') || consume('space') || consume('pause')) dismissFinale()
    endInputFrame()
    return
  }

  updateSports()
  updatePrintStudio(dt)
  if (isSportsOpen() || isPrintStudioOpen() || isFlyerTagOpen()) {
    simulation.reset()
    endInputFrame()
    return
  }
  updateStory(dt)
  if (consume('pause') && !world.crateQuestActive) {
    if (isStoryOpen()) closeStory()
    else setPaused(!state.paused)
  }
  if (consume('map') && !world.crateQuestActive && !isStoryOpen()) {
    if (isWorldMapOpen()) { hideWorldMap(); setPaused(true) }
    else openWorldMap()
  }
  if (consume('phone') && !world.crateQuestActive && !isStoryOpen()) {
    if (isPhoneOpen()) setPaused(false)
    else openPhone()
  }
  if (consume('cheats') && !world.crateQuestActive && !isStoryOpen()) {
    if (cheatsOpen()) setPaused(false)
    else openCheatMenu()
  }

  if (!state.paused) {
    updateNewsstand()
    if (consume('radio')) cycleStation(1)
    if (consume('horn') && state.mode === 'vehicle') soundHorn(player.vehicle)
    // CAM / C / V: classic → CHASE 3D → FREE 3D → birds → classic.
    // First press leaves iso into real perspective (what players expect from C).
    // Q / X snap (iso) or orbit (chase/free).
    if (consume('cam')) {
      const mode = cycleCameraMode(1)
      const tip = mode.kind === 'persp'
        ? (mode.id === 'chase' ? ' · Q/X orbit · C again FREE' : ' · Q/X orbit · C again')
        : ' · C again for 3D'
      toast(device.touch ? mode.label : 'CAMERA · ' + mode.label + tip, 2.2)
    }
    if (consume('rotate-left')) rotateView(1)
    if (consume('rotate-right')) rotateView(-1)
    if (input.look.x || input.look.y) orbitView(input.look.x, input.look.y)

    // Context priority: dialogue → mission/transit → nearby ride. Touch GAS
    // is a distinct input from keyboard E, so it can never eject the rider.
    const aboveStreet = onUpperLevel(state)
    const door = interiorDoorContext()
    // Whoever has work for you is not also here to chat.
    const work = workContext()
    const offer = missionContext(door, embedded)
    // At the decks, B-Side’s door also covers the last metre of the party.
    const atDecks = work && nightOn()
    const home = work || offer || world.transitBusy || pursuitBlocksControl() ? null : apartmentContext(state, world.apartment)
    let ctx = aboveStreet
      ? contextAction([], player.traversal.grounded ? [loftKeeperContext()] : [])
      : ['club-floor', 'mainframe', 'pitch'].includes(state.interior?.id) ? contextAction([], [state.interior.id === 'club-floor' && clubContext(), patchContext(), penaltyContext(), door])
      : contextAction(world.vehicles, [work, home, work ? null : partyContext(), work ? null : regularContext(), recordShopQuest(), world.school.context(), storyContext(), sportsContext(), printStudioContext(), offer, transitAction(), offer?.atDoor || atDecks ? null : door, labFrontContext(), newsstandContext(), storefrontContext(), shopContext(), shopSpotContext(), digContext(), boothContext(), gigContext(), coffeeContext(), work ? null : streetStoryContext(), lastRecordContext(), raceCabinetContext(arcadeContext(state, embedded)), riverContext(state, world.riverStop)])
    // A nearby ride or person takes precedence over the garage forecourt.
    if (ctx.kind === 'none' && !aboveStreet) ctx = hicks.garageContext() || ctx
    const controls = player.vehicle?.controls
    const dialogueBlocking = isDialogueBlocking()
    const missionAction = missionActionLabel()
    const canTraverse = state.mode === 'foot' && !state.interior && !dialogueBlocking && !world.transitBusy && !missionWantsAction() && !pursuitBlocksControl()
    // Errands, rides and doors always win. Keep Space available to jump.
    if (canTraverse && ctx.kind === 'none' && !aboveStreet && player.traversal?.grounded &&
        !missionAction && !state.mission.active && !work && !gigSnapshot() && getReplayPhase() !== 'comparing') {
      ctx = neighborContext() || ctx
    }
    const skating = player.vehicle?.kind === 'skateboard' && !dialogueBlocking && !world.transitBusy
    updateFootControls(canTraverse, ctx, skating, dialogueBlocking, missionAction, aboveStreet)
    updateBoardInput(skating)
    if (canTraverse && !cam.reducedMotion) {
      for (const ride of world.vehicles) {
        if (ride.traffic && (ride.x - state.player.x) ** 2 + (ride.z - state.player.z) ** 2 < 81) prepareDriver(ride)
      }
    }
    setActionLabel(
      dialogueBlocking ? (choosingReply() ? 'LATER' : 'NEXT')
        : missionAction || (state.mode === 'vehicle' ? controls?.action || 'GAS' : ctx.label)
    )
    els.action?.classList.toggle('nitro', !dialogueBlocking && !missionAction && player.vehicle?.kind === 'car')
    els.action?.classList.toggle('boosting', !!player.vehicle?.boosting)
    setSecondLabel(state.mode === 'vehicle' ? controls?.second || 'BRAKE' : 'RUN')
    setCamLabel(getCameraMode().label.split(' ')[0] || 'CAM')
    const rideSpeed = Math.abs(player.vehicle?.speed || 0)
    els.exit?.classList.toggle('hidden', state.mode !== 'vehicle' || (device.touch && rideSpeed > 0.8))
    els.handbrake?.classList.toggle('hidden',state.mode !== 'vehicle' || player.vehicle?.riderVisible || dialogueBlocking)
    els.touchRoot?.classList.toggle('mounted', state.mode === 'vehicle')
    // The phone's call card. A computer keeps the full box and its Continue button.
    els.touchRoot?.classList.toggle('dialogue', device.touch && dialogueBlocking)
    // Touch offers EXIT only at a stop. On a keyboard the exit
    // key shows when you get in and whenever you stop, so a ride is never a
    // trap, but it does not ride along on screen for the whole drive. It goes
    // above 3 m/s and comes back below 1 m/s, so it does not flicker while you
    // edge about at walking pace.
    if (state.mode !== 'vehicle' || rideSpeed < 1) world.cruising = false
    else if (rideSpeed > 3 && state.time - (world.mountedAt ?? -Infinity) > 3) world.cruising = true
    const hint = canTraverse && ctx.kind === 'none' ? loftHint(state.player, device.touch, input.padActive) : null
    setInteractionPrompt(dialogueBlocking || world.transitBusy || (device.touch && state.mode === 'vehicle') || world.cruising ? null : hint || movementPrompt(ctx))
    els.action?.classList.toggle('hint', !device.touch && !dialogueBlocking && state.mode !== 'vehicle' && ctx.kind !== 'none')

    const keyboardAction = consume('action')
    const touchPrimary = consume('primary')
    const spacePressed = consume('space')
    consume('second')
    const punchPressed = consume('punch')
    if (punchPressed && !skating && !aboveStreet && !dialogueBlocking && !world.transitBusy) streetCombat?.punch()
    updateTraversalInput(canTraverse, spacePressed && (ctx.kind === 'none' || ctx.kind === 'neighbor'))
    const spaceAction = state.mode !== 'vehicle' && spacePressed && ctx.kind !== 'neighbor'
    const spaceMicroExit = state.mode === 'vehicle' &&
      player.vehicle?.kind === 'scooter' &&
      spacePressed
    const exitPressed = consume('exit')
    // Nonblocking calls auto-dismiss and never steal throttle, exit, or world
    // interactions. Only an authored blocking conversation owns NEXT.
    const first = consume('replyFirst'), second = consume('replySecond')
    const dialogueHandled = dialogueBlocking && (choosingReply() && (first || second)
      ? chooseReply(first ? 0 : 1)
      : (keyboardAction || touchPrimary || spaceAction) && advanceDialogue())

    // All context inputs are edge-triggered, so a time lock is unnecessary.
    // Keeping transitions immediately responsive also means a control that is
    // already visible can never swallow the player's first press.
    if (input.move) noteAimLane(input.move.x)

    if (!dialogueHandled && !isDialogueBlocking()) {
      if (missionWantsAction() && (keyboardAction || touchPrimary || spaceAction)) {
        noteMissionKick()
      } else if ((keyboardAction || exitPressed || spaceMicroExit) && state.mode === 'vehicle') {
        if (!isBoardTrickActive()) {
          // A car remembers what it was playing for the next time you get in.
          if (player.vehicle) player.vehicle.radioStation = state.radio.on ? state.radio.stationIndex : -1
          exitVehicle(world.collision)
        }
      } else if ((keyboardAction || touchPrimary || spaceAction) && state.mode !== 'vehicle') {
        if (ctx.kind === 'loft') talkToKeeper(ctx.target)
        else if (ctx.kind === 'neighbor') startConversation(ctx.target, currentHour(), state.compliance.tier)
        else if (ctx.kind === 'enter') {
          const handoff = cam.reducedMotion || !playerCharacter ? null : beginDriverHandoff(ctx.target, state.player, world.collision, state.time)
          if (enterVehicle(ctx.target, handoff)) onRideMounted(ctx.target)
        }
        else if (ctx.kind === 'transit') void beginFastTravel(ctx.target)
        else if (ctx.kind === 'story') openStory(ctx.target)
        else if (ctx.kind === 'sports') openSports()
        else if (ctx.kind === 'mural') world.school.open(ctx.target)
        else if (ctx.kind === 'print-studio') openPrintStudio()
        else if (ctx.kind === 'mission') startMission(ctx.target)
        else if (ctx.kind === 'crate-intro') openCrateQuest(ctx.target)
        else if (ctx.kind === 'crate-quest') openCrateQuest()
        else if (ctx.kind === 'apartment') {
          resetInput()
          plantFeet()
          const pin = getWaypoint()
          if (pin?.source === 'map' && pin.x === ctx.x && pin.z === ctx.z) {
            setWaypoint(null)
            setObjective('')
          }
          window.parent.postMessage({ type: 'raffi-world:apartment', action: 'enter' }, location.origin)
          endInputFrame()
          return
        }
        else if (ctx.kind === 'garage') hicks.openGarage()
        else if (ctx.kind === 'interior-enter') enterInterior(ctx.target, { door: ctx.door })
        else if (ctx.kind === 'interior-exit') leaveMissionRoom(ctx.door)
        else if (ctx.kind === 'patch') practicePatch()
        else if (ctx.kind === 'practice') rehearse(ctx.target)
        else if (ctx.kind === 'lab-door') openLabRoom(ctx.target)
        else if (ctx.kind === 'arcade') openArcade(ctx.target, true)
        else if (ctx.kind === 'river') boardRiver()
        else if (ctx.kind === 'tag-flyer') openFlyerTag()
        else if (ctx.kind === 'newsstand') openPhone('news')
        else if (ctx.kind === 'gig') { const problem = startGig(ctx.target); if (problem) toast(problem, 3) }
        else if (ctx.kind === 'coffee') buyCoffee()
        else if (ctx.kind === 'street-story') talkToStreetStory(ctx.target)
        else if (ctx.kind === 'work') askForWork(ctx.target)
        else if (ctx.kind === 'party-encore') playEncore()
        else if (ctx.kind === 'b-side') useShopSpot(ctx.target)
        else if (ctx.kind === 'regular') talkToRegular(ctx.target)
        else if (ctx.kind === 'regular-offer') {
          // Retire just the pin we followed. Keep another errand en route.
          const pin = getWaypoint()
          if (pin?.source === 'map' && pin.x === ctx.x && pin.z === ctx.z) {
            setWaypoint(null)
            setObjective('')
          }
          takeOffer(ctx.target)
        }
        else if (ctx.kind === 'shop') openShopPanel(ctx.target)
        else if (ctx.kind === 'train') void rideTrain('up')
        else if (ctx.kind === 'train-back') void rideTrain('home')
        else if (ctx.kind === 'dig') dig(ctx.target)
        else if (ctx.kind === 'club-set' || ctx.kind === 'club-dance') playClub()
        else if (ctx.kind === 'dj-set') openDjSet()
        else if (ctx.kind === 'dj-wait') toast('Marisol: “Next set’s in a bit. Get a taco.”', 2.6)
        else if (ctx.kind === 'dug') toast('Picked clean. Try another crate.', 2)
      }
    }

    // The parent now owns input; do not advance actors or mission clocks on this frame.
    if (panelOpen() || stationOpen() || isSetTimeOpen() || world.crateQuestActive || world.school.active || river.active || isStoryOpen() || isSportsOpen() || isPrintStudioOpen() || isKeeperOpen()) {
      endInputFrame()
      return
    }
    const flying = state.debug.on && updateDebugCamera(dt, input)
    const simulationFrame = simulation.advance(realDt, (dt) => {
      if (stationOpen()) return false
      previousPlayer = { ...state.player }
      renderPoses.capture(gfx.scene)
      state.dt = dt
      state.time += dt
      // Pole sways run on simulation time, so they pause and settle with the game.
      updateFeel(dt)
      updateTransport(dt)
      stepParty(dt)
      stepOdettes()
      if (nightOn()) updateCityPower(dt, state.player, cam.reducedMotion ? 0 : songPulse())
      if (!world.transitBusy && !state.interior) {
        updateTraffic(dt)
        updateCoastingCars(dt, world.collision)
      }
      if (!flying && !world.transitBusy && !isDialogueBlocking() && !missionWantsAction()) {
        if (!onUpperLevel(state)) streetCombat?.update(dt)
        updatePlayer(dt, input, world.collision, state.radio.beatPhase, world.vehicles)
        input.jumpPressed = false
        input.slidePressed = false
        if (!onUpperLevel(state)) {
          updateTapes()
          updateStreetStories(dt)
        }
        updateRegulars(dt)
        updateDig(dt, missionSnapshot().active === 'crate-dig' && !stationOpen())
        updateLife(dt, state.mode === 'vehicle' ? player.vehicle?.kind || 'car' : null)
        updateGigs(dt)
      }

      if (!world.transitBusy && !isDialogueBlocking()) { updateMissions(dt); updateFieldNotes(); updateSideActivities(dt) }
      if (stationOpen()) return false
      if (!world.transitBusy) updateCompliance(dt)
      if (!world.transitBusy) updateCarDamage(dt)
      if (!world.transitBusy && !state.interior) { updatePursuit(dt); updateCrashes(dt); updateLightRides(dt); stepHandoffs(dt) }

      // Ambient NPCs + replay buffers / ghosts (signature mechanic).
      updateReplay(dt, {
        hour: currentHour(),
        // People on the street clear out of the way of officers and patrol cars.
        threatNear: pursuerNear,
      })

      if (!world.transitBusy) settlePlayerContacts(world.collision)
      if (state.interior?.id === 'club-floor') updateClub(activeInterior())
      hicks.update(dt)

      // Catch freeze owns locomotion for the invite beat.
      if (pursuitBlocksControl()) {
        if (player.vehicle) {
          player.vehicle.speed = 0
          player.vehicle.lateral = 0
        }
        state.player.vx = 0
        state.player.vz = 0
        state.player.speed = 0
      }

      // District entry (inside a room the position is the room's own, not the city's).
      const d = state.interior ? null : districtAt(state.player.x, state.player.z)
      if (d && d.id !== state.district) {
        state.district = d.id
        bus.emit('district', d)
      }

      // System clock drives time of day when nothing else has forced a grade.
      hourCheck += dt
      if (hourCheck > 10) {
        hourCheck = 0
        refreshDusk()
        if (!state.grade.forced && !state.radio.on) requestGrade(gradeForHour(currentHour()))
      }

      updateSaves(dt)
      return !state.paused && !world.crateQuestActive && !sideActivityOpen()
    })
    renderAlpha = simulationFrame.alpha
    state.stats.simulation = simulationFrame
    displayedPlayer = interpolatePlayer(previousPlayer, state.player, renderAlpha)
    const focus = flying
      ? { x: debugState.flyX, y: debugState.flyY, z: debugState.flyZ }
      : displayedPlayer
    const vel = flying ? { x: 0, z: 0 } : {
      x: state.player.vx, z: state.player.vz,
      lateral: player.vehicle?.lateral, slip: player.vehicle?.slip, boosting: player.vehicle?.boosting,
    }
    updateCamera(dt, focus, vel, aspect, flying ? null : world.collision, flying ? null : input.move)
    updatePropWobble(feelState.wobbles)
    stepHarborMeter()
    stepDowntown(dt)
    updateGrade(dt)
  } else {
    simulation.reset()
    previousPlayer = null
    renderPoses.reset()
  }

  // Fog-depth cull opaque city chunks only (never emissive/alpha/actors).
  const view = photoCamera() || shootoutCamera(aspect) || cam.camera
  if (world.cityRoot && view) {
    view.updateMatrixWorld(true)
    updateOpaqueFogCull(view, world.cityRoot)
  }

  if (!state.paused || pausedFrameDirty) {
    const tier = getQuality().tier
    updateLoftScene(tier)
    if (!state.paused && !state.interior) updateWreckBits(dt)
    if (!state.paused) drawParticles(gfx.scene, dt, tier, !cam.reducedMotion && feelState.intensity > 0 && !state.interior, smokeLight(gfx.lighting))
    if (tier !== presentationTier) {
      presentationTier = tier
      void nearCharacters?.setQuality(tier).catch(() => toast('Nearby character detail could not load. Street activity continues.', 4))
      void playerCharacter?.setQuality(tier).catch(() => toast('Character detail could not load. Your current character remains available.', 4))
    }
    if (!state.paused) renderPoses.apply(renderAlpha, player.sidesteps)
    try {
      const presentationState = { ...state, player: displayedPlayer, danceBeat: danceBeat() }
      playerCharacter?.update(state.paused ? 0 : dt, presentationState, cam.reducedMotion, view)
      nearCharacters?.update(state.paused ? 0 : dt, presentationState, view, cam.reducedMotion, view === cam.camera && cam.modeId === 'chase')
      actorBatcher?.update(view)
      updateTrafficCabins(view)
      renderFrame(view, now)
    } finally {
      renderPoses.restore()
      playerCharacter?.restoreBoardContact()
    }
    pausedFrameDirty = false
  }
  setAudioActive(host.active && !document.hidden && (!state.paused || state.storyPlayingMusic || state.sportsPlayingSound))
  updateAudio({ dialogue: els.subtitle?.classList.contains('show'), vehicle: player.vehicle, street: state.interior ? null : streetNoise() })
  updateStorefronts(dt)
  updateShops()
  updateDjGig(dt)
  updateHud(dt, player.vehicle)
  updateBoardHud(els.boardHud, player, isDialogueBlocking())
  updateRideCue(view, world.vehicles, onUpperLevel(state) || Boolean(photoCamera()) || isDialogueBlocking() || world.transitBusy || sideActivityOpen())
  updatePoliceCallouts(view, state.paused ? 0 : dt, Boolean(photoCamera()) || isDialogueBlocking() || world.transitBusy || sideActivityOpen() || Boolean(state.interior))
  updateHudContext()
  if (!state.paused) updateDialogueFrame(realDt)
  updateDebugReadout(dt)
  endInputFrame()
}

// ------------------------------------------------------------------ init ---

function showGraphicsError(error, contextLost = false) {
  let validSave=false,saveChecked=false
  try { if(data.world && data.missions && data.conversations){validSave=saveSlots().some(slot=>slot.valid);saveChecked=true} } catch {}
  const recovery=recoveryFor(error,{contextLost,validSave,saveChecked})
  graphicsFailed = true
  firstFrame.changed()
  if (river.active) {
    river.abort()
    document.getElementById('stage').inert = false
  }
  if (isKeeperOpen()) closeKeeper()
  state.ready = false
  resetInput()
  setAudioActive(false)
  const panel = document.getElementById('graphics-error')
  // Never tab into the loader or a paused game under the recovery panel.
  for (const sibling of panel.parentElement.children) sibling.inert = sibling !== panel
  const needsWebGL = recovery.kind === 'graphics-unavailable'
  const shelf = document.getElementById('graphics-shelf')
  const retry = document.getElementById('graphics-retry')
  shelf.hidden = !needsWebGL
  retry.textContent = needsWebGL ? 'Try 3D again' : 'Reload the game'
  document.getElementById('graphics-error-message').textContent = recovery.message
  document.getElementById('graphics-error-title').textContent = recovery.title
  document.getElementById('graphics-save-status').textContent = recovery.save
  document.getElementById('graphics-light').hidden = !recovery.offerPerformance
  panel.classList.remove('hidden')
  const primary = needsWebGL ? shelf : retry
  primary.focus()
}

document.getElementById('graphics-shelf')?.addEventListener('click', () => {
  if (window.parent === window) location.assign('/games')
  else window.parent.postMessage({ type: 'raffi-world:open-shelf', action: 'open' }, location.origin)
})
document.getElementById('graphics-retry')?.addEventListener('click', () => location.reload())
document.addEventListener('visibilitychange', () => {
  resetFrameClock()
  firstFrame.changed()
  setAudioActive(!document.hidden && host.active && (!state.paused || state.storyPlayingMusic || state.sportsPlayingSound))
  syncHostedMix()
})
window.addEventListener('pointerdown', () => { if (state.paused) pausedFrameDirty = true; if (state.ready && !state.paused) void unlockAudio() })
// A finger's pointerdown does not count as a gesture that may start audio; iPhone
// Safari only lets the audio context resume on the touch's end (touchend / pointerup).
for (const type of ['touchend', 'pointerup']) window.addEventListener(type, () => { if (state.ready && !state.paused) void unlockAudio() }, { passive: true })
window.addEventListener('keydown', () => { if (state.ready && !state.paused) void unlockAudio() })
document.getElementById('graphics-light')?.addEventListener('click', () => {
  const url = new URL(location.href)
  url.searchParams.set('lowfi', '1')
  url.searchParams.set('quality', 'performance')
  location.assign(url.href)
})
document.getElementById('view')?.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  showGraphicsError(new Error('WebGL context lost'), true)
})

boot().catch((err) => {
  console.error('[raffi-world] boot failed', err)
  showGraphicsError(err)
})
