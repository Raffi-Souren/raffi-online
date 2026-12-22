/**
 * Street stories at runtime (rules in street-stories-core.js): the people
 * standing around the city, the TALK action beside them, their dots on the
 * map, and the saved progress.
 */
import { state, data, currentHour } from '../engine/state.js'
import { resolveCircle } from '../engine/physics.js'
import { makePed, animatePed } from '../gen/peds.js'
import { nearestRoad } from '../gen/roads.js'
import { queueDialogue } from './dialogue.js'
import { earn } from './life.js'
import { STREET_STORIES_KEY, readProgress, storyStatus, talk, writeProgress } from './street-stories-core.js'

const storage = () => { try { return globalThis.localStorage } catch { return null } }
const cast = []
let people = []
let progress = null

const config = () => data['street-stories']
const moment = () => ({ now: state.time, hour: currentHour(), night: state.grade?.current === 'night' || undefined })

/** A spot that falls on a road moves onto the pavement on the same side, a step past the kerb. */
function onPavement(graph, x, z) {
  for (let pass = 0; graph && pass < 3; pass++) {
    const { segment: s } = nearestRoad(graph, x, z)
    if (!s) break
    const across = s.horizontal ? z - s.az : x - s.ax
    if (Math.abs(across) >= s.halfWidth + 0.6) break
    const side = Math.sign(across) || 1
    if (s.horizontal) z = s.az + side * (s.halfWidth + 1.8)
    else x = s.ax + side * (s.halfWidth + 1.8)
  }
  return { x, z }
}

export function initStreetStories({ scene, materials, atlas, collision, graph }) {
  const cfg = config()
  if (!cfg) return
  progress = readProgress(storage()?.getItem(STREET_STORIES_KEY), cfg)
  for (const character of cfg.characters) {
    // Nudged clear of any wall or fixture the authored spot touches.
    const kerbside = onPavement(graph, character.at.x, character.at.z)
    const spot = resolveCircle(collision, kerbside.x, kerbside.z, 0.45, 6)
    const ped = makePed(data.npcs, character.archetype, 'story-' + character.id, materials.actor, atlas, data.blocks.vertexLighting)
    ped.userData.npcId = 'story-' + character.id
    ped.userData.storyCharacter = character.id
    ped.userData.appearanceSeed = 'street-story:' + character.id
    ped.userData.activityRole = 'street-story'
    ped.position.set(spot.x, 0, spot.z)
    ped.rotation.y = character.yaw ?? 0
    cast.push({ character, ped, scene, x: spot.x, z: spot.z, phase: 0 })
  }
  hideStories([])
}

// A job can release someone while the street is hidden inside a room.
function takePost({ ped, scene }) {
  if (!ped.parent && !state.interior) scene.add(ped)
}

/** A job borrows some neighbors. Keep their progress and original meshes,
 * but remove them from collisions, rendering, TALK and map dots together. */
export function hideStories(ids) {
  people = []
  for (const person of cast) {
    if (ids.includes(person.character.id)) {
      person.ped.removeFromParent()
      continue
    }
    people.push(person)
    takePost(person)
  }
  publish()
}

/** Who you can talk to from here, on foot: the context action. */
export function streetStoryContext() {
  if (!people.length || state.mode !== 'foot' || state.interior) return null
  const radius = config().talkRadius || 2.6
  let best = null, bestDistance = radius
  for (const person of people) {
    const distance = Math.hypot(person.x - state.player.x, person.z - state.player.z)
    if (distance <= bestDistance) { best = person; bestDistance = distance }
  }
  if (!best) return null
  const ready = storyStatus(progress, best.character, moment()).state === 'ready'
  return { x: best.x, z: best.z, radius, kind: 'street-story', key: 'E', label: 'TALK', prompt: `TALK · ${best.character.name}${ready ? ' ·  !' : ''}`, target: best.character.id }
}

/** Talking: the next part of their story if it is ready, or when to come back. */
export function talkToStreetStory(id) {
  const person = people.find((entry) => entry.character.id === id)
  if (!person) return false
  const said = talk(progress, person.character, config(), moment())
  progress = said.progress
  if (said.advanced) {
    try { storage()?.setItem(STREET_STORIES_KEY, writeProgress(progress)) } catch {}
  }
  const { name, accent } = person.character
  queueDialogue(said.lines.map((text) => ({ text, label: name, accent })), {
    // A story part is read; a "come back later" is a passing word.
    blocking: said.advanced,
    duration: said.advanced ? undefined : 2.4,
    onComplete: said.reward ? () => earn(said.reward) : undefined,
  })
  publish()
  return true
}

/** They turn to you when you come close, and stand easy otherwise. */
export function updateStreetStories(dt) {
  for (const person of people) {
    takePost(person)
    const dx = state.player.x - person.x, dz = state.player.z - person.z
    const near = state.mode === 'foot' && !state.interior && Math.hypot(dx, dz) < 6
    if (near) {
      const yaw = Math.atan2(dx, dz)
      person.ped.rotation.y += Math.atan2(Math.sin(yaw - person.ped.rotation.y), Math.cos(yaw - person.ped.rotation.y)) * Math.min(1, dt * 4)
    }
    person.phase += dt * 0.4
    person.ped.userData.animationState = near ? 'talk' : 'idle'
    animatePed(person.ped, data.npcs, near ? 'talk' : 'idle', dt, 0, person.phase)
  }
  if (state.frame % 60 === 0) publish()
}

/** Map dots: bright when there is something new to hear. */
function publish() {
  state.storyMarkers = people.map((person) => ({ x: person.x, z: person.z, accent: person.character.accent, ready: storyStatus(progress, person.character, moment()).state === 'ready' }))
}

/** Read-only, for smokes. */
export function streetStoriesSnapshot() {
  return { people: people.map((person) => ({ id: person.character.id, x: person.x, z: person.z, ...storyStatus(progress, person.character, moment()) })) }
}
