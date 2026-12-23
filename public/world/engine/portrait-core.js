/** Player bind pose in metres. The two player LODs share these landmarks. */
const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)))

export function fitRoundLens(lens) {
  // The baked acetate bounds also include the hinge and half the bridge.
  const rx = Math.min(Math.abs(lens.x) - .0055, lens.ry * 1.105)
  return { ...lens, rx, ry: rx * .936, y: lens.y - .004 }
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
  const moustache = ramp(Math.abs(y - arch), .0075, .003) * ramp(w, .031, .024) * (.72 + .18 * ramp(w, 0, .006))
  const chin = ramp(w, .011, .004) * ramp(Math.abs(y - 1.566), .0075, .003) * .67
  return Math.max(stubble, moustache, chin)
}

export function waveOffset(x, y, z) {
  const crown = ramp(y, 1.666, 1.775)
  if (!crown) return [0, 0, 0]
  const fringe = ramp(z, .111, .149) * ramp(y, 1.76, 1.706)
  const wave = Math.sin(155 * x - 50 * z) + .55 * Math.sin(93 * y + 87 * z)
  return [
    x * crown * .16 + .004 * wave * crown,
    crown * (.012 + wave * .006) - fringe * (.017 + .008 * Math.cos(100 * x - .6)),
    (z - .052) * crown * .075 + fringe * (.005 + .004 * wave),
  ]
}

/** Working on the original skin keeps the hands on controls and feet on the street. */
export function shapeRaf(x, y, z, jacket) {
  const w = Math.abs(x)
  if (y > 1.53 && y < 1.635 && z > .06) {
    // A fuller lower cheek and a small rise at each corner of the mouth.
    const lower = ramp(y, 1.635, 1.59) * ramp(y, 1.53, 1.558)
    const smile = ramp(Math.abs(y - 1.585), .019, 0) * ramp(w, .003, .024) * ramp(w, .046, .024) * ramp(z, .11, .14)
    return [x * (1 + .065 * lower), y + .005 * smile, z]
  }
  if (!jacket || y < .9 || y > 1.5 || w > .74) return [x, y, z]
  const body = ramp(w, .25, .17) * ramp(y, .9, .93) * ramp(y, 1.5, 1.4)
  const sleeve = ramp(w, .17, .25) * ramp(w, .74, .61)
  return [x * (1 + .105 * body), y + (y - 1.418) * .17 * sleeve, z + (z - .04) * (.15 * body + .19 * sleeve)]
}
