import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { getCodeEra, SCREEN_LOOKS, tokens, type CodeEra, type CodeEraId } from "@/lib/code-history"

export interface CodeHistorySceneState {
  era: CodeEraId
  /** 0 is the machine together, 1 is every layer pulled apart. */
  separation: number
  selectedLayer: number
  active: boolean
  motionPaused: boolean
}

/** Where a layer's tag sits on the stage, in CSS pixels from its top-left corner. */
export interface LayerLabelPoint {
  x: number
  y: number
  visible: boolean
}

export interface CodeHistorySceneController {
  update: (state: CodeHistorySceneState) => void
  rotate: (direction: number) => void
  zoom: (direction: number) => void
  reset: () => void
  dispose: () => void
}

type Vec = [number, number, number]

const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace'
const SANS = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
// The agents bob at about 30 frames a second; everything else draws on demand.
const AMBIENT_FRAME_MS = 33

/** Each era's stage: the backdrop and the platform the machine stands on. */
const STAGES: Record<CodeEraId, { clear: number; floor: number; scale: number }> = {
  assembler: { clear: 0x0d1a14, floor: 0x18342a, scale: 1 },
  code: { clear: 0x1b140b, floor: 0x3a2b18, scale: 1 },
  completion: { clear: 0x14304a, floor: 0x2d5f78, scale: 1 },
  // The laptop is the smallest machine, so it stands a little closer.
  ide: { clear: 0x14171c, floor: 0x262b33, scale: 1.35 },
  agents: { clear: 0x0b1020, floor: 0x1a2440, scale: 1 },
}

class Resources {
  geometries = new Set<THREE.BufferGeometry>()
  materials = new Set<THREE.Material>()
  textures = new Set<THREE.Texture>()
  instanced = new Set<THREE.InstancedMesh>()

  dispose() {
    this.instanced.forEach((mesh) => mesh.dispose())
    this.geometries.forEach((geometry) => geometry.dispose())
    this.materials.forEach((material) => material.dispose())
    this.textures.forEach((texture) => texture.dispose())
    this.instanced.clear()
    this.geometries.clear()
    this.materials.clear()
    this.textures.clear()
  }
}

/** A layer of the machine: where it rests, and which way it moves when the machine comes apart. */
interface Layer {
  group: THREE.Group
  explode: THREE.Vector3
  /** The tag's anchor, in the layer's own space, or from `follow` when the tag rides on one part. */
  anchor: THREE.Vector3
  follow?: THREE.Object3D
  /** Parts that also spread apart, or turn, inside the layer. */
  parts: Array<{ object: THREE.Object3D; rest: THREE.Vector3; spread: THREE.Vector3; restTurn: THREE.Euler; turn: THREE.Vector3 }>
}

/**
 * The art of code, as five small machines that come apart in layers. Every
 * model is schematic: plain shapes and screens drawn in each era's colors.
 */
export function createCodeHistoryScene(
  host: HTMLDivElement,
  initial: CodeHistorySceneState,
  onContextLost: () => void,
  onLabels: (points: LayerLabelPoint[]) => void,
): CodeHistorySceneController {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  renderer.domElement.style.display = "block"
  renderer.domElement.style.width = "100%"
  renderer.domElement.style.height = "100%"
  renderer.domElement.setAttribute("aria-hidden", "true")
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-7, 7, 5, -5, 0.1, 100)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = false
  controls.enablePan = false
  controls.minPolarAngle = 0.15
  controls.maxPolarAngle = Math.PI / 2.1
  controls.minZoom = 0.6
  controls.maxZoom = 2.4
  controls.touches.ONE = THREE.TOUCH.ROTATE
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN
  // Hand vertical swipes back to the page so the Lab still scrolls past the stage on a phone.
  renderer.domElement.style.touchAction = "pan-y"

  scene.add(new THREE.HemisphereLight(0xe4eefc, 0x2a3442, 2.2))
  const key = new THREE.DirectionalLight(0xfff1dc, 2.8)
  key.position.set(-6, 11, 9)
  scene.add(key)
  const rim = new THREE.DirectionalLight(0x9cc4ff, 1.6)
  rim.position.set(7, 5, -8)
  scene.add(rim)

  const fixed = new Resources()
  let rig = new Resources()
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x18342a, roughness: 0.95 })
  fixed.materials.add(floorMaterial)
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.05, 0.22, 64), floorMaterial)
  fixed.geometries.add(floor.geometry)
  floor.position.y = -0.11
  scene.add(floor)

  const assembly = new THREE.Group()
  scene.add(assembly)
  let layers: Layer[] = []
  let bobbers: THREE.Object3D[] = []
  let state: CodeHistorySceneState = initial
  let builtEra: CodeEraId | null = null
  let currentSeparation = initial.motionPaused ? initial.separation : Math.max(initial.separation, 0.85)
  let frameId = 0
  let lastDrawn = 0
  let previousTime = 0
  let disposed = false
  let contextLost = false
  const restTarget = new THREE.Vector3(0, 1.25, 0)
  const projected = new THREE.Vector3()

  // ------------------------------------------------------------ helpers ---

  function standard(color: number, options: { metal?: number; rough?: number; emissive?: number; glow?: number } = {}) {
    const material = new THREE.MeshStandardMaterial({
      color,
      metalness: options.metal ?? 0.08,
      roughness: options.rough ?? 0.62,
      emissive: options.emissive ?? 0x000000,
      emissiveIntensity: options.glow ?? 0,
    })
    rig.materials.add(material)
    return material
  }

  function geometry<T extends THREE.BufferGeometry>(value: T): T {
    rig.geometries.add(value)
    return value
  }

  function box(parent: THREE.Object3D, size: Vec, position: Vec, material: THREE.Material, rotation?: Vec) {
    const mesh = new THREE.Mesh(geometry(new THREE.BoxGeometry(...size)), material)
    mesh.position.set(...position)
    if (rotation) mesh.rotation.set(...rotation)
    parent.add(mesh)
    return mesh
  }

  function cylinder(parent: THREE.Object3D, radius: number, height: number, position: Vec, material: THREE.Material, rotation?: Vec, segments = 32) {
    const mesh = new THREE.Mesh(geometry(new THREE.CylinderGeometry(radius, radius, height, segments)), material)
    mesh.position.set(...position)
    if (rotation) mesh.rotation.set(...rotation)
    parent.add(mesh)
    return mesh
  }

  function texture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (context) draw(context)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    rig.textures.add(map)
    return map
  }

  /** A flat picture facing +z: screens, cards and panes. They glow, so light doesn't dim them. */
  function picture(parent: THREE.Object3D, size: [number, number], position: Vec, map: THREE.Texture, rotation?: Vec) {
    const material = new THREE.MeshBasicMaterial({ map, toneMapped: false })
    rig.materials.add(material)
    const mesh = new THREE.Mesh(geometry(new THREE.PlaneGeometry(...size)), material)
    mesh.position.set(...position)
    if (rotation) mesh.rotation.set(...rotation)
    parent.add(mesh)
    return mesh
  }

  /** Many copies of one small part (keys, lamps, memory cores) in a single draw. */
  function many(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, positions: Vec[], rotation?: Vec) {
    const mesh = new THREE.InstancedMesh(geometry(shape), material, positions.length)
    const matrix = new THREE.Matrix4()
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotation ?? [0, 0, 0])))
    positions.forEach((position, index) => {
      matrix.compose(new THREE.Vector3(...position), turn, new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(index, matrix)
    })
    rig.instanced.add(mesh)
    parent.add(mesh)
    return mesh
  }

  function grid(columns: number, rows: number, origin: Vec, step: [number, number], y?: number): Vec[] {
    const out: Vec[] = []
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) out.push([origin[0] + column * step[0], y ?? origin[1], origin[2] + row * step[1]])
    }
    return out
  }

  function layer(index: number, explode: Vec, anchor: Vec): Layer {
    const group = new THREE.Group()
    group.name = `layer-${index}`
    assembly.add(group)
    const entry: Layer = { group, explode: new THREE.Vector3(...explode), anchor: new THREE.Vector3(...anchor), parts: [] }
    layers[index] = entry
    return entry
  }

  function spread(entry: Layer, object: THREE.Object3D, direction: Vec, turn: Vec = [0, 0, 0]) {
    entry.parts.push({ object, rest: object.position.clone(), spread: new THREE.Vector3(...direction), restTurn: object.rotation.clone(), turn: new THREE.Vector3(...turn) })
  }

  // ------------------------------------------------------------ screens ---

  /** The era's screen: its code, highlighted the way that era's screens looked. */
  function screenTexture(era: CodeEra, options: { width?: number; height?: number; left?: number; top?: number; size?: number; line?: number; gutter?: boolean } = {}) {
    const look = SCREEN_LOOKS[era.id]
    const width = options.width ?? 640
    const height = options.height ?? 400
    return texture(width, height, (context) => {
      context.fillStyle = look.background
      context.fillRect(0, 0, width, height)
      let top = options.top ?? 26
      const left = options.left ?? 24
      const size = options.size ?? 19
      const lineHeight = options.line ?? 31
      if (era.id === "completion") {
        // A late-'90s window: title bar, menus, then the file.
        const bar = context.createLinearGradient(0, 0, width, 0)
        bar.addColorStop(0, "#0a246a")
        bar.addColorStop(1, "#a6caf0")
        context.fillStyle = bar
        context.fillRect(0, 0, width, 30)
        context.fillStyle = "#ffffff"
        context.font = `bold 15px ${SANS}`
        context.fillText(`${era.screen.title} - Editor`, 10, 20)
        context.fillStyle = "#d4d0c8"
        context.fillRect(0, 30, width, 26)
        context.fillStyle = "#111111"
        context.font = `14px ${SANS}`
        context.fillText("File   Edit   View   Project   Build   Help", 10, 48)
        top = 72
      }
      context.textBaseline = "top"
      context.font = `${size}px ${MONO}`
      era.screen.lines.forEach((line, row) => {
        const y = top + row * lineHeight
        let x = left
        if (options.gutter) {
          context.fillStyle = look.tones.dim
          context.fillText(String(row + 1).padStart(2, " "), left - 36, y)
        }
        for (const token of tokens(era.id, line)) {
          context.fillStyle = look.tones[token.tone]
          if (look.glow) {
            context.shadowColor = look.glow
            context.shadowBlur = 7
          }
          context.fillText(token.text, x, y)
          x += context.measureText(token.text).width
        }
      })
      context.shadowBlur = 0
      // The status line along the bottom.
      context.font = `${size - 3}px ${MONO}`
      if (era.id === "completion") {
        context.fillStyle = "#d4d0c8"
        context.fillRect(0, height - 28, width, 28)
        context.fillStyle = "#111111"
        context.fillText(era.screen.status, 10, height - 21)
      } else {
        context.fillStyle = look.tones.dim
        context.fillText(era.screen.status, left, height - 30)
      }
      if (look.glow) {
        // Scanlines on the phosphor screens.
        context.fillStyle = "rgba(0, 0, 0, 0.22)"
        for (let y = 0; y < height; y += 4) context.fillRect(0, y, width, 2)
      }
    })
  }

  function card(width: number, height: number, background: string, draw: (context: CanvasRenderingContext2D) => void) {
    return texture(width, height, (context) => {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
      context.textBaseline = "top"
      draw(context)
    })
  }

  // ------------------------------------------------------------- models ---

  function buildAssembler(era: CodeEra) {
    // 0 · the cabinet and the console's shell
    const base = layer(0, [0, 0, 0], [-2.3, 3.35, -0.45])
    const steel = standard(0x5b6670, { metal: 0.35, rough: 0.5 })
    const hub = standard(0x1d2329)
    box(base.group, [1.8, 3.2, 1.3], [-2.3, 1.6, -0.45], steel)
    // The tape drive: two reels behind a glass door, the read head between them,
    // and the vacuum columns that keep the tape slack below.
    box(base.group, [1.56, 1.12, 0.03], [-2.3, 2.42, 0.215], standard(0x1b252c, { metal: 0.3, rough: 0.2 }))
    const flange = standard(0xb9c3ca, { metal: 0.4, rough: 0.35 })
    const tape = standard(0x4a3324, { rough: 0.5 })
    for (const x of [-2.68, -1.92]) {
      cylinder(base.group, 0.31, 0.02, [x, 2.5, 0.24], flange, [Math.PI / 2, 0, 0])
      cylinder(base.group, 0.24, 0.045, [x, 2.5, 0.25], tape, [Math.PI / 2, 0, 0])
      cylinder(base.group, 0.065, 0.06, [x, 2.5, 0.265], flange, [Math.PI / 2, 0, 0], 6)
    }
    box(base.group, [0.2, 0.14, 0.06], [-2.3, 2.06, 0.245], flange)
    for (const x of [-2.62, -1.98]) box(base.group, [0.16, 0.95, 0.02], [x, 1.25, 0.215], hub)
    for (let slat = 0; slat < 4; slat++) box(base.group, [1.4, 0.035, 0.02], [-2.3, 0.3 + slat * 0.12, 0.21], hub)
    // A rack of logic beside it, its lamps showing work in progress.
    box(base.group, [0.85, 2.6, 1.2], [-3.75, 1.3, -0.55], standard(0x4c5660, { metal: 0.35, rough: 0.5 }))
    const glowing = standard(0xffd27a, { emissive: 0xffb43d, glow: 1.4 })
    const resting = standard(0x2c3238)
    const rackLamps = grid(4, 7, [-4.0, 1.25, 0.06], [0.17, 0.2]).map(([x, , row]): Vec => [x, 2.25 - (row - 0.06) * 1, 0.06])
    many(base.group, new THREE.SphereGeometry(0.04, 8, 6), glowing, rackLamps.filter((_, index) => (index * 5) % 7 < 3))
    many(base.group, new THREE.SphereGeometry(0.04, 8, 6), resting, rackLamps.filter((_, index) => (index * 5) % 7 >= 3))
    box(base.group, [3.1, 0.86, 1.6], [0.95, 0.43, 0.25], standard(0xd8d1bd))
    // 1 · core memory, inside the console
    const core = layer(1, [0, 1.05, 0], [0.4, 0.75, 0.25])
    box(core.group, [1.7, 0.05, 1.1], [0.4, 0.62, 0.25], standard(0x3b2a1b))
    const copper = standard(0xc8873a, { metal: 0.7, rough: 0.35 })
    for (let line = 0; line < 6; line++) box(core.group, [1.5, 0.012, 0.012], [0.4, 0.665, -0.2 + line * 0.18], copper)
    for (let line = 0; line < 8; line++) box(core.group, [0.012, 0.012, 0.95], [-0.24 + line * 0.18, 0.665, 0.25], copper)
    many(core.group, new THREE.TorusGeometry(0.05, 0.018, 6, 14), standard(0x2a2a2c, { metal: 0.3 }), grid(8, 6, [-0.24, 0.67, -0.2], [0.18, 0.18]), [Math.PI / 2, 0, 0.6])
    // 2 · the front panel: switches below, lamps above, the lamps reading 55
    const panel = layer(2, [0, 2.05, 0], [0.2, 1.05, 0.65])
    box(panel.group, [3.0, 0.1, 0.8], [0.95, 0.91, 0.65], standard(0x274e86, { rough: 0.45 }))
    const bits = (55).toString(2).padStart(16, "0")
    const lit = standard(0xffe07a, { emissive: 0xffc23d, glow: 1.6 })
    const dark = standard(0x3b3a30)
    const lamp = new THREE.SphereGeometry(0.045, 10, 8)
    const lampAt = (index: number): Vec => [-0.4 + index * 0.18, 0.98, 0.43]
    many(panel.group, lamp, lit, bits.split("").flatMap((bit, index) => (bit === "1" ? [lampAt(index)] : [])))
    many(panel.group, lamp.clone(), dark, bits.split("").flatMap((bit, index) => (bit === "0" ? [lampAt(index)] : [])))
    // Switches in groups of three, as octal was read.
    const white = standard(0xf2efe6)
    const orange = standard(0xe8692f)
    const toggle = new THREE.BoxGeometry(0.09, 0.05, 0.2)
    many(panel.group, toggle, white, Array.from({ length: 16 }, (_, index) => index).filter((index) => Math.floor((15 - index) / 3) % 2 === 0).map((index): Vec => [-0.4 + index * 0.18, 0.985, 0.8]))
    many(panel.group, toggle.clone(), orange, Array.from({ length: 16 }, (_, index) => index).filter((index) => Math.floor((15 - index) / 3) % 2 === 1).map((index): Vec => [-0.4 + index * 0.18, 0.985, 0.8]))
    // 3 · the deck of punch cards
    const cards = layer(3, [0, 2.6, 0.3], [3.35, 0.45, 1.1])
    const cardMaterial = standard(0xeadfc1, { rough: 0.85 })
    for (let index = 0; index < 9; index++) box(cards.group, [0.95, 0.014, 0.44], [3.35 + index * 0.012, 0.03 + index * 0.017, 1.1 - index * 0.01], cardMaterial, [0, 0.12, 0])
    const punched = card(512, 236, "#eadfc1", (context) => {
      context.fillStyle = "#6b5a3a"
      context.font = `bold 22px ${MONO}`
      context.fillText("LOOP:  ADD  R2, R1", 22, 14)
      context.fillStyle = "#2b2418"
      for (let column = 0; column < 40; column++) {
        for (let row = 0; row < 12; row++) {
          if ((column * 7 + row * 3) % 11 < 2) context.fillRect(16 + column * 12, 52 + row * 14, 6, 10)
        }
      }
    })
    picture(cards.group, [0.95, 0.44], [3.45, 0.19, 1.01], punched, [-Math.PI / 2, 0, 0.12])
    // 4 · the listing, on a green screen
    const listing = layer(4, [0, 3.3, 0.25], [1.55, 1.95, -0.2])
    const terminal = standard(0xcfc8b4)
    box(listing.group, [1.3, 1.0, 0.8], [1.55, 1.36, -0.2], terminal)
    box(listing.group, [1.16, 0.82, 0.02], [1.55, 1.38, 0.205], standard(0x111511))
    picture(listing.group, [1.08, 0.675], [1.55, 1.38, 0.22], screenTexture(era, { size: 21, line: 36, top: 30 }))
  }

  function buildCode(era: CodeEra) {
    const desk = standard(0x7a5a3c, { rough: 0.75 })
    // 0 · the desk and the minicomputer down the hall
    const base = layer(0, [0, 0, 0], [3.65, 2.05, -0.75])
    box(base.group, [5.6, 0.12, 2.3], [-0.6, 0.72, 0.1], desk)
    for (const x of [-3.25, 2.05]) box(base.group, [0.1, 0.7, 2.1], [x, 0.35, 0.1], desk)
    const shell = standard(0xe4dccb)
    box(base.group, [1.2, 1.95, 1.05], [3.65, 0.975, -0.75], shell)
    box(base.group, [1.21, 0.2, 1.06], [3.65, 1.55, -0.75], standard(0xd9772b))
    many(base.group, new THREE.SphereGeometry(0.035, 8, 6), standard(0xff5a3c, { emissive: 0xff3b1f, glow: 1.2 }), grid(6, 1, [3.32, 1.25, -0.21], [0.13, 0]))
    // 1 · the compiler: the board inside that turns words into machine code
    const compiler = layer(1, [0, 2.15, 0], [3.65, 1.25, -0.75])
    box(compiler.group, [0.95, 0.05, 0.8], [3.65, 1.05, -0.75], standard(0x2e6b3f, { rough: 0.5 }))
    many(compiler.group, new THREE.BoxGeometry(0.2, 0.05, 0.12), standard(0x15181b), grid(3, 3, [3.38, 1.1, -1.0], [0.27, 0.25]))
    const label = card(256, 128, "#15181b", (context) => {
      context.fillStyle = "#f6d28b"
      context.font = `bold 72px ${MONO}`
      context.fillText("cc", 70, 20)
    })
    picture(compiler.group, [0.3, 0.15], [3.65, 1.136, -0.5], label, [-Math.PI / 2, 0, 0])
    // 2 · the keyboard
    const keys = layer(2, [0, 1.35, 0.35], [-0.55, 1.05, 0.95])
    box(keys.group, [2.3, 0.1, 0.78], [-0.55, 0.83, 0.92], standard(0xd6cdb8))
    many(keys.group, new THREE.BoxGeometry(0.12, 0.06, 0.12), standard(0x5a4636), grid(14, 4, [-1.5, 0.91, 0.68], [0.146, 0.15]))
    box(keys.group, [0.95, 0.06, 0.12], [-0.55, 0.91, 1.28], standard(0x5a4636))
    // 3 · the terminal's case
    const body = layer(3, [0, 2.2, -0.15], [-0.55, 2.4, -0.4])
    box(body.group, [2.05, 1.55, 1.3], [-0.55, 1.55, -0.4], standard(0xd8cfb8))
    box(body.group, [1.5, 1.2, 0.7], [-0.55, 1.5, -1.25], standard(0xcbc2aa))
    box(body.group, [1.78, 1.24, 0.04], [-0.55, 1.58, 0.255], standard(0x1a140c))
    // 4 · the amber screen floats out of its case
    const screen = layer(4, [0, 2.75, 1.05], [-0.55, 2.35, 0.3])
    picture(screen.group, [1.62, 1.1], [-0.55, 1.58, 0.28], screenTexture(era, { size: 18, line: 30, top: 18, height: 400 }))
  }

  function buildCompletion(era: CodeEra) {
    const beige = standard(0xe2dccb)
    // 0 · the desk and the tower
    const base = layer(0, [0, 0, 0], [2.7, 2.6, -0.35])
    box(base.group, [6.2, 0.12, 2.3], [-0.2, 0.72, 0.1], standard(0xb59f7a, { rough: 0.7 }))
    for (const x of [-3.2, 2.8]) box(base.group, [0.1, 0.7, 2.1], [x, 0.35, 0.1], standard(0x8d7a5a))
    box(base.group, [0.72, 1.62, 1.5], [2.7, 1.59, -0.35], beige)
    box(base.group, [0.5, 0.05, 0.02], [2.7, 2.05, 0.405], standard(0x2b2b2b))
    box(base.group, [0.5, 0.12, 0.02], [2.7, 1.85, 0.405], standard(0xcfc8b6))
    cylinder(base.group, 0.035, 0.02, [2.85, 0.95, 0.41], standard(0x35d06a, { emissive: 0x35d06a, glow: 1.4 }), [Math.PI / 2, 0, 0], 10)
    // 1 · the symbol index: a card catalog of every name in the code
    const index = layer(1, [0, 2.3, 0], [2.7, 2.15, -0.35])
    const wood = standard(0x9b6b3f, { rough: 0.6 })
    box(index.group, [0.56, 0.62, 0.95], [2.7, 1.6, -0.35], wood)
    const brass = standard(0xd6b35c, { metal: 0.8, rough: 0.3 })
    for (const y of [1.45, 1.75]) {
      box(index.group, [0.5, 0.26, 0.02], [2.7, y, 0.135], standard(0xb7844f))
      box(index.group, [0.12, 0.04, 0.03], [2.7, y, 0.155], brass)
    }
    // 2 · keyboard and mouse
    const hands = layer(2, [0, 1.25, 0.4], [-0.45, 1.0, 0.95])
    box(hands.group, [2.25, 0.08, 0.72], [-0.45, 0.82, 0.92], standard(0xe6e0d0))
    many(hands.group, new THREE.BoxGeometry(0.12, 0.05, 0.12), standard(0xf6f3ec), grid(14, 4, [-1.4, 0.88, 0.68], [0.146, 0.15]))
    box(hands.group, [0.62, 0.01, 0.5], [1.25, 0.785, 0.95], standard(0x2f5aa8))
    box(hands.group, [0.2, 0.09, 0.32], [1.25, 0.83, 0.95], standard(0xece6d6))
    // 3 · the monitor and its editor
    const monitor = layer(3, [0, 2.0, -0.1], [-0.45, 2.7, -0.45])
    box(monitor.group, [2.15, 1.75, 1.45], [-0.45, 1.66, -0.45], beige)
    box(monitor.group, [1.5, 1.25, 0.75], [-0.45, 1.6, -1.4], standard(0xd8d1bf))
    box(monitor.group, [1.9, 1.42, 0.03], [-0.45, 1.7, 0.29], standard(0x2a2a2a))
    picture(monitor.group, [1.8, 1.125], [-0.45, 1.7, 0.31], screenTexture(era, { size: 18, line: 30 }))
    // 4 · the suggestions pop out of the screen
    const popup = layer(4, [0.35, 2.9, 1.45], [-0.05, 1.95, 0.45])
    const list = era.screen.popup ?? []
    const suggestions = card(320, 40 + list.length * 40, "#ffffff", (context) => {
      context.strokeStyle = "#111111"
      context.lineWidth = 3
      context.strokeRect(1.5, 1.5, 317, 37 + list.length * 40)
      context.font = `22px ${MONO}`
      list.forEach((entry, row) => {
        const picked = row === list.length - 1
        if (picked) {
          context.fillStyle = "#0a246a"
          context.fillRect(4, 18 + row * 40, 312, 38)
        }
        context.fillStyle = picked ? "#ffffff" : "#111111"
        context.fillText(entry, 16, 26 + row * 40)
      })
    })
    picture(popup.group, [0.72, (0.72 * (40 + list.length * 40)) / 320], [-0.05, 1.42, 0.34], suggestions)
  }

  function buildIde(era: CodeEra) {
    const aluminum = standard(0xb5bcc4, { metal: 0.55, rough: 0.35 })
    const look = SCREEN_LOOKS.ide
    const hingeZ = -0.45
    const tilt = 0.22
    // A point on the lid's face, in world space: across, up from the hinge, out from the glass.
    const onLid = (x: number, up: number, out = 0.05): Vec => [x, 0.42 + up * Math.cos(tilt) + out * Math.sin(tilt), hingeZ - up * Math.sin(tilt) + out * Math.cos(tilt)]
    const lidTurn: Vec = [-tilt, 0, 0]
    // 0 · the laptop
    const base = layer(0, [0, 0, 0], [1.6, 0.5, 0.9])
    box(base.group, [3.1, 0.12, 2.0], [0, 0.36, 0.55], aluminum)
    box(base.group, [2.7, 0.012, 0.9], [0, 0.425, 0.25], standard(0x1d2026))
    box(base.group, [0.9, 0.012, 0.55], [0, 0.425, 1.15], standard(0xa2a9b1, { metal: 0.5, rough: 0.3 }))
    box(base.group, [3.1, 2.0, 0.07], onLid(0, 1.0, -0.035), aluminum, lidTurn)
    const backdrop = texture(64, 64, (context) => { context.fillStyle = look.background; context.fillRect(0, 0, 64, 64) })
    picture(base.group, [2.9, 1.82], onLid(0, 1.0, 0.004), backdrop, lidTurn)
    // A mug, for scale.
    const mug = standard(0xe9e4da, { rough: 0.5 })
    cylinder(base.group, 0.17, 0.32, [2.05, 0.16, 0.95], mug)
    cylinder(base.group, 0.15, 0.02, [2.05, 0.31, 0.95], standard(0x3b2416), undefined, 24)
    const handle = new THREE.Mesh(geometry(new THREE.TorusGeometry(0.09, 0.025, 8, 16, Math.PI)), mug)
    handle.position.set(2.22, 0.17, 0.95)
    handle.rotation.set(0, 0, -Math.PI / 2)
    base.group.add(handle)
    // 1 · version control: the commit graph under the keyboard stands up and steps forward
    const history = layer(1, [0, 0.45, 1.85], [-0.2, 0.75, 0.35])
    const graph = card(512, 256, "#15181d", (context) => {
      context.lineWidth = 6
      context.strokeStyle = "#7cb7ff"
      context.beginPath(); context.moveTo(40, 80); context.lineTo(470, 80); context.stroke()
      context.strokeStyle = "#c3a6ff"
      context.beginPath(); context.moveTo(150, 80); context.bezierCurveTo(200, 80, 200, 170, 250, 170); context.lineTo(330, 170); context.bezierCurveTo(380, 170, 380, 80, 420, 80); context.stroke()
      for (const [x, y, color] of [[40, 80, "#7cb7ff"], [150, 80, "#7cb7ff"], [250, 170, "#c3a6ff"], [330, 170, "#c3a6ff"], [420, 80, "#7fd36b"], [470, 80, "#7cb7ff"]] as const) {
        context.fillStyle = color
        context.beginPath(); context.arc(x, y, 16, 0, Math.PI * 2); context.fill()
      }
      context.font = `bold 26px ${MONO}`
      context.fillStyle = "#d5d9e0"
      context.fillText("main", 36, 120)
      context.fillStyle = "#c3a6ff"
      context.fillText("fix/sum", 230, 200)
    })
    const commits = picture(history.group, [1.6, 0.8], [-0.2, 0.37, 0.55], graph, [-Math.PI / 2, 0, 0])
    spread(history, commits, [0, 0, 0], [1.05, 0, 0])
    // 2 · the editor
    const editor = layer(2, [0, 0.85, 0.95], [0.05, 0.5, 0])
    const code = screenTexture(era, { width: 512, height: 400, left: 54, top: 28, size: 17, line: 34, gutter: true })
    const editorPane = picture(editor.group, [1.62, 1.27], onLid(0.05, 1.05, 0.03), code, lidTurn)
    editor.anchor.copy(editorPane.position).add(new THREE.Vector3(0, 0.72, 0))
    // Mark the paused line (line 4, return total), as a debugger does: in the gutter, by its number.
    const pausedLine = ((28 + 3 * 34 + 8.5) / 400) * 1.27
    const marker = new THREE.Mesh(geometry(new THREE.CircleGeometry(0.03, 16)), standard(0xff5c5c, { emissive: 0xff3b3b, glow: 1.5 }))
    marker.position.set(...onLid(0.05 - 0.81 + (8 / 512) * 1.62, 1.05 + 0.635 - pausedLine, 0.034))
    marker.rotation.set(...lidTurn)
    editor.group.add(marker)
    // 3 · the file tree and the debugger spread to either side
    const sides = layer(3, [0, 0.7, 0.45], [0, 0.72, 0])
    const tree = card(176, 400, "#23262c", (context) => {
      context.font = `17px ${MONO}`
      context.fillStyle = "#8b93a0"
      context.fillText("PROJECT", 14, 16)
      for (const [row, text, color] of [[0, "▾ src", "#d5d9e0"], [1, "  sum.ts", "#e3a06b"], [2, "  sum.test.ts", "#d5d9e0"], [3, "▸ docs", "#d5d9e0"], [4, "README.md", "#d5d9e0"]] as const) {
        context.fillStyle = color
        context.fillText(text, 10, 56 + row * 30)
      }
    })
    const debug = card(176, 400, "#23262c", (context) => {
      context.font = `17px ${MONO}`
      context.fillStyle = "#8b93a0"
      context.fillText("VARIABLES", 14, 16)
      for (const [row, text, color] of [[0, "n = 10", "#d5d9e0"], [1, "i = 11", "#d5d9e0"], [2, "total = 55", "#7fd36b"]] as const) {
        context.fillStyle = color
        context.fillText(text, 14, 56 + row * 30)
      }
      context.fillStyle = "#8b93a0"
      context.fillText("CALL STACK", 14, 180)
      context.fillStyle = "#d5d9e0"
      context.fillText("sum  sum.ts:4", 14, 214)
    })
    const left = picture(sides.group, [0.56, 1.27], onLid(-1.14, 1.05, 0.03), tree, lidTurn)
    const right = picture(sides.group, [0.56, 1.27], onLid(1.14, 1.05, 0.03), debug, lidTurn)
    spread(sides, left, [-1.6, 0, 0.3])
    spread(sides, right, [1.6, 0, 0.3])
    sides.follow = right
    // 4 · the tests along the bottom
    const checks = layer(4, [0, 2.6, 0.35], [0, 0.3, 0])
    const passed = card(512, 72, "#1b2a1f", (context) => {
      context.font = `bold 24px ${MONO}`
      context.fillStyle = "#7fd36b"
      context.fillText("✓ 3 passed", 18, 22)
      context.font = `22px ${MONO}`
      context.fillStyle = "#b9e8ad"
      context.fillText("sum(10) is 55", 220, 24)
    })
    const strip = picture(checks.group, [2.84, 0.32], onLid(0, 0.24, 0.03), passed, lidTurn)
    checks.anchor.copy(strip.position).add(new THREE.Vector3(1.2, 0.2, 0))
  }

  function buildAgents(era: CodeEra) {
    const look = SCREEN_LOOKS.agents
    // 0 · the desk and a small laptop
    const base = layer(0, [0, 0, 0], [-2.4, 0.95, 0.9])
    box(base.group, [6.0, 0.12, 2.4], [0, 0.72, 0.05], standard(0x2b3442, { rough: 0.55 }))
    for (const x of [-2.8, 2.8]) box(base.group, [0.1, 0.7, 2.2], [x, 0.35, 0.05], standard(0x202734))
    box(base.group, [1.5, 0.06, 1.0], [0, 0.81, 0.45], standard(0xc3c9d0, { metal: 0.5, rough: 0.35 }))
    const tilt = 0.24
    box(base.group, [1.5, 0.98, 0.04], [0, 0.84 + 0.49 * Math.cos(tilt), -0.05 - 0.49 * Math.sin(tilt)], standard(0xc3c9d0, { metal: 0.5, rough: 0.35 }), [-tilt, 0, 0])
    const session = screenTexture(era, { width: 640, height: 400, size: 17, line: 34, top: 24, left: 18 })
    picture(base.group, [1.36, 0.85], [0, 0.84 + 0.49 * Math.cos(tilt) + 0.025 * Math.sin(tilt), -0.05 - 0.49 * Math.sin(tilt) + 0.025 * Math.cos(tilt)], session, [-tilt, 0, 0])
    // 1 · the repository and the pull request
    const repo = layer(1, [0, 1.0, 0.35], [-2.05, 1.05, 0.55])
    const sheet = standard(0xf3f5f8, { rough: 0.9 })
    for (let index = 0; index < 4; index++) box(repo.group, [0.85, 0.012, 1.05], [-2.05 + index * 0.03, 0.79 + index * 0.016, 0.45 - index * 0.03], sheet, [0, -0.1 + index * 0.05, 0])
    const pr = card(420, 220, "#ffffff", (context) => {
      context.fillStyle = "#8250df"
      context.fillRect(18, 20, 74, 36)
      context.fillStyle = "#ffffff"
      context.font = `bold 22px ${SANS}`
      context.fillText("PR", 38, 27)
      context.fillStyle = "#1f2328"
      context.font = `bold 24px ${SANS}`
      context.fillText("Reject negative n", 18, 84)
      context.fillText("in sum()", 18, 116)
      context.fillStyle = "#1a7f37"
      context.font = `20px ${SANS}`
      context.fillText("✓ Ready for review", 18, 168)
    })
    picture(repo.group, [0.84, 0.44], [-1.95, 0.86, 0.55], pr, [-Math.PI / 2, 0, -0.06])
    // 2 · the checks, standing in a row
    const checks = layer(2, [0, 1.75, 0.3], [2.05, 1.5, 0.75])
    const tick = card(128, 128, "#56d364", (context) => {
      context.strokeStyle = "#0b2e13"
      context.lineWidth = 14
      context.lineCap = "round"
      context.beginPath(); context.moveTo(34, 68); context.lineTo(56, 90); context.lineTo(96, 40); context.stroke()
    })
    const disc = new THREE.MeshBasicMaterial({ map: tick, toneMapped: false })
    rig.materials.add(disc)
    for (let index = 0; index < 3; index++) {
      const badge = new THREE.Mesh(geometry(new THREE.CircleGeometry(0.21, 32)), disc)
      badge.position.set(1.5 + index * 0.55, 1.12, 0.75)
      checks.group.add(badge)
      box(checks.group, [0.03, 0.28, 0.03], [1.5 + index * 0.55, 0.92, 0.72], standard(0x8b949e))
    }
    // 3 · the agents, each with its own little screen
    const crew = layer(3, [0, 1.25, -0.2], [0, 0.78, 0])
    const names = ["planner", "worker", "worker"]
    const colors = [0x7aa2ff, 0x56d364, 0xf0b86e]
    const spots: Vec[] = [[-1.7, 1.3, -0.75], [0, 1.5, -1.0], [1.7, 1.3, -0.75]]
    const directions: Vec[] = [[-1.1, 0.25, -0.25], [0, 0.55, -0.45], [1.1, 0.25, -0.25]]
    spots.forEach((spot, index) => {
      const unit = new THREE.Group()
      unit.position.set(...spot)
      unit.rotation.y = -spot[0] * 0.22
      box(unit, [0.62, 0.7, 0.42], [0, 0, 0], standard(0xf1f3f6, { rough: 0.35 }))
      const face = card(256, 220, look.background, (context) => {
        context.font = `bold 26px ${MONO}`
        context.fillStyle = `#${colors[index].toString(16).padStart(6, "0")}`
        context.fillText(names[index], 18, 20)
        context.font = `20px ${MONO}`
        context.fillStyle = "#8b949e"
        const steps = index === 0 ? ["read sum.ts", "plan 3 steps"] : index === 1 ? ["edit sum.ts", "+3 lines"] : ["write tests", "✓ 5 passed"]
        steps.forEach((step, row) => context.fillText(step, 18, 80 + row * 40))
      })
      picture(unit, [0.52, 0.44], [0, 0.04, 0.215], face)
      cylinder(unit, 0.012, 0.22, [0, 0.46, 0], standard(0x8b949e), undefined, 8)
      const bulb = new THREE.Mesh(geometry(new THREE.SphereGeometry(0.06, 12, 10)), standard(colors[index], { emissive: colors[index], glow: 1.6 }))
      bulb.position.set(0, 0.6, 0)
      unit.add(bulb)
      crew.group.add(unit)
      spread(crew, unit, directions[index])
      bobbers.push(unit)
      if (index === 1) crew.follow = unit
    })
    // 4 · your ask, above it all
    const ask = layer(4, [0, 1.65, 0.45], [0, 2.85, 0.35])
    const bubble = card(640, 120, "#ffffff", (context) => {
      context.font = `bold 28px ${SANS}`
      context.fillStyle = "#0b1020"
      context.fillText(era.screen.lines[0].replace(/^›\s*/, ""), 26, 42)
    })
    picture(ask.group, [2.4, 0.45], [0, 2.45, 0.35], bubble)
    const tail = new THREE.Mesh(geometry(new THREE.ConeGeometry(0.12, 0.25, 3)), standard(0xffffff))
    tail.position.set(0, 2.12, 0.33)
    tail.rotation.set(Math.PI, 0, 0)
    ask.group.add(tail)
  }

  // ---------------------------------------------------------- lifecycle ---

  function build(eraId: CodeEraId) {
    assembly.clear()
    rig.dispose()
    rig = new Resources()
    layers = []
    bobbers = []
    const era = getCodeEra(eraId)
    renderer.setClearColor(STAGES[era.id].clear)
    floorMaterial.color.setHex(STAGES[era.id].floor)
    assembly.scale.setScalar(STAGES[era.id].scale)
    if (era.id === "assembler") buildAssembler(era)
    else if (era.id === "code") buildCode(era)
    else if (era.id === "completion") buildCompletion(era)
    else if (era.id === "ide") buildIde(era)
    else buildAgents(era)
    // Each layer gets its own copy of shared finishes, so a highlight stays in one layer.
    layers.forEach(({ group }) => {
      const copies = new Map<THREE.Material, THREE.Material>()
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        const copy = (surface: THREE.Material) => {
          if (!(surface instanceof THREE.MeshStandardMaterial)) return surface
          let finish = copies.get(surface)
          if (!finish) {
            finish = surface.clone()
            rig.materials.add(finish)
            copies.set(surface, finish)
          }
          return finish
        }
        object.material = Array.isArray(object.material) ? object.material.map(copy) : copy(object.material)
      })
    })
    builtEra = era.id
    highlight()
  }

  function highlight() {
    layers.forEach(({ group }, index) => {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        const surfaces = Array.isArray(object.material) ? object.material : [object.material]
        surfaces.forEach((surface) => {
          if (!(surface instanceof THREE.MeshStandardMaterial)) return
          // Lamps and bulbs keep their own glow.
          if (surface.userData.glow === undefined) surface.userData.glow = { color: surface.emissive.getHex(), intensity: surface.emissiveIntensity }
          const own = surface.userData.glow as { color: number; intensity: number }
          const selected = index === state.selectedLayer && own.intensity === 0
          surface.emissive.setHex(selected ? 0x4a6a7a : own.color)
          surface.emissiveIntensity = selected ? 0.32 : own.intensity
        })
      })
    })
  }

  function place(time: number) {
    layers.forEach((entry) => {
      entry.group.position.copy(entry.explode).multiplyScalar(currentSeparation)
      entry.parts.forEach((part) => {
        part.object.position.copy(part.rest).addScaledVector(part.spread, currentSeparation)
        part.object.rotation.set(part.restTurn.x + part.turn.x * currentSeparation, part.restTurn.y + part.turn.y * currentSeparation, part.restTurn.z + part.turn.z * currentSeparation)
      })
    })
    if (!state.motionPaused) {
      bobbers.forEach((unit, index) => { unit.position.y += Math.sin(time / 520 + index * 1.7) * 0.05 })
    }
    // Keep the machine framed as it comes apart.
    const lift = 1.25 + currentSeparation * 1.55
    const delta = lift - controls.target.y
    if (Math.abs(delta) > 0.0001) {
      controls.target.y += delta
      camera.position.y += delta
    }
  }

  function labels() {
    const width = host.clientWidth
    const height = host.clientHeight
    onLabels(layers.map((entry) => {
      projected.copy(entry.anchor)
      if (entry.follow) projected.add(entry.follow.position)
      entry.group.localToWorld(projected).project(camera)
      return {
        x: ((projected.x + 1) / 2) * width,
        y: ((1 - projected.y) / 2) * height,
        visible: currentSeparation > 0.45 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05,
      }
    }))
  }

  function ambient() {
    return builtEra === "agents" && !state.motionPaused
  }

  function requestRender() {
    if (disposed || contextLost || !state.active || document.hidden || frameId) return
    frameId = requestAnimationFrame(render)
  }

  function render(time: number) {
    frameId = 0
    if (disposed || contextLost || !state.active || document.hidden) return
    const moving = Math.abs(state.separation - currentSeparation) >= 0.001
    if (!moving && ambient() && time - lastDrawn < AMBIENT_FRAME_MS && lastDrawn) {
      requestRender()
      return
    }
    const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 1 / 60
    previousTime = time
    lastDrawn = time
    const difference = state.separation - currentSeparation
    currentSeparation = state.motionPaused || Math.abs(difference) < 0.001 ? state.separation : currentSeparation + difference * Math.min(delta * 5.5, 1)
    place(time)
    controls.update()
    renderer.render(scene, camera)
    labels()
    host.dataset.historyEra = builtEra ?? ""
    host.dataset.historySeparation = currentSeparation.toFixed(2)
    host.dataset.historyRendered = "true"
    if (moving || ambient()) requestRender()
  }

  function reset() {
    const lift = 1.25 + currentSeparation * 1.55
    controls.target.set(restTarget.x, lift, restTarget.z)
    camera.position.set(6.8, 5.6 + lift, 9.4)
    camera.zoom = 1.05
    camera.updateProjectionMatrix()
    controls.update()
    requestRender()
  }

  function resize() {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const aspect = width / height
    // Fit the stage across narrow screens and the full height of the pulled-apart machine on wide ones.
    const halfWidth = Math.max(5.6, 4.3 * aspect)
    camera.left = -halfWidth
    camera.right = halfWidth
    camera.top = halfWidth / aspect
    camera.bottom = -halfWidth / aspect
    camera.updateProjectionMatrix()
    requestRender()
  }

  function onLost(event: Event) {
    event.preventDefault()
    contextLost = true
    cancelAnimationFrame(frameId)
    frameId = 0
    onContextLost()
  }

  function onVisibility() {
    previousTime = 0
    if (document.hidden) {
      cancelAnimationFrame(frameId)
      frameId = 0
    } else requestRender()
  }

  controls.addEventListener("change", requestRender)
  renderer.domElement.addEventListener("webglcontextlost", onLost)
  document.addEventListener("visibilitychange", onVisibility)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  build(state.era)
  reset()
  resize()

  return {
    update(next) {
      const eraChanged = next.era !== builtEra
      const layerChanged = next.selectedLayer !== state.selectedLayer
      state = next
      controls.enabled = next.active
      if (eraChanged) {
        build(next.era)
        // The next machine arrives in pieces and comes together.
        if (!next.motionPaused) currentSeparation = Math.max(next.separation, 0.85)
      } else if (layerChanged) highlight()
      if (!state.active) {
        cancelAnimationFrame(frameId)
        frameId = 0
        previousTime = 0
      } else requestRender()
    },
    rotate(direction) {
      const offset = camera.position.clone().sub(controls.target)
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * Math.PI / 12)
      camera.position.copy(controls.target).add(offset)
      controls.update()
      requestRender()
    },
    zoom(direction) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom + direction * 0.15, controls.minZoom, controls.maxZoom)
      camera.updateProjectionMatrix()
      requestRender()
    },
    reset,
    dispose() {
      disposed = true
      cancelAnimationFrame(frameId)
      observer.disconnect()
      document.removeEventListener("visibilitychange", onVisibility)
      renderer.domElement.removeEventListener("webglcontextlost", onLost)
      controls.removeEventListener("change", requestRender)
      controls.dispose()
      rig.dispose()
      fixed.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
