/** East River weekender. Metres, +X starboard, -Z forward, Y=0 at the waterline. */
export function makeLaunch(T) {
  const root = new T.Group()
  root.name = 'east-river:launch'
  const paint = new T.MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: 0x26242a })
  const chrome = new T.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0xf6f9ff })
  const lamps = new T.MeshBasicMaterial({ vertexColors: true })
  const glass = new T.MeshPhongMaterial({
    vertexColors: true, shininess: 110, specular: 0xeaf8ff, transparent: true,
    opacity: .37, depthWrite: false, side: T.DoubleSide,
  })
  glass.forceSinglePass = true

  // One indexed buffer per finish. Temporary shapes only exist at assembly time.
  const groups = new Map()
  function add(geometry, tint, material = paint) {
    if (!groups.has(material)) groups.set(material, { position: [], normal: [], color: [], index: [] })
    const batch = groups.get(material)
    const offset = batch.position.length / 3
    const { position, normal } = geometry.attributes
    const color = new T.Color(tint)
    for (let i = 0; i < position.count; i++) {
      batch.position.push(position.getX(i), position.getY(i), position.getZ(i))
      batch.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      batch.color.push(color.r, color.g, color.b)
    }
    for (const i of geometry.index.array) batch.index.push(offset + i)
    geometry.dispose()
  }
  function panel(tint, a, b, c, d, material = paint) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...(d || [])], 3))
    geometry.setIndex(d ? [0, 1, 2, 2, 3, 0] : [0, 1, 2])
    geometry.computeVertexNormals()
    add(geometry, tint, material)
  }
  function box(color, x, y, z, w, h, d, material = paint) {
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), color, material)
  }
  function ball(color, x, y, z, w, h, d, material = paint) {
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, d).translate(x, y, z), color, material)
  }
  function rod(color, radius, start, end, material = paint, tip = radius) {
    const a = new T.Vector3(...start)
    const b = new T.Vector3(...end)
    const barrel = new T.CylinderGeometry(tip, radius, a.distanceTo(b), 9)
    const centre = a.clone().lerp(b, .5)
    const turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize())
    add(barrel.applyQuaternion(turn).translate(centre.x, centre.y, centre.z), color, material)
  }
  const cream = 0xfff4db, navy = 0x122333, dark = 0x09141c, steel = 0xc5d1d2
  const teal = 0x076472, red = 0xed5728, gold = 0xf0b45b, wood = 0xb86f3d
  const rail = (a, b, r = .017) => rod(steel, r, a, b, chrome)
  const sides = [-1, 1]

  // Flared bow with a rising sheer. Each cross section also lays out the
  // rub rail, coaming, boot stripe, inner wall and top of the deck.
  const stations = [
    [-3, .04, 1.02], [-2.84, .41, .984], [-2.55, .76, .933],
    [-2.15, .99, .88], [-1.73, 1.123, .83], [-1.12, 1.193, .79],
    [-.42, 1.225, .745], [.51, 1.214, .728], [1.61, 1.158, .71], [2.36, 1.083, .7],
  ]
  function section([z, x, y], side) {
    const p = (width, height) => [width * x * side, height, z]
    return [
      p(0, -.4), p(.75, -.22), p(.86, .05), p(.87, .09), p(.96, y - .146),
      p(.975, y - .105), p(1, y - .09), p(1, y - .032), p(.978, y),
      p(.854, y), p(.854, .393), p(0, .393),
    ]
  }
  const bands = [navy, red, cream, teal, cream, navy, navy, cream, cream, 0xbecabf, 0x623d2a]
  for (const side of sides) {
    const ribs = stations.map(station => section(station, side))
    for (let j = 1; j < ribs.length; j++) {
      const a = ribs[j - 1], b = ribs[j]
      bands.forEach((color, i) => {
        if (side === 1) panel(color, a[i], a[i + 1], b[i + 1], b[i])
        else panel(color, a[i], b[i], b[i + 1], a[i + 1])
      })
      const [z, width, height] = stations[j]
      const [prevZ, prevWidth, prevHeight] = stations[j - 1]
      if (j < 6) {
        const here = [side * width * .9, height + .31, z]
        rail([side * prevWidth * .9, prevHeight + .31, prevZ], here)
        if (j % 2 || j === 4) rail([here[0], height, z], here)
        const centre = p => [0, p[1], p[2]]
        if (side === 1) panel(cream, centre(a[9]), centre(b[9]), b[9], a[9])
        else panel(cream, a[9], b[9], centre(b[9]), centre(a[9]))
      }
    }
  }
  // Transom and teak cockpit. The teak continues round the outboard.
  for (const end of sides) {
    const station = end === 1 ? stations[stations.length - 1] : stations[0]
    const left = section(station, -end)
    const right = section(station, end)
    panel(navy, left[0], right[1], left[1])
    for (let k = 1; k < 8; k++) panel(bands[k], left[k], right[k], right[k + 1], left[k + 1])
  }
  box(cream, 0, .546, 2.319, 1.848, .285, .073)
  box(cream, 0, .662, 2.347, 2.1, .08, .119)
  for (let n = -7; n <= 7; n++) {
    box(n % 2 ? wood : 0xd08b4e, n * .126, .402, .565, .119, .02, 3.48)
  }
  for (const s of sides) {
    for (let n = 0; n < 6; n++) box(n % 2 ? wood : 0xd08b4e, s * .698, .224, 2.463 + n * .094, .73, .062, .086)
    for (const x of [.45, .96]) box(navy, s * x, .144, 2.617, .042, .095, .62)
    box(cream, s * .815, .566, 1.415, .32, .302, 1.445)
    box(0xe4d5b5, s * .815, .755, 1.415, .354, .088, 1.445)
    rail([s * 1.038, .912, .84], [s * 1.038, .912, 2.087])
    for (const z of [.84, 2.087]) rail([s * 1.038, .684, z], [s * 1.038, .912, z])
  }
  // The ladder hooks over the port side of the swim platform. Teak
  // grab rails along the gunwales meet stainless mooring cleats.
  for (const x of [-.888, -.501]) {
    rail([x, .225, 2.657], [x, .295, 2.753])
    rail([x, .295, 2.753], [x, .295, 2.964])
    rail([x, .295, 2.964], [x, -.22, 2.964])
  }
  for (const y of [.155, -.043]) rail([-.888, y, 2.964], [-.501, y, 2.964], .027)
  for (const s of sides) {
    rod(wood, .022, [s * 1.038, .912, .84], [s * 1.038, .912, 2.087])
    for (const [x, y, z] of [[1.065, .748, 1.815], [.902, .923, -2.096]]) {
      box(steel, s * x, y - .038, z, .044, .076, .081, chrome)
      rail([s * x, y, z - .102], [s * x, y, z + .102], .022)
    }
    // Grab rails and hatch on the ivory roof are visible in the chase camera.
    const x = s * .816
    for (const z of [-.947, .291]) rail([x, 2.168, z], [x, 2.238, z])
    rail([x, 2.238, -.947], [x, 2.238, .291])
  }
  box(steel, 0, 2.193, -.102, .68, .043, .614, chrome)
  box(0x31505a, 0, 2.22, -.102, .619, .018, .557, chrome)
  box(navy, 0, 2.241, .167, .114, .037, .054)
  // Rubber skeg, sea-green pinstripe and inset vents on the engine cover.
  box(navy, 0, .52, 2.645, .526, .55, .54)
  box(dark, 0, .414, 2.645, .536, .047, .556)
  box(0x45999b, 0, .614, 2.645, .537, .029, .552)
  ball(navy, 0, .786, 2.655, .294, .09, .305)
  box(steel, 0, .524, 2.92, .179, .051, .022, chrome)
  box(dark, 0, .095, 2.673, .266, .55, .35)
  for (let i = 0; i < 4; i++) box(dark, 0, .665 + i * .029, 2.92, .368, .015, .016)

  // Angled windscreen and open-backed pilothouse.
  box(cream, 0, .763, -1.126, 1.803, .694, .738)
  box(navy, 0, 1.121, -1.106, 1.827, .098, .791)
  box(0xd6a170, 0, .927, -.75, 1.58, .342, .043)
  for (const s of sides) {
    box(cream, s * .832, .755, -.441, .125, .691, 1.816)
    box(teal, s * .832, .968, -.441, .131, .06, 1.825)
    const low = [s * .836, 1.089, -1.453], high = [s * .836, 2.072, -1.218]
    rod(cream, .051, low, high)
    for (const z of [-.47, .457]) box(cream, s * .836, 1.59, z, .089, 1.06, .082)
    panel(0x83cfd9, low, high, [s * .836, 2.07, -.47], [s * .836, 1.092, -.47], glass)
    rail([s * .952, .803, -.24], [s * .952, 1.304, -.24], .021)
    rail([s * .952, 1.304, -.24], [s * .952, 1.304, .457], .021)
    rail([s * .952, 1.304, .457], [s * .952, .748, .457], .021)
  }
  panel(0x8cd5e9, [-.836, 1.152, -1.453], [-.836, 2.072, -1.218],
    [.836, 2.072, -1.218], [.836, 1.152, -1.453], glass)
  rod(cream, .032, [0, 1.104, -1.453], [0, 2.072, -1.218])
  box(teal, 0, 2.057, -.425, 2.007, .099, 2.085)
  box(cream, 0, 2.131, -.425, 2.042, .09, 2.119)
  box(0xffc16e, 0, 2, .491, 1.456, .033, .056, lamps)
  // Shielded stern light and two low amber strips on the cockpit seating.
  box(navy, 0, 2.072, .624, .493, .105, .048)
  box(0xffbc58, 0, 2.071, .656, .422, .066, .021, lamps)
  for (const s of sides) {
    box(navy, s * .815, .665, 2.142, .243, .079, .02)
    box(0xffad43, s * .815, .665, 2.157, .192, .044, .014, lamps)
    box(0xffb259, s * .643, .609, 1.417, .022, .039, .998, lamps)
  }
  for (const s of sides) {
    box(0xffc275, s * .723, 2, -.478, .065, .023, 1.712, lamps)
    box(navy, s * .934, 2.213, -1.22, .115, .08, .174)
    ball(s === 1 ? 0x50ffb3 : 0xff4726, s * .934, 2.255, -1.22, .052, .045, .067, lamps)
  }
  rod(navy, .135, [0, 2.154, -.923], [0, 2.251, -.923])
  rod(0xffedbe, .103, [0, 2.251, -.923], [0, 2.36, -.923], lamps)

  // Chart plotter, compass and stainless five-spoke wheel.
  box(navy, -.146, 1.269, -.845, .346, .215, .097)
  box(0x5dcdd3, -.146, 1.268, -.789, .287, .159, .019, lamps)
  box(0xd3ffcf, -.14, 1.268, -.774, .008, .159, .012, lamps)
  box(0xd3ffcf, -.14, 1.267, -.774, .28, .007, .012, lamps)
  box(0x0d5561, -.201, 1.297, -.759, .039, .016, .012, lamps)
  ball(navy, .589, 1.179, -.857, .082, .077, .077)
  add(new T.TorusGeometry(.186, .018, 7, 26).translate(.393, 1.224, -.558), dark)
  rod(steel, .047, [.393, 1.224, -.815], [.393, 1.224, -.537], chrome)
  for (let i = 0; i < 5; i++) {
    const angle = i * 2 * Math.PI / 5
    rail([.393, 1.224, -.558], [.393 + .183 * Math.sin(angle), 1.224 + .183 * Math.cos(angle), -.558], .009)
  }

  // Seated pilot, cap and life vest. Hands wrap the wheel at ten and two.
  const coat = 0x182c46, skin = 0xc57b52
  rod(steel, .055, [.393, .419, -.007], [.393, .937, -.007], chrome)
  box(navy, .393, .965, -.007, .516, .116, .451)
  box(navy, .393, 1.098, .224, .516, .35, .081)
  ball(red, .393, 1.336, -.063, .233, .353, .173)
  box(dark, .393, 1.246, -.048, .432, .052, .306)
  rod(skin, .075, [.393, 1.52, -.104], [.393, 1.689, -.104])
  ball(skin, .393, 1.764, -.127, .117, .141, .123)
  ball(dark, .393, 1.798, -.086, .123, .127, .12)
  ball(navy, .393, 1.868, -.115, .135, .111, .145)
  rod(teal, .143, [.393, 1.808, -.12], [.393, 1.859, -.12])
  ball(skin, .393, 1.743, -.245, .023, .023, .019)
  for (const s of sides) {
    ball(skin, .393 + .115 * s, 1.746, -.11, .018, .033, .018)
    ball(dark, .393 + .046 * s, 1.768, -.237, .01, .01, .008)
    const hip = .393 + .109 * s
    const arm = .393 + .222 * s
    rod(coat, .097, [hip, 1.084, .033], [hip, 1.012, -.458])
    rod(coat, .079, [hip, 1.026, -.458], [hip, .552, -.424])
    box(dark, hip, .498, -.505, .149, .15, .276)
    rod(cream, .042, [hip, 1.391, .071], [hip, 1.577, -.009])
    ball(coat, arm, 1.509, -.087, .087, .091, .095)
    rod(coat, .087, [arm, 1.513, -.087], [arm, 1.25, -.261])
    const hand = .393 + s * .166
    rod(coat, .072, [arm, 1.261, -.26], [hand, 1.296, -.511], paint, .047)
    ball(skin, hand, 1.304, -.548, .05, .048, .069)
  }

  // Four white lashings and a heaving line on the port rail.
  const ring = (color, radius, tube, angle, arc) => {
    add(new T.TorusGeometry(radius, tube, 9, 38, arc).rotateZ(angle).translate(-.536, 1.154, .587), color)
  }
  ring(red, .274, .069, 0, Math.PI * 2)
  ring(cream, .361, .012, 0, Math.PI * 2)
  box(teal, -.536, 1.318, .479, .625, .039, .097)
  for (const s of sides) {
    box(steel, -.536 + s * .216, 1.221, .534, .036, .21, .069, chrome)
  }
  for (let i = 0; i < 4; i++) ring(cream, .274, .072, i * Math.PI / 2 + .614, .342)
  // Fishing pole, brass spool, guide loops and line on the port spare.
  const grip = [-.942, .741, 2.085], tip = [-1.169, 2.276, 2.717]
  rod(steel, .046, grip, [-.965, .889, 2.147], chrome)
  rod(wood, .026, grip, [-1, 1.143, 2.25])
  rod(navy, .016, grip, tip, paint, .005)
  rod(gold, .044, [-.876, 1.169, 2.252], [-.96, 1.169, 2.252], chrome)
  for (let i = 1; i <= 4; i++) {
    const centre = new T.Vector3(...grip).lerp(new T.Vector3(...tip), i / 4)
    add(new T.TorusGeometry(.016, .004, 5, 9).rotateX(Math.PI / 2).translate(
      centre.x + .022, centre.y, centre.z), steel, chrome)
  }
  rod(0xfbeccc, .002, [-.925, 1.125, 2.238], [-1.145, 2.278, 2.72])

  for (const [material, batch] of groups) {
    const geometry = new T.BufferGeometry()
    for (const key of ['position', 'normal', 'color']) {
      geometry.setAttribute(key, new T.Float32BufferAttribute(batch[key], 3))
    }
    geometry.setIndex(batch.index)
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, material)
    mesh.name = material === lamps ? 'navigation-lights' : material === glass ? 'windscreen'
      : material === chrome ? 'brightwork' : 'hull'
    root.add(mesh)
  }
  return root
}
