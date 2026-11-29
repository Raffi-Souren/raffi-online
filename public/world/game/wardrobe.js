/**
 * Raf's wardrobe at runtime: what he wears and owns, saved under
 * WARDROBE_KEY apart from the save slots (like the life profile), and the
 * calls the shops and the phone make to buy and change pieces.
 */
import { data, bus, state } from '../engine/state.js'
import { WARDROBE_KEY, readWardrobe, writeWardrobe, shopStock, wearable, normalizeLook } from '../engine/player-look-core.js'
import { pay } from './life.js'
import { toast } from './hud.js'

const storage = () => { try { return globalThis.localStorage } catch { return null } }
let wardrobe = null
let character = null

const catalog = () => data.looks

export function initWardrobe() {
  let stored = null
  try { stored = storage()?.getItem(WARDROBE_KEY) ?? null } catch {}
  wardrobe = readWardrobe(stored, catalog())
  state.look = wardrobe.look
  return wardrobe.look
}

/** The player character to dress (it loads after the wardrobe). */
export function dressCharacter(next) {
  character = next
}

function save() {
  try { storage()?.setItem(WARDROBE_KEY, writeWardrobe(wardrobe)) } catch {}
}

export function currentLook() {
  return wardrobe ? { ...wardrobe.look } : normalizeLook({}, catalog())
}

/** Puts on a piece you own. */
export function wear(slot, id) {
  if (!wearable(catalog(), slot, wardrobe.owned).some((option) => option.id === id)) return false
  wardrobe.look = normalizeLook({ ...wardrobe.look, [slot]: id }, catalog())
  state.look = wardrobe.look
  character?.setLook(wardrobe.look)
  save()
  bus.emit('look', { slot, id })
  return true
}

/** Adds a piece to the wardrobe without paying (a find upstate). */
export function own(slot, id) {
  const key = `${slot}:${id}`
  if (!wardrobe.owned.includes(key)) wardrobe.owned.push(key)
  save()
}

export function owns(slot, id) {
  return wearable(catalog(), slot, wardrobe.owned).some((option) => option.id === id)
}

/** Buys (if needed) and wears a piece from a shop. */
export function buyPiece(shop, slot, id) {
  const item = shopStock(catalog(), shop, wardrobe.owned).find((entry) => entry.slot === slot && entry.id === id)
  if (!item) return false
  if (!item.owned) {
    if (!pay(item.price, item.name)) return false
    own(slot, id)
    toast(`${item.name.toUpperCase()} · −$${item.price}`, 2.6)
    bus.emit('sfx', 'pickup')
  }
  return wear(slot, id)
}

export function stockFor(shop) {
  return shopStock(catalog(), shop, wardrobe.owned)
}

export function wearableFor(slot) {
  return wearable(catalog(), slot, wardrobe.owned)
}

/** Read-only, for smokes. */
export function wardrobeSnapshot() {
  return { look: { ...wardrobe.look }, owned: [...wardrobe.owned], character: character?.stats?.look || null }
}
