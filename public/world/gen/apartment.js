// The second brownstone on Willow Place. The city mesh and both maps use
// the same bay, door offset and row rotation.
export const HOME_BAY = 1
export const STOOP_RUN = 2.4

export function brownstoneLayout(row) {
  const yaw = row.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw)
  const width = row.bayWidth || 6.8, depth = row.depth || 18, count = row.count || 4
  const doorX = row.identity ? 0 : width * .29
  function bay(index) {
    const along = (index - (count - 1) / 2) * width
    const origin = { x: row.x + along * c, z: row.z + along * s }
    const point = (x, y, z) => ({ x: origin.x + x * c - z * s, y, z: origin.z + x * s + z * c })
    return { origin, point }
  }
  return { yaw, width, depth, count, doorX, bay }
}

/** Street side of the bottom step, facing out towards Willow Place. */
export function apartmentEntrance(world) {
  const row = world?.landmarks?.find(l => l.id === 'apartment')?.row
  if (!row) return null
  const { yaw, depth, doorX, bay } = brownstoneLayout(row)
  const { x, z } = bay(HOME_BAY).point(doorX, 0, depth / 2 + STOOP_RUN + .35)
  return { x, z, yaw: -yaw || 0 }
}

/** Enamel on brass below a warm three-light transom. Keep all the hardware
 * inside the recessed opening, clear of the stair and handrails. */
export function dressApartmentDoor(set, atlas, point, yaw, x, z) {
  const rect = atlas.uv('white')
  const brass = '#cdab67'
  const at = (dx, y, dz) => point(x + dx, y, z + dz)
  const trim = (dx, y, dz, w, h, d, color) => set.opaque.box({
    ...at(dx, y, dz), w, h, d, color, rect, ry: yaw, faces: ['south', 'east', 'west', 'up', 'down'],
  })
  trim(0, 3.11, .021, .86, .29, .042, brass)
  atlas.signSources?.push({ ...at(0, 3.11, .047), text: 'RAFFI', w: .81, h: .24, color: '#112e39', yaw: -yaw })
  trim(0, 1.46, .016, .91, .15, .032, brass)
  set.emissive.billboard({ ...at(0, 3.56, .029), w: .92, h: .36, color: '#ffc475', rect, ry: yaw, emissive: true })
  for (const side of [-1, 1]) trim(side * .16, 3.56, .054, .026, .37, .036, '#203836')
  atlas.lightSources?.push({ ...at(0, 3.45, .67), type: 'shop', color: '#ffce8b', power: 9, distance: 4 })
}
