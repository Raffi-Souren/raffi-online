import * as THREE from "three"
import { BOROUGHS } from "./borough-cup-engine"
import {
  CIRCUIT_LENGTH,
  CIRCUIT_RUNOFF,
  DRAFT_TIME,
  DRIFT_READY,
  inDraftRange,
  KART_LENGTH,
  KART_WIDTH,
  PICKUPS,
  SPRINT_TRACK,
  sprintCurvature,
  TOP_SPEED,
  type RaceState,
  type SprintCornerId,
  type SprintState,
} from "./kart-race"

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
export function circuitTrack(round?: number) {
  const path = round === undefined ? controlPoints : BOROUGHS[round].path
  const curve = new THREE.CatmullRomCurve3(
    path.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    true,
    "catmullrom",
    round === undefined ? 0.4 : 0.49,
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

  function bend(distance: number): number {
    const a = trackPosition(distance).tangent
    const b = trackPosition(distance + 8).tangent
    return THREE.MathUtils.clamp((a.x * b.z - a.z * b.x) * 7, -2.4, 2.4)
  }

  return { sample: trackPosition, bend, scale }
}

export const trackBend = circuitTrack().bend

// The sim separates the tires. Only the sprung bodies rock, in opposite
// directions. Derive the pose from race time so a pause holds it exactly.
export function kartImpactPose(race: RaceState | SprintState, reduced: boolean) {
  const hit = race.lastImpact
  if (!hit) return null
  const age = (race.elapsed - hit.time) / 0.32
  if (age < 0 || age >= 1) return null
  const recoil = reduced ? 0 : Math.sin(age * Math.PI * 2) * (1 - age) ** 2 * hit.strength
  const rival = "rivals" in race ? race.rivals[hit.rivalIndex] : sprintRivalPose(race)
  const along = rival.distance - race.distance
  const gap = "rivals" in race ? along - Math.round(along / CIRCUIT_LENGTH) * CIRCUIT_LENGTH : along
  // Positive lanes are to the right, which is negative local X looking along +Z.
  return {
    rival: hit.rivalIndex,
    pitch: hit.side ? 0 : (hit.rear ? -1 : 1) * recoil * 0.105,
    roll: hit.side * recoil * 0.14,
    x: hit.side ? -hit.side * KART_WIDTH / 2 : THREE.MathUtils.clamp((race.lane - rival.lane) / 2, -0.94, 0.94),
    z: hit.side ? THREE.MathUtils.clamp(gap / 2, -1, 1) : hit.rear ? -1.4 : 1.36,
    spread: reduced ? 0.18 : Math.sqrt(age) * (0.5 + hit.strength),
    opacity: (1 - age) * (0.45 + 0.55 * hit.strength),
  }
}

function createContactEffect(player: THREE.Group) {
  // A single short spray at the contact seam, separate from drift sparks.
  const streaks = new THREE.BufferAttribute(new Float32Array(12 * 6), 3).setUsage(THREE.DynamicDrawUsage)
  const glints = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", streaks),
    new THREE.LineBasicMaterial({ color: 0xffe49a, transparent: true, depthWrite: false }),
  )
  glints.frustumCulled = false
  player.add(glints)
  return (impact: ReturnType<typeof kartImpactPose>) => {
    glints.visible = !!impact
    if (!impact) return
    glints.material.opacity = impact.opacity
    glints.position.set(impact.x, 0.62, impact.z)
    for (let i = 0; i < 12; i++) {
      const reach = 0.08 + impact.spread * (0.7 + (i % 4) * 0.2)
      const x = (i % 2 ? 1 : -1) * (0.42 + (i % 5) * 0.23)
      const y = 0.38 + ((i * 7) % 11) * 0.063
      const z = -0.2 - (i % 3) * 0.42
      streaks.setXYZ(i * 2, x * reach, y * reach, z * reach)
      streaks.setXYZ(i * 2 + 1, x * (reach + 0.27), y * (reach + 0.27), z * (reach + 0.27))
    }
    streaks.needsUpdate = true
  }
}

// Materials, signs and the kart model, shared by the circuit and the sprint.
function createKit(scene: THREE.Scene) {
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
  const helmetGeometry = new THREE.SphereGeometry(0.51, 12, 8)
  function makeKart(color: number, options: { player?: boolean; lamps?: THREE.Material } = {}) {
    const player = options.player ?? false
    const base = new THREE.Group()
    const suspension = new THREE.Group()
    const group = new THREE.Group()
    base.add(suspension)
    suspension.add(group)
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
    for (const side of [-1, 1]) {
      if (player) cylinder(group, 0x296580, 0.22, 0.18, [side * 0.49, 1.75, -0.17]).rotation.z = Math.PI / 2
      if (!options.lamps) continue
      const lamp = new THREE.Mesh(boxGeometry, options.lamps)
      lamp.position.set(side * 0.58, 0.73, -1.24)
      lamp.scale.set(0.34, 0.15, 0.14)
      group.add(lamp)
    }
    const shadow = new THREE.Mesh(footprint, shadowMaterial)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.07
    base.add(shadow)
    scene.add(base)
    return { base, group, suspension, wheels }
  }
  return { textures, material, box, cylinder, boxGeometry, surface, sign, makeKart }
}

export function createKartScene(host: HTMLDivElement, round?: number) {
  const { sample: trackPosition, bend, scale } = circuitTrack(round)
  const borough = round === undefined ? null : BOROUGHS[round]
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const sky = borough?.sky ?? 0xb9ddec
  renderer.setClearColor(sky)
  host.appendChild(renderer.domElement)
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%"
  renderer.domElement.setAttribute("aria-hidden", "true")

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(sky, 125, 470)
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 800)
  scene.add(new THREE.HemisphereLight(0xe9f6ff, 0x796353, 2.6))
  const sun = new THREE.DirectionalLight(0xffe0ad, 2.3)
  sun.position.set(-80, 160, 60)
  scene.add(sun)
  const { textures, material, box, cylinder, boxGeometry, surface, sign, makeKart } = createKit(scene)
  const brakeLights = new THREE.MeshBasicMaterial({ color: 0xa93031 })

  const water = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), material(borough?.water ?? 0x69adb7))
  water.rotation.x = -Math.PI / 2
  scene.add(water)
  const island = new THREE.Mesh(new THREE.CylinderGeometry(130 * scale, 139 * scale, 2, 12), material(0x7c9285))
  island.position.y = 0.6
  scene.add(island)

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

  const gate = new THREE.Group()
  box(gate, 0xf0b64a, [0.65, 9, 0.65], [-9.5, 4.5, 0])
  box(gate, 0xf0b64a, [0.65, 9, 0.65], [9.5, 4.5, 0])
  const gateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(19.5, 3.2),
    sign(borough ? borough.course.toUpperCase() : "BOROUGH / GRAND PRIX", borough?.accent ?? "#23567b", "#fff1d0", 1024),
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
    const height = 10 + random(i + 320) * (round === 3 ? 94 : 33)
    const width = 8 + random(i + 640) * 8
    box(scene, i % 3 && borough ? borough.wall : buildingColors[i % buildingColors.length], [width, height, 12], [x, height / 2 + 1.5, z])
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
  for (const distance of (!borough || round === 4 ? [480, 610] : [])) {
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

  const boards = [
    [230, "BODEGA RECORDS", "#ca6556"],
    [790, "GREENPOINT RADIO", "#287680"],
    [1130, "LAST EXIT / DANCE", "#345d81"],
  ] as const
  boards.forEach(([distance, text, color], index) => {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), sign(borough?.signs[index] ?? text, borough?.accent ?? color, "#fff2cd", 768))
    orientOnTrack(board, distance, -16)
    board.rotateY(Math.PI)
    board.position.y += 6
    scene.add(board)
  })

  if (borough) {
    // Place each landmark in track coordinates so the road stays clear.
    const landmark = (d: number, side: number) => {
      const g = new THREE.Group()
      orientOnTrack(g, d, side)
      scene.add(g)
      return g
    }
    const { ink, wall } = borough
    if (round === 0) {
      // A riveted elevated line with silver cars, strip windows and a canopy.
      for (let d = 36; d <= 171; d += 15) {
        const el = landmark(d, 0)
        for (const side of [-1, 1]) {
          box(el, ink, [.8, 10, 1], [10.5 * side, 4, 0])
          box(el, ink, [1, 1, 16], [8 * side, 8.4, 0])
          box(el, ink, [4.2, .55, .65], [side * 9, 6.6, 0]).rotation.z = -.77 * side
        }
        box(el, ink, [22, .65, 1.2], [0, 8, 0])
        box(el, 0x39494c, [12, .55, 16], [0, 9, 0])
        box(el, 0xc4cbce, [4.4, 4, 14], [3, 11, 0])
        box(el, 0xf05838, [4.55, .45, 14.1], [3, 10.5, 0])
        for (let k=-2; k<=2; k++) box(el, 0x214155, [4.5, 1.4, 1.85], [3, 11.7, k * 2.65])
      }
    } else if (round === 1) {
      const globe = landmark(122, 31)
      const wire = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 10), new THREE.MeshBasicMaterial({ color: ink, wireframe: true }))
      wire.position.y = 17
      globe.add(wire)
      for (const slope of [-.38, .72]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(16, .28, 5, 52), material(0xf9c34d))
        ring.position.y = 17
        ring.rotation.set(1.2, slope, .1)
        globe.add(ring)
      }
      cylinder(globe, 0x83edeb, 16, 2, [0, 0, 0])
      cylinder(globe, ink, 4, 4, [0, 2, 0])
    } else if (round === 2) {
      for (let d = 60; d <= 170; d += 10) {
        const stands = landmark(d, -16)
        for (let row = 0; row < 9; row++) {
          box(stands, row % 3 ? ink : wall, [1.1, row + 3, 10], [row, row / 2, 0])
          for (let j=0; j<6; j++) {
            box(stands, [0xede8cc, 0xfc9357, 0x459989][(row + j + d) % 3], [.65, .8, .62], [row, row + 1.85, j * 1.45 - 4])
          }
        }
        if (d % 40 === 0) {
          box(stands, ink, [1, 24, 1], [6, 12, 0])
          for (let j=0; j<8; j++) box(stands, 0xffecac, [1.7, 1.5, 1.7], [6, 24 + j % 2 * 2, Math.floor(j / 2) * 2 - 3])
        }
      }
    } else if (round === 3) {
      for (let d = 25; d < 163; d += 12) {
        const side = d % 24 === 1 ? 1 : -1
        const tower = landmark(d, side * 21)
        const h = 40 + random(d) * 49
        box(tower, ink, [13, h, 18], [0, h/2 - 1, 0])
        for (let j = 0; j < h / 4; j++) {
          box(tower, j % 4 ? wall : 0xffce78, [.3, 1.6, 16], [6.5 * side, 2 + j*4, 0])
        }
        box(tower, side > 0 ? 0x50e8ff : 0xff458c, [.5, 10, 3], [6.8 * side, 9, 0])
      }
    } else {
      const ferry = landmark(83, -42)
      box(ferry, 0x252d43, [16, 5, 54], [0, -1, 0])
      for (const y of [3,7,11]) {
        box(ferry, 0xff7025, [16, 4, 48-y], [0, y, 0])
        for (let i=-6; i<=6; i++) box(ferry, ink, [16.1, 1.8, 1.9], [0, y, i*2.8])
        box(ferry, 0xfbf2bb, [14, 1.8, 48.1-y], [0, y, 0])
      }
      for (const x of [-5,5]) cylinder(ferry, ink, 1.2, 6, [x, 15, 4])
    }
    // Batch static beams, windows and roadside markings before adding karts.
    scene.updateMatrixWorld()
    const pieces: THREE.Mesh<THREE.BoxGeometry,THREE.MeshStandardMaterial>[] = []
    scene.traverse(o => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.geometry === boxGeometry) pieces.push(o)
    })
    const batch = new THREE.InstancedMesh(boxGeometry, material(0xffffff), pieces.length)
    pieces.forEach((part, i) => {
      batch.setMatrixAt(i, part.matrixWorld)
      batch.setColorAt(i, part.material.color)
      part.removeFromParent()
    })
    scene.add(batch)
  }

  const player = makeKart(0x4ac6d0, { player: true, lamps: brakeLights })
  const showContact = createContactEffect(player.base)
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
  const dropMaterial = borough ? sign("DROP", "#86215e", "#fff4b5", 180) : pickupMaterial
  const pulse = new THREE.Mesh(new THREE.RingGeometry(.87, 1, 48),
    new THREE.MeshBasicMaterial({color: 0xff57aa, transparent: true, depthWrite: false, side: THREE.DoubleSide}))
  pulse.rotation.x = -Math.PI / 2
  pulse.visible = false
  scene.add(pulse)
  const crates = PICKUPS.map((pickup) => {
    const mesh = new THREE.Mesh(pickupGeometry, pickup.lane === 0 ? dropMaterial : pickupMaterial)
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
    mapPoints, bend,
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
      if (race.cup) {
        const { pulse: left, hop } = race.cup
        pulse.visible = left > 0
        if (left > 0) {
          pulse.position.copy(player.base.position)
          pulse.position.y += .35
          pulse.scale.setScalar(reduced.matches ? 3 : 2 + 24 * (.6 - left))
          pulse.material.opacity = left
        }
        const lift = Math.sin(Math.PI * hop / .24) * (reduced.matches ? .08 : .54)
        player.suspension.position.y = lift
        for (const wheel of player.wheels) wheel.position.y = .48 + lift
      }
      const impact = kartImpactPose(race, reduced.matches)
      showContact(impact)
      player.suspension.rotation.set(impact?.pitch ?? 0, 0, impact?.roll ?? 0)
      rivals.forEach((kart, index) => {
        const rival = race.rivals[index]
        kart.base.visible = rival.distance < CIRCUIT_RUNOFF
        if (impact?.rival === index) kart.suspension.rotation.set(-impact.pitch, 0, -impact.roll)
        else kart.suspension.rotation.set(0, 0, 0)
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
      // At low speed the camera's natural chase lag disappears. Leave room
      // behind the bumper for a rival's nose to stay in frame.
      const behind = trackPosition(race.distance - (11.5 - 1.5 * pace), race.lane * 0.75).point
      behind.y += (camera.aspect < 0.8 ? 7.5 : 5.5) - 0.65 * pace
      camera.position.lerp(behind, firstFrame || race.elapsed === 0 ? 1 : 1 - Math.exp(-dt * 10))
      const lookAt = trackPosition(race.distance + 16 + 5 * pace, race.lane * 0.35).point
      lookAt.y += 1.6
      camera.lookAt(lookAt)
      const targetFov = camera.aspect < 0.8 ? 73 : race.boost > 0 && !reduced.matches ? 73 : 62 + 4 * pace
      camera.fov += (targetFov - camera.fov) * (firstFrame ? 1 : Math.min(1, dt * 5))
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
      scene.traverse(obj => { if (obj instanceof THREE.InstancedMesh) obj.dispose() })
      textures.forEach((texture) => texture.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}

// ------------------------------------------------------------------ sprint

// The sprint's road runs a little before the grid and past the finish to the shop door.
const SPRINT_BEFORE = 45
const SPRINT_AFTER = 78

/** The sprint's centre line, one sample a metre, integrated from the sim's own curvature. */
function buildSprintPath() {
  const count = Math.ceil(SPRINT_BEFORE + SPRINT_TRACK.length + SPRINT_AFTER) + 2
  const xs = new Float64Array(count)
  const zs = new Float64Array(count)
  const hs = new Float64Array(count)
  let x = 0
  let z = -SPRINT_BEFORE
  let heading = 0
  for (let i = 0; i < count; i++) {
    xs[i] = x
    zs[i] = z
    hs[i] = heading
    const distance = i - SPRINT_BEFORE
    const curvature = distance < 0 ? 0 : sprintCurvature(distance + 0.5)
    const middle = heading - curvature * 0.5
    x += Math.sin(middle)
    z += Math.cos(middle)
    heading -= curvature
  }
  return { xs, zs, hs, count }
}
let sprintPathCache: ReturnType<typeof buildSprintPath> | null = null

/** Where a lane of the sprint is in the world. Positive lanes are on the driver's right. */
function sprintPose(distance: number, lane = 0) {
  const path = (sprintPathCache ??= buildSprintPath())
  const t = Math.max(0, Math.min(path.count - 1.0001, distance + SPRINT_BEFORE))
  const i = Math.floor(t)
  const f = t - i
  const x = path.xs[i] + (path.xs[i + 1] - path.xs[i]) * f
  const z = path.zs[i] + (path.zs[i + 1] - path.zs[i]) * f
  const heading = path.hs[i] + (path.hs[i + 1] - path.hs[i]) * f
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  return { x: x - cos * lane, z: z + sin * lane, heading }
}

export interface SprintGhostPose {
  distance: number
  lane: number
}

/** If Tess wins, let her brake on the open road past the line. If the player
 * wins, show where she was when they crossed, before her result was timed. */
export function sprintRivalPose(race: SprintState): SprintGhostPose {
  const { rival } = race
  if (rival.finishTime === null || rival.finishTime >= race.elapsed) return race.rivalAtFinish ?? rival
  const elapsed = race.elapsed - rival.finishTime
  const runoff = SPRINT_AFTER - 16 // leave room for the shop door
  const coast = runoff * (1 - Math.exp(-elapsed * rival.speed / runoff))
  const nose = Math.abs(rival.lane - race.lane) < KART_WIDTH ? race.distance + KART_LENGTH : race.distance
  return { distance: Math.max(nose, rival.distance + coast), lane: rival.lane }
}

/** The translucent time trial ghost fades before crossing either live kart. */
export function ghostOpacity(ghost: SprintGhostPose, player: SprintGhostPose, rival: SprintGhostPose) {
  const clearance = (kart: SprintGhostPose) => Math.max(
    Math.abs(kart.distance - ghost.distance) - KART_LENGTH,
    Math.abs(kart.lane - ghost.lane) - KART_WIDTH,
  )
  return 0.26 * THREE.MathUtils.smoothstep(Math.min(clearance(player), clearance(rival)), 0, 2)
}

export function createSprintScene(host: HTMLDivElement) {
  const track = SPRINT_TRACK
  const corner = (id: SprintCornerId) => track.corners.find((entry) => entry.id === id)!
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const night = 0x0c1524
  renderer.setClearColor(night)
  host.appendChild(renderer.domElement)
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%"
  renderer.domElement.setAttribute("aria-hidden", "true")

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(night, 80, 600)
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500)
  scene.add(new THREE.HemisphereLight(0x7d93c4, 0x2b2118, 1.6))
  const moon = new THREE.DirectionalLight(0xc4d6ff, 0.85)
  moon.position.set(-160, 220, 260)
  scene.add(moon)
  const { textures, material, box, cylinder, boxGeometry, surface, sign, makeKart } = createKit(scene)
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")

  const place = (object: THREE.Object3D, distance: number, lane = 0, y = 0) => {
    const pose = sprintPose(distance, lane)
    object.position.set(pose.x, y, pose.z)
    object.rotation.set(0, pose.heading, 0)
    return object
  }
  const basic = (color: number, options: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, ...options })
  const twoSided = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide })
  const additive = (color: number, opacity: number, map: THREE.Texture | null = null) =>
    new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })

  // ---------------------------------------------------------------- textures
  const glow = surface(128, 128, (ctx) => {
    const shade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    shade.addColorStop(0, "#ffffffff")
    shade.addColorStop(0.35, "#ffffff70")
    shade.addColorStop(1, "#ffffff00")
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 128, 128)
  })
  const asphalt = surface(256, 512, (ctx) => {
    ctx.fillStyle = "#2c323d"
    ctx.fillRect(0, 0, 256, 512)
    // Worn tire lines a little lighter than the rest, still wet from the river air.
    for (const x of [58, 92, 164, 198]) {
      const line = ctx.createLinearGradient(x - 14, 0, x + 14, 0)
      line.addColorStop(0, "#3b425000")
      line.addColorStop(0.5, "#3e4654")
      line.addColorStop(1, "#3b425000")
      ctx.fillStyle = line
      ctx.fillRect(x - 14, 0, 28, 512)
    }
    let seed = 913
    const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = noise() > 0.55 ? "#ffffff1c" : "#0000002a"
      ctx.fillRect(noise() * 256, noise() * 512, 1 + noise(), 1 + noise() * 2)
    }
  })
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping
  asphalt.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  // The pier deck: dark planks laid across the road.
  const planks = surface(256, 512, (ctx) => {
    let seed = 41
    const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let row = 0; row < 16; row++) {
      const shade = 46 + Math.floor(noise() * 18)
      ctx.fillStyle = `rgb(${shade + 14},${shade + 2},${shade - 8})`
      ctx.fillRect(0, row * 32, 256, 32)
      ctx.fillStyle = "#00000030"
      for (let grain = 0; grain < 7; grain++) ctx.fillRect(0, row * 32 + 3 + grain * 4 + noise() * 2, 256, 1)
      ctx.fillStyle = "#130d0a"
      ctx.fillRect(0, row * 32, 256, 3)
      ctx.fillStyle = "#1b120d"
      ctx.fillRect(Math.floor(noise() * 200) + 20, row * 32, 3, 32)
      ctx.fillStyle = "#d8c7a060"
      ctx.fillRect(18, row * 32 + 14, 3, 3)
      ctx.fillRect(235, row * 32 + 14, 3, 3)
    }
  })
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping
  planks.anisotropy = asphalt.anisotropy

  const pier = corner("pier")
  const bridgeEnd = corner("bridge").start
  const end = track.length + SPRINT_AFTER - 2

  // ---------------------------------------------------------------- ground and water
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(5000, 5000),
    new THREE.MeshStandardMaterial({ color: 0x0b1a2a, roughness: 0.32, metalness: 0.2 }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.y = -1.6
  scene.add(water)
  // Land is everything on the driver's left of the waterfront, so the river follows
  // the course: off the pier, then off the bridge straight until Old Fulton.
  const shoreEnd = 990
  const shore: THREE.Vector2[] = [new THREE.Vector2(-1600, SPRINT_BEFORE)]
  for (let d = -SPRINT_BEFORE; d <= shoreEnd; d += 3) {
    const pose = sprintPose(d, 12)
    shore.push(new THREE.Vector2(pose.x, -pose.z))
  }
  // Past Old Fulton the street turns inland and the waterfront bends away north.
  const lastShore = shore[shore.length - 1]
  shore.push(new THREE.Vector2(lastShore.x + 110, lastShore.y - 90), new THREE.Vector2(2600, lastShore.y - 90), new THREE.Vector2(2600, 1800), new THREE.Vector2(-1600, 1800))
  const land = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(shore)), twoSided(0x252a30))
  land.rotation.x = -Math.PI / 2
  land.position.y = -0.02
  scene.add(land)

  function ribbon(from: number, to: number, left: number, right: number, y: number, surfaceMaterial: THREE.Material, metresPerTile = 0, step = 2) {
    const positions: number[] = []
    const uv: number[] = []
    const indices: number[] = []
    const n = Math.max(1, Math.ceil((to - from) / step))
    for (let i = 0; i <= n; i++) {
      const d = from + ((to - from) * i) / n
      const a = sprintPose(d, left)
      const b = sprintPose(d, right)
      positions.push(a.x, y, a.z, b.x, y, b.z)
      const v = metresPerTile ? d / metresPerTile : 0
      uv.push(0, v, 1, v)
      if (i < n) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, surfaceMaterial)
    scene.add(mesh)
    return mesh
  }
  /** A vertical strip along a lane: rails, quay walls and kerb faces. */
  function wall(from: number, to: number, lane: number, bottom: number, top: number, wallMaterial: THREE.Material, step = 3) {
    const positions: number[] = []
    const indices: number[] = []
    const n = Math.max(1, Math.ceil((to - from) / step))
    for (let i = 0; i <= n; i++) {
      const p = sprintPose(from + ((to - from) * i) / n, lane)
      positions.push(p.x, bottom, p.z, p.x, top, p.z)
      if (i < n) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, wallMaterial)
    scene.add(mesh)
    return mesh
  }
  const deck = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.86, side: THREE.DoubleSide })
  planks.repeat.set(1, 1)
  ribbon(-SPRINT_BEFORE, bridgeEnd, -12.5, 12, 0.03, deck, 8, 1.5)
  const road = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide })
  ribbon(bridgeEnd, end, -8.6, 8.6, 0.04, road, 9)
  const pavement = material(0x3d4248)
  ribbon(bridgeEnd, end, 8.6, 12.5, 0.12, pavement)
  ribbon(bridgeEnd, end, -12.5, -8.6, 0.12, pavement)
  const kerbFace = twoSided(0x6c6f72)
  wall(bridgeEnd, end, 8.6, 0.03, 0.13, kerbFace)
  wall(bridgeEnd, end, -8.6, 0.03, 0.13, kerbFace)
  const edgeLine = basic(0xe9dcbf)
  ribbon(-SPRINT_BEFORE + 2, end - 4, 7.95, 8.12, 0.07, edgeLine, 0, 3)
  ribbon(-SPRINT_BEFORE + 2, end - 4, -8.12, -7.95, 0.07, edgeLine, 0, 3)
  // The quay: a stone face down to the water, timber piles and a rail along the river.
  wall(-SPRINT_BEFORE, shoreEnd, 12.05, -1.7, -0.01, twoSided(0x2f3236))
  const railMaterial = twoSided(0x15201f)
  // Timber wheel stops edge the pier road, right where a kart's side meets the limit.
  const timber = twoSided(0x3a271b)
  for (const side of [-1, 1]) wall(-SPRINT_BEFORE, bridgeEnd, side * 8.72, 0.02, 0.3, timber, 1.5)
  wall(-SPRINT_BEFORE, shoreEnd, 11.4, 1.02, 1.12, railMaterial, 2)
  wall(-SPRINT_BEFORE, shoreEnd, 11.4, 0.55, 0.6, railMaterial, 2)
  const piles: THREE.Matrix4[] = []
  const posts: THREE.Matrix4[] = []
  for (let d = -SPRINT_BEFORE; d <= shoreEnd; d += 2.5) {
    const rail = sprintPose(d, 11.4)
    posts.push(new THREE.Matrix4().makeScale(0.08, 1.12, 0.08).setPosition(rail.x, 0.56, rail.z))
    if (Math.round(d / 2.5) % 2) continue
    const pile = sprintPose(d, 12.7)
    piles.push(new THREE.Matrix4().makeScale(0.32, 2.4, 0.32).setPosition(pile.x, -0.9, pile.z))
  }
  const instanced = (geometry: THREE.BufferGeometry, meshMaterial: THREE.Material, matrices: THREE.Matrix4[]) => {
    const mesh = new THREE.InstancedMesh(geometry, meshMaterial, matrices.length)
    matrices.forEach((m, index) => mesh.setMatrixAt(index, m))
    mesh.instanceMatrix.needsUpdate = true
    scene.add(mesh)
    return mesh
  }
  const roundGeometry = new THREE.CylinderGeometry(1, 1, 1, 10)
  instanced(roundGeometry, material(0x2b2019), piles)
  instanced(roundGeometry, railMaterial, posts)

  // ---------------------------------------------------------------- the pier hairpin
  // Mooring bollards mark the tight inside. The kart's side touches them exactly where
  // the race counts a scrape, so what you see is what costs you.
  const bollards: THREE.Matrix4[] = []
  const bands: THREE.Matrix4[] = []
  const chain: number[] = []
  const insideSide = Math.sign(pier.curvature)
  // Kart half width 0.95, bollard radius 0.34: their faces touch at the scrape line.
  const bollardLane = insideSide * (pier.insideEdge + 0.95 + 0.34)
  let previousTop: THREE.Vector3 | null = null
  for (let d = pier.start - 8; d <= pier.end + 8; d += 2.6) {
    const p = sprintPose(d, bollardLane)
    bollards.push(new THREE.Matrix4().makeScale(0.34, 0.95, 0.34).setPosition(p.x, 0.5, p.z))
    bands.push(new THREE.Matrix4().makeScale(0.36, 0.16, 0.36).setPosition(p.x, 0.72, p.z))
    const top = new THREE.Vector3(p.x, 0.92, p.z)
    if (previousTop) {
      const sag = previousTop.clone().lerp(top, 0.5)
      sag.y -= 0.28
      chain.push(previousTop.x, previousTop.y, previousTop.z, sag.x, sag.y, sag.z, sag.x, sag.y, sag.z, top.x, top.y, top.z)
    }
    previousTop = top
  }
  instanced(roundGeometry, material(0x15171b), bollards)
  instanced(roundGeometry, basic(0xf2c14e), bands)
  const chainLine = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(chain, 3)),
    new THREE.LineBasicMaterial({ color: 0x8d949b }),
  )
  scene.add(chainLine)

  // Kerbs on the inside of Old Fulton and the shop corner, red and white.
  const kerbRed: THREE.Matrix4[] = []
  const kerbWhite: THREE.Matrix4[] = []
  for (const id of ["fulton-in", "fulton-out", "shop"] as const) {
    const bend = corner(id)
    const side = Math.sign(bend.curvature)
    let index = 0
    for (let d = bend.start - 4; d <= bend.end + 4; d += 1.2, index++) {
      const p = sprintPose(d, side * (bend.insideEdge + 1.4))
      const m = new THREE.Matrix4().makeRotationY(p.heading).premultiply(new THREE.Matrix4().makeTranslation(p.x, 0.09, p.z))
      m.multiply(new THREE.Matrix4().makeScale(0.9, 0.1, 1.15))
      ;(index % 2 ? kerbWhite : kerbRed).push(m)
    }
  }
  instanced(boxGeometry, basic(0xc8352f), kerbRed)
  instanced(boxGeometry, basic(0xeee6d6), kerbWhite)

  // ---------------------------------------------------------------- street lights
  // Pools of lamplight on the road are what you read at night, so each lamp lights a spot.
  const lampPosts: THREE.Matrix4[] = []
  const lampArms: THREE.Matrix4[] = []
  const lampHeads: THREE.Matrix4[] = []
  const pools: THREE.Matrix4[] = []
  const halos: number[] = []
  let lampIndex = 0
  for (let d = -30; d < track.length + 50; d += 31, lampIndex++) {
    const side = lampIndex % 2 ? 1 : -1
    const post = sprintPose(d, side * 9.9)
    const head = sprintPose(d, side * 8.2)
    lampPosts.push(new THREE.Matrix4().makeScale(0.13, 7.4, 0.13).setPosition(post.x, 3.7, post.z))
    const arm = new THREE.Matrix4().makeRotationY(post.heading).premultiply(new THREE.Matrix4().makeTranslation((post.x + head.x) / 2, 7.3, (post.z + head.z) / 2))
    arm.multiply(new THREE.Matrix4().makeScale(1.9, 0.12, 0.12))
    lampArms.push(arm)
    lampHeads.push(new THREE.Matrix4().makeScale(0.6, 0.22, 0.6).setPosition(head.x, 7.15, head.z))
    halos.push(head.x, 7.05, head.z)
    const pool = sprintPose(d, side * 4.2)
    pools.push(new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(pool.x, 0.09, pool.z)).multiply(new THREE.Matrix4().makeScale(15, 15, 1)))
  }
  instanced(roundGeometry, material(0x1e2826), lampPosts)
  instanced(boxGeometry, material(0x1e2826), lampArms)
  instanced(roundGeometry, basic(0xffe2b0), lampHeads)
  instanced(new THREE.PlaneGeometry(1, 1), additive(0xffbe78, 0.34, glow), pools)
  const haloPoints = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(halos, 3)),
    new THREE.PointsMaterial({ map: glow, color: 0xffc98a, size: 5.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  scene.add(haloPoints)

  // ---------------------------------------------------------------- vinyl stacks
  const label = surface(256, 256, (ctx) => {
    ctx.fillStyle = "#101114"
    ctx.beginPath()
    ctx.arc(128, 128, 128, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = "#2a2d33"
    for (let r = 50; r < 124; r += 4) {
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(128, 128, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = "#e8692f"
    ctx.beginPath()
    ctx.arc(128, 128, 46, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#f2e6c8"
    ctx.font = "bold 20px Trebuchet MS, sans-serif"
    ctx.textAlign = "center"
    ctx.fillText("BADCO", 128, 122)
    ctx.font = "bold 12px Trebuchet MS, sans-serif"
    ctx.fillText("LAST COPY", 128, 142)
    ctx.fillStyle = "#101114"
    ctx.beginPath()
    ctx.arc(128, 128, 4, 0, Math.PI * 2)
    ctx.fill()
  })
  const discGeometry = new THREE.CylinderGeometry(1.3, 1.3, 0.09, 36)
  const discSide = material(0x111216)
  const discTop = new THREE.MeshStandardMaterial({ map: label, roughness: 0.35 })
  const beamGeometry = new THREE.CylinderGeometry(1.35, 1.35, 26, 20, 1, true)
  const stacks = track.pads.map((pad) => {
    const group = new THREE.Group()
    for (let i = 0; i < 5; i++) {
      const disc = new THREE.Mesh(discGeometry, i === 4 ? [discSide, discTop, discSide] : discSide)
      disc.position.y = 0.12 + i * 0.1
      disc.rotation.y = i * 0.7
      group.add(disc)
    }
    const beam = new THREE.Mesh(beamGeometry, additive(0xffa25a, 0.14))
    beam.position.y = 13
    group.add(beam)
    place(group, pad.distance, pad.lane)
    scene.add(group)
    return { group, top: group.children[4], beam }
  })

  // ---------------------------------------------------------------- the Brooklyn Bridge
  const bridgeAt = 700
  const deckMid = sprintPose(bridgeAt, 90)
  const bridgeHeading = sprintPose(bridgeAt).heading
  const span = new THREE.Group()
  span.position.set(deckMid.x, 0, deckMid.z)
  span.rotation.y = bridgeHeading
  scene.add(span)
  const granite = material(0x8a7f71)
  // In the span's frame x runs across the river (the road is at x = 90) and z along the road.
  box(span, 0x3b4651, [400, 2.6, 22], [0, 17, 0])
  for (const side of [-1, 1]) box(span, 0x2c353d, [400, 3.6, 0.6], [0, 19.5, side * 11])
  for (const x of [122, 168]) box(span, 0x6e665b, [10, 16, 20], [x, 8, 0])
  const towerX = 35
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(boxGeometry, granite)
    leg.scale.set(8, 88, 9)
    leg.position.set(towerX, 43, side * 9.5)
    span.add(leg)
  }
  for (const [y, height] of [[92, 14], [74, 10]] as const) {
    const block = new THREE.Mesh(boxGeometry, granite)
    block.scale.set(9, height, 29)
    block.position.set(towerX, y, 0)
    span.add(block)
  }
  box(span, 0x5c564d, [16, 6, 34], [towerX, 1, 0])
  // Main cables, suspenders and the lights strung along them.
  const cableLines: number[] = []
  const cableLights: number[] = []
  const cableHeight = (x: number) => {
    const run = x >= towerX ? 200 - towerX : towerX + 200
    const t = Math.min(1, Math.abs(x - towerX) / run)
    return 21 + 78 * (1 - t) * (1 - t)
  }
  for (const side of [-1, 1]) {
    let previous: THREE.Vector3 | null = null
    for (let x = -198; x <= 198; x += 6) {
      const point = new THREE.Vector3(x, cableHeight(x), side * 11)
      if (previous) cableLines.push(previous.x, previous.y, previous.z, point.x, point.y, point.z)
      if (point.y > 22) cableLines.push(point.x, point.y, point.z, point.x, 20, point.z)
      cableLights.push(point.x, point.y, point.z)
      previous = point
    }
  }
  span.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(cableLines, 3)),
    new THREE.LineBasicMaterial({ color: 0x6f7f8e }),
  ))
  span.add(new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(cableLights, 3)),
    new THREE.PointsMaterial({ map: glow, color: 0xfff0c8, size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  ))

  // ---------------------------------------------------------------- Manhattan across the river
  const skyline = surface(2048, 256, (ctx) => {
    ctx.clearRect(0, 0, 2048, 256)
    let seed = 1907
    const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    let x = 0
    while (x < 2048) {
      const width = 18 + noise() * 46
      const height = 40 + noise() * (x > 700 && x < 1100 ? 210 : 120)
      ctx.fillStyle = noise() > 0.5 ? "#141d2c" : "#111827"
      ctx.fillRect(x, 256 - height, width, height)
      for (let wy = 256 - height + 6; wy < 252; wy += 7) {
        for (let wx = x + 3; wx < x + width - 3; wx += 5) {
          if (noise() > 0.72) {
            ctx.fillStyle = noise() > 0.25 ? "#ffd99a" : "#9fd2ff"
            ctx.fillRect(wx, wy, 2, 3)
          }
        }
      }
      x += width + noise() * 4
    }
  })
  const skylineMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 260),
    new THREE.MeshBasicMaterial({ map: skyline, transparent: true, fog: false, depthWrite: false }),
  )
  skylineMesh.position.set(450, 120, 1150)
  skylineMesh.rotation.y = Math.PI
  scene.add(skylineMesh)

  // ---------------------------------------------------------------- BADCO flyers
  const flyerArt = [
    (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = "#e8692f"
      ctx.fillRect(0, 0, 256, 340)
      ctx.fillStyle = "#1b2027"
      ctx.fillRect(0, 214, 256, 36)
      ctx.fillStyle = "#f2e6c8"
      ctx.font = "900 74px Impact, Arial Black, sans-serif"
      ctx.textAlign = "center"
      ctx.fillText("BADCO", 128, 112)
      ctx.font = "bold 22px Trebuchet MS, sans-serif"
      ctx.fillText("FRIDAY · FURMAN ST", 128, 240)
      ctx.fillStyle = "#1b2027"
      ctx.font = "bold 18px Trebuchet MS, sans-serif"
      ctx.fillText("BRING YOUR OWN CRATE", 128, 300)
    },
    (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = "#1b2027"
      ctx.fillRect(0, 0, 256, 340)
      ctx.fillStyle = "#e8692f"
      ctx.beginPath()
      ctx.arc(128, 150, 82, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = "#1b2027"
      ctx.beginPath()
      ctx.arc(128, 150, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = "#f2e6c8"
      ctx.font = "900 34px Impact, Arial Black, sans-serif"
      ctx.textAlign = "center"
      ctx.fillText("BAD COMPANY", 128, 54)
      ctx.font = "bold 20px Trebuchet MS, sans-serif"
      ctx.fillText("ALL VINYL · ALL NIGHT", 128, 284)
    },
    (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = "#f2e6c8"
      ctx.fillRect(0, 0, 256, 340)
      ctx.fillStyle = "#1b2027"
      ctx.textAlign = "center"
      ctx.font = "bold 20px Trebuchet MS, sans-serif"
      ctx.fillText("WATERFRONT SPRINT", 128, 46)
      ctx.font = "900 70px Impact, Arial Black, sans-serif"
      ctx.fillText("TESS", 128, 130)
      ctx.fillStyle = "#e8692f"
      ctx.font = "900 34px Impact, Arial Black, sans-serif"
      ctx.fillText("VS. YOU?", 128, 178)
      ctx.fillStyle = "#1b2027"
      ctx.font = "bold 17px Trebuchet MS, sans-serif"
      ctx.fillText("winner keeps the last copy", 128, 236)
      ctx.fillRect(40, 262, 176, 4)
      ctx.fillText("CRIB GARAGE · TONIGHT", 128, 300)
    },
    (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = "#efe4c8"
      ctx.fillRect(0, 0, 256, 340)
      ctx.fillStyle = "#1b2027"
      ctx.textAlign = "center"
      ctx.font = "900 54px Impact, Arial Black, sans-serif"
      ctx.fillText("LOST:", 128, 80)
      ctx.font = "bold 26px Trebuchet MS, sans-serif"
      ctx.fillText("ONE RECORD", 128, 126)
      ctx.font = "16px Trebuchet MS, sans-serif"
      ctx.fillText("last seen in a crate", 128, 176)
      ctx.fillText("on the back of a go-kart", 128, 198)
      ctx.fillStyle = "#e8692f"
      ctx.font = "900 30px Impact, Arial Black, sans-serif"
      ctx.fillText("ASK TESS", 128, 270)
    },
  ]
  const flyerTextures = flyerArt.map((draw) => surface(256, 340, (ctx) => {
    draw(ctx)
    // Wheat paste: streaks where the brush went over the paper.
    ctx.fillStyle = "#00000022"
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 53) % 256, (i * 97) % 340, 2, 18)
  }))
  // Two slots show real BADCO flyers from the room once they load; until then, drawn ones.
  const flyerMaterials = [...flyerTextures, flyerTextures[0], flyerTextures[1]].map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.9 }))
  const flyerSpots: THREE.Matrix4[][] = flyerMaterials.map(() => [])
  /** Pastes flyers on a wall that faces the road at the given lane. */
  function pasteFlyers(distance: number, lane: number, count: number, seed: number) {
    const pose = sprintPose(distance, lane)
    const faceRoad = lane > 0 ? Math.PI / 2 : -Math.PI / 2
    for (let i = 0; i < count; i++) {
      const along = (i - (count - 1) / 2) * 2.05
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, pose.heading + faceRoad, (((seed * 7 + i * 3) % 5) - 2) * 0.012, "YXZ"))
      m.premultiply(new THREE.Matrix4().makeTranslation(pose.x + Math.sin(pose.heading) * along, 2.1 + ((seed + i) % 3) * 0.12, pose.z + Math.cos(pose.heading) * along))
      flyerSpots[(seed + i) % flyerSpots.length].push(m)
    }
  }
  let disposed = false
  ;["baileFunk", "keed"].forEach((name, index) => {
    const image = new Image()
    image.decoding = "async"
    image.onload = () => {
      if (disposed) return
      const canvas = document.createElement("canvas")
      canvas.width = 256
      canvas.height = 320
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      const scale = Math.max(256 / image.width, 320 / image.height)
      ctx.drawImage(image, (256 - image.width * scale) / 2, (320 - image.height * scale) / 2, image.width * scale, image.height * scale)
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      textures.push(texture)
      const slot = flyerMaterials[flyerTextures.length + index]
      slot.map = texture
      slot.needsUpdate = true
    }
    image.src = `/room/badco/${name}.webp`
  })

  // ---------------------------------------------------------------- buildings
  const brickColors = [0x5b2f28, 0x6b3a2e, 0x4a2b27, 0x6e4535, 0x3f3a3a]
  const blocks: THREE.Matrix4[] = []
  const blockColors: THREE.Color[] = []
  const fronts: THREE.Matrix4[] = []
  const windowMatrices: THREE.Matrix4[] = []
  const windowColors: THREE.Color[] = []
  /** A block whose road face sits on the given lane, `width` along the road and `depth` away from it. */
  function building(distance: number, lane: number, width: number, depth: number, height: number, color: number, seed: number) {
    const side = Math.sign(lane)
    const centre = sprintPose(distance, lane + (side * depth) / 2)
    blocks.push(new THREE.Matrix4().makeRotationY(centre.heading).premultiply(new THREE.Matrix4().makeTranslation(centre.x, height / 2, centre.z)).multiply(new THREE.Matrix4().makeScale(depth, height, width)))
    blockColors.push(new THREE.Color(color))
    // Lit windows on the face toward the road.
    const face = sprintPose(distance, lane - side * 0.06)
    const toward = side > 0 ? Math.PI / 2 : -Math.PI / 2
    const columns = Math.floor(width / 3)
    let n = seed
    for (let floor = 1; floor < Math.floor(height / 3.4); floor++) {
      for (let column = 0; column < columns; column++) {
        n = (n * 16807) % 2147483647
        const offset = (column - (columns - 1) / 2) * 3
        const m = new THREE.Matrix4().makeRotationY(face.heading + toward)
        m.premultiply(new THREE.Matrix4().makeTranslation(face.x + Math.sin(face.heading) * offset, 1.6 + floor * 3.4, face.z + Math.cos(face.heading) * offset))
        m.multiply(new THREE.Matrix4().makeScale(1.3, 1.8, 1))
        windowMatrices.push(m)
        const lit = n % 7
        windowColors.push(new THREE.Color(lit < 3 ? 0xffcf86 : lit < 4 ? 0x9ccfff : 0x1a1f28))
      }
    }
    // A dark wood shopfront at street level; flyers go up on its boards.
    const front = sprintPose(distance, lane - side * 0.12)
    fronts.push(new THREE.Matrix4().makeRotationY(front.heading).premultiply(new THREE.Matrix4().makeTranslation(front.x, 1.6, front.z)).multiply(new THREE.Matrix4().makeScale(0.3, 3.2, width * 0.8)))
  }
  // Old Fulton and the run to the shop: brick on both sides, flyers on every second front.
  let seed = 11
  for (let d = 935; d < track.length + 40; d += 17) {
    seed = (seed * 48271) % 2147483647
    for (const side of [-1, 1]) {
      if (d < shoreEnd + 10 && side > 0) continue
      const height = 9 + (seed % 5) * 3 + (side > 0 ? 2 : 0)
      building(d, side * 13, 15, 14, height, brickColors[(seed + side + 5) % brickColors.length], seed + side)
      if ((Math.floor(d / 17) + side) % 2 === 0) pasteFlyers(d + 2, side * 12.68, 3, seed % 7)
    }
  }
  // DUMBO warehouses set back along the bridge straight, clear of the bridge piers.
  for (let d = 540; d < 960; d += 38) {
    if (Math.abs(d - bridgeAt) < 34) continue
    building(d, -26, 30, 22, 18 + ((d / 38) % 3) * 6, brickColors[Math.floor(d / 38) % brickColors.length], d)
  }
  // Paste boards on the pier and along the bridge straight.
  const boards: THREE.Matrix4[] = []
  for (const [d, lane] of [[60, -12.2], [150, -12.2], [455, -12.4], [620, -12.4], [820, -12.4]] as const) {
    const boardPose = sprintPose(d, lane - 0.15)
    boards.push(new THREE.Matrix4().makeRotationY(boardPose.heading).premultiply(new THREE.Matrix4().makeTranslation(boardPose.x, 1.9, boardPose.z)).multiply(new THREE.Matrix4().makeScale(0.2, 3.4, 7)))
    pasteFlyers(d, lane, 3, Math.round(d / 10))
  }
  const blockMesh = instanced(boxGeometry, material(0xffffff), blocks)
  blockColors.forEach((color, index) => blockMesh.setColorAt(index, color))
  instanced(boxGeometry, material(0x2a1a12), fronts)
  instanced(boxGeometry, material(0x231912), boards)
  const windowMesh = instanced(new THREE.PlaneGeometry(1, 1), basic(0xffffff), windowMatrices)
  windowColors.forEach((color, index) => windowMesh.setColorAt(index, color))
  const flyerGeometry = new THREE.PlaneGeometry(1.9, 2.5)
  flyerSpots.forEach((spots, index) => instanced(flyerGeometry, flyerMaterials[index], spots))

  // ---------------------------------------------------------------- start and finish
  place(box(scene, 0xeee6d2, [16.8, 0.03, 0.5], [0, 0, 0]), 0, 0, 0.07)
  // Crib Garage, where you challenged her: left of the grid, door open to the road.
  const garagePose = sprintPose(16, -13.5)
  const garage = new THREE.Group()
  garage.position.set(garagePose.x, 0, garagePose.z)
  garage.rotation.y = garagePose.heading
  scene.add(garage)
  // In the garage's frame +x is away from the road and -x faces it.
  box(garage, 0x3a3f46, [9, 7, 18], [4.6, 3.5, 0])
  box(garage, 0x14181d, [0.2, 4.6, 7.5], [0.05, 2.3, -2])
  const garageSign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), sign("CRIB GARAGE", "#1b2027", "#f2e6c8", 768))
  garageSign.position.set(-0.05, 5.6, 0)
  garageSign.rotation.y = -Math.PI / 2
  garage.add(garageSign)
  box(garage, 0x101820, [0.9, 2.2, 1], [-0.6, 1.1, 3.2])
  const cabinetScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), basic(0x63e6d0))
  cabinetScreen.position.set(-1.07, 1.6, 3.2)
  cabinetScreen.rotation.y = -Math.PI / 2
  garage.add(cabinetScreen)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 16; col++) {
      const square = box(scene, (row + col) % 2 ? 0xeee6d2 : 0x1b2027, [1, 0.03, 1], [0, 0, 0])
      place(square, track.length + row, col - 7.5, 0.08)
    }
  }
  const gantry = new THREE.Group()
  place(gantry, track.length)
  scene.add(gantry)
  box(gantry, 0x1b2027, [0.5, 7.4, 0.5], [-9.6, 3.7, 0])
  box(gantry, 0x1b2027, [0.5, 7.4, 0.5], [9.6, 3.7, 0])
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 2.6), sign("THE LAST RECORD", "#e8692f", "#1b2027", 1024))
  banner.position.y = 6.6
  banner.rotation.y = Math.PI
  gantry.add(banner)
  // The record shop at the end of the street: dark wood, warm windows, a neon sign.
  const shopPose = sprintPose(track.length + SPRINT_AFTER - 3)
  const shopFront = new THREE.Group()
  shopFront.position.set(shopPose.x, 0, shopPose.z)
  shopFront.rotation.y = shopPose.heading + Math.PI
  scene.add(shopFront)
  box(shopFront, 0x4a2c22, [34, 16, 3], [0, 8, -1.6])
  box(shopFront, 0x2a1a12, [22, 5.4, 0.6], [0, 2.7, 0])
  const shopWindow = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), basic(0xffc477))
  shopWindow.position.set(-5.5, 2.9, 0.35)
  shopFront.add(shopWindow)
  const shopWindow2 = shopWindow.clone()
  shopWindow2.position.x = 5.5
  shopFront.add(shopWindow2)
  const neon = surface(1024, 192, (ctx) => {
    ctx.fillStyle = "#130c09"
    ctx.fillRect(0, 0, 1024, 192)
    ctx.shadowColor = "#ff8a3d"
    ctx.shadowBlur = 28
    ctx.fillStyle = "#ffd8b0"
    ctx.font = "italic 900 104px Trebuchet MS, sans-serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("Last Record", 512, 92)
  })
  const neonSign = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: neon }))
  neonSign.position.set(0, 7.6, 0.4)
  shopFront.add(neonSign)
  const neonGlow = new THREE.Mesh(new THREE.PlaneGeometry(24, 7), additive(0xff8a3d, 0.28, glow))
  neonGlow.position.set(0, 7.6, 0.6)
  shopFront.add(neonGlow)

  // ---------------------------------------------------------------- karts
  const playerLamps = new THREE.MeshBasicMaterial({ color: 0xa93031 })
  const tessLamps = new THREE.MeshBasicMaterial({ color: 0x8c2420 })
  const player = makeKart(0x4ac6d0, { player: true, lamps: playerLamps })
  const showContact = createContactEffect(player.base)
  const tess = makeKart(0xe8692f, { lamps: tessLamps })
  // Tess carries her crate on the back. The record you are racing for is in it.
  box(tess.group, 0x3a2418, [1.15, 0.62, 0.72], [0, 1.02, -0.95])
  for (const [x, color] of [[-0.32, 0xf2e6c8], [-0.08, 0x1b2027], [0.16, 0xe8692f], [0.38, 0x4ac6d0]] as const) {
    box(tess.group, color, [0.05, 0.62, 0.62], [x, 1.42, -0.95])
  }
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 3), basic(0xe8692f))
  marker.rotation.x = Math.PI
  marker.position.set(0, 2.85, 0)
  tess.group.add(marker)
  // Her brake lights are the tell, so they get a halo you can see from far back.
  const brakeGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.6), additive(0xff2a1a, 0, glow))
  brakeGlow.position.set(0, 0.8, -1.45)
  brakeGlow.rotation.y = Math.PI
  tess.group.add(brakeGlow)
  // The slipstream reads as light: a cone of tail-light glow you can sit inside.
  const wakeGeometry = new THREE.ConeGeometry(2.3, 17, 24, 1, true).translate(0, -8.5, 0).rotateX(Math.PI / 2)
  const wakeMaterial = additive(0x63e6ff, 0.05, null)
  const wakeCone = new THREE.Mesh(wakeGeometry, wakeMaterial)
  wakeCone.position.set(0, 0.75, -1.3)
  tess.group.add(wakeCone)
  // Tess's jets show when she takes a stack.
  const tessJets = new THREE.Group()
  const flame = new THREE.ConeGeometry(0.22, 1, 8).translate(0, 0.5, 0).rotateX(-Math.PI / 2)
  const tessBurn = new THREE.MeshBasicMaterial({ color: 0xff8a39, transparent: true, opacity: 0.84, depthWrite: false })
  tessJets.position.set(0, 0.46, -1.37)
  for (const side of [-1, 1]) {
    const jet = new THREE.Mesh(flame, tessBurn)
    jet.position.x = side * 0.59
    tessJets.add(jet)
  }
  tessJets.scale.z = 2.1
  tess.group.add(tessJets)

  // A personal-best ghost: the same shape in translucent light.
  const ghostMaterial = new THREE.MeshBasicMaterial({ color: 0xa6ecff, transparent: true, opacity: 0.26, depthWrite: false })
  const ghost = new THREE.Group()
  for (const [size, position] of [
    [[1.9, 0.5, 2.75], [0, 0.55, 0]],
    [[1.2, 0.4, 1.2], [0, 0.95, 0.6]],
    [[0.7, 0.75, 0.6], [0, 1.2, -0.22]],
    [[2.3, 0.15, 0.5], [0, 1.22, -1.22]],
  ] as const) {
    const part = new THREE.Mesh(boxGeometry, ghostMaterial)
    part.scale.set(size[0], size[1], size[2])
    part.position.set(position[0], position[1], position[2])
    ghost.add(part)
  }
  const ghostHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.51, 12, 8), ghostMaterial)
  ghostHelmet.position.set(0, 1.75, -0.17)
  ghost.add(ghostHelmet)
  ghost.visible = false
  scene.add(ghost)

  // Player effects: boost jets, drift sparks, scrape sparks, wind and the clean-exit ring.
  const jets = new THREE.Group()
  jets.position.set(0, 0.46, -1.37)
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
  const sparks = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", embers), new THREE.LineBasicMaterial({ color: 0xffbd46 }))
  sparks.frustumCulled = false
  player.base.add(sparks)
  const grind = new THREE.BufferAttribute(new Float32Array(18 * 6), 3).setUsage(THREE.DynamicDrawUsage)
  const scrapeSparks = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", grind), new THREE.LineBasicMaterial({ color: 0xffe1a1 }))
  scrapeSparks.frustumCulled = false
  scrapeSparks.visible = false
  player.base.add(scrapeSparks)
  const gusts = new THREE.BufferAttribute(new Float32Array(36 * 6), 3).setUsage(THREE.DynamicDrawUsage)
  const windMaterial = new THREE.LineBasicMaterial({ color: 0xd8fbff, transparent: true, opacity: 0, depthWrite: false })
  const wind = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", gusts), windMaterial)
  wind.frustumCulled = false
  player.base.add(wind)
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.25, 40), additive(0xfff0b8, 0))
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.18
  player.base.add(ring)

  // ---------------------------------------------------------------- per frame
  let firstFrame = true
  let lastSpeed = 0
  let yaw = 0
  let front = 0
  let ringAge = 9
  let scrapeAge = 9
  let scrapeSide = 1
  let shake = 0
  const placeKart = (kart: ReturnType<typeof makeKart>, distance: number, lane: number, angle = 0, steering = 0) => {
    place(kart.base, distance, lane)
    kart.base.rotateY(angle)
    for (const wheel of kart.wheels) wheel.rotation.set(distance / 0.48, wheel.position.z > 0 ? steering : 0, Math.PI / 2, "YXZ")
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
    render(race: SprintState, dt: number, steer: number, ghostPose: SprintGhostPose | null) {
      const still = reduced.matches
      const moving = race.status === "racing"
      if (race.status !== "paused") {
        const turn = race.lateralSpeed / (race.wasDrifting ? 7 : 5.6)
        const acceleration = (race.speed - lastSpeed) / Math.max(dt, 0.001)
        const grip = Math.min(race.speed / TOP_SPEED, 1)
        const settle = race.elapsed === 0 ? 1 : 1 - Math.exp(-dt * 14)
        yaw += (-turn * (race.wasDrifting ? 0.33 : 0.09) - yaw) * settle
        front += ((race.wasDrifting ? 0.19 : -0.28) * steer - front) * settle
        const pitch = race.elapsed === 0 ? 0 : THREE.MathUtils.clamp(-acceleration / 700, -0.04, 0.055)
        player.group.rotation.x += (pitch - player.group.rotation.x) * settle
        player.group.rotation.z += (-turn * grip * 0.06 - player.group.rotation.z) * settle
        playerLamps.color.set(acceleration < -25 && race.speed > 0 ? 0xff4835 : 0xa93031)
        lastSpeed = race.speed
        for (const event of race.events) {
          if (event === "clean-exit") ringAge = 0
          if (event === "scrape") {
            scrapeAge = 0
            scrapeSide = race.lane > 0 ? 1 : -1
            if (!still) shake = 0.35
          }
        }
        ringAge += dt
        scrapeAge += dt
        shake = Math.max(0, shake - dt * 1.6)
      }
      placeKart(player, race.distance, race.lane, yaw, front)
      const impact = kartImpactPose(race, still)
      showContact(impact)
      player.suspension.rotation.set(impact?.pitch ?? 0, 0, impact?.roll ?? 0)
      tess.suspension.rotation.set(-(impact?.pitch ?? 0), 0, -(impact?.roll ?? 0))

      // Tess, her tell and her slipstream.
      const rival = race.rival
      const rivalPose = sprintRivalPose(race)
      placeKart(tess, rivalPose.distance, rivalPose.lane)
      tessLamps.color.set(rival.braking ? 0xff3322 : 0x8c2420)
      ;(brakeGlow.material as THREE.MeshBasicMaterial).opacity = rival.braking ? 0.9 : 0
      tessJets.visible = rival.boost > 0 && rival.finishTime === null
      const gap = rival.distance - race.distance
      const inRange = moving && gap > 2 && gap < 24 && rival.finishTime === null
      let wake = 0.05
      let wakeColor = 0x63e6ff
      if (race.draftReady) {
        wake = still ? 0.62 : 0.5 + 0.18 * Math.sin(race.elapsed * 14)
        wakeColor = 0xffffff
      } else if (race.inWake) {
        wake = 0.18 + 0.32 * Math.min(1, race.draftCharge / DRAFT_TIME)
        wakeColor = race.draftCharge / DRAFT_TIME > 0.7 ? 0xd6fbff : 0x7cecff
      } else if (inRange && !race.draftCooldown) wake = 0.12
      wakeMaterial.opacity += (wake - wakeMaterial.opacity) * Math.min(1, dt * 10)
      wakeMaterial.color.set(wakeColor)

      // Wind past your ears in the tow, stronger as it charges; a lighter rush on boost.
      const gust = race.draftReady ? 0.7 : race.inWake ? 0.25 + 0.35 * (race.draftCharge / DRAFT_TIME) : race.boost > 0 ? 0.22 : 0
      windMaterial.opacity += ((still ? 0 : gust) - windMaterial.opacity) * Math.min(1, dt * 8)
      wind.visible = windMaterial.opacity > 0.02
      if (wind.visible) {
        for (let i = 0; i < 36; i++) {
          const t = ((race.distance * 0.09 + i * 0.618) % 1 + 1) % 1
          const x = ((i * 0.37) % 1 - 0.5) * 6.4
          const y = 0.4 + ((i * 0.53) % 1) * 2.6
          const z = 22 - t * 26
          gusts.setXYZ(i * 2, x, y, z)
          gusts.setXYZ(i * 2 + 1, x, y, z - 1.6 - (race.draftReady ? 1.6 : 0))
        }
        gusts.needsUpdate = true
      }

      // The stacks you have not taken yet.
      stacks.forEach((stack, index) => {
        const taken = race.vinyl.includes(track.pads[index].id)
        stack.group.visible = !taken
        if (!taken && !still) stack.top.rotation.y = race.elapsed * 2.2
        ;(stack.beam.material as THREE.MeshBasicMaterial).opacity = 0.1 + (still ? 0 : 0.05 * Math.sin(race.elapsed * 3 + index))
      })

      if (ghostPose) {
        ghostMaterial.opacity = ghostOpacity(ghostPose, race, rivalPose)
        ghost.visible = ghostMaterial.opacity > 0
        place(ghost, ghostPose.distance, ghostPose.lane)
      } else ghost.visible = false

      jets.visible = race.boost > 0
      if (jets.visible) {
        const sling = race.boostSource === "slingshot"
        burn.color.set(sling ? 0x37f3ff : race.boostSource === "record" ? 0xffb347 : 0xff8a39)
        const flicker = still ? 0 : Math.sin(race.elapsed * 31) * 0.13
        jets.scale.z = ((sling ? 2.55 : 2.05) + flicker) * Math.min(1, race.boost * 5)
      }
      sparks.visible = race.driftCharge > 0.06
      if (sparks.visible) {
        const ready = race.driftCharge >= DRIFT_READY
        sparks.material.color.set(ready ? 0xffeb77 : 0xff9540)
        for (let i = 0; i < 24; i++) {
          const t = ((still ? 0 : race.elapsed * (3 + (i % 3))) + i * 0.619) % 1
          const x = (1 + t * (0.28 + (i % 5) * 0.13)) * (i % 2 ? 1 : -1)
          const y = 0.1 + t * (1 - t) * (0.38 + (i % 7) * 0.22)
          const z = -1.1 - t * (ready ? 1.9 : 0.98)
          embers.setXYZ(i * 2, x, y, z)
          embers.setXYZ(i * 2 + 1, x * 1.04, y + 0.03, z - (ready ? 0.34 : 0.17))
        }
        embers.needsUpdate = true
      }
      scrapeSparks.visible = scrapeAge < 0.3
      if (scrapeSparks.visible) {
        for (let i = 0; i < 18; i++) {
          const t = still ? 0.5 : Math.min(1, scrapeAge / 0.3 + (i % 4) * 0.08)
          const x = scrapeSide * (1.05 + t * 0.6 * ((i % 3) + 1) * 0.5)
          const y = 0.3 + t * (1 - t) * (1.2 + (i % 5) * 0.3)
          const z = 0.9 - i * 0.12 - t * 1.4
          grind.setXYZ(i * 2, x, y, z)
          grind.setXYZ(i * 2 + 1, x + scrapeSide * 0.12, y + 0.08, z - 0.35)
        }
        grind.needsUpdate = true
      }
      // A clean exit rings out behind you, sound or no sound.
      const ringMaterial = ring.material as THREE.MeshBasicMaterial
      ringMaterial.opacity = ringAge < 0.65 ? 0.85 * (1 - ringAge / 0.65) : 0
      ring.scale.setScalar(still ? 1.6 : 1 + ringAge * 5)

      // The chase camera: higher and wider on a phone held upright.
      const portrait = camera.aspect < 0.8
      const pace = still ? 0 : Math.min(1, race.speed / TOP_SPEED)
      const behind = sprintPose(race.distance - (11.5 - (portrait ? 2.5 : 1.5) * pace), race.lane * 0.75)
      const target = new THREE.Vector3(behind.x, (portrait ? 7.5 : 5.5) - 0.65 * pace, behind.z)
      camera.position.lerp(target, firstFrame || race.elapsed === 0 ? 1 : 1 - Math.exp(-dt * 10))
      if (shake > 0) camera.position.x += Math.sin(race.elapsed * 90) * shake * 0.35
      const ahead = sprintPose(race.distance + 16 + 5 * pace, race.lane * 0.35)
      camera.lookAt(ahead.x, 1.6, ahead.z)
      const targetFov = portrait ? 73 : race.boost > 0 && !still ? 72 : 62 + 4 * pace
      camera.fov += (targetFov - camera.fov) * (firstFrame ? 1 : Math.min(1, dt * 5))
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      firstFrame = false
    },
    dispose() {
      disposed = true
      observer.disconnect()
      const geometries = new Set<THREE.BufferGeometry>()
      const sceneMaterials = new Set<THREE.Material>()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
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
