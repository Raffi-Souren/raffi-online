import { riverLanding } from '../game/landing-core.js'

/** Original enamel sign, painted into a spare tile of the city's own atlas. */
export function paintLanding(c, { cx, cy }) {
  c.save()
  c.translate(cx, cy)
  c.scale(1, 256 / 144)
  const ink = '#112b38', cream = '#ffe6b7', teal = '#6ed5c7'
  c.fillStyle = ink
  c.fillRect(0, 0, 256, 144)
  c.strokeStyle = teal
  c.lineWidth = 2
  c.strokeRect(10, 6, 236, 132)
  // A launch heading for the morning sun, seen from the Brooklyn shore.
  c.fillStyle = '#ff8046'
  c.beginPath()
  c.arc(128, 51, 36, Math.PI, 2 * Math.PI)
  c.fill()
  c.fillStyle = ink
  c.fillRect(111, 32, 25, 15)
  c.fillStyle = cream
  c.fillRect(114, 35, 8, 7)
  c.fillRect(125, 35, 8, 7)
  c.beginPath()
  c.moveTo(92, 45)
  c.lineTo(164, 42)
  c.lineTo(149, 54)
  c.lineTo(96, 54)
  c.fill()
  c.fillStyle = teal
  for (const [y, width] of [[55, 132], [60, 84], [65, 48]]) c.fillRect(128 - width / 2, y, width, 2)
  c.textAlign = 'center'
  c.fillStyle = cream
  c.font = '900 36px Arial, sans-serif'
  c.fillText('EAST RIVER', 128, 101, 211)
  c.font = 'bold 20px Arial, sans-serif'
  c.fillStyle = teal
  c.fillText('BOATS  ·  FISHING', 128, 126, 208)
  c.restore()
}

/** All of the dock furniture fits inside or behind the existing rail. */
export function buildLanding(set, atlas, world, railZ) {
  const stop = riverLanding(world)
  if (!stop) return
  const { x } = stop
  const iron = '#22404a', brass = '#dfac66'
  const box = (dx, y, w, h, d, color, dz = 0) =>
    set.opaque.box({ x: x + dx, y, z: railZ + dz, w, h, d, color, faces: ['north', 'east', 'south', 'west', 'up'] })
  for (const side of [-1, 1]) {
    box(side * 1.63, 1.75, .14, 2.9, .16, iron)
    box(side * 1.63, 3.2, .2, .16, .22, brass)
    box(side * 1.63, 3.35, .13, .16, .14, '#fff2c9')
    box(side * 1.63, 3.46, .23, .06, .23, iron)
  }
  box(0, 2.26, 3.15, 1.77, .12, iron)
  set.emissive.billboard({
    x, y: 2.26, z: railZ + .07, w: 3.05, h: 1.7,
    color: '#aaa9a3', rect: atlas.uv('east-river'), emissive: true,
  })
}
