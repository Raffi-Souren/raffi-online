import { readGameStorage, writeGameStorage } from "./game-utils"

export const CRATE_PASS_KEY = "raffi:crate-pass"
export const DOWNTOWN_RECORD_KEY = "raffi:downtown-record"
const SAVE_PREFIX = "raffi-world:save:v1:"
let earnedThisVisit = false

function finishedMission(raw: string | null, mission: string): boolean {
  if (!raw || raw.length > 32_768) return false
  try {
    const save = JSON.parse(raw)
    return save?.version === 1 && Array.isArray(save.completed) && save.completed.includes(mission)
  } catch {
    return false
  }
}

export function finishedWorld(raw: string | null): boolean {
  return finishedMission(raw, "blackout")
}

function campaignReward(mission: string, read: typeof readGameStorage) {
  return ["auto", "slot-1", "slot-2", "slot-3"].some(slot => finishedMission(read(SAVE_PREFIX + slot), mission))
}

// A completed job adds one pressing to the room, even across campaigns.
// Players who did it before the clerk started keeping count get theirs too.
export function hasDowntownRecord(read = readGameStorage) {
  return read(DOWNTOWN_RECORD_KEY) === "1" || campaignReward("crate-dig", read)
}

export function earnCratePass() {
  earnedThisVisit = true
  writeGameStorage(CRATE_PASS_KEY, "1")
  window.dispatchEvent(new Event(CRATE_PASS_KEY))
}

export function hasCratePass(): boolean {
  if (earnedThisVisit || readGameStorage(CRATE_PASS_KEY) === "1") return true
  // Honour existing campaigns, including a finale kept in a manual save slot.
  return campaignReward("blackout", readGameStorage)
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
