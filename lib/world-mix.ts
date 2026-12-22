/** Which BADCOMPANY mix Raffi World's BADCO FM plays: the tape you tuned to, or one you have found. */
import { WORLD_TAPES_KEY } from "./desktop-extras"

/** The tapes picked up in the World, oldest find first. Damaged or blocked storage reads as none. */
export function readFoundTapes(storage: Pick<Storage, "getItem"> | null = safeStorage()): string[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(WORLD_TAPES_KEY) || "[]")
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []
  } catch {
    return []
  }
}

function safeStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

/**
 * `wanted` is the tape on the dial. With none chosen, a BADCO mix already on
 * carries on; otherwise it is the turn of a found tape, the newest first.
 * `shelf` is what follows it: the tapes you have, or every mix without any.
 */
export function pickWorldMix<T extends { id: string }>(
  mixes: readonly T[],
  { wanted, playing, found, turn }: { wanted?: string | null; playing?: string | null; found: readonly string[]; turn: number },
): { mix: T; shelf: readonly T[] } {
  const known = (id?: string | null) => mixes.find((mix) => mix.id === id)
  const have = [...found].reverse().map(known).filter((mix): mix is T => Boolean(mix))
  const shelf = have.length ? have : mixes
  return { mix: known(wanted) ?? known(playing) ?? shelf[turn % shelf.length], shelf }
}
