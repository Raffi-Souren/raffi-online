/** Player bind pose in metres. The two player LODs share these landmarks. */
const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)))

export function fitRoundLens(lens) {
  // The baked acetate bounds also include the hinge and half the bridge.
  const rx = Math.min(Math.abs(lens.x) - .0055, lens.ry * 1.045)
  return { ...lens, rx, ry: rx * .936, y: lens.y - .003, z: lens.z - .004 }
}

/** Amount of shadow in the trimmed beard, quantized into the UV mask. */
export function beardDensity(x, y, z) {
  const w = Math.abs(x)
  if (z < .068 || y > 1.641 || y < 1.529 || w > .073) return 0
  const jaw = ramp(z, .068, .1) * ramp(y, 1.529, 1.543)
  const edge = 1.554 + w * .52 + .049 * ramp(w, .053, .07)
  const stubble = ramp(edge - y, -.004, .015) * jaw * .52
  if (w > .032 || z < .12) return stubble
  const arch = 1.603 - .011 * (w / .031) ** 2
  const moustache = ramp(Math.abs(y - arch), .0075, .003) * ramp(w, .031, .024) * (.84 + .16 * ramp(w, 0, .006))
  const chin = ramp(w, .011, .004) * ramp(Math.abs(y - 1.566), .0075, .003) * .67
  return Math.max(stubble, moustache, chin)
}

export function waveOffset(x, y, z) {
  const crown = ramp(y, 1.666, 1.775)
  if (!crown) return [0, 0, 0]
  const fringe = ramp(z, .111, .149) * ramp(y, 1.76, 1.706)
  const wave = Math.sin(155 * x - 50 * z) + .55 * Math.sin(93 * y + 87 * z)
  return [
    x * crown * .105 + .004 * wave * crown,
    crown * (-.005 + .007 * ramp(y, 1.74, 1.786) + wave * .0028) - fringe * (.008 + .004 * Math.cos(100 * x - .6)),
    (z - .052) * crown * .075 + fringe * (.005 + .004 * wave),
  ]
}

/** Working on the original skin keeps the hands on controls and feet on the street. */
export function shapeRaf(x, y, z, jacket, arm = false, sleeves = jacket) {
  const w = Math.abs(x)
  if (y > 1.64 && y < 1.676 && w < .05 && z > .13) {
    const eye = ramp(Math.abs(w - .03), .018, .009) * ramp(Math.abs(y - 1.658), .014, .005)
    return [x, y + (y - 1.658) * .29 * eye, z]
  }
  if (y > 1.53 && y < 1.635 && z > .06) {
    // A fuller lower cheek and a small rise at each corner of the mouth.
    const lower = ramp(y, 1.635, 1.59) * ramp(y, 1.53, 1.558)
    const smile = ramp(Math.abs(y - 1.585), .019, 0) * ramp(w, .003, .024) * ramp(w, .046, .024) * ramp(z, .11, .14)
    return [x * (1 + .065 * lower), y + .008 * smile, z - .004 * ramp(z, .145, .167)]
  }
  if (!(w > .25 ? sleeves : jacket) || y < .9 || y > 1.53 || w > .74) return [x, y, z]
  const body = ramp(w, .25, .17) * ramp(y, .9, .93) * ramp(y, 1.5, 1.4)
  // Carry the width of the upper sleeve down the narrower forearm, then
  // pinch it in just before the wrist. The baked short sleeve ends at 34 cm.
  if (w > .25) {
    // Both rings move with the same upper-arm bone. Tuck the forearm
    // ring under the short sleeve instead of leaving a strip of daylight.
    const tuck = arm ? ramp(w, .413, .358) : 0
    const blend = ramp(w, .255, .319) * ramp(w, .707, .651)
    const dy = y - 1.452 - .009 * ramp(w, .45, .65)
    const dz = z - .009 - .014 * ramp(w, .35, .63)
    // A little slack gathers at the inside elbow and above the wrist.
    const elbow = ramp(Math.abs(w - .473 + .51 * dz), .052, 0)
    const cuff = ramp(Math.abs(w - .608 - .28 * dy), .037, 0)
    const radius = .063 - .017 * ramp(w, .37, .661) - .004 * tuck + .006 * elbow + .005 * cuff
    const lift = blend * (radius / Math.max(.016, Math.hypot(dy, dz)) - 1)
    return [x - Math.sign(x) * .037 * tuck, y + lift * dy, z + lift * dz]
  }
  return [x * (1 + .105 * body), y, z + (z - .04) * .15 * body]
}

/**
 * Both player LODs already have a closed, rigged shirt under the original
 * polo collar, placket and buttons. Omit only whole loose pieces inside the
 * trim bounds. Vertices split at UV seams still share one position.
 */
export function shirtParts(positions, indices) {
  const vertices = new Int32Array(positions.length / 3)
  const shared = new Map()
  // Only the neck and upper sleeve seams need welding. Zero denotes
  // the torso or neck and one is the continuation of either forearm.
  for (let i = 0; i < vertices.length; i++) {
    const x = positions[3*i], y = positions[3*i+1], z = positions[3*i+2]
    const w = Math.abs(x)
    if (w > .42) { vertices[i] = 1; continue }
    const trim = w <= .094 && y >= 1.415 && y <= 1.531 && z >= -.108 && z <= .128
    if (!trim && w < .31) continue
    const key = [x,y,z].map(v => Math.round(v * 10000)).join(',')
    if (!shared.has(key)) shared.set(key, shared.size + 2)
    vertices[i] = shared.get(key)
  }
  const roots = Int32Array.from({ length: shared.size + 2 }, (_,i) => i)
  function root(i) {
    while (roots[i] !== i) i = roots[i]
    return i
  }
  for (let t = 0; t < indices.length; t += 3) {
    const a = root(vertices[indices[t]]), b = root(vertices[indices[t+1]]), c = root(vertices[indices[t+2]])
    roots[a] = roots[b] = roots[c] = Math.min(a,b,c)
  }
  for (let i = 0; i < vertices.length; i++) vertices[i] = root(vertices[i])
  return vertices
}
