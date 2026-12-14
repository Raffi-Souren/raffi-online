import * as THREE from "three"
import { CIRCUIT_LENGTH, DRAFT_TIME, DRIFT_READY, inDraftRange, PICKUPS, TOP_SPEED, type RaceState } from "./kart-race"

const controlPoints = [
  [0, 3, 165],
  [100, 3, 140],
  [190, 4, 65],
  [150, 5, -20],
  [180, 13, -140],
  [80, 16, -200],
  [-20, 7, -155],
  [-115, 3, -190],
  [-195, 3, -70],
  [-145, 3, 30],
  [-180, 3, 135],
  [-70, 3, 190],
]
const curve = new THREE.CatmullRomCurve3(
  controlPoints.map((p) => new THREE.Vector3(...p)),
  true,
  "catmullrom",
  0.4,
)
const scale = CIRCUIT_LENGTH / curve.getLength()
curve.points.forEach((point) => {
  point.x *= scale
  point.z *= scale
})
curve.updateArcLengths()

function trackPosition(distance: number, lane = 0) {
  const fraction = (((distance / CIRCUIT_LENGTH) % 1) + 1) % 1
  const point = curve.getPointAt(fraction)
  const tangent = curve.getTangentAt(fraction).normalize()
  const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize()
  point.addScaledVector(right, lane)
  return { point, tangent, right }
}

export function trackBend(distance: number): number {
  const a = trackPosition(distance).tangent
  const b = trackPosition(distance + 8).tangent
  return THREE.MathUtils.clamp((a.x * b.z - a.z * b.x) * 7, -2.4, 2.4)
}

export function createKartScene(host: HTMLDivElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setClearColor(0xb9ddec)
  host.appendChild(renderer.domElement)
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%"
  renderer.domElement.setAttribute("aria-hidden", "true")

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xb9ddec, 125, 470)
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 800)
  scene.add(new THREE.HemisphereLight(0xe9f6ff, 0x796353, 2.6))
  const sun = new THREE.DirectionalLight(0xffe0ad, 2.3)
  sun.position.set(-80, 160, 60)
  scene.add(sun)

  const materials = new Map<number, THREE.MeshStandardMaterial>()
  const material = (color: number) => {
    let found = materials.get(color)
    if (!found) {
      found = new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
      materials.set(color, found)
    }
    return found
  }
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1)
  const box = (parent: THREE.Object3D, color: number, size: number[], position: number[]) => {
    const mesh = new THREE.Mesh(boxGeometry, material(color))
    mesh.scale.set(size[0], size[1], size[2])
    mesh.position.set(position[0], position[1], position[2])
    parent.add(mesh)
    return mesh
  }
  const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 10)
  const cylinder = (parent: THREE.Object3D, color: number, radius: number, height: number, position: number[]) => {
    const mesh = new THREE.Mesh(cylinderGeometry, material(color))
    mesh.scale.set(radius, height, radius)
    mesh.position.set(position[0], position[1], position[2])
    parent.add(mesh)
    return mesh
  }

  const water = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), material(0x69adb7))
  water.rotation.x = -Math.PI / 2
  scene.add(water)
  const island = new THREE.Mesh(new THREE.CylinderGeometry(130 * scale, 139 * scale, 2, 12), material(0x7c9285))
  island.position.y = 0.6
  scene.add(island)

  const textures: THREE.CanvasTexture[] = []
  function surface(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    draw(canvas.getContext("2d")!)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    textures.push(texture)
    return texture
  }
  const asphalt = surface(512, 512, (ctx) => {
    const rubber = ctx.createLinearGradient(0, 0, 512, 0)
    for (const [x, shade] of [[0, 170], [0.12, 245], [0.2, 218], [0.31, 239], [0.43, 217], [0.5, 247],
      [0.57, 217], [0.69, 239], [0.8, 218], [0.88, 245], [1, 170]]) {
      rubber.addColorStop(x, `rgb(${shade},${shade},${shade})`)
    }
    ctx.fillStyle = rubber
    ctx.fillRect(0, 0, 512, 512)
    let seed = 731
    const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 22500; i++) {
      ctx.fillStyle = noise() > 0.5 ? "#ffffff48" : "#16223422"
      ctx.fillRect(noise() * 512, noise() * 512, 1 + noise(), 1 + noise() * 2)
    }
  })
  asphalt.wrapT = THREE.RepeatWrapping
  asphalt.repeat.y = 84
  asphalt.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())

  // Broad highlights break up along worn tire tracks as the chase camera
  // rounds a bend. Static roughness variation keeps it to one asphalt pass.
  const roadWear = surface(128, 256, (ctx) => {
    const silk = ctx.createLinearGradient(0, 0, 128, 0)
    for (let x = 0; x <= 128; x++) {
      const groove = Math.max(0, Math.cos((x - 4) * Math.PI / 17))
      const value = Math.floor(241 - groove * 106)
      silk.addColorStop(x / 128, "rgb(" + [value, value, value].join(",") + ")")
    }
    ctx.fillStyle = silk
    ctx.fillRect(0, 0, 128, 256)
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = i % 2 ? "#61616135" : "#ffffff41"
      ctx.fillRect((i * 23) % 128, (i ** 2 * 0.187) % 256, 2, 2 + i % 11)
    }
  })
  roadWear.colorSpace = THREE.NoColorSpace
  roadWear.wrapT = THREE.RepeatWrapping
  roadWear.repeat.y = 56
  function ribbon(left: number, right: number, elevation: number, color: number, alternating = false, map: THREE.Texture | null = null) {
    const positions: number[] = []
    const colors: number[] = []
    const uv: number[] = []
    const indices: number[] = []
    const c = new THREE.Color()
    for (let i = 0; i <= 640; i++) {
      const distance = (i / 640) * CIRCUIT_LENGTH
      const p1 = trackPosition(distance, left).point
      const p2 = trackPosition(distance, right).point
      positions.push(p1.x, p1.y + elevation, p1.z, p2.x, p2.y + elevation, p2.z)
      if (map) uv.push(0, i / 640, 1, i / 640)
      c.set(alternating && Math.floor(i / 4) % 2 ? 0xfff0d4 : color)
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b)
      if (i < 640) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
    if (map) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, roughnessMap: map ? roadWear : null }),
    )
    scene.add(mesh)
  }
  ribbon(-11.5, 11.5, -0.15, 0xb8a88d)
  ribbon(-8, 8, 0, 0x45536a, false, asphalt)
  ribbon(-7.65, -7.49, 0.016, 0xfde7b7)
  ribbon(7.49, 7.65, 0.016, 0xfde7b7)
  ribbon(-8.6, -7.8, 0.035, 0xee765c, true)
  ribbon(7.8, 8.6, 0.035, 0xee765c, true)
  ribbon(-10.9, -10.65, 0.55, 0xf5d18a)
  ribbon(10.65, 10.9, 0.55, 0xf5d18a)

  const orientOnTrack = (object: THREE.Object3D, distance: number, lane = 0, followSlope = false) => {
    const sample = trackPosition(distance, lane)
    object.position.copy(sample.point)
    object.rotation.set(followSlope ? -Math.asin(sample.tangent.y) : 0, Math.atan2(sample.tangent.x, sample.tangent.z), 0, "YXZ")
  }
  for (let i = 0; i < 135; i++) {
    const mark = box(scene, 0xd9dee0, [0.16, 0.018, 3], [0, 0, 0])
    orientOnTrack(mark, i * 10, 0, true)
    mark.position.y += 0.025
    if (i % 4 === 0) {
      for (const side of [-1, 1]) {
        const post = new THREE.Group()
        cylinder(post, 0x4c626c, 0.12, 6, [0, 3, 0])
        box(post, 0xf7cf83, [1.4, 0.3, 0.7], [side * -0.4, 6, 0])
        orientOnTrack(post, i * 10, side * 11.1)
        scene.add(post)
      }
    }
  }

  function sign(text: string, bg: string, fg: string, width = 512) {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = 128
    const ctx = canvas.getContext("2d")!
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, 128)
    ctx.strokeStyle = fg
    ctx.lineWidth = 5
    ctx.strokeRect(7, 7, width - 14, 114)
    ctx.fillStyle = fg
    ctx.font = "bold 54px Trebuchet MS, sans-serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(text, width / 2, 67, width - 34)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    textures.push(texture)
    return new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
  }

  const gate = new THREE.Group()
  box(gate, 0xf0b64a, [0.65, 9, 0.65], [-9.5, 4.5, 0])
  box(gate, 0xf0b64a, [0.65, 9, 0.65], [9.5, 4.5, 0])
  const gateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(19.5, 3.2),
    sign("BOROUGH / GRAND PRIX", "#23567b", "#fff1d0", 1024),
  )
  gateSign.position.y = 8
  gateSign.rotation.y = Math.PI
  gate.add(gateSign)
  orientOnTrack(gate, 1)
  scene.add(gate)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 16; col++) {
      const square = box(scene, (row + col) % 2 ? 0xfff4d8 : 0x293243, [1, 0.025, 1], [0, 0, 0])
      orientOnTrack(square, 2 + row, col - 7.5)
      square.position.y += 0.04
    }
  }

  const random = (n: number) => {
    const value = Math.sin(n * 127.1 + 311.7) * 43758.5453
    return value - Math.floor(value)
  }
  const buildingColors = [0xb37564, 0xcc956d, 0x8a8e8c, 0xdda47e, 0x8e706d, 0xbca083]
  const windows: THREE.Matrix4[] = []
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 90; i++) {
    const x = (random(i) - 0.5) * 250 * scale
    const z = (random(i + 160) - 0.5) * 250 * scale
    if (Math.hypot(x, z) > 124 * scale) continue
    let nearRoad = false
    for (let sample = 0; sample < 90; sample++) {
      const p = trackPosition(sample * 15).point
      if (Math.hypot(p.x - x, p.z - z) < 28) {
        nearRoad = true
        break
      }
    }
    if (nearRoad) continue
    const height = 10 + random(i + 320) * 33
    const width = 8 + random(i + 640) * 8
    box(scene, buildingColors[i % buildingColors.length], [width, height, 12], [x, height / 2 + 1.5, z])
    box(scene, 0x676b69, [width + 1.3, 1, 13.3], [x, height + 1.5, z])
    for (let floor = 0; floor < Math.floor(height / 4); floor++) {
      for (let column = 0; column < 3; column++) {
        for (const side of [-1, 1]) {
          matrix.makeScale(1.5, 1.9, 0.12)
          matrix.setPosition(x + (column - 1) * (width / 3.6), 4.6 + floor * 4, z + side * 6.06)
          windows.push(matrix.clone())
        }
      }
    }
    if (i % 4 === 0) {
      cylinder(scene, 0x645b52, 2.5, 4, [x, height + 5, z])
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.5, 10), material(0x4d5557))
      roof.position.set(x, height + 7.7, z)
      scene.add(roof)
      for (const side of [-1, 1]) box(scene, 0x4d5557, [0.3, 3, 0.3], [x + side * 1.8, height + 2.4, z])
    }
  }
  const windowMesh = new THREE.InstancedMesh(boxGeometry, material(0x416072), windows.length)
  windows.forEach((m, index) => windowMesh.setMatrixAt(index, m))
  scene.add(windowMesh)

  // Suspension towers frame the climb over the East River.
  for (const distance of [480, 610]) {
    const tower = new THREE.Group()
    for (const lane of [-12, 12]) {
      box(tower, 0xc6ad89, [3, 36, 4], [lane, 15, 0])
      box(tower, 0xe2c69e, [4.1, 1.6, 5], [lane, 32.5, 0])
    }
    box(tower, 0xc6ad89, [27, 4, 4], [0, 27, 0])
    orientOnTrack(tower, distance)
    scene.add(tower)
    for (const lane of [-12, 12]) {
      for (const direction of [-1, 1]) {
        const start = trackPosition(distance, lane).point.add(new THREE.Vector3(0, 32, 0))
        const end = trackPosition(distance + direction * 68, lane).point
        const cable = new THREE.BufferGeometry().setFromPoints([start, end])
        scene.add(new THREE.Line(cable, new THREE.LineBasicMaterial({ color: 0x778994 })))
        for (let j = 1; j < 8; j++) {
          const top = start.clone().lerp(end, j / 8)
          const foot = trackPosition(distance + (direction * 68 * j) / 8, lane).point
          scene.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints([top, foot]),
              new THREE.LineBasicMaterial({ color: 0x889aa1 }),
            ),
          )
        }
      }
    }
  }

  for (const [distance, text, color] of [
    [230, "BODEGA RECORDS", "#ca6556"],
    [790, "GREENPOINT RADIO", "#287680"],
    [1130, "LAST EXIT / DANCE", "#345d81"],
  ] as const) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), sign(text, color, "#fff2cd", 768))
    orientOnTrack(board, distance, -16)
    board.rotateY(Math.PI)
    board.position.y += 6
    scene.add(board)
  }

  const tireGeometry = new THREE.CylinderGeometry(0.48, 0.48, 0.45, 20)
  // The barrel and two hub faces share one texture and draw call per wheel.
  const tireUV = tireGeometry.getAttribute("uv")
  for (let i = 0; i < tireUV.count; i++) {
    const cap = Math.abs(tireGeometry.getAttribute("normal").getY(i)) > 0.5
    tireUV.setY(i, (cap ? 0.51 : 0.01) + tireUV.getY(i) * 0.48)
  }
  const tire = new THREE.MeshStandardMaterial({ roughness: 0.84, map: surface(256, 512, (ctx) => {
    ctx.fillStyle = "#192031"
    ctx.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = "#31394a"
      for (let j = 0; j < 3; j++) ctx.fillRect(i * 16 + (j % 2) * 2, 260 + j * 83, 13, 75)
    }
    ctx.translate(128, 128)
    for (const [r, color] of [[91, "#323e54"], [75, "#dfddcc"], [62, "#37465a"], [27, "#ffba52"]] as const) {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
    ctx.fillStyle = "#dfddcc"
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(-7, 23, 14, 44)
      ctx.rotate(Math.PI * 0.4)
    }
  }) })
  const shadowMaterial = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, map: surface(128, 128, (ctx) => {
      const shade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      shade.addColorStop(0, "#0d1527cc")
      shade.addColorStop(0.6, "#0d152794")
      shade.addColorStop(1, "#0d152700")
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, 128, 128)
    }),
  })
  const footprint = new THREE.PlaneGeometry(4.2, 5)
  const brakeLights = new THREE.MeshBasicMaterial({ color: 0xa93031 })
  const helmetGeometry = new THREE.SphereGeometry(0.51, 12, 8)
  function makeKart(color: number, player = false) {
    const base = new THREE.Group()
    const group = new THREE.Group()
    base.add(group)
    const wheels: THREE.Mesh[] = []
    box(group, 0x27334c, [1.9, 0.35, 2.75], [0, 0.46, 0])
    box(group, color, [1.65, 0.4, 2.5], [0, 0.68, 0.05])
    box(group, color, [1.2, 0.32, 1.25], [0, 0.89, 0.65])
    box(group, 0xf7edd3, [0.32, 0.04, 1.1], [0, 1.06, 0.73])
    box(group, 0x27334c, [0.85, 0.75, 0.3], [0, 1.06, -0.7])
    box(group, color, [2.3, 0.15, 0.5], [0, 1.22, -1.22])
    box(group, 0x364158, [0.12, 0.5, 0.12], [-0.7, 1, -1.22])
    box(group, 0x364158, [0.12, 0.5, 0.12], [0.7, 1, -1.22])
    for (const x of [-1, 1]) {
      for (const z of [-0.8, 0.85]) {
        const wheel = new THREE.Mesh(tireGeometry, tire)
        wheel.position.set(x, 0.48, z)
        wheels.push(wheel)
        base.add(wheel)
      }
    }
    box(group, player ? 0xe98759 : color, [0.7, 0.65, 0.6], [0, 1.1, -0.22])
    const helmet = new THREE.Mesh(helmetGeometry, material(player ? 0xfbe8bd : 0xf0e3d1))
    helmet.position.set(0, 1.73, -0.17)
    group.add(helmet)
    box(group, 0x334d64, [0.77, 0.23, 0.24], [0, 1.74, 0.25])
    if (player) {
      for (const side of [-1, 1]) {
        cylinder(group, 0x296580, 0.22, 0.18, [side * 0.49, 1.75, -0.17]).rotation.z = Math.PI / 2
        const lamp = new THREE.Mesh(boxGeometry, brakeLights)
        lamp.position.set(side * 0.58, 0.73, -1.24)
        lamp.scale.set(0.34, 0.15, 0.14)
        group.add(lamp)
      }
    }
    const shadow = new THREE.Mesh(footprint, shadowMaterial)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.07
    base.add(shadow)
    scene.add(base)
    return { base, group, wheels }
  }
  const player = makeKart(0x4ac6d0, true)
  const rivals = [0xffbc44, 0xba86eb, 0xf36d57, 0x49ba8f, 0xf18bb8].map((color) => makeKart(color))
  // The ground arrows sit in the part of a rival's wake the player can use.
  // Put each on its own road sample so the trail follows the bridge and turns.
  const arrowGeometry = new THREE.BufferGeometry()
  arrowGeometry.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.99, 0, -0.27, 0, 0, 0.45, 0.99, 0, -0.27,
    -0.99, 0, -0.62, 0, 0, 0.1, 0.99, 0, -0.62,
  ], 3))
  arrowGeometry.setIndex([0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4])
  const wakes = rivals.map(() => {
    const paint = new THREE.MeshBasicMaterial({ color: 0x5edbff, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const arrows = Array.from({ length: 3 }, () => {
      const arrow = new THREE.Mesh(arrowGeometry, paint)
      scene.add(arrow)
      return arrow
    })
    return { paint, arrows }
  })

  // Scaling from the open end keeps the flame attached to each exhaust.
  const jets = new THREE.Group()
  jets.position.set(0, 0.46, -1.37)
  const flame = new THREE.ConeGeometry(0.22, 1, 8).translate(0, 0.5, 0).rotateX(-Math.PI / 2)
  const burn = new THREE.MeshBasicMaterial({ color: 0xff9940, transparent: true, opacity: 0.84, depthWrite: false })
  const core = new THREE.MeshBasicMaterial({ color: 0xfff8db })
  for (const side of [-1, 1]) {
    const nozzle = cylinder(player.group, 0x172634, 0.15, 0.25, [side * 0.59, 0.46, -1.29])
    nozzle.rotation.x = Math.PI / 2
    const outer = new THREE.Mesh(flame, burn)
    const inner = new THREE.Mesh(flame, core)
    outer.position.x = inner.position.x = side * 0.59
    inner.scale.set(0.62, 0.62, 0.61)
    jets.add(outer, inner)
  }
  player.group.add(jets)
  const embers = new THREE.BufferAttribute(new Float32Array(24 * 6), 3).setUsage(THREE.DynamicDrawUsage)
  const sparks = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", embers),
    new THREE.LineBasicMaterial({ color: 0xffbd46 }),
  )
  sparks.frustumCulled = false
  player.base.add(sparks)
  const pickupGeometry = new THREE.BoxGeometry(1.9, 1.9, 1.9)
  const pickupMaterial = sign("♫", "#f3b550", "#3d4c68", 128)
  const crates = PICKUPS.map((pickup) => {
    const mesh = new THREE.Mesh(pickupGeometry, pickupMaterial)
    orientOnTrack(mesh, pickup.distance, pickup.lane)
    mesh.position.y += 1.55
    scene.add(mesh)
    return mesh
  })
  const mapPoints = Array.from({ length: 81 }, (_, i) => {
    const point = trackPosition((i / 80) * CIRCUIT_LENGTH).point
    return `${(point.x / scale + 220) / 4.4},${(point.z / scale + 230) / 4.6}`
  }).join(" ")
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
  let firstFrame = true
  let lastSpeed = 0
  let yaw = 0
  let front = 0
  function positionKart(kart: ReturnType<typeof makeKart>, distance: number, lane: number, angle = 0, steering = 0) {
    orientOnTrack(kart.base, distance, lane, true)
    kart.base.rotateY(angle)
    for (const wheel of kart.wheels) {
      wheel.rotation.set(distance / 0.48, wheel.position.z > 0 ? steering : 0, Math.PI / 2, "YXZ")
    }
  }

  const resize = () => {
    const { width, height } = host.getBoundingClientRect()
    if (width < 1 || height < 1) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    mapPoints,
    mapPosition(distance: number) {
      const p = trackPosition(distance).point
      return { x: (p.x / scale + 220) / 4.4, y: (p.z / scale + 230) / 4.6 }
    },
    render(race: RaceState, dt: number, steer: number) {
      if (race.status !== "paused") {
        const turn = race.lateralSpeed / (race.wasDrifting ? 6.4 : 5.2)
        const acceleration = (race.speed - lastSpeed) / Math.max(dt, 0.001)
        const grip = Math.min(race.speed / TOP_SPEED, 1)
        const settle = race.elapsed === 0 ? 1 : 1 - Math.exp(-dt * 14)
        yaw += (-turn * (race.wasDrifting ? 0.33 : 0.09) - yaw) * settle
        front += ((race.wasDrifting ? 0.19 : -0.28) * steer - front) * settle
        const pitch = race.elapsed === 0 ? 0 : THREE.MathUtils.clamp(-acceleration / 700, -0.04, 0.055)
        player.group.rotation.x += (pitch - player.group.rotation.x) * settle
        player.group.rotation.z += (-turn * grip * 0.06 - player.group.rotation.z) * settle
        brakeLights.color.set(acceleration < -25 && race.speed > 0 ? 0xff4835 : 0xa93031)
        lastSpeed = race.speed
      }
      positionKart(player, race.distance, race.lane, yaw, front)
      rivals.forEach((kart, index) => {
        const rival = race.rivals[index]
        positionKart(kart, rival.distance, rival.lane)
        const { paint, arrows } = wakes[index]
        const active = race.draftTarget === index
        const visible = inDraftRange(race, rival) && !race.draftCooldown && !race.boost && !race.wasDrifting
        paint.color.set(active ? 0x81ffe0 : 0x4ad7ff)
        paint.opacity = active ? 0.71 + 0.29 * race.draftCharge / DRAFT_TIME : 0.68
        arrows.forEach((arrow, i) => {
          const d = rival.distance - 2.5 - i * 1.65
          arrow.visible = visible && d > race.distance + 1.1
          if (!arrow.visible) return
          orientOnTrack(arrow, d, rival.lane, true)
          arrow.position.y += 0.092
          const pulse = reduced.matches ? 0 : 0.1 * Math.sin(race.elapsed * 9 + i * 1.8)
          arrow.scale.setScalar(1 + pulse - i * 0.1)
        })
      })
      const lap = Math.floor(race.distance / CIRCUIT_LENGTH)
      crates.forEach((crate, i) => {
        crate.visible = !race.collected.has(`${lap}-${i}`)
        crate.rotation.y = race.elapsed * 1.1 + i
        crate.position.y = trackPosition(PICKUPS[i].distance).point.y + 1.6 + Math.sin(race.elapsed * 3 + i) * 0.22
      })
      jets.visible = race.boost > 0
      if (jets.visible) {
        const sling = race.boostSource === "slingshot"
        burn.color.set(sling ? 0x37f3ff : 0xff8a39)
        const flicker = reduced.matches ? 0 : Math.sin(race.elapsed * 31) * 0.13
        jets.scale.z = ((sling ? 2.55 : 2.05) + flicker) * Math.min(1, race.boost * 5)
      }
      sparks.visible = race.driftCharge > 0.06
      if (sparks.visible) {
        const ready = race.driftCharge >= DRIFT_READY
        sparks.material.color.set(ready ? 0xffeb77 : 0xff9540)
        for (let i = 0; i < 24; i++) {
          const t = ((reduced.matches ? 0 : race.elapsed * (3 + i % 3)) + i * 0.619) % 1
          const x = (1 + t * (0.28 + (i % 5) * 0.13)) * (i % 2 ? 1 : -1)
          const y = 0.1 + t * (1 - t) * (0.38 + (i % 7) * 0.22)
          const z = -1.1 - t * (ready ? 1.9 : 0.98)
          embers.setXYZ(i * 2, x, y, z)
          embers.setXYZ(i * 2 + 1, x * 1.04, y + 0.03, z - (ready ? 0.34 : 0.17))
        }
        embers.needsUpdate = true
      }
      const pace = reduced.matches ? 0 : Math.min(1, race.speed / TOP_SPEED)
      const behind = trackPosition(race.distance - 10, race.lane * 0.75).point
      behind.y += (camera.aspect < 0.8 ? 7.5 : 5.5) - 0.65 * pace
      camera.position.lerp(behind, firstFrame || race.elapsed === 0 ? 1 : 1 - Math.exp(-dt * 10))
      const lookAt = trackPosition(race.distance + 16 + 5 * pace, race.lane * 0.35).point
      lookAt.y += 1.6
      camera.lookAt(lookAt)
      const targetFov = camera.aspect < 0.8 ? 73 : race.boost > 0 && !reduced.matches ? 73 : 62 + 4 * pace
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      firstFrame = false
    },
    dispose() {
      observer.disconnect()
      const geometries = new Set<THREE.BufferGeometry>()
      const sceneMaterials = new Set<THREE.Material>()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometries.add(object.geometry)
          const used = Array.isArray(object.material) ? object.material : [object.material]
          used.forEach((m) => sceneMaterials.add(m))
        }
      })
      geometries.forEach((geometry) => geometry.dispose())
      sceneMaterials.forEach((m) => m.dispose())
      textures.forEach((texture) => texture.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
