/** The coordinates mark the walking space in front of each cabinet. */
export const ARCADE = [
  { id: 'borough-gp', name: 'Borough Grand Prix', street: 'Crib Garage', x: -459.5, z: -152.4, description: 'Six karts, five boroughs. Drift for a boost or race Tess for a record.', color: '#61e4ee' },
  { id: 'overtime', name: 'Overtime', street: 'Willow Place', x: -444, z: -152.4, description: 'Boost past the keeper in a rooftop car soccer match.', color: '#7eacff' },
  { id: 'block-party-brawl', name: 'Block Party Brawl', street: 'Brownstone Row', x: -432, z: -152.4, description: 'Fight eight rivals across five blocks to win back the sound system.', color: '#ffbd54' },
  { id: 'dockyard', name: 'Super Mash Bros', street: 'Willow Place East', x: -418, z: -152.4, description: 'Launch both DJs off the roof. Bring your own mix.', color: '#ff9068' },
  { id: 'signal-lost', name: 'Alien vs Predator', street: 'Hardware Store', x: -432, z: -141.65, description: 'Take the substation back from the alien hunters.', color: '#ff85c4' },
  { id: 'dead-wax', name: 'Dead Wax', street: 'Last Slice', x: -446, z: -141.65, description: 'Vault crates and walk over coffee to heal on four rainy tracks.', color: '#b6ed70' },
]

export const arcadeStop = id => ARCADE.find(stop => stop.id === id)

// One stride outside the recessed door at Spin Cycle. This is a place to
// visit, separate from the six game IDs and their existing street shortcuts.
export const ARCADE_DOOR = { name: 'Willow Place Arcade Bar', x: -442.772, z: -139.65, radius: 1.4 }

export function arcadeCabinet(stop) {
  const facing = stop.z < -145 ? 1 : -1
  return { x: stop.x, z: stop.z - facing * 1.2, facing }
}

export function arcadeContext(state, embedded) {
  if (!embedded || state.mode !== 'foot' || state.interior || state.mission.active) return null
  const { x, z } = state.player
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null
  if ((x - ARCADE_DOOR.x) ** 2 + (z - ARCADE_DOOR.z) ** 2 <= ARCADE_DOOR.radius ** 2) {
    return {
      ...ARCADE_DOOR, kind: 'arcade', key: 'E', label: 'ENTER',
      prompt: 'ENTER ' + ARCADE_DOOR.name.toUpperCase(), target: 'menu',
    }
  }
  const radius = 2.3
  for (const stop of ARCADE) {
    if ((x - stop.x) ** 2 + (z - stop.z) ** 2 > radius ** 2) continue
    return {
      kind: 'arcade', key: 'E', label: 'PLAY', prompt: 'PLAY · ' + stop.name.toUpperCase(),
      x: stop.x, z: stop.z, radius, target: stop.id,
    }
  }
  return null
}
