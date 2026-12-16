import { ARCADE_DOOR } from './arcade-core.js'

// Shared with the six cabinet faces. Keep four-pixel gutters on each side.
export const SCREEN_HEIGHT = 416
const marquee = [4, SCREEN_HEIGHT + 4, 672, 88]
const end = [684, SCREEN_HEIGHT + 4, 144, 88]
const door = [836, SCREEN_HEIGHT + 4, 40, 88]
const washer = [884, SCREEN_HEIGHT + 4, 72, 88]

/** A ticket-shaped light box over the laundromat canopy, seen down the
 * block from either side. The existing wall owns the walking collision. */
export function addArcadeFront(cases, screens) {
  const x = -441.04, y = 3.54, z = -139.15, w = 5.63, h = .79, d = 1.3
  cases.box({ x, y, z, w, h, d, color: '#301e2b', faces: ['up', 'down'] })
  const lit = (x, y, z, w, h, ry, rect) => screens.billboard({ x, y, z, w, h, ry, rect, emissive: true })
  lit(x, y, z - d / 2, w, h, Math.PI, marquee)
  for (const side of [-1, 1]) lit(x + side * w / 2, y, z, d, h, -side * Math.PI / 2, end)
  lit(ARCADE_DOOR.x, 1.45, -138.27, .95, 2.14, Math.PI, door)
  // Stacked machines behind the shop glazing in brooklyn.js.
  for (const i of [-1, 0, 1]) for (const y of [.94, 2.08]) {
    lit(-440 + i * 1.07, y, -138.28, 1.04, 1.14, Math.PI, washer)
  }
}

export function paintArcadeFront(c) {
  const red = '#ff5471', ice = '#70f4f6', gold = '#ffdf93'
  c.save()
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillStyle = '#201426'
  c.fillRect(0, SCREEN_HEIGHT, 960, 512 - SCREEN_HEIGHT)
  const tube = (label, x, y, size, width, color) => {
    c.font = '900 italic ' + size + 'px Arial, sans-serif'
    c.shadowBlur = 5
    c.shadowColor = color
    c.fillStyle = color
    c.fillText(label, x, y, width)
    c.shadowBlur = 0
  }
  for (const rect of [marquee, end, door, washer]) {
    const [left, top, width, height] = rect
    c.save()
    c.translate(left, top)
    c.strokeStyle = red
    c.lineWidth = 2
    c.strokeRect(2, 2, width - 4, height - 4)
    if (rect === washer) {
      c.fillStyle = '#8c8987'
      c.fillRect(0, 0, width, height)
      c.fillStyle = '#d6d2c8'
      c.fillRect(2, 2, 68, 81)
      c.fillStyle = '#384552'
      c.fillRect(3, 3, 66, 14)
      c.fillRect(3, 78, 66, 4)
      c.fillStyle = gold
      c.fillRect(7, 8, 16, 4)
      c.fillStyle = red
      for (let i = 0; i < 4; i++) c.fillRect(43 + i * 6, 9, 3, 2)
      for (const [radius, color] of [[28, '#54565a'], [26, '#afb3bc'], [22, '#232833'], [19, '#34455a']]) {
        c.fillStyle = color
        c.beginPath()
        c.arc(36, 47, radius, 0, Math.PI * 2)
        c.fill()
      }
      c.strokeStyle = '#88b8bf'
      c.lineWidth = 4
      c.beginPath()
      c.arc(36, 47, 15, 3.33, 4.77)
      c.stroke()
    } else if (rect === door) {
      c.fillStyle = '#153a41'
      c.fillRect(5, 5, 30, 78)
      c.fillStyle = '#121725'
      c.fillRect(7, 9, 26, 41)
      tube('OPEN', 20, 28, 9, 24, gold)
      c.strokeStyle = c.fillStyle = '#122d36'
      c.strokeRect(9, 56, 22, 22)
      for (let i = 0; i < 3; i++) c.fillRect(12, 62 + 4 * i, 16, 2)
    } else {
      c.fillStyle = gold
      for (let i = 11; i < width; i += 12) for (const y of [7, 78]) c.fillRect(i, y, 3, 3)
      if (rect === marquee) {
        // The joystick occupies the corner shaded by the street tree.
        c.fillRect(18, 55, 50, 9)
        c.fillRect(28, 34, 6, 23)
        c.fillStyle = red
        c.beginPath()
        c.arc(31, 30, 10, 0, 2 * Math.PI)
        c.fill()
        for (const x of [44, 55]) c.fillRect(x, 48, 8, 5)
        tube('WILLOW PLACE', 210, 47, 45, 258, gold)
        tube('ARCADE BAR', 502, 47, 58, 293, ice)
      } else {
        tube('ARCADE', 72, 33, 33, 115, ice)
        tube('B A R', 72, 62, 23, 90, gold)
      }
    }
    c.restore()
  }
  c.restore()
}
