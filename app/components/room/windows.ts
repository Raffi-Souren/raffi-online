import * as THREE from "three"
import { box, cylinder, face, grain, group, paint, radial, random, shadow, wire, type Point } from "./kit"

import { windowWeather } from "./window-weather"
import { passingLight } from "@/lib/room-weather-engine"
import type { Lighting as Light } from "@/lib/room-engine"
type Canvas = CanvasRenderingContext2D
const slot = { golden: 0, blue: 1, midnight: 2 }

// The river runs below the roof line. Different radii give the skyline and
// the nearer roofs distinct parallax without loading the World renderer.
function sky(c: Canvas, mode: Light) {
  const rand = random(234)
  const i = slot[mode]
  const g = c.createLinearGradient(0, 130, 0, 285)
  g.addColorStop(0, ["#609bbb", "#1b386d", "#050e25"][i])
  g.addColorStop(0.55, ["#ffd59d", "#598ac5", "#132747"][i])
  g.addColorStop(0.81, ["#fff1bc", "#ed9e89", "#523f53"][i])
  g.addColorStop(1, ["#a76e56", "#615167", "#0d1426"][i])
  c.fillStyle = g
  c.fillRect(0, 0, 1024, 512)
  const glow = c.createRadialGradient(333, 233, 0, 333, 233, 153)
  glow.addColorStop(0, ["#fffbe1", "#ffabb795", "#886f8145"][i])
  glow.addColorStop(1, "#ffd39600")
  c.fillStyle = glow
  c.fillRect(0, 0, 1024, 512)
  for (let k = 0; k < 33; k++) {
    const x = rand() * 1124 - 50,
      y = 179 + rand() * 68
    for (let j = 0; j < 18; j++) {
      c.fillStyle = ["#fff3ca17", "#ffafb51c", "#17234022"][i]
      c.beginPath()
      c.ellipse(x + rand() * 73, y + rand() * 4, 5 + rand() * 27, rand() * 2, -0.025, 0, Math.PI * 2)
      c.fill()
    }
  }
  if (i === 2)
    for (let j = 0; j < 350; j++) {
      c.fillStyle = "#e4f3ff77"
      c.fillRect(rand() * 1024, 50 + rand() * 162, rand() * 1.1, 0.65)
    }
}

function skyline(c: Canvas, mode: Light) {
  const rand = random(1111)
  const i = slot[mode]
  const iron = ["#865648", "#363954", "#161526"][i]
  const lit = ["#ffc27b", "#ffda9a", "#ffbd6a"][i]
  c.clearRect(0, 0, 3072, 512)
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function tower(x: number, y: number, w: number, color: string, bottom = 366) {
    rect(x, y, w, bottom - y, color)
    rect(x, y, w * 0.25, bottom - y, "#ffdcac24")
    rect(x + w * 0.2, y - 5, w * 0.38, 5, color)
    rect(x + w * 0.3, y - 13, 1, 10, color)
    for (let yy = y + 4; yy < bottom - 2; yy += 5) {
      for (let xx = x + 2; xx < x + w - 2; xx += 4) {
        const n = rand()
        rect(xx, yy, 2, 2, n < [0.04, 0.32, 0.17][i] ? lit : n < 0.5 ? "#c3dcf428" : "#0d203144")
      }
    }
  }
  for (let x = -24; x < 3072; x += 12 + rand() * 20) {
    const h = 57 + rand() ** 2 * 113
    tower(x, 355 - h, 17 + rand() * 37, ["#c18970", "#717593", "#313047"][i])
  }
  // Tapered glass facets and the mast of One World Trade Center.
  rect(1751, 49, 2, 85, iron)
  rect(1750, 93, 4, 23, iron)
  rect(1750, 47, 4, 3, "#ff492c")
  tower(1725, 108, 54, ["#866d61", "#414971", "#252539"][i])
  for (const side of [-1, 1]) {
    c.fillStyle = (side === 1 ? ["#917363", "#3b4e79", "#181a2a"] : ["#ffdda3", "#83acdd", "#32364c"])[i]
    c.beginPath()
    c.moveTo(1752 + side * 26, 108)
    c.lineTo(1752 + side * 45, 336)
    c.lineTo(1752 - side * 18, 336)
    c.fill()
  }
  for (let y = 111; y < 335; y += 4) rect(1726 - (y - 111) * 0.08, y, 52 + (y - 111) * 0.16, 1, "#ffffff24")
  for (let x = -36; x < 3072; x += 25 + rand() * 22) {
    const h = 35 + rand() ** 2 * 85
    const w = 28 + rand() * 30
    for (let j = 0; j < 3; j++) {
      const y = 339 - h + j * 15
      tower(x + (2 - j) * 5, y, w - (2 - j) * 10, iron, j < 2 ? y + 16 : 366)
    }
  }
  rect(0, 355, 3072, 157, ["#cd8469", "#5a5575", "#151c2f"][i])
  for (let j = 0; j < 2300; j++) rect(rand() * 3072, 357 + rand() * 138, rand() * 23, 1, "#f9c68d42")

  // Stone piers, pointed arches and cable fans on the Brooklyn Bridge.
  for (const x of [2204, 2530]) {
    for (const offset of [-23, 0, 23]) rect(x + offset - 5, 207, 10, 175, iron)
    rect(x - 29, 204, 58, 12, iron)
    rect(x - 31, 306, 62, 10, iron)
    for (const dx of [-11.5, 11.5]) {
      c.strokeStyle = iron
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(x + dx - 8, 249)
      c.quadraticCurveTo(x + dx - 8, 229, x + dx, 217)
      c.quadraticCurveTo(x + dx + 8, 229, x + dx + 8, 249)
      c.stroke()
    }
    for (let s = -162; s <= 162; s += 5) {
      const y = 293 - 87 * (1 - Math.abs(s / 162)) ** 2
      rect(x + s, y, 0.8, 95 - (y - 206), iron)
      if (s % 4 === 0) rect(x + s, y, 2, 2, lit)
    }
  }
  rect(1890, 300, 965, 7, iron)
  rect(1890, 300, 965, 1, lit)
}

function apartments(c: Canvas, mode: Light) {
  const rand = random(669)
  const i = slot[mode]
  c.fillStyle = ["#673a2c", "#392d36", "#171522"][i]
  c.fillRect(0, 0, 512, 512)
  for (let y = 0; y < 512; y += 7)
    for (let x = -(y % 2) * 9; x < 512; x += 18) {
      c.fillStyle = ["#da7956", "#a07674", "#585471"][i]
      c.globalAlpha = rand() * 0.25
      c.fillRect(x, y, 17, 6)
    }
  c.globalAlpha = 1
  for (let y = 44; y < 512; y += 245)
    for (let x = 26; x < 512; x += 128) {
      c.fillStyle = ["#bf8960", "#65545a", "#302736"][i]
      c.fillRect(x - 9, y - 14, 94, 14)
      c.fillRect(x - 8, y + 157, 92, 10)
      c.fillStyle = "#130f19"
      c.fillRect(x, y, 76, 157)
      const g = c.createLinearGradient(x, y, x + 62, y + 140)
      const lit = rand() < [0.1, 0.77, 0.47][i]
      g.addColorStop(0, lit ? "#fff4b7" : ["#a06e55", "#415785", "#272539"][i])
      g.addColorStop(1, lit ? "#c96832" : "#181829")
      c.fillStyle = g
      for (const a of [6, 40]) for (const b of [6, 80]) c.fillRect(x + a, y + b, 30, 70)
      c.fillStyle = "#100e1b80"
      c.fillRect(x + 5, y + 5, 66, 17 + rand() * 100)
    }
}

// Follow the bridge deck on the skyline cylinder. One point per car keeps
// the two lanes moving without repainting the 3072px panorama every frame.
function bridgeTraffic(parent: THREE.Group) {
  const rand = random(218)
  const lights = Array.from({ length: 28 }, (_, i) => ({
    start: rand(), direction: i % 2 ? 1 : -1,
  }))
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array(lights.length * 3), 3)
  geometry.setAttribute("position", positions)
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(
    lights.flatMap(({ direction }) => direction > 0 ? [1, 0.87, 0.55] : [1, 0.09, 0.015]), 3,
  ))
  const material = new THREE.PointsMaterial({
    map: radial(), size: 0.16, transparent: true, depthWrite: false, vertexColors: true,
  })
  const lamps = new THREE.Points(geometry, material)
  parent.add(lamps)
  function tick(time: number) {
    let strength = 0, travel = 0
    for (let i = 0; i < lights.length; i++) {
      const car = lights[i]
      const progress = (car.start + time / 57000) % 1
      if (car.direction > 0) {
        const gleam = passingLight(progress)
        strength += gleam
        travel += gleam * (progress - 0.5)
      }
      const pixel = 2372 + car.direction * (progress - 0.5) * 950
      const angle = Math.PI * (1.5 - pixel / 3072)
      positions.setXYZ(i, 17.96 * Math.sin(angle), 2.49 + 0.023 * car.direction, 17.96 * Math.cos(angle))
    }
    positions.needsUpdate = true
    return { brightness: Math.min(1, strength), offset: strength ? 6 * travel / strength : 0 }
  }
  tick(0)
  return { tick, material }
}

function brooklyn(parent: THREE.Group, requestFrame: () => void) {
  const exterior = group(parent)
  exterior.userData.outside = true
  const updates: ((mode: Light) => void)[] = []
  function surface(gold: string, blue: string, night: string) {
    const m = new THREE.MeshBasicMaterial()
    updates.push((mode) => m.color.set([gold, blue, night][slot[mode]]))
    return m
  }
  function painted(w: number, h: number, draw: (c: Canvas, mode: Light) => void) {
    const map = paint(w, h, (c) =>
      updates.push((mode) => {
        draw(c, mode)
        map.needsUpdate = true
      }),
    )
    return new THREE.MeshBasicMaterial({ map })
  }
  function panorama(geo: THREE.BufferGeometry, material: THREE.MeshBasicMaterial, y: number) {
    const uv = geo.getAttribute("uv")
    for (let j = 0; j < uv.count; j++) uv.setX(j, 1 - uv.getX(j))
    material.side = THREE.BackSide
    material.alphaTest = 0.35
    const shell = new THREE.Mesh(geo, material)
    shell.position.y = y
    exterior.add(shell)
  }
  const skyMap = painted(1024, 512, sky)
  panorama(new THREE.SphereGeometry(32, 60, 26, Math.PI, Math.PI), skyMap, 1.5)
  panorama(new THREE.CylinderGeometry(18, 18, Math.PI * 3, 84, 1, true, Math.PI / 2, Math.PI), painted(3072, 512, skyline), 3.25)
  const facade = painted(512, 512, apartments)
  const masonry = surface("#874c38", "#3b303d", "#151421")
  const trim = surface("#ca9067", "#625268", "#2a263a")
  const metal = surface("#362526", "#1c1b2b", "#080a13")
  const rand = random(483)
  for (let k = -2; k <= 2; k++) {
    const roof = group(exterior, k * 5.45, 0.28 + rand() * 0.85, -8 - rand() * 0.75)
    box(roof, 0, -5.5, -1.5, 5.46, 11, 3, masonry)
    face(roof, 0, -2.89, 0.01, 5.44, 5.6, facade)
    box(roof, 0, 0, 0, 5.46, 0.18, 0.6, trim)
    box(roof, 0, -0.17, 0, 5.46, 0.11, 0.36, metal)
    for (let j = -7; j <= 7; j++) box(roof, j * 0.35, -0.19, 0.16, 0.13, 0.28, 0.22, masonry)
    const chimney = group(roof, 1.9, 0, -0.65)
    box(chimney, 0, 0.34, 0, 0.55, 0.68, 0.44, masonry)
    box(chimney, 0, 0.66, 0, 0.68, 0.1, 0.52, trim)
    for (const x of [-0.14, 0.14]) cylinder(chimney, x, 0.8, 0, 0.086, 0.28, metal, 10)

    const escape = group(roof, k % 2 ? -0.8 : 0.6, -2.29, 0.45)
    for (let j = 0; j < 2; j++) {
      const deck = group(escape, 0, -2.68 * j)
      box(deck, 0, 0, 0, 2.72, 0.09, 0.88, metal)
      box(deck, 0, 0.82, 0.42, 2.72, 0.05, 0.05, metal)
      for (let n = -8; n <= 8; n++) box(deck, 0.166 * n, 0.42, 0.42, 0.022, 0.84, 0.022, metal)
      for (const x of [-1.32, 1.32]) box(deck, x, 0.82, 0, 0.05, 0.05, 0.82, metal)
    }
    for (const x of [0.67, 1.16]) box(escape, x, -0.42, 0.49, 0.06, 6.8, 0.06, metal)
    for (let j = -13; j <= 9; j++) box(escape, 0.915, 0.29 * j, 0.49, 0.49, 0.04, 0.04, metal)
    if (k === 0 || k === -2) {
      const tank = group(roof, -0.37, 0.07, -0.55)
      for (const x of [-0.46, 0.46]) {
        for (const z of [-0.46, 0.46]) box(tank, x, 0.54, z, 0.08, 1.08, 0.08, metal)
        box(tank, 0, 0.5, 0.46, 0.035, 1.32, 0.035, metal).rotation.z = x * 1.67
      }
      cylinder(tank, 0, 1.74, 0, 0.69, 1.66, masonry)
      for (let j = 0; j < 6; j++) cylinder(tank, 0, 1.02 + j * 0.29, 0, 0.7, 0.035, metal)
      for (let j = 0; j < 12; j++) {
        const a = j * 0.25
        box(tank, 0.687 * Math.cos(a), 1.74, 0.687 * Math.sin(a), 0.016, 1.58, 0.016, trim)
      }
      cylinder(tank, 0, 2.78, 0, 0.8, 0.5, metal, 24, 0.04)
    }
  }
  const traffic = bridgeTraffic(exterior)
  const weather = windowWeather(parent, skyMap, requestFrame)
  // Sills and floor share one moving pool of light. No new point lights or
  // shadow passes. The scene already pauses this clock for reduced motion.
  const glow = group(parent)
  glow.userData.joint = true
  glow.visible = false
  const reflection = new THREE.MeshBasicMaterial({
    map: radial(), color: "#ffeabb", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  })
  for (const x of [-0.85, 0.85]) {
    face(glow, x, 0.671, 0.158, 0.84, 0.22, reflection).rotation.x = -Math.PI / 2
    face(glow, x, 0.001, 0.94, 0.88, 1.67, reflection).rotation.x = -Math.PI / 2
  }
  let current: Light | undefined
  function illuminate(mode: Light) {
    if (mode === current) return
    updates.forEach((update) => update(mode))
    traffic.material.opacity = mode === "golden" ? 0.45 : 0.95
    current = mode
  }
  function tick(time: number) {
    const { brightness, offset } = traffic.tick(time)
    const glint = current === "golden" ? 0 : brightness
    glow.visible = glint > 0
    glow.position.x = offset
    reflection.opacity = glint * 0.18
    weather(time, glint)
  }
  return { illuminate, tick }
}

function pothos(sill: THREE.Group) {
  const pot = group(sill, -0.34, 0.67, 0.136)
  shadow(pot, 0, 0.001, 0, 0.32, 0.24)
  cylinder(pot, 0, 0.013, 0, 0.108, 0.026, "#8a432e", 32, 0.123)
  cylinder(pot, 0, 0.102, 0, 0.076, 0.16, "#cb6c3e", 32, 0.11)
  cylinder(pot, 0, 0.171, 0, 0.116, 0.035, "#de8857", 32, 0.118)
  cylinder(pot, 0, 0.19, 0, 0.101, 0.007, "#331e18")
  const rand = random(192)
  const leaf = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    map: paint(96, 128, (c) => {
      c.fillStyle = "#588236"
      c.fillRect(0, 0, 96, 128)
      c.fillStyle = "#2c571d"
      c.fillRect(0, 0, 48, 128)
      c.strokeStyle = "#ced0618f"
      c.lineWidth = 1.5
      c.beginPath()
      c.moveTo(48, 0)
      c.lineTo(48, 128)
      for (let j = 0; j < 8; j++) {
        for (const x of [0, 96]) {
          c.moveTo(48, j * 16 + 5)
          c.quadraticCurveTo(x * 0.7 + 14, j * 16 + 4, x, j * 16 - 12)
        }
      }
      c.stroke()
      grain(c, 26)
    }),
  })
  const frond = new THREE.PlaneGeometry(1, 1, 4, 8)
  const pos = frond.getAttribute("position")
  for (let n = 0; n < pos.count; n++) {
    const x = pos.getX(n),
      t = 0.5 - pos.getY(n)
    const width = Math.pow(Math.sin(Math.PI * t), 0.55) * (1 - 0.66 * t)
    pos.setXYZ(n, x * width, -0.4 * t * t + Math.abs(x) * width * 0.26, t)
  }
  frond.computeVertexNormals()
  for (let j = 0; j < 13; j++) {
    const a = j * 2.4
    const drape = j < 3
    const x = drape ? (j - 1) * 0.15 : Math.sin(a) * 0.22
    const z = drape ? 0.24 : 0.06 + Math.cos(a) * 0.16
    const y = drape ? -0.15 - rand() * 0.23 : 0.3 + rand() * 0.28
    const stem: Point[] = [
      [0, 0.19, 0],
      [x * 0.5, drape ? 0.24 : y * 0.8, z * 0.7],
      [x, y, z],
    ]
    if (drape) stem.splice(2, 0, [x, 0.045, 0.23])
    wire(pot, stem, 0.0028, "#587127")
    const path = new THREE.CatmullRomCurve3(stem.map((p) => new THREE.Vector3(...p)))
    for (let k = 0; k < (drape ? 6 : 3); k++) {
      const blade = new THREE.Mesh(frond, leaf)
      blade.position.copy(path.getPoint(1 - k * (drape ? 0.115 : 0.225)))
      blade.rotation.order = "YXZ"
      blade.rotation.set(drape ? 0.75 : rand() - 0.67, drape ? (k % 2 ? -1 : 1) * 0.91 : a + k, rand() - 0.5)
      blade.scale.setScalar(0.105 + rand() * 0.085)
      pot.add(blade)
    }
  }
}

export function buildWindows(parent: THREE.Group, requestFrame: () => void) {
  const windows = group(parent, 0, 0, 0, "window")
  const update = brooklyn(windows, requestFrame)
  const brass = new THREE.MeshStandardMaterial({ color: "#bf8b40", roughness: 0.42, metalness: 0.38 })
  for (const x of [-0.85, 0.85]) {
    const frame = group(windows, x)
    // Only the window opening should be clickable, never the sky behind a wall.
    face(frame, 0, 1.8, 0, 1.17, 2.3, new THREE.MeshBasicMaterial({ visible: false }))
    const cream = "#eee1c5"
    const shaded = "#b5a78c"
    for (const s of [-1, 1]) {
      box(frame, s * 0.685, 1.8, 0.028, 0.118, 2.36, 0.079, cream, 0.005)
      box(frame, s * 0.737, 1.8, 0.074, 0.021, 2.36, 0.038, cream, 0.004)
      box(frame, s * 0.645, 1.8, 0.063, 0.028, 2.36, 0.049, "#f4e7cc", 0.006)
      box(frame, s * 0.62, 1.78, -0.075, 0.069, 2.33, 0.25, shaded)
      box(frame, s * 0.584, 1.78, 0.016, 0.036, 2.33, 0.073, cream, 0.003)
    }
    box(frame, 0, 2.98, 0.036, 1.51, 0.117, 0.1, cream, 0.005)
    box(frame, 0, 3.048, 0.05, 1.566, 0.025, 0.14, shaded)
    box(frame, 0, 3.075, 0.05, 1.61, 0.041, 0.16, cream, 0.005)
    box(frame, 0, 0.566, 0.046, 1.45, 0.092, 0.086, cream, 0.004)
    box(frame, 0, 0.606, 0.062, 1.52, 0.048, 0.151, shaded, 0.005)
    box(frame, 0, 0.644, 0.065, 1.61, 0.052, 0.428, cream, 0.007)
    for (let pane = 0; pane < 2; pane++) {
      const sash = group(frame, 0, 1.226 + pane * 1.126, -0.019 - pane * 0.065)
      for (const s of [-1, 1]) {
        box(sash, 0, s * 0.531, 0, 1.17, 0.068, 0.067, cream, 0.004)
        box(sash, s * 0.548, 0, 0, 0.058, 1, 0.065, cream, 0.003)
      }
      box(sash, 0, 0, 0, 0.025, 1, 0.044, cream)
      box(sash, 0, 0, 0.024, 0.012, 1, 0.006, "#fff5dc")
    }
    box(frame, 0, 1.804, 0, 1.175, 0.023, 0.082, shaded, 0.004)
    box(frame, 0, 1.823, 0.007, 0.12, 0.015, 0.059, brass, 0.005)
    cylinder(frame, 0, 1.838, 0.01, 0.018, 0.026, brass)
    box(frame, 0.027, 1.851, 0.036, 0.097, 0.014, 0.025, brass, 0.006).rotation.y = -0.61
    for (const side of [-0.35, 0.35])
      wire(
        frame,
        [
          [side - 0.055, 0.707, 0.012],
          [side - 0.039, 0.72, 0.05],
          [side + 0.039, 0.72, 0.05],
          [side + 0.055, 0.707, 0.012],
        ],
        0.006,
        brass,
      )
    if (x < 0) pothos(frame)
  }
  return update
}
