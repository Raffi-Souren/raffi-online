import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { box, cylinder, grain, group, paint, random, shadow, wire, wood, type Point } from "./kit"

function rubberTree(root: THREE.Group) {
  const tree = group(root, -3.12, 0, 0.69)
  const rand = random(450)
  shadow(tree, 0.05, 0.002, 0.04, 0.84, 0.75, 0.6)
  shadow(tree, 0, 0.003, 0, 0.54, 0.54, 0.9)

  const clay = paint(256, 192, (c) => {
    const wash = c.createLinearGradient(0, 0, 0, 192)
    wash.addColorStop(0, "#d28457")
    wash.addColorStop(0.37, "#a44828")
    wash.addColorStop(0.55, "#cc6840")
    wash.addColorStop(1, "#853e25")
    c.fillStyle = wash
    c.fillRect(0, 0, 256, 192)
    for (let j = 0; j < 112; j++) {
      c.fillStyle = rand() > 0.45 ? "#f1c69f24" : "#53271c21"
      c.fillRect(0, rand() * 192, 256, rand() * 1.2)
    }
    grain(c, 42)
  })
  const profile = [
    [0.15, 0.03],
    [0.156, 0.04],
    [0.198, 0.31],
    [0.214, 0.317],
    [0.219, 0.328],
    [0.22, 0.375],
    [0.215, 0.386],
    [0.196, 0.386],
    [0.19, 0.379],
    [0.188, 0.325],
  ]
  tree.add(
    new THREE.Mesh(
      new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        32,
      ),
      new THREE.MeshStandardMaterial({ map: clay, roughness: 0.88, bumpMap: clay, bumpScale: 0.0007 }),
    ),
  )
  cylinder(tree, 0, 0.023, 0, 0.17, 0.046, "#9e492f", 32, 0.193)
  cylinder(tree, 0, 0.045, 0, 0.178, 0.004, "#542e20", 32)
  cylinder(tree, 0, 0.342, 0, 0.19, 0.011, "#392219", 32)

  // Glossy leaves grow in a spiral. Each blade arches away from the petiole,
  // curling down either side of the midrib, with the upper growth still upright.
  const leaves = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.36,
    vertexColors: true,
    map: paint(128, 192, (c) => {
      const sheen = c.createLinearGradient(0, 0, 128, 0)
      for (const [x, color] of [
        [0, "#a6c25e"],
        [0.27, "#589041"],
        [0.5, "#386433"],
        [0.78, "#71963d"],
        [1, "#b1af5e"],
      ] as const) {
        sheen.addColorStop(x, color)
      }
      c.fillStyle = sheen
      c.fillRect(0, 0, 128, 192)
      c.fillStyle = "#e2bc77"
      c.fillRect(62, 0, 4, 192)
      c.strokeStyle = "#c7e6854a"
      c.beginPath()
      for (let y = 13; y < 192; y += 9)
        for (const side of [-1, 1]) {
          c.moveTo(64, y)
          c.quadraticCurveTo(64 + side * 33, y + 7, 64 + side * 64, y + 34)
        }
      c.stroke()
      grain(c, 19)
    }),
  })
  function branch(points: Point[], count: number) {
    wire(tree, points, 0.012, "#694531")
    const stem = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    const start = rand() * Math.PI * 2
    for (let j = 0; j < count; j++) {
      const age = j / count
      const origin = stem.getPoint(1 - age * 0.84)
      const angle = start + j * 2.4
      const length = Math.min(0.225 + 0.06 * Math.sin(age * Math.PI) + 0.028 * rand(), 0.35 - Math.sign(Math.sin(angle)) * origin.x)
      const blade = new THREE.PlaneGeometry(1, 1, 4, 10)
      const pos = blade.getAttribute("position")
      const tint = new Float32Array(pos.count * 3)
      const twist = (rand() - 0.5) * 0.32
      const shade = 0.55 + rand() * 0.35 - age * 0.24
      for (let k = 0; k < pos.count; k++) {
        const t = 0.5 - pos.getY(k)
        const x = pos.getX(k) * (0.026 + 0.51 * Math.sin(Math.PI * t) ** 0.8)
        pos.setXYZ(k, x + twist * t * t, 0.17 * Math.sin(Math.PI * t) - t * t * 0.21 - Math.abs(x) * 0.26, t)
        tint.set([shade * (j ? 0.68 : 1.42), shade, shade * 0.85], k * 3)
      }
      blade.setAttribute("color", new THREE.BufferAttribute(tint, 3))
      blade.computeVertexNormals()
      const leaf = new THREE.Mesh(blade, leaves)
      leaf.position.copy(origin)
      leaf.rotation.set(-0.88 + age * 0.96 + rand() * 0.32, angle, rand() - 0.5, "YXZ")
      leaf.scale.setScalar(length)
      tree.add(leaf)
    }
    const tip = stem.getPoint(1)
    cylinder(tree, tip.x, tip.y + 0.059, tip.z, 0.013, 0.13, "#ac4827", 7, 0.001).rotation.z = -0.13
  }
  branch(
    [
      [0, 0.34, 0],
      [-0.028, 0.62, -0.05],
      [0.049, 1.08, -0.08],
      [0.014, 1.48, -0.037],
    ],
    12,
  )
  branch(
    [
      [-0.021, 0.55, -0.035],
      [-0.086, 0.74, 0.085],
      [-0.092, 1.02, 0.143],
      [-0.05, 1.23, 0.19],
    ],
    8,
  )
  branch(
    [
      [0.036, 0.34, 0.033],
      [0.076, 0.55, 0.117],
      [0.095, 0.88, 0.158],
    ],
    6,
  )
}

function chair(root: THREE.Group) {
  const seat = group(root, -1.19, 0.007, 1.57, "computer")
  seat.rotation.y = 1.11
  cap(seat)
  shadow(seat, 0, 0.002, 0, 0.94, 0.91, 0.5)
  const teak = wood("#71381f")
  const brass = new THREE.MeshStandardMaterial({ color: "#d4a563", metalness: 0.46, roughness: 0.37 })
  const hide = paint(256, 192, (c) => {
    const dye = c.createRadialGradient(126, 73, 12, 126, 74, 157)
    dye.addColorStop(0, "#c0693d")
    dye.addColorStop(0.73, "#a14323")
    dye.addColorStop(1, "#75321d")
    c.fillStyle = dye
    c.fillRect(0, 0, 256, 192)
    const rand = random(697)
    for (let j = 0; j < 380; j++) {
      const x = rand() * 256,
        y = rand() * 192
      c.strokeStyle = j % 2 ? "#f4c3941f" : "#45201214"
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 5, y - 1, x + rand() * 20, y + rand() * 4)
      c.stroke()
    }
    grain(c, 30)
  })
  const leather = new THREE.MeshStandardMaterial({ map: hide, roughness: 0.53, bumpMap: hide, bumpScale: 0.0004 })
  // The back wraps round the sitter, leaning out at the top. Transform the
  // rolled edge normals with the bend to keep the leather highlight continuous.
  const rest = new RoundedBoxGeometry(0.494, 0.229, 0.065, 3, 0.032)
  const pos = rest.getAttribute("position"),
    normal = rest.getAttribute("normal")
  const curve = (x: number, y: number) => 0.24 - 1.52 * x * x + 0.18 * y
  const n = new THREE.Vector3()
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k)
    pos.setZ(k, pos.getZ(k) + curve(x, pos.getY(k)))
    n.fromBufferAttribute(normal, k)
    n.set(n.x + 3.04 * x * n.z, n.y - 0.18 * n.z, n.z).normalize()
    normal.setXYZ(k, n.x, n.y, n.z)
  }
  const back = new THREE.Mesh(rest, leather)
  back.position.y = 0.714
  seat.add(back)
  for (const y of [-0.096, 0.096]) {
    const seam: Point[] = []
    for (let j = -5; j <= 5; j++) {
      const x = j * 0.046
      seam.push([x, 0.714 + y, curve(x, y) + 0.029])
    }
    wire(seat, seam, 0.0028, "#783718")
  }
  box(seat, 0, 0.432, 0, 0.49, 0.087, 0.468, leather, 0.042)
  box(seat, 0, 0.383, 0, 0.459, 0.027, 0.429, teak, 0.012)
  box(seat, 0, 0.401, 0, 0.48, 0.012, 0.453, "#622816", 0.006)

  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg = group(seat, s * 0.221, 0, z * 0.218)
      leg.rotation.set(-z * 0.16, 0, s * 0.16)
      cylinder(leg, 0, 0.217, 0, 0.016, 0.342, teak, 12, 0.028)
      cylinder(leg, 0, 0.028, 0, 0.014, 0.048, brass, 12, 0.017)
      cylinder(leg, 0, 0.003, 0, 0.014, 0.006, "#241919", 12)
      shadow(seat, s * 0.221, 0.002, z * 0.218, 0.173, 0.135, 0.8)
    }
    const support = group(seat, s * 0.139, 0.374, 0.193)
    support.rotation.x = 0.154
    box(support, 0, 0.186, 0, 0.046, 0.409, 0.028, teak, 0.009)
    for (const y of [0.285, 0.36]) {
      cylinder(support, 0, y, 0.015, 0.007, 0.004, brass, 12).rotation.x = Math.PI / 2
    }
    box(seat, 0, 0.35, s * 0.159, 0.331, 0.049, 0.026, teak, 0.005)
    box(seat, s * 0.159, 0.35, 0, 0.026, 0.049, 0.331, teak, 0.005)
  }
}

export function buildCorner(root: THREE.Group) {
  rubberTree(root)
  chair(root)
}

function sunglasses(hat: THREE.Group) {
  // Folded on the seat beside the bill, clear of the embroidered front.
  const glasses = group(hat, 0.18, 0.023, 0.032)
  glasses.rotation.set(-0.79, -0.9, -0.018, "YXZ")
  shadow(hat, 0.18, 0.0005, 0.032, 0.19, 0.094, 0.65).rotation.set(-Math.PI / 2, -0.9, 0, "YXZ")
  const resin = new THREE.MeshStandardMaterial({ color: "#402017", roughness: 0.23 })
  const outline = new THREE.Shape()
  outline.moveTo(-0.029, 0.013)
  outline.bezierCurveTo(-0.027, 0.024, 0.025, 0.025, 0.03, 0.015)
  outline.bezierCurveTo(0.032, 0.003, 0.026, -0.015, 0.019, -0.019)
  outline.bezierCurveTo(-0.006, -0.026, -0.03, -0.022, -0.029, 0.013)
  const lens = new THREE.ShapeGeometry(outline, 8)
  const uv = lens.getAttribute("uv")
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.062 + 0.5, uv.getY(i) / 0.046 + 0.5)
  const amber = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    side: THREE.DoubleSide,
    map: paint(96, 72, (c) => {
      const tint = c.createLinearGradient(24, 0, 56, 72)
      tint.addColorStop(0, "#82300f")
      tint.addColorStop(0.29, "#e26a16")
      tint.addColorStop(0.31, "#ffe2a2")
      tint.addColorStop(0.38, "#f37b12")
      tint.addColorStop(1, "#ffc051")
      c.fillStyle = tint
      c.fillRect(0, 0, 96, 72)
    }),
  })
  const path = outline.getPoints(8).map((p) => new THREE.Vector3(p.x, p.y, 0))
  const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.slice(0, -1), true), 32, 0.0028, 6, true)
  for (const side of [-1, 1]) {
    const eye = group(glasses, side * 0.037, 0, -0.005)
    eye.rotation.y = side * 0.14
    eye.add(new THREE.Mesh(rim, resin), new THREE.Mesh(lens, amber))
    box(eye, side * 0.031, 0.013, 0, 0.009, 0.008, 0.006, resin, 0.002)
    box(eye, side * 0.032, 0.014, 0.003, 0.005, 0.002, 0.001, "#eac077")
    // Folded temples cross behind the amber lenses.
    wire(glasses, [[side * 0.068, 0.014, -0.009], [side * 0.064, 0.013, -0.022],
      [-side * 0.027, 0.005, -0.027], [-side * 0.055, -0.005, -0.026]], 0.0025, resin)
  }
  wire(glasses, [[-0.01, 0.006, 0], [0, 0.011, 0.002], [0.01, 0.006, 0]], 0.0025, resin)
}

// Trace the interlocking NY and the side script in the supplied Ebbets cap photos.
function embroidery(c: CanvasRenderingContext2D) {
  c.save()
  c.translate(462, 106)
  c.scale(1, 0.88)
  const n = new Path2D(
    "M11 7 L35 5 Q34 10 38 16 L69 48 L68 11 Q67 7 63 5 L64 2 L89 1 L90 7 L82 11 " +
    "L81 65 Q82 72 88 77 L69 76 L25 31 L24 68 L31 73 L30 78 L3 80 L3 74 L12 68 L16 17 L10 13Z",
  )
  const y = new Path2D(
    "M3 36 Q-1 30 7 23 L15 19 Q24 17 29 23 L47 42 L68 23 Q85 14 96 26 Q101 35 92 36 " +
    "Q80 27 75 31 L55 52 L49 88 L53 99 L28 100 Q35 94 36 85 L41 51 L19 29 Q14 27 10 37Z",
  )
  c.shadowColor = "#040b1e"
  c.shadowBlur = 3
  c.shadowOffsetY = 2
  c.fillStyle = "#fff3cf"
  for (const letter of [n, y]) {
    c.fill(letter)
    c.save()
    c.clip(letter)
    c.fillStyle = "#ae8d6542"
    c.shadowBlur = 0
    c.shadowOffsetY = 0
    for (let j = -16; j < 106; j += 2) {
      c.fillRect(0, j, 102, 0.55)
      c.translate(0, 0.12)
    }
    c.restore()
  }
  c.restore()

  c.save()
  c.translate(192, 186)
  c.rotate(-0.1)
  c.scale(1.13, 0.78)
  c.lineCap = c.lineJoin = "round"
  c.strokeStyle = "#fff3d3"
  c.lineWidth = 4
  c.stroke(new Path2D(
    "M28 10 C42 -5 13 -8 5 8 Q-4 27 19 21 C-9 26 -2 53 18 39 C35 27 14 22 13 34 " +
    "M22 34 Q32 31 39 15 C47 -6 33 -3 32 13 C29 32 32 43 41 34 C54 19 38 14 37 24 Q43 37 58 12 " +
    "C64 -4 50 -3 51 14 C48 32 51 42 60 33 C71 19 58 13 55 25 Q62 34 76 22 C87 11 68 15 68 30 " +
    "Q71 46 88 20 L95 4 L85 29 Q83 44 103 20 L110 4 L100 29 Q98 42 122 14 Q116 25 121 29 Q118 36 110 32 " +
    "M81 12 L117 9 M11 60 C44 33 106 57 129 26",
  ))
  c.restore()
}

function cap(seat: THREE.Group) {
  const hat = group(seat, -0.128, 0.476, -0.082, "cap")
  hat.rotation.y = -0.58
  shadow(hat, 0, 0.0005, 0.019, 0.254, 0.296, 0.8)
  const cotton = paint(1536, 384, (c) => {
    c.scale(1.5, 1.5)
    c.fillStyle = "#172743"
    c.fillRect(0, 0, 1024, 256)
    // Double-needle seams and embroidered ventilation eyelets.
    for (let j = 0; j < 6; j++) {
      const x = j * 1024 / 6
      c.fillStyle = "#0a1122"
      c.fillRect(x, 0, 2, 256)
      c.fillStyle = "#31435e"
      for (let y = 0; y < 256; y += 6) for (const s of [-6, 6]) c.fillRect(x + s, y, 1.8, 4)
      for (const [r, thread] of [[7, "#0b1529"], [5, "#39455d"], [3, "#050812"]] as const) {
        c.beginPath()
        c.ellipse(x + 1024 / 12, 77, r, r * 0.72, 0, 0, 2 * Math.PI)
        c.fillStyle = thread
        c.fill()
      }
    }
    embroidery(c)
    c.fillStyle = "#405274"
    for (let x = 0; x < 1024; x += 6) c.fillRect(x, 244, 4, 1)
    grain(c, 19)
  })
  const profile = [[0.094, 0], [0.095, 0.019], [0.094, 0.043], [0.092, 0.068], [0.085, 0.087],
    [0.069, 0.102], [0.049, 0.113], [0.026, 0.119], [0, 0.121]]
  const crown = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 72, -Math.PI)
  const fabric = crown.getAttribute("position")
  for (let i = 0; i < fabric.count; i++) {
    const x = fabric.getX(i), z = fabric.getZ(i)
    const inset = 1 - 0.017 * Math.max(0, Math.cos(6 * Math.atan2(x, z))) ** 4
    fabric.setXYZ(i, x * inset, fabric.getY(i), z * inset)
  }
  crown.computeVertexNormals()
  const shell = new THREE.Mesh(crown, new THREE.MeshStandardMaterial({
    map: cotton, roughness: 0.93, bumpMap: cotton, bumpScale: 0.00048, emissiveMap: cotton, emissive: "#6a7185",
  }))
  shell.scale.set(0.955, 1, 1.11)
  hat.add(shell)
  cylinder(hat, 0, 0.122, 0, 0.008, 0.005, "#13213d", 16, 0.006)

  const leather = new THREE.LatheGeometry(
    [[0.094, 0.002], [0.097, 0.003], [0.098, 0.019], [0.096, 0.021]].map(([r, h]) => new THREE.Vector2(r, h)),
    28, -4.27, 2.52,
  )
  const strap = new THREE.Mesh(leather, new THREE.MeshStandardMaterial({ color: "#8b573b", roughness: 0.63 }))
  strap.scale.copy(shell.scale)
  hat.add(strap)
  cylinder(hat, -0.091, 0.012, -0.032, 0.0035, 0.004, "#cb9860", 12).rotation.z = Math.PI / 2

  const bill = new THREE.PlaneGeometry(1, 1, 28, 6)
  const points = bill.getAttribute("position")
  for (let k = 0; k < points.count; k++) {
    const u = points.getX(k) * 2, t = 0.5 - points.getY(k)
    const base = 0.099 * Math.sqrt(1 - 0.965 * u * u)
    const tip = 0.103 + 0.08 * Math.sqrt(1 - u * u)
    points.setXYZ(k, 0.087 * u * (1 - 0.055 * t ** 4), 0.024 - 0.01 * u * u - 0.01 * t, base + t * (tip - base))
  }
  bill.computeVertexNormals()
  const rows = paint(256, 128, (c) => {
    c.fillStyle = "#192948"
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = "#354564"
    for (let y = 77; y < 128; y += 9) for (let x = 0; x < 256; x += 5) c.fillRect(x, y, 3, 1.5)
    grain(c, 27)
  })
  hat.add(new THREE.Mesh(bill, new THREE.MeshStandardMaterial({ map: rows })))
  const lining = new THREE.Mesh(bill, new THREE.MeshStandardMaterial({ color: "#0e1a30", side: THREE.DoubleSide }))
  lining.position.y = -0.003
  hat.add(lining)
  const piping: Point[] = []
  for (let n = 0; n <= 14; n++) {
    const u = Math.cos(n * Math.PI / 14)
    piping.push([0.0822 * u, 0.0125 - 0.01 * u * u, 0.103 + 0.08 * Math.sqrt(1 - u * u)])
  }
  wire(hat, piping, 0.0021, "#15223a")
  sunglasses(hat)
}
