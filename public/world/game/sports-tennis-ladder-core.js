/** One waterfront court. Each regular gives you a different way to win a point. */
export const TENNIS_RIVALS = [
  {
    id: 'jules', name: 'Jules', style: 'Wide plant', color: '#ff8a3d', speed: 3.05,
    tip: 'I’ll feed you two. Pull me wide, then hit into the space my planted foot leaves open.',
  },
  {
    id: 'nico', name: 'Nico', style: 'Angles', color: '#a4bcff', speed: 3.2,
    tip: 'Nico sends it back across the court. Get back to center, then drive behind him as he recovers.',
  },
  {
    id: 'imani', name: 'Imani', style: 'Drop shots', color: '#ff9db2', speed: 3.35,
    tip: 'Imani pulls you in with a drop shot. Run up to the shoes and reply wide before the lob.',
  },
  {
    id: 'mateo', name: 'Mateo', style: 'Net rush', color: '#c5ec75', speed: 3.5,
    tip: 'Mateo follows his shots to the net. Lob over him or pass him down the line.',
  },
  {
    id: 'rosa', name: 'Rosa', style: 'Reads patterns', color: '#ffcf6a', speed: 3.7,
    tip: 'Rosa spots two shots in the same lane. Watch her lean that way, then switch sides.',
  },
]

/** Before the ladder every win was against Jules. Repeat wins never skip a partner. */
export function tennisLadder(row) {
  if (!row?.wins) return 0
  const cleared = Number.isInteger(row.ladder) ? row.ladder : 1
  return Math.max(1, Math.min(cleared, row.wins, TENNIS_RIVALS.length))
}

/** Keep old saves in their original shape. Each 3–0 mark belongs to a beaten partner. */
export function tennisExtras(row) {
  if (!row.wins || !Number.isInteger(row.ladder) || row.ladder < 1) return {}
  const ladder = tennisLadder(row)
  const sweeps = TENNIS_RIVALS.slice(0, ladder).map(({ id }) => id)
    .filter(id => Array.isArray(row.sweeps) && row.sweeps.includes(id))
  return sweeps.length ? { ladder, sweeps } : { ladder }
}

export function canFace(row, rung) {
  return Number.isInteger(rung) && rung >= 0 && rung < TENNIS_RIVALS.length && rung <= tennisLadder(row)
}

/** Called after the shared match gate accepts a completed win. */
export function winTennis(row, result) {
  const ladder = Math.max(tennisLadder(row), result.rung + 1)
  const sweeps = [...(row.sweeps || [])]
  if (result.scoreFor === 3 && result.scoreAgainst === 0) sweeps.push(TENNIS_RIVALS[result.rung].id)
  return tennisExtras({ wins: row.wins + 1, ladder, sweeps })
}
