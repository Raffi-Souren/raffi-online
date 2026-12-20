import { riverLanding } from '../game/landing-core.js'
import { ROAD_Y, SIDEWALK_Y, emitLaneDash, emitPavement, emitSurfaceTiles } from './roads.js'

/** The city base used to continue twenty metres beyond the promenade. */
export function promenadeInlet(world) {
  const walk = world.landmarks?.find(l => l.type === 'promenade')?.keepout
  const minZ = world.bounds?.minZ
  if (!walk || !(minZ < walk.minZ)) return null
  const { minX, maxX, minZ: maxZ } = walk
  // Cover both open ends behind the rail. Extending past the north limit
  // pushes a player saved on the old strip back to the nearest dry edge.
  const barrier = {
    type: 'box', tag: 'seawall', height: .55, x: (minX + maxX) / 2, z: minZ,
    hx: (maxX - minX) / 2, hz: maxZ - minZ + .6,
  }
  return { minX, maxX, minZ, maxZ, barrier }
}

const sides = ['east', 'west', 'north', 'south']
const capped = [...sides, 'up']

/** Public parking spur off Hicks. Keep the traffic graph's last turn intact. */
export function hicksTurnaround(world) {
  const grid = world.roadGraph?.arterials
  if (!grid || !world.bounds) return null
  return { x: grid.xs[0], startZ: grid.zs.at(-1), z: world.bounds.maxZ - 27, radius: 17 }
}

/** Low stone flood wall. Each stretch fits one opaque cell's spill limit.
 * Trace clockwise so local +Z always faces the street. At the outer edge,
 * carry the sloping masonry out from the existing 6 m movement limit. */
function quay(b, atlas, world, colliders, x1, z1, x2, z2, {
  apron = 20, inset = false, trimStart = 0, trimEnd = 0,
} = {}) {
  const length = Math.hypot(x2 - x1, z2 - z1)
  const count = Math.ceil(length / 44)
  const dx = (x2 - x1) / length, dz = (z2 - z1) / length
  const point = (along, inward, y) => ({ x: x1 + along * dx - inward * dz, z: z1 + along * dz + inward * dx, y })
  const ry = Math.atan2(dz, dx)
  const setback = inset ? 0 : 6
  const width = setback + .48
  const top = inset ? .58 : .64
  // The adjoining walk owns the corner square. Miter the two exposed
  // courses there so the sloping masonry and cap don't fight for depth.
  const { minX, minZ, maxX, maxZ } = world.bounds
  const corner = (x, z) => (x === minX || x === maxX) && (z === minZ || z === maxZ)
  const start = corner(x1, z1), end = corner(x2, z2)
  if (apron > width) {
    emitSurfaceTiles(b, {
      ...point((length + trimStart - trimEnd) / 2, (apron + width) / 2, -.01),
      ry, w: length - trimStart - trimEnd, d: apron - width,
      color: '#c3beb2', rect: atlas.uv('sidewalk'),
    }, 28)
  }
  if (!inset) {
    colliders.push({
      type: 'box', tag: 'seawall', height: top, ...point(length / 2, width / 2, 0),
      hx: length / 2, hz: width / 2, ry,
    })
  }
  for (let i = 0; i < count; i++) {
    const a = length * i / count, c = length * (i + 1) / count
    const left = (inward, y) => point(i === 0 && start ? inward : a, inward, y)
    const right = (inward, y) => point(i === count - 1 && end ? length - inward : c, inward, y)
    const span = (inner, y1, outer, y2, color, rect) => b.quad([
      left(inner, y1), right(inner, y1), right(outer, y2), left(outer, y2),
    ], color, rect)
    span(width, -.05, width, top, '#585c59')
    span(width, top, setback, top, i % 2 ? '#c3bdac' : '#d1c9b8')
    // Lean the exposed face slightly inland. A vertical face at z=420
    // would put a separate draw in every offshore 70 m cell.
    if (setback) span(setback, top, .08, .06, '#8d9390', atlas.uv('cobble'))
    span(setback ? .08 : 0, setback ? .06 : top, 0, world.seaLevel - .2, '#47534e')
  }
}

/** Pair of black arrows on a reflector board. Faces approaching drivers. */
function chevron(b, colliders, x, z, direction, base = 0) {
  const y = base + 1.55
  b.box({ x, z, y: base + .49, w: .16, h: .98, d: .18, color: '#44494b', faces: sides })
  b.box({ x, z, y, w: 2.8, h: 1.2, d: .16, color: '#414643', topColor: '#a2a49c' })
  b.billboard({ x, z: z - .095, y, w: 2.68, h: 1.09, ry: Math.PI, color: '#ffbd2e' })
  for (const offset of [-.55, .55]) {
    const side = direction || Math.sign(offset)
    for (const end of [-1, 1]) {
      const point = (u, v) => ({ x: x + offset + side * u, y: y + end * v, z: z - .115 })
      const stripe = [point(.49, 0), point(.05, 0), point(-.49, .545), point(-.05, .545)]
      b.quad(side === end ? stripe : stripe.reverse(), '#242824')
    }
  }
  // The entire board is low enough to catch a pedestrian or a car roof.
  colliders.push({ type: 'box', tag: 'chevron', x, z, hx: 1.4, hz: .1, height: base + 2.15 })
}

/** Southbound avenues meet Prospect at a T or an elbow. Restore the walk
 * opposite each approach where the junction generator trims both sides. */
function prospectTurns(b, atlas, world, district, graph, colliders) {
  const { x: hicks, startZ: z } = hicksTurnaround(world)
  for (const x of world.roadGraph.arterials.xs) {
    if (x === hicks || x < district.bounds.minX || x > district.bounds.maxX) continue
    const node = graph.nodes.get(x + '|' + z)
    const turns = node?.edges.filter(e => e.horizontal)
    if (!turns?.length || node.edges.every(e => e.horizontal)) continue
    const hw = graph.halfWidthAt(turns[0].lanes)
    const sw = graph.sidewalkWidth
    const walk = { x, z: z + hw + sw / 2, w: 2 * (hw + .2), d: sw }
    emitPavement(b, colliders, { ...walk, y: SIDEWALK_Y, rect: atlas.uv('sidewalk') }, 12)
    b.box({ ...walk, y: SIDEWALK_Y / 2, h: SIDEWALK_Y, color: '#b4b0a4', faces: sides })
    const direction = turns.length === 1 ? Math.sign(turns[0].ax + turns[0].bx - 2 * x) : 0
    chevron(b, colliders, x, walk.z, direction, SIDEWALK_Y)
  }
}

function rimPost(stop, side, offset) {
  return {
    x: stop.x + side * offset,
    z: stop.z + Math.sqrt((stop.radius + .7) ** 2 - offset ** 2),
  }
}

/** One survey point for the boat, its lights and the reflection shader. */
export function harborTug(world, stop = hicksTurnaround(world)) {
  if (!stop) return null
  const x = stop.x + 27, z = world.bounds.maxZ + 40, sea = world.seaLevel
  return { x, sea, z, windowX: x + 2.84, windowHeight: 7.05, mastX: x + .7, mastHeight: 11.675 }
}

/** Layer the far rail, decks, shaded end walls and painted broadside in
 * order from the shore. Everything stays in the two-sided decal batch. */
function workTug(b, { x, sea, z, windowX, windowHeight, mastX, mastHeight }) {
  const ink = '#172b36', rust = '#b94628', cream = '#ffdda0', glass = '#143943'
  const point = (u, h, depth = 0) => ({ x: x + u, y: sea + h, z: z + depth })
  const panel = (color, a, c, d, e) => b.quad([point(...e), point(...d), point(...c), point(...a)], color)
  const stripe = (left, right, bottom, top, color) => {
    panel(color, [left, bottom], [right, bottom], [right, top], [left, top])
  }
  // A dark waterline and two broken glints tie the hull to the river.
  b.plane({ x, y: sea + .025, z, w: 18, d: 3.4, color: '#304651' })
  for (const side of [-1, 1]) {
    b.plane({ x: x + side * 8, y: sea + .03, z: z - 1.3, w: 5, d: .32, color: '#dbc49b' })
  }
  // Taper the ends in plan. The shaded transom and sunlit prow show
  // different profiles from the turnaround and from the ferry landing.
  const extrude = (a, c, depth, color) => panel(color, a, c, [...c, depth], [...a, depth])
  for (const side of [-1, 1]) {
    const bow = side > 0
    const end = bow ? [11.3, 3.78] : [-10.8, 2.78]
    const base = bow ? [8.7, 0] : [-9, 0]
    const tip = [end[0] + side * (bow ? 3 : .8), end[1] + .2, 2.6]
    panel(bow ? '#375255' : '#162d39', base, end, tip, [base[0] + side, 0, 2.6])
    panel(ink, end, tip, [end[0], end[1], 5.2], [side * 7, 3, 2.6])
    const rail = side * 8.4, y = 3.13 + .045 * rail
    for (const u of [rail - 1, rail, rail + 1]) stripe(u - .06, u + .06, y - .4, y + .85, ink)
    stripe(rail - 1.1, rail + 1.1, y + .7, y + .85, cream)
    const wall = bow ? 6.4 : -4
    extrude([wall, 2], [wall, 4.8], 4.6, '#80332a')
    extrude([bow ? 5 : -1, 5], [bow ? 5.5 : -1.5, 7.94], 3.4, '#c48458')
    const edge = bow ? 5.85 : -1.85
    extrude([edge, 7.93], [edge, 8.35], 3.8, ink)
  }
  extrude([-10.8, 2.78], [11.3, 3.78], 5.2, '#4a4140')
  extrude([-4.3, 5.03], [6.6, 5.03], 4.6, '#ab7352')
  extrude([-1.85, 8.35], [5.85, 8.35], 3.8, '#50646b')
  // Raked stack, signal band and black cap.
  panel(rust, [-5, 2], [-2.6, 2], [-3.7, 7.8], [-5.8, 7.8])
  panel(cream, [-5.65, 6.5], [-3.44, 6.5], [-3.55, 7.1], [-5.75, 7.1])
  stripe(-6, -3.4, 7.55, 8.15, ink)
  // Wheelhouse over the deckhouse, with eyebrows above the outsloping glass.
  stripe(-4, 6.4, 2, 4.8, '#b7492f')
  stripe(-4.3, 6.6, 4.63, 5.03, cream)
  for (let i = 0; i < 5; i++) stripe(-3 + i * 1.85, -2 + i * 1.85, 3.2, 4, glass)
  stripe(-1, 5, 5, 6.1, '#e69b46')
  panel(cream, [-1, 6.1], [5, 6.1], [5.5, 7.94], [-1.5, 7.94])
  for (let i = 0; i < 4; i++) {
    const a = -.8 + i * 1.48
    panel(i === 2 ? '#ffb64a' : glass, [a, 6.35], [a + 1.22, 6.35], [a + 1.49, 7.76], [a - .04, 7.76])
  }
  const pane = windowX - x, mast = mastX - x
  stripe(pane - .48, pane + .48, windowHeight - .5, windowHeight + .33, '#fff3b7')
  stripe(pane - .48, pane + .48, windowHeight + .06, windowHeight + .15, '#da873b')
  stripe(-1.85, 5.85, 7.93, 8.35, ink)
  stripe(.55, .85, 8.35, 11.55, ink)
  stripe(-.6, 2, 9.85, 10.12, ink)
  stripe(mast - .28, mast + .28, mastHeight - .275, mastHeight + .275, '#ffe6ad')
  // Rising sheer at the bow, waterline paint and rubber rubbing strake.
  panel(rust, [-9, -.05], [8.7, -.05], [11, 3.55], [-10.5, 2.55])
  panel('#21424b', [-9.45, .65], [9.18, .65], [10.85, 3.4], [-10.32, 2.4])
  panel(cream, [-10.4, 2.13], [10.9, 3.1], [11, 3.34], [-10.44, 2.37])
  panel(ink, [-10.7, 2.35], [11.16, 3.35], [11.3, 3.78], [-10.8, 2.78])
  for (const u of [-7, -1, 5.8]) {
    const h = 1.64 + u * .045
    stripe(u - .1, u + .1, h, h + 1.71, ink)
    const tire = (i, r) => [u + r * Math.cos(i * Math.PI / 4), h + r * Math.sin(i * Math.PI / 4)]
    for (let i = 0; i < 8; i++) {
      panel(i === 1 || i === 2 ? '#434b46' : '#101d24', tire(i, 1), tire(i + 1, 1), tire(i + 1, .47), tire(i, .47))
    }
  }
}

/** Two wind-stretched signal pennants flank the amber boards. Their masts
 * sit inside the existing outer bollards, clear of both driving lines. */
export function buildHarborView(set, world, stop) {
  workTug(set.alpha, harborTug(world, stop))
  for (const side of [-1, 1]) {
    const post = rimPost(stop, side, 13.5)
    set.opaque.cylinder({ ...post, y: 2.49, r: .096, rTop: .067, h: 3.1, seg: 3, caps: false, color: '#37413c' })
    const edge = (t, s) => ({
      x: post.x - 1.84 * t, z: post.z + 2.26 * t + .2 * Math.sin(t * 6),
      y: 3.35 - .23 * t + s * .6 * (1 - .92 * t),
    })
    for (const [a, c, color] of [[0, .23, '#c6412f'], [.23, .43, '#ffedc9'], [.43, 1, '#c6412f']]) {
      set.alpha.quad([edge(a, -1), edge(c, -1), edge(c, 1), edge(a, 1)], color)
    }
  }
}

function buildTurnaround(b, atlas, world, graph, colliders) {
  const stop = hicksTurnaround(world)
  if (!stop) return
  const { x, z, radius, startZ } = stop
  const end = graph.nodes.get(x + '|' + startZ)
  if (end?.edges.length !== 1 || end.edges[0].horizontal) return
  const hw = graph.halfWidthAt(end.edges[0].lanes)
  const sw = graph.sidewalkWidth
  const road = atlas.uv('road')
  const join = z - Math.sqrt(radius * radius - hw * hw)
  const length = join - startZ
  emitSurfaceTiles(b, { x, z: startZ + length / 2, w: 2 * hw, d: length, y: ROAD_Y, rect: road })
  for (let s = 6; s < length - 3; s += 9) {
    emitLaneDash(b, atlas, x, startZ + s)
  }
  for (const side of [-1, 1]) {
    const walk = { x: x + side * (hw + sw / 2), z: startZ + length / 2, w: sw, d: length }
    emitPavement(b, colliders, { ...walk, y: SIDEWALK_Y, rect: atlas.uv('sidewalk') }, 12)
    for (const dz of [.25, .75]) {
      b.box({
        ...walk, z: startZ + length * dz, d: length / 2, y: SIDEWALK_Y / 2, h: SIDEWALK_Y,
        color: '#b4b0a4', faces: dz === .25 ? ['east', 'west'] : ['east', 'west', 'south'],
      })
    }
    chevron(b, colliders, x + side * 4.1, z + radius + 1.3, side)
    for (const offset of [8.5, 13.5]) {
      const post = rimPost(stop, side, offset)
      b.box({ ...post, y: .47, w: .38, h: .94, d: .38, color: '#373d3a', topColor: '#ffbe44', faces: capped })
      b.billboard({ ...post, z: post.z - .2, y: .72, w: .38, h: .15, ry: Math.PI, color: '#ffbe44' })
      colliders.push({ ...post, type: 'circle', tag: 'bollard', r: .22, height: .94 })
    }
  }

  // Chords share the exact end of the straight, leaving no asphalt seam.
  // Keep the centre open for a full turn. The border is flush painted stone.
  const start = Math.asin(hw / radius), finish = Math.PI - .08
  const slice = (angle, r) => [-1, 1].map(side => ({
    x: x + side * r * Math.sin(angle), y: ROAD_Y, z: z - r * Math.cos(angle),
  }))
  let near = slice(start, radius), outer = slice(start, radius + .48)
  for (let i = 1; i <= 16; i++) {
    const angle = start + i / 16 * (finish - start)
    const far = slice(angle, radius), rim = slice(angle, radius + .48)
    b.quad([far[0], far[1], near[1], near[0]], '#ffffff', road)
    const paint = i % 2 ? '#f2e5bc' : '#a85638'
    b.quad([rim[0], far[0], near[0], outer[0]], paint)
    b.quad([far[1], rim[1], outer[1], near[1]], paint)
    near = far
    outer = rim
  }
  b.quad([outer[0], outer[1], near[1], near[0]], '#f2e5bc')
}

export function buildWaterfront(b, atlas, world, district, graph) {
  const colliders = []
  if (!world.bounds || !world.harbor) return colliders
  const { minX: west, maxX: east, minZ: north, maxZ: south } = world.bounds
  const basin = world.harbor.find(h => h.id === 'north-east-basin')
  const inlet = world.harbor.find(h => h.id === 'heights-inlet')
  const walk = promenadeInlet(world)
  if (!basin || !inlet || !walk) return colliders
  const edge = (...args) => quay(b, atlas, world, colliders, ...args)
  const harbor = h => colliders.push({
    type: 'box', tag: 'seawall', height: .58, x: (h.minX + h.maxX) / 2, z: (h.minZ + h.maxZ) / 2,
    hx: (h.maxX - h.minX) / 2 + .48, hz: (h.maxZ - h.minZ) / 2 + .48,
  })
  switch (district.id) {
    case 'heights':
      edge(west, north, walk.minX, north, { apron: 0 })
      edge(west, inlet.minZ, west, north)
      edge(inlet.maxX, inlet.minZ, west, inlet.minZ, { inset: true, apron: 0 })
      edge(inlet.maxX, inlet.maxZ, inlet.maxX, inlet.minZ, { inset: true, apron: 0 })
      edge(west, inlet.maxZ, inlet.maxX, inlet.maxZ, { inset: true, apron: 0 })
      harbor(inlet)
      break
    case 'downtown':
      edge(walk.maxX, north, basin.minX, north, { trimEnd: 20 })
      edge(basin.minX, north, basin.minX, basin.maxZ, { inset: true })
      harbor(basin)
      break
    case 'yards':
      edge(basin.minX, basin.maxZ, east, basin.maxZ, { inset: true, apron: 30, trimEnd: 20 })
      edge(east, basin.maxZ, east, south)
      edge(east, south, district.bounds.minX, south, { trimStart: 20 })
      break
    case 'strip':
      edge(basin.minX, south, walk.maxX, south)
      break
    case 'bowl':
      edge(walk.maxX, south, west, south, { trimEnd: 20 })
      edge(west, south, west, inlet.maxZ)
      buildTurnaround(b, atlas, world, graph, colliders)
      break
  }
  if (district.bounds.maxZ === south - 20) prospectTurns(b, atlas, world, district, graph, colliders)
  return colliders
}

/** A fixed timber jetty, exposed at low tide. All faces join the Heights mesh. */
export function buildShoreline(b, world) {
  const inlet = promenadeInlet(world)
  if (!inlet) return
  const { minX, maxX, minZ, maxZ: edge } = inlet
  const bottom = world.seaLevel - .2
  b.box({
    x: (minX + maxX) / 2, y: (bottom + .3) / 2, z: edge + .1,
    w: maxX - minX, h: .3 - bottom, d: .2, color: '#4a5251', faces: ['north'],
  })
  for (const x of [minX + .16, maxX - .16]) {
    b.box({
      x, y: (bottom + .55) / 2, z: (minZ + edge) / 2, w: .32, h: .55 - bottom, d: edge - minZ,
      color: '#616863', topColor: '#a8a294', faces: capped,
    })
  }

  const stop = riverLanding(world)
  if (!stop) return
  // Set the deck beside the sign so the lettering won't hide it on approach.
  const x = stop.x - 2.2, length = 7.2, width = 3.8
  b.box({
    x, y: .08, z: edge - length / 2, w: width, h: .36, d: length,
    color: '#524236', faces: ['east', 'west', 'north', 'up', 'down'],
  })
  const planks = ['#bc956c', '#ceaa80', '#af9170', '#c4a783', '#b59a7e']
  for (let i = 0; i < 18; i++) {
    b.plane({ x, y: .3, z: edge - (i + .5) * .4, w: width, d: .38, color: planks[i % planks.length] })
  }
  for (const side of [-1, 1]) {
    b.box({
      x: stop.x + side * 1.63, y: .51, z: edge + .6, w: .38, h: .42, d: .38,
      color: '#566565', topColor: '#91a09a', faces: capped,
    })
    const post = x + side * (width / 2 - .07)
    const near = edge - .6, far = edge - length + .4
    for (const z of [near, far]) {
      const timber = (low, high, color, faces) => b.box({
        x: post, y: (low + high) / 2, z, w: .34, h: high - low, d: .34, color, faces,
      })
      const tide = world.seaLevel + .58
      timber(bottom, tide, '#344741', sides)
      timber(tide, 1.25, '#79573e', sides)
      timber(1.25, 1.47, '#f5dab0', capped)
    }
    // A sagging line between the whitewashed heads, seen from above.
    const rope = (t, offset) => ({
      x: post + offset, y: 1.16 - 1.8 * t * (1 - t), z: near + (far - near) * t,
    })
    for (let i = 0; i < 4; i++) {
      const a = i / 4, c = (i + 1) / 4
      b.quad([rope(a, -.045), rope(a, .045), rope(c, .045), rope(c, -.045)], '#f1be77')
    }
  }
}
