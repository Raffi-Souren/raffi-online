import * as THREE from "three"
import { grain, paint } from "./kit"

// Draw the two marks in their own coordinates. This keeps the lettering the
// same on the printed slipmat and the tiny plate, including on mobile Safari.
const openC = "M81 51H53C52 42 48 38 41 38C31 38 28 46 28 61C28 76 32 83 42 83C49 83 53 79 54 70H81C79 87 65 97 41 97C15 97 0 83 0 61C0 39 16 25 42 25C66 25 79 35 81 51Z"
const shoulder = "V36C19 28 29 25 39 25C57 25 66 33 66 49V82H76V95H31V82H39V53C39 45 36 42 30 42C23 42 16 47 16 55V82H25V95H-21V82H-11"

export function technics(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  c.save()
  c.translate(x, y)
  c.scale(w / 669, h / 98)
  const glyph = (left: number, outline: string) => {
    c.save()
    c.translate(left, 0)
    c.fill(new Path2D(outline), "evenodd")
    c.restore()
  }
  glyph(0, "M0 2H106V36H90C88 20 85 16 68 16V80H84V95H22V80H38V16C21 16 18 20 16 36H0Z")
  glyph(96, "M83 65H28C28 78 33 84 43 84C50 84 54 80 55 74H82C79 88 65 97 42 97C15 97 0 83 0 61C0 39 17 25 42 25C70 25 84 39 83 65ZM28 53H55C55 43 50 38 42 38C33 38 29 43 28 53Z")
  glyph(182, openC)
  glyph(284, `M-11 15H-21V2H16${shoulder}Z`)
  glyph(383, `M-11 41H-21V27H16${shoulder}Z`)
  glyph(461, "M1 27H38V82H48V95H1V82H11V41H1ZM10 11C10 -3 39 -3 39 11C39 25 10 25 10 11Z")
  glyph(510, openC)
  glyph(594, "M70 27V48H55C51 40 45 37 36 37C29 37 25 39 25 43C25 53 74 45 74 73C74 90 60 97 41 97C32 97 24 95 18 91L16 95H2V72H17C21 81 28 85 39 85C47 85 50 83 50 79C50 67 1 76 1 49C1 33 14 25 32 25C42 25 50 27 55 31L57 27Z")
  c.restore()
}

export function signature(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  c.save()
  c.translate(x, y)
  c.scale(w / 594, h / 105)
  c.transform(1, 0, -0.73, 1, 63, 0)
  c.lineCap = "round"
  c.lineJoin = "round"
  const pen = (weight: number, path: string) => {
    c.lineWidth = weight
    c.stroke(new Path2D(path))
  }
  // Aimé Leon Dore, with the fine exit strokes connecting the heavier stems.
  pen(5, "M-4 73C10 96 24 13 43 9M10 58Q17 51 55 53M49 81L69 48M72 81L91 48M94 81Q122 9 115 78Q142 7 138 76L150 55M151 67C186 53 166 29 151 53C138 83 162 98 183 56M155 33L164 22")
  pen(10, "M44 10Q37 94 51 80M69 48Q61 92 74 80M72 29L72 30M91 48L87 80M110 51L108 80M133 51Q128 90 139 76M161 46C146 46 140 92 164 80")
  c.translate(13, 0)
  pen(5, "M180 75C166 55 198 89 218 84C252 74 235 112 215 95C187 72 234 -5 217 8C191 17 178 74 208 50M222 65C257 51 235 29 221 53C211 75 225 98 249 65M274 48C255 27 233 92 261 81C277 75 273 52 268 51C259 52 272 79 291 49M294 81Q323 11 316 76L330 58")
  pen(10, "M217 12C202 33 205 68 188 80M231 46C217 46 211 92 235 80M264 46C248 46 242 92 262 80M291 48L286 80M311 51Q307 91 318 75")
  c.translate(14, 0)
  pen(5, "M347 46C309 29 380 -10 398 23C418 54 380 105 339 77M370 26Q363 69 344 86M390 68L407 52M427 48C408 27 386 92 414 81C430 75 426 52 421 51C412 52 425 79 444 49M442 78Q454 48 462 45Q454 74 477 52M476 65C511 51 489 29 475 53C461 84 487 97 506 53")
  pen(10, "M367 23C361 49 354 77 345 81M393 17C413 40 388 90 358 82M417 46C401 46 395 92 415 80M444 48L439 80M485 46C471 46 463 92 488 80")
  c.restore()
}

export function slipmat() {
  const felt = paint(768, 768, c => {
    c.fillStyle = "#161516"
    c.fillRect(0, 0, 768, 768)
    const foil = c.createLinearGradient(72, 0, 698, 0)
    foil.addColorStop(0, "#d4a669")
    foil.addColorStop(.33, "#ffe8ac")
    foil.addColorStop(.64, "#d7ae65")
    foil.addColorStop(1, "#ffdf9d")
    c.strokeStyle = foil
    c.lineWidth = 5
    c.beginPath()
    c.arc(384, 384, 368, 0, Math.PI * 2)
    c.stroke()
    c.fillStyle = "#706e70"
    technics(c, 72, 273, 624, 96)
    c.translate(768, 768)
    c.rotate(Math.PI)
    signature(c, 77, 260, 614, 119)
    grain(c, 17)
  })
  return new THREE.MeshStandardMaterial({
    map: felt, emissiveMap: felt, emissive: "#919191", roughness: .93,
  })
}
