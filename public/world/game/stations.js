/**
 * RAFFI WORLD — the work waiting at a mission stop. Each type opens a panel
 * over the street, which stands still behind it, and answers once: a result
 * when the work is done, or nothing when the player steps away.
 *
 * `open(stop, done)`: stop is { run, stage, index, point }. `update(dt)` runs
 * every frame while any stop is open. `close` must be safe to call any time.
 */
import { openPatch, closePatch } from './signal.js'
import { openYardLoad, closeYardLoad, updateYardLoad } from './yard-load.js'
import { openTakes, openChain, closeCrate } from './dig-crate.js'
import { openEcho, openTrace, openReply, closeHands } from './dig-hands.js'
import { openTuner, openMix, closeTune } from './dig-tune.js'
import { PARTY_STATION } from './block-party.js'
import { RELAY_STATIONS } from './relays.js'

const STATIONS = {
  load: { open: (stop, done) => openYardLoad(done), close: closeYardLoad, update: updateYardLoad },
  patch: { open: (stop, done) => openPatch(false, done), close: closePatch },
  takes: { open: openTakes, close: closeCrate },
  chain: { open: openChain, close: closeCrate },
  echo: { open: openEcho, close: closeHands },
  trace: { open: openTrace, close: closeHands },
  reply: { open: openReply, close: closeHands },
  tuner: { open: openTuner, close: closeTune },
  mix: { open: openMix, close: closeTune },
  broadcast: { open: (stop, done) => openPatch(true, done), close: closePatch },
  ...RELAY_STATIONS,
  'block-party': PARTY_STATION,
}

export const STATION_TYPES = Object.keys(STATIONS)

export function openStation(type, stop, done) { STATIONS[type].open(stop, done) }
export function updateStations(dt) { for (const station of Object.values(STATIONS)) station.update?.(dt) }
export function closeStations() { for (const station of Object.values(STATIONS)) station.close() }
