/** Patch the live tape into the transmitter. Bits run clockwise from north. */
const ports = [1, 2, 4, 8]
const back = [4, 8, 1, 2]
const offsets = [-3, 1, 3, -1]
const labels = ['top', 'right', 'bottom', 'left']

export function rotateJack(mask) {
  return ((mask << 1) & 15) | (mask >> 3)
}

export function createPatch(finale = false) {
  // Each board has a known fallback route for hints. Any connection wins.
  const path = finale ? [6, 7, 4, 3, 0, 1, 2, 5] : [3, 0, 1, 4, 5]
  const start = path[0]
  const masks = finale ? [6, 10, 12, 3, 12, 3, 10, 9, 5] : [6, 12, 3, 9, 3, 10, 10, 9, 12]
  const turns = finale ? [2, 1, 1, 0, 2, 3, 1, 1, 0] : [0, 1, 1, 1, 2, 1, 0, 1, 1]
  const board = masks.map((m, i) => {
    for (let n = 0; n < turns[i]; n++) m = rotateJack(m)
    return m
  })
  return { board, masks, start, path }
}

export function jackLabel(mask) {
  return labels.filter((_, i) => mask & ports[i]).join(' to ')
}

export function tracePatch({ board, start }) {
  const lit = new Set()
  let from = 8
  let i = start
  while (!lit.has(i) && (board[i] & from)) {
    lit.add(i)
    const out = board[i] ^ from
    if (i === 5 && out === 2) return { lit, connected: true }
    if ((out === 8 && i % 3 === 0) || (out === 2 && i % 3 === 2)) break
    const d = ports.indexOf(out)
    i += offsets[d]
    from = back[d]
  }
  return { lit, connected: false }
}

export function patchHint(patch) {
  return patch.path.find(i => patch.board[i] !== patch.masks[i])
}

/** The UI owns interactions. The fixed-step route can only advance after acknowledgement. */
export function missionStation(id) {
  if (id === 'cold-boot') return { type: 'patch', index: 0 }
  if (id === 'yard-run') return { type: 'load', index: 0 }
  if (id === 'blackout') return { type: 'broadcast', index: 4 }
  return null
}
