import * as THREE from "three"
import { buildPod } from "./ipod"
import { box, cylinder, face, group, paint, shadow, wire, wood } from "./kit"

const ink = "#21242b"
const paper = "#f0e9d6"
const putty = "#b5afa3"
const teal = "#225455"
const platinum = "#d7d2c4"
const halfPi = Math.PI / 2

const alloy = (color: string) => new THREE.MeshStandardMaterial({ color, metalness: 0.38, roughness: 0.32 })

// A single enamel badge shared by the bezel, base unit, keyboard and mouse.
function ibmBadge() {
  const map = paint(304, 140, (c) => {
    c.fillStyle = "#efece3"
    c.fillRect(0, 0, 304, 140)
    c.fillStyle = "#104596"
    const stripes = [
      [0, 52, 60, 135, 154, 202, 230, 278],
      [0, 52, 60, 145, 154, 208, 224, 278],
      [13, 39, 73, 99, 120, 148, 167, 213, 219, 265],
      [13, 39, 73, 141, 167, 265],
      [13, 39, 73, 141, 167, 193, 196, 236, 239, 265],
      [13, 39, 73, 99, 120, 148, 167, 193, 202, 230, 239, 265],
      [0, 52, 60, 145, 154, 193, 207, 225, 239, 278],
      [0, 52, 60, 135, 154, 193, 213, 219, 239, 278],
    ]
    stripes.forEach((row, i) => {
      for (let j = 0; j < row.length; j += 2) c.fillRect(13 + row[j], 13 + i * 15, row[j + 1] - row[j], 10)
    })
  })
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#777777", roughness: 0.46 })
}

// Cross sections from the lip against the glass, around the rolled front
// edge, all the way back to the narrow neck of the picture tube.
function crtShell(parent: THREE.Group, silver: THREE.Material) {
  const positions: number[] = []
  const indices: number[] = []
  const uv: number[] = []
  const arcSteps = 6
  const ring = (arcSteps + 1) * 4
  const profile = [
    // half width, half height, radius, depth, vertical offset
    [0.214, 0.161, 0.013, 0.175, 0],
    [0.218, 0.165, 0.017, 0.186, 0],
    [0.223, 0.17, 0.019, 0.19, 0],
    [0.257, 0.213, 0.034, 0.193, -0.012],
    [0.266, 0.221, 0.039, 0.188, -0.012],
    [0.27, 0.225, 0.04, 0.176, -0.012],
    [0.27, 0.225, 0.04, 0.107, -0.012],
    [0.265, 0.218, 0.036, 0.09, -0.012],
    [0.259, 0.212, 0.036, 0.083, -0.012],
    [0.244, 0.192, 0.034, -0.035, -0.005],
    [0.175, 0.153, 0.024, -0.21, 0],
    [0.169, 0.148, 0.02, -0.26, 0],
    [0.159, 0.138, 0.022, -0.27, 0],
  ]
  profile.forEach(([w, h, r, z, y], i) => {
    for (let j = 0; j < ring; j++) {
      const corner = Math.floor(j / (arcSteps + 1))
      const angle = (corner + (j % (arcSteps + 1)) / arcSteps) * halfPi
      positions.push(
        (corner === 0 || corner === 3 ? 1 : -1) * (w - r) + r * Math.cos(angle),
        y + (corner < 2 ? 1 : -1) * (h - r) + r * Math.sin(angle),
        z,
      )
      uv.push(j / ring, i / (profile.length - 1))
      if (i === 0) continue
      const a = (i - 1) * ring + j
      const b = (i - 1) * ring + ((j + 1) % ring)
      indices.push(a, a + ring, b, b, a + ring, b + ring)
    }
  })
  const casing = new THREE.BufferGeometry()
  casing.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  casing.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  casing.setIndex(indices)
  casing.computeVertexNormals()
  parent.add(new THREE.Mesh(casing, silver))
}

function monitor(top: THREE.Group, silver: THREE.Material, light: THREE.Material, badge: THREE.Material) {
  const tube = group(top, 0, 0.4, 0, "computer")
  // The compositor projects the mounted desktop onto the front at z = .18.
  box(tube, 0, 0, 0.155, 0.444, 0.34, 0.05, "#111925", 0.019)
  crtShell(tube, silver)
  box(tube, 0, 0, -0.266, 0.33, 0.287, 0.019, putty, 0.009)
  for (let n = 0; n < 28; n++) box(tube, (n - 13.5) * 0.013, 0.198, 0.023, 0.005, 0.004, 0.092, ink).rotation.x = -0.11
  for (const side of [-1, 1]) {
    for (let n = 0; n < 12; n++) {
      box(tube, side * 0.251, 0.066 + 0.007 * n, 0.021, 0.005, 0.003, 0.077, ink).rotation.y = side * 0.126
    }
  }
  box(tube, 0, -0.197, 0.193, 0.079, 0.038, 0.004, "#716f69", 0.002)
  face(tube, 0, -0.197, 0.1954, 0.075, 0.0345, badge)
  box(tube, 0.117, -0.198, 0.194, 0.096, 0.014, 0.004, ink, 0.002)
  for (let n = 0; n < 4; n++) box(tube, 0.084 + n * 0.022, -0.198, 0.196, 0.017, 0.009, 0.006, silver, 0.002)
  cylinder(tube, 0.199, -0.198, 0.194, 0.017, 0.004, ink).rotation.x = halfPi
  cylinder(tube, 0.199, -0.198, 0.197, 0.014, 0.005, silver).rotation.x = halfPi
  box(tube, 0.199, -0.198, 0.2, 0.003, 0.009, 0.001, light)
  for (let n = 0; n < 14; n++) box(tube, -0.21 + 0.006 * n, -0.198, 0.193, 0.0023, 0.023, 0.002, ink)
  cylinder(tube, 0, -0.255, -0.02, 0.175, 0.01, putty, 40).scale.z = 0.83
  cylinder(tube, 0, -0.241, -0.02, 0.173, 0.021, silver, 40, 0.136).scale.z = 0.83
  wire(
    tube,
    [
      [0, -0.1, -0.27],
      [0.06, -0.25, -0.34],
      [0.16, -0.315, -0.387],
      [0.186, -0.33, -0.275],
    ],
    0.006,
    ink,
  )
}

// Low horizontal system unit with twin 5¼-inch drives and twist latches.
function systemUnit(top: THREE.Group, badge: THREE.Material, light: THREE.Material) {
  const pc = group(top, 0, 0, 0, "computer")
  shadow(pc, 0, 0.001, -0.045, 0.95, 0.69)
  for (const x of [-0.213, 0.213]) box(pc, x, 0.006, -0.042, 0.042, 0.012, 0.386, ink)
  box(pc, 0, 0.075, -0.061, 0.535, 0.13, 0.443, platinum, 0.005)
  box(pc, 0, 0.074, 0.16, 0.531, 0.127, 0.008, "#625e54")
  box(pc, 0, 0.074, 0.171, 0.534, 0.128, 0.019, "#bfb9a8", 0.004)
  box(pc, -0.146, 0.074, 0.181, 0.207, 0.104, 0.004, "#8f8b7e")
  for (let i = 0; i < 32; i++) box(pc, -0.245 + 0.0064 * i, 0.074, 0.184, 0.0037, 0.106, 0.007, platinum)
  box(pc, -0.178, 0.097, 0.188, 0.131, 0.046, 0.005, ink)
  face(pc, -0.211, 0.097, 0.191, 0.059, 0.027, badge)
  const plate = paint(240, 124, (c) => {
    c.fillStyle = "#202326"
    c.fillRect(0, 0, 240, 124)
    c.fillStyle = "#e9e3d8"
    c.font = "43px Arial"
    c.fillText("Personal", 8, 52)
    c.fillText("Computer", 8, 102)
  })
  face(pc, -0.148, 0.097, 0.191, 0.061, 0.031, new THREE.MeshStandardMaterial({ map: plate }))
  for (const x of [0.032, 0.181]) {
    box(pc, x, 0.074, 0.182, 0.145, 0.101, 0.014, "#151515", 0.004)
    box(pc, x, 0.074, 0.189, 0.139, 0.095, 0.005, "#313132", 0.002)
    box(pc, x, 0.076, 0.192, 0.134, 0.012, 0.002, "#060608")
    box(pc, x - 0.053, 0.104, 0.192, 0.015, 0.005, 0.002, x > 0.1 ? "#592426" : light)
    const latch = group(pc, x + 0.018, 0.093, 0.198)
    latch.rotation.z = x > 0.1 ? halfPi : 0
    cylinder(latch, 0, 0, 0, 0.011, 0.014, ink).rotation.x = halfPi
    box(latch, 0, -0.012, 0.007, 0.013, 0.043, 0.013, "#68655f", 0.003)
  }
  const side = group(pc, 0.268, 0.076, -0.085)
  side.rotation.y = halfPi
  for (let i = 0; i < 18; i++) box(side, -0.14 + i * 0.009, 0, 0, 0.003, 0.082, 0.001, "#605c52")
  box(side, 0.126, 0, 0, 0.049, 0.056, 0.004, ink)
  box(side, 0.126, 0, 0.005, 0.036, 0.044, 0.011, "#ae3925", 0.004).rotation.x = 0.19
}

// A translucent 3½-inch disk left beside the mouse.
function diskette(top: THREE.Group, silver: THREE.Material) {
  const disk = group(top, 0.501, 0, 0.274, "computer")
  disk.rotation.y = -0.28
  shadow(disk, 0, 0.0004, 0, 0.154, 0.143)
  box(disk, 0, 0.001, 0, 0.09, 0.0015, 0.094, "#329994", 0.0007)
  cylinder(disk, 0, 0.002, 0.003, 0.04, 0.0007, "#174f52", 36)
  const shell = new THREE.MeshStandardMaterial({ color: "#65dedb", transparent: true, opacity: 0.48, depthWrite: false })
  box(disk, 0, 0.0029, 0, 0.09, 0.001, 0.094, shell)
  box(disk, -0.004, 0.0036, -0.029, 0.049, 0.0007, 0.036, silver)
  box(disk, 0.009, 0.004, -0.029, 0.009, 0.0003, 0.028, teal)
  const label = paint(288, 160, (c) => {
    c.fillStyle = "#fcf0da"
    c.fillRect(0, 0, 288, 160)
    c.fillStyle = "#234a89"
    c.fillRect(0, 0, 288, 25)
    c.font = "italic bold 38px monospace"
    c.fillText("REPLAY.EXE", 22, 88)
    c.fillRect(20, 99, 248, 2)
  })
  face(disk, 0, 0.0038, 0.023, 0.068, 0.038, new THREE.MeshStandardMaterial({ map: label })).rotation.x = -halfPi
  for (const x of [-0.039, 0.039]) box(disk, x, 0.0037, 0.039, 0.006, 0.0007, 0.006, ink)
}

function peripherals(top: THREE.Group, badge: THREE.Material) {
  const keys = group(top, -0.039, 0, 0.316, "computer")
  keys.rotation.y = -0.061
  shadow(keys, 0, 0.001, 0, 0.64, 0.27)
  box(keys, 0, 0.013, 0, 0.483, 0.023, 0.181, platinum, 0.009)
  face(keys, -0.197, 0.0248, -0.078, 0.032, 0.014, badge).rotation.x = -halfPi
  for (let j = 0; j < 3; j++) box(keys, 0.171 + 0.021 * j, 0.025, -0.077, 0.006, 0.001, 0.004, j ? ink : "#8bb95a")
  box(keys, 0, 0.024, 0, 0.455, 0.007, 0.138, ink)
  // Staggered alphanumeric block, space bar, editing cluster and number pad.
  const units = (count: number) => Array<number>(count).fill(1)
  const rows = [
    units(15),
    [...units(13), 2],
    [1.5, ...units(12), 1.5],
    [1.75, ...units(11), 2.25],
    [2.25, ...units(10), 2.75],
    [1.5, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1],
  ]
  const legends = ["", "~1234567890-=←", "⇥QWERTYUIOP[]", "⇧ASDFGHJKL;'↵", "⇧ZXCVBNM,./⇧"]
  const caps: [string, number, number][] = []
  rows.forEach((widths, row) => {
    const z = row * 0.022 - 0.054
    let x = -0.223
    widths.forEach((size, column) => {
      const width = 0.019 * size
      const modifier = (size > 1 && size < 6) || row === 0
      const color = row === 0 && column === 0 ? "#415f87" : modifier ? putty : "#ede9dc"
      box(keys, x + width / 2, 0.032, z, width - 0.0018, 0.012, 0.018, color)
      if (legends[row]?.[column]) caps.push([legends[row][column], x + width / 2, z])
      x += width
    })
    for (let n = 0; n < 8; n++) {
      const side = n < 3
      const hidden = side && (row === 3 || (row === 4 && n !== 1))
      if (!hidden) box(keys, 0.08 + 0.0186 * n, 0.032, z, 0.0165, 0.012, 0.018, side || !row ? putty : paper)
    }
  })
  const labels = paint(920, 280, (c) => {
    c.fillStyle = ink
    c.textAlign = "center"
    c.font = "bold 15px Arial"
    for (const [key, x, z] of caps) c.fillText(key, 460 + 2000 * x, 145 + 2000 * z)
  })
  face(
    keys,
    0,
    0.0383,
    0,
    0.46,
    0.14,
    new THREE.MeshStandardMaterial({ map: labels, transparent: true, depthWrite: false }),
  ).rotation.x = -halfPi
  wire(
    keys,
    [
      [-0.174, 0.017, -0.089],
      [-0.222, 0.01, -0.105],
      [-0.295, 0.006, -0.189],
      [-0.29, 0.006, -0.57],
      [-0.116, 0.009, -0.696],
      [-0.075, 0.055, -0.584],
    ],
    0.003,
    putty,
  )
  box(top, 0.313, 0.002, 0.292, 0.186, 0.004, 0.235, teal, 0.002).rotation.y = -0.05
  const mouse = group(top, 0.31, 0.005, 0.291, "computer")
  mouse.rotation.y = -0.187
  box(mouse, 0, 0.012, 0, 0.067, 0.024, 0.109, putty, 0.01)
  box(mouse, 0, 0.023, 0.017, 0.067, 0.03, 0.076, platinum, 0.015)
  for (const x of [-0.016, 0.016]) box(mouse, x, 0.025, -0.035, 0.03, 0.013, 0.037, "#888b88", 0.004).rotation.x = -0.12
  face(mouse, 0, 0.0383, 0.023, 0.019, 0.0087, badge).rotation.x = -halfPi
  wire(
    mouse,
    [
      [0, 0.015, -0.056],
      [0.018, 0.01, -0.128],
      [-0.04, 0.006, -0.18],
      [-0.089, 0.004, -0.493],
      [-0.17, 0.004, -0.63],
      [-0.286, 0.047, -0.542],
    ],
    0.003,
    putty,
  )
}

function clickwheel(top: THREE.Group, silver: THREE.Material) {
  const dock = group(top, 0.383, 0, 0.091, "ipod")
  dock.rotation.y = -0.26
  shadow(dock, 0, 0.001, 0, 0.193, 0.115)
  box(dock, 0, 0.014, 0, 0.114, 0.027, 0.079, paper, 0.012)
  buildPod(dock, silver)
}

// Sections of the pressed glass, from the folded lip to the shallow crown.
// The long sides bow out slightly between the rounded ends.
function bankerShade(head: THREE.Group) {
  const sections = [
    // Half width, half depth, corner radius and height above the pivots.
    [0.17, 0.08, 0.036, -0.021],
    [0.174, 0.084, 0.039, -0.023],
    [0.176, 0.086, 0.04, -0.021],
    [0.175, 0.085, 0.04, -0.015],
    [0.171, 0.082, 0.042, 0.012],
    [0.163, 0.075, 0.044, 0.039],
    [0.152, 0.065, 0.044, 0.057],
    [0.139, 0.051, 0.041, 0.07],
    [0.124, 0.034, 0.03, 0.077],
    [0.11, 0.016, 0.014, 0.08],
    [0.088, 0.005, 0.004, 0.081],
  ]
  const vertices: number[] = [], uv: number[] = [], triangles: number[] = []
  const ring = 36
  sections.forEach(([w, d, r, y], i) => {
    for (let j = 0; j < ring; j++) {
      const corner = Math.floor(j / 9)
      const angle = (corner + Math.min(j % 9, 6) / 6) * halfPi
      let x = (corner === 0 || corner === 3 ? 1 : -1) * (w - r) + r * Math.cos(angle)
      let z = (corner < 2 ? 1 : -1) * (d - r) + r * Math.sin(angle)
      if (j % 9 > 6) {
        const t = 1 - 2 * (j % 9 - 6) / 3
        if (corner % 2 === 0) x *= t
        else z *= t
      }
      const bow = 1 - (x / w) ** 2
      vertices.push(x, y + 0.003 * bow, z * (1 + 0.054 * bow))
      uv.push(x / 0.36 + 0.5, (y + 0.023) / 0.107)
      if (i === 0) continue
      const a = (i - 1) * ring + j, b = (i - 1) * ring + (j + 1) % ring
      triangles.push(a, a + ring, b, b, a + ring, b + ring)
    }
  })
  const center = vertices.length / 3
  vertices.push(0, 0.084, 0)
  uv.push(0.5, 1)
  for (let j = 0; j < ring; j++) triangles.push(center, center - ring + (j + 1) % ring, center - ring + j)
  const glass = new THREE.BufferGeometry()
  glass.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3))
  glass.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  glass.setIndex(triangles)
  glass.computeVertexNormals()
  // A green outer layer over the warm milk glass. The center glows through
  // the thinner crown while the edges stay dark and catch the window.
  const emerald = paint(256, 128, c => {
    c.fillStyle = "#013326"
    c.fillRect(0, 0, 256, 128)
    c.scale(1.7, 1)
    const light = c.createRadialGradient(75, 33, 3, 75, 33, 95)
    light.addColorStop(0, "#61bd27")
    light.addColorStop(0.4, "#21a52e")
    light.addColorStop(0.75, "#008033")
    light.addColorStop(1, "#004520")
    c.fillStyle = light
    c.fillRect(0, 0, 151, 121)
  })
  head.add(new THREE.Mesh(glass, new THREE.MeshStandardMaterial({
    map: emerald, emissiveMap: emerald, emissive: "#c2dfbd", metalness: 0.13, roughness: 0.13,
  })))
  const lining = paint(128, 32, c => {
    const light = c.createLinearGradient(0, 0, 128, 0)
    light.addColorStop(0, "#d48635")
    light.addColorStop(0.35, "#ffe094")
    light.addColorStop(0.64, "#fff5c4")
    light.addColorStop(1, "#ffd37b")
    c.fillStyle = light
    c.fillRect(0, 0, 128, 32)
  })
  head.add(new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ map: lining, side: THREE.BackSide })))
}

function lamp(top: THREE.Group, brass: THREE.Material) {
  const base = group(top, -0.795, 0, -0.166)
  const polished = new THREE.MeshStandardMaterial({
    color: "#edbe74", emissive: "#432b10", metalness: 0.73, roughness: 0.22,
  })
  const sphere = new THREE.SphereGeometry(1, 18, 12)
  function ball(parent: THREE.Group, x: number, y: number, z: number, radius: number) {
    const part = new THREE.Mesh(sphere, polished)
    part.position.set(x, y, z)
    part.scale.setScalar(radius)
    parent.add(part)
  }
  shadow(base, 0, 0.001, 0, 0.37, 0.35)
  cylinder(base, 0, 0.004, 0, 0.119, 0.007, ink, 48)
  // Turn the flared foot, stepped shoulder and cylindrical pedestal as one.
  const profile = [
    [0.119, 0.006], [0.12, 0.008], [0.12, 0.032], [0.118, 0.035],
    [0.109, 0.045], [0.104, 0.054], [0.102, 0.06], [0.098, 0.062],
    [0.063, 0.063], [0.059, 0.065], [0.058, 0.071], [0.057, 0.073],
    [0.05, 0.074], [0.038, 0.08], [0.029, 0.09], [0.023, 0.105],
    [0.022, 0.116], [0.022, 0.242], [0.024, 0.246], [0.024, 0.25],
    [0.021, 0.253], [0.012, 0.254], [0.011, 0.262], [0, 0.263],
  ]
  base.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48), polished))
  cylinder(base, 0, 0.115, 0, 0.024, 0.005, brass, 32)
  cylinder(base, 0, 0.257, 0, 0.013, 0.003, brass)
  ball(base, 0, 0.269, 0, 0.0135)
  wire(base, [
    [-0.117, 0.012, 0], [-0.187, 0.007, -0.05], [-0.15, 0.006, -0.236],
    [-0.12, -0.005, -0.314], [-0.14, -0.612, -0.383], [-0.157, -0.67, -0.452],
  ], 0.004, ink)

  // The standard bends behind the glass to meet the two arms of the yoke.
  const stand = group(base)
  stand.rotation.y = 0.24
  wire(stand, [
    [0, 0.269, 0], [0, 0.34, -0.07], [0, 0.359, -0.083],
    [0, 0.38, -0.085], [0, 0.474, -0.085],
  ], 0.0085, polished)
  cylinder(stand, 0, 0.47, -0.085, 0.012, 0.024, brass)
  const head = group(stand, 0, 0.474, 0.024)
  head.rotation.x = -0.37
  bankerShade(head)
  for (const side of [-1, 1]) {
    wire(stand, [
      [0, 0.474, -0.085], [0.145 * side, 0.474, -0.085], [0.181 * side, 0.474, -0.076],
      [0.19 * side, 0.474, -0.046], [0.19 * side, 0.474, 0.024],
    ], 0.005, polished)
    for (const [x, r, length, finish] of [
      [0.173, 0.017, 0.009, brass], [0.18, 0.013, 0.008, polished],
      [0.185, 0.014, 0.003, brass], [0.19, 0.01, 0.008, polished],
    ] as const) cylinder(head, x * side, 0, 0, r, length, finish).rotation.z = halfPi
    ball(head, 0.196 * side, 0, 0, 0.0135)
  }

  cylinder(head, -0.112, -0.006, 0, 0.02, 0.124, "#30231d").rotation.z = halfPi
  cylinder(head, -0.052, -0.006, 0, 0.021, 0.005, brass).rotation.z = halfPi
  const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.13, 5, 20), new THREE.MeshBasicMaterial({ color: "#fff9d6" }))
  bulb.position.set(0.031, -0.006, 0)
  bulb.rotation.z = halfPi
  head.add(bulb)
  group(head, 0.025, -0.047, 0, "deskBulb")

  // Suspend the pull vertically, independent of the reflector's tilt.
  const chain = group(stand, -0.103, 0.45, 0.034)
  cylinder(chain, 0, -0.004, 0, 0.009, 0.012, brass, 16, 0.004)
  cylinder(chain, 0, -0.118, 0, 0.001, 0.224, brass, 6)
  const bead = new THREE.IcosahedronGeometry(0.0025)
  for (let i = 0; i < 32; i++) {
    const link = new THREE.Mesh(bead, polished)
    link.position.y = -0.014 - i * 0.0068
    chain.add(link)
  }
  ball(chain, 0, -0.232, 0, 0.009)
}

// The laptop and mini are separate destinations, each with its own hit group.
function laptop(top: THREE.Group, silver: THREE.Material) {
  const pc = group(top, 0.645, 0, -0.11, "bench")
  pc.rotation.y = 0.08
  shadow(pc, 0, 0.001, 0, 0.54, 0.35)
  box(pc, 0, 0.008, 0, 0.318, 0.014, 0.224, silver, 0.006)
  box(pc, 0, 0.015, -0.041, 0.265, 0.002, 0.105, "#414449", 0.001)
  box(pc, 0, 0.015, 0.061, 0.136, 0.001, 0.083, "#838888")
  box(pc, 0, 0.0155, 0.061, 0.134, 0.001, 0.081, silver)
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 15; j++) {
      if (i === 5 && j > 4 && j < 11) continue
      const space = i === 5 && j === 4
      box(pc, space ? 0 : (j - 7) * 0.0173, 0.016, i * 0.017 - 0.083, space ? 0.119 : 0.0157, 0.0024, 0.015, "#1a1d23")
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) box(pc, s * (0.139 + i * 0.002), 0.0152, -0.04, 0.0008, 0.0007, 0.098, "#626873")
  }
  const lid = group(pc, 0, 0.015, -0.106)
  lid.rotation.x = -0.217
  box(lid, 0, 0.105, 0, 0.318, 0.212, 0.007, silver, 0.003)
  box(lid, 0, 0.105, 0.003, 0.316, 0.21, 0.004, "#111214", 0.002)
  const diagram = paint(800, 500, (c) => {
    c.fillStyle = "#0a2033"
    c.fillRect(0, 0, 800, 500)
    c.fillStyle = "#1d3949"
    for (let i = 0; i < 800; i += 25) {
      c.fillRect(i, 0, 1, 500)
      c.fillRect(0, i, 800, 1)
    }
    c.fillStyle = "#e8e9e6"
    c.fillRect(0, 0, 800, 40)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ["#ef5c4f", "#d8aa35", "#42b888"][i]
      c.beginPath()
      c.arc(23 + i * 26, 20, 8, 0, Math.PI * 2)
      c.fill()
    }
    c.fillStyle = "#f6f7f3"
    c.font = "bold 47px Arial"
    c.fillText("Architecture Studio", 44, 114)
    for (let i = 0; i < 3; i++) {
      const y = 373 - i * 79
      c.strokeStyle = ["#ffb057", "#7ee1ad", "#7dc9ff"][i]
      c.lineWidth = 5
      c.fillStyle = "#12384e"
      c.beginPath()
      c.moveTo(50, y)
      c.lineTo(217, y - 63)
      c.lineTo(384, y)
      c.lineTo(217, y + 63)
      c.closePath()
      c.fill()
      c.stroke()
      c.beginPath()
      c.moveTo(217, y)
      c.lineTo(461, y)
      c.stroke()
      c.font = "bold 32px Arial"
      c.fillStyle = c.strokeStyle
      c.fillText(["GrantDrift", "LLM Output Drift", "DFAH-Bench"][i], 478, y + 9)
    }
  })
  face(lid, 0, 0.109, 0.0053, 0.305, 0.191, new THREE.MeshBasicMaterial({ map: diagram }))
  box(lid, 0, 0.201, 0.0056, 0.034, 0.008, 0.001, ink)
}

function macMini(top: THREE.Group, silver: THREE.Material, light: THREE.Material) {
  const mini = group(top, 0.925, 0, 0.045, "mini")
  mini.rotation.y = 0.08
  shadow(mini, 0, 0.001, 0, 0.23, 0.22)
  cylinder(mini, 0, 0.004, 0, 0.053, 0.008, ink, 48)
  // A vertical extrusion keeps the radii of the four corners independent
  // of the much finer rolled edges along the top and bottom.
  const outline = new THREE.Shape()
  outline.moveTo(-0.04, -0.063)
  outline.lineTo(0.04, -0.063)
  outline.absarc(0.04, -0.04, 0.023, -halfPi, 0, false)
  outline.lineTo(0.063, 0.04)
  outline.absarc(0.04, 0.04, 0.023, 0, halfPi, false)
  outline.lineTo(-0.04, 0.063)
  outline.absarc(-0.04, 0.04, 0.023, halfPi, Math.PI, false)
  outline.lineTo(-0.063, -0.04)
  outline.absarc(-0.04, -0.04, 0.023, Math.PI, 3 * halfPi, false)
  const shell = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline, {
      depth: 0.042,
      bevelSize: 0.0005,
      bevelThickness: 0.0005,
      bevelSegments: 2,
      curveSegments: 6,
    }),
    silver,
  )
  shell.rotation.x = -halfPi
  shell.position.y = 0.0075
  mini.add(shell)
  const mark = paint(192, 192, (c) => {
    c.fillStyle = "#17191c"
    c.beginPath()
    c.moveTo(98, 51)
    c.bezierCurveTo(71, 42, 47, 32, 28, 62)
    c.bezierCurveTo(7, 94, 31, 159, 56, 177)
    c.bezierCurveTo(71, 187, 84, 163, 108, 172)
    c.bezierCurveTo(133, 183, 146, 184, 168, 131)
    c.bezierCurveTo(141, 119, 130, 81, 161, 58)
    c.bezierCurveTo(141, 32, 119, 41, 98, 51)
    c.fill()
    c.beginPath()
    c.moveTo(96, 41)
    c.bezierCurveTo(95, 20, 113, 6, 132, 4)
    c.bezierCurveTo(130, 22, 118, 40, 96, 41)
    c.fill()
  })
  face(mini, 0, 0.0502, 0, 0.051, 0.051, new THREE.MeshStandardMaterial({ map: mark, alphaTest: 0.5 })).rotation.x = -halfPi
  for (const x of [-0.035, -0.017]) {
    box(mini, x, 0.028, 0.0633, 0.0108, 0.0048, 0.0037, "#65676a", 0.0018)
    box(mini, x, 0.028, 0.0641, 0.0095, 0.0037, 0.0035, "#121419", 0.0017)
    box(mini, x, 0.028, 0.066, 0.006, 0.00065, 0.0004, "#93999b")
  }
  cylinder(mini, 0.035, 0.028, 0.064, 0.0036, 0.0018, "#373c40").rotation.x = halfPi
  cylinder(mini, 0.035, 0.028, 0.065, 0.0022, 0.0005, "#111319").rotation.x = halfPi
  cylinder(mini, 0.018, 0.028, 0.064, 0.0014, 0.0016, light).rotation.x = halfPi
  wire(
    mini,
    [
      [0.02, 0.024, -0.063],
      [0.02, 0.019, -0.116],
      [-0.028, 0.005, -0.208],
      [-0.015, 0.006, -0.456],
      [-0.018, -0.025, -0.531],
      [0, -0.61, -0.548],
    ],
    0.003,
    ink,
  )

  const note = group(mini, -0.006, 0.001, 0.128)
  note.rotation.y = 0.073
  const label = paint(256, 228, (c) => {
    c.fillStyle = "#fae588"
    c.fillRect(0, 0, 256, 228)
    c.fillStyle = "#1e315f"
    c.font = "italic bold 60px Arial"
    c.fillText("RAF OS", 16, 154, 221)
    c.beginPath()
    c.moveTo(124, 88)
    c.lineTo(129, 25)
    c.lineTo(107, 52)
    c.moveTo(129, 25)
    c.lineTo(150, 55)
    c.lineWidth = 7
    c.strokeStyle = c.fillStyle
    c.stroke()
  })
  face(note, 0, 0, 0, 0.085, 0.076, new THREE.MeshStandardMaterial({ map: label })).rotation.x = -halfPi
}

function parkingTicket(top: THREE.Group) {
  const slips = group(top, 0.51, 0, 0.288, "parking")
  const receipt = group(slips, -0.044, 0, -0.018)
  receipt.rotation.y = 0.143
  const ticket = group(slips, 0.019, 0.0012, 0.011)
  ticket.rotation.y = -0.123
  const thermal = paint(240, 624, (c) => {
    c.fillStyle = "#fffdf4"
    c.fillRect(0, 0, 240, 624)
    c.fillStyle = ink
    c.textAlign = "center"
    c.font = "bold 35px monospace"
    c.fillText("NYC DOT", 120, 56)
    c.font = "bold 21px monospace"
    c.fillText("PARKING RECEIPT", 120, 87)
    c.font = "16px monospace"
    c.fillText("BROOKLYN", 120, 121)
    c.fillRect(14, 144, 212, 2)
    c.textAlign = "left"
    c.fillText("EXPIRES", 15, 184)
    c.font = "bold 43px monospace"
    c.fillText("9:00 AM", 15, 236)
    c.font = "18px monospace"
    c.fillText("1 HR", 15, 281)
    c.fillText("PAID", 15, 314)
    c.fillRect(14, 340, 212, 2)
    c.fillText("KEEP FOR RECORDS", 15, 379)
    for (let i = 0; i < 48; i++) c.fillRect(23 + i * 4, 483, 1 + (i % 3), 77)
  })
  const notice = paint(424, 880, (c) => {
    c.fillStyle = "#ff8025"
    c.fillRect(0, 0, 424, 880)
    c.fillStyle = c.strokeStyle = "#281b19"
    c.lineWidth = 4
    c.strokeRect(14, 14, 396, 852)
    c.textAlign = "center"
    c.font = "900 79px Arial"
    c.fillText("NYC", 212, 99)
    c.font = "bold 23px Arial"
    c.fillText("DEPARTMENT OF FINANCE", 212, 133)
    c.fillRect(14, 153, 396, 165)
    c.fillStyle = "#ff9a3f"
    c.font = "900 70px Arial"
    c.fillText("PARKING", 212, 224)
    c.fillText("VIOLATION", 212, 295, 364)
    c.fillStyle = "#281b19"
    c.font = "bold 32px monospace"
    c.fillText("NOTICE OF VIOLATION", 212, 365)
    c.textAlign = "left"
    const rows = [["BOROUGH", "BROOKLYN"], ["TIME", "09:01 AM"], ["VIOLATION", "EXPIRED METER"]]
    rows.forEach(([label, value], i) => {
      const y = 389 + i * 85
      c.fillRect(14, y, 396, 3)
      c.font = "bold 17px Arial"
      c.fillText(label, 35, y + 25)
      c.font = "bold 34px monospace"
      c.fillText(value, 34, y + 65)
    })
    c.fillRect(14, 645, 396, 3)
    for (let i = 0; i < 66; i++) c.fillRect(47 + i * 5, 682, 1 + ((i * 13 + i * i) % 7) / 2, 91)
    c.textAlign = "center"
    c.font = "bold 24px monospace"
    c.fillText("N Y C   /   P V B", 212, 819)
  })
  for (const [sheet, map, w, h] of [[receipt, thermal, 0.066, 0.172], [ticket, notice, 0.106, 0.22]] as const) {
    shadow(sheet, 0.002, 0.0003, 0.002, w * 1.42, h * 1.39, 0.51)
    box(sheet, 0, 0.0006, 0, w, 0.001, h, sheet === ticket ? "#db601a" : paper)
    face(sheet, 0, 0.0013, 0, w, h,
      new THREE.MeshStandardMaterial({ map, roughness: 0.93, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.35 }),
    ).rotation.x = -halfPi
  }
}

function papers(top: THREE.Group, brass: THREE.Material) {
  const stack = group(top, -0.551, 0, 0.222, "books")
  stack.rotation.y = 0.206
  shadow(stack, 0, 0.001, 0, 0.523, 0.49)
  box(stack, 0, 0.013, 0, 0.263, 0.026, 0.318, "#743130", 0.007)
  box(stack, 0.002, 0.013, 0, 0.259, 0.018, 0.319, putty)
  for (let i = 0; i < 4; i++) {
    box(stack, 0.028, 0.027 + i * 0.0015, -0.019, 0.219, 0.0015, 0.292, paper).rotation.y = 0.11 * Math.sin(i * 4)
  }
  const print = paint(384, 512, (c) => {
    c.fillStyle = paper
    c.fillRect(0, 0, 384, 512)
    c.fillStyle = ink
    c.font = "bold 39px Georgia"
    c.fillText("DFAH-Bench", 27, 61)
    c.font = "bold 18px Georgia"
    c.fillText("What Agreement Leaves Unmeasured", 27, 89)
    c.fillText("in Financial Agents", 27, 112)
    c.fillRect(27, 126, 331, 2)
    c.fillStyle = "#f6d15e"
    c.fillRect(28, 230, 140, 24)
    c.fillRect(201, 390, 117, 12)
    c.fillStyle = "#625c58"
    for (let i = 0; i < 31; i++) {
      for (const x of [28, 200]) c.fillRect(x, 147 + i * 11, 135 + Math.sin(i + x) * 16, 4)
    }
    c.strokeStyle = "#ae452d"
    c.lineWidth = 3
    c.beginPath()
    c.ellipse(100, 45, 99, 26, -0.114, 0, Math.PI * 2)
    c.stroke()
  })
  face(stack, 0.028, 0.034, -0.019, 0.219, 0.292, new THREE.MeshStandardMaterial({ map: print })).rotation.x = -halfPi
  const pen = group(stack, -0.095, 0.04, 0.047)
  pen.rotation.z = -0.43
  pen.rotation.x = halfPi
  cylinder(pen, 0, 0, 0, 0.006, 0.148, ink, 10)
  cylinder(pen, 0, -0.068, 0, 0.007, 0.041, brass, 10)

  const journal = group(top, 0.723, 0.014, 0.271, "books")
  journal.rotation.y = -0.124
  box(journal, 0, 0, 0, 0.206, 0.027, 0.26, teal, 0.008)
  box(journal, 0.002, 0, 0, 0.202, 0.018, 0.26, paper)
  box(journal, 0.079, 0.014, 0, 0.009, 0.003, 0.261, ink)
  // Flag ribbon through the spine of the notebook.
  for (let i = 0; i < 3; i++) {
    box(journal, -0.035 + i * 0.008, 0.003, 0.145, 0.008, 0.001, 0.058, ["#bb282c", "#2c4398", "#e39633"][i])
  }
  const cup = group(top, -0.893, 0, 0.164)
  shadow(cup, 0, 0.001, 0, 0.202, 0.214)
  cylinder(cup, 0, 0.056, 0, 0.045, 0.112, paper, 32, 0.051)
  cylinder(cup, 0, 0.112, 0, 0.047, 0.001, "#391e18", 32)
  wire(
    cup,
    [
      [-0.044, 0.093, 0],
      [-0.076, 0.093, 0],
      [-0.088, 0.053, 0],
      [-0.046, 0.029, 0],
    ],
    0.009,
    paper,
  )
}

export function buildDesk(parent: THREE.Group) {
  const walnut = wood("#934e29")
  const brass = alloy("#bb8d4b")
  const silver = alloy("#d0d4d2")
  const badge = ibmBadge()
  const light = new THREE.MeshBasicMaterial({ color: "#9cf69e" })

  // Mortised rails and tapered legs with small brass ferrules.
  box(parent, 0, 0.73, 0, 2.12, 0.06, 0.9, walnut, 0.014)
  box(parent, 0, 0.697, 0, 2.083, 0.012, 0.869, "#4d251a", 0.006)
  for (const x of [-0.945, 0.945]) {
    box(parent, x, 0.643, 0, 0.055, 0.104, 0.73, walnut)
    for (const z of [-0.345, 0.345]) {
      const foot = group(parent, x, 0, z)
      foot.rotation.z = Math.sign(x) * 0.067
      foot.rotation.x = -Math.sign(z) * 0.059
      cylinder(foot, 0, 0.389, 0, 0.025, 0.628, walnut, 12, 0.047)
      cylinder(foot, 0, 0.045, 0, 0.022, 0.09, brass, 12, 0.026)
      shadow(parent, x, 0.001, z, 0.318, 0.227)
    }
  }
  box(parent, 0, 0.644, -0.341, 1.887, 0.106, 0.05, walnut)
  box(parent, 0, 0.641, 0.315, 1.87, 0.101, 0.092, walnut)
  box(parent, -0.613, 0.458, 0.003, 0.529, 0.48, 0.72, walnut, 0.014)
  for (let j = 0; j < 3; j++) {
    const drawer = group(parent, -0.613, 0.301 + j * 0.152, j === 2 ? 0.034 : 0)
    box(drawer, 0, 0, 0.363, 0.507, 0.144, 0.034, walnut, 0.007)
    box(drawer, 0, 0.02, 0.387, 0.163, 0.023, 0.016, brass, 0.007)
  }
  const top = group(parent, 0, 0.76, 0)
  lamp(top, brass)
  systemUnit(top, badge, light)
  monitor(top, alloy("#ddd9cd"), light, badge)
  peripherals(top, badge)
  diskette(top, silver)
  clickwheel(top, silver)
  laptop(top, silver)
  macMini(top, silver, light)
  papers(top, brass)
  parkingTicket(top)
}
