export const MACHINES = [
  { name: "Street finds", color: "#284f98", ids: ["token", "cup", "bird", "tower", "cat"] },
  { name: "Night shift", color: "#bb3026", ids: ["disc", "tape", "cans", "mic", "keys"] },
] as const

export type Bank = 0 | 1
export type Prize = typeof MACHINES[number]["ids"][number]
export type Shelf = Partial<Record<Prize, 1 | 2>>

export const PRIZES: Record<Prize, string> = {
  token: "Bridge token", cup: "Deli coffee", bird: "Rooftop pigeon", tower: "Water tower", cat: "Marni",
  disc: "B-side 45", tape: "Night tape", cans: "Booth cans", mic: "Open mic", keys: "Tiny synth",
}

export const SHELF_KEY = "willow:pocket-prizes:v1"

export function readPocketShelf(raw: string | null): Shelf {
  const shelf: Shelf = {}
  if (!raw || raw.length > 1024) return shelf
  try {
    const data = JSON.parse(raw)
    for (const machine of MACHINES) {
      for (const id of machine.ids) {
        if (data?.[id] === 1 || data?.[id] === 2) shelf[id] = data[id]
      }
    }
  } catch { /* Free play works even without a previous collection. */ }
  return shelf
}

// The meter travels across the glass, then back. Retries widen the same
// target and slow the crank. The narrow center awards a foil finish.
export function pocketSpin(bank: Bank, shelf: Shelf, misses: number) {
  const ids: readonly Prize[] = MACHINES[bank].ids
  const owned = ids.filter(id => shelf[id]).length
  const assist = Math.min(2, misses)
  const center = [.50, .67, .35, .61, .38, .53][owned]
  return {
    bank, center: bank === 0 ? center : 1 - center,
    radius: .16 - owned * .012 + assist * .035,
    core: .045 + assist * .012,
    crossingMs: 1320 - owned * 65 + assist * 240,
  }
}

type Spin = ReturnType<typeof pocketSpin>

export function needleAt(spin: Spin, elapsedMs: number) {
  return 1 - Math.abs(1 - elapsedMs / spin.crossingMs % 2)
}

export function stopPocketSpin(spin: Spin, needle: number, shelf: Shelf) {
  const offset = Math.abs(needle - spin.center)
  if (!Number.isFinite(offset) || offset > spin.radius + Number.EPSILON) return null
  const foil = offset <= spin.core + Number.EPSILON
  const ids: readonly Prize[] = MACHINES[spin.bank].ids
  const id = ids.find(key => !shelf[key]) ?? ids.find(key => shelf[key] === 1) ?? ids[0]
  const next: Shelf = { ...shelf, [id]: foil ? 2 : shelf[id] ?? 1 }
  return { id, foil, shelf: next }
}
