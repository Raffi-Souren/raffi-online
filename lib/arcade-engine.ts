import { BEST_PREFIX } from "./desktop-extras"
import { readGameStorage, writeGameStorage } from "./game-utils"
import { validateSprintBest } from "./kart-race"
import { formatScore, SCOREBOARDS } from "./scoreboards"

// A quick tap can otherwise tear down the new floor during its first GPU
// upload, even if the city finished rendering just before the bar opened.
export function floorReady(visibleMs: number, cityLoading: boolean, touchEntry = false) {
  return visibleMs >= (cityLoading || touchEntry ? 1250 : 350)
}

export interface CabinetBest {
  id: string
  result: string
  label: string
  initials: string
}

const tagKey = (id: string) => "willow:signature:v1:" + id

// One line fits above the glass. Prefer Tess's sprint to the older circuit,
// and show the deepest Dockyard mission cleared, never compare unlike runs.
export function cabinetBest(id: string, read = readGameStorage): CabinetBest | null {
  function best(key: string, value: number, label: string): CabinetBest {
    // The global leaderboard nickname is shared by unrelated games. Only
    // credit a signature entered for this exact result, even on shared phones.
    const result = key + "=" + value
    const saved = read(tagKey(id)) || ""
    const initials = saved.startsWith(result + ":") ? saved.slice(result.length + 1) : ""
    return { id, result, label, initials: /^[A-Z0-9]{1,3}$/.test(initials) ? initials : "" }
  }
  if (id === "borough-gp") {
    const raw = read("raffi-borough-sprint:v1")
    if (raw && raw.length <= 1024) {
      try {
        const sprint = validateSprintBest(JSON.parse(raw))
        if (sprint) return best(sprint.track, sprint.time, "Sprint " + formatScore(id, sprint.time * 1000))
      } catch { /* The circuit best survives a damaged sprint. */ }
    }
    const seconds = Number(read("raffi-borough-gp-best"))
    return seconds >= .001 && seconds * 1000 <= SCOREBOARDS[id].maxScore
      ? best("circuit", seconds, "Circuit " + formatScore(id, seconds * 1000)) : null
  }
  if (id === "dockyard") {
    for (let mission = SCOREBOARDS[id].maxLevel; mission > 0; mission--) {
      const key = "dockyard-mission-" + mission
      const ms = Number(read(BEST_PREFIX + key))
      if (Number.isSafeInteger(ms) && ms > 0 && ms <= SCOREBOARDS[id].maxScore)
        return best(key, ms, "Mission " + mission + " · " + formatScore(id, ms))
    }
    return null
  }
  if (!["dead-wax", "overtime", "signal-lost", "block-party-brawl"].includes(id)) return null
  const score = Number(read(BEST_PREFIX + id))
  return Number.isSafeInteger(score) && score > 0 ? best(id, score, formatScore(id, score) + " pts") : null
}

export function signCabinet(record: CabinetBest, initials: string, read = readGameStorage, write = writeGameStorage) {
  if (!/^[A-Z0-9]{0,3}$/.test(initials) || cabinetBest(record.id, read)?.result !== record.result) return false
  const value = initials ? record.result + ":" + initials : ""
  write(tagKey(record.id), value)
  return read(tagKey(record.id)) === value
}
