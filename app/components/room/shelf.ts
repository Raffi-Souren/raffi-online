import * as THREE from "three"
import { RESEARCH_PAPERS } from "@/data/research-papers"
import { box, cylinder, face, grain, group, paint, random, shadow, wire, wood } from "./kit"
import { paintPrint, shelfPrint } from "./loft-print"

const ink = "#171b20"
const brass = "#d3a05e"
const cream = "#f0dbac"
const jade = "#265c5c"
const halfPi = Math.PI / 2

function mushroom(parent: THREE.Group) {
  const lamp = group(parent, -0.38, 1.33, 0.08)
  shadow(lamp, 0, 0.001, 0, 0.352, 0.289)
  cylinder(lamp, 0, 0.014, 0, 0.116, 0.027, "#534132", 36, 0.111)
  const turned = (profile: number[][], material: THREE.Material) => {
    const shape = new THREE.LatheGeometry(
      profile.map(([x, y]) => new THREE.Vector2(x, y)),
      40,
    )
    lamp.add(new THREE.Mesh(shape, material))
  }
  turned(
    [
      [0.112, 0.027],
      [0.109, 0.041],
      [0.075, 0.062],
      [0.049, 0.09],
      [0.038, 0.127],
      [0.035, 0.242],
      [0.052, 0.278],
    ],
    new THREE.MeshStandardMaterial({ color: "#c58136", metalness: 0.47, roughness: 0.28 }),
  )
  turned(
    [
      [0.147, 0.286],
      [0.156, 0.292],
      [0.16, 0.307],
      [0.154, 0.346],
      [0.137, 0.383],
      [0.114, 0.411],
      [0.08, 0.432],
      [0.04, 0.442],
      [0, 0.445],
    ],
    new THREE.MeshStandardMaterial({ color: "#ffa835", emissive: "#fd630e", roughness: 0.24, side: THREE.DoubleSide }),
  )
  cylinder(lamp, 0, 0.284, 0, 0.148, 0.018, new THREE.MeshBasicMaterial({ color: "#ffefb6" }), 40)
  group(lamp, 0, 0.275, 0, "shelfBulb")
  wire(
    lamp,
    [
      [-0.054, 0.282, 0.114],
      [-0.053, 0.22, 0.114],
      [-0.054, 0.137, 0.113],
    ],
    0.0017,
    brass,
  )
  cylinder(lamp, -0.054, 0.13, 0.113, 0.008, 0.026, brass, 10, 0.004)
  wire(
    lamp,
    [
      [-0.094, 0.012, 0],
      [-0.133, 0.008, -0.074],
      [-0.106, 0.007, -0.282],
      [-0.08, -0.017, -0.35],
      [-0.069, -0.23, -0.351],
    ],
    0.003,
    ink,
  )
}

// Screen-printed scales and meters are kept on one sheet. The switches,
// deck doors, knobs and handle sit in front of it as separate hardware.
function radioPanel() {
  const map = paint(1220, 840, (c) => {
    c.fillStyle = "#101216"
    c.fillRect(0, 0, 1220, 840)
    c.fillStyle = "#62686e"
    c.fillRect(219, 26, 782, 148)
    c.fillStyle = "#0a1017"
    c.fillRect(225, 32, 770, 136)
    c.font = "bold 25px monospace"
    c.fillStyle = "#fff9e9"
    c.fillText("FM", 239, 75)
    c.fillText("AM", 239, 139)
    c.fillText("88    92    94    96    98    102    104    108", 295, 68, 664)
    c.fillText("530   600   700   800   1000   1200   1400   1600", 295, 145, 664)
    for (let i = 0; i <= 94; i++) c.fillRect(294 + i * 7.1, 80, 2, i % 5 ? 13 : 28)
    c.fillStyle = "#ff5e21"
    c.fillRect(613, 37, 5, 122)
    // Rounded single-storey lettering across the left edge of the panel.
    c.strokeStyle = "#fff"
    c.lineWidth = 16
    for (const x of [72, 264]) {
      c.beginPath()
      c.arc(x, 266, 30, 0, Math.PI * 2)
      c.moveTo(x + 30, 244)
      c.lineTo(x + 30, 304)
      c.stroke()
    }
    c.fillStyle = "#fff"
    c.fillRect(118, 238, 16, 66)
    c.fillRect(118, 216, 16, 15)
    c.beginPath()
    c.moveTo(150, 233)
    c.lineTo(150, 274)
    c.bezierCurveTo(150, 304, 186, 304, 186, 274)
    c.lineTo(186, 233)
    c.moveTo(186, 274)
    c.bezierCurveTo(186, 304, 222, 304, 222, 274)
    c.lineTo(222, 233)
    c.stroke()
    c.font = "bold 24px Arial"
    c.fillStyle = "#f0f1ef"
    c.fillText("BACKTRACK", 338, 253)
    c.fillText("RAF RADIO", 339, 291)
    for (const side of [0, 1]) {
      c.save()
      c.translate(866 + side * 214, 204)
      c.fillStyle = "#363836"
      c.fillRect(-103, -4, 206, 121)
      const light = c.createLinearGradient(0, 0, 0, 115)
      light.addColorStop(0, "#fff3c2")
      light.addColorStop(1, "#e8ad68")
      c.fillStyle = light
      c.fillRect(-97, 2, 194, 109)
      c.fillStyle = "#24211d"
      c.font = "bold 20px monospace"
      c.fillText("VU", -12, 85)
      c.translate(0, 121)
      for (let i = -8; i <= 8; i++) {
        c.save()
        c.rotate(i * 0.11)
        c.fillStyle = i > 4 ? "#e53920" : "#211d19"
        c.fillRect(-1.5, -106, 3, i % 2 ? 9 : 16)
        c.restore()
      }
      c.rotate(side ? 0.27 : -0.38)
      c.fillStyle = "#7c2717"
      c.fillRect(-2, -104, 4, 105)
      c.restore()
    }
    c.fillStyle = "#f7f6ed"
    c.font = "bold 25px Arial"
    c.fillText("COMPACT DISC", 61, 813)
    c.fillText("STEREO CASSETTE", 656, 813)
    c.fillStyle = "#e95c37"
    c.fillRect(25, 339, 1166, 6)
    grain(c, 7)
  })
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#b9c4d5", roughness: 0.48 })
}

function radioGrille() {
  const map = paint(512, 512, (c) => {
    const spun = c.createLinearGradient(67, 75, 432, 411)
    for (const [offset, color] of [[0, "#b9bfcb"], [0.29, "#ffffff"], [0.67, "#b3b8bf"], [1, "#eceeed"]] as const) {
      spun.addColorStop(offset, color)
    }
    c.fillStyle = spun
    c.fillRect(0, 0, 512, 512)
    const lip = c.createRadialGradient(256, 256, 138, 256, 256, 256)
    lip.addColorStop(0, "#252a3600")
    lip.addColorStop(0.84, "#252a361c")
    lip.addColorStop(1, "#22273496")
    c.fillStyle = lip
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = "#171b23"
    c.beginPath()
    for (let row = 0; row < 52; row++) {
      for (let col = 0; col < 48; col++) {
        const x = col * 11 + (row % 2) * 5.5
        c.moveTo(x + 3.4, row * 10)
        c.arc(x, row * 10, 3.4, 0, 2 * Math.PI)
      }
    }
    c.fill()
  })
  const finish = new THREE.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: 0.0006, emissiveMap: map, emissive: "#929ca9", metalness: 0.46, roughness: 0.37,
  })
  // A shallow pressed dome. Keep the grille perforations projected across
  // the face instead of pinching them at the centre of the speaker.
  const shape = new THREE.RingGeometry(0, 0.084, 56, 6)
  const p = shape.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.011 * (1 - (p.getX(i) ** 2 + p.getY(i) ** 2) / 0.084 ** 2))
  shape.computeVertexNormals()
  return new THREE.Mesh(shape, finish)
}

function boombox(parent: THREE.Group) {
  const radio = group(parent, 0.13, 1.33, 0.016, "radio")
  radio.rotation.y = -0.075
  shadow(radio, 0, 0.001, 0, 0.86, 0.37)
  const chrome = new THREE.MeshStandardMaterial({ color: "#edf2ff", roughness: 0.24, metalness: 0.39, emissive: "#575b68" })
  // Moulded satin ABS, a narrow gunmetal seam and a slightly brighter fascia.
  const shell = new THREE.MeshStandardMaterial({ color: "#13161b", emissive: "#090a0e", roughness: 0.39 })
  const graphite = new THREE.MeshStandardMaterial({ color: "#24282e", emissive: "#0c0e12", roughness: 0.36, metalness: 0.13 })
  const trim = new THREE.MeshStandardMaterial({ color: "#575e67", roughness: 0.31, metalness: 0.47 })
  const rubber = new THREE.MeshStandardMaterial({ color: "#0d0e11", roughness: 0.76 })
  box(radio, 0, 0.155, -0.017, 0.702, 0.27, 0.159, shell, 0.018)
  box(radio, 0, 0.155, 0.058, 0.701, 0.269, 0.01, trim, 0.005)
  box(radio, 0, 0.155, 0.085, 0.702, 0.27, 0.048, graphite, 0.011)
  box(radio, 0, 0.28, 0.108, 0.676, 0.0016, 0.0016, trim)

  const grille = radioGrille()
  const rim = new THREE.TorusGeometry(0.086, 0.0032, 9, 56)
  const disc = (part: THREE.Group, x: number, y: number, z: number, r: number, depth: number, finish: THREE.Material | string) => {
    cylinder(part, x, y, z, r, depth, finish, r > 0.04 ? 56 : 20).rotation.x = halfPi
  }
  for (const side of [-1, 1]) {
    box(radio, 0.242 * side, 0.011, 0, 0.14, 0.022, 0.145, ink, 0.005)
    // Handle pivots and ribbed rubber carry grip.
    box(radio, 0.206 * side, 0.337, -0.017, 0.023, 0.114, 0.044, graphite, 0.006)
    cylinder(radio, 0.206 * side, 0.292, -0.017, 0.025, 0.045, rubber).rotation.z = halfPi
    cylinder(radio, 0.23 * side, 0.292, -0.017, 0.014, 0.008, chrome).rotation.z = halfPi
    const driver = group(radio, side * 0.251, 0.133, 0.109)
    disc(driver, 0, 0, 0.003, 0.095, 0.012, rubber)
    disc(driver, 0, 0, 0.009, 0.092, 0.004, chrome)
    disc(driver, 0, 0, 0.012, 0.09, 0.004, ink)
    const edge = new THREE.Mesh(rim, chrome)
    edge.position.z = 0.014
    const dome = grille.clone()
    dome.position.z = 0.014
    driver.add(edge, dome)
    for (const x of [-0.071, 0.071]) for (const y of [-0.071, 0.071]) {
      disc(driver, x, y, 0.001, 0.005, 0.003, ink)
      disc(driver, x, y, 0.003, 0.003, 0.002, chrome)
    }
    box(driver, 0, 0.122, 0.003, 0.136, 0.038, 0.011, ink, 0.005)
    box(driver, 0, 0.122, 0.009, 0.129, 0.032, 0.008, chrome, 0.003)
    for (let i = -2; i <= 2; i++) box(driver, 0, 0.122 + i * 0.005, 0.014, 0.114, 0.0026, 0.002, ink)
  }
  box(radio, 0, 0.387, -0.017, 0.435, 0.029, 0.047, rubber, 0.009)
  for (let i = -28; i <= 28; i++) box(radio, i * 0.005, 0.388, -0.017, 0.0023, 0.032, 0.049, "#303135")
  cylinder(radio, 0.017, 0.295, -0.071, 0.0045, 0.61, chrome, 12).rotation.z = halfPi
  for (const x of [-0.285, 0.29]) box(radio, x, 0.293, -0.071, 0.014, 0.016, 0.024, ink)

  const panel = group(radio, 0, 0.17, 0.116)
  box(panel, 0, 0, -0.004, 0.31, 0.216, 0.014, rubber, 0.006)
  face(panel, 0, 0, 0.0034, 0.305, 0.21, radioPanel())
  for (const side of [-1, 1]) {
    for (const offset of [0.11, 0.138]) {
      const x = side * offset
      disc(panel, x, 0.08, 0.007, 0.013, 0.01, ink)
      disc(panel, x, 0.08, 0.015, 0.011, 0.015, chrome)
      box(panel, x, 0.085, 0.023, 0.0017, 0.007, 0.001, ink)
    }
    const y = 0.039 + side * 0.007
    box(panel, 0.006, y, 0.006, 0.049, 0.005, 0.004, "#595a61")
    box(panel, 0.006 + side * 0.009, y, 0.01, 0.012, 0.009, 0.009, side > 0 ? chrome : "#f04d2c")
  }

  // CD and cassette both sit behind dark raised bezels.
  const cd = group(panel, -0.076, -0.032, 0.009)
  box(cd, 0, 0, 0, 0.143, 0.112, 0.011, trim, 0.005)
  disc(cd, 0, 0, 0.006, 0.054, 0.006, ink)
  const polycarbonate = paint(256, 256, (c) => {
    const sheen = c.createConicGradient(0, 128, 128)
    const stops = ["#263845", "#83949b", "#575784", "#233137", "#232836", "#7a6259", "#929986", "#263845"]
    stops.forEach((color, i) => sheen.addColorStop(i / 7, color))
    c.fillStyle = sheen
    c.fillRect(0, 0, 256, 256)
    c.strokeStyle = "#aabebe"
    c.lineWidth = 4
    c.beginPath()
    c.arc(128, 128, 117, 0, 2 * Math.PI)
    c.stroke()
  })
  const record = new THREE.Mesh(new THREE.CircleGeometry(0.051, 48), new THREE.MeshBasicMaterial({ map: polycarbonate }))
  record.position.z = 0.0093
  cd.add(record)
  disc(cd, 0, 0, 0.01, 0.017, 0.004, rubber)
  disc(cd, 0, 0, 0.013, 0.006, 0.003, chrome)
  const deck = group(panel, 0.076, -0.032, 0.009)
  box(deck, 0, 0, 0, 0.143, 0.112, 0.011, trim, 0.005)
  box(deck, 0, 0, 0.006, 0.137, 0.104, 0.006, rubber, 0.003)
  box(deck, 0, 0, 0.009, 0.121, 0.073, 0.004, graphite, 0.003)
  const stock = paint(480, 288, (c) => {
    c.fillStyle = "#16191d"
    c.fillRect(0, 0, 480, 288)
    c.strokeStyle = "#98a2aa"
    c.lineWidth = 4
    c.strokeRect(5, 5, 470, 278)
    c.fillStyle = "#f5f4e9"
    c.font = "italic 900 46px Arial"
    c.fillText("BADCO", 26, 51)
    c.font = "bold 36px Arial"
    c.fillText("C60", 376, 49)
    c.fillStyle = "#f3552d"
    c.fillRect(18, 211, 444, 13)
    c.fillStyle = "#e8edf1"
    c.font = "bold 25px Arial"
    c.fillText("NORMAL POSITION", 27, 263)
    c.fillText("A", 427, 263)
  })
  face(deck, 0, 0, 0.0113, 0.12, 0.072, new THREE.MeshStandardMaterial({ map: stock, emissiveMap: stock, emissive: "#c6ccd4" }))
  box(deck, 0, 0.003, 0.012, 0.108, 0.034, 0.003, rubber)
  for (const s of [-1, 1]) {
    disc(deck, 0.031 * s, 0.003, 0.015, 0.013, 0.004, chrome)
    disc(deck, 0.031 * s, 0.003, 0.018, 0.006, 0.003, ink)
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3
      box(deck, 0.031 * s + 0.0055 * Math.cos(a), 0.003 + 0.0055 * Math.sin(a), 0.0196, 0.003, 0.002, 0.001, chrome).rotation.z = a
    }
  }
  const tint = paint(192, 128, (c) => {
    const reflection = c.createLinearGradient(6, 0, 187, 95)
    reflection.addColorStop(0, "#aec1cb5c")
    reflection.addColorStop(0.37, "#b9ccdb24")
    reflection.addColorStop(0.38, "#17253851")
    reflection.addColorStop(1, "#1725380b")
    c.fillStyle = reflection
    c.fillRect(0, 0, 192, 128)
  })
  const glass = new THREE.MeshBasicMaterial({ map: tint, transparent: true, depthWrite: false })
  for (const bay of [cd, deck]) face(bay, 0, 0, 0.021, 0.137, 0.105, glass)
  box(radio, 0, 0.044, 0.11, 0.269, 0.03, 0.009, rubber, 0.003)
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 0.026
    box(radio, x, 0.044, 0.122, 0.023, 0.022, 0.023, i === 0 ? "#b32d23" : graphite, 0.003)
  }
  const transport = paint(1040, 80, (c) => {
    c.fillStyle = "#f9f9f5"
    c.font = "bold 46px Arial"
    c.textAlign = "center"
    c.textBaseline = "middle"
    const symbols = ["●", "▶", "◀◀", "▶▶", "■", "Ⅱ", "◀◀", "▶▶", "▶", "■"]
    symbols.forEach((symbol, i) => {
      c.fillText(symbol, 52 + 104 * i, 41, 65)
    })
  })
  face(radio, 0, 0.044, 0.134, 0.26, 0.02, new THREE.MeshBasicMaterial({ map: transport, alphaTest: 0.36 }))

  const cassette = (x: number, y: number, z: number, name: string, color: string) => {
    const tape = group(radio, x, y, z)
    box(tape, 0, 0, 0, 0.133, 0.083, 0.017, ink, 0.005)
    const label = paint(256, 116, (c) => {
      c.fillStyle = cream
      c.fillRect(0, 0, 256, 116)
      c.fillStyle = ink
      c.font = "italic bold 32px Arial"
      c.fillText(name, 14, 36)
      c.fillStyle = color
      c.fillRect(0, 44, 256, 58)
    })
    face(tape, 0, 0.006, 0.009, 0.123, 0.056, new THREE.MeshStandardMaterial({ map: label }))
    box(tape, 0, -0.002, 0.01, 0.093, 0.024, 0.004, ink, 0.002)
    for (const side of [-1, 1]) {
      cylinder(tape, side * 0.031, -0.002, 0.013, 0.009, 0.003, cream, 12).rotation.x = halfPi
      cylinder(tape, side * 0.031, -0.002, 0.015, 0.005, 0.002, ink, 6).rotation.x = halfPi
    }
    return tape
  }
  cassette(-0.289, 0.009, 0.17, "CRATE", "#46a9b7").rotation.set(-halfPi, 0, 0.09)
  cassette(0.278, 0.009, 0.151, "CLICKWHEEL", "#d69337").rotation.set(-halfPi, 0, -0.08)
}

function bookcase(parent: THREE.Group) {
  const rand = random(893)
  const cloth = ["#af4831", cream, "#4c6267", "#714249", "#c3943f", ink, jade, "#924144"]
  // Five archive binders share one spine texture. Each references the
  // corresponding paper on the Lab shelf.
  const papers = RESEARCH_PAPERS.slice(0, 5)
  const spines = paint(560, 640, (c) => {
    papers.forEach(({ title }, i) => {
      c.save()
      c.translate(112 * i, 0)
      c.fillStyle = cloth[i]
      c.fillRect(3, 0, 106, 640)
      c.fillStyle = i === 1 || i === 4 ? ink : cream
      c.fillRect(14, 29, 84, 5)
      c.fillRect(14, 543, 84, 5)
      c.font = "bold 31px Arial"
      c.fillText("0" + (i + 1), 39, 602)
      c.translate(46, 59)
      c.rotate(halfPi)
      c.font = "bold 27px Georgia"
      c.fillText(title.split(":")[0], 0, 0, 456)
      c.restore()
    })
    grain(c, 18)
  })
  const files = group(parent, -0.378, 0.91, 0.021)
  shadow(files, 0, 0.001, 0, 0.491, 0.375)
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.056
    box(files, x, 0.16, 0, 0.054, 0.32, 0.266, cloth[i])
    box(files, x, 0.32, 0, 0.046, 0.002, 0.254, cream)
  }
  face(files, 0, 0.16, 0.134, 0.28, 0.32, new THREE.MeshStandardMaterial({ map: spines, alphaTest: 0.6 }))
  const books = (x: number, y: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const w = 0.024 + 0.031 * rand()
      const h = 0.2 + 0.117 * rand()
      const book = group(parent, x + w / 2, y, rand() * 0.06 - 0.005)
      if (i === count - 1) book.rotation.z = -0.2
      const color = cloth[Math.floor(rand() * cloth.length)]
      box(book, 0, h / 2, 0, w, h, 0.202, color)
      box(book, 0, h, -0.002, w - 0.006, 0.002, 0.19, cream)
      box(book, 0, h - 0.04, 0.102, w * 0.79, 0.004, 0.001, brass)
      box(book, 0, h - 0.048, 0.102, w * 0.79, 0.003, 0.001, brass)
      box(book, 0, 0.032, 0.102, w * 0.61, 0.018, 0.001, cream)
      x += w + 0.002
    }
  }
  books(-0.231, 0.91, 8)
  books(-0.131, 0.52, 14)

  // Soft covers, loose sheets and index tabs in the short bay.
  const pile = group(parent, -0.337, 0.52, 0.046)
  shadow(pile, 0, 0.001, 0, 0.537, 0.388)
  for (let i = 0; i < 6; i++) {
    const book = group(pile, rand() * 0.024, 0.017 + i * 0.034, 0)
    book.rotation.y = rand() * 0.2 - 0.1
    box(book, 0, 0, 0, 0.31, 0.034, 0.239, cloth[i])
    box(book, 0, 0, 0.002, 0.298, 0.024, 0.24, cream)
    if (i % 2) box(book, rand() * 0.24 - 0.12, 0.001, 0.12, 0.034, 0.001, 0.056, "#db6723")
  }
  for (let i = 0; i < 12; i++) {
    box(pile, 0, 0.206 + 0.002 * i, 0, 0.289, 0.002, 0.219, i % 3 ? "#f2ecdb" : "#cdc2a8").rotation.y = rand() * 0.27 - 0.135
  }
}

function postcard(parent: THREE.Group) {
  // A small two-colour mountain print in a brass frame.
  const print = paint(400, 280, (c) => {
    c.fillStyle = "#efa95a"
    c.fillRect(0, 0, 400, 280)
    c.fillStyle = "#c15535"
    c.beginPath()
    c.arc(274, 101, 67, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = "#204363"
    c.beginPath()
    c.moveTo(0, 165)
    for (const [x, y] of [
      [93, 109],
      [127, 76],
      [151, 66],
      [184, 82],
      [252, 145],
      [314, 102],
      [400, 158],
      [400, 280],
      [0, 280],
    ])
      c.lineTo(x, y)
    c.fill()
    c.fillStyle = cream
    c.beginPath()
    c.moveTo(93, 109)
    for (const [x, y] of [
      [127, 76],
      [151, 66],
      [184, 82],
      [206, 103],
      [163, 89],
      [156, 98],
      [144, 88],
    ])
      c.lineTo(x, y)
    c.fill()
    c.font = "bold 44px Georgia"
    c.textAlign = "center"
    c.fillText("ԱՐԱՐԱՏ", 200, 241)
    grain(c, 29)
  })
  const frame = group(parent, 0.351, 1.025, 0.08)
  frame.rotation.set(-0.11, -0.202, 0)
  box(frame, 0, 0, 0, 0.304, 0.23, 0.022, brass, 0.005)
  box(frame, 0, 0, 0.011, 0.285, 0.209, 0.003, cream)
  face(frame, 0, 0, 0.013, 0.254, 0.178, new THREE.MeshStandardMaterial({ map: print }))
  box(frame, 0, -0.049, -0.054, 0.037, 0.146, 0.009, ink).rotation.x = 0.69
}

export function buildShelf(parent: THREE.Group, requestFrame: () => void) {
  const casing = group(parent, 0, 0, 0, "books")
  const walnut = wood("#85472c")
  shadow(casing, 0, 0.001, 0, 1.69, 0.97, 0.9)
  for (const s of [-1, 1]) {
    for (const z of [-0.158, 0.158]) {
      cylinder(casing, s * 0.477, 0.088, z, 0.025, 0.176, walnut, 12, 0.04)
      cylinder(casing, s * 0.477, 0.021, z, 0.026, 0.042, brass, 12, 0.029)
    }
    box(casing, 0.551 * s, 0.745, 0, 0.036, 1.15, 0.471, walnut, 0.005)
  }
  box(casing, 0, 0.74, -0.221, 1.103, 1.12, 0.022, "#40251d")
  for (const y of [0.17, 0.52, 0.91, 1.33]) box(casing, 0, y - 0.018, 0, 1.16, 0.036, 0.48, walnut, 0.005)
  for (const side of [-1, 1]) {
    const door = group(casing, side * 0.267, 0.327, 0.206)
    box(door, 0, 0, 0, 0.524, 0.304, 0.017, "#502717")
    for (let i = 0; i < 20; i++) box(door, (i - 9.5) * 0.026, 0, 0.012, 0.022, 0.3, 0.014, walnut, 0.005)
    box(door, -side * 0.214, 0, 0.022, 0.016, 0.105, 0.019, brass, 0.004)
  }
  bookcase(casing)
  postcard(casing)
  const print = shelfPrint()
  if (print) {
    // Slip the instant print in front of the loose papers on the low shelf.
    const card = group(casing, -0.338, 0.658, 0.235)
    card.rotation.set(-0.053, 0.023, -0.018)
    const map = paint(352, 316, c => paintPrint(c, print, () => {
      map.needsUpdate = true
      requestFrame()
    }))
    box(card, 0, 0, 0, 0.3, 0.27, 0.003, "#e6d5b4")
    face(card, 0, 0, 0.002, 0.3, 0.27, new THREE.MeshStandardMaterial({ map, roughness: 0.55 }))
  }
  mushroom(parent)
  boombox(parent)
}
