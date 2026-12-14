import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { box, cylinder, face, grain, group, paint, random, wire } from "./kit"

const turn = Math.PI * 2

function backboard(hoop: THREE.Group, chrome: THREE.Material, requestFrame?: () => void) {
  const enamel = paint(1024, 676, (c) => {
    c.fillStyle = "#141c25"
    c.fillRect(0, 0, 1024, 676)
    c.textAlign = "center"
    c.font = "900 17px Arial, sans-serif"
    for (let row = 0; row < 36; row++) {
      for (let x = row % 2 ? 0 : 48; x < 1024; x += 96) {
        c.fillStyle = "#202f3b"
        c.fillRect(x, row * 20, 47, 19)
        c.fillStyle = "#101922"
        c.fillText("KITH", x + 23, row * 20 + 16)
      }
    }
    c.beginPath()
    c.roundRect(39, 34, 946, 608, 77)
    for (const [width, color] of [[29, "#ffe6bf"], [23, "#ff742c"]] as const) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    }
    grain(c, 9)
  })
  // Keep the supplied artwork, but use our own physical rim, hardware and net.
  // Tracing the edge of each crest excludes the photographed metalwork.
  new THREE.ImageLoader().load("/room/knicks.webp", (image) => {
    const c = enamel.image.getContext("2d")!
    c.save()
    c.translate(512, 288)
    c.scale(1.33, 1.33)
    c.translate(-639, -474)
    const crest = new Path2D(
      "M396 521 Q403 402 525 357 L534 331 H770 L756 359 Q805 372 839 400 " +
      "Q890 392 875 443 Q897 496 852 537 Q820 589 675 604 L669 617 H540 Q391 610 396 521Z",
    )
    c.clip(crest)
    c.drawImage(image, 394, 330, 492, 287, 394, 330, 492, 287)
    c.restore()
    c.drawImage(image, 891, 617, 68, 57, 848, 497, 94, 79)
    enamel.needsUpdate = true
    requestFrame?.()
  })
  for (const s of [-1, 1]) {
    box(hoop, s * 0.264, 2.26, 0.023, 0.068, 0.6, 0.046, "#3c4043")
    cylinder(hoop, s * 0.264, 2.551, 0.082, 0.014, 0.003, chrome, 20).rotation.x = Math.PI / 2
    cylinder(hoop, s * 0.264, 2.551, 0.086, 0.01, 0.006, chrome, 6).rotation.x = Math.PI / 2
  }
  box(hoop, 0, 2.26, 0.063, 1, 0.66, 0.033, "#131d2a", 0.007)
  face(hoop, 0, 2.26, 0.08, 0.99, 0.65, new THREE.MeshStandardMaterial({
    map: enamel, emissiveMap: enamel, emissive: "#9d9d9d", roughness: 0.42,
  }))
}

function chainNet(hoop: THREE.Group, orange: THREE.Material, chrome: THREE.Material) {
  const net = group(hoop, 0, 2.08, 0.39, "hoopNet")
  // All the links share one geometry and material and bake into one moving mesh.
  const oval = new THREE.TorusGeometry(0.008, 0.0019, 4, 10)
  const hook = new THREE.TorusGeometry(0.011, 0.0029, 5, 12)
  const up = new THREE.Vector3(0, 1, 0)
  const direction = new THREE.Vector3()
  const rows = [[0.227, 0.023], [0.182, 0.154], [0.132, 0.282], [0.128, 0.39]]
  for (let j = 0; j < 6; j++) {
    const angle = j * turn / 6
    const tie = new THREE.Mesh(hook, orange)
    tie.position.set(0.227 * Math.cos(angle), 2.065, 0.39 + 0.227 * Math.sin(angle))
    tie.rotation.y = -angle
    hoop.add(tie)
    for (const side of [-1, 1]) {
      let from = new THREE.Vector3(tie.position.x, -0.023, tie.position.z - 0.39)
      for (let k = 1; k < rows.length; k++) {
        const [r, drop] = rows[k]
        const a = angle + side * k * turn / 12
        const to = new THREE.Vector3(r * Math.cos(a), -drop, r * Math.sin(a))
        const length = direction.subVectors(to, from).length()
        direction.normalize()
        const count = Math.round(length / 0.029)
        for (let i = 0; i < count; i++) {
          const link = new THREE.Mesh(oval, chrome)
          link.position.lerpVectors(from, to, (i + 0.5) / count)
          link.quaternion.setFromUnitVectors(up, direction)
          link.rotateY(i * Math.PI / 2 - a)
          link.scale.y = (length / count + 0.003) / 0.016
          net.add(link)
        }
        from = to
      }
    }
  }
}

export function buildHoop(wall: THREE.Group, requestFrame?: () => void) {
  const hoop = group(wall, 0, 0, 0, "hoops")
  // A narrow window reflection keeps the chain readable without a cube camera.
  const chrome = new THREE.MeshMatcapMaterial({
    matcap: paint(128, 128, (c) => {
      const metal = c.createLinearGradient(45, 0, 70, 128)
      metal.addColorStop(0, "#687687")
      metal.addColorStop(0.28, "#f2f8ff")
      metal.addColorStop(0.45, "#a2afbe")
      metal.addColorStop(0.52, "#4a4650")
      metal.addColorStop(0.59, "#fffcee")
      metal.addColorStop(0.81, "#897363")
      metal.addColorStop(1, "#dbe0e4")
      c.fillStyle = metal
      c.fillRect(0, 0, 128, 128)
      c.fillStyle = "#ffffffbb"
      c.fillRect(18, 9, 13, 70)
      c.fillRect(36, 9, 5, 70)
    }),
  })
  backboard(hoop, chrome, requestFrame)
  const orange = new THREE.MeshStandardMaterial({
    color: "#ff641f", emissive: "#83300a", metalness: 0.21, roughness: 0.2,
  })
  box(hoop, 0, 2.03, 0.09, 0.154, 0.121, 0.019, orange, 0.005)
  box(hoop, 0, 2.074, 0.136, 0.108, 0.016, 0.086, orange, 0.004)
  for (const [x, y] of [[-0.046, 2.04], [0.046, 2.04], [0, 1.991]]) {
    cylinder(hoop, x, y, 0.103, 0.011, 0.009, chrome, 6).rotation.x = Math.PI / 2
  }
  for (const s of [-1, 1]) {
    wire(hoop, [[s * 0.041, 1.988, 0.1], [s * 0.081, 2.032, 0.146], [s * 0.13, 2.08, 0.204]], 0.007, orange)
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.227, 0.011, 10, 64), orange)
  ring.rotation.x = Math.PI / 2
  ring.position.set(0, 2.08, 0.39)
  hoop.add(ring)
  chainNet(hoop, orange, chrome)
}

export function buildBall(): THREE.Group {
  const ball = new THREE.Group()
  const map = paint(1024, 512, (c) => {
    const rand = random(479)
    c.fillStyle = "#9d3d17"
    c.fillRect(0, 0, 1024, 512)
    // Stagger the raised leather grains and vary their wear across panels.
    for (let j = 0; j < 128; j++) {
      c.fillStyle = ["#df6621", "#dc5d1b", "#e26d25"][j % 3]
      c.beginPath()
      for (let k = 0; k < 256; k++) {
        const x = 1 + k * 4 + (j % 2) * 2
        c.moveTo(x + 2, j * 4 + 2)
        c.arc(x, j * 4 + 2, 1.64 + rand() * 0.42, 0, turn)
      }
      c.fill()
    }
    c.fillStyle = "#321810"
    c.textAlign = "center"
    c.font = "italic 900 35px Georgia, serif"
    c.fillText("RAF", 293, 172, 58)
    c.font = "bold 11px Arial"
    c.fillText("BROOKLYN", 293, 186, 56)
    c.fillText("SIZE 7", 286, 329)
    c.beginPath()
    c.arc(286, 304, 5, 0, turn)
    c.fill()
    grain(c, 33)
  })
  const leather = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.00042, roughness: 0.79 })
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.116, 64, 40), leather))

  // Two great circles and two bowed channels separate the eight panels.
  const radius = 0.1151
  const channels = [
    new THREE.TorusGeometry(radius, 0.00195, 6, 72).rotateX(Math.PI / 2),
    new THREE.TorusGeometry(radius, 0.00195, 6, 72).rotateY(Math.PI / 2),
  ]
  const curves = [-1, 1].map((side) => {
    const points = Array.from({ length: 48 }, (_, j) => {
      const a = j * turn / 48
      const x = side * (0.53 - 0.185 * Math.cos(2 * a))
      const r = Math.sqrt(1 - x * x)
      return new THREE.Vector3(x, r * Math.sin(a), r * Math.cos(a)).multiplyScalar(radius)
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 80, 0.00195, 6, true)
  })
  const seams = mergeGeometries([...channels, ...curves])
  ball.add(new THREE.Mesh(seams, new THREE.MeshStandardMaterial({ color: "#211715", roughness: 0.91 })))
  return ball
}
