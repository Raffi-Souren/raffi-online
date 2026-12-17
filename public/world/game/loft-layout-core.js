/**
 * The courtyard immediately north of the Crib Garage. Coordinates are metres
 * in the city frame (-Z north). Each surface's y is the walkable top. Climbs
 * start at the foot of a ladder or pipe and finish a stride onto its deck.
 */
const roof = 8.25
const landing = 6.25
const scaffold = 2.5

export const LOFT_SPOTS = {
  keeper: { x: -477, y: roof, z: -180, yaw: 0 },
  note: { x: -480, y: roof, z: -176 },
  feather: { x: -466, y: roof, z: -185 },
  garden: { x: -464, y: roof, z: -168 },
}

export const LOFT = {
  center: { x: -473, z: -173 },
  keeper: LOFT_SPOTS.keeper,
  secrets: { note: LOFT_SPOTS.note, feather: LOFT_SPOTS.feather, garden: LOFT_SPOTS.garden },
  starts: {
    stairs: { x: -478, z: -156, yaw: Math.PI },
    escape: { x: -473, z: -156, yaw: Math.PI },
    pipe: { x: -466.5, z: -156, yaw: Math.PI },
  },
  surfaces: [
    { id: 'loft', kind: 'roof', x: -472.5, z: -181.5, hx: 9.5, hz: 6.5, y: roof },
    { id: 'garden', kind: 'roof', x: -466.5, z: -168.15, hx: 3.5, hz: 4.15, y: roof, route: 'pipe' },
    { id: 'stairs', kind: 'stairs', x: -478, z: -167, hx: 1.9, hz: 8, steps: 45, fromY: 0, y: roof, axis: 'z', sign: -1, route: 'stairs' },
    { id: 'escape', kind: 'platform', x: -473, z: -170, hx: 2, hz: 5, y: landing, route: 'escape' },
    { id: 'awning', kind: 'awning', x: -466.5, z: -173.65, hx: 4.5, hz: 1.35, y: landing },
    { id: 'scaffold', kind: 'scaffold', x: -466.5, z: -161.85, hx: 1.9, hz: 2.15, y: scaffold, route: 'pipe' },
  ],
  climbs: [
    { id: 'escape', x: -473, z: -164.4, y: 0, top: landing, toX: -473, toZ: -166, dx: 0, dz: -1, route: 'escape' },
    { id: 'scaffold', x: -466.5, z: -159.1, y: 0, top: scaffold, toX: -466.5, toZ: -160.45, dx: 0, dz: -1, route: 'pipe' },
    { id: 'pipe', x: -466.5, z: -163.4, y: scaffold, top: roof, toX: -466.5, toZ: -165, dx: 0, dz: -1, route: 'pipe' },
  ],
  obstacles: [
    { id: 'gate', kind: 'vault', x: -473, z: -160, hx: 1.55, hz: 0.14, y: 0, height: 1 },
    { id: 'bar', kind: 'slide', x: -466.5, z: -161.75, hx: 1.9, hz: 0.09, y: scaffold, height: 1.15 },
    { id: 'coop', kind: 'solid', x: -477, z: -184, hx: 2.5, hz: 1.5, y: roof, height: 3.25 },
    { id: 'tank', kind: 'solid', x: -466, z: -181, hx: 1.45, hz: 1.45, y: roof, height: 5.7 },
  ],
}

/** Traffic, camera and pedestrians see the two permanent building footprints.
 * Airborne actors use the matching loftId to cross the lip from above. */
export function loftColliders() {
  return LOFT.surfaces.filter(surface => surface.kind === 'roof').map(({ id, x, z, hx, hz, y }) => (
    { type: 'box', x, z, hx, hz, height: y, tag: 'loft', loftId: id }
  ))
}
