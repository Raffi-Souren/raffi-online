import type { LectureId } from "../data/lectures"
import { lessonProgress, readEdition } from "../public/world/game/school-core.js"
import { readGameStorage, writeGameStorage } from "./game-utils"

// One flag per find so two tabs never overwrite each other's collections.
// The walls already have a durable receipt, including pre-shelf editions.
const WALLS = ["garage-school", "rail-wall", "hicks-wall"] as const
type Wall = typeof WALLS[number]
const WALL_KEY = "raffi-world:wall:v1:"
const KEY = "raffi:lecture:v1:"
export const LECTURE_EVENT = "raffi:lecture"
const visit = new Set<string>()
let latest: LectureId | null = null

export function latestLecture() {
  if (latest === null && typeof window !== "undefined" && window.location) {
    const id = new URLSearchParams(window.location.search).get("card")
    if (isWall(id)) return id
  }
  return latest
}

export function selectLecture(id: LectureId) {
  if (hasLecture(id)) latest = id
}

export function isWall(id: unknown): id is Wall {
  return WALLS.some(wall => id === wall)
}

export function hasWallCredit(id: Wall, raw: string | null): boolean {
  const piece = raw && readEdition(raw)
  return !!piece && piece.strokes.length > 0 && (piece.credit === true || lessonProgress(WALLS.indexOf(id), piece.strokes).passed)
}

function keyFor(id: LectureId) {
  return (isWall(id) ? WALL_KEY : KEY) + id
}

export function hasLecture(id: LectureId) {
  const key = keyFor(id)
  if (visit.has(key)) return true
  const raw = readGameStorage(key)
  return isWall(id) ? hasWallCredit(id, raw) : raw === "1"
}

export function unlockLecture(id: LectureId) {
  if (typeof window === "undefined") return
  const key = keyFor(id)
  if (visit.has(key)) return
  const first = !hasLecture(id)
  if (first && !isWall(id)) writeGameStorage(key, "1")
  if (first || isWall(id)) latest = id
  visit.add(key)
  // A wall also gives feedback in the studio, after writing its edition.
  window.dispatchEvent(new CustomEvent(LECTURE_EVENT, { detail: { id, announce: first && !isWall(id) } }))
}

export function subscribeLectures(notify: () => void) {
  const changed = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(KEY) || event.key.startsWith(WALL_KEY)) notify()
  }
  window.addEventListener(LECTURE_EVENT, notify)
  window.addEventListener("storage", changed)
  return () => {
    window.removeEventListener(LECTURE_EVENT, notify)
    window.removeEventListener("storage", changed)
  }
}
