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
    9 * bell((u - 23) / 24, (y - 26 - u * 0.12) / 13) -
    5 * bell((u - 27) / 15, (y - 11) / 13) +
    9 * bell((u - 33) / 30, (y + 13) / 20) +
    19 * bell(x / 13, (y + 8) / 16) +
    26 * bell((u - 12) / 15, (y + 22) / 13) +
    15 * bell(x / 24, (y + 35) / 12)
  )
}

function faceDepth(x: number, y: number) {
  return 0.076 * Math.sqrt(1 - (x / 94) ** 2 - (y / 84) ** 2) + relief(x, y)
}

// The iris sits behind the lids. Change the sampled area as they close so
// the pupil and window reflection stay the same size through a slow blink.
function eyeMap() {
  const n = 128, pixels = new Uint8Array(n * n * 4)
  const rand = random(410)
  for (let i = 0; i < n * n; i++) {
    const x = (i % n + 0.5) * 2 / n - 1, y = (Math.floor(i / n) + 0.5) * 2 / n - 1
    const r = Math.hypot(x, y * 1.04)
    const ray = Math.atan2(y, x)
    const pupil = smooth(Math.hypot(x * 4.2, y * 2.02), 0.85, 1.05)
    const fibre = Math.sin(39 * ray + r * 3) * 0.085 + Math.sin(81 * ray - r * 4) * 0.051
    const jade = (1 - smooth(r, 0.68, 0.88)) * pupil * (0.76 + fibre * 0.8 + 0.17 * rand() - 0.32 * y)
    const glint = 0.14 * bell((x + 0.22) * 2, (y - 0.52) * 4)
      + 1.15 * bell((x + 0.24) * 14, (y - 0.3) * 8)
      + 0.84 * bell((x + 0.085) * 22, (y - 0.32) * 13)
    pixels[4 * i] = Math.min(255, 10 + jade * 127 + glint * 235)
    pixels[4 * i + 1] = Math.min(255, 13 + jade * 165 + glint * 239)
    pixels[4 * i + 2] = Math.min(255, 19 + jade * 158 + glint * 252)
    pixels[4 * i + 3] = 255
  }
  const map = new THREE.DataTexture(pixels, n, n)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function features(head: THREE.Group) {
  const dark = new THREE.MeshStandardMaterial({ color: 0x402c30, roughness: 0.76 })
  const rose = new THREE.MeshStandardMaterial({ color: 0xb6797c, roughness: 0.62 })
  const map = eyeMap()
  const iris = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.35, emissiveMap: map, emissive: 0x64646a })
  const whisker = new THREE.MeshLambertMaterial({ color: 0xfffefa, emissive: 0x808080, transparent: true, opacity: 0.46, depthWrite: false })
  whisker.userData.fur = true
  const rand = random(100)
  const nose = oval(head, [0, -0.011, faceDepth(0, -11) + 0.001], [0.0086, 0.0051, 0.004], rose, 24)
  const p = nose.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) * (0.78 + 0.48 * p.getY(i)))
    p.setY(i, p.getY(i) - 0.14 * bell(p.getX(i) * 4, p.getY(i) - 1))
  }
  nose.geometry.computeVertexNormals()
  function line(points: [number, number][], radius: number) {
    wire(head, points.map(([x, y]) => [x / 1000, y / 1000, faceDepth(x, y) + 0.0006]), radius, dark)
  }
  line([[0, -15], [0, -17], [0, -18], [0, -20]], 0.00067)
  const eyes = [-1, 1].map(s => {
    const z = nose.position.z
    oval(head, [s * 0.0043, -0.01, z + 0.003], [0.00175, 0.00093, 0.00066], dark, 10).rotation.z = s * 0.48
    wire(head, [[0, -0.016, z], [s * 0.004, -0.011, z + 0.0026], [s * 0.0075, -0.009, z + 0.001]], 0.00063, dark)
    line([[0, -20], [s * 1.4, -21], [s * 3.5, -23], [s * 7, -25]], 0.00053)
    const socket = joint(head, s * 0.027, 0.011, 0.0752)
    socket.rotation.order = "YXZ"
    socket.rotation.set(-0.1, s * 0.27, s * 0.16)
    const eye = new THREE.RingGeometry(0, 1, 48, 16)
    const { position: pos, uv } = eye.attributes
    const colors = []
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), r = Math.hypot(x, y)
      const ny = y * (1 - 0.12 * x * x) * (y > 0 ? 0.81 : 1.04)
      pos.setXYZ(i, x * 0.0161, ny * 0.0169, 0.00535 * (1 - r * r))
      uv.setXY(i, 0.5 + (x - 0.16 * s * y) * 0.5, 0.5 + (ny + 0.16 * s * x) * 0.5)
      const tint = 1 - 0.99 * smooth(r, 0.7, 0.85)
      colors.push(tint, tint, tint)
    }
    eye.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
    eye.computeVertexNormals()
    socket.add(new THREE.Mesh(eye, iris))
    for (let j = 0; j < 11; j++) {
      const x = s * (10 + rand() * 14), y = -15 - rand() * 13
      const reach = 0.063 + rand() * 0.059
      const slope = (j - 5) * 0.08
      wire(head, [[x / 1000, y / 1000, faceDepth(x, y)], [s * 0.043, y / 1000 + 0.028 * slope, 0.114],
        [s * (reach * 0.79), y / 1000 + slope * reach * 0.74 - 0.014, 0.121],
        [s * reach, y / 1000 + slope * reach - 0.063, 0.129 + rand() * 0.034]], 0.00019, whisker)
    }
    return socket
  })
  return (blink: number) => {
    map.repeat.y = 1 - blink * 0.95
    map.offset.y = (1 - map.repeat.y) * 0.44
    iris.emissiveIntensity = 1 - blink
    for (const eye of eyes) {
      eye.scale.y = map.repeat.y
      eye.position.y = 0.011 - blink * 0.005
      eye.scale.z = 1 - blink * 0.45
    }
  }
}

type Coat = "back" | "face" | "down" | "paw" | "ear" | "bib" | "ruff"

// A single 8 KiB strand mask for the entire coat. Fade the sides and
// separate the fibres near the tip without modelling every hair.
function fibreMask() {
  const data = new Uint8Array(64 * 32 * 4)
  const rand = random(77)
  for (let x = 0; x < 64; x++) {
    const density = 0.17 + 0.83 * rand() ** 1.3
    const edge = smooth(Math.min(x, 63 - x), 0, 15)
    for (let y = 0; y < 32; y++) {
      data[4 * (64 * y + x) + 1] = 255 * edge * (density + (1 - density) * 0.8 * (1 - y / 31) ** 3)
    }
  }
  const mask = new THREE.DataTexture(data, 64, 32)
  mask.magFilter = THREE.LinearFilter
  mask.minFilter = THREE.LinearMipmapLinearFilter
  mask.generateMipmaps = mask.needsUpdate = true
  return mask
}

// A tapered lock curves away from its root and falls under gravity. Strands
// share the underlying surface normals so they read as one soft coat.
function locks(parent: THREE.Group, mat: THREE.Material) {
  const positions: number[] = [], colors: number[] = [], normals: number[] = []
  const indices: number[] = [], uv: number[] = []
  function add(start: THREE.Vector3, normal: THREE.Vector3, flow: THREE.Vector3,
    length: number, lift: number, width: number, shade: number, silver: number) {
    const side = new THREE.Vector3().crossVectors(normal, flow).normalize()
    const bend = start.clone().addScaledVector(normal, lift * 0.78).addScaledVector(flow, length * 0.46)
    const end = start.clone().addScaledVector(normal, lift).addScaledVector(flow, length)
    bend.addScaledVector(side, 0.075 * length * Math.sin(start.y * 156 + start.x * 83))
    end.y -= 0.09 * length
    const vertex = (p: THREE.Vector3, offset: number, tint: number, opacity: number) => {
      positions.push(p.x + side.x * offset, p.y + side.y * offset, p.z + side.z * offset)
      normals.push(normal.x, normal.y, normal.z)
      const tone = tint * shade * (1 - silver)
      colors.push(tone, tone * 1.069, tone * (1.18 + silver * 0.13), opacity)
    }
    const i = positions.length / 3
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3, i + 2, i + 3, i + 4)
    uv.push(0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1)
    vertex(start, width, 0.85, 0.1)
    vertex(start, -width, 0.85, 0.1)
    vertex(bend, width * 0.54, 1, 0.94)
    vertex(bend, -width * 0.54, 1, 0.94)
    vertex(end, 0, 1.2, 0)
  }
  function finish() {
    const geo = new THREE.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4))
    parent.add(new THREE.Mesh(geo, mat))
  }
  return { add, finish }
}

// A continuous tapered core. The longer wisps trail the bend of the tail
// and extend past its tip. They never radiate from individual segments.
function buildTail(parent: THREE.Group, mat: THREE.Material, base: THREE.Material) {
  const tail = joint(parent, -0.216, 0.032, -0.008)
  const plume = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.018, 0), new THREE.Vector3(-0.061, 0.003, 0.036),
    new THREE.Vector3(-0.068, 0, 0.105), new THREE.Vector3(-0.029, -0.003, 0.156),
    new THREE.Vector3(0.059, 0.002, 0.183), new THREE.Vector3(0.177, -0.01, 0.147),
  ])
  const radius = (t: number) => 0.037 * (1 - 0.67 * smooth(t, 0.74, 1))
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
    const lift = (0.009 + rand() * 0.017) * (1 - 0.56 * smooth(t, 0.77, 1))
    const shade = (0.8 + 0.32 * rand()) * (1 + Math.min(n.y, 0) * 0.53)
    const silver = 0.06 + 0.08 * smooth(t, 0.57, 0.93) + 0.05 * Math.sin(10 * angle + t * 6)
    fur.add(root, n, tangent, 0.024 + rand() * 0.032, lift, 0.0026, shade, silver)
  }
  fur.finish()
  return tail
}

// A seamless field of silver-tipped fibres. Each tuft separates into much
// finer threads. Comb it down the chest and out across the cheeks via UVs.
function silk() {
  const n = 256, data = new Uint8Array(n * n * 4)
  const rand = random(91)
  const row = Array.from({ length: n }, () => rand() - 0.5)
  const sin = (x: number) => Math.sin(2 * Math.PI * x)
  for (let y = 0; y < n; y++) {
    const v = y / n
    for (let x = 0; x < n; x++) {
      const u = x / n
      const wave = u + 0.014 * sin(v * 2 + sin(u * 3) * 0.37) + 0.006 * sin(v * 3 + u * 6)
      const fibre = row[(Math.floor(wave * n) + n) % n]
      const sheen = 0.885 + 0.035 * sin(12 * wave + v) + 0.026 * sin(28 * wave - v)
        + 0.032 * sin(43 * wave + v * 2) + 0.15 * fibre + 0.046 * (rand() - 0.5)
      const i = (y * n + x) * 4
      data[i] = data[i + 1] = data[i + 2] = Math.min(255, 255 * sheen)
      data[i + 3] = 255
    }
  }
  const map = new THREE.DataTexture(data, n, n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// The little felt ball and blue plush tin by his paws. Stitch a tiny fish
// on the lid. Both use the same brushed fabric as the coat.
function toys(perch: THREE.Group, cloth: THREE.Material) {
  function dye(mesh: THREE.Mesh, getColor: (x: number, y: number, z: number) => number) {
    const { position } = mesh.geometry.attributes
    const rgb = [], color = new THREE.Color()
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      color.setHex(getColor(x, y, z))
      color.multiplyScalar(0.54 + 0.46 * smooth(y, -0.95, 0.13))
      rgb.push(color.r, color.g, color.b)
    }
    mesh.geometry.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3))
  }
  const green = oval(perch, [0.163, 0.023, 0.181], [0.025, 0.025, 0.025], cloth)
  dye(green, (x, y) => Math.abs(y - 0.33 * Math.sin(4.8 * x)) < 0.066 ? 0x4a691c : 0x7c9e29)
  const tin = group(perch, 0.021, 0.031, 0.22)
  tin.rotation.set(0.22, -0.32, -0.09)
  const side = oval(tin, [0, 0, 0], [0.049, 0.017, 0.049], cloth, 40)
  dye(side, (_, y) => y < 0.47 ? 0x0878ab : y < 0.6 ? 0x64bbe5 : 0x15395f)
  const lid = oval(tin, [0, 0.012, 0], [0.036, 0.006, 0.036], cloth, 40)
  dye(lid, (_, y) => y < 0.45 ? 0xf6f0dc : y < 0.6 ? 0x17334d : 0xffc23d)
  const fish = oval(tin, [0, 0.018, 0], [0.014, 0.0017, 0.008], cloth, 12)
  dye(fish, (x, _, z) => x > 0.33 && Math.abs(z) < 0.34 ? 0x26232e : 0xc02b37)
  const fin = oval(tin, [-0.014, 0.017, 0], [0.005, 0.0015, 0.007], cloth, 10)
  dye(fin, () => 0xa82b34)
}

export function marni(sofa: THREE.Group) {
  const perch = group(sofa, ...MARNI_SEAT, "marni")
  const rand = random(1929)
  const cream = new THREE.MeshStandardMaterial({ color: 0xf4f2ef, emissive: 0x2b2927, roughness: 1 })
  const undercoat = new THREE.MeshLambertMaterial({ vertexColors: true, map: silk(), emissive: 0x464e55 })
  const hair = new THREE.MeshLambertMaterial({
    vertexColors: true, emissive: 0x4d5258, transparent: true, depthWrite: false, alphaMap: fibreMask(),
  })
  hair.userData.fur = true
  function fluff(parent: THREE.Group, center: Point, axes: Point, count: number, length: number, coat: Coat = "down") {
    const fur = locks(parent, hair)
    const [rx, ry, rz] = axes
    const face = coat === "face"
    const rise = (x: number, y: number) => coat === "back"
      ? smooth(y, 0, 1) * (0.006 * Math.exp(-((x + 0.5) ** 2) * 10) - 0.007 * Math.cos(5.8 * (x - 0.18))) : 0
    function color(x: number, y: number, z: number) {
      const streak = Math.sin(x * 19 - 4 * y + 0.74 * Math.cos(13 * z + 5 * x))
      let silver = 0
      let shade = 1 + Math.min(0, y) * 0.36
      if (face && z > 0) {
        const u = Math.abs(x) * 94, v = y * 84
        const eyes = bell((u - 27) / 19, (v - 11) / 16)
        const tears = bell((u - 12) / 5.6, (v - 3) / 9)
        const lip = bell(u / 10, (v + 24) / 4)
        const bridge = bell(u / 11, (v + 4) / 11)
        shade *= Math.max(0.041, 1 - 0.95 * eyes - 0.96 * tears - 0.74 * lip - 0.34 * bridge)
        shade *= 1 + 0.33 * bell((u - 15) / 15, (v + 20) / 9)
        // The slim silver parting and two lighter arcs over the inner brows.
        const part = bell(u / 4.3, (v - 34) / 36)
        const brow = bell((u - 6 - 0.34 * v) / 3.7, (v - 32) / 24)
        silver = 0.63 * part + 0.36 * brow + 0.05 * smooth(v, 20, 65)
      }
      if (coat === "ear") silver = 0.07 + 0.04 * streak
      if (coat === "back") silver = smooth(y, 0.15, 0.93) * (0.046 + 0.04 * streak)
      if (coat === "bib") shade *= 1.02 - 0.2 * smooth(y, -0.53, 0.12)
      if (coat === "paw") shade *= 0.46 + 0.54 * smooth(z, -0.4, 1)
      return { shade, silver }
    }
    if (coat !== "ear") {
      const skin = oval(parent, center, axes, undercoat, face ? 88 : coat === "back" ? 44 : 16)
      const p = skin.geometry.attributes.position
      const tint = []
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        p.setY(i, y + rise(x, y) / ry)
        if (face && z > 0) p.setZ(i, z + relief(x * 94, y * 84) / rz)
        const { shade, silver } = color(x, y, z)
        const value = shade * (1 - silver) * 1.12
        const u = rx * x, v = ry * y
        const comb = face ? 0.74 * Math.tanh(5 * x) * Math.hypot(v, 0.003) : (coat === "back" ? -0.53 : 0.23 * x) * v
        skin.geometry.attributes.uv.setXY(i, (u - comb) * 12, (v - z * rz * 0.65) * 8)
        tint.push(value, value * 1.069, value * (1.18 + silver * 0.11))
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
      // No strands under the seat or on the back facing the upholstery.
      if ((coat === "back" || coat === "bib" || coat === "down") && (y < -0.79 || z < -0.65)) continue
      if (coat === "ruff" && z > 0.68 && Math.abs(x) < 0.46 && y > -0.19) continue
      if (coat === "ear" && y > 0.27 && Math.abs(x) > 0.81 - 0.45 * y) continue
      const nx = x * 94, ny = y * 84
      const normal = new THREE.Vector3(x / rx, y / ry, z / rz).normalize()
      const start = new THREE.Vector3(center[0] + rx * x, center[1] + ry * y + rise(x, y), center[2] + rz * z)
      const wave = Math.sin(a * 22 + y * 6 + Math.sin(y * 9 + a * 7))
      let size = length * (0.41 + rand() * 0.59) * (1 + 0.24 * wave)
      const up = (face && y > 0.16) || coat === "ear"
      if (face && z > 0) {
        const eye = Math.hypot((Math.abs(nx) - 27) / 15.8, (ny - 10 - (Math.abs(nx) - 27) * 0.19) / 10.8)
        if (eye < 1 || (Math.abs(nx) < 8 && ny < -3 && ny > -14)) continue
        start.z += relief(nx, ny)
        const bridge = bell(nx / 14, ny / 19)
        const section = smooth(Math.hypot(nx, ny), 9, 61)
        size *= (0.4 + 0.6 * section) * (1 - 0.66 * bridge)
        // Lay the fur smoothly across the cheekbones and down the chin.
        const dx = relief(nx + 1, ny) - relief(nx - 1, ny)
        const dy = relief(nx, ny + 1) - relief(nx, ny - 1)
        normal.x -= 220 * dx
        normal.y -= 220 * dy
        normal.normalize()
      }
      start.addScaledVector(normal, -0.0001)
      const flow = new THREE.Vector3(
        (face ? Math.tanh(x * 9) * 0.97 : coat === "back" ? -0.47 : 0.41 * x) + 0.24 * wave + (rand() - 0.5) * 0.32,
        up ? 0.86 : face && ny > -30 ? -0.36 + 0.24 * wave : -0.76, up ? -0.35 : coat === "paw" ? 0.95 : 0.38 + 0.16 * wave,
      )
      flow.addScaledVector(normal, -flow.dot(normal)).normalize()
      const { shade, silver } = color(x, y, z)
      const width = Math.min(0.0031, size * (0.025 + rand() * 0.093))
      fur.add(start, normal, flow, size, size * (coat === "ear" ? 0.32 : 0.39), width, shade * (0.73 + 0.65 * rand()), silver)
    }
    fur.finish()
  }

  toys(perch, undercoat)
  const body = joint(perch, 0, 0.098, 0)
  fluff(body, [-0.048, -0.002, -0.018], [0.228, 0.116, 0.134], 6600, 0.061, "back")
  fluff(body, [-0.168, -0.008, 0.02], [0.105, 0.095, 0.103], 1150, 0.046)
  fluff(body, [0.133, -0.009, 0.05], [0.128, 0.115, 0.12], 2200, 0.049, "bib")
  const tail = buildTail(perch, hair, cream)
  const paws = [-1, 1].map(s => {
    const paw = joint(perch, 0.147 + s * 0.047, 0.022, 0.12)
    fluff(paw, [0, 0, 0], [0.035, 0.032, 0.07], 770, 0.021, "paw")
    for (const offset of [-1, 0, 1]) {
      fluff(paw, [offset * 0.016, -0.004, 0.05 - 0.004 * Math.abs(offset)], [0.014, 0.018, 0.019], 140, 0.015, "paw")
    }
    paw.rotation.y = s < 0 ? 0.11 : 0.13
    return paw
  })
  const head = joint(body, 0.148, 0.075, 0.078)
  fluff(head, [0, -0.028, -0.023], [0.115, 0.111, 0.093], 3400, 0.057, "ruff")
  fluff(head, [0, 0, 0], [0.094, 0.084, 0.076], 11400, 0.032, "face")
  const closeEyes = features(head)
  const wisps = new THREE.MeshBasicMaterial({ color: 0xfffdf6, transparent: true, opacity: 0.45, depthWrite: false })
  wisps.userData.fur = true
  const earColor = new THREE.MeshStandardMaterial({ color: 0xb1969c })
  const ears = [-1, 1].map(s => {
    // A rounded triangular shell and a recessed, pink interior.
    const ear = joint(head, s * 0.064, 0.071, 0.013)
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
    fluff(head, [s * 0.07, -0.027, 0.018], [0.034, 0.057, 0.05], 1450, 0.044)
    fluff(ear, [0, -0.004, 0.004], [0.025, 0.03, 0.02], 630, 0.022, "ear")
    for (let j = 0; j < 14; j++) {
      const y = -0.015 + rand() * 0.029, arc = 0.004 + 0.012 * rand()
      wire(ear, [[-0.012 * s, y, 0.018], [0.003 * s, y + arc, 0.022],
        [s * 0.019, y + arc + rand() * 0.008, 0.022], [s * (0.022 + rand() * 0.01), y + arc * 1.6 + rand() * 0.006, 0.02]], 0.00017, wisps)
    }
    return ear
  })
  let reaction: PetResponse | undefined
  let contact: number | null = null
  let touch = 0, side = 0, last = 0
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
    // A cheek rub starts while the fingertip is still on him. Release
    // blends back through the regular purr, warning or scratch response.
    const damp = reduced ? 1 : 1 - Math.exp(-Math.max(0, now - last) / 92)
    last = now
    const rubbing = !reduced && alert < 0.1 ? contact : null
    touch += (Number(rubbing !== null) - touch) * damp
    side += ((rubbing ?? 0) - side) * damp
    current = { lean, roll, blink, alert }
    // A little rustle to his left catches his attention once in a while.
    const idle = reduced ? 0 : eased((t - 3) / 0.5)
    const listen = idle * pulse(((time % 17) - 8) / 2.8) * (1 - touch)
    const swivel = idle * pulse(((time % 17) - 7.8) / 0.83) * (1 - touch)
    const sleepy = reduced ? 0.14 : (0.13 + 0.11 * Math.cos(time * 0.91)) * (1 - listen)
    closeEyes(Math.max(blink, sleepy * (1 - alert), 0.81 * touch))
    ears[0].rotation.z = 0.52 + alert * 0.62
    ears[1].rotation.z = -ears[0].rotation.z - 0.32 * swivel
    ears[0].rotation.z -= 0.17 * listen
    body.rotation.x = -0.32 * roll
    body.position.y = 0.092 + (reduced ? 0 : Math.sin(time * 2.14) * 0.0025)
    head.rotation.set(-0.149 - 0.255 * lean + 0.247 * roll + 0.12 * alert - 0.17 * touch - 0.104 * listen,
      0.149 - 0.2 * lean + 0.17 * side - 0.24 * listen, -0.032 + 0.46 * lean - 0.29 * side + 0.063 * listen)
    head.position.y = 0.075 + 0.006 * listen + lean * 0.011 - roll * 0.039 - alert * 0.019
    head.position.x = 0.148 + lean * 0.014 + side * 0.01
    head.position.z = 0.078 + swipe * 0.036
    const flick = alert ? alert * (0.55 - 0.45 * Math.cos(t * 15)) : 0
    tail.rotation.y = reduced ? 0 : 0.05 * Math.sin(time * 1.51) + 0.22 * roll - 0.42 * flick
    tail.rotation.x = -0.17 * roll - 0.33 * flick
    paws[0].position.z = 0.169 + 0.02 * lean
    paws[1].position.set(0.184 + 0.042 * lift - 0.125 * swipe, 0.021 + roll * 0.025 + lift * 0.067, 0.098 + 0.131 * swipe)
    paws[1].rotation.set(-0.56 * roll - 0.65 * lift, 0.5 * lift - 1.04 * swipe, 0)
  }
  pose(0, true)
  return {
    head,
    touch(value: number | null) {
      contact = value
    },
    pet(response: PetResponse) {
      previous = current
      reaction = response
    },
    pose,
  }
}
