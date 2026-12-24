import assert from "node:assert/strict"
import test from "node:test"
import fs from "node:fs"
import * as THREE from "three"
import { isInsideRepaintBay } from "../game/compliance-core.js"
import { drawRelayMarkers, mapPlaces, mapViewAngle, visibleMapPlaces } from "../game/minimap-details.js"

globalThis.location = { search: "" }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 800 }

const world = JSON.parse(fs.readFileSync(new URL("../data/world.json", import.meta.url), "utf8"))
const view = { x: 0, z: 0, scale: 1, radius: 100 }

test("explicit map pins keep ownership until a new objective or clear replaces them", async () => {
  const { setWaypoint, getWaypoint } = await import("../game/hud.js")
  const { state } = await import("../engine/state.js")
  const park = mapPlaces(world).find(place => place.kind === "sports")
  assert.ok(park, "park must be reachable through the authored map")
  setWaypoint(park, park.label, "map")
  assert.equal(getWaypoint().source, "map")
  assert.deepEqual(state.navigation.waypoint, getWaypoint())
  const observed = getWaypoint(); observed.source = "changed"
  assert.equal(getWaypoint().source, "map", "observation must not mutate the pin")
  setWaypoint({ x: 12, z: 24 }, "RETURN THE CRATE")
  assert.equal(getWaypoint().source, undefined, "a newly accepted objective owns its own route")
  setWaypoint(null)
  assert.equal(getWaypoint(), null)
  assert.equal(state.navigation.waypoint, null)
})

test("Heat suggests a repaint only when the player has no map route", async () => {
  const { data } = await import("../engine/state.js")
  const { setWaypoint, getWaypoint } = await import("../game/hud.js")
  const { initCompliance, setComplianceTier, complianceOwnsWaypoint } = await import("../game/compliance.js")
  data.world = world
  initCompliance()
  const park = mapPlaces(world).find(place => place.kind === "sports")
  setWaypoint(park, park.label, "map")
  const route = getWaypoint()
  setComplianceTier(1, 6)
  assert.deepEqual(getWaypoint(), route)
  assert.equal(complianceOwnsWaypoint(), false)
  setWaypoint(null)
  setComplianceTier(1, 6)
  assert.equal(complianceOwnsWaypoint(), true)
  assert.match(getWaypoint().label, /repaint/i)
  setWaypoint(park, park.label, "map")
  setComplianceTier(0, 0)
  assert.equal(complianceOwnsWaypoint(), false)
  assert.deepEqual(getWaypoint(), route)
  setWaypoint(null)
})

test("losing Heat or using a repaint bay redraws the route to the offered job from the new location", async () => {
  const { data, state } = await import("../engine/state.js")
  const { buildRoadGraph } = await import("../gen/roads.js")
  const { initHud, getWaypoint, currentRoute, setWaypoint } = await import("../game/hud.js")
  const { initMissions, focusFirstMission } = await import("../game/missions.js")
  const { initCompliance, setComplianceTier, updateCompliance, complianceOwnsWaypoint } = await import("../game/compliance.js")
  const { player } = await import("../game/player.js")
  data.world = world
  for (const name of ["missions", "dialogue", "props", "blocks"]) {
    data[name] = JSON.parse(fs.readFileSync(new URL("../data/" + name + ".json", import.meta.url)))
  }
  const ctx = new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (target, key) => target[key] ?? (() => {}) })
  const els = {
    minimapCanvas: { width: 256, height: 256, getContext: () => ctx },
    minimapLabel: {}, objective: {}, compliance: { dataset: {} },
  }
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  initHud(els, buildRoadGraph(world))
  initMissions({ scene: new THREE.Scene(), atlas, materials: {} })
  initCompliance()
  state.mode = "vehicle"
  player.vehicle = { speed: 10 }
  const [first, second] = world.repaintShops
  Object.assign(state.player, first.at)
  const job = focusFirstMission()
  assert.equal(job.id, "deal-clock")
  const check = () => {
    assert.equal(els.objective.textContent, "GO TO · " + job.name)
    assert.equal(els.minimapLabel.textContent, job.name)
    assert.deepEqual(getWaypoint(), { ...job.marker, label: job.name })
    assert.deepEqual(currentRoute()[0], { x: state.player.x, z: state.player.z })
    assert.deepEqual(currentRoute().at(-1), job.marker)
    assert.equal(complianceOwnsWaypoint(), false)
  }
  check()
  setComplianceTier(3, 45)
  assert.equal(getWaypoint().x, first.at.x)
  Object.assign(state.player, second.at)
  updateCompliance(1 / 60)
  assert.equal(getWaypoint().x, second.at.x)
  assert.equal(els.minimapLabel.textContent, world.repaint.label)
  setComplianceTier(0, 0)
  check()
  setComplianceTier(2, 25)
  player.vehicle.speed = .4
  updateCompliance(1 / 60)
  assert.equal(state.compliance.heat, 0)
  check()
  player.vehicle = null
  state.mode = "foot"
  setWaypoint(null)
})

test("a repaint suggestion cannot revive a retired job or erase a newer route", async () => {
  const { data, state } = await import("../engine/state.js")
  const { initCompliance, setComplianceTier } = await import("../game/compliance.js")
  const { getWaypoint, setObjective, setWaypoint } = await import("../game/hud.js")
  data.world = world
  initCompliance()
  const chase = () => {
    setWaypoint({ x: 60, z: -250 }, "DEAL CLOCK")
    setObjective("GO TO · DEAL CLOCK")
    setComplianceTier(3, 45)
    assert.equal(getWaypoint().label, world.repaint.label)
  }
  chase()
  setObjective("DEAL CLOCK COMPLETE")
  setComplianceTier(0, 0)
  assert.equal(getWaypoint(), null)
  chase()
  setWaypoint(null)
  setComplianceTier(2, 25)
  setComplianceTier(0, 0)
  assert.equal(getWaypoint(), null)
  for (const source of [null, "map", "race", "gig"]) {
    chase()
    setWaypoint({ x: 84, z: 80 }, "NEXT STOP", source)
    const route = getWaypoint()
    if (source) setComplianceTier(2, 25)
    assert.deepEqual(getWaypoint(), route)
    setComplianceTier(0, 0)
    assert.deepEqual(getWaypoint(), route)
  }
  chase()
  state.mission.active = "deal-clock"
  setWaypoint({ x: 220, z: -300 }, "DEAL CLOCK · STOP 1")
  const stop = getWaypoint()
  setComplianceTier(2, 25)
  setComplianceTier(0, 0)
  assert.deepEqual(getWaypoint(), stop)
  state.mission.active = null
  setWaypoint(null)
})

test("map destinations follow authored garage, subway and repaint locations", () => {
  const places = mapPlaces(world)
  const hub = world.landmarks.find((landmark) => landmark.type === "mobility-hub")
  assert.deepEqual(
    places.find((place) => place.kind === "transit"),
    {
      ...hub.transit.at,
      kind: "transit",
      label: hub.transit.name,
    },
  )
  assert.equal(places.filter((place) => place.kind === "paint").length, world.repaintShops.length)
  assert.equal(mapPlaces({ landmarks: [{ type: "club", at: { x: NaN, z: 0 } }] }).length, 0)
})

test("the desktop World routes HOME to the apartment stoop, with one contextual action", async () => {
  const { apartmentEntrance } = await import("../gen/apartment.js")
  const { apartmentContext } = await import("../game/loft-controls-core.js")
  const { contextAction } = await import("../game/player.js")
  const { state } = await import("../engine/state.js")
  const door = apartmentEntrance(world)
  const pin = mapPlaces(world, door).filter(p => p.kind === "home")
  assert.deepEqual(pin, [{ x: door.x, z: door.z, kind: "home", label: "RAFFI’S APARTMENT" }])
  const action = () => contextAction([], [apartmentContext(state, door)])
  state.mode = "foot"
  state.interior = null
  Object.assign(state.player, world.spawn)
  assert.equal(action().kind, "none", "the start of the game stays clear")
  state.player.x = door.x
  state.player.z = door.z
  assert.equal(action().label, "ENTER")
  assert.equal(action().kind, "apartment")
  assert.equal(apartmentContext(state, null), null, "standalone World has no host room")
  assert.equal(apartmentContext({ ...state, interior: { id: "b-side" } }, door), null)
  assert.equal(apartmentContext({ ...state, mode: "vehicle" }, door), null)
  state.player.z -= 2.3
  assert.equal(action().kind, "apartment", "the top of the steps reaches the same door")
})

test("the map ends at the record quest, home spawn and actual entrance prompts", async () => {
  const { data, state } = await import("../engine/state.js")
  const { interiorDoorContext } = await import("../game/interiors.js")
  data.world = world
  const places = mapPlaces(world)
  const pin = (kind) => places.find((p) => p.kind === kind)
  const record = world.districts.find((d) => d.id === "strip").spawnPoints.find((s) => s.id === "record-store")
  assert.deepEqual(pin("record"), { x: record.x, z: record.z, kind: "record", label: "RECORDS" })
  assert.deepEqual(pin("home"), { x: world.spawn.x, z: world.spawn.z, kind: "home", label: "HOME" })
  for (const [kind, id] of [["club", "club-floor"], ["door", "mainframe"], ["barber", "barber"], ["thrift", "thrift"], ["venue", "venue"]]) {
    const { x, z } = pin(kind)
    Object.assign(state.player, { x, z })
    const prompt = interiorDoorContext()
    assert.equal(prompt?.target, id)
    assert.deepEqual({ x, z }, { x: prompt.x, z: prompt.z })
  }
  for (const place of places) assert.deepEqual(Object.keys(place).sort(), ["kind", "label", "x", "z"])
  const fallback = mapPlaces({ ...world, spawn: null, interiors: [] })
  for (const kind of ["club", "home"]) assert.deepEqual(fallback.find((p) => p.kind === kind), pin(kind))
})

test("every named pin clears city walls and storefronts, with parking room inside each repaint bay", async () => {
  const { data, state } = await import("../engine/state.js")
  const { CollisionWorld, resolveCircle } = await import("../engine/physics.js")
  const { buildWorld } = await import("../gen/world.js")
  const { initStorefronts, storefrontContext } = await import("../game/storefronts.js")
  data.world = world
  for (const file of ["blocks", "props"]) data[file] = JSON.parse(fs.readFileSync(new URL("../data/" + file + ".json", import.meta.url)))
  const scene = new THREE.Scene(), collision = new CollisionWorld()
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
  collision.addAll(buildWorld({ data, scene, atlas, materials: {}, grade: "dusk" }).collision)
  // Storefront meshes add their own colliders after city generation.
  const ctx = new Proxy({}, { get: () => () => ({ width: 0 }) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  initStorefronts({ scene, collision })
  // A trigger radius can graze the street even when the pin itself is
  // inside a building. Check exact targets, including the van's clearance.
  const { missions } = JSON.parse(fs.readFileSync(new URL("../data/missions.json", import.meta.url)))
  const blocked = []
  for (const mission of missions) {
    const check = (point, radius) => {
      const hit = resolveCircle(collision, point.x, point.z, radius)
      if (hit.hit) blocked.push([mission.id, point.x, point.z, hit.collider?.tag])
    }
    check(mission.marker, .5)
    if (mission.interior) continue // The room owns its local coordinates.
    if (mission.startVehicle) check(mission.startVehicle.at, 2.6)
    for (const goal of mission.objectives) {
      for (const point of goal.points ?? []) check(point, goal.kind === "goto-vehicle" ? 2.6 : .5)
      if (goal.kind === "escort") {
        check(goal.from, 2.6)
        check(goal.to, 2.6)
      }
    }
  }
  assert.deepEqual(blocked, [], "campaign destinations should be clear at the center")
  const places = mapPlaces(world)
  for (const { x, z, label, kind } of places) {
    const radius = kind === "paint" ? 1.7 : .45
    assert.equal(resolveCircle(collision, x, z, radius).hit, false, label + " overlaps a wall")
    if (kind === "train") {
      Object.assign(state.player, { x, z })
      assert.equal(storefrontContext()?.kind, "train")
    }
  }
  for (const bay of world.repaintShops) {
    assert.ok(places.some((p) => p.kind === "paint" && isInsideRepaintBay(bay, p.x, p.z, world.repaint.bayRadius)), bay.id)
  }
})

test("camera sector follows the actual view, independently of player heading", () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 2.4]) {
    const angle = mapViewAngle(yaw)
    assert.ok(Math.abs(Math.cos(angle) + Math.sin(yaw)) < 1e-9)
    assert.ok(Math.abs(Math.sin(angle) + Math.cos(yaw)) < 1e-9)
  }
})

test("map symbols leave room for player, mission target, map edge and each other", () => {
  const points = [
    [0, 0],
    [2, 1],
    [45, 0],
    [46, 5],
    [0, 50],
    [98, 0],
    [500, 0],
  ].map(([x, z]) => ({ x, z, kind: "garage" }))
  const visible = visibleMapPlaces(points, { ...view, waypoint: { x: 0, z: 50 } })
  assert.deepEqual(
    visible.map(({ mx, my }) => [mx, my]),
    [[45, 0]],
  )
  const translated = visibleMapPlaces([{ x: 100, z: -50 }], { ...view, x: 40, z: -70, scale: 0.5 })
  assert.deepEqual(
    translated.map(({ mx, my }) => [mx, my]),
    [[30, 10]],
  )
})

test("unlit relay bolts use world positions, point to distant districts and vanish as power returns", async () => {
  const { state } = await import("../engine/state.js")
  const { initHud, setWaypoint, updateHud } = await import("../game/hud.js")
  const positions = []
  const ctx = new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }),
    translate: (x, y) => positions.push([x, y]),
  }, { get: (target, key) => target[key] ?? (() => {}) })
  const here = { x: 10, z: 5, accent: "#c9a7ff" }
  const far = { x: 10, z: -500, accent: "#9fe3ff" }
  drawRelayMarkers(ctx, [here, far], { cx: 100, cy: 300, scale: 0.5 })
  assert.deepEqual(positions.splice(0), [[105, 302.5], [105, 50]])
  initHud({ minimapCanvas: { width: 256, height: 256, getContext: () => ctx } })
  setWaypoint(null)
  Object.assign(state.player, { x: -20, z: 5 })
  state.relayMarkers = [here, { ...far, x: -20 }]
  const draw = () => { updateHud(1 / 60); return positions.splice(0) }
  const radius = 128 * 0.91
  const rim = [128, 128 - (radius - 16)]
  assert.deepEqual(draw(), [[128 + 30 * (radius / 115), 128], rim])
  state.relayMarkers = state.relayMarkers.slice(1)
  assert.deepEqual(draw(), [rim])
  state.interior = world.interiors.find((room) => room.id === "mainframe")
  assert.deepEqual(draw(), [], "street power stays off interior maps")
  state.interior = null
  state.relayMarkers = []
  assert.deepEqual(draw(), [])
})

test("indoors the map shows the room and its way out, never a street route through its walls", async () => {
  const { data, state } = await import("../engine/state.js")
  const { initHud, setWaypoint, updateHud } = await import("../game/hud.js")
  data.world = world
  const words = []
  const ctx = new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }),
    fillText: (text) => words.push(text),
  }, { get: (target, key) => target[key] ?? (() => {}) })
  const els = {
    minimapCanvas: { width: 256, height: 256, getContext: () => ctx },
    minimapLabel: {}, minimapDistance: {}, minimapNorth: { hidden: false }, objective: { hidden: false },
    minimap: { setAttribute: (_name, text) => { els.spoken = text } },
  }
  initHud(els)
  Object.assign(state.mission, { active: null, data: null })
  const look = (room, x, z) => {
    state.interior = world.interiors.find((item) => item.id === room) || null
    Object.assign(state.player, { x, z })
    words.length = 0
    updateHud(1 / 60)
    return [els.minimapDistance.textContent, els.minimapLabel.textContent, els.objective.hidden]
  }
  // Shootout is done and Slow Jam waits across town.
  setWaypoint({ x: 540, z: 20 }, "SLOW JAM")
  assert.equal(look(null, -420, 120)[1], "SLOW JAM")
  assert.equal(els.minimapNorth.hidden, false)
  assert.deepEqual(look("pitch", 0, 26), ["12 M", "EXIT", true])
  assert.ok(words.includes("EXIT"))
  assert.match(els.spoken, /THE BOWL.*Exit 12 metres/)
  for (const room of world.interiors) {
    assert.equal(look(room.id, room.spawn.x, room.spawn.z)[2], true, room.id)
    assert.ok(words.includes(room.train ? "TRAIN" : "EXIT"), room.id)
    // A floor plan has no north, and B-Side's yard door is drawn right where the letter goes.
    assert.equal(els.minimapNorth.hidden, true, room.id)
  }
  assert.deepEqual(look(null, -420, 120).slice(1), ["SLOW JAM", false])
  assert.equal(els.minimapNorth.hidden, false)
  // A job held in the room keeps its own stop and its objective.
  Object.assign(state.mission, { active: "cold-boot", data: { interior: "mainframe" } })
  setWaypoint({ x: 0, z: -4 }, "TAPE ROOM")
  assert.deepEqual(look("mainframe", 0, 45), ["49 M", "TAPE ROOM", false])
  assert.ok(words.includes("EXIT"))
  const { missions } = JSON.parse(fs.readFileSync(new URL("../data/missions.json", import.meta.url), "utf8"))
  const job = missions.find(m => m.id === "crate-dig")
  Object.assign(state.mission, { active: job.id, data: job, collectedIndexes: [] })
  assert.deepEqual(look("b-side", -3.7, -4.3), ["0 M", "BEA", false])
  state.mission.collectedIndexes.push(0)
  assert.deepEqual(look("b-side", 1.7, -6.9), ["0 M", "YARD", false])
  assert.ok(words.includes("YARD") && words.includes("EXIT"))
  state.mission.collectedIndexes.push(2)
  assert.deepEqual(look("b-side", 0, 7.45), ["1 M", "EXIT", false])
  state.mission.collectedIndexes.push(3, 1, 5, 4)
  assert.deepEqual(look("b-side", -3.7, -4.3), ["0 M", "MIX", false])
  state.mission.collectedIndexes = null
  Object.assign(state.mission, { active: null, data: null })
  state.interior = null
  setWaypoint(null)
})
