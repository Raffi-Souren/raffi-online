import * as THREE from "three"
import { hangCleats } from "./cleats"
import { box, cylinder, grain, group, paint, random, wire, type Point } from "./kit"

const black = "#14151a"
const gold = "#eeb550"
const half = Math.PI / 2
const size = 384
type Canvas = CanvasRenderingContext2D

function printMaterial(map: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: "#49413a", roughness: 0.82, side: THREE.DoubleSide,
  })
}

// Six miniature prints from the Hamilton wall, drawn into a single sheet.
function sleeve(c: Canvas, index: number) {
  const rand = random(2017 + index)
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const disc = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  if (index === 0) {
    c.translate(192, 192)
    for (let i = 0; i < 90; i++) {
      c.rotate(Math.PI / 45)
      c.fillStyle = "hsl(" + i * 4 + ",82%," + (39 + rand() * 28) + "%)"
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(280, 0)
      c.lineTo(280, 22)
      c.fill()
    }
    c.rotate(-0.49)
    rect(-86, -35, 172, 70, "#fff9e9")
    for (const s of [-1, 1]) disc(s * 86, 0, 35, "#fff9e9")
    c.strokeStyle = "#cec9c6"
    c.strokeRect(-66, -6, 132, 12)
  } else if (index === 1) {
    rect(0, 0, size, size, "#9acedf")
    for (let j = 0; j < 14; j++) {
      const x = rand() * 384, y = rand() * 384
      for (let i = 0; i < 38; i++) disc(x + rand() * 140 - 80, y + rand() * 44, rand() * 25, "#fffaf12a")
    }
    const cd = c.createConicGradient(0, 192, 192)
    const colors = ["#7d8185", "#ecddd7", "#aec4a3", "#e0ffff", "#8a8889", "#d8a5ab", "#f1debb", "#a9ccd5", "#7d8185"]
    colors.forEach((color, i) => cd.addColorStop(i / 8, color))
    disc(192, 195, 95, "#405469")
    c.fillStyle = cd
    c.beginPath()
    c.arc(192, 192, 92, 0, Math.PI * 2)
    c.fill()
    disc(192, 192, 31, "#acb4b6")
    disc(192, 192, 24, "#cecdd1")
    disc(192, 192, 10, "#748e99")
    rect(179, 23, 27, 4, "#f6f3ea")
  } else if (index === 2) {
    rect(0, 0, size, size, "#efb3c0")
    disc(241, 132, 64, "#ffdbcb")
    const range = (y: number, color: string) => {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0, size)
      for (let x = 0; x <= 384; x += 3) {
        c.lineTo(x, y + Math.sin(x * 0.05 + y) * 19 + Math.sin(x * 0.026 + y) * 34 + rand() * 16)
      }
      c.lineTo(size, size)
      c.fill()
    }
    range(148, "#b86f86")
    range(195, "#873b59")
    range(235, "#4b2443")
    range(297, "#311c34")
  } else if (index === 3) {
    rect(0, 0, size, size, "#101727")
    for (let i = 0; i < 530; i++) rect(rand() * 384, 102 + rand() * 281, rand() * 34, rand() * 4, "#47809c22")
    c.strokeStyle = "#fffde6"
    c.lineWidth = 4
    c.beginPath()
    for (let x = 0; x <= size; x++) {
      const amp = Math.exp(-Math.pow((x - 192) / 100, 2))
      c.lineTo(x, 192 + Math.sin((x - 192) * 0.083) * (amp * 49 + 2))
    }
    c.stroke()
  } else if (index === 4) {
    rect(0, 0, size, size, "#121716")
    c.font = "900 35px Arial"
    c.fillStyle = "#f42227"
    c.fillText("A TRIBE CALLED QUEST", 19, 53, 346)
    rect(66, 109, 252, 60, "#246844")
    rect(76, 122, 232, 46, black)
    rect(26, 144, 332, 155, "#a82927")
    for (let i = 0; i < 19; i++) rect(i * 17 + 28, 148, 8, 146, "#207d51")
    for (const x of [98, 286]) {
      disc(x, 225, 59, black)
      disc(x, 225, 46, "#d53b31")
      disc(x, 225, 40, "#0d231c")
      disc(x, 225, 17, "#387249")
    }
    rect(158, 188, 68, 46, black)
    rect(167, 197, 50, 21, "#eace8d")
    for (let i = 0; i < 8; i++) rect(162 + i * 8, 251, 5, 13, "#ead6b1")
  } else {
    rect(0, 0, size, size, "#447880")
    for (let i = 0; i < 26; i++) {
      const x = rand() * 384
      rect(x, 0, 8, 201, "#102e39")
      for (let j = 0; j < 50; j++) disc(x + 52 * rand() - 26, 160 * rand(), rand() * 18, j % 3 ? "#15635d" : "#20504e")
    }
    rect(0, 162, size, 117, "#193742")
    rect(0, 279, size, 105, "#574171")
    for (let i = 0; i < 135; i++) {
      const x = 113 + rand() * 155
      rect(x, 151 + rand() * 23, 4, 124 + rand() * 15, "#aadedc6a")
      rect(x - 70 + rand() * 90, 279 + rand() * 101, rand() * 71, 2, "#afb2ea65")
    }
  }
}

function soundClash(c: Canvas) {
  c.fillStyle = "#43c3c1"
  c.fillRect(0, 0, 512, 672)
  c.textAlign = "center"
  c.fillStyle = "#1b2730"
  c.font = "900 68px Arial"
  c.fillText("SOUND CLASH", 256, 86, 452)
  c.font = "900 32px Arial"
  c.fillText("DJ COMPETITION", 256, 132)
  for (const side of [-1, 1]) {
    c.save()
    c.translate(256 + side * 139, 272)
    c.rotate(0.205 * side)
    c.fillRect(-60, -98, 120, 196)
    for (const [y, r] of [[-55, 24], [31, 46]]) {
      c.strokeStyle = "#61d8ca"
      c.lineWidth = 5
      c.beginPath()
      c.arc(0, y, r, 0, Math.PI * 2)
      c.stroke()
      c.beginPath()
      c.arc(0, y, r * 0.38, 0, Math.PI * 2)
      c.stroke()
    }
    c.restore()
  }
  c.fillStyle = "#ffe53f"
  c.beginPath()
  for (const [x, y] of [[295,158],[198,287],[253,287],[223,391],[316,255],[263,255]]) c.lineTo(x, y)
  c.fill()
  c.fillStyle = "#172633"
  c.font = "900 42px Arial"
  c.fillText("APRIL 2", 256, 442)
  c.font = "900 31px Arial"
  c.fillText("THE PALACE THEATRE", 256, 486)
  c.fillRect(57, 516, 398, 4)
  c.font = "bold 22px Arial"
  c.fillText("PERFORMANCES BY", 256, 566)
  c.font = "900 43px Arial"
  c.fillText("CYPHER LEAGUE", 256, 620)
}

function posters(wall: THREE.Group, shade: THREE.Material) {
  const grid = printMaterial(paint(3 * size, 2 * size, (c) => {
    for (let i = 0; i < 6; i++) {
      c.save()
      c.translate(i % 3 * size, Math.floor(i / 3) * size)
      c.beginPath()
      c.rect(0, 0, size, size)
      c.clip()
      sleeve(c, i)
      c.restore()
    }
    grain(c, 26)
  }))
  const flyer = printMaterial(paint(512, 672, (c) => {
    soundClash(c)
    grain(c, 40)
  }))
  for (let i = 0; i < 7; i++) {
    const column = i % 3, row = Math.floor(i / 3)
    const sheet = group(wall, i === 6 ? 0.392 : -0.704 + column * 0.276, i === 6 ? 2.314 : 2.511 - row * 0.276, 0.024)
    sheet.rotation.z = i === 6 ? -0.027 : Math.sin(i * 4 + 2) * 0.021
    const width = i === 6 ? 0.47 : 0.254
    const height = i === 6 ? 0.617 : 0.254
    const paper = new THREE.PlaneGeometry(width, height, 8, 5)
    const { position, uv } = paper.attributes
    for (let j = 0; j < position.count; j++) {
      position.setZ(j, (0.005 + 0.005 * Math.sin(i + uv.getX(j) * 5)) * (1 - uv.getY(j)))
      if (i < 6) uv.setXY(j, (column + 0.006 + uv.getX(j) * 0.988) / 3, (1 - row + 0.006 + uv.getY(j) * 0.988) / 2)
    }
    paper.computeVertexNormals()
    sheet.add(new THREE.Mesh(paper, i === 6 ? flyer : grid))
    const cast = new THREE.Mesh(new THREE.PlaneGeometry(width, height), shade)
    cast.position.set(0.004, -0.006, -0.012)
    sheet.add(cast)
    for (const side of [-1, 1]) {
      cylinder(sheet, side * width * 0.435, height * 0.45, 0.003, 0.005, 0.007, gold, 9).rotation.x = half
    }
  }
}

function jersey(wall: THREE.Group, shade: THREE.Material) {
  const shirt = group(wall, 0.392, 1.802, 0.067)
  shirt.rotation.z = 0.025
  cylinder(shirt, 0, 0.127, -0.022, 0.011, 0.09, "#8e795c", 12).rotation.x = half
  wire(shirt, [[0,0.021,0],[0,0.082,0],[-0.022,0.118,0],[0,0.149,0],[0.026,0.139,0],[0.03,0.115,0]], 0.005, black)
  wire(shirt, [[-0.245,-0.058,0],[-0.138,-0.02,0],[0,0.033,0],[0.131,-0.015,0],[0.245,-0.055,0]], 0.01, black)
  const cloth = printMaterial(paint(832, 800, (c) => {
    for (let stripe = -6; stripe <= 6; stripe++) {
      const x = 380 + stripe * 72
      c.fillStyle = stripe % 2 ? "#193e94" : "#a8173d"
      c.fillRect(x, 0, 72, 800)
      c.fillStyle = "#080b3622"
      for (let i = 0; i < 11; i++) c.fillRect(x + i * 6, 0, 2, 800)
    }
    c.textAlign = "center"
    c.fillStyle = "#ffda54"
    c.strokeStyle = "#3c1e2b"
    c.font = "900 53px Arial"
    const name = "RONALDINHO"
    for (let i = 0; i < name.length; i++) {
      const t = (i - 4.5) / 4.5
      c.save()
      c.translate(416 + t * 161, 139 + t * t * 26)
      c.rotate(0.24 * t)
      c.lineWidth = 4
      c.strokeText(name[i], 0, 0, 31)
      c.fillText(name[i], 0, 0, 31)
      c.restore()
    }
    c.lineWidth = 16
    c.font = "900 445px Arial"
    c.strokeText("10", 406, 535, 375)
    c.fillText("10", 406, 535, 375)
    c.fillStyle = "#16142a71"
    c.fillRect(0, 733, 832, 3)
    c.fillRect(0, 738, 832, 1)
    grain(c, 27)
  }))

  // A shared armpit seam lets the sleeves hang at an angle while the woven
  // stripes and lettering follow a single continuous sheet across the back.
  function body(u: number, v: number): Point {
    const x = u * (0.242 - 0.034 * Math.sin(v * 2.9) + 0.009 * Math.sin(v * 8)) + v * 0.012
    const shoulder = -0.066 * Math.abs(u) - 0.036 * Math.exp(-u * u * 22)
    const hem = -0.761 + 0.009 * Math.sin(u * 7) + 0.011 * u * u
    const y = shoulder * (1 - v) + hem * v
    const z = 0.026 + 0.011 * Math.cos(8 * u + v) + (0.005 + v * 0.009) * Math.sin(18 * u - 3 * v)
    return [x, y, z]
  }
  function piece(cols: number, rows: number, positionAt: (u: number, v: number) => Point) {
    const surface = new THREE.PlaneGeometry(1, 1, cols, rows)
    const { position, uv } = surface.attributes
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = positionAt(uv.getX(i), 1 - uv.getY(i))
      position.setXYZ(i, x, y, z)
      uv.setXY(i, x / 0.832 + 0.5, 1 + y / 0.8)
    }
    surface.computeVertexNormals()
    shirt.add(new THREE.Mesh(surface, cloth))
    const outline = new THREE.PlaneGeometry(1, 1, 10, 8)
    const edge = outline.attributes.uv
    for (let i = 0; i < edge.count; i++) {
      const [x, y] = positionAt(edge.getX(i), 1 - edge.getY(i))
      outline.attributes.position.setXYZ(i, x, y, 0)
    }
    const cast = new THREE.Mesh(outline, shade)
    cast.position.set(0.017, -0.024, -0.055)
    shirt.add(cast)
  }
  piece(52, 32, (u, v) => body(2 * u - 1, v))
  for (const s of [-1, 1]) {
    const sleeveAt = (u: number, v: number): Point => {
      const [x, y, z] = body(s, v * 0.34375)
      return [
        x * (1 - u) + s * u * (0.41 - 0.124 * v),
        y * (1 - u) - u * (0.239 + 0.098 * v) + 0.025 * Math.sin(u * Math.PI),
        z * (1 - u) + u * (0.025 + 0.018 * Math.sin(v * 6)) + 0.021 * Math.sin(u * Math.PI * 2),
      ]
    }
    piece(10, 11, (u, v) => sleeveAt(s < 0 ? 1 - u : u, v))
    wire(shirt, Array.from({length: 12}, (_, i) => sleeveAt(1, i / 11)), 0.006, "#162968")
    wire(shirt, Array.from({length: 12}, (_, i) => sleeveAt(0.928, i / 11)), 0.002, gold)
  }
  const neck = Array.from({ length: 19 }, (_, i) => body((i - 9) / 26, 0))
  wire(shirt, neck, 0.009, "#182863")
  wire(shirt, neck.map(([x,y,z]) => [x,y-0.007,z+0.005]), 0.0026, gold)
}

export function college(wall: THREE.Group) {
  const shade = new THREE.MeshBasicMaterial({ color: "#190f0b", transparent: true, opacity: 0.26, depthWrite: false })
  posters(wall, shade)
  jersey(wall, shade)
  hangCleats(wall)
}
