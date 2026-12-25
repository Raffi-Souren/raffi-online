/**
 * The regulars at runtime (rules in regulars-core.js): the people of
 * data/regulars.json at their posts, in the street or in a room, the TALK
 * action beside them, what they offer after a word, and their memory of you.
 */
import { state, data, currentHour } from '../engine/state.js'
import { makePed, animatePed } from '../gen/peds.js'
import { queueDialogue } from './dialogue.js'
import { earn, lifeProfile } from './life.js'
import {
  REGULARS_KEY, addFlag, addScore, emptyMemory, hasNews, memoryOf, offerFrom, postAt, readMemory, talkTo, writeMemory,
} from './regulars-core.js'

/** Someone changes post only while you are this far off, so nobody blinks away. */
const OUT_OF_SIGHT = 55
const storage = () => { try { return globalThis.localStorage } catch { return null } }
const activities = new Map()
let people = []
let memory = emptyMemory()
let city = () => ({})
let roomRoot = () => null
let street = null

const nyDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const facts = () => ({ day: nyDay(), hour: currentHour(), night: state.grade?.current === 'night', heat: state.compliance.tier, gigs: lifeProfile().gigs, ...city() })

function save() { try { storage()?.setItem(REGULARS_KEY, writeMemory(memory)) } catch {} }

/** `facts()` adds mission and venue progress. `room(id)` finds a room's group. */
export function initRegulars({ scene, materials, atlas, facts: more, room }) {
  const config = data.regulars
  if (!config) return
  city = more || city
  roomRoot = room || roomRoot
  street = scene
  memory = readMemory(storage()?.getItem(REGULARS_KEY), config)
  people = config.people.map((person) => {
    const ped = makePed(data.npcs, person.archetype || 'commuter', 'regular-' + person.id, materials.actor, atlas, data.blocks.vertexLighting, { colors: person.colors })
    Object.assign(ped.userData, {
      npcId: 'regular:' + person.id, appearanceId: person.look, outfit: person.outfit || null,
      // The same standing as the street stories: cars and jabs leave them on their feet.
      storyCharacter: person.id, activityRole: 'regular',
    })
    ped.visible = false
    return { person, ped, post: null, held: undefined, phase: 0 }
  })
  for (const entry of people) settle(entry, true)
  publish()
}

function settle(entry, now = false) {
  const next = entry.held !== undefined ? entry.held : postAt(entry.person, currentHour())
  if (next === entry.post) return
  const seen = (post) => !!post && (post.room || null) === (state.interior?.id || null) &&
    Math.hypot(post.x - state.player.x, post.z - state.player.z) < OUT_OF_SIGHT
  if (!now && (seen(entry.post) || seen(next))) return
  entry.post = next
  entry.ped.removeFromParent()
  entry.ped.visible = !!next
  if (!next) return
  entry.ped.userData.room = next.room || null
  entry.ped.position.set(next.x, next.y || 0, next.z)
  entry.ped.rotation.y = next.yaw || 0
  ;((next.room && roomRoot(next.room)) || street).add(entry.ped)
}

/** A job keeps someone where it needs them, whatever the hour. `null` sends them home; no post lets them go. */
export function postRegular(id, post) {
  const entry = people.find(({ person }) => person.id === id)
  if (!entry) return
  entry.held = post
  settle(entry, true)
}

export function releaseRegulars() {
  for (const entry of people) if (entry.held !== undefined) { entry.held = undefined; settle(entry) }
}

/** Where someone is standing now, or null. */
export function regularSpot(id) {
  const entry = people.find(({ person }) => person.id === id)
  return entry?.post ? { ...entry.post, ped: entry.ped } : null
}

/** An activity a regular can offer (their `offers[].kind`), what opens it and, for some, whether there is any today. */
export function registerActivity(kind, open, ready = () => true) { activities.set(kind, { open, ready }) }

/** Who is close enough to talk to, on foot, in this street or this room. */
export function regularContext() {
  if (state.mode !== 'foot') return null
  const radius = data.regulars?.talkRadius || 2.6
  const here = state.interior?.id || null
  let best = null, nearest = radius
  for (const entry of people) {
    const { post } = entry
    if (!post || (post.room || null) !== here) continue
    const distance = Math.hypot(post.x - state.player.x, post.z - state.player.z)
    if (distance <= nearest) { best = entry; nearest = distance }
  }
  if (!best) return null
  const { person, post } = best
  const now = facts()
  const waiting = offerFrom(memory, person, now, ({ kind }) => !!activities.get(kind)?.ready())
  // They finish what they were telling you first, unless the offer can't wait.
  const offer = waiting?.first || !hasNews(memory, person, now) ? waiting : null
  const at = { x: post.x, z: post.z, radius, key: 'E' }
  if (offer) return { ...at, kind: 'regular-offer', label: offer.label, prompt: offer.prompt, target: { id: person.id, offer } }
  return { ...at, kind: 'regular', label: 'TALK', prompt: `TALK · ${person.name}${hasNews(memory, person, now) ? ' ·  !' : ''}`, target: person.id }
}

export function talkToRegular(id) {
  const entry = people.find(({ person }) => person.id === id)
  if (!entry) return false
  const { person } = entry
  const said = talkTo(memory, person, facts())
  memory = said.memory
  save()
  if (!said.line) return false
  queueDialogue(said.line.say.map((text) => ({ text, label: person.name, accent: person.accent })), {
    // News is read; a passing word goes by.
    blocking: said.fresh,
    duration: said.fresh ? undefined : 2.8,
    onComplete: said.line.reward ? () => earn(said.line.reward) : undefined,
  })
  publish()
  return true
}

export function takeOffer({ id, offer }) {
  activities.get(offer.kind)?.open(id, offer)
}

/** Marks something between you and a regular, so their next words can turn on it. */
export function noteRegular(id, flag) { memory = addFlag(memory, id, flag); save(); publish() }
export function scoreRegular(id, key, by = 1) { memory = addScore(memory, id, key, by); save(); return memoryOf(memory, id).score[key] }
export function regularMemory(id) { return memoryOf(memory, id) }

export function updateRegulars(dt) {
  const here = state.interior?.id || null
  for (const entry of people) {
    settle(entry)
    const { post, ped, person } = entry
    if (!post || ped.userData.clubPose) continue
    const dx = state.player.x - ped.position.x, dz = state.player.z - ped.position.z
    const { reach } = ped.userData
    const near = !!reach || ((post.room || null) === here && Math.hypot(dx, dz) < 6)
    const pose = post.pose || 'idle'
    // Seated people keep to their chair; the rest turn to whoever walks up.
    const yaw = near && pose !== 'sit' && !post.fixed ? Math.atan2(dx, dz) : post.yaw || 0
    ped.rotation.y += Math.atan2(Math.sin(yaw - ped.rotation.y), Math.cos(yaw - ped.rotation.y)) * Math.min(1, dt * 4)
    entry.phase += dt * 0.4
    // Somebody with an arm out for an envelope isn't making conversation.
    const action = pose === 'idle' && near && !reach ? 'talk' : pose
    ped.userData.animationState = action
    ped.userData.carriedItem = reach?.holds ? 'envelope' : post.carries || person.carries || null
    animatePed(ped, data.npcs, action, dt, 0, entry.phase)
  }
  if (state.frame % 60 === 0) publish()
}

/** Map dots, bright when there is something new to hear. */
function publish() {
  const now = facts()
  state.regularMarkers = people.filter(({ post }) => post && !post.room)
    .map(({ person, post }) => ({ x: post.x, z: post.z, accent: person.accent, ready: hasNews(memory, person, now) }))
}

/** Read-only, for smokes. */
export function regularsSnapshot() {
  return people.map(({ person, post, ped }) => ({ id: person.id, name: person.name, post: post && { x: post.x, z: post.z, room: post.room || null }, shown: ped.visible && !!ped.parent, ...memoryOf(memory, person.id) }))
}
