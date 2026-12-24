/**
 * RAFFI WORLD — interior enter/exit. City root is hidden; collision swaps.
 */

import { state, data } from '../engine/state.js'
import { applyGrade } from '../engine/render.js'
import { teleportPlayer } from './player.js'
import { buildAllInteriors } from '../gen/interiors.js'
import { frontDoor, roomArrival } from './room-core.js'

let deps = null
let rooms = new Map()
let cityCollision = null
let activeId = null
let returnPose = null
let returnGrade = null
const hiddenExterior = new Set()

/** Exterior-only actors that must not render over a swapped-in room. */
export function isExteriorEntity(object) {
  const name = object?.name || ''
  return name === 'water' ||
    name === 'replay-ghosts' ||
    name.startsWith('ped:') ||
    name.startsWith('npc') ||
    name.startsWith('vehicle:') ||
    name.startsWith('pursuer-') ||
    name.startsWith('last-crate:')
}

function belongsTo(object, root) {
  if (!root) return false
  for (let current = object; current; current = current.parent) {
    if (current === root) return true
  }
  return false
}

/**
 * Hide only entities that are visible now and remember exactly which objects
 * changed. The player root is excluded even though its mesh is named `ped:*`.
 */
export function hideExteriorEntities(root, playerRoot = null, hidden = new Set()) {
  root?.traverse((object) => {
    // People who belong to a room stay in it.
    if (!object.visible || object.userData?.room || !isExteriorEntity(object) || belongsTo(object, playerRoot)) return
    object.visible = false
    hidden.add(object)
  })
  return hidden
}

/** Restore only objects hidden by hideExteriorEntities; pooled actors stay off. */
export function restoreExteriorEntities(hidden = hiddenExterior) {
  for (const object of hidden) object.visible = true
  hidden.clear()
}

export function captureGradeState(grade) {
  return {
    current: grade.current,
    target: grade.target,
    blend: grade.blend,
    next: grade.next ?? null,
    forced: grade.forced ?? null,
  }
}

export function restoreGradeState(grade, saved) {
  if (!saved) return grade
  grade.current = saved.current
  grade.target = saved.target
  grade.blend = saved.blend
  grade.next = saved.next
  grade.forced = saved.forced
  return grade
}

/** The street's light, also while you stand in a room with its own. */
export const streetGrade = () => returnGrade || state.grade

export function initInteriors(options) {
  deps = options
  cityCollision = options.cityCollision
  activeId = null
  returnPose = null
  returnGrade = null
  hiddenExterior.clear()
  rooms = buildAllInteriors(
    data.world,
    options.atlas,
    options.materials,
    data.props,
    data.blocks.vertexLighting,
  )
  for (const room of rooms.values()) {
    options.scene.add(room.group)
    room.group.visible = false
  }
}

export function interiorById(id) {
  return rooms.get(id) || null
}

export function activeInterior() {
  return activeId ? rooms.get(activeId) || null : null
}

/**
 * A room's other ways in and out: `doors[]` in world.json, each with an `in`
 * end in the room and an `out` end in the street, { x, z, yaw, radius, prompt }.
 */
function nearestDoor(doors, end) {
  return doors?.find((door) => Math.hypot(door[end].x - state.player.x, door[end].z - state.player.z) <= door[end].radius) || null
}

const sideDoor = (room, id) => (id && room?.spec.doors?.find((door) => door.id === id)) || null

export function interiorDoorContext() {
  if (activeId) {
    const room = rooms.get(activeId)
    const side = nearestDoor(room?.spec.doors, 'in')
    if (side) return { x: side.in.x, z: side.in.z, radius: side.in.radius, label: 'EXIT', prompt: side.out.prompt, kind: 'interior-exit', target: activeId, door: side.id }
    const { sign, ...door } = frontDoor(room.spec, state.mission.data)
    // Somewhere the train brought you: the way out is the train home.
    const { train, name } = room.spec
    return {
      ...door,
      label: sign,
      prompt: train ? 'TRAIN BACK TO BROOKLYN' : 'EXIT ' + name,
      kind: train ? 'train-back' : 'interior-exit',
      target: activeId,
    }
  }
  const px = state.player.x
  const pz = state.player.z
  let best = null
  let bestD = Infinity
  for (const spec of data.world.interiors || []) {
    const side = nearestDoor(spec.doors, 'out')
    if (side) return { x: side.out.x, z: side.out.z, radius: side.out.radius, label: 'ENTER', prompt: side.in.prompt, kind: 'interior-enter', target: spec.id, door: side.id }
    const door = spec.exit
    // Rooms the train goes to have no door on the street.
    if (!door || spec.train) continue
    const reach = spec.doorRadius || 8
    const dist = Math.hypot(door.x - px, door.z - pz)
    if (dist < reach && dist < bestD) {
      bestD = dist
      best = {
        x: door.x,
        z: door.z,
        radius: reach,
        label: 'ENTER',
        prompt: 'ENTER ' + spec.name,
        kind: 'interior-enter',
        target: spec.id,
      }
    }
  }
  return best
}

export function enterInterior(id, options = {}) {
  const room = rooms.get(id)
  if (!room) return false
  if (activeId === id) return true

  if (!activeId) {
    returnPose = {
      x: state.player.x,
      z: state.player.z,
      yaw: state.player.yaw,
    }
    returnGrade = captureGradeState(state.grade)
    hideExteriorEntities(deps.exteriorRoot || deps.scene, deps.playerRoot, hiddenExterior)
  } else {
    const prev = rooms.get(activeId)
    if (prev) prev.group.visible = false
    if (prev?.club || prev?.spec.id === 'mainframe') deps.onExit?.(prev)
  }

  if (deps.cityRoot) deps.cityRoot.visible = false
  room.group.visible = true
  activeId = id
  state.interior = room.spec
  if (deps.world) deps.world.collision = room.collision

  const entrance = options.spawn || sideDoor(room, options.door)?.in || room.spec.spawn
  const spawn = roomArrival(room.spec, entrance, deps.touchPerspective?.() && !options.spawn && !options.door)
  teleportPlayer(spawn.x, spawn.z, spawn.yaw || 0)

  if (room.spec.grade) {
    state.grade.current = room.spec.grade
    state.grade.target = room.spec.grade
    state.grade.blend = 1
    applyGrade(room.spec.grade, 1)
  }
  deps.onEnter?.(room, spawn !== entrance)
  return true
}

/** `door` is a side door's id; without one you leave the way you came. */
export function exitInterior(door = null) {
  if (!activeId) return false
  const room = rooms.get(activeId)
  if (room) room.group.visible = false
  if (deps.cityRoot) deps.cityRoot.visible = true
  if (deps.world && cityCollision) deps.world.collision = cityCollision

  const exit = room?.spec.exit || returnPose
  // Out by another door, or by the front after coming in round the back.
  const pose = sideDoor(room, door)?.out || (room?.spec.doors ? exit : returnPose || exit)
  activeId = null
  state.interior = null
  if (pose) {
    // `clear`: how far out to step, so the camera behind you isn't in the wall you came through.
    const { x, z, yaw = 0, clear = 0 } = pose
    teleportPlayer(x + Math.sin(yaw) * clear, z + Math.cos(yaw) * clear, yaw)
  }

  if (returnGrade) {
    restoreGradeState(state.grade, returnGrade)
    applyGrade(returnGrade.target, returnGrade.blend, returnGrade.current)
  }
  restoreExteriorEntities(hiddenExterior)
  returnPose = null
  returnGrade = null
  deps.onExit?.(room)
  return true
}

export function interiorSnapshot() {
  return {
    active: activeId,
    rooms: [...rooms.keys()],
  }
}
