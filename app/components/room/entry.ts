import { hicksCassette } from "./hicks-cassette"
import * as THREE from "three"
import { box, cylinder, face, grain, group, paint, random, shadow, wire, wood } from "./kit"

const black = "#1b191d"
const cream = "#eed8ae"
const brass = "#cda16b"
const half = Math.PI / 2

// A graduated lip around the glass, leaving the score feed unobstructed.
function bezel(tv: THREE.Group) {
  const profile = [
    [0.288, 0.216, 0.018, 0],
    [0.3, 0.228, 0.03, 0.012],
    [0.312, 0.24, 0.042, 0.016],
    [0.321, 0.249, 0.045, 0.012],
    [0.329, 0.257, 0.046, -0.006],
  ]
  const verts: number[] = []
  const indices: number[] = []
  const count = 32
  profile.forEach(([w, h, r, z], row) => {
    for (let i = 0; i < count; i++) {
      const quadrant = Math.floor(i / 8)
      const theta = half * (quadrant + (i % 8) / 7)
      verts.push(
        (quadrant === 0 || quadrant === 3 ? 1 : -1) * (w - r) + r * Math.cos(theta),
        (quadrant < 2 ? 1 : -1) * (h - r) + r * Math.sin(theta),
        z,
      )
      if (!row) continue
      const a = count * (row - 1) + i
      const b = count * (row - 1) + ((i + 1) % count)
      indices.push(a, a + count, b, b, a + count, b + count)
    }
  })
  const rim = new THREE.BufferGeometry()
  rim.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3))
  rim.setIndex(indices)
  rim.computeVertexNormals()
  tv.add(new THREE.Mesh(rim, new THREE.MeshStandardMaterial({ color: "#36312d", roughness: 0.37 })))
}

function television(tv: THREE.Group, scores: THREE.Material, walnut: THREE.Material, metal: THREE.Material) {
  hicksCassette(tv)
  box(tv, 0.075, 0, -0.273, 0.868, 0.59, 0.5, walnut, 0.03)
  box(tv, 0.075, 0, -0.025, 0.832, 0.552, 0.03, brass, 0.014)
  box(tv, 0.075, 0, -0.016, 0.82, 0.541, 0.024, black, 0.012)
  face(tv, 0, 0, 0, 0.58, 0.435, scores)
  bezel(tv)
  for (const x of [-0.22, 0.37]) box(tv, x, -0.32, -0.235, 0.077, 0.057, 0.285, black, 0.008)
  shadow(tv, 0.075, -0.348, -0.23, 1.23, 0.7, 0.86)

  // Tuning verniers, knurled channel selectors, speaker slots and tally.
  box(tv, 0.405, 0, -0.003, 0.14, 0.521, 0.011, "#504739", 0.005)
  for (const y of [0.179, 0.039]) {
    cylinder(tv, 0.405, y, 0.008, 0.059, 0.012, metal, 36).rotation.x = half
    cylinder(tv, 0.405, y, 0.016, 0.055, 0.008, black, 36).rotation.x = half
    for (let i = 0; i < 14; i++) {
      const t = i * 0.403 - 2.62
      box(tv, 0.405 + 0.048 * Math.sin(t), y + 0.048 * Math.cos(t), 0.021, 0.0035, 0.009, 0.003, cream).rotation.z = -t
    }
    cylinder(tv, 0.405, y, 0.029, 0.036, 0.024, metal, 32).rotation.x = half
    cylinder(tv, 0.405, y, 0.036, 0.031, 0.017, black, 32).rotation.x = half
    box(tv, 0.405, y, 0.05, 0.015, 0.065, 0.014, brass, 0.003).rotation.z = y > 0.1 ? 0.38 : -0.74
  }
  for (let i = 0; i < 13; i++) box(tv, 0.405, -0.051 - 0.0125 * i, 0.005, 0.113, 0.007, 0.007, black)
  cylinder(tv, 0.369, -0.232, 0.012, 0.01, 0.014, new THREE.MeshBasicMaterial({ color: "#ff531d" }), 12).rotation.x = half
  box(tv, 0.433, -0.232, 0.011, 0.044, 0.019, 0.018, metal, 0.003)

  const aerial = group(tv, 0.075, 0.301, -0.303)
  cylinder(aerial, 0, 0.007, 0, 0.079, 0.027, black, 24, 0.045)
  for (const s of [-1, 1]) {
    const rod = group(aerial, 0.022 * s, 0.019)
    rod.rotation.z = s < 0 ? 0.68 : -0.52
    cylinder(rod, 0, 0.099, 0, 0.005, 0.2, metal, 10)
    cylinder(rod, 0, 0.285, 0, 0.0031, 0.172, metal, 10)
    cylinder(rod, 0, 0.371, 0, 0.007, 0.014, black, 10)
  }
  wire(
    tv,
    [
      [0.412, -0.12, -0.509],
      [0.477, -0.258, -0.535],
      [0.58, -0.355, -0.572],
      [0.621, -0.94, -0.549],
      [0.423, -1.043, -0.515],
    ],
    0.005,
    black,
  )
}

function plant(parent: THREE.Group) {
  const pot = group(parent, -0.535, 0.7, 0.37)
  shadow(pot, 0, 0.001, 0, 0.36, 0.33)
  cylinder(pot, 0, 0.014, 0, 0.119, 0.024, "#813e2d", 32, 0.125)
  cylinder(pot, 0, 0.119, 0, 0.082, 0.19, "#bf6040", 32, 0.114)
  cylinder(pot, 0, 0.192, 0, 0.124, 0.045, "#d27851", 32)
  cylinder(pot, 0, 0.216, 0, 0.108, 0.005, "#34251e", 28)
  const rand = random(1726)
  // Each leaf curls out from the rosette, folded along a lighter midrib.
  const shades = ["#426940", "#8aa34c", "#538154"].map(
    (color) => new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.54 }),
  )
  for (let i = 0; i < 14; i++) {
    const fan = group(pot, 0, 0.215)
    fan.rotation.y = i * 2.4
    const length = 0.27 + rand() * 0.22
    const verts: number[] = []
    const indices: number[] = []
    for (let j = 0; j <= 10; j++) {
      const u = j / 10
      const w = 0.029 * Math.sin(0.15 + u * 2.99)
      const y = (u - u * u * i * 0.045) * length
      const z = 0.006 * i + u * u * i * 0.009
      verts.push(-w, y, z, 0, y, z + w * 0.55, w, y, z)
      if (!j) continue
      const n = j * 3
      indices.push(n - 3, n - 2, n, n, n - 2, n + 1, n - 2, n - 1, n + 1, n + 1, n - 1, n + 2)
    }
    const blade = new THREE.BufferGeometry()
    blade.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3))
    blade.setIndex(indices)
    blade.computeVertexNormals()
    fan.add(new THREE.Mesh(blade, shades[i % shades.length]))
  }
}

function mediaStand(parent: THREE.Group, walnut: THREE.Material, metal: THREE.Material) {
  shadow(parent, 0, 0.003, 0.388, 2.18, 1.04, 0.9)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const leg = group(parent, sx * 0.65, 0, 0.372 + sz * 0.234)
      leg.rotation.z = sx * 0.142
      cylinder(leg, 0, 0.122, 0, 0.019, 0.238, walnut, 12, 0.033)
      cylinder(leg, 0, 0.019, 0, 0.02, 0.036, metal, 12)
    }
  box(parent, 0, 0.681, 0.365, 1.59, 0.038, 0.63, walnut, 0.007)
  box(parent, 0, 0.258, 0.365, 1.554, 0.037, 0.61, walnut)
  box(parent, 0, 0.47, 0.074, 1.548, 0.394, 0.044, "#3e2820")
  for (const x of [-0.76, -0.296, 0.296, 0.76]) box(parent, x, 0.47, 0.365, 0.034, 0.39, 0.602, walnut)
  for (const s of [-1, 1]) {
    box(parent, 0.528 * s, 0.47, 0.634, 0.422, 0.38, 0.037, "#482d20")
    for (let n = -9; n <= 9; n++) box(parent, 0.528 * s + n * 0.022, 0.47, 0.655, 0.015, 0.378, 0.021, walnut, 0.004)
    cylinder(parent, 0.37 * s, 0.47, 0.674, 0.022, 0.023, metal, 16).rotation.x = half
  }
  // Video deck on the upper shelf, with striped tape cases below.
  box(parent, 0, 0.474, 0.38, 0.577, 0.023, 0.566, walnut)
  box(parent, -0.014, 0.548, 0.445, 0.498, 0.116, 0.39, black, 0.012)
  box(parent, -0.08, 0.557, 0.642, 0.29, 0.042, 0.008, "#413d3a")
  box(parent, -0.08, 0.56, 0.647, 0.265, 0.009, 0.004, black)
  for (let i = 0; i < 6; i++) box(parent, 0.092 + i * 0.02, 0.529, 0.644, 0.016, 0.012, 0.008, i === 5 ? "#bd532e" : brass)
  for (let i = 0; i < 14; i++) {
    const x = -0.247 + i * 0.036
    const z = 0.52 + Math.sin(i * 11) * 0.021
    box(parent, x, 0.364, z, 0.034, 0.175, 0.21, [black, "#75302e", "#213637", "#463f56"][i % 4])
    box(parent, x, 0.379, z + 0.106, 0.023, 0.114, 0.003, i % 3 ? cream : "#e8974f")
    box(parent, x, 0.408, z + 0.108, 0.011, 0.047, 0.002, "#483634")
  }
  const remote = group(parent, 0.615, 0.705, 0.442)
  remote.rotation.y = -0.45
  shadow(remote, 0, -0.003, 0, 0.113, 0.251)
  box(remote, 0, 0.009, 0, 0.058, 0.027, 0.197, black, 0.008)
  for (let i = 0; i < 21; i++)
    cylinder(remote, (i % 3) * 0.015 - 0.015, 0.024, Math.floor(i / 3) * 0.023 - 0.072, 0.005, 0.007, i ? cream : "#cc352d", 8)
  plant(parent)
}

// A small screen print of Ararat over the antenna.
function print(parent: THREE.Group) {
  const art = group(parent, 0, 2.226, 0.057)
  box(art, 0, 0, -0.021, 1.225, 0.64, 0.049, "#36241c", 0.007)
  box(art, 0, 0, 0.004, 1.19, 0.606, 0.004, cream)
  const map = paint(1024, 448, (c) => {
    const rand = random(1007)
    const sky = c.createLinearGradient(0, 0, 0, 448)
    sky.addColorStop(0, "#276675")
    sky.addColorStop(0.7, "#eda878")
    c.fillStyle = sky
    c.fillRect(0, 0, 1024, 448)
    c.fillStyle = "#ffd484"
    c.beginPath()
    c.arc(766, 131, 81, 0, Math.PI * 2)
    c.fill()
    const ridge = (heights: number[], color: string) => {
      c.beginPath()
      c.moveTo(0, 448)
      for (let i = 0; i < heights.length - 1; i++) {
        for (let j = 0; j < 32; j++) {
          c.lineTo(((i + j / 32) * 1024) / (heights.length - 1), THREE.MathUtils.lerp(heights[i], heights[i + 1], j / 32) + rand() * 6)
        }
      }
      c.lineTo(1024, 448)
      c.fillStyle = color
      c.fill()
    }
    ridge([318, 295, 250, 164, 231, 262, 217, 175, 95, 84, 150, 214, 231, 263, 279, 292, 301], "#fff3d5")
    ridge([325, 302, 266, 182, 237, 267, 234, 178, 124, 112, 173, 222, 239, 278, 290, 305, 326], "#735c79")
    ridge([320, 298, 286, 206, 266, 295, 248, 217, 220, 130, 206, 255, 289, 299, 309, 321, 334], "#413a5d")
    ridge([322, 315, 352, 313, 339, 308, 349, 321, 314, 340, 326, 320, 325], "#c85e39")
    ridge([359, 344, 370, 378, 347, 370, 395, 382, 368, 350], "#7b2d33")
    ridge([379, 395, 404, 428, 412, 394, 387, 379], "#213e46")
    grain(c, 38)
  })
  face(art, 0, 0, 0.007, 1.077, 0.471, new THREE.MeshStandardMaterial({ map }))
}

function carKey(keys: THREE.Group) {
  const chrome = new THREE.MeshStandardMaterial({ color: "#e2e6e5", metalness: 0.51, roughness: 0.23 })
  const fob = group(keys, -0.015, -0.014, 0.017)
  fob.rotation.z = -0.32
  fob.rotation.y = -0.19
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0021, 8, 24), chrome)
  loop.position.set(0, 0.001, -0.008)
  loop.rotation.y = 1.14
  fob.add(loop)

  // Satin metal lip, rubber housing, raised buttons and the emergency key.
  box(fob, 0, -0.046, 0, 0.046, 0.078, 0.021, chrome, 0.01)
  box(fob, 0, -0.046, 0.003, 0.042, 0.075, 0.021, "#191c24", 0.01)
  const icons = paint(128, 256, (c) => {
    c.strokeStyle = cream
    c.lineWidth = 6
    for (const y of [30, 91]) {
      c.fillStyle = "#393c43"
      c.fillRect(5, y - 27, 118, 55)
      c.fillStyle = "#f9f7eb"
      c.fillRect(45, y - 2, 38, 23)
      c.beginPath()
      c.arc(y === 30 ? 64 : 86, y - 3, 12, Math.PI, Math.PI * 2)
      c.stroke()
      c.fillStyle = black
      c.fillRect(61, y + 4, 6, 10)
    }
    c.fillStyle = "#393c43"
    c.fillRect(5, 126, 118, 54)
    c.beginPath()
    c.moveTo(30, 165)
    c.lineTo(30, 149)
    c.lineTo(43, 148)
    c.lineTo(52, 137)
    c.lineTo(76, 137)
    c.lineTo(85, 149)
    c.lineTo(98, 149)
    c.lineTo(98, 165)
    c.closePath()
    c.moveTo(84, 149)
    c.lineTo(100, 133)
    c.stroke()
    c.fillStyle = "#d33c2e"
    c.fillRect(5, 189, 118, 53)
    c.fillStyle = "#fff3e3"
    c.textAlign = "center"
    c.font = "bold 29px Arial"
    c.fillText("PANIC", 64, 226)
  })
  face(fob, 0, -0.046, 0.0137, 0.028, 0.056, new THREE.MeshStandardMaterial({ map: icons, alphaTest: 0.5 }))
  box(fob, 0, -0.107, 0, 0.012, 0.049, 0.005, chrome, 0.0018)
  box(fob, 0.001, -0.105, 0.0026, 0.0021, 0.041, 0.0005, "#767574")
  for (let i = 0; i < 6; i++) {
    box(fob, -0.006, -0.088 - i * 0.0066, 0, i % 3 ? 0.006 : 0.003, 0.005, 0.004, chrome).rotation.z = 0.4
  }
}

function entryway(door: THREE.Group, metal: THREE.Material, walnut: THREE.Material) {
  // The luminous surface sits in front of the existing baseboard so the same
  // wall works with both a closed door and the transition to the street.
  const outside = paint(128, 256, (c) => {
    const light = c.createRadialGradient(64, 108, 31, 64, 125, 156)
    light.addColorStop(0, "#fffef4")
    light.addColorStop(0.71, "#fff0cd")
    light.addColorStop(1, "#ecb977")
    c.fillStyle = light
    c.fillRect(0, 0, 128, 256)
  })
  face(door, 0, 1.149, 0.068, 1.074, 2.263, new THREE.MeshBasicMaterial({ map: outside, toneMapped: false }))
  box(door, 0, 0.014, 0.121, 1.248, 0.028, 0.197, walnut, 0.006)
  for (const s of [-1, 1]) {
    box(door, 0.608 * s, 1.15, 0.057, 0.142, 2.3, 0.115, "#ddc4a2")
    box(door, 0.609 * s, 0.121, 0.083, 0.184, 0.242, 0.16, cream, 0.006)
    for (const x of [0.552, 0.576, 0.645, 0.666]) box(door, x * s, 1.254, 0.117, 0.019, 2.034, 0.034, cream, 0.008)
    box(door, 0.607 * s, 2.356, 0.077, 0.167, 0.174, 0.148, cream, 0.008)
    for (const [radius, z, color] of [
      [0.063, 0.153, "#b99573"],
      [0.055, 0.159, cream],
      [0.037, 0.165, "#c7ad88"],
      [0.031, 0.171, cream],
    ] as const) {
      cylinder(door, 0.607 * s, 2.356, z, radius, 0.009, color, 24).rotation.x = half
    }
  }
  box(door, 0, 2.353, 0.062, 1.074, 0.16, 0.118, "#e0c6a3")
  box(door, 0, 2.287, 0.113, 1.055, 0.024, 0.037, cream, 0.005)
  box(door, 0, 2.452, 0.072, 1.419, 0.046, 0.141, "#c9ae89", 0.008)
  box(door, 0, 2.489, 0.082, 1.495, 0.039, 0.165, cream, 0.008)

  const pivot = group(door, 0.537, 0, 0.165, "doorLeaf")
  const leaf = group(pivot, -0.537, 0, -0.038)
  box(leaf, 0, 1.149, 0, 1.074, 2.247, 0.072, "#642f25", 0.004)
  for (const s of [-1, 1])
    for (const [y, h] of [
      [0.49, 0.705],
      [1.409, 0.824],
      [2.018, 0.274],
    ]) {
      const x = 0.229 * s
      box(leaf, x, y, 0.037, 0.392, h, 0.009, "#40231d")
      box(leaf, x, y, 0.04, 0.329, h - 0.063, 0.041, "#87513c", 0.018)
      for (const i of [-1, 1]) {
        box(leaf, x + i * 0.186, y, 0.044, 0.021, h, 0.026, "#9a5b40", 0.009)
        box(leaf, x, y + i * (h / 2 - 0.01), 0.044, 0.356, 0.022, 0.026, "#9a5b40", 0.009)
      }
    }
  for (const y of [0.298, 1.15, 2.031]) cylinder(door, 0.537, y, 0.166, 0.009, 0.128, metal, 12)
  cylinder(leaf, 0, 1.557, 0.048, 0.023, 0.022, metal).rotation.x = half
  cylinder(leaf, 0, 1.557, 0.061, 0.012, 0.006, black).rotation.x = half
  box(leaf, -0.397, 0.921, 0.064, 0.076, 0.229, 0.016, metal, 0.008)
  cylinder(leaf, -0.397, 0.977, 0.087, 0.018, 0.041, metal).rotation.x = half
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 20, 14), metal)
  knob.position.set(-0.397, 0.977, 0.124)
  leaf.add(knob)
  cylinder(leaf, -0.397, 0.864, 0.074, 0.01, 0.006, black, 16).rotation.x = half
  box(leaf, -0.397, 0.854, 0.074, 0.011, 0.019, 0.006, black)
  // A polished letter slot at the middle rail.
  box(leaf, 0, 0.926, 0.05, 0.307, 0.084, 0.023, metal, 0.008)
  box(leaf, 0, 0.926, 0.066, 0.27, 0.048, 0.008, "#452e20", 0.003)
  box(leaf, 0, 0.929, 0.072, 0.261, 0.038, 0.006, brass)

  // Wooden peg rail with a key, split ring and woven tricolour fob.
  const rail = group(door, -0.92, 1.449, 0.049, "keys")
  box(rail, 0, 0, 0, 0.384, 0.089, 0.061, walnut, 0.008)
  for (const x of [-0.132, 0, 0.132]) {
    wire(
      rail,
      [
        [x, 0, 0.028],
        [x, -0.031, 0.081],
        [x, -0.023, 0.123],
        [x, 0.004, 0.13],
      ],
      0.007,
      metal,
    )
  }
  const keys = group(rail, 0, -0.061, 0.089)
  keys.rotation.z = 0.039
  keys.add(new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.002, 6, 24), metal))
  carKey(keys)
  cylinder(keys, -0.006, -0.03, 0, 0.013, 0.006, metal, 16).rotation.x = half
  box(keys, -0.006, -0.056, 0, 0.008, 0.049, 0.006, metal)
  for (let i = 0; i < 3; i++) {
    box(keys, -0.013, -0.059 - i * 0.008, 0, 0.012, 0.005, 0.005, metal)
    box(keys, 0.01 + i * 0.009, -0.06, 0.007, 0.009, 0.085, 0.007, ["#b52725", "#24489a", "#f78023"][i])
  }
  const coir = paint(512, 288, (c) => {
    c.fillStyle = "#b87946"
    c.fillRect(0, 0, 512, 288)
    c.strokeStyle = "#34261f"
    for (const pad of [15, 36]) {
      c.lineWidth = pad === 15 ? 12 : 4
      c.strokeRect(pad, pad, 512 - 2 * pad, 288 - 2 * pad)
    }
    for (let i = 0; i < 3; i++) {
      c.strokeStyle = i === 1 ? "#80341f" : "#362f2b"
      c.lineWidth = 9
      c.beginPath()
      c.moveTo(166 + i * 90, 78)
      c.lineTo(211 + i * 90, 144)
      c.lineTo(166 + i * 90, 210)
      c.lineTo(121 + i * 90, 144)
      c.closePath()
      c.stroke()
    }
    grain(c, 108)
  })
  box(door, 0, 0.008, 0.557, 0.923, 0.016, 0.53, "#3a2b1c", 0.004)
  face(
    door,
    0,
    0.017,
    0.557,
    0.916,
    0.516,
    new THREE.MeshStandardMaterial({ map: coir, bumpMap: coir, bumpScale: 0.005, roughness: 1 }),
  ).rotation.x = -half
}

export function buildEntry(wall: THREE.Group, scores: THREE.Material) {
  const walnut = wood("#864c2c")
  const metal = new THREE.MeshStandardMaterial({ color: "#edc07c", metalness: 0.46, roughness: 0.29 })
  const tv = group(wall, -1.03, 0, 0, "tv")
  television(group(tv, -0.07, 1.05, 0.62), scores, walnut, metal)
  mediaStand(tv, walnut, metal)
  print(tv)
  entryway(group(wall, 0.83, 0, 0, "door"), metal, walnut)
}
