/** Willow Place arcade. One street mesh and one shared sheet of lit screens. */
import * as THREE from 'three'
import { MeshBuilder } from '../gen/builder.js'
import { ARCADE, arcadeCabinet } from './arcade-core.js'
import { addArcadeFront, paintArcadeFront, SCREEN_HEIGHT } from './arcade-front.js'

function paintIcon(c, id) {
  c.lineWidth = 6
  const circle = (x, y, radius) => {
    c.beginPath()
    c.arc(x, y, radius, 0, 2 * Math.PI)
    c.stroke()
  }
  switch (id) {
    case 'borough-gp':
      for (let i = 0; i < 24; i++) {
        const x = i % 6, y = Math.floor(i / 6)
        if ((x + y) % 2 === 0) c.fillRect(-51 + x * 17, -34 + y * 17, 17, 17)
      }
      break
    case 'overtime':
      circle(0, 0, 39)
      c.beginPath()
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * .4
        c.lineTo(Math.sin(a) * 19, -Math.cos(a) * 19)
        c.lineTo(Math.sin(a) * 37, -Math.cos(a) * 37)
        c.lineTo(Math.sin(a) * 19, -Math.cos(a) * 19)
      }
      c.closePath()
      c.stroke()
      break
    case 'block-party-brawl':
      c.strokeRect(-65, -24, 130, 58)
      c.strokeRect(-33, -39, 66, 15)
      for (const x of [-36, 36]) circle(x, 5, 16)
      c.fillRect(-10, 0, 20, 10)
      break
    case 'dockyard':
      for (const x of [-36, 3]) c.strokeRect(x, -17, 33, 19)
      c.strokeRect(-16, -42, 33, 19)
      c.beginPath()
      c.moveTo(-60, 9); c.lineTo(60, 9); c.lineTo(38, 37); c.lineTo(-45, 37)
      c.fill()
      break
    case 'signal-lost':
      for (let i = -5; i <= 5; i++) {
        const height = 12 + 29 * Math.cos(i * 1.2) ** 2
        c.fillRect(i * 13 - 4, -height, 8, height * 2)
      }
      break
    case 'dead-wax':
      for (const r of [39, 27, 11]) circle(0, 0, r)
      break
  }
}

function screenTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 512
  const c = canvas.getContext('2d')
  c.textAlign = 'center'
  // Keep one 960 × 512 sheet. The bottom band now lights the bar entrance.
  c.save()
  c.scale(1, SCREEN_HEIGHT / canvas.height)
  ARCADE.forEach((stop, i) => {
    c.save()
    c.translate(i % 3 * 320, Math.floor(i / 3) * 256)
    c.fillStyle = stop.color
    c.fillRect(0, 0, 320, 256)
    c.fillStyle = '#10152b'
    c.font = '900 33px Arial'
    c.fillText(stop.name.toUpperCase(), 160, 45, 286)
    c.fillRect(0, 64, 320, 192)
    c.fillStyle = c.strokeStyle = stop.color
    c.save()
    c.translate(160, 155)
    paintIcon(c, stop.id)
    c.restore()
    c.font = 'bold 18px monospace'
    c.fillText('A R C A D E   /   0' + (i + 1), 160, 99)
    c.font = 'bold 23px monospace'
    c.fillText('▶  FREE PLAY', 160, 233)
    c.fillStyle = '#0002'
    for (let y = 64; y < 256; y += 4) c.fillRect(0, y, 320, 1)
    c.restore()
  })
  c.restore()
  paintArcadeFront(c)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function initArcade({ scene, atlas, materials, collision }) {
  const cases = new MeshBuilder({}, atlas)
  const screens = new MeshBuilder({}, {
    uvAt: ([left, top, width, height], u, v) => [(left + width * u) / 960, 1 - (top + height * (1 - v)) / 512],
  })
  ARCADE.forEach((stop, i) => {
    const { x, z, facing } = arcadeCabinet(stop)
    const box = (dx, y, dz, w, h, d, color, faces) => cases.box({
      x: x + dx * facing, y: y + .22, z: z + dz * facing, w, h, d, color, faces,
    })
    // The bases meet the pavement. Spend those hidden faces on the entrance.
    const standing = ['north', 'south', 'east', 'west', 'up']
    box(0, .48, 0, .91, .96, .66, '#162038', standing)
    box(0, .07, 0, .97, .14, .71, '#080d14', standing)
    box(0, 1.31, -.08, .94, .75, .48, '#12141e')
    box(0, 1.82, -.01, 1.03, .28, .65, '#1d2130')
    for (const side of [-1, 1]) {
      box(side * .491, .98, -.035, .052, 1.96, .63, '#303951')
      box(side * .491, .98, .287, .054, 1.96, .026, stop.color)
    }
    box(0, .93, .15, 1.03, .13, .72, '#3b465c')
    box(0, .9, .517, 1.03, .045, .024, stop.color)
    box(0, .55, .34, .23, .28, .04, '#06090c')
    for (const side of [-1, 1]) box(side * .05, .6, .365, .058, .042, .02, '#ff9040')
    const peg = (dx, y, r, h, color) => cases.cylinder({
      x: x + dx * facing, y: y + .22, z: z + .36 * facing, r, h, color, seg: 8,
    })
    peg(-.24, 1.055, .018, .14, '#abb5c5')
    peg(-.24, 1.13, .052, .074, '#f0454b')
    for (const dx of [.08, .2, .32]) peg(dx, 1.013, .041, .04, dx === .2 ? '#f4f8fa' : stop.color)

    const face = (y, dz, w, h, top, height) => screens.billboard({
      x, y: y + .22, z: z + dz * facing, w, h, ry: facing === 1 ? 0 : Math.PI,
      rect: [i % 3 * 320 + 4, (Math.floor(i / 3) * 256 + top) * SCREEN_HEIGHT / 512, 312, height * SCREEN_HEIGHT / 512],
      emissive: true,
    })
    face(1.82, .32, .95, .2, 4, 56)
    face(1.34, .165, .84, .52, 68, 184)
    collision.add({ type: 'box', x, z, hx: .52, hz: .36, height: 2.18, tag: 'arcade' })
  })
  addArcadeFront(cases, screens)
  const bodies = new THREE.Mesh(cases.build(), materials.opaque)
  const displays = new THREE.Mesh(screens.build(), new THREE.MeshBasicMaterial({ map: screenTexture() }))
  bodies.name = 'arcade-cabinets'
  displays.name = 'arcade-displays'
  scene.add(bodies, displays)
}
