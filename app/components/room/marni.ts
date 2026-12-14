import * as THREE from "three"
import type { PetResponse } from "@/lib/room-engine"
import { group, random, wire, type Point } from "./kit"

// Local to the sectional, looking out from the wall.
export const MARNI_SEAT: Point = [0, 0.387, 0.687]
const smooth = THREE.MathUtils.smoothstep
const bell = (x: number, y: number) => Math.exp(-x * x - y * y)

function joint(p: THREE.Group, x: number, y: number, z: number) {
  const node = group(p, x, y, z)
  node.userData.joint = true
  return node
}

function oval(parent: THREE.Group, center: Point, axes: Point, mat: THREE.Material, n = 20) {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, n, Math.round(n * 0.72)), mat)
  ball.position.set(...center)
  ball.scale.set(...axes)
  parent.add(ball)
  return ball
}

// Local facial landmarks in mm. The undercoat and the roots of every facial
// hair share this profile, including the hollows and the bridge of the nose.
function relief(x: number, y: number) {
  const u = Math.abs(x)
  return 0.001 * (
    7 * bell((u - 28) / 30, (y - 30 - u * 0.12) / 15) -
    5 * bell((u - 27) / 15, (y - 11) / 11) +
    9 * bell((u - 33) / 30, (y + 13) / 20) +
    16 * bell(x / 13, (y + 8) / 16) +
    16 * bell((u - 13) / 15, (y + 21) / 14) +
    10 * bell(x / 24, (y + 39) / 13)
  )
}

function faceDepth(x: number, y: number) {
  return 0.076 * Math.sqrt(1 - (x / 94) ** 2 - (y / 84) ** 2) + relief(x, y)
}

function features(head: THREE.Group) {
  const dark = new THREE.MeshStandardMaterial({ color: 0x492d2b, roughness: 0.66 })
  const rose = new THREE.MeshStandardMaterial({ color: 0xd28880, roughness: 0.48 })
  const iris = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.19 })
  const reflected = new THREE.MeshBasicMaterial({ color: 0xfffbea })
  const whisker = new THREE.MeshBasicMaterial({ color: 0xfffbef, transparent: true, opacity: 0.45 })
  const rand = random(100)
  const nose = oval(head, [0, -0.009, faceDepth(0, -9)], [0.0104, 0.0059, 0.0048], rose, 28)
  const p = nose.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) * (0.78 + 0.48 * p.getY(i)))
    p.setY(i, p.getY(i) - 0.14 * bell(p.getX(i) * 4, p.getY(i) - 1))
  }
  nose.geometry.computeVertexNormals()
  function line(points: [number, number][], radius: number) {
    wire(head, points.map(([x, y]) => [x / 1000, y / 1000, faceDepth(x, y) + 0.0002]), radius, dark)
  }
  line([[0, -12], [0, -18], [0, -20], [0, -22]], 0.00052)
  const eyes = [-1, 1].map(s => {
    oval(head, [s * 0.0053, -0.009, faceDepth(0, -9) + 0.003], [0.002, 0.0011, 0.0008], dark, 12).rotation.z = s * 0.48
    line([[0, -22], [s * 4, -25], [s * 9, -27], [s * 13, -29]], 0.00068)
    // A slightly tilted almond opening, with a convex cornea, dark limbus,
    // fine radial iris fibres and a catchlight at the window side.
    const socket = joint(head, s * 0.027, 0.011, 0.0725)
    socket.rotation.order = "YXZ"
    socket.rotation.set(-0.13, s * 0.24, s * 0.21)
    const eye = new THREE.RingGeometry(0, 1, 64, 24)
    const pos = eye.attributes.position
    const colors = []
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), r = Math.hypot(x, y)
      const ny = y * (1 - 0.31 * x * x) * (y > 0 ? 0.78 : 1)
      pos.setXYZ(i, x * 0.0161, 0.0126 * ny - 0.001 * (1 - r), 0.0084 * (1 - r * r))
      const rim = 1 - smooth(r, 0.76, 0.94)
      const pupil = smooth(Math.hypot(x * 2.27, ny * 1.28), 0.86, 1.06)
      const ray = Math.sin(31 * Math.atan2(ny, x) + r * 2)
      const tone = rim * pupil * (0.82 + ray * 0.12 + rand() * 0.15) * (1 - 0.7 * y)
      colors.push(0.006 + 0.205 * tone, 0.006 + 0.375 * tone, 0.008 + 0.288 * tone)
    }
    eye.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
    eye.computeVertexNormals()
    socket.add(new THREE.Mesh(eye, iris))
    oval(socket, [-0.004, 0.003, 0.0072], [0.0011, 0.0014, 0.0006], reflected, 8)
    oval(socket, [-0.0018, 0.003, 0.0076], [0.00043, 0.0008, 0.0003], reflected, 8)
    for (let j = 0; j < 12; j++) {
      const x = s * (11 + rand() * 13), y = -15 - rand() * 13
      const reach = 0.064 + rand() * 0.064
      const slope = (j - 5) * 0.049
      wire(head, [[x / 1000, y / 1000, faceDepth(x, y)], [s * 0.048, y / 1000 + 0.04 * slope, 0.105],
        [s * reach, y / 1000 + slope * reach - 0.019, 0.105 + rand() * 0.044]], 0.00013, whisker)
    }
    return socket
  })
  return (blink: number) => {
    for (const eye of eyes) {
      eye.scale.y = 1 - blink * 0.954
      eye.position.y = 0.011 - blink * 0.002
      eye.scale.z = 1 - blink * 0.68
    }
  }
}

type Coat = "back" | "face" | "down" | "paw" | "ear" | "bib" | "ruff"

// A tapered lock curves away from its root and falls under gravity. Strands
// share the underlying surface normals so they read as one soft coat.
function locks(parent: THREE.Group, mat: THREE.Material) {
  const positions: number[] = [], colors: number[] = [], normals: number[] = []
  const indices: number[] = []
  function add(start: THREE.Vector3, normal: THREE.Vector3, flow: THREE.Vector3,
    length: number, lift: number, width: number, shade: number, silver: number) {
    const side = new THREE.Vector3().crossVectors(normal, flow).normalize()
    const bend = start.clone().addScaledVector(normal, lift * 0.78).addScaledVector(flow, length * 0.46)
    const end = start.clone().addScaledVector(normal, lift).addScaledVector(flow, length)
    end.y -= 0.13 * length
    const vertex = (p: THREE.Vector3, offset: number, tint: number) => {
      positions.push(p.x + side.x * offset, p.y + side.y * offset, p.z + side.z * offset)
      normals.push(normal.x, normal.y, normal.z)
      const tone = tint * shade * (1 - silver)
      colors.push(tone, tone * 1.008, tone * (1.015 + silver * 0.13))
    }
    const i = positions.length / 3
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3, i + 2, i + 3, i + 4)
    vertex(start, width, 0.72)
    vertex(start, -width, 0.72)
    vertex(bend, width * 0.58, 1)
    vertex(bend, -width * 0.58, 1)
    vertex(end, 0, 1.19)
  }
  function finish() {
    const geo = new THREE.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
    parent.add(new THREE.Mesh(geo, mat))
  }
  return { add, finish }
}

// A continuous tapered core. The longer wisps trail the bend of the tail
// and extend past its tip. They never radiate from individual segments.
function buildTail(parent: THREE.Group, mat: THREE.Material, base: THREE.Material) {
  const tail = joint(parent, -0.216, 0.041, -0.008)
  const plume = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.018, 0), new THREE.Vector3(-0.061, 0.003, 0.036),
    new THREE.Vector3(-0.068, 0, 0.105), new THREE.Vector3(-0.029, -0.003, 0.156),
    new THREE.Vector3(0.059, 0.002, 0.183), new THREE.Vector3(0.15, -0.002, 0.143),
  ])
  const radius = (t: number) => 0.014 * (1 - 0.73 * smooth(t, 0.74, 1))
  const tube = new THREE.TubeGeometry(plume, 36, 1, 12, false)
  const pos = tube.attributes.position
  const point = new THREE.Vector3()
  for (let i = 0; i <= 36; i++) {
    const center = plume.getPointAt(i / 36)
    for (let k = 0; k <= 12; k++) {
      const j = 13 * i + k
      point.fromBufferAttribute(pos, j).sub(center).multiplyScalar(radius(i / 36)).add(center)
      pos.setXYZ(j, point.x, point.y, point.z)
    }
  }
  tube.computeVertexNormals()
  tail.add(new THREE.Mesh(tube, base))
  const rand = random(32), fur = locks(tail, mat)
  for (let i = 0; i < 4400; i++) {
    const t = rand(), angle = rand() * 2 * Math.PI
    const tangent = plume.getTangentAt(t)
    const n = new THREE.Vector3(tangent.z * Math.cos(angle), Math.sin(angle), -tangent.x * Math.cos(angle)).normalize()
    const root = plume.getPointAt(t).addScaledVector(n, radius(t) - 0.0003)
    const lift = (0.01 + rand() * 0.011) * (1 - 0.56 * smooth(t, 0.77, 1))
    const shade = (0.8 + 0.32 * rand()) * (1 + Math.min(n.y, 0) * 0.53)
    const silver = 0.07 + 0.17 * smooth(t, 0.57, 0.93) + 0.05 * Math.sin(10 * angle + t * 6)
    fur.add(root, n, tangent, 0.012 + rand() * 0.028, lift, 0.00125, shade, silver)
  }
  fur.finish()
  return tail
}

export function marni(sofa: THREE.Group) {
  const perch = group(sofa, ...MARNI_SEAT, "marni")
  const rand = random(1929)
  const cream = new THREE.MeshStandardMaterial({ color: 0xf4f2ef, emissive: 0x2b2927, roughness: 1 })
  const undercoat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x38383a })
  const hair = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3e3d3b })
  function fluff(parent: THREE.Group, center: Point, axes: Point, count: number, length: number, coat: Coat = "down") {
    const fur = locks(parent, hair)
    const [rx, ry, rz] = axes
    const face = coat === "face"
    const rise = (x: number, y: number) => coat === "back"
      ? smooth(y, 0, 1) * (0.018 * Math.exp(-((x + 0.5) ** 2) * 10) - 0.011 * Math.cos(5.8 * (x - 0.18))) : 0
    function color(x: number, y: number, z: number) {
      const streak = Math.sin(x * 19 - 4 * y + 0.74 * Math.cos(13 * z + 5 * x))
      let silver = 0
      let shade = 0.97 + Math.min(0, y) * 0.48
      if (face && z > 0) {
        const u = Math.abs(x) * 94, v = y * 84
        const eyes = bell((u - 27) / 20, (v - 11) / 15)
        const tears = bell((u - 12) / 6, (v - 1) / 11)
        const lip = bell(u / 17, (v + 30) / 6)
        const bridge = bell(u / 12, (v - 1) / 18)
        shade *= Math.max(0.12, 1 - 0.98 * eyes - 0.65 * tears - 0.51 * lip - 0.52 * bridge)
        silver = smooth(v, 12, 52) * (0.11 + 0.17 * bell(u / 20, 0) + 0.1 * Math.cos(0.32 * u - 0.14 * v))
      }
      if (coat === "ear") silver = 0.29 + 0.14 * streak
      if (coat === "back") silver = smooth(y, 0.15, 0.93) * (0.29 + 0.26 * streak + 0.11 * Math.sin(x * 8))
      if (coat === "bib") shade *= 0.93 - 0.37 * smooth(y, -0.53, 0.12)
      if (coat === "paw") shade *= 0.55 + 0.45 * smooth(z, -0.4, 1)
      return { shade, silver }
    }
    if (coat !== "ear") {
      const skin = oval(parent, center, axes, undercoat, face ? 96 : coat === "back" ? 44 : 20)
      const p = skin.geometry.attributes.position
      const tint = []
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        p.setY(i, y + rise(x, y) / ry)
        if (face && z > 0) p.setZ(i, z + relief(x * 94, y * 84) / rz)
        const { shade, silver } = color(x, y, z)
        const value = shade * (1 - silver) * 0.97
        tint.push(value, value, value * (1 + silver * 0.11))
      }
      skin.geometry.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3))
      skin.geometry.computeVertexNormals()
    }
    for (let i = 0; i < count; i++) {
      // Concentrate shorter hairs along the muzzle and brow. Their roots
      // follow the same surface, with a continuous transition into the ruff.
      const detail = face && i > count * 0.42
      const y = (2 * rand() - 1) * (detail ? 0.71 : 1)
      const a = (rand() - 0.5) * (detail ? 2.15 : Math.PI * 2)
      const x = Math.sin(a) * Math.sqrt(1 - y * y), z = Math.cos(a) * Math.sqrt(1 - y * y)
      if (coat === "ruff" && z > 0.68 && Math.abs(x) < 0.46 && y > -0.19) continue
      if (coat === "ear" && y > 0.27 && Math.abs(x) > 0.81 - 0.45 * y) continue
      const nx = x * 94, ny = y * 84
      const normal = new THREE.Vector3(x / rx, y / ry, z / rz).normalize()
      const start = new THREE.Vector3(center[0] + rx * x, center[1] + ry * y + rise(x, y), center[2] + rz * z)
      const wave = Math.sin(a * 22 + y * 6 + Math.sin(y * 9 + a * 7))
      let size = length * (0.35 + rand() * 0.65) * (1 + 0.24 * wave)
      const up = (face && y > 0.16) || coat === "ear"
      if (face && z > 0) {
        const eye = Math.hypot((Math.abs(nx) - 27) / 15.8, (ny - 10 - (Math.abs(nx) - 27) * 0.19) / 10.8)
        if (eye < 1 || (Math.abs(nx) < 8 && ny < -3 && ny > -14)) continue
        start.z += relief(nx, ny)
        const bridge = bell(nx / 14, ny / 19)
        const section = smooth(Math.hypot(nx, ny), 9, 61)
        size *= (0.41 + 0.59 * section) * (1 - 0.66 * bridge)
        // Lay the fur smoothly across the cheekbones and down the chin.
        const dx = relief(nx + 1, ny) - relief(nx - 1, ny)
        const dy = relief(nx, ny + 1) - relief(nx, ny - 1)
        normal.x -= 220 * dx
        normal.y -= 220 * dy
        normal.normalize()
      }
      start.addScaledVector(normal, -0.00035)
      const flow = new THREE.Vector3(
        (face ? Math.tanh(x * 9) * 0.97 : coat === "back" ? -0.47 : 0.49 * x) + 0.24 * wave + (rand() - 0.5) * 0.32,
        up ? 0.86 : face && ny > -30 ? -0.36 + 0.24 * wave : -0.76, up ? -0.35 : coat === "paw" ? 0.95 : 0.38 + 0.16 * wave,
      )
      flow.addScaledVector(normal, -flow.dot(normal)).normalize()
      const { shade, silver } = color(x, y, z)
      const width = Math.min(0.00175, size * (0.025 + rand() * 0.052))
      fur.add(start, normal, flow, size, size * 0.43, width, shade * (0.92 + 0.3 * rand()), silver)
    }
    fur.finish()
  }

  const body = joint(perch, 0, 0.098, 0)
  fluff(body, [-0.048, -0.002, -0.018], [0.216, 0.105, 0.118], 10300, 0.057, "back")
  fluff(body, [-0.168, -0.008, 0.02], [0.105, 0.095, 0.103], 1800, 0.039)
  fluff(body, [0.13, 0, 0.04], [0.116, 0.104, 0.098], 3200, 0.043, "bib")
  const tail = buildTail(perch, hair, cream)
  const paws = [-1, 1].map(s => {
    const paw = joint(perch, 0.148 + s * 0.046, 0.038, 0.12)
    fluff(paw, [0, 0, 0], [0.036, 0.029, 0.067], 1300, 0.02, "paw")
    for (const offset of [-1, 0, 1]) {
      fluff(paw, [offset * 0.016, -0.004, 0.05 - 0.004 * Math.abs(offset)], [0.014, 0.018, 0.019], 260, 0.011, "paw")
    }
    paw.rotation.y = s < 0 ? 0.57 : 0.13
    return paw
  })
  const head = joint(body, 0.148, 0.075, 0.078)
  fluff(head, [0, -0.028, -0.023], [0.112, 0.097, 0.08], 4200, 0.046, "ruff")
  fluff(head, [0, 0, 0], [0.094, 0.084, 0.076], 15800, 0.032, "face")
  const closeEyes = features(head)
  const earColor = new THREE.MeshStandardMaterial({ color: 0x9e817a })
  const ears = [-1, 1].map(s => {
    // A rounded triangular shell and a recessed, pink interior.
    const ear = joint(head, s * 0.061, 0.073, 0.002)
    ear.rotation.z = -s * 0.39
    for (const inner of [false, true]) {
      const shell = oval(ear, [0, 0, inner ? 0.012 : 0],
        inner ? [0.021, 0.024, 0.008] : [0.032, 0.034, 0.02], inner ? earColor : cream)
      const a = shell.geometry.attributes.position
      for (let j = 0; j < a.count; j++) {
        a.setX(j, a.getX(j) * (0.77 - 0.41 * a.getY(j)))
        a.setY(j, a.getY(j) + 0.07 * a.getX(j) * s)
      }
      shell.geometry.computeVertexNormals()
    }
    fluff(head, [s * 0.068, -0.024, 0.012], [0.034, 0.058, 0.044], 1670, 0.032)
    fluff(ear, [0, -0.004, 0.004], [0.023, 0.032, 0.017], 835, 0.016, "ear")
    return ear
  })
  let reaction: PetResponse | undefined
  let previous = { lean: 0, roll: 0, blink: 0, alert: 0 }
  let current = previous
  function pose(now: number, reduced: boolean) {
    const time = now * 0.001
    const t = reaction ? Math.max(0, (now - reaction.at) / 1000) : Infinity
    const pulse = (v: number) => Math.sin(Math.PI * THREE.MathUtils.clamp(v, 0, 1)) ** 2
    const eased = (v: number) => THREE.MathUtils.smoothstep(v, 0, 1)
    const content = !reduced && reaction?.mood === "purr"
    // Blend from the last displayed pose if he gets another stroke mid-roll.
    const blend = reduced ? 0 : 1 - eased(t / 0.17)
    const alert = previous.alert * blend + (!reduced && reaction && !content ? (1 - blend) * (1 - eased((t - 1.7) / 1.2)) : 0)
    const scratch = alert && reaction?.mood === "scratch"
    const lift = scratch ? eased(t / 0.2) * (1 - eased((t - 0.46) / 0.39)) : 0
    const swipe = scratch ? pulse((t - 0.15) / 0.46) : 0
    const lean = content ? THREE.MathUtils.lerp(previous.lean, 1, eased(t / 0.49)) * (1 - eased((t - 1.48) / 1.14)) : previous.lean * blend
    const roll = content ? THREE.MathUtils.lerp(previous.roll, pulse((t - 0.37) / 2.06), eased(t / 0.93)) : previous.roll * blend
    const blink = reduced ? 0 : Math.max(pulse((time % 6.7) / 0.37), content ? THREE.MathUtils.lerp(previous.blink, 1, eased(t / 0.27)) * (1 - eased((t - 1.41) / 0.67)) : previous.blink * blend)
    current = { lean, roll, blink, alert }
    closeEyes(blink)
    ears[0].rotation.z = 0.39 + alert * 0.74
    ears[1].rotation.z = -ears[0].rotation.z
    body.rotation.x = -0.52 * roll
    body.position.y = 0.098 + (reduced ? 0 : Math.sin(time * 2.14) * 0.0025)
    head.rotation.set(-0.28 - 0.29 * lean + 0.18 * roll + 0.15 * alert, 0.07 - 0.31 * lean, -0.042 + 0.59 * lean)
    head.position.y = 0.075 + lean * 0.011 - roll * 0.042 - alert * 0.019
    head.position.x = 0.148 + lean * 0.022
    head.position.z = 0.078 + swipe * 0.036
    const flick = alert ? alert * (0.55 - 0.45 * Math.cos(t * 15)) : 0
    tail.rotation.y = reduced ? 0 : 0.05 * Math.sin(time * 1.51) + 0.22 * roll - 0.42 * flick
    tail.rotation.x = -0.17 * roll - 0.33 * flick
    paws[0].position.z = 0.095 + 0.033 * lean
    paws[1].position.set(0.194 + 0.042 * lift - 0.125 * swipe, 0.035 + roll * 0.049 + lift * 0.067, 0.132 + 0.114 * swipe)
    paws[1].rotation.set(-0.56 * roll - 0.65 * lift, 0.5 * lift - 1.04 * swipe, 0)
  }
  pose(0, true)
  return {
    pet(response: PetResponse) {
      previous = current
      reaction = response
    },
    pose,
  }
}
