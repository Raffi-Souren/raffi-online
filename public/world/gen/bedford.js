/**
 * The two sides of B-Side. The tables go in the district's existing meshes.
 * Small things like domino pips share the distance cull for facade trim.
 * The lights use the same grid and nearest-light pool as the shops.
 */
const PAVING = 0.222
const YARD = 0.005

function fixture(atlas, point, power, distance, color) {
  atlas.lightSources?.push({ ...point, color, power, distance, type: 'shop' })
}

/** The other side of the green door in b-side.js. Offsets face the yard. */
export function yardDoor(set, atlas, point, front, yaw) {
  const ry = yaw + Math.PI
  const at = (x, y, z) => point(-3 - x, YARD + y, -front - z)
  const rect = atlas.uv('white')
  const box = (x, y, z, w, h, d, color) => set.opaque.box({ ...at(x, y, z), w, h, d, ry, rect, color })
  const green = '#305647'
  box(0, 1.1, .04, 1.2, 2.2, .08, green)
  for (const side of [-1, 1]) box(side * .65, 1.1, .08, .1, 2.2, .16, '#baa27a')
  box(0, .034, .12, 1.5, .068, .26, '#a59681')
  box(0, .59, .086, .87, .76, .026, '#284439')
  box(-.46, 1, .108, .09, .3, .056, '#d8a84e')
  box(-.35, 1, .16, .27, .045, .055, '#f2cf82')
  set.emissive.billboard({ ...at(0, 1.62, .092), w: .72, h: .62, ry, rect, color: '#edbb73', emissive: true })
  box(0, 1.62, .102, .76, .036, .035, green)
  box(0, 1.62, .102, .036, .66, .035, green)

  // A two-line lightbox cut from the shop's atlas tile. Its lip lights the handle.
  const sign = atlas.uv('sign-records')
  const inset = (sign.v1 - sign.v0) * .27
  box(0, 2.62, .11, 1.74, .84, .22, '#253931')
  set.emissive.billboard({ ...at(0, 2.62, .225), w: 1.62, h: .74, ry, emissive: true,
    rect: { ...sign, v0: sign.v0 + inset, v1: sign.v1 - inset } })
  set.emissive.box({ ...at(0, 2.2, .15), w: 1.2, h: .038, d: .17, ry, rect, color: '#ffda88', emissive: true })
  fixture(atlas, at(0, 2.14, .48), 12, 5, '#ffca84')
}

/** A warm night window behind the glass. Use short neon tubes for the 24H
 * so the hours stay readable with the phone's small material atlas. */
export function deliWindow(set, atlas, point, front, yaw, doorX, overhangs) {
  const white = atlas.uv('white')
  const small = set.detail || set.opaque
  const light = point(0, 2.54, front + .88)
  set.emissive.box({ ...light, w: 5.7, h: .038, d: .08, ry: yaw, rect: white, color: '#ffe2a1', emissive: true })
  fixture(atlas, light, 44, 9, '#ffca84')
  // The walking camera stops below it, as it does at the record store.
  overhangs.push({ type: 'box', tag: 'shop-light', ...light, y: 2.52, hx: 2.85, hz: .04, ry: yaw, height: .04 })

  // Right half of the display, clear of its centre mullion and transom.
  // Each straight run in the five-high lettering is a single quad.
  const letters = [
    [[0,0,3,1], [2,1,1,1], [0,2,3,1], [0,3,1,1], [0,4,3,1]],
    [[0,0,1,3], [1,2,1,1], [2,0,1,5]],
    [[0,0,1,5], [1,2,1,1], [2,0,1,5]],
  ]
  const center = -.01
  const glass = front - .21
  small.billboard({ ...point(center, 2.04, glass - .012), ry: yaw, w: 1.05, h: .58, rect: white, color: '#163437' })
  letters.forEach((letter, i) => {
    for (const [x, y, w, h] of letter) {
      const cell = point(center + (i - 1) * .324 + (x + w / 2 - 1.5) * .081, 2.04 + (2.5 - y - h / 2) * .081, glass)
      set.emissive.billboard({ ...cell, ry: yaw, w: w * .081, h: h * .081, rect: white, color: i === 2 ? '#6de3ca' : '#ff8f53', emissive: true })
    }
  })
  // The paper cups are on the counter, on the customer's side of the shelves.
  for (const x of [-2, -1.79]) {
    small.cylinder({ ...point(x, 1.27, front - .49), h: .14, r: .048, rTop: .066, seg: 6, caps: false, color: '#336f99', rect: white })
    small.cylinder({ ...point(x, 1.35, front - .49), h: .025, r: .069, seg: 6, color: '#f8e7c3', rect: white })
  }
  const mat = { ...point(doorX, PAVING + .007, front + .57), w: 1.5, d: .84, ry: yaw, color: '#2e3931', rect: white }
  small.plane(mat)
  for (let i = -3; i <= 3; i++) small.plane({ ...mat, ...point(doorX, PAVING + .011, front + .57 + .09 * i), w: 1.34, d: .024, color: '#5f695a' })
}

/** The origin of the small props is the tabletop. */
function table(set, atlas, at, ground, width, depth, color) {
  const rect = atlas.uv('white')
  const small = set.detail || set.opaque
  const { x, z } = at
  const top = ground + .78
  const point = (u, y, v) => ({ x: x + u, y: top + y, z: z + v })
  const sides = ['south', 'north', 'east', 'west']
  const standing = [...sides, 'up']
  const box = (u, y, v, w, h, d, tint) => small.box({ ...point(u, y, v), w, h, d, color: tint, rect,
    faces: Math.abs(y - h / 2) < .001 ? standing : undefined })
  const print = (u, y, v, w, d, tint, ry = 0) => small.plane({ ...point(u, y, v), w, d, color: tint, ry, rect })
  const round = (u, y, v, r, h, tint, seg = 8, caps = true) => small.cylinder({ ...point(u, y, v), r, h, seg, caps, color: tint, rect })
  set.opaque.box({ ...point(0, -.04, 0), w: width, h: .08, d: depth, color: '#674636', topColor: color, rect })
  set.alpha.plane({ x, y: ground + .023, z, w: width + .66, d: depth + .56, rect: atlas.uv('blob'), color: '#000000' })
  for (const side of [-1, 1]) {
    const u = side * (width / 2 - .09)
    for (const end of [-1, 1]) set.opaque.box({ ...point(u, -.43, end * (depth / 2 - .09)), w: .057, h: .7, d: .057, color: '#51443a', rect, faces: sides })
    box(u, -.55, 0, .06, .05, depth - .17, '#725139')
  }
  return { point, box, print, round }
}

function dominoTable(set, atlas, at) {
  const rect = atlas.uv('white')
  const { point, box, print, round } = table(set, atlas, at, YARD, 1.08, .84, '#2c6c5a')
  // A line in play: 1|3, double three crosswise, 3|2, 2|1.
  const dots = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]]]
  function bone(x, z, a, b, across = false) {
    const stripe = (u, v, w, d) => {
      if (across) print(x - v, .037, z + u, d, w, '#212326')
      else print(x + u, .037, z + v, w, d, '#212326')
    }
    box(x, .017, z, across ? .09 : .18, .034, across ? .18 : .09, '#fff0c7')
    stripe(0, 0, .005, .084)
    for (const [side, count] of [[-1, a], [1, b]]) {
      for (const [u, v] of dots[count]) stripe(side * .045 + u * .022, v * .022, .013, .013)
    }
  }
  bone(-.28, -.025, 1, 3)
  bone(-.139, -.025, 3, 3, true)
  bone(.002, -.025, 3, 2)
  bone(.188, -.025, 2, 1)
  for (let i = -2; i <= 2; i++) box(i * .103, .09, .289, .089, .18, .035, '#e3c694')
  box(0, .021, .327, .55, .042, .043, '#ac7041')
  // Otis's stool is tucked back from his feet, clear of the back-door route.
  round(-.89, -.34, -1.33, .245, .064, '#885438')
  round(-.89, -.575, -1.33, .048, .408, '#293a3c', 8, false)
  round(-.89, -.754, -1.33, .196, .04, '#293a3c')

  // A small enamel work lamp at the back of the table.
  round(.421, .024, -.286, .095, .048, '#313535')
  round(.421, .227, -.286, .016, .39, '#b58a4e', 6, false)
  round(.421, .494, -.286, .101, .04, '#23413f')
  set.emissive.cylinder({ ...point(.421, .418, -.286), r: .084, h: .12, seg: 8, color: '#fbc675', rect, emissive: true })
  fixture(atlas, point(.421, .414, -.286), 5, 4.5, '#ffc77d')

  // Scored concrete under the table, open to the alley on both sides.
  const detail = set.detail || set.opaque
  detail.plane({ ...at, y: YARD + .005, w: 4, d: 3, rect: atlas.uv('sidewalk'), color: '#b6b0a6' })
  for (const u of [-1, 0, 1]) print(u, -.771, 0, .016, 3, '#565555')
  for (const v of [-.5, .5]) print(0, -.771, v, 4, .016, '#565555')
}

function stoopSale(set, atlas, at) {
  const rect = atlas.uv('white')
  const { point, box, print, round } = table(set, atlas, at, PAVING, 2, .78, '#994538')
  for (const z of [-.31, .31]) print(0, .002, z, 2, .022, '#f1c896')
  // Lorna's two-slot toaster. Oxidised trim, a jammed lever, empty slots.
  box(-.633, .034, -.01, .403, .068, .25, '#302d2b')
  box(-.633, .161, -.01, .39, .222, .24, '#b9b9ac')
  for (const z of [-.066, .046]) print(-.633, .275, z, .29, .045, '#252935')
  box(-.414, .216, -.03, .07, .034, .056, '#712f2b')
  // Winston's pocket radio in front, and the kettle that's still good for a cup.
  box(-.675, .078, -.228, .235, .156, .079, '#312c31')
  box(-.68, .119, -.272, .19, .023, .012, '#f2b355')
  for (let i = -3; i <= 3; i++) box(-.694 + i * .021, .057, -.272, .008, .065, .009, '#afa18b')
  round(-.408, .086, .22, .105, .16, '#2b6673')
  round(-.408, .173, .22, .084, .018, '#bbbbad')
  box(-.285, .122, .22, .065, .04, .04, '#d0c6b4')
  for (const side of [-1, 1]) box(-.408 + side * .09, .213, .22, .018, .13, .023, '#1f252a')
  box(-.408, .277, .22, .196, .025, .023, '#1f252a')
  // One 12-inch disc halfway out of its sleeve. The spindle hole is visible.
  print(-.105, .006, -.012, .33, .33, '#f6c45e', -.11)
  print(-.179, .009, -.04, .11, .21, '#0d5963', -.11)
  round(.078, .014, -.018, .155, .007, '#171924', 18)
  round(.078, .02, -.018, .05, .005, '#ebb548', 10)
  print(.078, .024, -.018, .009, .009, '#242228')
  // A little two-bell alarm, set for the first bus.
  box(.339, .108, -.138, .197, .216, .092, '#0e5159')
  box(.339, .108, -.189, .169, .17, .012, '#e5cfaa')
  box(.339, .142, -.198, .014, .079, .01, '#281f29')
  box(.362, .108, -.198, .056, .014, .01, '#281f29')
  for (const u of [.28, .398]) round(u, .232, -.138, .048, .034, '#aa8348', 6)
  // The two-dollar lamp really lights its surroundings. A brass pull hangs below the shade.
  round(.658, .028, .024, .151, .056, '#92673a')
  round(.658, .214, .024, .032, .39, '#c09349', 6, false)
  box(.55, .312, .015, .009, .2, .009, '#c19d59')
  round(.55, .21, .015, .016, .037, '#dbb764', 6)
  set.emissive.cylinder({ ...point(.658, .508, .024), r: .215, rTop: .129, h: .264, seg: 12, color: '#eab061', rect, emissive: true, smooth: false })
  fixture(atlas, point(.658, .49, .024), 8, 5.5, '#ffb86f')
}

export function buildBedford(set, atlas, { dominoes, sale }) {
  dominoTable(set, atlas, dominoes)
  stoopSale(set, atlas, sale)
  return [
    { type: 'box', ...dominoes, hx: .54, hz: .42, height: YARD + .78, tag: 'domino-table' },
    { type: 'box', ...sale, hx: 1, hz: .39, height: PAVING + .78, tag: 'stoop-sale' },
  ]
}
