import * as THREE from "three"
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { cylinder, grain, group, paint, random, shadow, wire } from "./kit"
import { MARNI_SEAT } from "./marni"

const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2))
const step = (n: number) => THREE.MathUtils.smoothstep(n, 0, 1)

// One continuous skin per module. Two sets of draw cords pinch the velvet
// across the crown, with the deepest dimples where the cords cross.
function cushion(w: number, h: number, d: number, kind: "seat" | "back" | "arm") {
  const seat = kind === "seat"
  const arm = kind === "arm"
  const grid = new THREE.BoxGeometry(2, 2, 2, arm ? 18 : 60, 14, seat ? 48 : 20)
  grid.deleteAttribute("normal")
  grid.deleteAttribute("uv")
  const geo = mergeVertices(grid)
  grid.dispose()
  const pos = geo.attributes.position
  const tint = new Float32Array(pos.count * 3)
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i), t = pos.getZ(i)
    // A square plan with soft corners, rolled over into a pillowed profile.
    const p = seat ? 6.5 : 4
    const planar = (Math.abs(u) ** p + Math.abs(t) ** p) ** (1 / p)
    const radius = (planar ** 3.1 + Math.abs(v) ** 3.1) ** (-1 / 3.1)
    let x = u * radius, y = v * radius, z = t * radius
    const side = Math.abs(x), end = Math.abs(z)
    const dx = side - 1 / 3, dz = end - 1 / 3
    const along = bell(dx, 0.138), across = bell(dz, 0.138)
    const stitchX = bell(dx, 0.037), stitchZ = bell(dz, 0.037)
    const crown = step((y - 0.12) / 0.7)
    const tuft = along * across
    const pin = bell(dx, 0.071) * bell(dz, 0.071)
    const eye = bell(dx, 0.065) * bell(y + 0.035, 0.18)
    const lower = bell(y + 0.65, 0.41)
    const edge = step((Math.max(side, end) - 0.55) / 0.38)
    const phase = end > side ? x * (1.1 + 0.07 * y) : z
    const pleat = Math.sin(phase * 72 + 1.5 * Math.sin(phase * 21) + y * (3 + phase * 4))
    const gather = edge * lower * (0.5 + 0.5 * pleat) ** 2
    let ao = 0.43 * step(-y) + 0.14 * edge + 0.21 * gather
    if (seat) {
      const valley = 0.156 * (along + across) + 0.055 * (stitchX + stitchZ) + 0.086 * tuft + 0.13 * pin
      y += crown * (0.045 - valley)
      // Creases curl down the apron and converge on the brass eyelets.
      z *= 1 - (0.037 * along + 0.016 * stitchX) * (0.7 + crown) - 0.057 * eye - 0.024 * gather
      x *= 1 - (0.037 * across + 0.016 * stitchZ) * (0.7 + crown) - 0.024 * gather
      ao += crown * (valley + 0.135 * tuft) + end ** 5 * (0.54 * eye + 0.21 * stitchX)
      ao += side ** 5 * 0.19 * stitchZ
    } else {
      // Back bolsters are continuous, lightly gathered underneath, with two
      // tension lines rather than a quilt. Arms have a plain rolled end.
      const pull = arm ? 0 : 0.026 * along + 0.017 * stitchX
      y *= 1 - pull
      z *= 1 - pull - 0.036 * gather
      x *= 1 - 0.022 * gather
      ao += 3 * pull + lower * 0.11
    }
    const shade = Math.max(0.18, 1 - ao)
    tint.set([shade, shade ** 1.06, shade ** 1.13], i * 3)
    const px = w * 0.5 * x, py = h * 0.5 * y, pz = d * 0.5 * z
    uv.set([px * 3.8 + pz * 1.6, py * 4 + pz * 3.8], i * 2)
    pos.setXYZ(i, px, py, pz)
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
  geo.setAttribute("color", new THREE.BufferAttribute(tint, 3))
  geo.computeVertexNormals()
  return geo
}

export function buildSectional(wall: THREE.Group) {
  const nap = paint(256, 256, c => {
    c.fillStyle = "#fff5df"
    c.fillRect(0, 0, 256, 256)
    const rand = random(49)
    for (let i = 0; i < 4400; i++) {
      const x = rand() * 256, y = rand() * 256
      c.strokeStyle = i % 2 ? "#80694d15" : "#ffffff31"
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 1.2 * Math.sin(x / 25), y + 4)
      c.stroke()
    }
    grain(c, 12)
  })
  nap.wrapS = nap.wrapT = THREE.RepeatWrapping
  const velvet = new THREE.MeshPhysicalMaterial({
    map: nap, roughness: 0.84, vertexColors: true, bumpMap: nap, bumpScale: 0.00005,
    sheen: 0.86, sheenRoughness: 0.61, sheenColor: "#fff1d0",
    emissive: "#3a301c", emissiveMap: nap,
  })
  const metal = new THREE.MeshStandardMaterial({ color: "#d3b57e", metalness: 0.82, roughness: 0.34 })
  const seat = cushion(1.087, 0.376, 1.036, "seat")
  const back = cushion(1.057, 0.348, 0.388, "back")
  const arm = cushion(0.31, 0.185, 0.658, "arm")
  function moduleAt(x: number, z: number, headrest: boolean, side = 0) {
    const part = group(wall, x, 0, z)
    shadow(part, 0, 0.015, 0, 1.92, 1.83, 0.92)
    for (const foot of [-0.31, 0.31]) {
      for (const depth of [-0.31, 0.31]) {
        shadow(part, foot, 0.015, depth, 0.92, 0.91, 0.8)
        cylinder(part, foot, 0.049, depth, 0.041, 0.095, "#51351e", 12)
      }
    }
    // The centre cushion compresses under Marni. Tint its actual tufted
    // surface so the contact shadow follows the folds, including at night.
    const surface = x === MARNI_SEAT[0] ? seat.clone() : seat
    if (surface !== seat) {
      const { position, color } = surface.attributes
      for (let i = 0; i < position.count; i++) {
        const dx = position.getX(i), dz = z + position.getZ(i) - MARNI_SEAT[2]
        const torso = bell(dx, 0.27) * bell(dz, 0.13)
        const paws = bell(dx - 0.15, 0.089) * bell(dz - 0.17, 0.086)
        const tin = bell(dx - 0.021, 0.055) * bell(dz - 0.22, 0.052)
        const ball = bell(dx - 0.163, 0.03) * bell(dz - 0.188, 0.036)
        const tail = bell(dx + 0.16, 0.15) * bell(dz - 0.155, 0.047)
        const weight = step(position.getY(i) / 0.105) * Math.min(1, torso * 1.7 + paws * 1.28 + tail + 0.74 * tin)
        const seated = MARNI_SEAT[1] - 0.234 + 0.009
        position.setY(i, THREE.MathUtils.lerp(position.getY(i), seated, 0.93 * weight))
        const k = 1 - Math.min(0.97, 0.87 * weight + (tin + ball) * weight)
        color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k)
      }
      surface.computeVertexNormals()
    }
    const base = new THREE.Mesh(surface, velvet)
    base.position.y = 0.234
    part.add(base)
    if (headrest) {
      const roll = new THREE.Mesh(back, velvet)
      roll.position.set(0, 0.552, -0.296)
      roll.rotation.x = -0.147
      part.add(roll)
      shadow(part, 0, 0.432, -0.237, 1.14, 0.50, 0.6)
    }
    if (side) {
      const rest = new THREE.Mesh(arm, velvet)
      rest.position.set(side * 0.39, 0.472, 0.128)
      rest.rotation.z = -side * 0.057
      part.add(rest)
      shadow(part, side * 0.35, 0.432, 0.125, 0.44, 0.78, 0.6)
      wire(part, [[side * 0.268, 0.46, 0.385], [side * 0.212, 0.35, 0.472], [side * 0.18, 0.231, 0.468]], 0.0034, "#493423")
    }
    for (const s of [-1, 1]) {
      const pin = group(part, s * 0.18, 0.227, 0.464)
      cylinder(pin, 0, 0, 0, 0.012, 0.02, metal, 14).rotation.x = Math.PI / 2
      cylinder(pin, 0, 0, 0.011, 0.007, 0.002, "#241d18", 12).rotation.x = Math.PI / 2
    }
  }
  moduleAt(-1.065, 0.595, true, -1)
  moduleAt(0, 0.595, true)
  moduleAt(1.065, 0.595, true, 1)
  // The single matching ottoman docks to the left end to form the L.
  moduleAt(-1.065, 1.608, false)
}
