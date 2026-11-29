/**
 * Street stories (data/street-stories.json): people around the city whose
 * short story moves on each time you stop by. Pure rules, no DOM: what part
 * is next, whether its gate is open, and the saved progress.
 */

export const STREET_STORIES_KEY = 'raffi-world:street-stories:v1'

/** Night on the city clock: 20:00 to 05:00. */
export function isNight(hour) {
  return Number.isFinite(hour) && (hour >= 20 || hour < 5)
}

export function createProgress() {
  return { version: 1, characters: {} }
}

/** Saved progress, keeping only known characters and in-range parts. */
export function readProgress(raw, config) {
  let value = raw
  if (typeof raw === 'string') { try { value = JSON.parse(raw) } catch { value = null } }
  const progress = createProgress()
  if (!value || typeof value !== 'object' || value.version !== 1 || typeof value.characters !== 'object' || !value.characters) return progress
  for (const character of config?.characters || []) {
    const beat = value.characters[character.id]?.beat
    if (Number.isInteger(beat) && beat >= 0 && beat <= character.beats.length) progress.characters[character.id] = { beat, lastAt: -Infinity }
  }
  return progress
}

/** What saving writes: the part reached, not session times. */
export function writeProgress(progress) {
  return JSON.stringify({ version: 1, characters: Object.fromEntries(Object.entries(progress.characters).map(([id, entry]) => [id, { beat: entry.beat }])) })
}

/** A night part opens at night, or after this much play anyway (the city keeps Brooklyn time). */
export const NIGHT_OR_AFTER = 300

/**
 * Where a character's story stands. `now` is play time in seconds; `hour`
 * the city clock; `night` overrides it (the city lit for night).
 * Returns { state: 'ready' | 'waiting' | 'done', beat, gate }.
 */
export function storyStatus(progress, character, { now = 0, hour = 12, night } = {}) {
  const entry = progress.characters[character.id] || { beat: 0, lastAt: -Infinity }
  if (entry.beat >= character.beats.length) return { state: 'done', beat: entry.beat }
  const gate = character.beats[entry.beat].gate || {}
  if (gate.after && now - entry.lastAt < gate.after) return { state: 'waiting', beat: entry.beat, gate: 'after' }
  if (gate.night && !(night ?? isNight(hour)) && now - entry.lastAt < (gate.orAfter ?? NIGHT_OR_AFTER)) return { state: 'waiting', beat: entry.beat, gate: 'night' }
  return { state: 'ready', beat: entry.beat }
}

/**
 * Talking to someone: the lines to show, and the progress after. A ready part
 * plays and moves the story on; otherwise a short line says when to come back.
 */
export function talk(progress, character, config, moment = {}) {
  const status = storyStatus(progress, character, moment)
  if (status.state === 'done') return { lines: [character.done], progress, reward: 0, advanced: false, status }
  if (status.state === 'waiting') return { lines: [config.waiting?.[status.gate] || 'Come back later.'], progress, reward: 0, advanced: false, status }
  const part = character.beats[status.beat]
  const next = { ...progress, characters: { ...progress.characters, [character.id]: { beat: status.beat + 1, lastAt: moment.now ?? 0 } } }
  return { lines: part.lines, progress: next, reward: part.reward || 0, advanced: true, status, finished: status.beat + 1 >= character.beats.length }
}
