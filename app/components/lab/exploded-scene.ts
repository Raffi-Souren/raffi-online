import * as THREE from "three"
import { allowStageScroll } from "./stage-controls"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { historyFrame } from "@/lib/code-history"

/**
 * The stage both of the studio's history stories stand on: a small machine on
 * a round platform that comes apart in five layers. A story supplies the
 * machines; this file draws them, pulls them apart, tags the layers and keeps
 * the camera framed.
 */

export interface ExplodedSceneState<Id extends string> {
  era: Id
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

export interface ExplodedSceneController<Id extends string> {
  update: (state: ExplodedSceneState<Id>) => void
  rotate: (direction: number) => void
  zoom: (direction: number) => void
  reset: () => void
  dispose: () => void
}

/** Each era's stage: the backdrop, the platform the machine stands on, and how close it stands. */
export interface Stage {
  clear: number
  floor: number
  scale: number
}

export type Vec = [number, number, number]

export const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace'
export const SANS = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
// Moving parts (bobbing agents, turning records) draw at about 30 frames a
// second; everything else draws on demand.
const AMBIENT_FRAME_MS = 33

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
export interface Layer {
  group: THREE.Group
  explode: THREE.Vector3
  /** The tag's anchor, in the layer's own space, or from `follow` when the tag rides on one part. */
  anchor: THREE.Vector3
  follow?: THREE.Object3D
  /** Parts that also spread apart, or turn, inside the layer. */
  parts: Array<{ object: THREE.Object3D; rest: THREE.Vector3; spread: THREE.Vector3; restTurn: THREE.Euler; turn: THREE.Vector3 }>
}

/** What a story's builders draw with. Everything made through it is freed when the era changes. */
export interface SceneKit {
  standard: (color: number, options?: { metal?: number; rough?: number; emissive?: number; glow?: number }) => THREE.MeshStandardMaterial
  geometry: <T extends THREE.BufferGeometry>(value: T) => T
  /** Frees a material the story made itself with the era. */
  keep: <T extends THREE.Material>(material: T) => T
  box: (parent: THREE.Object3D, size: Vec, position: Vec, material: THREE.Material, rotation?: Vec) => THREE.Mesh
  cylinder: (parent: THREE.Object3D, radius: number, height: number, position: Vec, material: THREE.Material, rotation?: Vec, segments?: number) => THREE.Mesh
  texture: (width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) => THREE.CanvasTexture
  /** A flat picture facing +z: screens, cards and panes. They glow, so light doesn't dim them. */
  picture: (parent: THREE.Object3D, size: [number, number], position: Vec, map: THREE.Texture, rotation?: Vec) => THREE.Mesh
  card: (width: number, height: number, background: string, draw: (context: CanvasRenderingContext2D) => void) => THREE.CanvasTexture
  /** Many copies of one small part (keys, lamps, knobs) in a single draw. */
  many: (parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, positions: Vec[], rotation?: Vec) => THREE.InstancedMesh
  grid: (columns: number, rows: number, origin: Vec, step: [number, number], y?: number) => Vec[]
  layer: (index: number, explode: Vec, anchor: Vec) => Layer
  spread: (entry: Layer, object: THREE.Object3D, direction: Vec, turn?: Vec) => void
  /** A part that floats up and down while motion is on. */
  bob: (object: THREE.Object3D) => void
  /** A part that turns about its own y axis while motion is on, at this many turns a second. */
  spin: (object: THREE.Object3D, turnsPerSecond: number) => void
}

export function createExplodedScene<Id extends string>(
  host: HTMLDivElement,
  initial: ExplodedSceneState<Id>,
  onContextLost: () => void,
  onLabels: (points: LayerLabelPoint[]) => void,
  options: { stages: Record<Id, Stage>; build: (era: Id, kit: SceneKit) => void },
): ExplodedSceneController<Id> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  // Soft shadows ground each machine on its platform and show how far the layers have lifted.
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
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
  controls.minZoom = 0.5
  controls.maxZoom = 2
  controls.touches.ONE = THREE.TOUCH.ROTATE
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN
  const releaseScroll = allowStageScroll(renderer.domElement)

  scene.add(new THREE.HemisphereLight(0xe4eefc, 0x2a3442, 2.2))
  const key = new THREE.DirectionalLight(0xfff1dc, 2.8)
  key.position.set(-6, 11, 9)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 4
  key.shadow.bias = -0.0008
  key.shadow.normalBias = 0.02
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 })
  scene.add(key)
  scene.add(key.target)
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
  floor.receiveShadow = true
  scene.add(floor)
  // A thin lit rim around the platform, so it reads as a stage against the backdrop.
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 })
  fixed.materials.add(edgeMaterial)
  const edge = new THREE.Mesh(new THREE.TorusGeometry(4.93, 0.018, 6, 96), edgeMaterial)
  fixed.geometries.add(edge.geometry)
  edge.rotation.x = Math.PI / 2
  edge.position.y = 0.002
  scene.add(edge)

  const assembly = new THREE.Group()
  scene.add(assembly)
  let layers: Layer[] = []
  let bobbers: THREE.Object3D[] = []
  let spinners: Array<{ object: THREE.Object3D; speed: number; angle: number }> = []
  let state: ExplodedSceneState<Id> = initial
  let builtEra: Id | null = null
  let currentSeparation = initial.motionPaused ? initial.separation : Math.max(initial.separation, 0.85)
  let frameId = 0
  let lastDrawn = 0
  let previousTime = 0
  let disposed = false
  let contextLost = false
  let width = 0
  let height = 0
  let onStage = true
  let needsLayout = true
  const bounds = new THREE.Box3()
  const partBounds = new THREE.Box3()
  const modelView = new THREE.Matrix4()
  const projected = new THREE.Vector3()

  // ------------------------------------------------------------ the kit ---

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

  function keep<T extends THREE.Material>(material: T): T {
    rig.materials.add(material)
    return material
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

  function picture(parent: THREE.Object3D, size: [number, number], position: Vec, map: THREE.Texture, rotation?: Vec) {
    const material = new THREE.MeshBasicMaterial({ map, toneMapped: false })
    rig.materials.add(material)
    const mesh = new THREE.Mesh(geometry(new THREE.PlaneGeometry(...size)), material)
    mesh.position.set(...position)
    if (rotation) mesh.rotation.set(...rotation)
    parent.add(mesh)
    return mesh
  }

  function card(width: number, height: number, background: string, draw: (context: CanvasRenderingContext2D) => void) {
    return texture(width, height, (context) => {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
      context.textBaseline = "top"
      draw(context)
    })
  }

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

  const kit: SceneKit = {
    standard, geometry, keep, box, cylinder, texture, picture, card, many, grid, layer, spread,
    bob: (object) => { bobbers.push(object) },
    spin: (object, speed) => { spinners.push({ object, speed, angle: object.rotation.y }) },
  }

  // ---------------------------------------------------------- lifecycle ---

  function build(era: Id) {
    assembly.clear()
    rig.dispose()
    rig = new Resources()
    layers = []
    bobbers = []
    spinners = []
    const stage = options.stages[era]
    renderer.setClearColor(stage.clear)
    floorMaterial.color.setHex(stage.floor)
    assembly.scale.setScalar(stage.scale)
    options.build(era, kit)
    // Each layer gets its own copy of shared finishes, so a highlight stays in one layer.
    layers.forEach(({ group }) => {
      const copies = new Map<THREE.Material, THREE.Material>()
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        // Solid parts cast and catch shadows; screens and labels only cast them.
        object.castShadow = true
        object.receiveShadow = !(object.material instanceof THREE.MeshBasicMaterial)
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
    builtEra = era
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

  function place() {
    layers.forEach((entry) => {
      entry.group.position.copy(entry.explode).multiplyScalar(currentSeparation)
      entry.parts.forEach((part) => {
        part.object.position.copy(part.rest).addScaledVector(part.spread, currentSeparation)
        part.object.rotation.set(part.restTurn.x + part.turn.x * currentSeparation, part.restTurn.y + part.turn.y * currentSeparation, part.restTurn.z + part.turn.z * currentSeparation)
      })
    })
  }

  function anchor(entry: Layer) {
    projected.copy(entry.anchor)
    if (entry.follow) projected.add(entry.follow.position)
    return projected.applyMatrix4(entry.group.matrixWorld)
  }

  function fit() {
    // Measure each part separately. A single world-aligned box would frame a
    // lot of empty space between the two decks, especially at oblique angles.
    // Measure the circular parts at rest so their spinning can't pulse the zoom.
    spinners.forEach(({ object }) => { object.rotation.y = 0 })
    assembly.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
    bounds.makeEmpty()
    assembly.traverseVisible((object) => {
      if (!(object instanceof THREE.Mesh)) return
      const shape = object instanceof THREE.InstancedMesh ? object : object.geometry
      if (!shape.boundingBox) shape.computeBoundingBox()
      modelView.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld)
      bounds.union(partBounds.copy(shape.boundingBox).applyMatrix4(modelView))
    })
    for (const entry of layers) bounds.expandByPoint(anchor(entry).applyMatrix4(camera.matrixWorldInverse))
    Object.assign(camera, historyFrame(bounds, width, height, currentSeparation))
    camera.updateProjectionMatrix()
  }

  function labels() {
    onLabels(layers.map((entry) => {
      anchor(entry).project(camera)
      const x = ((projected.x + 1) / 2) * width
      const y = ((1 - projected.y) / 2) * height
      return {
        x, y,
        visible: currentSeparation > 0.45 && x >= 10 && x <= width - 10 && y >= 40 && y <= height,
      }
    }))
  }

  function ambient() {
    return !state.motionPaused && (bobbers.length > 0 || spinners.length > 0)
  }

  function schedule() {
    if (disposed || contextLost || !state.active || document.hidden || !onStage || !width || !height || frameId) return
    frameId = requestAnimationFrame(render)
  }

  function requestRender() {
    needsLayout = true
    schedule()
  }

  function render(time: number) {
    frameId = 0
    if (disposed || contextLost || !state.active || document.hidden || !onStage || !width || !height) return
    const moving = Math.abs(state.separation - currentSeparation) >= 0.001
    if (!needsLayout && !moving && ambient() && time - lastDrawn < AMBIENT_FRAME_MS && lastDrawn) {
      schedule()
      return
    }
    const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 1 / 60
    previousTime = time
    lastDrawn = time
    const difference = state.separation - currentSeparation
    currentSeparation = state.motionPaused || Math.abs(difference) < 0.001 ? state.separation : currentSeparation + difference * Math.min(delta * 5.5, 1)
    const layout = needsLayout || difference !== 0
    if (layout || bobbers.length) place()
    if (layout) {
      fit()
      needsLayout = false
    }
    if (!state.motionPaused) {
      bobbers.forEach((unit, index) => { unit.position.y += Math.sin(time / 520 + index * 1.7) * 0.05 })
    }
    for (const spinner of spinners) {
      if (!state.motionPaused) spinner.angle -= spinner.speed * Math.PI * 2 * delta
      spinner.object.rotation.y = spinner.angle
    }
    renderer.render(scene, camera)
    if (layout || (bobbers.length && currentSeparation > 0.45)) labels()
    if (layout) {
      host.dataset.historyEra = builtEra ?? ""
      host.dataset.historySeparation = currentSeparation.toFixed(2)
      host.dataset.historyRendered = "true"
    }
    if (currentSeparation !== state.separation || ambient()) schedule()
  }

  function reset() {
    controls.target.set(0, 0, 0)
    camera.position.set(6.8, 5.6, 9.4)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.update()
    requestRender()
  }

  function resize() {
    width = host.clientWidth
    height = host.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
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
    if (document.hidden || !onStage) {
      cancelAnimationFrame(frameId)
      frameId = 0
    } else requestRender()
  }

  controls.addEventListener("change", requestRender)
  renderer.domElement.addEventListener("webglcontextlost", onLost)
  document.addEventListener("visibilitychange", onVisibility)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  // The surrounding story can remain visible long after the canvas has left it.
  const stageWatch = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
    onStage = entry.isIntersecting
    onVisibility()
  })
  stageWatch?.observe(host)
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
      stageWatch?.disconnect()
      document.removeEventListener("visibilitychange", onVisibility)
      renderer.domElement.removeEventListener("webglcontextlost", onLost)
      controls.removeEventListener("change", requestRender)
      releaseScroll()
      controls.dispose()
      rig.dispose()
      fixed.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
