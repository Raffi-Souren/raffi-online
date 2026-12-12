import * as THREE from "three"

/**
 * Furnishing for the Architecture Studio: every research step gets its own
 * little room, dressed for what the step does, with a resident going about
 * it. Everything is built from a few shared unit shapes, so a project's six
 * rooms stay light; animation runs only while motion is allowed.
 */

/** Moves a room's props for a moment in time, in seconds. Time 0 is the rest pose. */
export type Animator = (time: number) => void

export interface MaterialOptions {
  /** Unlit and bright, for screens, neon and lamp shades. */
  glow?: boolean
  opacity?: number
  rough?: number
  /** A material of its own, for props that change colour while they animate. */
  unique?: boolean
}

export interface RoomParts {
  box: THREE.BufferGeometry
  cylinder: THREE.BufferGeometry
  sphere: THREE.BufferGeometry
  cone: THREE.BufferGeometry
  torus: THREE.BufferGeometry
  material: (color: number, options?: MaterialOptions) => THREE.Material
}

export interface FurnishedRoom {
  animators: Animator[]
  /** The ring under the resident, shown while the room is selected. */
  marker: THREE.Object3D
}

type V3 = [number, number, number]
type Parent = THREE.Object3D

interface Kit {
  room: THREE.Group
  box: (size: V3, at: V3, color: number, options?: MaterialOptions, parent?: Parent) => THREE.Mesh
  blob: (size: V3, at: V3, color: number, options?: MaterialOptions, parent?: Parent) => THREE.Mesh
  cyl: (radius: number, height: number, at: V3, color: number, options?: MaterialOptions, parent?: Parent) => THREE.Mesh
  cone: (radius: number, height: number, at: V3, color: number, options?: MaterialOptions, parent?: Parent) => THREE.Mesh
  ring: (radius: number, at: V3, color: number, options?: MaterialOptions, parent?: Parent) => THREE.Mesh
  group: (at: V3, parent?: Parent) => THREE.Group
  rng: () => number
}

// Room-local space: the floor's top is y = 0, the back wall's face is near
// z = -1.17, the left wall's face near x = -1.8 and the open front is z = 1.3.
const BACK = -1.17
const LEFT = -1.8
const WALL_TOP = 1.8

function makeKit(room: THREE.Group, parts: RoomParts, seed: string): Kit {
  const place = (geometry: THREE.BufferGeometry, scale: V3, at: V3, color: number, options?: MaterialOptions, parent: Parent = room) => {
    const mesh = new THREE.Mesh(geometry, parts.material(color, options))
    mesh.scale.set(...scale)
    mesh.position.set(...at)
    parent.add(mesh)
    return mesh
  }
  let value = 2166136261
  for (let index = 0; index < seed.length; index++) value = Math.imul(value ^ seed.charCodeAt(index), 16777619)
  const rng = () => {
    value = Math.imul(value ^ (value >>> 15), 2246822507)
    value = Math.imul(value ^ (value >>> 13), 3266489909)
    return ((value ^= value >>> 16) >>> 0) / 4294967296
  }
  return {
    room,
    box: (size, at, color, options, parent) => place(parts.box, size, at, color, options, parent),
    blob: (size, at, color, options, parent) => place(parts.sphere, size, at, color, options, parent),
    cyl: (radius, height, at, color, options, parent) => place(parts.cylinder, [radius * 2, height, radius * 2], at, color, options, parent),
    cone: (radius, height, at, color, options, parent) => place(parts.cone, [radius * 2, height, radius * 2], at, color, options, parent),
    ring: (radius, at, color, options, parent) => place(parts.torus, [radius * 2, radius * 2, radius * 2], at, color, options, parent),
    group: (at, parent = room) => {
      const group = new THREE.Group()
      group.position.set(...at)
      parent.add(group)
      return group
    },
    rng,
  }
}

// ---------------------------------------------------------------- surfaces --

type Wallpaper = "plain" | "stripes" | "wainscot" | "band" | "stars" | "panels"

function walls(k: Kit, back: number, side: number, pattern: Wallpaper = "plain", accent = 0xffffff) {
  k.box([3.62, WALL_TOP, 0.012], [0, WALL_TOP / 2, BACK - 0.004], back)
  k.box([0.012, WALL_TOP, 2.44], [LEFT + 0.004, WALL_TOP / 2, 0.06], side)
  if (pattern === "stripes") {
    for (let x = -1.55; x < 1.7; x += 0.42) k.box([0.13, WALL_TOP, 0.006], [x, WALL_TOP / 2, BACK + 0.006], accent)
  } else if (pattern === "wainscot" || pattern === "panels") {
    k.box([3.58, 0.62, 0.018], [0.02, 0.31, BACK + 0.008], accent)
    k.box([0.018, 0.62, 2.44], [LEFT + 0.01, 0.31, 0.06], accent)
    k.box([3.58, 0.04, 0.03], [0.02, 0.64, BACK + 0.012], 0xf3ead8)
    if (pattern === "panels") for (let x = -1.4; x < 1.6; x += 0.56) k.box([0.42, 0.42, 0.006], [x, 0.31, BACK + 0.02], back)
  } else if (pattern === "band") {
    k.box([3.58, 0.34, 0.008], [0.02, 1.02, BACK + 0.006], accent)
    k.box([0.008, 0.34, 2.44], [LEFT + 0.008, 1.02, 0.06], accent)
  } else if (pattern === "stars") {
    for (let index = 0; index < 22; index++) {
      const size = 0.018 + k.rng() * 0.022
      k.box([size, size, 0.004], [-1.6 + k.rng() * 3.3, 0.75 + k.rng() * 1.0, BACK + 0.006], accent, { glow: true })
    }
  }
}

type FloorKind = "wood" | "checker" | "carpet" | "tile" | "concrete"

function floor(k: Kit, kind: FloorKind, base: number, accent: number) {
  // Smaller than the slab, so the selected room's blue rim still shows round it.
  const width = 3.22
  const depth = 2.04
  const z = 0.06
  k.box([width, 0.012, depth], [0, 0.006, z], base)
  if (kind === "wood") {
    for (let row = 0; row < 7; row++) {
      if (row % 2) continue
      k.box([width, 0.004, depth / 7], [0, 0.014, z - depth / 2 + depth / 14 + row * depth / 7], accent)
    }
  } else if (kind === "checker") {
    const columns = 8
    const rows = 5
    for (let column = 0; column < columns; column++) {
      for (let row = 0; row < rows; row++) {
        if ((column + row) % 2) continue
        k.box([width / columns, 0.004, depth / rows], [-width / 2 + width / columns * (column + 0.5), 0.014, z - depth / 2 + depth / rows * (row + 0.5)], accent)
      }
    }
  } else if (kind === "tile") {
    for (let column = 1; column < 6; column++) k.box([0.012, 0.004, depth], [-width / 2 + width / 6 * column, 0.014, z], accent)
    for (let row = 1; row < 4; row++) k.box([width, 0.004, 0.012], [0, 0.014, z - depth / 2 + depth / 4 * row], accent)
  } else if (kind === "carpet") {
    k.box([width - 0.5, 0.006, depth - 0.5], [0, 0.015, z], accent)
  } else {
    k.box([width, 0.004, 0.02], [0, 0.014, z - 0.3], accent)
    k.box([0.02, 0.004, depth], [0.4, 0.014, z], accent)
  }
}

// ------------------------------------------------------------------- props --

function desk(k: Kit, x: number, z: number, width = 1.3, color = 0xc79a6b, depth = 0.6) {
  k.box([width, 0.05, depth], [x, 0.72, z], color)
  for (const side of [-1, 1]) k.box([0.05, 0.7, depth - 0.06], [x + side * (width / 2 - 0.05), 0.35, z], color)
  k.box([width - 0.12, 0.3, 0.03], [x, 0.5, z - depth / 2 + 0.04], color)
}

function monitor(k: Kit, x: number, z: number, screen = 0x7ec8e3, top = 0.745, width = 0.5) {
  k.box([0.05, 0.14, 0.05], [x, top + 0.07, z], 0x2a3138)
  k.box([0.22, 0.015, 0.14], [x, top + 0.008, z], 0x2a3138)
  k.box([width, width * 0.62, 0.035], [x, top + 0.14 + width * 0.31, z], 0x1f262e)
  return k.box([width - 0.05, width * 0.62 - 0.05, 0.005], [x, top + 0.14 + width * 0.31, z + 0.02], screen, { glow: true, unique: true })
}

function chair(k: Kit, x: number, z: number, facing = 0, color = 0x2f3a46) {
  const g = k.group([x, 0, z])
  g.rotation.y = facing
  k.box([0.42, 0.07, 0.42], [0, 0.42, 0], color, undefined, g)
  k.box([0.42, 0.42, 0.06], [0, 0.68, -0.2], color, undefined, g)
  k.cyl(0.03, 0.38, [0, 0.2, 0], 0x5b6570, undefined, g)
  k.box([0.42, 0.03, 0.06], [0, 0.02, 0], 0x5b6570, undefined, g)
  k.box([0.06, 0.03, 0.42], [0, 0.02, 0], 0x5b6570, undefined, g)
  return g
}

function armchair(k: Kit, x: number, z: number, facing: number, color: number, width = 0.66) {
  const g = k.group([x, 0, z])
  g.rotation.y = facing
  k.box([width, 0.3, 0.6], [0, 0.15, 0], color, undefined, g)
  k.box([width - 0.14, 0.1, 0.5], [0, 0.35, 0.02], color, undefined, g)
  k.box([width, 0.56, 0.14], [0, 0.5, -0.24], color, undefined, g)
  for (const side of [-1, 1]) k.box([0.1, 0.24, 0.6], [side * (width / 2 - 0.05), 0.42, 0], color, undefined, g)
  return g
}

function plant(k: Kit, x: number, z: number, size = 1, pot = 0xd9734e) {
  k.cyl(0.12 * size, 0.22 * size, [x, 0.11 * size, z], pot)
  const greens = [0x3f8f4f, 0x5aa65a, 0x2f7a46]
  for (let index = 0; index < 5; index++) {
    const angle = index * 1.26 + k.rng()
    const leaf = k.cone(0.07 * size, 0.42 * size, [x + Math.cos(angle) * 0.07 * size, 0.42 * size, z + Math.sin(angle) * 0.07 * size], greens[index % 3])
    leaf.rotation.set(Math.sin(angle) * 0.5, 0, -Math.cos(angle) * 0.5)
  }
  k.blob([0.22 * size, 0.3 * size, 0.22 * size], [x, 0.4 * size, z], greens[1])
}

function lamp(k: Kit, x: number, z: number, shade = 0xffd58a, height = 1.25) {
  k.cyl(0.13, 0.03, [x, 0.015, z], 0x3a3f45)
  k.cyl(0.015, height, [x, height / 2, z], 0x3a3f45)
  return k.cyl(0.14, 0.2, [x, height, z], shade, { glow: true })
}

/** A bookcase against the back wall, filled with spines in the given colours. */
function bookcase(k: Kit, x: number, width: number, height: number, frame: number, spines: number[], z = BACK + 0.17) {
  k.box([width, height, 0.03], [x, height / 2, z - 0.14], frame)
  for (const side of [-1, 1]) k.box([0.04, height, 0.3], [x + side * (width / 2 - 0.02), height / 2, z], frame)
  const shelves = Math.max(2, Math.round(height / 0.38))
  for (let shelf = 0; shelf <= shelves; shelf++) {
    const y = shelf * (height - 0.04) / shelves + 0.02
    k.box([width - 0.04, 0.03, 0.3], [x, y, z], frame)
    if (shelf === shelves) break
    let cursor = x - width / 2 + 0.06
    while (cursor < x + width / 2 - 0.1) {
      const thick = 0.07 + k.rng() * 0.09
      const tall = 0.2 + k.rng() * 0.1
      k.box([thick, tall, 0.22], [cursor + thick / 2, y + 0.015 + tall / 2, z + 0.02], spines[Math.floor(k.rng() * spines.length)])
      cursor += thick + 0.008
    }
  }
}

function frame(k: Kit, at: V3, width: number, height: number, border: number, inner: number, onLeft = false, glow = false) {
  const g = k.group(at)
  if (onLeft) g.rotation.y = Math.PI / 2
  k.box([width, height, 0.025], [0, 0, 0], border, undefined, g)
  k.box([width - 0.07, height - 0.07, 0.006], [0, 0, 0.014], inner, glow ? { glow: true } : undefined, g)
  return g
}

function speaker(k: Kit, x: number, z: number, height = 0.62) {
  k.box([0.3, height, 0.26], [x, height / 2, z], 0x1c1f24)
  const cone = k.cyl(0.09, 0.02, [x, height * 0.36, z + 0.135], 0x4a5058)
  cone.rotation.x = Math.PI / 2
  const tweeter = k.cyl(0.04, 0.02, [x, height * 0.75, z + 0.135], 0x4a5058)
  tweeter.rotation.x = Math.PI / 2
  return cone
}

// --------------------------------------------------------------- residents --

type Hair = "short" | "bun" | "cap" | "long" | "afro" | "bald" | "toque" | "hood" | "fedora" | "beanie"
type Extra = "glasses" | "headphones" | "goggles" | "visor" | "beard"

interface Look {
  skin: number
  top: number
  bottom: number
  hair: number
  style: Hair
  shoes?: number
  extras?: Extra[]
}

interface Resident {
  root: THREE.Group
  head: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  torso: THREE.Mesh
}

const SKIN = [0xf1c7a5, 0xd9a47e, 0xa8714a, 0x7a4a2c, 0xe8b894, 0x5c3a24]

function resident(k: Kit, x: number, z: number, facing: number, look: Look, seated = false, seat = 0.46): Resident {
  const root = k.group([x, 0, z])
  root.rotation.y = facing
  const shoes = look.shoes ?? 0x2b2d33
  const hip = seated ? seat : 0.6
  for (const side of [-1, 1]) {
    if (seated) {
      k.box([0.12, 0.12, 0.38], [side * 0.08, hip, 0.17], look.bottom, undefined, root)
      k.box([0.11, hip - 0.04, 0.12], [side * 0.08, (hip - 0.04) / 2 + 0.03, 0.34], look.bottom, undefined, root)
      k.box([0.12, 0.06, 0.19], [side * 0.08, 0.03, 0.38], shoes, undefined, root)
    } else {
      k.box([0.12, 0.54, 0.13], [side * 0.08, 0.33, 0], look.bottom, undefined, root)
      k.box([0.13, 0.06, 0.2], [side * 0.08, 0.03, 0.03], shoes, undefined, root)
    }
  }
  const torso = k.box([0.34, 0.44, 0.2], [0, hip + 0.22, 0], look.top, undefined, root)
  const shoulder = hip + 0.4
  const arm = (side: number) => {
    const group = k.group([side * 0.22, shoulder, 0], root)
    k.box([0.09, 0.38, 0.1], [0, -0.18, 0], look.top, undefined, group)
    k.blob([0.09, 0.09, 0.09], [0, -0.39, 0], look.skin, undefined, group)
    return group
  }
  const armL = arm(-1)
  const armR = arm(1)
  const head = k.group([0, shoulder + 0.02, 0], root)
  k.box([0.09, 0.08, 0.09], [0, 0.03, 0], look.skin, undefined, head)
  k.blob([0.32, 0.32, 0.31], [0, 0.22, 0], look.skin, undefined, head)
  for (const side of [-1, 1]) k.blob([0.042, 0.05, 0.03], [side * 0.06, 0.23, 0.145], 0x1d232b, undefined, head)
  const hair = look.hair
  switch (look.style) {
    case "short":
      k.blob([0.34, 0.2, 0.34], [0, 0.31, -0.015], hair, undefined, head)
      break
    case "bun":
      k.blob([0.34, 0.2, 0.34], [0, 0.31, -0.015], hair, undefined, head)
      k.blob([0.14, 0.14, 0.14], [0, 0.4, -0.12], hair, undefined, head)
      break
    case "long":
      k.blob([0.35, 0.22, 0.35], [0, 0.31, -0.015], hair, undefined, head)
      k.box([0.32, 0.36, 0.1], [0, 0.16, -0.12], hair, undefined, head)
      break
    case "afro":
      k.blob([0.44, 0.36, 0.42], [0, 0.32, -0.03], hair, undefined, head)
      break
    case "cap":
      // Worn backwards, brim to the back.
      k.blob([0.35, 0.2, 0.35], [0, 0.32, -0.01], hair, undefined, head)
      k.box([0.2, 0.02, 0.14], [0, 0.31, -0.2], hair, undefined, head)
      break
    case "beanie":
      k.blob([0.35, 0.26, 0.35], [0, 0.33, -0.01], hair, undefined, head)
      k.box([0.34, 0.05, 0.33], [0, 0.27, -0.01], hair, undefined, head)
      break
    case "toque":
      k.cyl(0.13, 0.2, [0, 0.42, -0.01], 0xffffff, undefined, head)
      k.blob([0.32, 0.14, 0.32], [0, 0.53, -0.01], 0xffffff, undefined, head)
      break
    case "fedora":
      k.cyl(0.23, 0.02, [0, 0.33, 0], hair, undefined, head)
      k.cyl(0.13, 0.14, [0, 0.41, 0], hair, undefined, head)
      break
    case "hood":
      k.blob([0.4, 0.42, 0.4], [0, 0.23, -0.01], look.top, undefined, head)
      k.box([0.26, 0.15, 0.02], [0, 0.23, 0.19], 0x23405f, { rough: 0.2 }, head)
      break
    case "bald":
      break
  }
  for (const extra of look.extras ?? []) {
    if (extra === "glasses") {
      for (const side of [-1, 1]) {
        const lens = k.ring(0.042, [side * 0.06, 0.23, 0.16], 0x1d232b, undefined, head)
        lens.scale.z = 0.02
      }
      k.box([0.04, 0.012, 0.01], [0, 0.235, 0.162], 0x1d232b, undefined, head)
    } else if (extra === "headphones") {
      const band = k.ring(0.18, [0, 0.25, 0], 0x22262c, undefined, head)
      band.scale.z = 0.06
      for (const side of [-1, 1]) {
        const cup = k.cyl(0.06, 0.05, [side * 0.17, 0.2, 0], 0xe8692f, undefined, head)
        cup.rotation.z = Math.PI / 2
      }
    } else if (extra === "goggles") {
      k.box([0.27, 0.07, 0.03], [0, 0.25, 0.15], 0x58c4c6, { rough: 0.25 }, head)
    } else if (extra === "visor") {
      k.box([0.3, 0.09, 0.02], [0, 0.26, 0.16], 0x2b2f36, { rough: 0.2 }, head)
    } else if (extra === "beard") {
      k.blob([0.26, 0.16, 0.16], [0, 0.12, 0.08], look.hair, undefined, head)
    }
  }
  return { root, head, armL, armR, torso }
}

/** A speech bubble with a small picture in it, never a floating gem. */
type Glyph = "dots" | "note" | "check" | "bulb" | "eye" | "key" | "heart" | "star" | "plane" | "chart"

function bubble(k: Kit, at: V3, glyph: Glyph, accent: number) {
  const g = k.group(at)
  k.blob([0.36, 0.26, 0.05], [0, 0, 0], 0xffffff, undefined, g)
  const tail = k.cone(0.045, 0.1, [-0.07, -0.13, 0], 0xffffff, undefined, g)
  tail.rotation.z = Math.PI + 0.35
  const z = 0.03
  if (glyph === "dots") {
    for (const dx of [-0.08, 0, 0.08]) k.blob([0.045, 0.045, 0.02], [dx, 0, z], accent, undefined, g)
  } else if (glyph === "note") {
    k.blob([0.07, 0.055, 0.02], [-0.03, -0.045, z], accent, undefined, g)
    k.box([0.014, 0.14, 0.01], [0.002, 0.02, z], accent, undefined, g)
    k.box([0.06, 0.014, 0.01], [0.03, 0.085, z], accent, undefined, g)
  } else if (glyph === "check") {
    const short = k.box([0.018, 0.07, 0.01], [-0.045, -0.02, z], accent, undefined, g)
    short.rotation.z = 0.8
    const long = k.box([0.018, 0.14, 0.01], [0.025, 0.005, z], accent, undefined, g)
    long.rotation.z = -0.6
  } else if (glyph === "bulb") {
    k.blob([0.09, 0.09, 0.02], [0, 0.02, z], accent, { glow: true }, g)
    k.box([0.045, 0.035, 0.01], [0, -0.05, z], 0x6b7280, undefined, g)
  } else if (glyph === "eye") {
    k.blob([0.15, 0.08, 0.015], [0, 0, z], 0xe5f0f7, undefined, g)
    k.blob([0.055, 0.055, 0.02], [0, 0, z + 0.006], accent, undefined, g)
  } else if (glyph === "key") {
    const bow = k.ring(0.032, [-0.06, 0, z], accent, undefined, g)
    bow.scale.z = 0.05
    k.box([0.11, 0.016, 0.01], [0.02, 0, z], accent, undefined, g)
    k.box([0.016, 0.035, 0.01], [0.065, -0.02, z], accent, undefined, g)
  } else if (glyph === "heart") {
    for (const dx of [-0.026, 0.026]) k.blob([0.06, 0.06, 0.02], [dx, 0.012, z], accent, undefined, g)
    const point = k.cone(0.045, 0.06, [0, -0.03, z], accent, undefined, g)
    point.rotation.z = Math.PI
  } else if (glyph === "star") {
    for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
      const ray = k.box([0.13, 0.026, 0.01], [0, 0, z], accent, undefined, g)
      ray.rotation.z = angle
    }
  } else if (glyph === "plane") {
    k.box([0.15, 0.025, 0.01], [0, 0, z], accent, undefined, g)
    k.box([0.03, 0.12, 0.01], [0.01, 0, z], accent, undefined, g)
    k.box([0.02, 0.05, 0.01], [-0.065, 0, z], accent, undefined, g)
  } else {
    for (const [dx, h] of [[-0.06, 0.05], [0, 0.1], [0.06, 0.075]] as const) k.box([0.035, h, 0.01], [dx, -0.05 + h / 2, z], accent, undefined, g)
  }
  return g
}

// ---------------------------------------------------------------- the rooms --

interface Built {
  animators: Animator[]
  /** Where the selection ring sits: under the resident's feet. */
  feet: [number, number]
}

const wave = (time: number, speed: number, phase = 0) => Math.sin(time * speed + phase)

/** Breathing and the odd glance round the room. Every resident gets these. */
function idle(person: Resident, phase: number, look = 0.35): Animator {
  const base = person.head.rotation.y
  const height = person.torso.scale.y
  return (time) => {
    person.torso.scale.y = height * (1 + 0.018 * wave(time, 2.1, phase))
    person.head.rotation.y = base + look * Math.max(-1, Math.min(1, wave(time, 0.45, phase) * 1.6)) * (time ? 1 : 0)
  }
}

function floatBubble(g: THREE.Group, phase: number): Animator {
  const y = g.position.y
  return (time) => {
    g.position.y = y + 0.03 * wave(time, 1.6, phase)
    const pop = time ? Math.min(1, ((time * 0.16 + phase) % 1) * 9) : 1
    g.scale.setScalar(0.55 + 0.45 * pop)
  }
}

const ROOMS: Record<string, (k: Kit) => Built> = {
  // DFAH ------------------------------------------------------------------
  suite(k) {
    // "Define the suite": a lounge suite under a wall of numbered case cards.
    walls(k, 0x1f6f78, 0xf1e6cf, "wainscot", 0x175a62)
    floor(k, "wood", 0xc8925f, 0xb17d4f)
    const cards = [0xffd166, 0xef476f, 0x06d6a0, 0x118ab2, 0xf4f1de]
    k.box([1.9, 0.98, 0.03], [-0.25, 1.22, BACK + 0.03], 0xf6efe0)
    const pinned: THREE.Mesh[] = []
    for (let row = 0; row < 3; row++) for (let column = 0; column < 5; column++) {
      pinned.push(k.box([0.26, 0.2, 0.012], [-0.95 + column * 0.35, 1.52 - row * 0.29, BACK + 0.05], cards[(row * 5 + column) % cards.length]))
    }
    k.box([1.3, 0.34, 0.6], [0.35, 0.17, 0.62], 0x355c7d)
    k.box([1.3, 0.42, 0.16], [0.35, 0.42, 0.38], 0x355c7d)
    for (const side of [-1, 1]) k.box([0.14, 0.42, 0.6], [0.35 + side * 0.65, 0.27, 0.62], 0x2d4f6c)
    k.box([0.7, 0.05, 0.42], [-1.1, 0.42, 0.65], 0xe7d7b8)
    k.cyl(0.03, 0.4, [-1.1, 0.2, 0.65], 0x6b4f37)
    for (let index = 0; index < 3; index++) k.box([0.22, 0.012, 0.16], [-1.15 + index * 0.05, 0.455 + index * 0.012, 0.65], cards[index])
    plant(k, 1.45, -0.75, 1.15)
    lamp(k, -1.5, -0.85)
    const person = resident(k, -0.25, -0.62, Math.PI - 0.35, { skin: SKIN[2], top: 0xf2a541, bottom: 0x2e3a59, hair: 0x2a1a12, style: "bun" })
    person.armR.rotation.set(-2.6, 0, 0.1)
    const note = bubble(k, [0.22, 1.72, -0.5], "dots", 0x1f6f78)
    return {
      feet: [-0.25, -0.62],
      animators: [
        idle(person, 0.2, 0.25),
        floatBubble(note, 0.1),
        (time) => { person.armR.rotation.x = -2.6 + 0.18 * wave(time, 2.4) },
        (time) => { const card = pinned[7]; card.rotation.z = 0.08 * wave(time, 3) },
      ],
    }
  },

  manifest(k) {
    // "Pin the agent": a preflight hangar, with a model plane and the checklist.
    walls(k, 0x8ec5e8, 0xdbe9f3, "band", 0xffffff)
    floor(k, "concrete", 0x9aa3ab, 0xf2c14e)
    for (let index = 0; index < 9; index++) {
      k.box([0.18, 0.006, 0.05], [-1.45 + index * 0.36, 0.016, 1.0], index % 2 ? 0x1c1f24 : 0xf2c14e)
    }
    const board = k.group([0.75, 1.15, BACK + 0.03])
    k.box([1.1, 0.75, 0.03], [0, 0, 0], 0xc8a46e, undefined, board)
    k.box([0.3, 0.38, 0.01], [-0.25, 0.04, 0.02], 0xffffff, undefined, board)
    k.blob([0.16, 0.16, 0.02], [-0.25, 0.1, 0.03], 0x5a6b7d, undefined, board)
    for (const [px, py, color] of [[0.2, 0.18, 0xe63946], [0.32, -0.12, 0x2a9d8f], [-0.42, -0.24, 0xe9c46a]] as const) k.blob([0.05, 0.05, 0.05], [px, py, 0.03], color, undefined, board)
    k.box([0.4, 0.012, 0.01], [0.14, 0.02, 0.025], 0xe63946, undefined, board)
    // The model plane on its stand.
    k.cyl(0.02, 0.62, [-0.6, 0.31, -0.25], 0x5b6570)
    k.cyl(0.16, 0.03, [-0.6, 0.015, -0.25], 0x5b6570)
    const plane = k.group([-0.6, 0.74, -0.25])
    plane.rotation.y = 0.5
    const body = k.cyl(0.07, 0.72, [0, 0, 0], 0xf4f4f4, undefined, plane)
    body.rotation.z = Math.PI / 2
    k.box([0.18, 0.02, 0.86], [0.02, 0, 0], 0xe63946, undefined, plane)
    k.box([0.12, 0.16, 0.02], [-0.32, 0.08, 0], 0xe63946, undefined, plane)
    const prop = k.group([0.37, 0, 0], plane)
    k.box([0.02, 0.32, 0.04], [0, 0, 0], 0x2b2f36, undefined, prop)
    // Manifest crates, stencilled.
    for (const [cx, cz, h] of [[-1.35, 0.45, 0.4], [-1.35, 0.9, 0.3], [-0.95, 0.85, 0.3]] as const) {
      k.box([0.4, h, 0.38], [cx, h / 2, cz], 0xb5835a)
      k.box([0.2, 0.06, 0.005], [cx, h * 0.6, cz + 0.192], 0x2b2f36)
    }
    const easel = k.group([1.25, 0, 0.25])
    easel.rotation.y = -0.5
    for (const side of [-1, 1]) k.box([0.03, 1.1, 0.03], [side * 0.22, 0.55, 0], 0x6b4f37, undefined, easel)
    k.box([0.5, 0.62, 0.02], [0, 0.95, 0.02], 0xffffff, undefined, easel)
    for (let row = 0; row < 4; row++) {
      k.box([0.05, 0.05, 0.01], [-0.16, 1.15 - row * 0.12, 0.035], 0x2a9d8f, undefined, easel)
      k.box([0.24, 0.02, 0.01], [0.05, 1.15 - row * 0.12, 0.035], 0x8d99ae, undefined, easel)
    }
    const person = resident(k, 0.65, 0.1, -1.3, { skin: SKIN[0], top: 0x2a9d8f, bottom: 0x3d405b, hair: 0xd9a441, style: "short", extras: ["headphones"] })
    // The preflight checklist, held up to read.
    const clipboard = k.box([0.18, 0.24, 0.02], [0, -0.4, 0.08], 0xffffff, undefined, person.armL)
    clipboard.rotation.x = 1.0
    k.box([0.08, 0.03, 0.025], [0, -0.3, 0.06], 0x5b6570, undefined, person.armL).rotation.x = 1.0
    person.armL.rotation.set(-0.85, 0, 0.1)
    const note = bubble(k, [0.95, 1.74, 0.0], "plane", 0xe63946)
    return {
      feet: [0.65, 0.1],
      animators: [
        idle(person, 1.1, 0.3),
        floatBubble(note, 0.35),
        (time) => { prop.rotation.x = time * 14 },
        (time) => { plane.rotation.y = 0.5 + 0.12 * wave(time, 0.5) },
        (time) => { person.armR.rotation.x = -0.4 - 0.25 * Math.max(0, wave(time, 1.4)) },
      ],
    }
  },

  replay(k) {
    // "Run the replays": a DJ booth. Same records, played again and again.
    walls(k, 0x1b1d3a, 0x24264a, "plain")
    floor(k, "checker", 0x1c1c22, 0x3a3a48)
    const neon = k.ring(0.34, [0, 1.3, BACK + 0.04], 0xff4fd8, { glow: true, unique: true })
    neon.scale.z = 0.05
    const arrow = k.cone(0.07, 0.14, [0.34, 1.36, BACK + 0.04], 0xff4fd8, { glow: true })
    arrow.rotation.z = Math.PI
    k.box([3.4, 0.03, 0.02], [0, 0.06, BACK + 0.02], 0x3ee6ff, { glow: true })
    k.box([1.7, 0.78, 0.6], [0, 0.39, -0.35], 0x2b2d42)
    k.box([1.72, 0.04, 0.62], [0, 0.8, -0.35], 0x111118)
    const platters: THREE.Group[] = []
    for (const side of [-1, 1]) {
      k.box([0.5, 0.05, 0.42], [side * 0.5, 0.845, -0.37], 0x3a3d4a)
      const platter = k.group([side * 0.5, 0.88, -0.37])
      k.cyl(0.17, 0.02, [0, 0, 0], 0x111111, undefined, platter)
      k.cyl(0.06, 0.022, [0, 0.002, 0], side < 0 ? 0xff4fd8 : 0x3ee6ff, undefined, platter)
      k.box([0.02, 0.024, 0.15], [0.09, 0.004, 0], 0x444450, undefined, platter)
      platters.push(platter)
    }
    k.box([0.34, 0.05, 0.36], [0, 0.85, -0.37], 0x50536a)
    const leds: THREE.Mesh[] = []
    for (let index = 0; index < 4; index++) leds.push(k.box([0.04, 0.02, 0.04], [-0.09 + index * 0.06, 0.88, -0.27], 0x3ee6ff, { glow: true, unique: true }))
    const cones = [speaker(k, -1.45, -0.55, 0.9), speaker(k, 1.45, -0.55, 0.9)]
    k.box([0.5, 0.32, 0.36], [-1.3, 0.16, 0.75], 0x8d5a3b)
    for (let index = 0; index < 6; index++) k.box([0.42, 0.3, 0.012], [-1.3, 0.3, 0.62 + index * 0.045], [0xff4fd8, 0x3ee6ff, 0xffd166, 0xffffff][index % 4])
    const person = resident(k, 0, -0.98, 0, { skin: SKIN[3], top: 0x111118, bottom: 0x2f2f3a, hair: 0x15151a, style: "cap", extras: ["headphones", "glasses", "beard"] })
    person.armL.rotation.set(-1.0, 0, 0.25)
    person.armR.rotation.set(-1.0, 0, -0.25)
    const note = bubble(k, [0.45, 1.74, -0.85], "note", 0xff4fd8)
    return {
      feet: [0, -0.98],
      animators: [
        idle(person, 0.6, 0.15),
        floatBubble(note, 0.6),
        (time) => { platters.forEach((platter, index) => { platter.rotation.y = -time * (index ? 3.4 : 3.49) }) },
        (time) => { person.head.rotation.x = 0.14 * Math.max(0, wave(time, Math.PI * 4)) },
        (time) => { person.armR.rotation.z = -0.25 + 0.2 * wave(time, 3.1) },
        (time) => { const pump = 1 + 0.12 * Math.max(0, wave(time, Math.PI * 4)); cones.forEach((cone) => cone.scale.set(0.18 * pump, 0.02, 0.18 * pump)) },
        (time) => {
          const material = neon.material as THREE.MeshBasicMaterial
          material.color.setHSL(0.86 + 0.06 * wave(time, 0.8), 1, 0.62)
          leds.forEach((led, index) => (led.material as THREE.MeshBasicMaterial).color.setHex(wave(time, 8, index) > 0 ? 0x3ee6ff : 0x10384a))
        },
      ],
    }
  },

  episodes(k) {
    // "Keep the record": a listening library, every episode filed as a sleeve.
    walls(k, 0xc8664a, 0xe9b38f, "plain")
    floor(k, "wood", 0x9c6b46, 0x87593a)
    const sleeves = [0x264653, 0x2a9d8f, 0xe9c46a, 0xf4a261, 0xe76f51, 0x1d3557, 0xf1faee]
    bookcase(k, -0.55, 1.9, 1.62, 0x5a3a26, sleeves)
    k.box([0.62, 0.36, 0.42], [1.25, 0.18, -0.85], 0x6b4f37)
    for (let index = 0; index < 7; index++) k.box([0.5, 0.32, 0.012], [1.25, 0.38, -1.0 + index * 0.045], sleeves[index])
    armchair(k, 0.75, 0.45, -0.55, 0x7d4e8a)
    lamp(k, 1.45, 0.1, 0xffc46b, 1.3)
    k.cyl(0.16, 0.03, [0.15, 0.5, 0.75], 0x5a3a26)
    k.cyl(0.03, 0.48, [0.15, 0.24, 0.75], 0x5a3a26)
    k.cyl(0.05, 0.07, [0.15, 0.55, 0.75], 0xffffff)
    plant(k, -1.5, 0.85, 0.9, 0x2a9d8f)
    const person = resident(k, 0.74, 0.47, -0.55, { skin: SKIN[1], top: 0xf4a261, bottom: 0x264653, hair: 0x3b2416, style: "afro", extras: ["glasses"] }, true, 0.44)
    person.armL.rotation.set(-1.15, 0, 0.3)
    person.armR.rotation.set(-1.15, 0, -0.3)
    const record = k.box([0.3, 0.3, 0.012], [0, -0.4, 0.07], 0xe76f51, undefined, person.armR)
    record.rotation.x = 1.2
    const note = bubble(k, [1.1, 1.5, 0.45], "heart", 0xe76f51)
    return {
      feet: [0.74, 0.47],
      animators: [
        idle(person, 1.4, 0.2),
        floatBubble(note, 0.8),
        (time) => { person.armR.rotation.z = -0.3 + 0.1 * wave(time, 1.2) },
      ],
    }
  },

  eligibility(k) {
    // "Qualify the evidence": a corkboard of pinned evidence and red string.
    walls(k, 0x6f7a4a, 0xa7ad86, "wainscot", 0x4f5735)
    floor(k, "wood", 0x5e4330, 0x4d3626)
    k.box([2.0, 1.0, 0.03], [-0.35, 1.2, BACK + 0.03], 0xc49a6c)
    const pins: [number, number][] = [[-1.1, 1.5], [-0.5, 1.58], [0.25, 1.45], [-0.85, 0.95], [0.1, 0.92], [0.45, 1.15]]
    pins.forEach(([px, py], index) => {
      k.box([0.24, 0.18, 0.01], [px, py - 0.08, BACK + 0.05], index % 2 ? 0xffffff : 0xf6e7b4)
      k.blob([0.04, 0.04, 0.04], [px, py, BACK + 0.07], 0xd62828)
    })
    for (const [a, b] of [[0, 2], [2, 5], [5, 4], [4, 3], [3, 0], [1, 4]] as const) {
      const [ax, ay] = pins[a]
      const [bx, by] = pins[b]
      const length = Math.hypot(bx - ax, by - ay)
      const string = k.box([length, 0.008, 0.004], [(ax + bx) / 2, (ay + by) / 2, BACK + 0.075], 0xd62828)
      string.rotation.z = Math.atan2(by - ay, bx - ax)
    }
    desk(k, 0.95, 0.35, 1.0, 0x7f5539)
    for (let index = 0; index < 3; index++) k.box([0.2, 0.06, 0.16], [0.7 + index * 0.24, 0.775, 0.32], 0xdfe7ec, { opacity: 0.55 })
    const lampArm = k.group([1.3, 0.745, 0.2])
    k.cyl(0.07, 0.03, [0, 0.015, 0], 0x1f5f3a, undefined, lampArm)
    k.box([0.03, 0.3, 0.03], [0, 0.16, 0], 0x1f5f3a, undefined, lampArm)
    k.cyl(0.08, 0.06, [-0.04, 0.32, 0], 0x2f8f5a, undefined, lampArm)
    k.box([0.4, 0.7, 0.45], [-1.5, 0.35, -0.85], 0x7d8a99)
    for (const y of [0.18, 0.4, 0.62]) k.box([0.14, 0.025, 0.01], [-1.5, y, -0.62], 0xd9dde2)
    const person = resident(k, -0.2, -0.45, Math.PI + 0.4, { skin: SKIN[4], top: 0x8d6e4a, bottom: 0x3b3a36, hair: 0x4a3426, style: "fedora" })
    const glass = k.group([0, -0.4, 0.08], person.armR)
    k.ring(0.06, [0, -0.02, 0], 0x1d232b, undefined, glass)
    k.blob([0.1, 0.1, 0.01], [0, -0.02, 0], 0xcfe8ff, { opacity: 0.6 }, glass)
    person.armR.rotation.set(-2.0, 0.2, 0)
    const note = bubble(k, [0.15, 1.72, -0.35], "eye", 0x6f7a4a)
    return {
      feet: [-0.2, -0.45],
      animators: [
        idle(person, 2.0, 0.3),
        floatBubble(note, 1.1),
        (time) => { person.root.rotation.y = Math.PI + 0.4 + 0.3 * wave(time, 0.35) },
        (time) => { person.armR.rotation.x = -2.0 + 0.12 * wave(time, 1.7) },
      ],
    }
  },

  report(k) {
    // "Compare & review": a screening room with two screens side by side.
    walls(k, 0x2d2f3a, 0x3a3d4c, "plain")
    floor(k, "carpet", 0x6b1f2a, 0x8c2a38)
    const bars: THREE.Mesh[] = []
    for (const [sx, tint] of [[-0.72, 0x4cc9f0], [0.72, 0x80ed99]] as const) {
      k.box([1.25, 0.8, 0.04], [sx, 1.2, BACK + 0.04], 0x101218)
      k.box([1.15, 0.7, 0.006], [sx, 1.2, BACK + 0.065], 0x162033, { glow: true })
      for (let index = 0; index < 5; index++) bars.push(k.box([0.12, 0.4, 0.006], [sx - 0.4 + index * 0.2, 1.0, BACK + 0.072], tint, { glow: true }))
    }
    k.box([3.3, 0.06, 0.06], [0, 0.72, BACK + 0.05], 0x101218)
    armchair(k, -0.1, 0.55, Math.PI, 0x2f4858, 1.3)
    k.cyl(0.11, 0.2, [1.0, 0.1, 0.75], 0xffffff)
    for (let index = 0; index < 6; index++) k.box([0.03, 0.2, 0.012], [Math.cos(index) * 0.105 + 1.0, 0.1, Math.sin(index) * 0.105 + 0.75], 0xd62828)
    k.blob([0.2, 0.1, 0.2], [1.0, 0.22, 0.75], 0xfff1c1)
    k.box([0.3, 0.38, 0.3], [-1.35, 0.19, 0.6], 0x4b4e60)
    k.box([0.08, 0.08, 0.08], [-1.43, 0.42, 0.6], 0x80ed99)
    k.box([0.08, 0.08, 0.08], [-1.27, 0.42, 0.6], 0xef476f)
    const person = resident(k, -0.1, 0.56, Math.PI, { skin: SKIN[5], top: 0xffd166, bottom: 0x22333b, hair: 0x101010, style: "long" }, true, 0.44)
    person.armL.rotation.set(-0.5, 0, 0.2)
    person.armR.rotation.set(-0.5, 0, -0.2)
    const note = bubble(k, [0.3, 1.45, 0.65], "chart", 0x2d2f3a)
    return {
      feet: [-0.1, 0.56],
      animators: [
        idle(person, 0.9, 0),
        floatBubble(note, 0.25),
        (time) => { person.head.rotation.y = 0.45 * Math.sign(wave(time, 0.6)) * Math.min(1, Math.abs(wave(time, 0.6)) * 3) * (time ? 1 : 0) },
        (time) => { bars.forEach((bar, index) => { bar.scale.y = 0.4 * (0.65 + 0.35 * wave(time, 1.3, index * 0.8)); bar.position.y = 0.88 + bar.scale.y / 2 }) },
      ],
    }
  },

  // LLM Output Drift ---------------------------------------------------------
  fixtures(k) {
    // "Choose the task": a workshop with three task bins and a vise.
    walls(k, 0xd9b77e, 0xe8d3a6, "plain")
    floor(k, "concrete", 0x8f969c, 0x7b8288)
    k.box([2.2, 1.0, 0.03], [-0.2, 1.15, BACK + 0.03], 0xc99a5b)
    for (let column = 0; column < 8; column++) for (let row = 0; row < 4; row++) k.box([0.02, 0.02, 0.006], [-1.15 + column * 0.27, 0.8 + row * 0.24, BACK + 0.048], 0x7d5a33)
    const tool = (x: number, y: number, w: number, h: number, color: number) => k.box([w, h, 0.02], [x, y, BACK + 0.06], color)
    tool(-0.9, 1.35, 0.06, 0.42, 0xd62828)
    tool(-0.62, 1.3, 0.2, 0.05, 0x5b6570)
    tool(-0.35, 1.38, 0.05, 0.34, 0x2a9d8f)
    tool(0.3, 1.32, 0.3, 0.1, 0xf2c14e)
    const bins: [string, number][] = [["rag", 0x3a86ff], ["json", 0xffbe0b], ["sql", 0x38b000]]
    bins.forEach(([, color], index) => {
      k.box([0.36, 0.26, 0.3], [-1.0 + index * 0.45, 0.88, -0.9], color)
      k.box([0.2, 0.06, 0.005], [-1.0 + index * 0.45, 0.9, -0.749], 0xffffff)
    })
    k.box([1.6, 0.06, 0.5], [-0.55, 0.72, -0.85], 0x8d6e4a)
    for (const side of [-1, 1]) k.box([0.06, 0.7, 0.44], [-0.55 + side * 0.74, 0.35, -0.85], 0x6b4f37)
    k.box([0.9, 0.06, 0.55], [0.95, 0.8, 0.25], 0x8d6e4a)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.05, 0.78, 0.05], [0.95 + sx * 0.4, 0.39, 0.25 + sz * 0.22], 0x6b4f37)
    k.box([0.18, 0.12, 0.14], [0.75, 0.89, 0.2], 0x3d5a80)
    const jaw = k.box([0.18, 0.12, 0.04], [0.75, 0.89, 0.32], 0x3d5a80)
    k.box([0.3, 0.04, 0.12], [1.05, 0.85, 0.28], 0xf2c14e)
    k.cyl(0.14, 0.04, [0.95, 0.5, 0.95], 0x3a3f45)
    k.cyl(0.03, 0.48, [0.95, 0.24, 0.95], 0x5b6570)
    const person = resident(k, 0.95, -0.2, 0.15, { skin: SKIN[2], top: 0x3d5a80, bottom: 0x293241, hair: 0xe0b35a, style: "beanie" })
    k.box([0.3, 0.42, 0.02], [0, 0.82, 0.11], 0x98c1d9, undefined, person.root)
    person.armL.rotation.set(-0.9, 0, 0.15)
    person.armR.rotation.set(-0.9, 0, -0.15)
    const note = bubble(k, [1.35, 1.72, -0.15], "dots", 0x3a86ff)
    return {
      feet: [0.95, -0.2],
      animators: [
        idle(person, 0.4, 0.2),
        floatBubble(note, 0.45),
        (time) => { person.armR.rotation.x = -0.9 + 0.15 * wave(time, 6) * (time ? 1 : 0) },
        (time) => { jaw.position.z = 0.32 + 0.02 * wave(time, 0.8) },
      ],
    }
  },

  prepare(k) {
    // "Fix the inputs": mise en place. Every bowl measured out the same way.
    walls(k, 0xf7f7f2, 0xe7f3ef, "band", 0x8fd3c1)
    for (let row = 0; row < 3; row++) k.box([3.58, 0.008, 0.004], [0, 0.91 + row * 0.11, BACK + 0.014], 0xd6ece6)
    for (let column = 0; column < 9; column++) k.box([0.008, 0.34, 0.004], [-1.6 + column * 0.4, 1.02, BACK + 0.014], 0xd6ece6)
    floor(k, "checker", 0xf4f4f4, 0x23262b)
    k.box([2.6, 0.82, 0.55], [-0.3, 0.41, -0.88], 0x5c7c8a)
    k.box([2.62, 0.05, 0.58], [-0.3, 0.845, -0.88], 0xe9ecef)
    const bowls = [0xe63946, 0xf4a261, 0x2a9d8f, 0xe9c46a, 0x8ecae6]
    bowls.forEach((color, index) => {
      k.cyl(0.09, 0.07, [-1.25 + index * 0.24, 0.905, -0.8], 0xffffff)
      k.blob([0.15, 0.06, 0.15], [-1.25 + index * 0.24, 0.94, -0.8], color)
    })
    k.box([0.5, 0.03, 0.3], [0.55, 0.885, -0.8], 0xc8925f)
    const knife = k.group([0.5, 0.92, -0.8])
    k.box([0.22, 0.012, 0.04], [0, 0, 0], 0xdfe3e8, undefined, knife)
    k.box([0.1, 0.025, 0.03], [-0.15, 0, 0], 0x2b2f36, undefined, knife)
    k.box([0.62, 1.62, 0.6], [1.45, 0.81, -0.75], 0xdfe7ec)
    k.box([0.02, 0.5, 0.03], [1.18, 1.2, -0.44], 0x9aa3ab)
    k.box([1.2, 0.03, 0.03], [-0.6, 1.5, BACK + 0.08], 0x5b6570)
    for (let index = 0; index < 3; index++) {
      k.cyl(0.11 - index * 0.015, 0.03, [-1.0 + index * 0.35, 1.28, BACK + 0.12], 0x3a3f45).rotation.x = Math.PI / 2
    }
    const pot = k.group([0.85, 0.87, -0.85])
    k.cyl(0.13, 0.17, [0, 0.085, 0], 0xb8c2cc, undefined, pot)
    const steam = [0, 1, 2].map((index) => k.blob([0.07, 0.07, 0.07], [0, 0.22 + index * 0.1, 0], 0xffffff, { opacity: 0.55 }, pot))
    const person = resident(k, 0.4, -0.35, Math.PI, { skin: SKIN[1], top: 0xffffff, bottom: 0x2b2d42, hair: 0x2b1a10, style: "toque" })
    person.armL.rotation.set(-1.1, 0, 0.2)
    person.armR.rotation.set(-1.1, 0, -0.2)
    k.box([0.3, 0.4, 0.02], [0, 0.8, 0.11], 0xfafafa, undefined, person.root)
    const note = bubble(k, [0.0, 1.78, -0.2], "check", 0x2a9d8f)
    return {
      feet: [0.4, -0.35],
      animators: [
        idle(person, 0.1, 0.15),
        floatBubble(note, 0.7),
        (time) => { const chop = Math.max(0, wave(time, 7)); person.armR.rotation.x = -1.1 - 0.3 * chop; knife.position.y = 0.92 + 0.05 * chop },
        (time) => { steam.forEach((puff, index) => { const t = (time * 0.4 + index / 3) % 1; puff.position.y = 0.2 + t * 0.35; puff.scale.setScalar(0.07 * (1 - t * 0.6)) }) },
      ],
    }
  },

  conditions(k) {
    // "Repeat conditions": the climate desk, all temperature dials and a fan.
    walls(k, 0xa8d8ea, 0xcfe9f3, "stripes", 0xbfe3f0)
    floor(k, "tile", 0xc4cfd8, 0xa9b6c2)
    k.box([0.18, 1.1, 0.03], [1.1, 1.05, BACK + 0.03], 0xffffff)
    k.cyl(0.07, 0.03, [1.1, 0.55, BACK + 0.05], 0xd62828).rotation.x = Math.PI / 2
    const mercury = k.box([0.04, 0.6, 0.012], [1.1, 0.85, BACK + 0.05], 0xd62828)
    for (let tick = 0; tick < 8; tick++) k.box([0.05, 0.008, 0.006], [1.16, 0.65 + tick * 0.12, BACK + 0.05], 0x5b6570)
    k.box([1.6, 0.85, 0.55], [-0.6, 0.425, -0.85], 0x5b6f82)
    const panel = k.box([1.58, 0.36, 0.05], [-0.6, 0.98, -1.03], 0x3d4f61)
    panel.rotation.x = -0.35
    const knobs: THREE.Mesh[] = []
    for (let index = 0; index < 4; index++) {
      const knob = k.cyl(0.07, 0.05, [-1.15 + index * 0.37, 0.88, -0.66], [0xf2c14e, 0xe76f51, 0x2a9d8f, 0xffffff][index])
      knobs.push(knob)
      k.box([0.012, 0.012, 0.07], [-1.15 + index * 0.37, 0.91, -0.62], 0x1d232b)
    }
    for (let index = 0; index < 3; index++) k.box([0.32, 0.18, 0.005], [-1.05 + index * 0.45, 1.0, -0.985], 0x7ae582, { glow: true }).rotation.x = -0.35
    const fan = k.group([1.2, 0, 0.55])
    k.cyl(0.14, 0.03, [0, 0.015, 0], 0x3a3f45, undefined, fan)
    k.cyl(0.02, 0.85, [0, 0.43, 0], 0x3a3f45, undefined, fan)
    const head = k.group([0, 0.88, 0], fan)
    k.ring(0.17, [0, 0, 0.03], 0xdfe7ec, undefined, head).scale.z = 0.4
    const blades = k.group([0, 0, 0.03], head)
    for (let index = 0; index < 3; index++) k.box([0.06, 0.28, 0.01], [0, 0, 0], 0x8ecae6, undefined, blades).rotation.z = index * Math.PI * 2 / 3
    const metronome = k.group([-0.25, 0.86, 0.45])
    k.cone(0.09, 0.22, [0, 0.11, 0], 0x6b4f37, undefined, metronome)
    const rod = k.group([0, 0.03, 0.06], metronome)
    k.box([0.012, 0.22, 0.012], [0, 0.11, 0], 0xdfe3e8, undefined, rod)
    k.box([0.4, 0.05, 0.4], [-0.25, 0.8, 0.45], 0xe9ecef)
    k.cyl(0.03, 0.78, [-0.25, 0.39, 0.45], 0x9aa3ab)
    chair(k, -0.6, -0.25, Math.PI, 0x1d3557)
    const person = resident(k, -0.6, -0.22, Math.PI, { skin: SKIN[3], top: 0x1d3557, bottom: 0x457b9d, hair: 0x0d0d0d, style: "short", extras: ["glasses"] }, true)
    person.armL.rotation.set(-1.25, 0, 0.12)
    person.armR.rotation.set(-1.25, 0, -0.12)
    const note = bubble(k, [-0.25, 1.48, -0.1], "star", 0xf2c14e)
    return {
      feet: [-0.6, -0.22],
      animators: [
        idle(person, 1.7, 0.2),
        floatBubble(note, 0.9),
        (time) => { head.rotation.y = 0.8 * wave(time, 0.5); blades.rotation.z = time * 16 },
        (time) => { rod.rotation.z = 0.45 * wave(time, Math.PI * 1.5) },
        (time) => { knobs[1].rotation.y = 1.2 * wave(time, 0.7); person.armR.rotation.z = -0.12 + 0.08 * wave(time, 0.7) },
        (time) => { mercury.scale.y = 0.6 * (0.75 + 0.25 * wave(time, 0.3)); mercury.position.y = 0.58 + mercury.scale.y / 2 },
      ],
    }
  },

  validate(k) {
    // "Check the output": the QA line. Boxes ride the belt through the scanner.
    walls(k, 0xf2c14e, 0xf6d77d, "band", 0x22252b)
    floor(k, "concrete", 0x8f969c, 0xf2c14e)
    k.box([3.1, 0.5, 0.5], [-0.05, 0.25, -0.55], 0x3d4451)
    k.box([3.1, 0.04, 0.46], [-0.05, 0.52, -0.55], 0x1d2026)
    for (let index = 0; index < 9; index++) k.cyl(0.03, 0.46, [-1.5 + index * 0.37, 0.5, -0.55], 0x9aa3ab).rotation.x = Math.PI / 2
    const parcels = [0, 1, 2, 3].map((index) => k.box([0.26, 0.2, 0.26], [0, 0.64, -0.55], [0xc8925f, 0xb5835a, 0xd9a86c, 0xc8925f][index]))
    const arch = k.group([0.3, 0, -0.55])
    for (const side of [-1, 1]) k.box([0.08, 1.1, 0.08], [0, 0.55, side * 0.32], 0xe9ecef, undefined, arch)
    k.box([0.12, 0.12, 0.74], [0, 1.12, 0], 0xe9ecef, undefined, arch)
    const beacon = k.box([0.1, 0.05, 0.5], [0, 1.04, 0], 0x38b000, { glow: true, unique: true }, arch)
    k.box([0.4, 0.3, 0.4], [-1.4, 0.15, 0.75], 0xd62828)
    k.box([0.4, 0.3, 0.4], [1.4, 0.15, 0.75], 0x38b000)
    const person = resident(k, 0.75, 0.08, Math.PI + 0.5, { skin: SKIN[0], top: 0xff7b00, bottom: 0x2b2d42, hair: 0xf2c14e, style: "short" })
    k.blob([0.36, 0.16, 0.36], [0, 0.31, 0], 0xf2c14e, undefined, person.head)
    k.box([0.4, 0.02, 0.08], [0, 0.26, 0.16], 0xf2c14e, undefined, person.head)
    const clipboard = k.box([0.18, 0.24, 0.02], [0, -0.38, 0.08], 0xffffff, undefined, person.armL)
    clipboard.rotation.x = 1.0
    person.armL.rotation.set(-0.9, 0, 0)
    const note = bubble(k, [1.1, 1.72, 0.3], "check", 0x38b000)
    return {
      feet: [0.75, 0.08],
      animators: [
        idle(person, 0.5, 0.35),
        floatBubble(note, 0.15),
        (time) => {
          parcels.forEach((parcel, index) => { parcel.position.x = -1.45 + ((time * 0.22 + index / 4) % 1) * 2.8 })
          const scanning = parcels.some((parcel) => Math.abs(parcel.position.x - 0.3) < 0.15)
          ;(beacon.material as THREE.MeshBasicMaterial).color.setHex(scanning || !time ? 0x7cff4f : 0x1e5a12)
        },
      ],
    }
  },

  measure(k) {
    // "Measure variation": an instrument lab with a live scope trace.
    walls(k, 0xc9b6e4, 0xe0d4f0, "plain")
    floor(k, "tile", 0xf1f1f4, 0xd5d5de)
    k.box([0.14, 1.6, 0.02], [-1.55, 0.85, BACK + 0.03], 0xf2c14e)
    for (let tick = 0; tick < 16; tick++) k.box([tick % 4 ? 0.05 : 0.1, 0.008, 0.006], [-1.5 + (tick % 4 ? 0 : 0.025), 0.1 + tick * 0.1, BACK + 0.045], 0x22252b)
    const clock = k.group([1.15, 1.35, BACK + 0.03])
    k.cyl(0.22, 0.04, [0, 0, 0], 0x22252b, undefined, clock).rotation.x = Math.PI / 2
    k.cyl(0.19, 0.045, [0, 0, 0.003], 0xffffff, undefined, clock).rotation.x = Math.PI / 2
    const hand = k.group([0, 0, 0.03], clock)
    k.box([0.015, 0.16, 0.01], [0, 0.07, 0], 0xd62828, undefined, hand)
    desk(k, -0.15, -0.75, 1.9, 0xe9ecef, 0.6)
    const scope = k.group([-0.55, 0.745, -0.8])
    k.box([0.7, 0.42, 0.36], [0, 0.21, 0], 0x5b6f82, undefined, scope)
    k.box([0.44, 0.3, 0.005], [-0.08, 0.24, 0.182], 0x0b2a1d, { glow: true }, scope)
    const trace = Array.from({ length: 11 }, (_, index) => k.box([0.03, 0.03, 0.004], [-0.28 + index * 0.04, 0.24, 0.187], 0x7cff4f, { glow: true }, scope))
    for (let index = 0; index < 3; index++) k.cyl(0.025, 0.02, [0.22, 0.32 - index * 0.09, 0.19], 0xf2c14e, undefined, scope).rotation.x = Math.PI / 2
    const scale = k.group([0.45, 0.745, -0.75])
    k.box([0.06, 0.34, 0.06], [0, 0.17, 0], 0xc9a227, undefined, scale)
    const beam = k.group([0, 0.35, 0], scale)
    k.box([0.56, 0.025, 0.04], [0, 0, 0], 0xc9a227, undefined, beam)
    const pans = [-1, 1].map((side) => k.cyl(0.09, 0.02, [side * 0.26, -0.1, 0], 0xc9a227, undefined, beam))
    chair(k, -0.55, -0.25, Math.PI, 0x6d597a)
    const person = resident(k, -0.55, -0.22, Math.PI, { skin: SKIN[5], top: 0xffffff, bottom: 0x6d597a, hair: 0x1b1b1b, style: "bun", extras: ["goggles"] }, true)
    person.armL.rotation.set(-1.2, 0, 0.1)
    person.armR.rotation.set(-1.2, 0, -0.1)
    const note = bubble(k, [-0.2, 1.48, -0.1], "chart", 0x6d597a)
    return {
      feet: [-0.55, -0.22],
      animators: [
        idle(person, 2.4, 0.25),
        floatBubble(note, 0.55),
        (time) => { trace.forEach((dot, index) => { dot.position.y = 0.24 + 0.1 * Math.sin(index * 0.75 + time * 4) * (0.6 + 0.4 * Math.sin(time * 0.7)) }) },
        (time) => { hand.rotation.z = -time * 1.2 },
        (time) => { beam.rotation.z = 0.12 * wave(time, 0.9); pans.forEach((pan) => { pan.rotation.z = -beam.rotation.z }) },
      ],
    }
  },

  analysis(k) {
    // "Inspect the pattern": a gallery of charts and a beanbag to think in.
    walls(k, 0xf7f3ea, 0xece4d3, "plain")
    floor(k, "wood", 0xb98b5e, 0xa67b51)
    frame(k, [-1.0, 1.2, BACK + 0.03], 0.8, 0.6, 0x22252b, 0xffffff)
    for (let index = 0; index < 5; index++) k.box([0.09, 0.1 + index * 0.07, 0.006], [-1.25 + index * 0.12, 1.0 + (0.1 + index * 0.07) / 2, BACK + 0.05], [0xe63946, 0xf4a261, 0xe9c46a, 0x2a9d8f, 0x264653][index])
    frame(k, [0.05, 1.3, BACK + 0.03], 0.7, 0.5, 0x22252b, 0xffffff)
    let previous: [number, number] = [-0.23, 1.18]
    for (const point of [[-0.12, 1.32], [0.0, 1.25], [0.12, 1.42], [0.25, 1.36]] as [number, number][]) {
      const length = Math.hypot(point[0] - previous[0], point[1] - previous[1])
      const segment = k.box([length, 0.018, 0.006], [(point[0] + previous[0]) / 2, (point[1] + previous[1]) / 2, BACK + 0.05], 0x3a86ff)
      segment.rotation.z = Math.atan2(point[1] - previous[1], point[0] - previous[0])
      previous = point
    }
    frame(k, [1.0, 1.15, BACK + 0.03], 0.55, 0.55, 0x22252b, 0xffffff)
    k.cyl(0.18, 0.006, [1.0, 1.15, BACK + 0.05], 0xffbe0b).rotation.x = Math.PI / 2
    k.box([0.18, 0.18, 0.008], [1.09, 1.24, BACK + 0.054], 0xfb5607)
    const easel = k.group([-0.95, 0, 0.4])
    easel.rotation.y = 0.5
    for (const side of [-1, 1]) k.box([0.03, 1.15, 0.03], [side * 0.25, 0.57, 0], 0x6b4f37, undefined, easel)
    k.box([0.6, 0.48, 0.02], [0, 0.98, 0.02], 0xffffff, undefined, easel)
    const scatter = Array.from({ length: 9 }, (_, index) => k.blob([0.035, 0.035, 0.01], [-0.22 + index * 0.055, 0.82 + ((index * 37) % 9) * 0.035, 0.035], index > 5 ? 0xe63946 : 0x3a86ff, undefined, easel))
    k.blob([0.75, 0.42, 0.7], [0.45, 0.2, 0.35], 0xff006e)
    k.cyl(0.09, 0.32, [1.4, 0.16, -0.75], 0x6b4f37)
    k.blob([0.3, 0.3, 0.3], [1.4, 0.42, -0.75], 0x3f8f4f)
    const person = resident(k, 0.45, 0.32, -0.3, { skin: SKIN[4], top: 0x8338ec, bottom: 0x22252b, hair: 0xb5651d, style: "long" }, true, 0.36)
    const laptop = k.group([0, -0.36, 0.14], person.armR)
    k.box([0.26, 0.012, 0.18], [0, 0, 0], 0x9aa3ab, undefined, laptop)
    person.armL.rotation.set(-0.9, 0, 0.35)
    person.armR.rotation.set(-0.9, 0, -0.35)
    const note = bubble(k, [0.75, 1.42, 0.35], "bulb", 0xffbe0b)
    return {
      feet: [0.45, 0.32],
      animators: [
        idle(person, 1.3, 0.4),
        floatBubble(note, 0.4),
        (time) => { scatter.forEach((dot, index) => { dot.scale.setScalar(0.035 * (1 + 0.25 * Math.max(0, wave(time, 2, index)))) }) },
      ],
    }
  },

  // GrantDrift -----------------------------------------------------------------
  grant(k) {
    // "Declare authority": the notary's office. Stamp, seal, and the key board.
    walls(k, 0x1d3557, 0x264673, "panels", 0x14284a)
    k.box([3.58, 0.04, 0.02], [0.02, 1.72, BACK + 0.012], 0xc9a227)
    floor(k, "wood", 0x8a5a3b, 0x744a30)
    k.box([1.9, 0.01, 1.2], [0.1, 0.02, 0.2], 0x9b2226)
    frame(k, [-0.75, 1.25, BACK + 0.03], 0.8, 0.55, 0xc9a227, 0xfaf3dd)
    k.cyl(0.09, 0.01, [-0.55, 1.12, BACK + 0.06], 0xc9a227).rotation.x = Math.PI / 2
    for (let line = 0; line < 3; line++) k.box([0.5, 0.02, 0.005], [-0.8, 1.38 - line * 0.08, BACK + 0.05], 0x6b705c)
    k.box([0.7, 0.5, 0.03], [0.75, 1.2, BACK + 0.03], 0x6b4f37)
    const keys: THREE.Group[] = []
    for (let index = 0; index < 5; index++) {
      const key = k.group([0.5 + index * 0.12, 1.33, BACK + 0.06])
      k.ring(0.03, [0, -0.05, 0], [0xc9a227, 0xadb5bd, 0xc9a227, 0xe76f51, 0xadb5bd][index], undefined, key).scale.z = 0.05
      k.box([0.014, 0.12, 0.01], [0, -0.13, 0], 0xadb5bd, undefined, key)
      keys.push(key)
    }
    desk(k, 0.1, -0.35, 1.5, 0x5a3a26, 0.7)
    k.box([0.3, 0.02, 0.4], [-0.3, 0.755, -0.3], 0xfaf3dd)
    const stamp = k.group([0.3, 0.76, -0.3])
    k.box([0.14, 0.04, 0.1], [0, 0.02, 0], 0x9b2226, undefined, stamp)
    k.cyl(0.025, 0.09, [0, 0.085, 0], 0x6b4f37, undefined, stamp)
    k.blob([0.07, 0.07, 0.07], [0, 0.14, 0], 0x6b4f37, undefined, stamp)
    const pennant = k.group([-1.45, 0, -0.75])
    k.cyl(0.015, 1.4, [0, 0.7, 0], 0xc9a227, undefined, pennant)
    const flag = k.box([0.36, 0.24, 0.01], [0.19, 1.25, 0], 0x9b2226, undefined, pennant)
    k.ring(0.04, [0.15, 1.25, 0.01], 0xc9a227, undefined, pennant).scale.z = 0.05
    chair(k, 0.1, -0.9, 0, 0x6b1f2a)
    const person = resident(k, 0.1, -0.9, 0, { skin: SKIN[2], top: 0x22223b, bottom: 0x22223b, hair: 0x9a8c98, style: "short", extras: ["glasses"] }, true)
    person.armL.rotation.set(-1.2, 0, 0.15)
    person.armR.rotation.set(-1.4, 0, -0.25)
    const note = bubble(k, [0.5, 1.48, -0.85], "key", 0xc9a227)
    return {
      feet: [0.1, -0.9],
      animators: [
        idle(person, 0.7, 0.2),
        floatBubble(note, 0.3),
        (time) => { const press = Math.max(0, wave(time, 2.2)); stamp.position.y = 0.76 + 0.12 * press * (time ? 1 : 0); person.armR.rotation.x = -1.4 - 0.2 * press * (time ? 1 : 0) },
        (time) => { keys.forEach((key, index) => { key.rotation.z = 0.08 * wave(time, 1.4, index) }) },
        (time) => { flag.rotation.y = 0.15 * wave(time, 1.6) },
      ],
    }
  },

  change(k) {
    // "Describe the change": a dressing room. Same person, new look.
    walls(k, 0xf4b6c2, 0xf9d5dc, "stripes", 0xf7c6cf)
    floor(k, "carpet", 0xe8d5c4, 0xd8a7b1)
    const mirror = k.group([-0.45, 1.05, BACK + 0.04])
    k.box([0.8, 1.05, 0.04], [0, 0, 0], 0x22252b, undefined, mirror)
    k.box([0.68, 0.93, 0.006], [0, 0, 0.024], 0xcfe8f3, { rough: 0.1 }, mirror)
    const bulbs: THREE.Mesh[] = []
    for (let index = 0; index < 5; index++) {
      bulbs.push(k.blob([0.07, 0.07, 0.07], [-0.44, -0.4 + index * 0.2, 0.04], 0xfff3b0, { glow: true }, mirror))
      bulbs.push(k.blob([0.07, 0.07, 0.07], [0.44, -0.4 + index * 0.2, 0.04], 0xfff3b0, { glow: true }, mirror))
    }
    k.box([0.9, 0.06, 0.4], [-0.45, 0.72, -0.95], 0xffffff)
    for (const side of [-1, 1]) k.box([0.05, 0.7, 0.36], [-0.45 + side * 0.4, 0.35, -0.95], 0xffffff)
    for (let index = 0; index < 4; index++) k.cyl(0.03, 0.1 + index * 0.02, [-0.75 + index * 0.1, 0.8, -0.9], [0xe63946, 0x8338ec, 0xffbe0b, 0x06d6a0][index])
    const rack = k.group([1.05, 0, -0.55])
    for (const side of [-1, 1]) k.box([0.03, 1.4, 0.03], [side * 0.45, 0.7, 0], 0xadb5bd, undefined, rack)
    k.box([0.95, 0.025, 0.025], [0, 1.38, 0], 0xadb5bd, undefined, rack)
    const shirts = [0xe63946, 0xffbe0b, 0x3a86ff, 0x06d6a0, 0x8338ec, 0x22252b].map((color, index) => k.box([0.08, 0.5, 0.36], [-0.36 + index * 0.145, 1.1, 0], color, undefined, rack))
    const screen = k.group([1.35, 0, 0.6])
    screen.rotation.y = -0.6
    for (let index = 0; index < 3; index++) {
      const panel = k.box([0.36, 1.2, 0.03], [-0.36 + index * 0.37, 0.6, 0], 0xfff0d9, undefined, screen)
      panel.rotation.y = (index - 1) * 0.35
    }
    const person = resident(k, -0.4, -0.35, Math.PI, { skin: SKIN[0], top: 0x06d6a0, bottom: 0x2b2d42, hair: 0xd1495b, style: "long" })
    const held = k.box([0.3, 0.38, 0.03], [0, -0.42, 0.12], 0xffbe0b, undefined, person.armR)
    held.rotation.x = 0.3
    person.armR.rotation.set(-0.7, 0, -0.1)
    const note = bubble(k, [-0.05, 1.74, -0.2], "star", 0xd1495b)
    return {
      feet: [-0.4, -0.35],
      animators: [
        idle(person, 0.3, 0.2),
        floatBubble(note, 0.65),
        (time) => { person.root.rotation.y = Math.PI + 0.55 * wave(time, 0.8) },
        (time) => { shirts.forEach((shirt, index) => { shirt.rotation.y = 0.12 * wave(time, 1.3, index * 0.7) }) },
        (time) => { bulbs.forEach((bulb, index) => bulb.scale.setScalar(0.07 * (1 + 0.15 * Math.max(0, wave(time, 3, index))))) },
        (time) => { (held.material as THREE.MeshStandardMaterial).color.setHex([0xffbe0b, 0x3a86ff, 0xe63946][Math.floor(time / 2.5) % 3]) },
      ],
    }
  },

  observations(k) {
    // "Check observations": an observatory, telescope out over the open front.
    walls(k, 0x1b1f4b, 0x262a5e, "stars", 0xfff6c9)
    floor(k, "wood", 0x4a3a2e, 0x3d2f25)
    k.cyl(0.85, 0.01, [0.2, 0.02, 0.15], 0x3a4a8a)
    k.cyl(0.62, 0.012, [0.2, 0.024, 0.15], 0x24305e)
    frame(k, [-0.95, 1.2, BACK + 0.03], 0.9, 0.65, 0xc9a227, 0x0f1433)
    for (let index = 0; index < 7; index++) k.blob([0.03, 0.03, 0.01], [-1.3 + (index * 0.13), 1.05 + ((index * 53) % 7) * 0.05, BACK + 0.06], 0xfff6c9, { glow: true })
    const tripod = k.group([0.4, 0, 0.35])
    for (let index = 0; index < 3; index++) {
      const leg = k.box([0.03, 1.2, 0.03], [Math.cos(index * 2.1) * 0.2, 0.57, Math.sin(index * 2.1) * 0.2], 0x3a3f45, undefined, tripod)
      leg.rotation.set(Math.sin(index * 2.1) * 0.35, 0, -Math.cos(index * 2.1) * 0.35)
    }
    const scope = k.group([0, 1.16, 0], tripod)
    const tube = k.cyl(0.07, 0.85, [0, 0, 0.12], 0xe9ecef, undefined, scope)
    tube.rotation.x = Math.PI / 2 - 0.45
    k.cyl(0.085, 0.08, [0, 0.17, 0.48], 0x2b2f36, undefined, scope).rotation.x = Math.PI / 2 - 0.45
    const globe = k.group([1.35, 0, -0.8])
    k.cyl(0.04, 0.62, [0, 0.31, 0], 0x6b4f37, undefined, globe)
    const sphere = k.group([0, 0.78, 0], globe)
    k.blob([0.32, 0.32, 0.32], [0, 0, 0], 0x3a86ff, undefined, sphere)
    for (let index = 0; index < 3; index++) k.blob([0.12, 0.1, 0.08], [Math.cos(index * 2) * 0.12, (index - 1) * 0.07, Math.sin(index * 2) * 0.12], 0x38b000, undefined, sphere)
    k.ring(0.19, [0, 0.78, 0], 0xc9a227, undefined, globe).scale.z = 0.3
    desk(k, -1.0, -0.2, 0.8, 0x6b4f37, 0.5)
    k.box([0.3, 0.02, 0.22], [-1.05, 0.755, -0.2], 0xfaf3dd)
    lamp(k, -1.45, 0.75, 0xffe8a3, 1.1)
    const person = resident(k, 0.2, -0.12, 0.9, { skin: SKIN[3], top: 0x5e548e, bottom: 0x231942, hair: 0x101010, style: "afro" })
    person.torso.rotation.x = 0.2
    person.head.position.z = 0.08
    person.armL.rotation.set(-1.4, 0, 0.2)
    person.armR.rotation.set(-1.4, 0, -0.2)
    const note = bubble(k, [-0.15, 1.72, -0.15], "eye", 0x5e548e)
    return {
      feet: [0.2, -0.12],
      animators: [
        idle(person, 1.9, 0.1),
        floatBubble(note, 0.85),
        (time) => { sphere.rotation.y = time * 0.5 },
        (time) => { scope.rotation.y = 0.18 * wave(time, 0.3); person.root.rotation.y = 0.9 + 0.18 * wave(time, 0.3) },
      ],
    }
  },

  continuity(k) {
    // "Check continuity": a film set. Polaroids on a line, take after take.
    walls(k, 0x3d4451, 0x4a5262, "plain")
    floor(k, "concrete", 0x6c7480, 0x5a616c)
    const tapeX = k.group([0.2, 0.02, 0.4])
    for (const angle of [0.7, -0.7]) k.box([0.5, 0.004, 0.05], [0, 0, 0], 0xf2c14e, undefined, tapeX).rotation.y = angle
    k.box([3.0, 0.012, 0.012], [-0.05, 1.5, BACK + 0.06], 0xe9ecef)
    const photos: THREE.Group[] = []
    for (let index = 0; index < 7; index++) {
      const photo = k.group([-1.4 + index * 0.45, 1.5, BACK + 0.07])
      k.box([0.24, 0.28, 0.01], [0, -0.16, 0], 0xffffff, undefined, photo)
      k.box([0.2, 0.18, 0.006], [0, -0.13, 0.008], [0x3a86ff, 0xff006e, 0xffbe0b, 0x8338ec, 0x06d6a0, 0xfb5607, 0x3a86ff][index], undefined, photo)
      k.box([0.03, 0.05, 0.02], [0, 0, 0.005], 0xd4a373, undefined, photo)
      photos.push(photo)
    }
    const stand = k.group([1.35, 0, -0.55])
    for (let index = 0; index < 3; index++) k.box([0.025, 1.3, 0.025], [Math.cos(index * 2.1) * 0.12, 0.62, Math.sin(index * 2.1) * 0.12], 0x22252b, undefined, stand).rotation.set(Math.sin(index * 2.1) * 0.2, 0, -Math.cos(index * 2.1) * 0.2)
    const light = k.group([0, 1.3, 0], stand)
    light.rotation.y = -2.4
    k.box([0.34, 0.28, 0.3], [0, 0, 0], 0x22252b, undefined, light)
    k.box([0.28, 0.22, 0.01], [0, 0, 0.155], 0xfff6d5, { glow: true }, light)
    k.box([0.5, 0.6, 0.45], [-1.3, 0.3, -0.75], 0x5b6570)
    for (let index = 0; index < 3; index++) k.cyl(0.17, 0.05, [-1.3, 0.63 + index * 0.055, -0.75], 0x22252b)
    // The director's chair.
    const seat = k.group([0.1, 0, -0.35])
    for (const side of [-1, 1]) {
      const legA = k.box([0.03, 0.62, 0.03], [side * 0.24, 0.3, 0.12], 0x8d5a3b, undefined, seat)
      legA.rotation.x = 0.35
      const legB = k.box([0.03, 0.62, 0.03], [side * 0.24, 0.3, -0.12], 0x8d5a3b, undefined, seat)
      legB.rotation.x = -0.35
      k.box([0.03, 0.4, 0.03], [side * 0.24, 0.72, -0.18], 0x8d5a3b, undefined, seat)
    }
    k.box([0.5, 0.03, 0.36], [0, 0.48, 0], 0x22252b, undefined, seat)
    k.box([0.5, 0.18, 0.02], [0, 0.82, -0.18], 0x22252b, undefined, seat)
    const person = resident(k, 0.1, -0.33, 0, { skin: SKIN[1], top: 0xe76f51, bottom: 0x264653, hair: 0x22252b, style: "beanie", extras: ["beard"] }, true, 0.5)
    const clapper = k.group([0, -0.42, 0.1], person.armR)
    k.box([0.24, 0.16, 0.02], [0, 0, 0], 0x22252b, undefined, clapper)
    for (let stripe = 0; stripe < 3; stripe++) k.box([0.04, 0.16, 0.022], [-0.08 + stripe * 0.08, 0, 0], 0xffffff, undefined, clapper)
    const sticks = k.group([-0.12, 0.09, 0], clapper)
    k.box([0.24, 0.04, 0.022], [0.12, 0, 0], 0xffffff, undefined, sticks)
    person.armR.rotation.set(-1.6, 0, -0.2)
    person.armL.rotation.set(-0.9, 0, 0.3)
    const note = bubble(k, [0.5, 1.6, -0.3], "dots", 0xe76f51)
    return {
      feet: [0.1, -0.33],
      animators: [
        idle(person, 1.0, 0.3),
        floatBubble(note, 0.2),
        (time) => { sticks.rotation.z = time ? 0.5 * Math.max(0, wave(time, 1.6)) : 0.3 },
        (time) => { photos.forEach((photo, index) => { photo.rotation.z = 0.06 * wave(time, 1.1, index) }) },
      ],
    }
  },

  containment(k) {
    // "Check containment": a glowing sample, sealed in glass behind a rail.
    walls(k, 0xd8efe3, 0xe8f6ee, "band", 0x2b2f36)
    for (let index = 0; index < 10; index++) k.box([0.18, 0.12, 0.006], [-1.55 + index * 0.36, 1.02, BACK + 0.012], 0xf2c14e).rotation.z = 0.6
    floor(k, "tile", 0xdfe7ec, 0xb8c4cc)
    for (let index = 0; index < 12; index++) {
      const stripe = k.box([0.14, 0.006, 0.06], [-0.65 + index * 0.12, 0.016, 0.55], index % 2 ? 0x1c1f24 : 0xf2c14e)
      stripe.rotation.y = 0
    }
    k.box([1.4, 0.12, 0.9], [0.05, 0.06, -0.3], 0x5b6570)
    k.box([1.0, 1.0, 0.7], [0.05, 0.62, -0.3], 0xbfe9ff, { opacity: 0.28 })
    const tankEdges = [[-0.5, -0.35], [0.6, -0.35], [-0.5, 0.05], [0.6, 0.05]] as const
    for (const [ex, ez] of tankEdges) k.box([0.03, 1.0, 0.03], [ex, 0.62, ez - 0.3 + 0.15], 0x9aa3ab)
    const orb = k.blob([0.3, 0.3, 0.3], [0.05, 0.6, -0.3], 0x7cff4f, { glow: true, unique: true })
    const halo = k.ring(0.24, [0.05, 0.6, -0.3], 0x7cff4f, { glow: true })
    halo.scale.z = 0.05
    for (const ex of [-0.85, 0.95]) {
      k.box([0.04, 0.6, 0.04], [ex, 0.3, 0.45], 0xf2c14e)
    }
    k.box([1.84, 0.04, 0.04], [0.05, 0.58, 0.45], 0xf2c14e)
    k.box([1.84, 0.04, 0.04], [0.05, 0.32, 0.45], 0xf2c14e)
    k.box([0.5, 0.9, 0.35], [-1.4, 0.45, -0.7], 0x8d99ae)
    k.box([0.4, 0.2, 0.01], [-1.4, 0.95, -0.52], 0x0b2a1d, { glow: true })
    k.cyl(0.07, 0.06, [-1.4, 0.93, -0.5], 0xd62828).rotation.x = Math.PI / 2
    const beacon = k.group([1.2, 1.45, BACK + 0.12])
    k.cyl(0.06, 0.08, [0, 0, 0], 0x2b2f36, undefined, beacon)
    const lens = k.cone(0.09, 0.14, [0, 0.11, 0], 0xff7b00, { glow: true }, beacon)
    const sweep = k.box([0.36, 0.02, 0.04], [0, 0.1, 0], 0xffb347, { glow: true }, beacon)
    const person = resident(k, -0.9, 0.15, 2.0, { skin: SKIN[4], top: 0xf2c14e, bottom: 0xf2c14e, hair: 0xf2c14e, style: "hood", shoes: 0x22252b })
    person.armR.rotation.set(-1.0, 0, -0.3)
    const tablet = k.box([0.2, 0.26, 0.02], [0, -0.38, 0.08], 0x22252b, undefined, person.armR)
    tablet.rotation.x = 1.0
    const note = bubble(k, [-0.55, 1.75, 0.2], "check", 0x38b000)
    return {
      feet: [-0.9, 0.15],
      animators: [
        idle(person, 2.2, 0.25),
        floatBubble(note, 0.5),
        (time) => {
          orb.position.y = 0.6 + 0.08 * wave(time, 1.4)
          halo.position.y = orb.position.y
          halo.rotation.y = time * 0.9
          halo.rotation.x = 0.4 * wave(time, 0.7)
          ;(orb.material as THREE.MeshBasicMaterial).color.setHSL(0.29, 1, 0.55 + 0.12 * wave(time, 2))
        },
        (time) => { sweep.rotation.y = time * 4; lens.rotation.y = time * 4 },
      ],
    }
  },

  conclusion(k) {
    // "Keep the conclusion": a reading room. The finding, sealed and shelved.
    walls(k, 0x2d6a4f, 0x40916c, "wainscot", 0x6b4f37)
    floor(k, "wood", 0x7f5539, 0x6b4630)
    k.box([2.2, 0.01, 1.3], [0.2, 0.02, 0.2], 0xbc4749)
    k.box([1.9, 0.006, 1.0], [0.2, 0.026, 0.2], 0xe9c46a)
    bookcase(k, -0.95, 1.1, 1.62, 0x4a3426, [0x9b2226, 0x2d6a4f, 0xe9c46a, 0x1d3557, 0xf1faee, 0x6b4f37])
    bookcase(k, 0.3, 1.1, 1.62, 0x4a3426, [0x9b2226, 0x2d6a4f, 0xe9c46a, 0x1d3557, 0xf1faee, 0x6b4f37])
    const pedestal = k.group([1.35, 0, -0.75])
    k.box([0.32, 0.9, 0.32], [0, 0.45, 0], 0xe9ecef, undefined, pedestal)
    k.box([0.3, 0.02, 0.2], [0, 0.92, 0], 0xfaf3dd, undefined, pedestal)
    const seal = k.cyl(0.04, 0.015, [0, 0.94, 0], 0x9b2226, undefined, pedestal)
    armchair(k, 0.35, 0.5, -0.5, 0x9b2226)
    lamp(k, 1.3, 0.55, 0xffd58a, 1.3)
    k.cyl(0.14, 0.03, [-0.45, 0.48, 0.75], 0x4a3426)
    k.cyl(0.03, 0.46, [-0.45, 0.23, 0.75], 0x4a3426)
    k.cyl(0.05, 0.06, [-0.45, 0.53, 0.75], 0xffffff)
    const steam = [0, 1].map((index) => k.blob([0.05, 0.05, 0.05], [-0.45, 0.62 + index * 0.08, 0.75], 0xffffff, { opacity: 0.5 }))
    const person = resident(k, 0.34, 0.52, -0.5, { skin: SKIN[5], top: 0xe9c46a, bottom: 0x2b2d42, hair: 0x9a8c98, style: "bun", extras: ["glasses"] }, true, 0.44)
    person.armL.rotation.set(-1.2, 0, 0.3)
    person.armR.rotation.set(-1.2, 0, -0.3)
    const book = k.group([0.02, -0.4, 0.12], person.armR)
    k.box([0.22, 0.28, 0.03], [-0.1, 0, 0], 0x1d3557, undefined, book)
    const page = k.group([0, 0, 0.02], book)
    k.box([0.2, 0.26, 0.006], [0.1, 0, 0], 0xfaf3dd, undefined, page)
    book.rotation.x = 1.0
    const note = bubble(k, [0.75, 1.48, 0.45], "check", 0x2d6a4f)
    return {
      feet: [0.34, 0.52],
      animators: [
        idle(person, 0.8, 0.15),
        floatBubble(note, 0.95),
        (time) => { page.rotation.y = time ? -Math.max(0, wave(time, 0.9)) * 2.6 : 0 },
        (time) => { seal.rotation.y = time * 0.4 },
        (time) => { steam.forEach((puff, index) => { const t = (time * 0.35 + index / 2) % 1; puff.position.y = 0.6 + t * 0.3; puff.scale.setScalar(0.05 * (1 - t * 0.5)) }) },
      ],
    }
  },
}

/** The generic room, for any step without a dressed room of its own. */
function plainRoom(k: Kit): Built {
  walls(k, 0xf2f4f6, 0xf7f7f3)
  floor(k, "tile", 0xe1e7ec, 0xcfd8df)
  desk(k, 0, -0.75, 1.6, 0xa9bccb)
  monitor(k, 0, -0.85)
  chair(k, 0, -0.25, Math.PI)
  const person = resident(k, 0, -0.22, Math.PI, { skin: SKIN[0], top: 0x3a86ff, bottom: 0x2b2d42, hair: 0x3b2416, style: "short" }, true)
  person.armL.rotation.set(-1.2, 0, 0.1)
  person.armR.rotation.set(-1.2, 0, -0.1)
  return { feet: [0, -0.22], animators: [idle(person, 0, 0.2)] }
}

/**
 * Dresses one room. `room` is placed at the room's floor, front and centre;
 * the caller owns the walls and the floor slab that shows the selection.
 */
export function furnishRoom(stationId: string, room: THREE.Group, parts: RoomParts): FurnishedRoom {
  const kit = makeKit(room, parts, stationId)
  const built = (ROOMS[stationId] ?? plainRoom)(kit)
  const marker = kit.group([built.feet[0], 0.04, built.feet[1]])
  const ring = kit.ring(0.32, [0, 0, 0], 0x3d8bff, { glow: true }, marker)
  ring.rotation.x = Math.PI / 2
  ring.scale.z = 0.4
  kit.cyl(0.3, 0.004, [0, -0.01, 0], 0x9cc8ff, { opacity: 0.45 }, marker)
  marker.visible = false
  const animators = [
    ...built.animators,
    (time: number) => { if (marker.visible) marker.scale.setScalar(1 + 0.06 * Math.sin(time * 3)) },
  ]
  // Settle into the rest pose straight away, so the first frame is tidy.
  for (const animate of animators) animate(0)
  return { animators, marker }
}

/** Ids with a dressed room, for tests and for spotting a missing one. */
export const FURNISHED_ROOM_IDS = Object.keys(ROOMS)
