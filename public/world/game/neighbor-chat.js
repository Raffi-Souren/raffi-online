/** People on errands. Only the one Raf stops changes course. */
import { neighborVoice } from './neighbor-voices.js'
import { isDialogueBlocking, dialogueNeighbor, queueDialogue } from './dialogue.js'

const replies = new Map()
const accent = '#ffd081'
const storageKey = id => 'raffi-world:sidewalk:v1:' + id

// A callback belongs to this tab and route. Refreshing keeps it. The next
// conversation can go somewhere else. No write to the character save.
function remember(id, index) {
  replies.set(id, index)
  try { sessionStorage.setItem(storageKey(id), String(index)) } catch {}
}
function recall(id) {
  if (replies.has(id)) return replies.get(id)
  try {
    const raw = sessionStorage.getItem(storageKey(id))
    if (raw === '0' || raw === '1') return Number(raw)
  } catch {}
  return null
}

export function conversationCandidate(actors, p) {
  let best = null, distance = 2.35 ** 2
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw)
  for (const a of actors) {
    if (!a.activity || !a.mesh.visible || a.activityState?.crossing || a.reflex || a.verb === 'flee') continue
    const dx = a.x - p.x, dz = a.z - p.z, d = dx*dx + dz*dz
    if (d >= distance || dx*fx + dz*fz < .48 * Math.sqrt(d)) continue
    const info = a.mesh.userData
    if (info.rig !== 'biped' || info.knockdown || (info.scrap && !info.scrap.ended) || !neighborVoice(a.activity.id)) continue
    best = a
    distance = d
  }
  return best
}

export const currentNeighbor = dialogueNeighbor

export function startConversation(actor, hour, heat) {
  const voice = neighborVoice(actor?.activity?.id)
  if (!voice || isDialogueBlocking()) return
  const speak = (text, extra = {}) => queueDialogue([{ text, label: voice.name }], {
    neighbor: voice.id, blocking: true, accent, kicker: voice.role, ...extra,
  })
  if (heat > 0) return speak(voice.heat)
  const previous = recall(voice.id)
  if (previous !== null) return speak(voice.choices[previous].again, { onComplete() {
    replies.set(voice.id, null)
    try { sessionStorage.removeItem(storageKey(voice.id)) } catch {}
  } })
  speak(hour < 6 || hour >= 19 ? voice.night : voice.day, {
    replies: voice.choices.map(c => c.label),
    onComplete(index) {
      const choice = voice.choices[index]
      if (!choice) return
      remember(voice.id, index)
      speak(choice.reply)
    },
  })
}

export function neighborAside(activity, cue) {
  const v = neighborVoice(activity)
  if (!v?.[cue]) return false
  queueDialogue([{ text: v[cue], label: v.name, accent }], { ambient:true, duration:2.4 })
  return true
}
