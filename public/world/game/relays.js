/**
 * RAFFI WORLD — the five relays that bring the city back, as stations. Each
 * one asks for something the player already learned on the way here:
 *
 *   relay-patch   Downtown   follow a cable through a tangle   (COLD BOOT)
 *   relay-lift    Yards      read a load swinging in the wind  (YARD RUN)
 *   relay-sync    Strip      bring a generator into step       (SET TIME)
 *   relay-kick    Bowl       put a ball on a breaker handle    (SHOOTOUT)
 *   relay-mast    Heights    find a station and stay on it     (SLOW JAM)
 *
 * They get harder with every district already back, whatever the order, and
 * answer { quality: 'clean' | 'steady' }, or null when the player steps away.
 */
import { closePanel, panelOpen } from './panel.js'
import { openPatchRelay } from './relay-patch.js'
import { openLiftRelay } from './relay-lift.js'
import { openSyncRelay } from './relay-sync.js'
import { openKickRelay } from './relay-kick.js'
import { openMastRelay } from './relay-mast.js'

const open = {
  'relay-patch': openPatchRelay, 'relay-lift': openLiftRelay, 'relay-sync': openSyncRelay,
  'relay-kick': openKickRelay, 'relay-mast': openMastRelay,
}

export const RELAY_STATIONS = Object.fromEntries(Object.entries(open).map(([type, start]) => [type, {
  open: start,
  close() { if (panelOpen() && document.getElementById(type)) closePanel() },
}]))
