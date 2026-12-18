import * as THREE from "three"
import { ballStart } from "@/lib/hoops-engine"
import { cheekSide, finishStroke } from "@/lib/marni-contact-engine"
import { ghostHand } from "./ghost-hand"
import { BADCO_PRINTS, isPrint, printIds, detailScale, glassSize, places, roomPan, roomPixelRatio, sleeveGesture, tvFraming, rotationDelta, type Lighting, type Place } from "@/lib/room-engine"
import { apartment, bedroomPrints, screen } from "./apartment"
import { bake, disposeScene, face, group, paint, radial, random, type Point } from "./kit"
import { recordSleeve, scoreScreen } from "./prints"
import { downtownSide, sleeveTurn } from "@/lib/room-crate-engine"
import type { Track } from "@/data/audio-library"
import type { TeamScores } from "@/lib/sports"
import { buildShelf } from "./shelf"
import { buildCorner } from "./corner"
import { marni, MARNI_SEAT } from "./marni"
import { buildEntry } from "./entry"
import { instruments, type InstrumentControls } from "./instruments"
import { recordTransfer } from "./record-transfer"
import { buildFireplace } from "./fireplace"
import { buildSectional } from "./sectional"
import { college } from "./college"
import { buildCourt, COURT_X, hoops, type Round } from "./hoops"

const SOFA_X = -1.63

interface Shot {
  eye: Point
  aim: Point
  fov: number
}

function lighting(scene: THREE.Scene, lamp: THREE.Vector3, renderer: THREE.WebGLRenderer) {
  // Bright window mullions and tungsten lamps in polished metal. One small
  // shared environment, filtered once instead of re-rendering a cube per frame.
  const reflections = paint(512, 256, (c) => {
    const wash = c.createLinearGradient(0, 0, 0, 256)
    wash.addColorStop(0, "#cbb99e")
    wash.addColorStop(0.32, "#695b57")
    wash.addColorStop(0.62, "#1c1721")
    wash.addColorStop(1, "#724432")
    c.fillStyle = wash
    c.fillRect(0, 0, 512, 256)
    c.fillStyle = "#e0edff"
    for (const x of [8, 28, 469, 489]) {
      c.fillRect(x, 66, 16, 43)
      c.fillRect(x, 112, 16, 43)
    }
    for (const x of [142, 221, 363]) {
      const lamp = c.createRadialGradient(x, 112, 2, x, 112, 21)
      lamp.addColorStop(0, "#fff7d4")
      lamp.addColorStop(0.32, "#ffb160")
      lamp.addColorStop(1, "#ff700000")
      c.fillStyle = lamp
      c.fillRect(x - 21, 91, 42, 42)
    }
  })
  reflections.mapping = THREE.EquirectangularReflectionMapping
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) return
    const m = obj.material
    if (m.roughness > 0.45 && m.metalness < 0.15) return
    m.envMap = reflections
    m.envMapIntensity = m.metalness >= 0.3 ? 1.6 : 0.48
  })
  const sky = new THREE.HemisphereLight()
  const sun = new THREE.DirectionalLight()
  sun.position.set(-6, 4.6, 5.1)
  sun.target.position.set(0.7, 0.55, 0.4)
  sun.castShadow = true
  const shadow = sun.shadow
  const size = Math.min(2048, renderer.capabilities.maxTextureSize)
  shadow.mapSize.set(size, size)
  Object.assign(shadow.camera, { left: -4, right: 4, top: 3.5, bottom: -3.5, near: 0.1, far: 18 })
  shadow.camera.updateProjectionMatrix()
  shadow.bias = -0.00023
  shadow.normalBias = 0.006
  shadow.radius = 2.2
  const bulb = new THREE.PointLight(0xffb158, 1.9, 2.7, 1.85)
  bulb.position.copy(lamp)
  const crt = new THREE.PointLight(0x70c8ff, 0.26, 1.14, 1.6)
  crt.position.copy(screen).add(new THREE.Vector3(0, 0, 0.19))
  const booth = new THREE.PointLight(0xffac60, 3, 3.85, 1.65)
  booth.position.set(1.98, 1.585, 0.51)
  const entry = new THREE.PointLight(0xffce99, 2, 4.1, 1.6)
  entry.position.set(2.1, 2.4, 2.75)
  const hearth = new THREE.PointLight(0xff842f, 1.05, 2.8, 1.8)
  hearth.position.set(2.32, 0.43, 4.95)
  const gallery = new THREE.PointLight(0xffdab4, 4.2, 4.7, 1.7)
  gallery.position.set(-1.12, 2.89, 3.85)
  scene.add(entry, hearth, gallery)
  const bounce = new THREE.PointLight(0x7aaeff, 2, 3.8, 1.6)
  bounce.position.set(-3.18, 1.8, 1.89)
  scene.add(bounce)
  const fill = new THREE.PointLight(0xffc496, 2.1, 5, 1.65)
  fill.position.set(-0.16, 2.76, 2.7)
  scene.add(sky, sun, sun.target, bulb, booth, crt, fill)
  const tint = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radial(),
      color: 0xffac61,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  tint.scale.setScalar(0.56)
  tint.position.copy(lamp)
  scene.add(tint)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  function flicker(time: number) {
    const t = time * 0.001
    hearth.intensity = 1.34 + 0.13 * Math.sin(t * 8.7) + 0.107 * Math.sin(t * 14.8) + 0.056 * Math.sin(t * 22.5)
  }
  function setMode(mode: Lighting) {
    const i = mode === "golden" ? 0 : mode === "blue" ? 1 : 2
    sky.color.setHex([0xffebd4, 0x8fb8ff, 0x8d9bcc][i])
    sky.groundColor.setHex([0xca9f80, 0x8185ac, 0x58465f][i])
    sky.intensity = [1.65, 1.05, 0.69][i]
    bounce.color.setHex([0xffd584, 0x729eff, 0x4063bf][i])
    bounce.intensity = [1.45, 4.3, 2.7][i]
    sun.color.setHex([0xffd08a, 0x88baff, 0x739dff][i])
    sun.intensity = [4.6, 2.85, 1.1][i]
    booth.intensity = [1.3, 1.9, 1.5][i]
    fill.intensity = [2.3, 1.18, 0.6][i]
    renderer.shadowMap.needsUpdate = true
  }
  return { flicker, setMode }
}

// Compose CSS pixels -> metres -> clip space -> viewport. This is still the
// original DOM, including any live iframes. No screenshots, clones or reloads.
function projectDesktop(el: HTMLElement, camera: THREE.PerspectiveCamera, w: number, h: number, near: number) {
  const distance = camera.position.z - screen.z
  const { width, height } = glassSize(w / h, distance - near)
  const m = new THREE.Matrix4().set(
    width / w,
    0,
    0,
    screen.x - width / 2,
    0,
    -height / h,
    0,
    screen.y + height / 2,
    0,
    0,
    1,
    screen.z,
    0,
    0,
    0,
    1,
  )
  m.premultiply(camera.matrixWorldInverse).premultiply(camera.projectionMatrix)
  m.premultiply(new THREE.Matrix4().set(w / 2, 0, 0, w / 2, 0, -h / 2, 0, h / 2, 0, 0, 1, 0, 0, 0, 0, 1))
  const e = m.elements
  // The compositor only needs x, y and perspective w. Keep the surface on
  // the CSS plane so Safari never clips it against the viewport's near edge.
  e[2] = e[6] = e[14] = e[8] = e[9] = e[11] = 0
  e[10] = 1
  el.style.visibility = e[15] > 0.01 && distance > 0.02 ? "visible" : "hidden"
  el.style.transform = "matrix3d(" + e.join(",") + ")"
  el.style.borderRadius = Math.min(4, Math.max(0, (distance - near) * 30)) + "%"
}

type Destination = Place | "outside" | "tape"

function view(place: Destination, aspect: number, near: number, height: number, cassette = false): Shot {
  const portrait = aspect < 0.85
  const fit = (eye: Point, aim: Point, fov: number, minHorizontal: number): Shot => ({
    eye,
    aim,
    fov: Math.min(
      94,
      Math.max(fov, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(minHorizontal / 2)) / aspect))),
    ),
  })
  if (isPrint(place)) {
    const { x, y } = BADCO_PRINTS[place]
    return fit([x, y, 0.96], [x, y, 0.052], 44, 38)
  }
  switch (place) {
    case "badco":
      return portrait
        ? fit([-1.83, 2.18, 3], [-1.83, 2.18, 0], 48, 50)
        : fit([-1.83, 2.18, 1.96], [-1.83, 2.18, 0], 48, 70)
    case "computer":
      return { eye: [screen.x, screen.y, screen.z + near], aim: [screen.x, screen.y, screen.z], fov: 50 }
    case "speakers":
      return portrait
        ? fit([0.022, 1.17, 0.87], [-0.21, 1.115, 0.436], 48, 37)
        : fit([0.61, 1.31, 1.86], [0.61, 1.12, 0.47], 42, 72)
    case "decks": {
      const scale = detailScale(aspect, 56)
      return fit([0.61, 1.023 + 1.012 * scale, 0.66 + 0.94 * scale], [0.61, 1.023, 0.66], 40, 56)
    }
    case "tickets":
      return fit([0.18, 1.177, 1.08], [0.215, 0.913, 0.89], 34, 36)
    case "crate":
      return fit([1.09, 0.605, 2.041], [1.16, 0.235, 1.382], 51, 40)
    case "ipod":
      return fit([-1.375, 0.902, 0.971], [-1.32, 0.855, 0.741], 41, 25)
    case "radio":
      return fit([2.23, 1.65, 1.47], [2.49, 1.51, 0.42], 40, 45)
    case "books":
      return fit([2.17, 1.16, 1.77], [2.36, 0.85, 0.44], 50, 51)
    case "bench":
      return fit([-0.823, 1.255, 1.25], [-0.98, 0.844, 0.523], 43, 41)
    case "mini":
      return fit([-0.641, 1.073, 0.977], [-0.773, 0.793, 0.708], 36, 31)
    case "posters":
      return fit([1.4, 2.18, 2.62 * detailScale(aspect, 62)], [1.4, 2.18, 0], 46, 69)
    case "spw":
      return fit([1.46, 2.17, 1.65], [1.46, 2.17, 0], 48, 25)
    case "mainstage":
      return fit([0.6, 2.035, 1.64], [0.6, 2.035, 0], 46, 38)
    case "fireplace":
      return fit([1.89, 1.42, 1.68], [2.26, 1.33, 5.36], 52, 38)
    case "college":
      return fit([0.37, 1.74, 2.64], [0.37, 1.74, 5.47], 48, 40)
    case "couch":
      return portrait
        ? fit([0.29, 1.72, 0.99], [-1.51, 0.98, 4.67], 52, 55)
        : fit([-0.21, 1.35, 1.16], [-1.46, 0.639, 4.62], 47, 66)
    case "hoops":
      return fit([COURT_X, 1.49, 2.1], [COURT_X, 1.65, 5.45], 42, 35)
    case "bronx":
    case "runaway": {
      const x = COURT_X + (place === "bronx" ? 0.978 : -0.978)
      return fit([x, 1.966, 3.49], [x, 1.966, 5.5], 48, 30)
    }
    case "cap":
      return fit([-1.31, 0.74, 2.09], [-1.26, 0.547, 1.615], 37, 45)
    case "parking":
      return fit([-1.192, 1.096, 1.061], [-1.19, 0.763, 0.928], 42, 33)
    case "keys":
      return fit([3.009, 1.356, 2.655], [3.349, 1.337, 2.65], 46, 33)
    case "rug":
      return fit([-0.19, 3.19, 2.91], [-0.19, 0, 2.4], 52, 65)
    case "marni":
      return fit(
        [SOFA_X - 0.27, MARNI_SEAT[1] + 0.365, 5.5 - MARNI_SEAT[2] - 0.92],
        [SOFA_X - (portrait ? 0.115 : 0.022), MARNI_SEAT[1] + 0.137, 5.5 - MARNI_SEAT[2] - 0.054], 27, portrait ? 34 : 44,
      )
    case "window":
      return fit([-3.28, 1.43, 2.45], [-3.5, 1.45, 2.216], 42, 38)
    case "tape":
    case "tv": {
      const { distance, fov } = tvFraming(aspect * height, height, cassette)
      // Run the camera straight into the picture at a fixed focal length.
      const depth = place === "tape" ? 0.1 : distance
      return { eye: [2.88 - depth, 1.05, 1.65], aim: [2.88, 1.05, 1.65], fov }
    }
    case "door":
      return fit([0.6, 1.47, 3.2], [3.4, 1.1, 3.54], 57, 39)
    case "outside":
      return { eye: [3.34, 1.45, 3.58], aim: [4.3, 1.44, 3.58], fov: 55 }
    case "overview":
      return portrait
        ? { eye: [1.74, 1.51, 3.87], aim: [-0.87, 1.26, 0.55], fov: Math.min(84, 56 / aspect ** 0.44) }
        : fit([0.46, 1.67, 4.56], [-0.79, 1.17, 0.64], 53, 76)
  }
}

function furnishings(root: THREE.Group, requestFrame: () => void) {
  const art = { requestFrame, details: new Map<Place, () => void>() }
  const vista = apartment(root, art)
  function backWall(x: number, name: Place) {
    const wall = group(root, x, 0, 5.5, name)
    wall.rotation.y = Math.PI
    return wall
  }
  const court = buildCourt(backWall(COURT_X, "hoops"), requestFrame)
  bedroomPrints(court.wall, art)
  const fire = buildFireplace(backWall(2.32, "fireplace"))
  college(backWall(0.37, "college"))
  const sofa = backWall(SOFA_X, "couch")
  buildSectional(sofa)
  const scores = scoreScreen()
  const sleeve = recordSleeve()
  buildCorner(root)
  const cat = marni(sofa)
  buildShelf(group(root, 2.36, 0, 0.29), requestFrame)
  const right = group(root, 3.5, 0, 2.75)
  right.rotation.y = -Math.PI / 2
  buildEntry(right, scores.material)
  const jacket = root.getObjectByName("sleeve")!
  face(jacket, 0, 0, 0.0035, 0.318, 0.318, sleeve.material)
  const door = root.getObjectByName("doorLeaf")!
  const platters = root.getObjectsByProperty("name", "platter")
  const lamp = root.getObjectByName("deskBulb")!.getWorldPosition(new THREE.Vector3())
  face(root, screen.x, screen.y, screen.z + 0.001, 0.426, 0.32, new THREE.MeshBasicMaterial({ color: 0x537caf })).name = "computer"
  bake(root, Object.keys(places))
  return { details: art.details, vista, scores, sleeve, jacket, door, platters, lamp, fire, court, cat }
}

export function createScene(
  canvas: HTMLCanvasElement,
  desktop: HTMLElement,
  reduced: boolean,
  onPick: (place: Place, tape?: boolean) => void,
  onReady: () => void,
  onFlip: (delta: number) => void,
  onHover: (place: Place | undefined) => void,
  onError: (error: unknown) => void,
  getControls: () => InstrumentControls,
  onRound: (round: Round) => void,
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x292027)
  const camera = new THREE.PerspectiveCamera(50, 1, 0.012, 60)
  const root = group(scene)
  let frame = 0,
    stopped = false,
    loaded = false
  let width = 1,
    height = 1,
    near = 0
  let target: Destination = "overview"
  let from: Shot, to: Shot, current: Shot
  let start = -1,
    duration = 0,
    done: (() => void) | undefined
  let flip = -Infinity,
    last = 0,
    lastDraw = 0
  let jacketTrack: Track | undefined
  let turning: { track: Track; swapped: boolean } | undefined
  const requestFrame = () => {
    if (!frame && !stopped && !document.hidden) frame = requestAnimationFrame(draw)
  }
  const release = () => {
    stopped = true
    cancelAnimationFrame(frame)
    disposeScene(scene)
    renderer.dispose()
    if (!canvas.isConnected && !renderer.getContext().isContextLost()) renderer.forceContextLoss()
  }
  let models: ReturnType<typeof furnishings>
  let gear: ReturnType<typeof instruments>
  let records: ReturnType<typeof recordTransfer>
  const mounted: Track[] = []
  let game: ReturnType<typeof hoops>
  let light: ReturnType<typeof lighting>
  let hand: ReturnType<typeof ghostHand>
  let drag: { x: number; y: number; id: number; shot: Shot; moved: boolean; instrument: boolean; pet: boolean; petMove?: PointerEvent; sleeve: boolean; lift: number } | undefined
  let shots = 0, finished = false, airborne = false
  function grip(aimX = width / 2) {
    if (airborne || finished) return
    const { x, y, z } = ballStart(shots)
    const centre = new THREE.Vector3(x, y, z).applyMatrix4(models.court.wall.matrixWorld).project(camera)
    hand.touch("ball", (1 + centre.x) * width / 2, (1 - centre.y) * height / 2, (0.5 - aimX / width) * 0.5)
  }
  function reportRound(round: Round) {
    // A release below the backboard can be rejected. Only animate a throw
    // when the simulation accepted the shot, including keyboard shots.
    if (round.shots > shots) {
      if (!drag || airborne) {
        airborne = false
        grip()
      }
      hand.release(performance.now())
      airborne = true
    }
    shots = round.shots
    finished = round.finished
    onRound(round)
  }
  try {
    hand = ghostHand(scene, requestFrame, reduced)
    models = furnishings(root, requestFrame)
    light = lighting(scene, models.lamp, renderer)
    game = hoops(models.court, reportRound, requestFrame, reduced)
    gear = instruments(root.getObjectByName("clickwheel")!, models.platters, getControls, requestFrame, reduced)
    records = recordTransfer(root, reduced)
  } catch (error) {
    release()
    throw error
  }
  const { vista, scores, sleeve, jacket, door, fire, cat } = models
  const cassette = !!root.getObjectByName("hicksTape")
  // Dust settles after the reveal. The idle room can sleep again.
  const rand = random(1252)
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 108 }, () => new THREE.Vector3(-3.3 + rand() * 2.7, 0.36 + rand() * 2.33, 1.26 + rand() * 1.45)),
    ),
    new THREE.PointsMaterial({ color: 0xffefd2, size: 0.012, map: radial(), transparent: true, depthWrite: false }),
  )
  const motes = dust.geometry.getAttribute("position")
  const origins = motes.array.slice()
  scene.add(dust)
  function illuminate(mode: Lighting) {
    light.setMode(mode)
    vista.illuminate(mode)
    dust.material.opacity = mode === "golden" ? 0.48 : 0.2
    requestFrame()
  }
  const yawOf = ({ aim, eye }: Shot) => Math.atan2(aim[0] - eye[0], eye[2] - aim[2])
  const slopeOf = ({ aim, eye }: Shot) => (aim[1] - eye[1]) / Math.hypot(aim[0] - eye[0], aim[2] - eye[2])
  let turnAngle = 0
  function move(place: Destination, complete?: () => void) {
    cancel()
    target = place
    if (place !== "outside" && place !== "tape") models.details.get(place)?.()
    game.show(place === "hoops")
    from = current
    to = view(place, camera.aspect, near, height, cassette)
    duration = reduced ? 0 : !loaded || place === "computer" ? 1760 : place === "outside" ? 1250 : 850
    turnAngle = rotationDelta(yawOf(from), yawOf(to))
    if (Math.abs(turnAngle) > Math.PI / 2 && !reduced) duration = Math.max(1320, duration)
    start = -1
    done = complete
    onHover(undefined)
    requestFrame()
  }
  const resize = () => {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    canvas.parentElement?.style.setProperty("--tv-width", tvFraming(width, height, cassette).glass + "px")
    camera.aspect = width / height
    near = 0.16 / Math.tan((25 * Math.PI) / 180)
    to = view(target, camera.aspect, near, height, cassette)
    if (!current) {
      current = view("computer", camera.aspect, near, height)
      move("overview")
    }
    requestFrame()
  }

  const frustum = new THREE.Frustum()
  const boothArea = new THREE.Sphere(new THREE.Vector3(0.61, 1, 0.64), 0.65)
  const fireArea = new THREE.Sphere(new THREE.Vector3(2.32, 0.45, 5.24), 0.62)
  let idleInterval = 0, moving = true
  function draw(now: number) {
    frame = 0
    if (stopped || document.hidden || !width || !height || renderer.getContext().isContextLost()) return
    // Model and camera updates can fail before the renderer sees the frame.
    // Route both through the same cleanup so the desktop remains reachable.
    try {
      drawFrame(now)
    } catch (error) {
      onError(error)
    }
  }
  function drawFrame(now: number) {
    if (start < 0) start = now
    // First-use shader compilation can take most of the reveal on a cold GPU.
    // Keep the glass and bezel visible even if one frame stalls.
    else if (!loaded) start += Math.max(0, now - lastDraw - 66)
    const u = duration ? Math.min(1, (now - start) / duration) : 1
    const t = u * u * (3 - 2 * u)
    const lerp = THREE.MathUtils.lerp
    const blend = (a: Point, b: Point, k: number): Point => [lerp(a[0], b[0], k), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
    // Clear the monitor straight on, then arc out to the side of the desk.
    const lateral = duration === 1760 ? (target === "computer" ? 1 - (1 - t) ** 2 : t * t) : t
    current = { eye: blend(from.eye, to.eye, lateral), aim: blend(from.aim, to.aim, lateral), fov: lerp(from.fov, to.fov, t) }
    if (target === "hoops") {
      current.eye[0] -= game.offset * t
      current.aim[0] -= game.offset * t
    }
    if (loaded && target !== "outside" && target !== "tape" && u < 1) {
      // Passing from one close-up to another, ease back over the furniture.
      const arc = Math.sin(Math.PI * t) * Math.min(1.04, Math.hypot(to.eye[0] - from.eye[0], to.eye[2] - from.eye[2]) * 0.42)
      current.eye[2] += arc * Math.max(0, Math.min(1, 3 - current.eye[2]))
      current.eye[1] += arc * 0.32
    }
    // Turn through the room instead of interpolating the look-at point
    // through the lens when moving between opposite walls.
    if (u < 1 && Math.abs(turnAngle) > Math.PI / 2) {
      const angle = yawOf(from) + turnAngle * t
      const [x, y, z] = current.eye
      current.aim = [x + Math.sin(angle), y + lerp(slopeOf(from), slopeOf(to), t), z - Math.cos(angle)]
    }
    const elapsed = Math.min(now - last, 75)
    moving = u < 1
    const inGame = target === "hoops" && !moving
    const shooting = inGame && game.tick(now, elapsed)
    if (inGame && !shooting) airborne = false

    camera.fov = current.fov
    camera.updateProjectionMatrix()
    camera.position.set(...current.eye)
    camera.lookAt(...current.aim)
    camera.updateMatrixWorld()
    if (!reduced) {
      vista.tick(now)
      for (let i = 0; i < motes.count; i++) {
        const phase = i * 2.4 + now * 0.0006
        motes.setXY(i, origins[i * 3] + Math.sin(phase) * 0.06, origins[i * 3 + 1] + Math.cos(phase * 0.7) * 0.09)
      }
      motes.needsUpdate = true
    }
    projectDesktop(desktop, camera, width, height, near)
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const controls = getControls()
    const spinning = controls.playing !== null && !reduced && frustum.intersectsSphere(boothArea)
    const burning = !reduced && frustum.intersectsSphere(fireArea)
    // Keep bridge traffic moving while someone is at the window. Elsewhere
    // let the room settle unless an animated object is actually in view.
    idleInterval = 0
    if (!reduced) {
      if (spinning || burning || target === "marni") idleInterval = 30
      else if (target === "window") idleInterval = 125
      else if (target === "overview" && now - start < duration + 3000) idleInterval = 80
    }
    // A stylus can send hundreds of moves per second. Test just the newest
    // position against the solid coat once per frame while stroking him.
    if (drag?.petMove) {
      const event = drag.petMove
      drag.petMove = undefined
      if (overCat(event)) stroke(event)
      else {
        cat.touch(null)
        hand.cancel()
        canvas.style.cursor = "default"
      }
    }
    cat.pose(now, reduced || (target !== "marni" && !moving))
    if (burning) {
      fire.update(now)
      light.flicker(now)
    }
    const scratching = gear.tick(now, spinning ? elapsed * 0.00349 : 0, elapsed)
    last = now
    const progress = Math.min(1, Math.max(0, (now - flip) / 410))
    const turn = turning && sleeveTurn(progress)
    const lift = turn ? turn.lift : drag?.lift || Math.sin(progress * Math.PI)
    jacket.position.set(turn?.x ?? 0, 0.225 + (turn ? 0.177 : 0.113) * lift, 0.093 + (turn?.z ?? 0))
    jacket.rotation.set(-0.17 + (turn ? 0.17 : drag?.lift ? 0.16 : 0.29) * lift, turn?.yaw ?? 0, 0)
    if (turning && turn?.rear && !turning.swapped) {
      sleeve.refresh(turning.track)
      turning.swapped = true
    }
    if (progress === 1) turning = undefined
    records.update(controls.master, controls.loaded, controls.playing, gear.pressedDeck())
    const transferring = records.tick(now)
    if (target === "outside") door.rotation.y = 1.59 * Math.min(1, t * 2.2)
    const density = roomPixelRatio(width, height, devicePixelRatio, moving || shooting)
    if (canvas.width !== Math.floor(width * density) || canvas.height !== Math.floor(height * density)) {
      renderer.setDrawingBufferSize(width, height, density)
    }
    // The two gallery shots face the wall head-on. Upgrade a print when its
    // physical size on screen exceeds the 448px preview, even after a resize.
    if (!moving && (target === "posters" || target === "badco")) {
      const pixelsPerMetre = canvas.height / (2 * (camera.position.z - 0.052) * Math.tan(camera.fov * Math.PI / 360))
      if (target === "posters") {
        if (pixelsPerMetre * 0.95 > 448) models.details.get("mainstage")?.()
        if (pixelsPerMetre * 1.04 > 448) models.details.get("spw")?.()
      } else if (pixelsPerMetre * 0.5 > 448) {
        for (const id of printIds) models.details.get(id)?.()
      }
    }
    const gesturing = hand.draw(now, width, height)
    renderer.render(scene, camera)
    lastDraw = now
    if (moving || shooting || now - flip < 410 || scratching || gesturing || transferring) requestFrame()
    else {
      if (!loaded) {
        loaded = true
        onReady()
      }
      const finish = done
      done = undefined
      finish?.()
      if (idleInterval && !frame) frame = requestAnimationFrame(spin)
    }
  }
  // Cap the visible fire, record and Marni close-up at 30 fps when idle.
  function spin(now: number) {
    frame = 0
    if (stopped || document.hidden) return
    if (now - lastDraw < idleInterval && start >= 0 && now - flip >= 410) frame = requestAnimationFrame(spin)
    else draw(now)
  }

  const ray = new THREE.Raycaster()
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.name && object.material.userData?.fur !== true) meshes.push(object)
  })
  const coat = meshes.filter(mesh => mesh.name === "marni")
  const headCenter = new THREE.Vector3()
  function overCat(event: PointerEvent) {
    pointerRay(event)
    return ray.intersectObjects(coat, false).length > 0
  }
  function stroke(event: PointerEvent) {
    headCenter.setFromMatrixPosition(cat.head.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    cat.touch(cheekSide(event.clientX, width, headCenter.x, -headCenter.z, camera.projectionMatrix.elements[0]))
    canvas.style.cursor = "none"
    hand.touch("pet", event.clientX, event.clientY, 0)
  }
  function pointerRay(event: PointerEvent | WheelEvent) {
    ray.setFromCamera(new THREE.Vector2((event.clientX / width) * 2 - 1, 1 - (event.clientY / height) * 2), camera)
    return ray.ray
  }
  function pickedMesh(event: PointerEvent) {
    pointerRay(event)
    return ray.intersectObjects(meshes, false)[0]?.object
  }
  function pick(event: PointerEvent) {
    return pickedMesh(event)?.name as Place | undefined
  }
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !loaded || done || drag) return
    if (target === "hoops" && (moving || start < 0)) return
    canvas.setPointerCapture(event.pointerId)
    const instrument = (target === "decks" || target === "ipod") && gear.begin(pointerRay(event), target === "ipod", event.timeStamp)
    if (instrument) canvas.style.cursor = "grabbing"
    const pet = target === "marni" && pick(event) === "marni"
    // A second swipe can start before the last move reaches the screen.
    const shot = target === "overview" && duration === 0 ? to : current
    const sleeve = target === "crate" && pickedMesh(event)?.parent === jacket
    drag = { x: event.clientX, y: event.clientY, id: event.pointerId, shot, moved: false, instrument, pet, sleeve, lift: 0 }
    if (target === "hoops") grip(event.clientX)
    if (pet) stroke(event)
  }
  function pan(event: PointerEvent) {
    if (!loaded || done) return
    if (target === "hoops") {
      canvas.style.cursor = "crosshair"
      if (drag?.id === event.pointerId) {
        grip(event.clientX)
        game.aim(pointerRay(event))
      }
      return
    }
    if (!drag) {
      if (event.pointerType !== "mouse") return
      const over = pick(event)
      const interactive = (target === "decks" || target === "ipod") && gear.hover(ray.ray, target === "ipod")
      canvas.style.cursor = interactive ||
        (over && (over !== target || (target !== "ipod" && target !== "decks")) ? "pointer" : "default")
      onHover(over)
      return
    }
    if (drag.id !== event.pointerId) return
    if (drag.pet) {
      drag.petMove = event
      requestFrame()
      return
    }
    if (drag.instrument) return gear.drag(pointerRay(event), event.timeStamp)
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y
    if (Math.hypot(dx, dy) < 6 && !drag.moved) return
    onHover(undefined)
    drag.moved = true
    canvas.style.cursor = "grabbing"
    if (drag.sleeve && !reduced) {
      drag.lift = sleeveGesture(dx, dy, true).lift
      requestFrame()
    }
    if (target !== "overview") return
    const { eye, aim } = drag.shot
    const home = view("overview", camera.aspect, near, height)
    const { yaw, lateral, depth } = roomPan(yawOf(drag.shot), dx, width, yawOf(home))
    const pitch = THREE.MathUtils.clamp(
      ((aim[1] - eye[1]) * 4) / Math.hypot(aim[0] - eye[0], aim[2] - eye[2]) + (dy / height) * 4,
      -2.8,
      1.7,
    )
    const x = THREE.MathUtils.lerp(home.eye[0], -0.39, lateral)
    const z = THREE.MathUtils.lerp(home.eye[2], 2.68, depth)
    to = { eye: [x, eye[1], z], aim: [x + 4 * Math.sin(yaw), eye[1] + pitch, z - 4 * Math.cos(yaw)], fov: drag.shot.fov }
    duration = 0
    requestFrame()
  }
  function cancel() {
    if (drag?.lift) requestFrame()
    if (drag?.pet) cat.touch(null)
    drag = undefined
    hand.cancel()
    gear.cancel()
    game.cancel()
    canvas.style.cursor = "grab"
    onHover(undefined)
  }
  function up(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return
    if (target === "hoops") {
      game.aim(pointerRay(event))
      game.shoot()
      if (!airborne) hand.cancel()
      drag = undefined
      return
    }
    if (drag.instrument) {
      drag = undefined
      gear.drag(pointerRay(event), event.timeStamp)
      gear.finish(false)
      canvas.style.cursor = "grab"
      return
    }
    if (drag.pet) {
      // Capture can carry pointerup beyond the last move, even off the sofa.
      if (!finishStroke(event.clientX - drag.x, event.clientY - drag.y, overCat(event))) return cancel()
      cat.touch(null)
      hand.release(performance.now())
      onPick("marni")
      canvas.style.cursor = "pointer"
      drag = undefined
      return
    }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (target === "crate" && (drag.moved || Math.hypot(dx, dy) >= 6)) {
      const gesture = sleeveGesture(dx, dy, drag.sleeve)
      if (gesture.lift === 1) onPick("crate")
      else if (gesture.flip) onFlip(gesture.flip)
    } else if (!drag.moved) {
      const mesh = pickedMesh(event)
      const place = mesh?.name as Place | undefined
      if (place && !(place === target && (place === "ipod" || place === "decks"))) onPick(place, mesh?.parent?.name === "hicksTape")
    } else if (target === "decks") {
      if (Math.abs(dx) > 30) onFlip(dx < 0 ? 1 : -1)
    } else if (target !== "overview" && event.clientY - drag.y > 60) onPick("overview")
    cancel()
  }
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  window.addEventListener("resize", resize, options)
  document.addEventListener("visibilitychange", () => document.hidden ? cancel() : requestFrame(), options)
  window.addEventListener("blur", cancel, options)
  canvas.addEventListener("lostpointercapture", (event) => {
    if (drag?.id === event.pointerId) cancel()
  }, options)
  canvas.addEventListener("webglcontextlost", cancel, options)
  let scroll = 0
  canvas.addEventListener("wheel", (event) => {
    if (target !== "ipod" || done || drag || event.ctrlKey || !gear.hover(pointerRay(event), true)) return
    event.preventDefault()
    scroll += event.deltaY * (event.deltaMode === 0 ? 1 : 30)
    const steps = Math.trunc(scroll / 45)
    if (steps) {
      scroll -= steps * 45
      getControls().turn(steps)
    }
  }, { ...options, passive: false })
  canvas.addEventListener("pointerdown", down, options)
  canvas.addEventListener("pointermove", pan, options)
  canvas.addEventListener("pointercancel", cancel, options)
  canvas.addEventListener(
    "pointerleave",
    () => {
      if (!drag) {
        gear.clearHover()
        onHover(undefined)
      }
    },
    options,
  )
  canvas.addEventListener("pointerup", up, options)
  resize()
  return {
    move,
    pet(response: Parameters<typeof cat.pet>[0]) {
      cat.pet(response)
      if (!drag?.pet) {
        // A keyboard or button stroke begins at his shoulders.
        const point = new THREE.Vector3(SOFA_X - 0.065, MARNI_SEAT[1] + 0.19, 5.5 - MARNI_SEAT[2] - 0.04).project(camera)
        hand.touch("pet", (1 + point.x) * width / 2, (1 - point.y) * height / 2, 0)
      }
      hand.release(response.at, !drag?.pet, response.mood === "scratch")
    },
    screen: gear.screen,
    nudge: gear.nudge,
    hoopKey(key: string) {
      if (target === "hoops" && !moving && start >= 0) game.key(key)
    },
    newRound: game.reset,
    cancel,
    illuminate,
    updateDecks: requestFrame,
    load(track: Track, side: 0 | 1, fromCrate = false) {
      if (!fromCrate && mounted[side] === track) return
      mounted[side] = track
      if (fromCrate) flip = -Infinity
      records.load(track, side, fromCrate)
      requestFrame()
    },
    cover(track: Track) {
      const animate = !reduced && target === "crate"
      const rotate = animate && !turning && jacketTrack && jacketTrack !== track &&
        downtownSide(jacketTrack.url) && downtownSide(track.url)
      turning = rotate ? { track, swapped: false } : undefined
      if (!turning) sleeve.refresh(track)
      jacketTrack = track
      if (animate) flip = performance.now()
      requestFrame()
    },
    scores(teams: TeamScores[] | undefined, failed: boolean) {
      if (target === "tape") return
      scores.refresh(teams, failed)
      requestFrame()
    },
    enterTape(picture: HTMLCanvasElement, complete: () => void) {
      scores.showFrame(picture)
      move("tape", complete)
    },
    dispose() {
      if (drag?.pet) cat.touch(null)
      resizeObserver.disconnect()
      listeners.abort()
      gear.dispose()
      release()
    },
  }
}
