import * as THREE from "three"
import { SPINDLE_X, START_STOP } from "@/lib/room-engine"
import { box, cylinder, face, group, paint, random, shadow, wire, wood } from "./kit"
import { signature, slipmat, technics } from "./slipmat"

const rubber = "#19181c"
const ink = "#2c2b31"
const cream = "#f3e7cb"
const gold = "#edb649"
const jade = "#28524c"
const oxblood = "#8f3431"
const swatches = [
  cream,
  "#a06a4e",
  "#67686b",
  "#b9b098",
  ink,
  "#cebda5",
  "#bb5438",
  "#25232a",
  "#e8d5a8",
  "#374658",
  "#957059",
  "#1e1c20",
]

function print(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  return new THREE.MeshStandardMaterial({ map: paint(width, height, draw), roughness: 0.61 })
}

// Top plate in millimetres, with the pitch scale and legends registered to
// the moving hardware. The two tables share the same enamel, trim and felt.
function topPlate() {
  const map = paint(1374, 1074, c => {
    c.scale(3, 3)
    c.translate(229, 179)
    c.fillStyle = "#153e30"
    c.fillRect(-229, -179, 458, 358)

    c.fillStyle = "#f6f4d9"
    technics(c, 70, 153, 64, 9.8)
    c.font = "bold 4px Arial"
    c.fillText("DIRECT DRIVE TURNTABLE SYSTEM  SL-1200M7ALD", 70, 169, 80)
    c.fillStyle = "#10271e"
    c.fillRect(156, 152, 57, 18)
    c.strokeStyle = c.fillStyle = "#f3c87e"
    signature(c, 161, 152, 47, 12)
    c.fillRect(157, 164, 55, 5)
    c.fillStyle = "#231e18"
    c.font = "bold 3.6px Arial"
    c.fillText("SPECIAL EDITION    •    33⅓ / 45", 159, 168, 51)

    c.fillStyle = "#12251f"
    c.fillRect(182, 9, 24, 130)
    c.strokeStyle = "#869c8d"
    c.lineWidth = .45
    c.strokeRect(182, 9, 24, 130)
    c.fillStyle = "#f8f7e4"
    c.textAlign = "right"
    c.font = "bold 4.5px Arial"
    for (let i = -8; i <= 8; i++) {
      const y = 74 + i * 6.9
      c.fillRect(181, y, i % 2 ? -2 : -4, .65)
      if (!(i % 2)) c.fillText(String(Math.abs(i)), 175, y + 1.5)
    }
    c.fillText("+", 175, 12)
    c.fillText("−", 175, 142)
    c.textAlign = "center"
    c.fillText("PITCH ADJ.", 194, 146)
    c.fillText("RESET", 161, 126)
    c.fillText("×2", 194, -14)
    c.fillText("45 rpm", -196, -118)
    c.fillText("ON    OFF", -209, 125)
    c.textAlign = "left"
    c.font = "4px Arial"
    const strobeMarks = ["+6.4%", "+3.3%", "0.0%", "−3.3%"]
    strobeMarks.forEach((mark, i) => c.fillText(mark, -194, 109 + i * 5))
  })
  return new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: "#a1b5a8", roughness: .38, metalness: .16,
  })
}

function strobeRim() {
  // Four courses of turned metal on the sloping platter wall. Shade each
  // stud into the map to keep the rotor light, even while scrubbing.
  const map = paint(2048, 64, c => {
    c.fillStyle = "#171819"
    c.fillRect(0, 0, 2048, 64)
    const rows = [[8, 6, 128], [22, 6, 128], [39, 10, 96], [55, 5, 128]]
    for (const [y, r, count] of rows) {
      const shine = c.createLinearGradient(0, y - r, 0, y + r)
      shine.addColorStop(0, "#85868b")
      shine.addColorStop(.3, "#ffffff")
      shine.addColorStop(.6, "#e5e5db")
      shine.addColorStop(1, "#747878")
      c.fillStyle = shine
      for (let i = 0; i < count; i++) {
        c.beginPath()
        c.arc((i + .5) * 2048 / count, y, r, 0, Math.PI * 2)
        c.fill()
      }
    }
  })
  return new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: "#9d9c96", metalness: .27, roughness: .32,
  })
}

function decks(booth: THREE.Group) {
  const metal = new THREE.MeshStandardMaterial({ color: "#c4c8c8", roughness: .4, metalness: .32 })
  const chrome = new THREE.MeshStandardMaterial({ color: "#f3f5ff", roughness: .21, metalness: .42 })
  const brass = new THREE.MeshStandardMaterial({
    color: "#ffcf76", emissive: "#77501d", roughness: .23, metalness: .59,
  })
  const greenBody = new THREE.MeshStandardMaterial({ color: "#12372b", roughness: .35, metalness: .17, emissive: "#072117" })
  const plate = topPlate(), mat = slipmat(), strobe = strobeRim()
  const red = new THREE.MeshBasicMaterial({ color: "#ff4c26" })
  const amber = new THREE.MeshBasicMaterial({ color: "#ffc250" })
  const green = new THREE.MeshBasicMaterial({ color: "#9ee98c" })
  const setup = group(booth, 0, .91, .105, "decks")

  // The knurled counterweight, gimbal bridge and S arm park to the right
  // of the platter, leaving the whole slipmat free for either hand.
  function tonearm(deck: THREE.Group) {
    const bearing = group(deck, .156, .095, -.092)
    cylinder(bearing, 0, .003, 0, .059, .006, "#090a0a", 40)
    cylinder(bearing, 0, .008, 0, .053, .007, ink, 36, .051)
    cylinder(bearing, 0, .014, 0, .045, .011, "#111112", 36)
    cylinder(bearing, 0, .021, 0, .037, .009, brass, 32)
    cylinder(bearing, 0, .027, 0, .023, .006, ink, 24)
    cylinder(bearing, 0, .034, 0, .018, .012, brass)
    const arm = group(bearing, 0, .05, 0, "tonearm")
    arm.userData.joint = true
    const pivot = group(arm)
    pivot.rotation.y = -.09
    cylinder(pivot, 0, 0, -.02, .007, .071, rubber, 16).rotation.x = Math.PI / 2
    for (const [z, len, radius, finish] of [
      [-.065, .019, .016, brass],
      [-.054, .004, .0163, "#312517"],
      [-.049, .007, .0155, rubber],
      [-.044, .003, .015, brass],
    ] as const) cylinder(pivot, 0, 0, z, radius, len, finish).rotation.x = Math.PI / 2
    const bridge = group(pivot)
    bridge.rotation.y = -.61
    box(bridge, 0, .011, 0, .059, .014, .014, brass, .002)
    cylinder(bridge, 0, .019, 0, .005, .0025, chrome, 12)
    box(bridge, 0, .0205, 0, .006, .001, .001, rubber)
    for (const side of [-1, 1]) {
      box(bridge, side * .024, -.005, 0, .009, .028, .013, brass)
      cylinder(bridge, side * .03, 0, 0, .006, .004, ink, 12).rotation.z = Math.PI / 2
      cylinder(bridge, side * .032, 0, 0, .003, .002, chrome, 10).rotation.z = Math.PI / 2
    }
    cylinder(bearing, .034, .026, .006, .012, .029, rubber)
    cylinder(bearing, .034, .042, .006, .011, .005, ink, 20)
    box(bearing, .03, .045, .006, .007, .001, .0014, cream)
    wire(bearing, [[.015, .025, .028], [.028, .034, .046], [.032, .037, .059]], .0023, rubber)
    // Keep the tube and headshell on the same gimbal as the counterweight.
    const tube = group(arm, -.156, -.145, .092)
    wire(tube, [
      [.156, .145, -.092], [.150, .145, -.043], [.151, .145, -.008],
      [.16, .145, .045], [.159, .145, .063], [.151, .144, .082], [.135, .143, .104],
    ], .0048, brass)
    // The keeper and lift under the tube.
    cylinder(deck, .151, .116, -.032, .0065, .042, rubber, 12)
    box(deck, .151, .139, -.032, .016, .007, .008, ink)
    box(deck, .158, .145, -.032, .003, .014, .008, rubber)
    cylinder(deck, .151, .145, -.049, .006, .015, rubber, 12).rotation.x = Math.PI / 2

    const shell = group(tube, .135, .143, .104)
    shell.rotation.y = -.59
    cylinder(shell, 0, 0, 0, .006, .011, brass, 16).rotation.x = Math.PI / 2
    cylinder(shell, 0, 0, .006, .0063, .003, chrome, 16).rotation.x = Math.PI / 2
    box(shell, 0, 0, .027, .014, .009, .04, "#111213", .001)
    box(shell, 0, -.008, .035, .012, .009, .018, ink)
    box(shell, 0, -.014, .04, .01, .004, .007, "#9d3331")
    box(shell, 0, 0, .047, .013, .003, .001, brass)
    for (const z of [.016, .026]) cylinder(shell, 0, .005, z, .0018, .0015, metal, 8)
    wire(shell, [[.005, .002, .016], [.014, .009, .017], [.024, .014, .017]], .0016, rubber)
  }

  function turntable(x: number) {
    const deck = group(setup, x)
    shadow(deck, 0, .001, 0, .67, .51)
    for (const sx of [-.18, .18])
      for (const sz of [-.14, .14]) {
        cylinder(deck, sx, .016, sz, .03, .032, rubber, 20, .033)
        cylinder(deck, sx, .024, sz, .034, .005, ink, 20)
      }
    box(deck, 0, .05, 0, .458, .048, .358, rubber, .008)
    box(deck, 0, .078, 0, .466, .033, .368, greenBody, .005)
    face(deck, 0, .095, 0, .458, .358, plate).rotation.x = -Math.PI / 2

    cylinder(deck, -.05, .097, 0, .172, .004, "#090a0a", 80)
    cylinder(deck, -.05, .1, 0, .169, .002, chrome, 80)
    const disc = group(deck, SPINDLE_X, .121, 0, "platter")
    const studs = new THREE.Mesh(new THREE.CylinderGeometry(.155, .169, .017, 80, 1, true), strobe)
    studs.position.y = -.0115
    disc.add(studs)
    cylinder(deck, -.05, .118, 0, .155, .002, chrome, 80)
    cylinder(deck, -.05, .1195, 0, .154, .002, "#101012", 80)
    cylinder(disc, 0, 0, 0, .151, .003, "#101012", 80)
    const felt = new THREE.Mesh(new THREE.CircleGeometry(.151, 80), mat)
    felt.rotation.x = -Math.PI / 2
    felt.position.y = .0017
    disc.add(felt)
    cylinder(deck, -.05, .125, 0, .0034, .009, chrome, 12, .0026)
    tonearm(deck)

    // Recessed 45 adaptor, power and strobe lamp.
    cylinder(deck, -.196, .096, -.145, .0215, .002, rubber)
    cylinder(deck, -.196, .1, -.145, .02, .007, brass, 32, .018)
    cylinder(deck, -.196, .104, -.145, .004, .0013, rubber, 16)
    cylinder(deck, -.209, .098, .107, .015, .005, rubber)
    cylinder(deck, -.209, .108, .107, .014, .016, brass)
    cylinder(deck, -.209, .117, .107, .013, .003, ink)
    cylinder(deck, -.209, .119, .107, .01, .002, rubber)
    box(deck, -.209, .1205, .099, .0015, .001, .006, cream)
    box(deck, -.195, .106, .104, .004, .009, .011, red)

    const { x: startX, z, width, depth } = START_STOP
    box(deck, startX, .096, z, width + .004, .003, depth + .004, "#081310", .002)
    const cap = group(deck, startX, .1, z, "startStop")
    cap.userData.joint = true
    box(cap, 0, 0, 0, width, .006, depth, brass, .001)
    face(cap, 0, .0031, 0, width - .002, depth - .002, startStop).rotation.x = -Math.PI / 2
    for (const [speed, number] of [[-.161, 33], [-.135, 45]] as const) {
      box(deck, speed, .097, .167, .026, .004, .011, rubber)
      box(deck, speed, .1, .167, .023, .004, .008, brass)
      face(deck, speed, .1021, .167, .023, .008, speeds[number]).rotation.x = -Math.PI / 2
    }
    const marker = group(deck, -.155, .1032, .167, "speedMarker")
    marker.userData.joint = true
    box(marker, 0, 0, 0, .006, .0008, .0018, red)

    // Pitch rail, brass knurled slider, zero detent and cue light.
    box(deck, .194, .096, .074, .005, .002, .119, "#080908")
    box(deck, .194, .098, -.006, .022, .005, .007, brass)
    box(deck, .194, .102, .074, .02, .011, .02, brass, .002)
    for (const z of [.068, .074, .08]) box(deck, .194, .108, z, .02, .001, .0015, "#483219")
    box(deck, .179, .096, .074, .007, .001, .0018, red)
    cylinder(deck, .161, .097, .112, .009, .003, rubber, 16)
    cylinder(deck, .161, .101, .112, .0075, .005, brass, 16)
    cylinder(deck, .034, .106, .162, .006, .022, brass, 16)
    cylinder(deck, .034, .118, .162, .004, .003, amber, 12)
  }
  const startStop = print(320, 248, c => {
    const finish = c.createLinearGradient(0, 0, 320, 248)
    finish.addColorStop(0, "#e9ae46")
    finish.addColorStop(.52, "#ffda83")
    finish.addColorStop(1, "#daa23e")
    c.fillStyle = finish
    c.fillRect(0, 0, 320, 248)
    c.fillStyle = "#21180b"
    c.font = "bold 29px Arial"
    c.textAlign = "center"
    c.textBaseline = "middle"
    c.fillText("START • STOP", 160, 124)
  })
  startStop.emissiveMap = startStop.map
  startStop.emissive.setScalar(.36)
  const speedLegend = (rpm: number) => print(230, 80, c => {
    c.fillStyle = "#efc46c"
    c.fillRect(0, 0, 230, 80)
    c.fillStyle = "#241d18"
    c.font = "bold 42px Arial"
    c.fillText(String(rpm), 18, 57)
    c.fillRect(145, 31, 60, 18)
  })
  const speeds = { 33: speedLegend(33), 45: speedLegend(45) }
  turntable(-.392)
  turntable(.392)

  const mixer = group(setup, 0, 0.103, 0)
  shadow(mixer, 0, -0.102, 0, 0.41, 0.57)
  box(mixer, 0, -0.052, 0, 0.289, 0.097, 0.433, rubber, 0.01)
  box(mixer, 0, -0.004, 0, 0.288, 0.008, 0.427, ink)
  for (const side of [-1, 1]) box(mixer, side * 0.145, -0.039, 0, 0.009, 0.084, 0.422, "#723e32")
  for (let n = 0; n < 4; n++) {
    const x = (n - 1.5) * 0.066
    box(mixer, x, 0.001, 0, 0.061, 0.002, 0.39, "#3d3f42")
    for (let row = 0; row < 5; row++) {
      const z = -0.172 + 0.042 * row
      cylinder(mixer, x, 0.005, z, 0.017, 0.006, row === 0 ? gold : "#939598", 12)
      cylinder(mixer, x, 0.017, z, 0.014, 0.024, rubber, 12, 0.011)
      box(mixer, x, 0.03, z - 0.005, 0.002, 0.002, 0.01, cream)
    }
    box(mixer, x, 0.004, 0.083, 0.008, 0.002, 0.102, rubber)
    box(mixer, x, 0.012, 0.081 + Math.sin(n * 3.6) * 0.034, 0.035, 0.019, 0.016, metal)
    for (let i = 0; i < 9; i++) {
      box(mixer, x + 0.023, 0.005, 0.124 - i * 0.011, 0.007, 0.004, 0.008, i > 8 - n ? ink : i < 5 ? green : i < 8 ? amber : red)
    }
    box(mixer, x, 0.007, 0.151, 0.029, 0.008, 0.014, n === 1 ? amber : "#92897f")
  }
  const scale = print(960, 160, c => {
    c.fillStyle = "#121418"
    c.fillRect(0, 0, 960, 160)
    c.fillStyle = cream
    c.font = "900 60px Arial"
    c.fillText("VOL", 10, 103)
    c.fillText("−", 145, 103)
    c.fillText("+", 811, 103)
    for (let i = -5; i <= 5; i++) c.fillRect(477 + i * 51, 16, 6, i % 5 ? 15 : 28)
    c.fillStyle = gold
    for (let i = 1; i <= 3; i++) c.fillRect(850 + i * 21, 112 - i * 22, 15, i * 22)
  })
  scale.emissiveMap = scale.map
  scale.emissive.setScalar(.35)
  face(mixer, 0, .003, .187, .267, .0445, scale).rotation.x = -Math.PI / 2
  box(mixer, 0, .005, .187, .16, .006, .012, "#060709")
  const fader = group(mixer, 0, .017, .187, "volumeFader")
  fader.userData.joint = true
  box(fader, 0, 0, 0, .03, .02, .041, gold, .003)
  box(fader, 0, .0105, 0, .004, .001, .037, ink)
  for (const side of [-1, 1]) {
    wire(
      setup,
      [
        [0.044 * side, 0.079, -0.2],
        [0.16 * side, 0.025, -0.3],
        [0.41 * side, 0.012, -0.268],
        [0.44 * side, 0.067, -0.18],
      ],
      0.004,
      side > 0 ? oxblood : rubber,
    )
    wire(
      setup,
      [
        [0.1 * side, 0.039, -0.2],
        [0.35 * side, 0.008, -0.372],
        [0.645 * side, 0.007, -0.4],
        [0.855 * side, 0.197, -0.384],
      ],
      0.006,
      ink,
    )
  }

  // L52 Classic pair. The tweeters face out, with the port and level control
  // on the inside. Cut through the baffle so the cones sit back in the box.
  const cushion = new THREE.MeshStandardMaterial({ color: rubber })
  const veneer = wood("#925633")
  const graphite = new THREE.MeshStandardMaterial({ color: "#2c2b2b", roughness: 0.48, metalness: 0.14 })
  const surround = new THREE.MeshStandardMaterial({ color: "#171619", roughness: 0.57 })
  const screwHead = new THREE.MeshStandardMaterial({ color: "#111114", roughness: 0.39, metalness: 0.29 })
  const titanium = new THREE.MeshStandardMaterial({ color: "#cfcdca", roughness: 0.24, metalness: 0.58 })
  const pulp = paint(256, 256, (c) => {
    const rand = random(520)
    const pixels = c.createImageData(256, 256)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = 255 - rand() ** 3 * 68
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
      pixels.data[i + 3] = 255
    }
    c.putImageData(pixels, 0, 0)
  })
  pulp.wrapS = THREE.RepeatWrapping
  pulp.repeat.x = 2
  const charcoal = new THREE.MeshStandardMaterial({
    color: "#3d3c3c", map: pulp, bumpMap: pulp, bumpScale: 0.00042, roughness: 0.87,
  })
  const paper = new THREE.MeshStandardMaterial({
    color: "#fff1ce", map: pulp, bumpMap: pulp, bumpScale: 0.00032, roughness: 0.97, emissive: "#494136",
  })
  const badge = print(384, 288, (c) => {
    c.fillStyle = "#242424"
    c.fillRect(0, 0, 384, 288)
    c.fillStyle = "#ff5715"
    c.fillRect(13, 16, 105, 77)
    c.fillStyle = "#fff5df"
    c.font = "900 58px Arial"
    c.fillText("!JBL", 18, 76, 94)
    c.textAlign = "center"
    c.font = "bold 35px Arial"
    c.fillText("L52 CLASSIC", 192, 233)
    c.font = "bold 13px Arial"
    c.fillText("2-WAY BOOKSHELF LOUDSPEAKER", 192, 259)
    c.font = "bold 17px Arial"
    c.fillText("HF", 342, 93)
    for (let i = -6; i <= 6; i++) {
      const angle = i * 0.38
      c.fillRect(230 + Math.sin(angle) * 92, 102 - Math.cos(angle) * 92, 4, 6)
    }
  })
  badge.emissiveMap = badge.map
  badge.emissive.setScalar(0.36)

  function profile(part: THREE.Group, finish: THREE.Material, section: [number, number][], steps = 44) {
    const shape = new THREE.LatheGeometry(section.map(([r, z]) => new THREE.Vector2(r, z)), steps)
    const ring = new THREE.Mesh(shape, finish)
    ring.rotation.x = Math.PI / 2
    part.add(ring)
  }
  function screws(part: THREE.Group, n: number, radius: number, depth: number, offset = 0) {
    for (let i = 0; i < n; i++) {
      const a = offset + i * Math.PI * 2 / n
      const x = Math.sin(a) * radius, y = Math.cos(a) * radius
      cylinder(part, x, y, depth, 0.0033, 0.0014, screwHead, 12).rotation.x = Math.PI / 2
      cylinder(part, x, y, depth + 0.0008, 0.0017, 0.0004, "#070709", 6).rotation.x = Math.PI / 2
    }
  }
  for (const side of [-1, 1]) {
    const speaker = group(setup, 0.83 * side, 0, -0.271, "speakers")
    speaker.rotation.y = -0.21 * side
    shadow(speaker, 0, 0.001, 0, 0.35, 0.32)
    box(speaker, 0, 0.009, -0.01, 0.19, 0.018, 0.192, rubber, 0.004)
    box(speaker, 0, 0.02, -0.01, 0.187, 0.004, 0.19, "#514b46")
    box(speaker, 0, 0.028, -0.01, 0.19, 0.012, 0.192, rubber, 0.004)
    const cabinet = group(speaker, 0, 0.034, 0)
    // Walnut ends and returns leave a real cavity behind the black front.
    for (const s of [-1, 1]) {
      box(cabinet, s * 0.0953, 0.1651, -0.0115, 0.006, 0.1932, 0.3302, veneer, 0.001).rotation.x = Math.PI / 2
      box(cabinet, 0, 0.1651 + s * 0.1621, -0.0115, 0.1846, 0.006, 0.1932, veneer)
    }
    box(cabinet, 0, 0.1651, -0.04, 0.1846, 0.3182, 0.136, "#181617")
    box(cabinet, 0, 0.16, -0.109, 0.059, 0.039, 0.003, rubber)
    for (const pin of [-1, 1]) {
      cylinder(cabinet, pin * 0.013, 0.16, -0.114, 0.006, 0.016, pin === side ? oxblood : metal, 12).rotation.x = Math.PI / 2
    }

    const baffle = group(cabinet, 0, 0, 0.0851)
    const panel = new THREE.Shape()
    panel.moveTo(-0.0983, 0)
    panel.lineTo(0.0983, 0)
    panel.lineTo(0.0983, 0.3302)
    panel.lineTo(-0.0983, 0.3302)
    panel.closePath()
    const drivers = [[0, 0.109, 0.073], [side * 0.043, 0.229, 0.043], [-side * 0.047, 0.211, 0.032]]
    const [woofer, tweeter, port] = drivers.map(([x, y, cut]) => {
      const hole = new THREE.Path()
      hole.absarc(x, y, cut, 0, 2 * Math.PI, true)
      panel.holes.push(hole)
      return group(baffle, x, y)
    })
    const board = new THREE.ShapeGeometry(panel, 24)
    const uv = board.getAttribute("uv")
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3 + 0.5, uv.getY(i) * 3)
    baffle.add(new THREE.Mesh(board, charcoal))
    for (const x of [-0.081, 0.081]) for (const y of [0.017, 0.313]) {
      cylinder(baffle, x, y, 0.003, 0.0065, 0.006, graphite, 12).rotation.x = Math.PI / 2
      cylinder(baffle, x, y, 0.009, 0.0046, 0.008, screwHead, 12).rotation.x = Math.PI / 2
      cylinder(baffle, x, y, 0.013, 0.0024, 0.001, "#595858", 10).rotation.x = Math.PI / 2
    }

    profile(woofer, graphite, [[0.076, 0], [0.075, 0.003], [0.065, 0.003], [0.063, 0.005]])
    profile(woofer, surround, [[0.064, 0.003], [0.061, 0.006], [0.058, 0.009], [0.055, 0.009], [0.052, 0.006], [0.051, 0.002]])
    profile(woofer, paper, [
      [0.051, 0.002], [0.048, 0.001], [0.046, -0.001], [0.044, -0.001], [0.041, -0.003],
      [0.036, -0.005], [0.032, -0.008], [0.025, -0.012], [0.023, -0.014],
    ])
    profile(woofer, graphite, [[0.026, -0.011], [0.024, -0.007], [0.019, -0.002], [0.012, 0.001], [0, 0.003]])
    screws(woofer, 6, 0.07, 0.0035)

    profile(tweeter, graphite, [[0.046, 0], [0.044, 0.002], [0.036, 0.002], [0.033, 0.001]])
    profile(tweeter, surround, [[0.033, 0.001], [0.029, 0], [0.023, -0.004], [0.017, -0.01], [0.011, -0.013]])
    profile(tweeter, titanium, [[0.011, -0.013], [0.01, -0.01], [0.008, -0.006], [0.004, -0.003], [0, -0.002]], 28)
    screws(tweeter, 4, 0.039, 0.002, Math.PI / 4)
    profile(port, graphite, [[0.034, 0], [0.033, 0.002], [0.03, 0.003], [0.027, 0.001], [0.024, -0.005], [0.023, -0.015]])
    profile(port, screwHead, [[0.023, -0.015], [0.022, -0.039]])
    cylinder(port, 0, 0, -0.039, 0.023, 0.001, "#040405", 32).rotation.x = Math.PI / 2

    const plate = group(baffle, -side * 0.041, 0.283)
    face(plate, 0, 0, 0.001, 0.064, 0.048, badge)
    const level = group(plate, 0.0066, 0.007)
    cylinder(level, 0, 0, 0.002, 0.012, 0.003, metal).rotation.x = Math.PI / 2
    cylinder(level, 0, 0, 0.006, 0.0105, 0.009, screwHead).rotation.x = Math.PI / 2
    box(level, 0, 0.006, 0.0107, 0.0014, 0.008, 0.0008, cream)
  }

  // Headphones hung on a peg, with a coiled lead plugged into the mixer.
  const phones = group(setup, -0.795, -0.129, 0.381)
  cylinder(phones, 0, 0.105, -0.041, 0.018, 0.108, metal, 14).rotation.x = Math.PI / 2
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.113, 0.013, 8, 28, Math.PI), cushion)
  arch.position.y = 0.024
  phones.add(arch)
  for (const side of [-1, 1]) {
    const cup = group(phones, 0.095 * side, -0.061, 0)
    cup.rotation.z = -0.27 * side
    box(cup, side * 0.013, 0.055, 0, 0.014, 0.11, 0.023, metal)
    for (const [offset, radius, depth, color] of [
      [-0.024, 0.062, 0.033, rubber],
      [0, 0.056, 0.029, ink],
      [0.018, 0.049, 0.014, metal],
      [0.026, 0.043, 0.006, rubber],
    ] as const) {
      cylinder(cup, offset * side, 0, 0, radius, depth, color).rotation.z = Math.PI / 2
    }
  }
  const lead: [number, number, number][] = [
    [-0.085, 0.06, 0.211],
    [-0.085, 0.059, 0.338],
    [-0.117, -0.11, 0.392],
  ]
  for (let n = 0; n < 80; n++) {
    const t = n / 80
    lead.push([
      -0.145 - t * 0.356,
      -0.166 - Math.sin(t * Math.PI * 0.71) * 0.198 + Math.cos(n * 1.5) * 0.013,
      0.398 + Math.sin(n * 1.5) * 0.013,
    ])
  }
  lead.push([-0.595, -0.292, 0.378], [-0.706, -0.234, 0.379])
  wire(setup, lead, 0.0037, "#ad462c")

  const ticket = print(480, 180, (c) => {
    c.fillStyle = "#ffb862"
    c.fillRect(0, 0, 480, 180)
    c.fillStyle = "#642621"
    c.fillRect(0, 0, 480, 28)
    c.fillRect(0, 158, 480, 22)
    c.font = "bold 58px Arial"
    c.fillText("ADMIT ONE", 13, 98, 315)
    c.font = "bold 24px monospace"
    c.fillText("GENERAL ADMISSION", 15, 134)
    for (let x = 368; x < 465; x += 6) c.fillRect(x, 44, 2 + (x % 5), 90)
    for (let y = 0; y < 180; y += 14) c.fillRect(347, y, 2, 8)
  })
  const stubs = group(setup, -0.395, 0, 0.235, "tickets")
  for (let i = 0; i < 2; i++) {
    const stub = group(stubs, i * 0.042, 0.002 + i * 0.0017, i * 0.016 - 0.018)
    stub.rotation.y = i ? -0.135 : 0.22
    box(stub, 0, 0, 0, 0.16, 0.001, 0.06, cream)
    face(stub, 0, 0.00065, 0, 0.16, 0.06, ticket).rotation.x = -Math.PI / 2
  }
}

// A few loose 12"s leaning against the spines. The two sleeves are original
// prints for sets from RAF RADIO, with no borrowed label or cover artwork.
function jacket(title: string, color: string, reverse: boolean) {
  return print(256, 256, (c) => {
    c.fillStyle = color
    c.fillRect(0, 0, 256, 256)
    c.strokeStyle = ink
    c.lineWidth = 5
    for (let i = 0; i < 19; i++) {
      c.beginPath()
      c.ellipse(62 + i * 7, reverse ? 162 - i * 4 : 115 + i * 4, 46, 79, i * 0.11, 0, Math.PI * 2)
      c.stroke()
    }
    c.fillStyle = cream
    c.font = "900 32px Arial"
    c.fillText(title, 10, 36, 236)
    c.font = "italic 900 24px Arial"
    c.fillText("raf", 211, 240)
    c.strokeStyle = "#f6eed688"
    c.lineWidth = 2
    c.strokeRect(3, 3, 250, 250)
  })
}

// Eight of Raffi's own records, facing out. The sheet holds the hand-lettered
// stand-ins drawn for Raffi World's crate, four across, never the cover art.
const OWN = ["mulatu", "hamlet", "blonde", "tunisia", "bourj", "wamono", "soul", "endless"] as const

function ownRecord(parent: THREE.Group, sheet: THREE.Material, id: (typeof OWN)[number], x: number, y: number, z: number, lean: number, turn = 0) {
  const sleeve = group(parent, x, y, z)
  sleeve.rotation.set(-lean, turn, 0, "YXZ")
  box(sleeve, 0, 0.1585, 0, 0.317, 0.317, 0.006, cream)
  const print = new THREE.PlaneGeometry(0.317, 0.317)
  const uv = print.attributes.uv
  const cell = OWN.indexOf(id)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((cell % 4) + uv.getX(i)) / 4, ((cell < 4 ? 1 : 0) + uv.getY(i)) / 2)
  const front = new THREE.Mesh(print, sheet)
  front.position.set(0, 0.1585, 0.0033)
  sleeve.add(front)
}

function shelving(booth: THREE.Group, own: THREE.Material) {
  const rand = random(72824)
  const walnut = wood("#995d3a")
  const casework = group(booth, 0, 0, 0, "crate")
  shadow(casework, 0, 0.006, 0, 3.1, 1.4, 0.87)
  box(casework, 0, 0.041, 0, 1.97, 0.082, 0.656, "#472a24")
  box(casework, 0, 0.49, -0.354, 2.08, 0.774, 0.038, "#281813")
  for (const y of [0.094, 0.482]) box(casework, 0, y, 0, 2.1, 0.033, 0.762, walnut)
  for (let i = 0; i < 6; i++) {
    box(casework, (i - 2.5) * 0.414, 0.49, 0, 0.032, 0.764, 0.756, walnut)
  }
  box(casework, 0, 0.886, 0, 2.15, 0.048, 0.8, walnut, 0.009)
  box(casework, 0, 0.855, 0, 2.12, 0.016, 0.78, "#683929")
  const prints = [jacket("BOWERY LAND", oxblood, false), jacket("FLOOR SESSION", "#358777", true)]
  for (let col = -2; col <= 2; col++) {
    const x = col * 0.414
    for (let row = 0; row < 2; row++) {
      const y = row ? 0.499 : 0.111
      const display = (col === -1 && row === 1) || (col === 2 && row === 0)
      const mine = row ? (col === 2 ? "tunisia" : col === 0 && "endless") : col === -1 && "bourj"
      const flat = (col === 1 && row === 1) || (col === -2 && row === 0)
      const count = flat ? 28 : 39 + ((col + row + 4) % 5)
      const z = display || mine ? 0.115 : 0.174
      for (let i = 0; i < count; i++) {
        const h = 0.313 + rand() * 0.01
        const color = swatches[Math.floor(rand() * swatches.length)]
        if (flat) {
          box(casework, x + (rand() - 0.5) * 0.04, y + 0.004 + i * 0.0077, z + rand() * 0.012, 0.316, 0.0074, 0.316, color).rotation.y =
            (rand() - 0.5) * 0.163
        } else {
          const tilt = i > count - 7 ? (i - count + 7) * 0.017 : 0
          const xpos = x - 0.183 + i * 0.0077 + tilt * 0.157
          const depth = z + rand() * 0.027
          box(casework, xpos, y + h * 0.5, depth, 0.0073, h, 0.31, color).rotation.z = -tilt
          // The tiny blocks of ink break the long runs of pale card.
          if (!tilt && rand() > 0.45) box(casework, xpos, y + 0.205 + rand() * 0.08, depth + 0.155, 0.004, 0.042, 0.001, ink)
        }
      }
      if (display) {
        const sleeve = group(casework, x, y + 0.16, 0.339)
        sleeve.rotation.set(-0.163, -0.043, 0.048)
        box(sleeve, 0, 0, 0, 0.317, 0.317, 0.006, cream)
        face(sleeve, 0, 0, 0.0033, 0.317, 0.317, prints[row])
      }
      if (mine) ownRecord(casework, own, mine, x, y + 0.001, 0.36, 0.15, row ? 0.05 : -0.06)
    }
  }

  // Last night's pulls, still on the floor.
  const pulls = [["soul", -0.02, 0.45, 0.1], ["wamono", 0.13, 0.475, -0.05]] as const
  for (const [id, x, z, turn] of pulls) ownRecord(casework, own, id, x, 0.004, z, 0.24, turn)
  shadow(casework, 0.05, 0.007, 0.46, 0.6, 0.2)

  // A scuffed milk crate, low rails in front so you can see the first sleeve.
  const crate = group(casework, 0.55, 0, 0.8)
  shadow(crate, 0, 0.008, 0, 0.77, 0.72, 0.88)
  box(crate, 0, 0.035, 0, 0.408, 0.064, 0.417, "#173330", 0.007)
  for (const s of [-1, 1]) {
    for (const z of [-0.197, 0.197]) box(crate, s * 0.189, 0.123, z, 0.031, 0.238, 0.029, jade, 0.004)
    for (const y of [0.07, 0.202, 0.239]) box(crate, s * 0.193, y, 0, 0.023, 0.022, 0.42, jade)
    for (let i = 0; i < 5; i++)
      for (const flip of [-1, 1]) {
        box(crate, s * 0.193, 0.136, (i - 2) * 0.069, 0.009, 0.149, 0.009, jade).rotation.x = flip * 0.47
      }
    box(crate, 0, 0.133, s * 0.199, 0.416, 0.041, 0.022, jade, 0.004)
    box(crate, s * 0.168, 0.189, 0.199, 0.024, 0.109, 0.023, jade)
    for (let i = 0; i < 5; i++) box(crate, s * (i * 0.035 + 0.017), 0.091, 0.197, 0.01, 0.063, 0.013, jade)
  }
  box(crate, 0, 0.219, -0.198, 0.401, 0.063, 0.022, jade)
  const tag = print(256, 48, (c) => {
    c.fillStyle = "#ddcca4"
    c.fillRect(0, 0, 256, 48)
    c.fillStyle = "#2a232b"
    c.font = "italic bold 36px monospace"
    c.fillText('raf   /   12"', 11, 36, 232)
  })
  face(crate, -0.047, 0.135, 0.211, 0.156, 0.027, tag).rotation.z = -0.025
  for (let i = 0; i < 25; i++) {
    const record = box(
      crate,
      (rand() - 0.5) * 0.014,
      0.226 + rand() * 0.01,
      0.068 - i * 0.0085,
      0.317,
      0.318,
      0.0078,
      swatches[Math.floor(rand() * swatches.length)],
    )
    record.rotation.set(-0.12 + 0.004 * i, 0, (rand() - 0.5) * 0.048)
  }
  const front = group(crate, 0, 0.225, 0.093, "sleeve")
  front.rotation.x = -0.17
  box(front, 0, 0, 0, 0.318, 0.318, 0.006, cream)
}

export function buildBooth(parent: THREE.Group, own: THREE.Material) {
  shelving(parent, own)
  decks(parent)
  // Propped on the brick behind the gear, where you'd stand what you're about to play.
  const next = group(parent, 0, 0.911, -0.385, "decks")
  ownRecord(next, own, "hamlet", -0.42, 0, 0, 0.4, 0.05)
  ownRecord(next, own, "mulatu", 0.01, 0, 0, 0.42, -0.03)
  ownRecord(next, own, "blonde", 0.43, 0, 0, 0.4, -0.06)
}
