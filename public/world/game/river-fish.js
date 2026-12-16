/** Fishing from the launch. Local metres, +Z toward the stern. */
const TAU = Math.PI * 2

// Bake each rigid assembly into one draw. All markings are vertex colours.
function model(T, name, build, material) {
  const points = [], colours = [], indices = []
  const color = new T.Color()
  function point(x, y, z, tint) {
    points.push(x, y, z)
    color.setHex(tint)
    colours.push(color.r, color.g, color.b)
  }
  function add(shape, tint) {
    const offset = points.length / 3
    const p = shape.attributes.position
    for (let i = 0; i < p.count; i++) point(p.getX(i), p.getY(i), p.getZ(i), tint)
    for (const i of shape.index.array) indices.push(offset + i)
    shape.dispose()
  }
  function face(tint, ...vertices) {
    const start = points.length / 3
    for (const vertex of vertices) point(...vertex, tint)
    for (let i = 2; i < vertices.length; i++) indices.push(start, start + i - 1, start + i)
  }
  const ball = (tint, x, y, z, a, b, c, segments = 8) =>
    add(new T.SphereGeometry(1, segments, 5).scale(a, b, c).translate(x, y, z), tint)
  build({ add, face, ball })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const mesh = new T.Mesh(geometry, material || new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, shininess: 38, specular: 0x556066,
  }))
  mesh.name = 'east-river:' + name
  return mesh
}

const guides = [.86, 1.37, 1.82, 2.21, 2.54, 2.8]
const brass = 0xd9963a, steel = 0xc5d4df, ink = 0x101925, red = 0xff471e, bone = 0xfff3c7

function tackle(T) {
  // The positive Z axis runs up the blank. The handle stays rigid as the
  // section above the reel bows under load. The line passes through its rings.
  const rod = model(T, 'rod', ({ add }) => {
    function tube(tint, from, to, radius, end = radius) {
      add(new T.CylinderGeometry(end, radius, to - from, 10).rotateX(Math.PI / 2)
        .translate(0, 0, (from + to) / 2), tint)
    }
    tube(steel, -.04, .16, .069)
    tube(ink, .14, .18, .075)
    tube(0xc38649, .16, .78, .043, .033)
    tube(ink, .31, .58, .046)
    for (const z of [.25, .29, .58, .73]) tube(brass, z, z + .017, .048)
    for (let i = 0; i < 16; i++) {
      const from = .125 * i
      tube(0x15475e, .75 + from, .875 + from, .031 - .01 * from, .031 - .01 * (from + .125))
    }
    for (const z of guides) {
      tube(red, z - .06, z - .012, .046 - .01 * z)
      tube(brass, z - .012, z, .046 - .01 * z)
      add(new T.TorusGeometry(.026, .0055, 5, 10).translate(0, -.05, z), steel)
    }
    add(new T.BoxGeometry(.043, .12, .085).translate(0, -.081, .444), steel)
    for (const x of [-.066, .066]) {
      add(new T.CylinderGeometry(.106, .106, .016, 18).rotateZ(Math.PI / 2).translate(x, -.151, .44), brass)
    }
    add(new T.CylinderGeometry(.078, .078, .123, 18).rotateZ(Math.PI / 2).translate(0, -.151, .44), 0x67c4ac)
    add(new T.CylinderGeometry(.034, .034, .22, 12).rotateZ(Math.PI / 2).translate(0, -.151, .44), ink)
  })
  const crank = model(T, 'reel', ({ add, ball }) => {
    add(new T.BoxGeometry(.019, .14, .026).translate(0, -.058, 0), steel)
    ball(ink, -.043, -.13, 0, .064, .034, .034)
  })
  crank.position.set(-.105, -.151, .44)
  rod.add(crank)
  const float = model(T, 'float', ({ add, ball }) => {
    ball(bone, 0, 0, 0, .092, .145, .092, 14)
    add(new T.SphereGeometry(.096, 14, 6, 0, TAU, 0, Math.PI / 2).scale(1, 1.57, 1), red)
    add(new T.CylinderGeometry(.098, .098, .024, 14), ink)
    add(new T.CylinderGeometry(.016, .022, .173, 8).translate(0, .197, 0), ink)
    ball(0xffdb37, 0, .287, 0, .039, .053, .039)
  }, new T.MeshBasicMaterial({ vertexColors: true }))
  const thread = new T.BufferGeometry()
  const linePoints = new T.BufferAttribute(new Float32Array((guides.length + 17) * 3), 3)
  thread.setAttribute('position', linePoints)
  const line = new T.Line(thread, new T.LineBasicMaterial({ color: 0xffedbe, transparent: true, opacity: .86 }))
  line.name = 'east-river:line'
  line.frustumCulled = false

  const tip = new T.Vector3(), guide = new T.Vector3()
  const position = rod.geometry.attributes.position
  const rest = position.array.slice()
  function flex(load) {
    // Quadratic fall, with a little shortening along the rod to keep length.
    for (let i = 0; i < position.count; i++) {
      const z = rest[3 * i + 2], t = Math.max(0, (z - .8) / 2)
      position.setY(i, rest[3 * i + 1] - .79 * load * t * t)
      position.setZ(i, z - .21 * load * load * t * t * t)
    }
    position.needsUpdate = true
    rod.updateMatrix()
    guide.set(0, -.075, .44).applyMatrix4(rod.matrix).toArray(linePoints.array)
    for (let i = 0; i < guides.length; i++) {
      const z = guides[i], t = (z - .8) / 2
      tip.set(0, -.05 - .79 * load * t * t, z - .21 * load * load * t * t * t)
      tip.applyMatrix4(rod.matrix).toArray(linePoints.array, (i + 1) * 3)
    }
  }
  function threadLine(sag) {
    const mastX = -.287 * Math.sin(float.rotation.z), mastY = .287 * Math.cos(float.rotation.z)
    for (let i = 1; i <= 16; i++) {
      const t = i / 16
      guide.lerpVectors(tip, float.position, t)
      guide.x += t * mastX
      guide.y += t * mastY - sag * 4 * t * (1 - t)
      guide.toArray(linePoints.array, (guides.length + i) * 3)
    }
    linePoints.needsUpdate = true
  }
  return { rod, float, line, crank, tip, flex, threadLine }
}

// Cross sections from lip to tail. Longitudinal bands sit flush with the
// flank. A flounder is flat, with both eyes and the spots on its upper side.
function catchModel(T, species) {
  const flat = species === 'Summer flounder', bass = species === 'Striped bass'
  const back = flat ? 0x806035 : bass ? 0x365859 : 0x195278
  const fin = flat ? 0xc18f4f : bass ? 0x9e926c : 0x4b8296
  const mesh = model(T, species, ({ face, ball }) => {
    const sections = [[0, .16], [.09, .62], [.21, .91], [.38, 1], [.54, .92], [.71, .61], [.84, .24]]
    const bands = flat ? [0x806035, 0x886439, 0x936c3e, 0xc5945d, 0xf2d691, bone]
      : bass ? [back, 0x57847f, 0x8ca897, 0x244349, 0xb6c8b8, 0x365453, 0xcddad6, 0x4f6268, 0xcddfda, 0xfdf4de]
        : [back, 0x1f7799, 0x66bdcb, 0xcee3df, 0xf6f1d5, 0xffffff]
    const width = flat ? .255 : .099, height = flat ? .056 : .158
    const section = ([x, r], side, index) => {
      const angle = index / bands.length * Math.PI
      return [-x, r * height * Math.cos(angle), side * r * width * Math.sin(angle)]
    }
    for (const side of [-1, 1]) {
      for (let i = 1; i < sections.length; i++) {
        const a = sections[i - 1], b = sections[i]
        bands.forEach((colour, j) => {
          const tint = i <= 2 && j >= 2 && !flat ? 0xb6c8bf : colour
          face(tint, section(a, side, j), section(a, side, j + 1),
            section(b, side, j + 1), section(b, side, j))
        })
        if (flat) {
          const edge = ([x, r], d) => [-x, .004, r * side * d]
          face(fin, edge(a, .235), edge(a, .30), edge(b, .30), edge(b, .235))
        }
      }
      const z = flat ? -.034 : side * .061
      const x = flat ? -.14 - side * .027 : -.103
      const y = flat ? .043 + side * .009 : .037
      ball(brass, x, y, z, .027, .027, .027)
      ball(ink, x, y + (flat ? .018 : 0), z + (flat ? 0 : side * .016), .017, .017, .017)
      if (!flat) {
        face(fin, [-.22, 0, side * .085], [-.455, -.077, side * .17], [-.31, -.067, side * .072])
        // Pale leading edge keeps the fork of the tail visible over dark water.
        const base = [-.797, .015 * side, 0], tip = [-1.06, .168 * side, 0]
        const inner = [-.967, .078 * side, 0], fork = [-.968, 0, 0]
        face(bass ? 0xa9c8a2 : 0x8dcad8, base, tip, inner)
        face(fin, base, inner, fork, [-.805, 0, 0])
        face(back, inner, tip, fork)
      }
    }
    if (flat) {
      face(fin, [-.81, 0, 0], [-1, 0, -.114], [-1.04, 0, 0], [-1, 0, .114])
      for (const [x, z] of [[-.26, .07], [-.42, -.12], [-.54, .092], [-.668, -.06]]) {
        ball(0xe8bc70, x, .035, z, .049, .025, .045)
        ball(0x482a1f, x, .05, z, .03, .014, .027)
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const x = -.26 - .04 * i
        face(i % 2 ? back : fin, [x, .14, 0], [x - .065, .242 - .013 * i, 0], [x - .062, .14, 0])
      }
      face(fin, [-.49, .128, 0], [-.62, .185, 0], [-.773, .047, 0])
      face(fin, [-.55, -.132, 0], [-.68, -.145, 0], [-.78, -.037, 0])
    }
  })
  mesh.visible = false
  const p = mesh.geometry.attributes.position, rest = p.array.slice()
  function swim(t) {
    for (let i = 0; i < p.count; i++) {
      const l = Math.max(0, -p.getX(i))
      const shift = .17 * Math.sin(t - l * 4.2) * l * l
      if (flat) p.setY(i, rest[3 * i + 1] + shift)
      else p.setZ(i, rest[3 * i + 2] + shift)
    }
    p.needsUpdate = true
  }
  return { mesh, swim }
}

// Thin, tinted silhouettes skim just above the opaque water. The pilot sees
// two schools turning in opposite directions, sharing a single instanced draw.
function baitFish(T) {
  const shape = model(T, 'baitfish', ({ face }) => {
    face(0x235361, [.2, 0, 0], [.065, 0, .049], [-.12, 0, 0], [.065, 0, -.049])
    face(0x44959c, [-.139, 0, 0], [.091, 0, .012], [.09, 0, -.012])
    for (const side of [-1, 1]) {
      face(0x193e56, [-.076, 0, 0], [-.193, 0, .058 * side], [-.158, 0, 0])
    }
  }, new T.MeshBasicMaterial({
    vertexColors: true, side: T.DoubleSide, transparent: true, opacity: .62, depthWrite: false,
  }))
  shape.material.forceSinglePass = true
  const shoal = new T.InstancedMesh(shape.geometry, shape.material, 14)
  shoal.name = 'east-river:shoal'
  shoal.frustumCulled = false
  return shoal
}

export function makeFishing(T, scene) {
  const root = new T.Group()
  root.name = 'east-river:fishing'
  root.visible = false
  const { rod, float, line, crank, tip, flex, threadLine } = tackle(T)
  const shoal = baitFish(T)
  const drops = new T.InstancedMesh(new T.SphereGeometry(1, 5, 3),
    new T.MeshBasicMaterial({ color: 0xd7faff, transparent: true, opacity: .82, depthWrite: false }), 20)
  drops.name = 'east-river:splash'
  drops.frustumCulled = false
  root.add(rod, line, float, shoal, drops)
  const catches = ['Striped bass', 'Bluefish', 'Summer flounder'].map(name => catchModel(T, name))
  for (const fish of catches) root.add(fish.mesh)
  scene.add(root)

  const pose = new T.Object3D()
  function update({
    active, x, z, yaw, time, phase, power = 0, tension = 0, progress = 0, waterHeight,
    species, reduced = false, cast = 0, age = 0, pull = 0, length = 0,
  }) {
    root.visible = active
    if (!active) return
    root.position.set(x, 0, z)
    root.rotation.y = yaw
    const t = reduced ? 0 : time, c = Math.cos(yaw), s = Math.sin(yaw)
    const wave = (u, v) => waterHeight(x + c * u + s * v, z - s * u + c * v, t)
    const aim = phase === 'aim', flying = phase === 'cast'
    const bite = phase === 'bite', fight = phase === 'fight', landed = phase === 'caught'
    const load = fight ? tension : bite ? .25 : landed ? .48 : flying ? .5 * Math.sin(cast * TAU) : .06
    const angle = aim ? .45 + .12 * power : flying ? .45 + .12 * power * (1 - cast) - .27 * Math.sin(cast * Math.PI)
      : landed ? .59 : .45 + .09 * load
    rod.position.set(.98, wave(0, 0) + .71, 2.27)
    rod.rotation.set(-angle, .436 + (fight ? .019 * Math.sin(t * 6) : 0), -.68, 'YXZ')
    crank.rotation.x = progress * TAU * 8
    flex(load)

    for (let i = 0; i < shoal.count; i++) {
      const school = i % 2 ? 1 : -1
      const a = school * t * .42 + i * .31
      const u = 2.1 + 1.85 * school + 1.37 * Math.cos(a) + .23 * Math.cos(i * 3.8)
      const v = 8.3 + school * .75 + 1.7 * Math.sin(a) + .36 * Math.sin(i * 3.8)
      pose.position.set(u, wave(u, v) + .025, v)
      pose.rotation.y = -a - school * Math.PI / 2 + .09 * Math.sin(i + t * 8)
      pose.scale.setScalar(.76 + (i % 5) * .13)
      pose.updateMatrix()
      shoal.setMatrixAt(i, pose.matrix)
    }
    shoal.instanceMatrix.needsUpdate = true

    const close = landed ? 1 : fight ? progress : 0
    const motion = fight && !reduced ? Math.min(1, age * 3) : 0
    const sweep = motion * (.32 + pull * .22) * Math.sin(t * 3.45)
    const u = 2 - .61 * close + sweep * (1 - .4 * close), v = 8 - 3.33 * close
    const surface = wave(u, v)
    const breach = motion * Math.max(0, Math.sin(age * 4.5)) ** 3
    const lift = landed ? 1.26 : bite ? -.17 + .056 * Math.sin(t * 17) : fight ? .19 + breach * .47 : .037
    float.position.set(u, surface + lift, v)
    if (aim || flying) {
      const f = aim ? 0 : cast
      float.position.lerp(tip, 1 - f)
      float.position.x -= .18 * (1 - f)
      float.position.y += 4.2 * f * (1 - f) - .69 * (1 - f)
    }
    float.rotation.z = bite ? .55 + .43 * Math.sin(t * 10) : -.13 * Math.sin(t * 3.4)
    threadLine(fight ? .09 * (1 - tension) : aim || landed ? .01 : .22)
    float.visible = line.visible = phase !== 'away'

    for (const fish of catches) {
      const { mesh } = fish
      mesh.visible = (fight || landed) && mesh.name === 'east-river:' + species
      if (!mesh.visible) continue
      mesh.position.copy(float.position)
      mesh.position.y -= .155
      mesh.scale.setScalar(length > 0 ? length * .013 : 1)
      const roll = landed && species === 'Summer flounder' ? -1.32 : 0
      mesh.rotation.set(roll, landed ? .09 : .47 + .55 * Math.sin(t * 3.45),
        landed ? .87 : .03 + .23 * Math.sin(t * 8.3), 'YZX')
      fish.swim(landed ? t * 4 : t * 14)
    }

    drops.visible = (fight || bite) && !reduced
    if (!drops.visible) return
    pose.rotation.y = 0
    for (let i = 0; i < drops.count; i++) {
      const f = (t * 2 + i * .618) % 1, rad = i * 2.4
      const span = (bite ? .21 : .48 + .21 * pull) * f
      pose.position.set(u + span * Math.sin(rad), surface + 3 * span * (1 - f), v + span * Math.cos(rad))
      pose.scale.setScalar(.024 * (1 - .48 * f))
      pose.scale.y *= 1.73
      pose.updateMatrix()
      drops.setMatrixAt(i, pose.matrix)
    }
    drops.instanceMatrix.needsUpdate = true
  }
  return {
    update,
    dispose() {
      scene.remove(root)
      root.traverse(obj => {
        if (obj.isInstancedMesh) obj.dispose()
        obj.geometry?.dispose()
        obj.material?.dispose()
      })
    },
  }
}
