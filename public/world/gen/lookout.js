/** Hicks Lookout. Two planted walks open onto the turning circle and harbor. */
import { makeRng } from '../engine/state.js'
import { emitBranch, emitLeafCluster } from './foliage.js'
import { emitSurfaceTiles } from './roads.js'
import { buildHarborView, hicksTurnaround } from './shoreline.js'

const iron = '#29443e'
const stone = '#d0c7b2'
const sides = ['east', 'west', 'north', 'south']
const faces = [...sides, 'up']

function shade(set, atlas, x, z, w, d) {
  set.alpha.plane({ x, z, y: .039, w, d, color: '#243325', rect: atlas.uv('blob') })
}

function planeTree(set, atlas, x, z) {
  const rng = makeRng('hicks-plane:' + x + ':' + z)
  const height = rng.range(5, 6.6)
  const bark = atlas.uv('white')
  const b = set.opaque
  shade(set, atlas, x + .2, z, 3.3, 2.6)
  b.cylinder({ x, y: 1.48, z, r: .23, rTop: .115, h: 3, seg: 7, caps: false, color: '#615444', rect: bark })
  // Short riverward limbs and a longer inland crown. The leaves use the
  // district's wind and shadow passes, including its reduced density tier.
  const angle = rng.range(0, Math.PI)
  for (let i = 0; i < 5; i++) {
    const a = angle + i * 2.4
    const reach = i === 4 ? .2 : rng.range(1.1, 1.75)
    const tip = {
      x: x + Math.cos(a) * reach + .38,
      y: height + (i === 4 ? .38 : rng.range(-1.1, -.2)),
      z: z + Math.sin(a) * reach - .48,
    }
    emitBranch(b, atlas, { x, y: 2.21 + i * .18, z }, tip, .105)
    emitLeafCluster(atlas, {
      ...tip, r: rng.range(1.42, 1.9), sy: .88,
      color: rng.pick(['#5e874e', '#799647', '#99a84f', '#47765a']), seed: 'hicks',
    })
  }
  return { type: 'circle', tag: 'street-tree', x, z, r: .25, height: height + 1.8 }
}

function lamp(set, atlas, x, z) {
  const body = (y, h, r, rTop, color, builder = set.opaque) => builder.cylinder({
    x, y, z, h, r, rTop, color, seg: 6, caps: false, emissive: builder === set.emissive,
  })
  shade(set, atlas, x, z, 1.1, .9)
  body(.24, .5, .18, .135, iron)
  body(.54, .1, .135, .073, '#b28c54')
  body(1.80, 2.42, .073, .052, iron)
  body(3.08, .14, .052, .21, iron)
  body(3.39, .48, .21, .29, '#ffdfa0', set.emissive)
  set.opaque.cone({ x, y: 3.75, z, r: .29, h: .24, seg: 6, color: iron })
  atlas.lightSources?.push({ x, y: 3.25, z, color: '#ffdc9a', type: 'street', power: 50, distance: 10 })
  return { type: 'circle', tag: 'streetlight-lookout', x, z, r: .19, height: 3.87 }
}

/** Slatted timber on green iron legs, with a low stone planter at one end. */
function seating(set, atlas, colliders, x, z, ry, end) {
  const c = Math.cos(ry), s = Math.sin(ry)
  const point = (u, v) => ({ x: x + u * c - v * s, z: z + u * s + v * c })
  const timber = ['#a76a43', '#c18a58', '#b67846']
  const box = (u, y, v, w, h, d, color, visible) => set.opaque.box({ ...point(u, v), y, w, h, d, ry, color, faces: visible })
  for (let i = 0; i < 3; i++) {
    box(0, .48, (i - 1) * .18, 2.26, .065, .161, timber[i])
    box(0, .6 + i * .15, -.248 - i * .025, 2.26, .128, .065, timber[2 - i])
  }
  for (const side of [-1, 1]) {
    const u = side * .9
    // Leg bases sit below the pavers. Both armrest post caps are inside timber or iron.
    box(u, .218, 0, .09, .46, .39, iron, faces)
    box(u, .659, -.305, .07, .53, .1, iron)
    box(u, .578, .156, .07, .132, .07, iron, sides)
    box(u, .67, -.034, .07, .062, .49, iron)
  }
  set.alpha.plane({ x, y: .039, z, ry, w: 3.3, d: 1.43, color: '#292722', rect: atlas.uv('blob') })
  colliders.push({ type: 'box', tag: 'bench', x, z, hx: 1.13, hz: .375, height: .97, ry })

  const u = end * 1.83, planter = point(u, 0)
  shade(set, atlas, planter.x, planter.z, 1.85, 1.85)
  set.opaque.box({ ...planter, y: .27, ry, w: 1.05, h: .56, d: .85, color: '#a89b85', faces })
  box(u, .58, 0, 1.12, .06, .92, stone)
  set.opaque.plane({ ...planter, y: .614, ry, w: .98, d: .78, color: '#46382d' })
  // Tufts of fountain grass and copper seed heads.
  const rng = makeRng('oats:' + x + ':' + z)
  for (let i = 0; i < 14; i++) {
    const a = rng.range(-.39, .39), v = rng.range(-.26, .26)
    const tip = a * 1.14 + .045, h = rng.range(.82, 1.16)
    const blade = [
      { ...point(u + a - .06, v), y: .61 }, { ...point(u + a + .06, v), y: .61 },
      { ...point(u + tip + .012, v * 1.4), y: h }, { ...point(u + tip - .012, v * 1.4), y: h },
    ]
    const color = rng.pick(['#547544', '#8a9c48', '#d69448', '#b2ab5c'])
    set.detail.quad(blade, color)
    set.detail.quad(blade.reverse(), color)
  }
  colliders.push({ ...planter, type: 'box', tag: 'planter', hx: .56, hz: .46, height: .65, ry })
}

export function buildLookout(set, atlas, world, district, graph, existing = []) {
  if (district.id !== 'bowl') return []
  const stop = hicksTurnaround(world)
  if (!stop) return []
  const end = graph.nodes.get(stop.x + '|' + stop.startZ)
  if (end?.edges.length !== 1 || end.edges[0].horizontal) return []
  const curb = graph.halfWidthAt(end.edges[0].lanes) + graph.sidewalkWidth
  const colliders = []
  buildHarborView(set, world, stop)
  // Some lot seeds place a building on the outer lawn. Preserve its
  // footprint and room around the facade, including the tree crowns.
  const clear = (x, z, hx, hz) => !existing.some(c => {
    if (c.type === 'ramp') return false
    const cos = Math.abs(Math.cos(c.ry || 0)), sin = Math.abs(Math.sin(c.ry || 0))
    const dx = c.r || c.hx * cos + c.hz * sin, dz = c.r || c.hz * cos + c.hx * sin
    return Math.abs(c.x - x) < hx + dx && Math.abs(c.z - z) < hz + dz
  })
  for (const side of [-1, 1]) {
    const at = offset => stop.x + side * offset
    const z = stop.z
    const rect = (a, b, from, to, tile, color = '#ffffff') => {
      const x = at((a + b) / 2), mid = z + (from + to) / 2
      if (tile === 'grass' && !clear(x, mid, (b - a) / 2, (to - from) / 2)) return
      emitSurfaceTiles(set.opaque, { x, y: .023, z: mid, w: b - a, d: to - from, rect: atlas.uv(tile), color }, 9)
    }
    // A through path connects the crossings and reaches the seawall.
    // Split the lawns at each crossing, leaving a continuous step-free route.
    rect(18.5, 23.5, -82, 13, 'sidewalk')
    for (const [from, to] of [[-82, -63], [-60, -42], [-39, -21], [-17, 7]]) {
      if (to < 0) rect(curb, 18.5, from, to, 'grass')
      rect(23.5, 47, from, to, 'grass', '#ece6d1')
    }
    for (const [from, to] of [[-63, -60], [-42, -39], [-21, -17]]) {
      rect(curb, 18.5, from, to, 'sidewalk')
      rect(23.5, 47, from, to, 'sidewalk')
    }
    rect(23.5, 47, 7, 13, 'sidewalk')
    for (const [offset, along] of [[13, -78], [15, -68], [13, -54], [14, -45], [13, -32], [15, -24], [29, -36], [33, -9]]) {
      const x = at(offset), depth = z + along + side * .85
      if (clear(x, depth, 3.7, 3.7)) colliders.push(planeTree(set, atlas, x, depth))
    }
    for (const along of [-65, -35, -12]) {
      const x = at(along === -12 ? 24.4 : 17.7)
      if (clear(x, z + along, .55, .55)) colliders.push(lamp(set, atlas, x, z + along))
    }
    // The two west benches frame the school wall without occupying its
    // painting area. Seats on the seaward path face the skyline.
    for (const along of [-15, 3]) {
      const x = at(22.7)
      if (clear(x, z + along, .6, 2.5)) seating(set, atlas, colliders, x, z + along, side * Math.PI / 2, -side * Math.sign(along))
    }
    if (clear(at(29), z + 12, 2.5, .6)) seating(set, atlas, colliders, at(29), z + 12, 0, side)
  }
  return colliders
}
