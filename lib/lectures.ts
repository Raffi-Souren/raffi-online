import { LECTURES, type LectureId, type StudyPath } from "../data/lectures"
import { NOTES_KEY } from "../public/world/game/field-notes-core.js"
import { lessonProgress, readEdition } from "../public/world/game/school-core.js"
import { readGameStorage, writeGameStorage } from "./game-utils"

// One flag per find so two tabs never overwrite each other's collections.
// The walls already have a durable receipt, including pre-shelf editions.
const WALLS = ["garage-school", "rail-wall", "hicks-wall"] as const
type Wall = typeof WALLS[number]
const WALL_KEY = "raffi-world:wall:v1:"
const KEY = "raffi:lecture:v1:"
const RESUME = "raffi:study:last"
export const LECTURE_EVENT = "raffi:lecture"
const visit = new Set<string>()
const visitPrints = new Map<Wall, string>()
let latest: LectureId | null = null

export function latestLecture() {
  if (latest === null && typeof window !== "undefined" && window.location) {
    const id = new URLSearchParams(window.location.search).get("card")
    const explicit = LECTURES.find(s => s.id === id)
    if (explicit && hasLecture(explicit.id)) return explicit.id
    const saved = readGameStorage(RESUME)
    const last = LECTURES.find(s => s.id === saved)
    if (last && hasLecture(last.id)) return last.id
  }
  return latest
}

export function selectLecture(id: LectureId) {
  if (!hasLecture(id)) return
  latest = id
  writeGameStorage(RESUME, id)
}

export function isWall(id: unknown): id is Wall {
  return WALLS.some(wall => id === wall)
}

export function hasWallCredit(id: Wall, raw: string | null): boolean {
  const piece = raw && readEdition(raw)
  return !!piece && piece.strokes.length > 0 && (piece.credit === true || lessonProgress(WALLS.indexOf(id), piece.strokes).passed)
}

// Only signed prints from the active World frame reach this point. Check
// them like saved editions before granting credit or drawing any strokes.
export function receiveWallEdition(id: unknown, edition: unknown) {
  if (!isWall(id) || typeof edition !== "string" || edition.length > 65536 || !hasWallCredit(id, edition)) return
  if (readGameStorage(WALL_KEY + id) === edition) visitPrints.delete(id)
  else visitPrints.set(id, edition)
  unlockLecture(id)
}

export function isVisitPrint(id: Wall) {
  return visitPrints.has(id)
}

/** An unsaved revision takes precedence over an older print left on disk. */
export function wallEdition(id: Wall) {
  const raw = visitPrints.get(id) ?? readGameStorage(WALL_KEY + id)
  return raw ? readEdition(raw) : null
}

export function wallIndex(id: Wall) {
  return WALLS.indexOf(id)
}

function keyFor(id: LectureId) {
  return (isWall(id) ? WALL_KEY : KEY) + id
}

// Raffi World's own notebook is the receipt for a card earned there, so it
// counts even when the World ran in a tab of its own.
function hasFieldNote(id: LectureId) {
  const note = LECTURES.find(s => s.id === id)?.note
  if (!note) return false
  try {
    const notes = JSON.parse(readGameStorage(NOTES_KEY) ?? "null")?.notes
    return Array.isArray(notes) && notes.includes(note)
  } catch {
    return false
  }
}

export function hasLecture(id: LectureId) {
  const key = keyFor(id)
  if (visit.has(key)) return true
  const raw = readGameStorage(key)
  return isWall(id) ? hasWallCredit(id, raw) : raw === "1" || hasFieldNote(id)
}

/** The World says what it just taught. Only a note with a card on it counts. */
export function receiveFieldNote(note: unknown) {
  const card = LECTURES.find(s => s.note && s.note === note)
  if (card) unlockLecture(card.id)
}

export function unlockLecture(id: LectureId) {
  if (typeof window === "undefined") return
  const key = keyFor(id)
  // A new signature redraws an earned card even when progress stays at 1/8.
  if (visit.has(key) && !isWall(id)) return
  // The World saves its note before it says so. The flag is what makes a card old news.
  const first = isWall(id) ? !hasLecture(id) : readGameStorage(key) !== "1"
  if (first && !isWall(id)) writeGameStorage(key, "1")
  visit.add(key)
  if (first || isWall(id)) selectLecture(id)
  // A wall also gives feedback in the studio, after writing its edition.
  window.dispatchEvent(new CustomEvent(LECTURE_EVENT, { detail: { id, announce: first && !isWall(id) } }))
}

export function subscribeLectures(notify: () => void) {
  const changed = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(KEY) || event.key.startsWith(WALL_KEY) || event.key.startsWith(PRACTICE) || event.key === NOTES_KEY) notify()
  }
  window.addEventListener(LECTURE_EVENT, notify)
  window.addEventListener("storage", changed)
  return () => {
    window.removeEventListener(LECTURE_EVENT, notify)
    window.removeEventListener("storage", changed)
  }
}

// A stamp is the visitor's own check-in after trying a prompt. It never
// confers a card, including when a mural is erased or a device has no save.
const PRACTICE = "raffi:practice:v1:"

export function hasPracticed(id: LectureId): boolean {
  return hasLecture(id) && (visit.has(PRACTICE + id) || readGameStorage(PRACTICE + id) === "1")
}

export function stampPractice(id: LectureId) {
  if (typeof window === "undefined" || !hasLecture(id) || hasPracticed(id)) return
  writeGameStorage(PRACTICE + id, "1")
  visit.add(PRACTICE + id)
  selectLecture(id)
  window.dispatchEvent(new CustomEvent(LECTURE_EVENT, { detail: { id, announce: false } }))
}

export type StudyStatus = "locked" | "collected" | "tried"

// Give a card already in hand priority over sending someone on a new hunt.
export function nextLesson(path: StudyPath, status: Record<LectureId, StudyStatus>) {
  const cards = LECTURES.filter(s => s.path === path)
  return cards.find(s => status[s.id] === "collected") ?? cards.find(s => status[s.id] === "locked")
}
