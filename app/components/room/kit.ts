import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

// Dimensions are metres. A model's front points towards positive Z.
type Finish = THREE.Material | string
type Parent = THREE.Object3D
export type Point = [number, number, number]

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}

export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext("2d")!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function grain(c: CanvasRenderingContext2D, amount: number, rand = random(4953)) {
  const img = c.getImageData(0, 0, c.canvas.width, c.canvas.height)
  for (let k = 0; k < img.data.length; k += 4) {
    const delta = (rand() - 0.5) * amount
    for (let j = 0; j < 3; j++) img.data[k + j] += delta
  }
  c.putImageData(img, 0, 0)
}

export function wood(color: string) {
  const rand = random(parseInt(color.slice(1), 16))
  const map = paint(512, 256, (c) => {
    c.fillStyle = color
    c.fillRect(0, 0, 512, 256)
    // Long walnut grain around a cathedral cut, alternating heartwood and sapwood.
    const knot = 72 + rand() * 370
    const center = 56 + rand() * 140
    for (let i = 0; i < 74; i++) {
      c.strokeStyle = i % 3 ? "#210d0842" : "#f7b36e24"
      c.lineWidth = 0.6 + rand() * 2.1
      c.beginPath()
      for (let x = 0; x < 530; x += 5) {
        const y = i * 4 - 15
        const bulge = Math.exp(-(((x - knot) / 120) ** 2 + ((y - center) / 45) ** 2))
        c.lineTo(x, y + 5 * Math.sin(x * 0.012 + y * 0.027) - 40 * bulge)
      }
      c.stroke()
    }
    for (let i = 0; i < 740; i++) {
      const y = rand() * 264 - 4
      const x = rand() * 700 - 420
      c.strokeStyle = rand() < 0.55 ? "#210d0450" : "#ffc47721"
      c.lineWidth = rand() * 0.85
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(145, y + Math.sin(y / 28) * 10, 260, y + rand() * 4, 620 * rand() + 210, y)
      c.stroke()
    }
    grain(c, 19)
  })
  return new THREE.MeshStandardMaterial({
    map, color: "#d3cdc5", roughness: 0.43, bumpMap: map, bumpScale: 0.0011,
  })
}

export function group(parent: Parent, x = 0, y = 0, z = 0, name = "") {
  const node = new THREE.Group()
  node.name = name
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

// Share the small primitives while constructing each scene. After baking them
// into batches the temporary geometry is released, including on a rebuild.
const unitBox = new THREE.BoxGeometry()
const plane = new THREE.PlaneGeometry()
const colors = new Map<string, THREE.MeshStandardMaterial>()
function material(f: Finish) {
  if (typeof f !== "string") return f
  if (!colors.has(f)) {
    const m = new THREE.MeshStandardMaterial({ color: f, roughness: 0.7 })
    m.userData.tint = true
    colors.set(f, m)
  }
  return colors.get(f)!
}

function mesh(parent: Parent, geo: THREE.BufferGeometry, finish: Finish, x: number, y: number, z: number) {
  const obj = new THREE.Mesh(geo, material(finish))
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}

export function box(p: Parent, x: number, y: number, z: number, w: number, h: number, d: number, f: Finish, r = 0) {
  if (r) return mesh(p, new RoundedBoxGeometry(w, h, d, 1, r), f, x, y, z)
  const obj = mesh(p, unitBox, f, x, y, z)
  obj.scale.set(w, h, d)
  return obj
}

export function face(p: Parent, x: number, y: number, z: number, w: number, h: number, f: Finish) {
  const obj = mesh(p, plane, f, x, y, z)
  obj.scale.set(w, h, 1)
  return obj
}

export function cylinder(p: Parent, x: number, y: number, z: number, r: number, h: number, f: Finish, n = 24, top = r) {
  return mesh(p, new THREE.CylinderGeometry(top, r, h, n), f, x, y, z)
}

export function wire(p: Parent, points: Point[], radius: number, f: Finish) {
  const path = new THREE.CatmullRomCurve3(points.map((pt) => new THREE.Vector3(...pt)))
  return mesh(p, new THREE.TubeGeometry(path, Math.max(8, points.length * 3), radius, 6, false), f, 0, 0, 0)
}

export function radial() {
  return paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, "#fff")
    g.addColorStop(0.48, "#ffffff87")
    g.addColorStop(1, "#ffffff00")
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

let contact: THREE.Texture | undefined
const shadows = new Map<number, THREE.MeshBasicMaterial>()
export function shadow(p: Parent, x: number, y: number, z: number, w: number, d: number, opacity = 0.65) {
  const alpha = Math.round(opacity * 10) / 10
  contact ??= radial()
  if (!shadows.has(alpha))
    shadows.set(
      alpha,
      new THREE.MeshBasicMaterial({
        map: contact,
        color: 0x130909,
        transparent: true,
        opacity: alpha,
        depthWrite: false,
      }),
    )
  const m = face(p, x, y, z, w, d, shadows.get(alpha)!)
  m.rotation.x = -Math.PI / 2
  return m
}

// One draw per finish and interactive object, even for rows of key caps,
// record spines or hundreds of windows. Keep the few moving pivots independent.
export function bake(root: THREE.Group, hits: readonly string[]) {
  root.updateMatrixWorld(true)
  const batches = new Map<
    string,
    { parts: THREE.BufferGeometry[]; finish: THREE.Material; anchor: Parent; hit: string; outside: boolean }
  >()
  const originals: THREE.Mesh[] = []
  const tinted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })
  function visit(node: Parent, hit: string, anchor: Parent, outside: boolean) {
    if (hits.includes(node.name)) hit = node.name
    if (node.userData.outside) outside = true
    if (node.userData.joint || ["platter", "sleeve", "doorLeaf", "clickwheel", "hoopNet"].includes(node.name)) anchor = node
    if (node instanceof THREE.Mesh) {
      const m: THREE.Material = node.material
      const finish = m.userData.tint ? tinted : m
      const key = [anchor.id, hit, finish.uuid, outside, !!node.geometry.getIndex(), ...Object.keys(node.geometry.attributes)].join("/")
      const geo: THREE.BufferGeometry = node.geometry.clone()
      geo.applyMatrix4(new THREE.Matrix4().copy(anchor.matrixWorld).invert().multiply(node.matrixWorld))
      if (m.userData.tint) {
        const tint = (m as THREE.MeshStandardMaterial).color
        const colors = new Float32Array(geo.attributes.position.count * 3)
        for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
        geo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
      }
      if (!batches.has(key)) batches.set(key, { parts: [], finish, anchor, hit, outside })
      batches.get(key)!.parts.push(geo)
      originals.push(node)
    }
    for (const child of node.children) visit(child, hit, anchor, outside)
  }
  visit(root, "", root, false)
  for (const m of originals) {
    m.removeFromParent()
    m.geometry.dispose()
  }
  batches.forEach(({ parts, finish, anchor, hit, outside }) => {
    const combined = new THREE.Mesh(parts.length === 1 ? parts[0] : mergeGeometries(parts), finish)
    combined.name = outside || (finish.transparent && finish instanceof THREE.MeshBasicMaterial) ? "" : hit
    combined.receiveShadow = !outside
    combined.castShadow = !outside && !finish.transparent && !(finish instanceof THREE.MeshBasicMaterial)
    anchor.add(combined)
  })
  colors.clear()
  shadows.clear()
  contact = undefined
}

export function disposeScene(scene: THREE.Scene) {
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>()
  scene.traverse((obj) => {
    if (obj instanceof THREE.Light) obj.dispose()
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite)) return
    resources.add(obj.geometry)
    if (obj instanceof THREE.InstancedMesh) obj.dispose()
    const m = obj.material
    resources.add(m)
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) resources.add(value)
  })
  resources.forEach((r) => r.dispose())
}
