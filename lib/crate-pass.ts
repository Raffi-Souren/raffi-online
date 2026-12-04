import { readGameStorage, writeGameStorage } from "./game-utils"

export const CRATE_PASS_KEY = "raffi:crate-pass"
const SAVE_PREFIX = "raffi-world:save:v1:"
let earnedThisVisit = false

export function finishedWorld(raw: string | null): boolean {
  if (!raw) return false
  try {
    const save = JSON.parse(raw)
    return save?.version === 1 && Array.isArray(save.completed) && save.completed.includes("blackout")
  } catch {
    return false
  }
}

export function earnCratePass() {
  earnedThisVisit = true
  writeGameStorage(CRATE_PASS_KEY, "1")
  window.dispatchEvent(new Event(CRATE_PASS_KEY))
}

export function hasCratePass(): boolean {
  if (earnedThisVisit || readGameStorage(CRATE_PASS_KEY) === "1") return true
  // Honour existing campaigns, including a finale kept in a manual save slot.
  return ["auto", "slot-1", "slot-2", "slot-3"].some(slot => finishedWorld(readGameStorage(SAVE_PREFIX + slot)))
}

export function subscribeCratePass(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === CRATE_PASS_KEY || event.key.startsWith(SAVE_PREFIX)) notify()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(CRATE_PASS_KEY, notify)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(CRATE_PASS_KEY, notify)
  }
}
