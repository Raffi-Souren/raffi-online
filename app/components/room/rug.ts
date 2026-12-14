import { paint, random } from "./kit"

// Original drawing after the indigo field, floral sprays and madder borders of
// an Armenian Liliyan carpet. Reference: https://rugrabbit.com/node/154338
export function liliyanRug() {
  return paint(1760, 1210, (c) => {
    const indigo = "#142747", ink = "#1e1930", madder = "#b63232", wine = "#771e2a"
    const cream = "#ffe2ad", gold = "#e4a356", rose = "#ed907a", sage = "#78a787", teal = "#266765"
    const turn = Math.PI * 2
    c.scale(1.1, 1.1)
    c.translate(800, 550)
    c.lineJoin = "round"
    c.lineCap = "round"

    function at(x: number, y: number, angle: number, scale: number, draw: () => void) {
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.scale(scale, scale)
      draw()
      c.restore()
    }
    function mirrors(draw: () => void) {
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        c.save()
        c.scale(x, y)
        draw()
        c.restore()
      }
    }
    function shape(path: Path2D, wool: string, edge = ink, width = 2) {
      c.fillStyle = wool
      c.fill(path)
      c.strokeStyle = edge
      c.lineWidth = width
      c.stroke(path)
    }
    function vine(d: string) {
      const path = new Path2D(d)
      c.lineWidth = 5
      c.strokeStyle = gold
      c.stroke(path)
      c.lineWidth = 2.5
      c.strokeStyle = teal
      c.stroke(path)
    }
    const blade = new Path2D("M0 0 Q-20 -12 -13 -33 L-9 -28 Q-8 -48 5 -57 Q0 -40 9 -27 L12 -32 Q16 -9 0 0Z")
    const vein = new Path2D("M0 -4 Q-4 -25 2 -45")
    function leaf(x: number, y: number, angle: number, size: number, color = sage) {
      at(x, y, angle, size, () => {
        shape(blade, color, gold, 1.6)
        c.strokeStyle = ink
        c.lineWidth = 2
        c.stroke(vein)
      })
    }
    const petal = new Path2D("M0 -5 Q-15 -17 -8 -25 L-4 -24 L0 -31 L4 -24 L8 -25 Q15 -17 0 -5Z")
    const eye = new Path2D()
    eye.arc(0, 0, 11, 0, turn)
    function flower(x: number, y: number, radius: number, color: string) {
      at(x, y, 0, radius / 31, () => {
        for (let j = 0; j < 8; j++) {
          shape(petal, j % 2 ? color : color === cream ? gold : rose)
          c.rotate(turn / 8)
        }
        shape(eye, color === madder ? indigo : wine, cream, 2.5)
        c.fillStyle = gold
        c.fillRect(-4, -4, 8, 8)
      })
    }
    const fan = new Path2D("M0 36 C-5 13 -43 30 -47 -11 Q-40 -4 -32 -5 Q-41 -25 -25 -36 L-17 -22 Q-17 -40 0 -51 Q17 -40 17 -22 L25 -36 Q41 -25 32 -5 Q40 -4 47 -11 C43 30 5 13 0 36Z")
    function palmette(x: number, y: number, angle: number, scale: number, color = cream) {
      at(x, y, angle, scale, () => {
        shape(fan, color, ink, 3)
        at(0, -2, 0, .78, () => shape(fan, teal, wine))
        leaf(-4, 16, -.75, .6, gold)
        leaf(4, 16, .75, .6, gold)
        flower(0, -9, 22, madder)
      })
    }

    // Narrow reciprocal guard bands either side of the winding palmette border.
    const bands = [0, 5, 9, 13, 28, 32, 39, 42, 105, 109, 114, 118, 131, 134, 139]
    ;[ink, rose, gold, indigo, cream, teal, ink, madder, ink, gold, wine, teal, cream, madder, indigo].forEach((color, i) => {
      const p = bands[i]
      c.fillStyle = color
      c.fillRect(p - 800, p - 550, 1600 - p * 2, 1100 - p * 2)
    })
    const lozenge = new Path2D("M-8 0 L0 -6 L8 0 L0 6Z")
    for (let side = 0; side < 4; side++) {
      const w = side % 2 ? 550 : 800, h = side % 2 ? 800 : 550
      at(0, 0, side * turn / 4, 1, () => {
        for (const y of [20, 124]) {
          for (let x = 0; x < w - y; x += 19) {
            for (const s of [-1, 1]) at(s * x, y - h, 0, 1, () => shape(lozenge, x % 2 ? rose : cream))
          }
        }
        const n = side % 2 ? 3 : 5
        const spacing = (w - 74) / (n + 1)
        for (let k = -n; k <= n; k++) {
          at(k * spacing, 74 - h, k % 2 ? Math.PI : 0, 1, () => {
            vine("M-66 0 C-48 38 -13 36 1 0 C15 -32 46 -35 66 0")
            leaf(-40, 23, -.42, .8, sage)
            leaf(40, -23, 2.72, .8, sage)
            palmette(0, 3, 0, .72, k % 2 ? gold : cream)
          })
        }
        for (let k = -n - 1; k <= n; k++) flower((k + .5) * spacing, 74 - h, 15, cream)
      })
    }
    mirrors(() => flower(726, 476, 41, cream))

    // Four reflected bouquets are tied together by the axial blossoms.
    mirrors(() => {
      vine("M0 314 C64 394 178 391 206 317 C231 239 128 224 123 289 C120 332 182 335 170 292")
      vine("M62 352 C129 401 298 395 340 312 C386 214 281 207 268 160 Q249 98 306 83")
      vine("M330 331 C402 335 491 247 432 156 Q395 105 320 134")
      vine("M422 201 C441 290 342 298 365 223 Q381 191 399 217")
      vine("M403 126 C508 139 511 28 566 36 C644 47 638 176 554 180 C478 182 491 91 549 102 Q586 115 549 142")
      vine("M600 58 Q638 37 659 0 M570 182 Q546 228 461 244 M311 246 Q259 272 226 239")
      for (const [x, y, angle, scale] of [
        [47,349,.32,1.05], [87,364,.7,.74], [187,342,-1.31,.74], [216,315,1.25,1.1],
        [218,365,1.58,1.06], [343,311,3.4,1.18], [358,325,2.23,1.28], [322,216,-1.82,.87],
        [298,193,1.42,1.16], [276,133,-2.86,.67], [432,171,1.33,.96], [450,248,.53,.9],
        [467,99,-.14,.97], [532,38,2.69,.82], [591,54,1.13,.99], [611,131,.33,.84],
        [498,152,-2.97,.85], [544,193,-1.36,.7], [64,239,2.12,1.18], [189,198,2.39,.8],
      ]) leaf(x, y, angle, scale)
      for (const [x, y, radius] of [[78,303,21],[161,299,28],[250,309,23],[289,362,16],[232,230,23],
        [306,93,24],[396,224,20],[454,74,18],[552,132,25],[634,173,18],[54,385,12]]) flower(x, y, radius, rose)
      palmette(311, 283, -.7, .91)
      palmette(414, 143, .71, 1.07, rose)
      palmette(596, 63, -.38, .74)
      // A scalloped ivory spandrel grows inward from each corner.
      at(660, 410, Math.PI, 1, () => {
        const scallop = new Path2D("M0 0 H242 Q203 46 177 28 C194 77 150 87 130 83 Q97 89 91 132 Q93 176 43 157 Q63 188 0 210Z")
        shape(scallop, madder, gold, 4)
        at(0, 0, 0, .89, () => shape(scallop, cream, indigo, 4))
        vine("M156 15 C104 60 39 8 26 84 Q21 113 41 120")
        leaf(104, 33, 1.91, .7, wine)
        leaf(22, 83, 2.82, .82, teal)
        flower(42, 36, 30, madder)
        palmette(81, 76, 2.35, .82, madder)
        flower(146, 42, 15, wine)
        flower(37, 126, 15, wine)
      })
    })

    for (const s of [-1, 1]) {
      palmette(0, s * 304, s > 0 ? Math.PI : 0, 1.26, rose)
      flower(0, s * 382, 18, cream)
      palmette(s * 374, 0, s * Math.PI / 2, 1.65, madder)
      flower(s * 508, 0, 36, cream)
      flower(s * 638, 0, 19, rose)
    }

    // Lobed central medallion with two pendants and an eight-petal heart.
    const cartouche = new Path2D()
    for (let j = 0; j <= 256; j++) {
      const a = j * turn / 256
      const r = 1 - .18 * Math.abs(Math.sin(a * 2)) + .05 * Math.cos(a * 16)
      cartouche.lineTo(306 * r * Math.cos(a), 231 * r * Math.sin(a))
    }
    cartouche.closePath()
    for (const [k, color] of [[1, gold], [.975, wine], [.943, cream], [.865, madder], [.56, indigo], [.514, gold], [.475, wine]] as const) {
      at(0, 0, 0, k, () => shape(cartouche, color, ink, 3))
    }
    mirrors(() => {
      vine("M0 170 Q62 128 97 104 Q139 62 194 54 Q211 41 228 0")
      leaf(45,144,-1.33,.76)
      leaf(76,120,.86,.82,cream)
      leaf(159,69,-1.94,.78)
      leaf(193,55,1.54,.73)
      flower(130, 91, 31, cream)
      flower(65, 131, 14, indigo)
      flower(185, 58, 14, indigo)
      flower(79, 57, 16, cream)
    })
    for (let j = 0; j < 4; j++) at(0, 0, j * turn / 4, 1, () => {
      palmette(0, j % 2 ? -207 : -157, 0, j % 2 ? 1.03 : .76)
      leaf(0, -51, 0, j % 2 ? 1.3 : .89, gold)
    })
    flower(0, 0, 74, cream)
    flower(0, 0, 36, madder)

    // Weft-wise dye changes (abrash) and alternating rows of wool knots.
    const { width, height } = c.canvas
    const pixels = c.getImageData(0, 0, width, height)
    const rand = random(717)
    let dye = 0
    for (let y = 0; y < height; y++) {
      if (rand() < .055) dye = (rand() - .5) * 19
      const row = dye + Math.sin(y / 29) * 4 + (y % 3 ? 3 : -7)
      for (let x = 0; x < width; x++) {
        const thread = row + ((x + (y >> 1)) % 3 ? 3 : -6) + (rand() - .5) * 43
        const p = (y * width + x) * 4
        pixels.data[p] += thread
        pixels.data[p + 1] += thread
        pixels.data[p + 2] += thread
      }
    }
    c.putImageData(pixels, 0, 0)
  })
}
