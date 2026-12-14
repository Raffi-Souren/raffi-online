import * as THREE from "three"
import { box, cylinder, face, grain, group, paint, radial, wire, type Point } from "./kit"

// Sections through the last in mm, heel to toe: position, half-width, sole lift, upper height.
const profile = [
  [0, 0, 13, 88], [4, 19, 8, 99], [14, 30, 4, 100], [31, 36, 3, 94],
  [60, 37, 3, 92], [84, 36, 5, 98], [100, 35, 9, 102], [122, 36, 12, 96],
  [143, 39, 10, 82], [171, 46, 5, 67], [202, 51, 2, 53], [225, 51, 2, 48],
  [250, 47, 3, 45], [270, 39, 6, 43], [287, 28, 10, 40], [297, 14, 14, 35], [300, 0, 22, 29],
]

function section(x: number) {
  const i = profile.findIndex(p => p[0] >= x)
  const a = profile[Math.max(0, i - 1)], b = profile[i]
  const t = (x - a[0]) / (b[0] - a[0] || 1)
  const at = (n: number) => THREE.MathUtils.lerp(a[n], b[n], t)
  return { width: at(1), bottom: at(2), top: at(3) }
}

function leather() {
  const map = paint(1200, 480, (c) => {
    c.scale(4, 4)
    const pearl = c.createLinearGradient(0, 20, 0, 116)
    pearl.addColorStop(0, "#9faec3")
    pearl.addColorStop(0.5, "#f2f6ff")
    pearl.addColorStop(1, "#acb4c2")
    c.fillStyle = pearl
    c.fillRect(0, 0, 300, 120)
    const panel = new Path2D("M0 66 C28 40 52 41 98 61 C144 79 178 64 202 65 Q241 67 277 125 H0 Z")
    c.fillStyle = "#164bbd"
    c.fill(panel)
    c.strokeStyle = "#082f80"
    c.lineWidth = 2
    c.stroke(panel)
    c.save()
    c.clip(panel)
    for (let n = 0; n < 10; n++) {
      const y = 50 + n * 5
      c.beginPath()
      c.moveTo(-5, y + 14)
      c.bezierCurveTo(68, y - 42, 100, y + 43, 192, y + 14)
      c.quadraticCurveTo(230, y + 1, 267, y + 65)
      c.strokeStyle = "#8cc1ed"
      c.lineWidth = 1.1
      c.stroke()
    }
    c.restore()
    c.lineWidth = 0.85
    c.strokeStyle = "#657588"
    c.setLineDash([1.6, 1.2])
    for (const x of [0, 4, 32]) {
      c.beginPath()
      c.moveTo(211 + x, 59)
      c.quadraticCurveTo(246 + x, 74, 253 + x, 121)
      c.stroke()
    }
    c.setLineDash([])
    const swoosh = new Path2D("M22 52 L165 83 Q185 88 198 66 C194 93 183 108 158 101 Z")
    c.strokeStyle = "#072159"
    c.lineWidth = 3
    c.stroke(swoosh)
    c.fillStyle = "#ffdf14"
    c.fill(swoosh)
    grain(c, 10)
  })
  return new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: "#6e727e", metalness: 0.25, roughness: 0.37, side: THREE.DoubleSide,
  })
}

export function hangCleats(wall: THREE.Group) {
  const peg = group(wall, -0.484, 1.929, 0)
  cylinder(peg, 0, 0, 0.083, 0.011, 0.164, "#977850").rotation.x = Math.PI / 2
  cylinder(peg, 0, 0, 0.166, 0.016, 0.008, "#caa66b").rotation.x = Math.PI / 2
  const upper = leather()
  const silver = new THREE.MeshStandardMaterial({
    color: "#d1d9e8", metalness: 0.57, roughness: 0.28, emissive: "#424859", side: THREE.DoubleSide,
  })
  const lining = new THREE.MeshStandardMaterial({ color: "#101931", side: THREE.DoubleSide })
  const rubber = new THREE.MeshStandardMaterial({ color: "#11368b", side: THREE.DoubleSide })
  const lace = "#182145"
  const patch = paint(240, 168, (c) => {
    c.fillStyle = "#103aa2"
    c.fillRect(0, 0, 240, 168)
    c.fillStyle = "#fff152"
    c.font = "italic 900 124px Arial"
    c.textAlign = "center"
    c.fillText("R9", 120, 129)
  })
  const badge = new THREE.MeshStandardMaterial({ map: patch, emissiveMap: patch, emissive: "#737888", side: THREE.DoubleSide })
  const shade = new THREE.MeshBasicMaterial({ map: radial(), color: "#1e0b08", transparent: true, opacity: 0.56, depthWrite: false })

  for (const side of [-1, 1]) {
    const shoe = group(peg, side * 0.112, side < 0 ? -0.437 : -0.554, 0.102)
    shoe.scale.setScalar(0.00112)
    // Roll the two boots differently to show the blades and the tongue.
    shoe.rotation.set(side < 0 ? -0.62 : Math.PI - 0.53, 0.03, -Math.PI / 2 + side * 0.248, "ZYX")
    face(peg, shoe.position.x + 0.016, shoe.position.y - 0.021, 0.013, 0.23, 0.485, shade).rotation.z = side * 0.248

    const point = (x: number, y: number, z: number): Point => [
      x - 150, y - 45, z + side * 7 * Math.exp(-(((x - 231) / 51) ** 2)),
    ]
    const leatherAt = (x: number, across: number): Point => {
      const { width, bottom, top } = section(x)
      const t = Math.max(0, 1 - Math.abs(across) ** 2.65) ** 0.54
      return point(x, bottom + (top - bottom) * t, across * width)
    }
    const opening = (x: number) => 0.78 * Math.sqrt(Math.max(0, 1 - ((x - 52) / 40) ** 2))
    const panel = (width: number, height: number, material: THREE.Material, at: (u: number, v: number) => Point) => {
      const geo = new THREE.PlaneGeometry(1, 1, width, height)
      const { position, uv } = geo.attributes
      for (let i = 0; i < position.count; i++) {
        const [x, y, z] = at(uv.getX(i), uv.getY(i))
        position.setXYZ(i, x, y, z)
        if (material === upper) uv.setXY(i, x / 300 + 0.5, (y + 45) / 120)
      }
      geo.computeVertexNormals()
      shoe.add(new THREE.Mesh(geo, material))
    }

    for (const s of [-1, 1]) {
      panel(75, 14, upper, (u, v) => {
        const x = 300 * u
        const t = 1 - (1 - opening(x)) * (1 - Math.cos(v * Math.PI / 2))
        return leatherAt(x, s * t)
      })
      panel(75, 2, silver, (u, v) => {
        const x = 300 * u, { width, bottom } = section(x)
        return point(x, bottom - 7 * (1 - v), s * width * (0.97 + 0.03 * v))
      })
      const rim = (x: number) => leatherAt(x, s * opening(x))
      wire(shoe, Array.from({ length: 23 }, (_, i) => rim(12 + 80 * i / 22)), 3.4, lace)
      panel(28, 4, lining, (u, v) => {
        const [x, y, z] = rim(12 + u * 80)
        return [x, y - v * 43, z * (1 - v)]
      })
      for (const x of [28, 59, 165, 202, 238, 266]) {
        const { width, bottom } = section(x)
        const [a, b, c] = point(x, bottom - 7, s * width * 0.64)
        const blade = group(shoe, a, b, c)
        blade.rotation.y = s * (x > 230 ? 0.62 : -0.35)
        box(blade, 0, -2, 0, 22, 6, 11, rubber, 2)
        box(blade, 0, -8.5, 0, 17, 12, 5.5, silver, 1.6)
      }
    }
    panel(75, 5, rubber, (u, v) => {
      const x = u * 300, { bottom, width } = section(x)
      return point(x, bottom - 7, width * (2 * v - 1) * 0.97)
    })
    wire(shoe, [28, 60, 98, 132, 167, 207, 245].map(x => point(x, section(x).bottom - 7, 0)), 4, silver)
    // Lace the instep through six pairs of eyelets and carry both ends over the peg.
    const eye = (i: number, s: number): Point => {
      const [x, y, z] = leatherAt(102 + i * 17, s * 0.49)
      return [x, y + 2, z]
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const [x, y, z] = eye(i, s)
        cylinder(shoe, x, y, z, 3.7, 2.7, silver, 12)
        if (i === 5) continue
        const [a, b, c] = leatherAt(110.5 + i * 17, 0)
        wire(shoe, [eye(i, s), [a, b + (s > 0 ? 3 : 6), c], eye(i + 1, -s)], 2.1, lace)
      }
    }
    panel(9, 5, badge, (u, v) => {
      const [x, y, z] = leatherAt(90 + u * 35, (0.5 - v) * 1.22)
      return [x, y + 9, z]
    })
    shoe.updateMatrix()
    const ends = [-1, 1].map(s => new THREE.Vector3(...eye(0, s)).applyMatrix4(shoe.matrix).toArray() as Point)
    const px = side * 0.004
    wire(peg, [ends[0], [px - 0.014, -0.026, 0.113], [px - 0.012, 0.005, 0.119],
      [px, 0.014, 0.132], [px + 0.012, 0.005, 0.138], [px + 0.014, -0.026, 0.14], ends[1]], 0.0026, lace)
  }
}
