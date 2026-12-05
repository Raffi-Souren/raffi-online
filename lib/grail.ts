/**
 * The holy grail unlock: pulled once from Downtown Dig's crate, it stays.
 * Kept in this browser; when storage is blocked it lasts for the page.
 */

export const GRAIL_KEY = "raffi:grail"
/** Fired on window when the grail is unlocked, so the radio deck updates at once. */
export const GRAIL_EVENT = "raffi:grail"

type Store = Pick<Storage, "getItem" | "setItem">

let unlockedThisPage = false

function browserStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

export function hasGrail(store: Store | null = browserStore()): boolean {
  if (unlockedThisPage) return true
  try {
    return store?.getItem(GRAIL_KEY) === "1"
  } catch {
    return false
  }
}

export function unlockGrail(store: Store | null = browserStore()) {
  unlockedThisPage = true
  try {
    store?.setItem(GRAIL_KEY, "1")
  } catch {
    // Private windows can refuse storage; the grail still holds for this visit.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(GRAIL_EVENT))
}

/**
 * After a run that leaves the grail behind, somebody chalks the spot: later
 * runs of Downtown Dig mark the wall behind the start. A first run gets
 * nothing but the glint.
 */
export const GRAIL_HINT_KEY = "raffi:dig-grail-hint"

export function hasGrailHint(store: Store | null = browserStore()): boolean {
  try {
    return store?.getItem(GRAIL_HINT_KEY) === "1"
  } catch {
    return false
  }
}

export function chalkGrailSpot(store: Store | null = browserStore()) {
  try {
    store?.setItem(GRAIL_HINT_KEY, "1")
  } catch {
    // Without storage the spot just stays unmarked.
  }
}

/** For tests: forget the in-page unlock. */
export function resetGrailForTests() {
  unlockedThisPage = false
}
