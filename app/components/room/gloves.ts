import * as THREE from "three"
import { cylinder, grain, group, paint, wire, type Point } from "./kit"

const half = Math.PI / 2

// Each section gives the drop, lateral offset, depth, half-width and
// half-thickness in millimetres, working down from the open end of the cuff.
type Section = [number, number, number, number, number]

function glovePanel(sections: Section[], side: number, cuff = false) {
  const mesh = new THREE.BufferGeometry()
  const points: number[] = [], uv: number[] = [], indices: number[] = []
  const steps = 28
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** (cuff ? 0.78 : 0.91)
  const first = sections[0][0], last = sections[sections.length - 1][0]
  sections.forEach(([drop, x, z, w, d], i) => {
    for (let j = 0; j <= steps; j++) {
      const angle = (j / steps - 0.5) * Math.PI * 2
      const u = round(Math.sin(angle)), v = round(Math.cos(angle))
      // Soft gathering on the side panels where the pad meets the cuff.
      const fold = cuff ? 0 : 1.9 * Math.sin(angle * 11 + drop / 36) * u ** 2 * Math.exp(-(((drop - 147) / 44) ** 2))
      points.push((side * x + u * (w + fold)) / 1000, -drop / 1000, (z + v * d) / 1000)
      uv.push(j / steps, 1 - (cuff ? drop / 115 : (drop - first) / (last - first)))
      if (!i || !j) continue
      const a = i * (steps + 1) + j - 1, b = a - steps - 1
      indices.push(b, a, b + 1, b + 1, a, a + 1)
    }
  })
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(points, 3))
  mesh.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  // The UVs split at the palm. Keep its highlight continuous across that join.
  const normals = mesh.attributes.normal
  const normal = new THREE.Vector3(), other = new THREE.Vector3()
  for (let start = 0; start < normals.count; start += steps + 1) {
    const end = start + steps
    normal.fromBufferAttribute(normals, start).add(other.fromBufferAttribute(normals, end)).normalize()
    normals.setXYZ(start, normal.x, normal.y, normal.z)
    normals.setXYZ(end, normal.x, normal.y, normal.z)
  }
  return mesh
}

export function boxingGloves(wall: THREE.Group) {
  const peg = group(wall, -0.2885, 2.522, 0.129)
  const brass = new THREE.MeshStandardMaterial({ color: "#b99055", roughness: 0.33, metalness: 0.62 })
  cylinder(peg, 0, 0, -0.123, 0.033, 0.012, brass).rotation.x = half
  cylinder(peg, 0, 0, -0.041, 0.014, 0.177, "#b39772", 14).rotation.x = half
  cylinder(peg, 0, 0, 0.048, 0.021, 0.012, brass).rotation.x = half
  const hide = paint(192, 192, c => {
    c.fillStyle = "#26262a"
    c.fillRect(0, 0, 192, 192)
    grain(c, 34)
  })
  const leather = new THREE.MeshStandardMaterial({
    map: hide, bumpMap: hide, bumpScale: 0.0006, roughness: 0.31, emissive: "#0c0c10",
  })
  const binding = paint(768, 192, c => {
    c.fillStyle = "#1a191e"
    c.fillRect(0, 0, 768, 192)
    c.fillStyle = "#0b0a0e"
    c.fillRect(0, 0, 28, 192)
    c.fillRect(740, 0, 28, 192)
    c.strokeStyle = "#b6a38b"
    c.setLineDash([5, 4])
    c.lineWidth = 1.6
    for (const y of [15, 24, 168, 177]) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(768, y)
      c.stroke()
    }
    // Sewn cotton weight label, curved around the outside of the wrist.
    c.fillStyle = "#e6d9b7"
    c.fillRect(318, 56, 132, 80)
    c.strokeStyle = "#655334"
    c.strokeRect(321, 59, 126, 74)
    c.fillStyle = "#302b2a"
    c.fillRect(326, 66, 116, 37)
    c.fillStyle = "#fff0cb"
    c.textAlign = "center"
    c.font = "900 26px Georgia"
    c.fillText("BROOKLYN", 384, 94, 108)
    c.fillStyle = "#872f24"
    c.font = "bold 19px Georgia"
    c.fillText("★ 16 OZ ★", 384, 125)
    grain(c, 28)
  })
  const cuff = new THREE.MeshStandardMaterial({
    map: binding, emissiveMap: binding, emissive: "#86817a", roughness: 0.39, bumpMap: hide, bumpScale: 0.00045,
  })
  const cord = "#dbc8a1", piping = "#383336"
  for (const side of [-1, 1]) {
    const left = side < 0
    const glove = group(peg, side * 0.088, left ? -0.161 : -0.267, left ? 0.022 : -0.012)
    glove.rotation.set(left ? -0.045 : 0.028, left ? 0.58 : -2.58, side * (left ? 0.152 : 0.108), "ZXY")
    // The first glove shows the back of the knuckles, the other its palm.
    glove.add(new THREE.Mesh(glovePanel([
      [38, 0, 0, 59, 44], [5, 0, 0, 60, 45], [0, 0, 0, 65, 51],
      [1, 0, 0, 72, 56], [6, 0, 0, 75, 59], [10, 0, 0, 73, 57],
      [21, 0, 0, 74, 57], [74, 0, 0, 70, 54], [98, 0, 0, 72, 56],
      [105, 0, 0, 71, 55], [109, 0, 0, 74, 58], [115, 0, 0, 70, 53],
    ], side, true), cuff))
    cylinder(glove, 0, -0.037, 0, 0.065, 0.004, "#09090a").scale.z = 0.79
    // Broaden the pad across the fist, then roll the fingers back into
    // the palm. The final rows tuck behind the raised seam of the grip.
    glove.add(new THREE.Mesh(glovePanel([
      [109, 0, 0, 67, 52], [116, 0, 0, 66, 51], [126, 0, 2, 72, 55],
      [146, -3, 7, 76, 56], [177, -8, 13, 80, 57], [206, -11, 18, 85, 57],
      [229, -11, 19, 89, 61], [246, -9, 20, 92, 64], [263, -8, 11, 95, 77],
      [288, -7, 4, 96, 84], [309, -7, 0, 93, 82], [330, -7, -5, 87, 74],
      [349, -6, -11, 75, 60], [362, -6, -15, 59, 40], [370, -6, -16, 37, 23],
      [374, -5, -17, 0, 0],
    ], side), leather))
    glove.add(new THREE.Mesh(glovePanel([
      [131, 55, -9, 0, 0], [147, 63, -12, 19, 28], [171, 76, -17, 30, 36],
      [197, 85, -23, 36, 43], [216, 87, -30, 37, 43], [237, 80, -39, 37, 42],
      [253, 68, -48, 33, 37], [266, 57, -55, 23, 28], [272, 51, -55, 0, 0],
    ], side), leather))
    wire(glove, [
      [0.065 * side, -0.145, -0.041], [0.087 * side, -0.189, -0.064],
      [0.084 * side, -0.225, -0.078], [0.068 * side, -0.252, -0.084],
      [0.051 * side, -0.269, -0.072],
    ], 0.002, piping)
    wire(glove, [
      [-0.091 * side, -0.212, -0.002], [-0.083 * side, -0.237, -0.021],
      [-0.044 * side, -0.25, -0.047], [0, -0.251, -0.052], [0.054 * side, -0.254, -0.049],
    ], 0.0026, piping)

    // Thread both rows of eyelets, then carry the ties up over the peg.
    const eye = (s: number, i: number): Point => [s * 0.021, -0.019 - i * 0.023, -0.057 + i * 0.00055]
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 5; i++) {
        const [x, y, z] = eye(s, i)
        cylinder(glove, x, y, z, 0.0053, 0.0034, brass, 10).rotation.x = half
        if (i < 5) wire(glove, [[x,y,z], [0,y - 0.011,-0.063 + s * 0.002], eye(-s, i + 1)], 0.0024, cord)
      }
      const tie = new THREE.Vector3(...eye(s, 0)).applyEuler(glove.rotation).add(glove.position)
      const z = side * 0.015 + s * 0.004
      wire(peg, [
        [tie.x, tie.y, tie.z], [tie.x + s * 0.002, tie.y + 0.027, tie.z - (left ? 0.009 : -0.01)],
        [side * 0.016, -0.002, z], [0, 0.017, z], [-side * 0.016, 0.001, z],
        [-side * 0.014, -0.025, z + 0.006],
      ], 0.0027, cord)
    }
  }
  wire(peg, [[-0.022,-0.018,0.018],[0,-0.021,0.024],[0.021,-0.02,0.009],[0,-0.026,-0.019],[-0.023,-0.018,0.018]], 0.004, cord)
}
