import { readGameStorage } from "@/lib/game-utils"
import { LOFT_KEY, LOFT_PRINT, readLoft, readLoftPrint } from "@/public/world/game/loft-keeper-core.js"

// Keep the Room independent of the city's renderer. Pre-photo visits also
// earn a print, and can develop a photograph by calling the birds again.
export function shelfPrint() {
  if (!readLoft(readGameStorage(LOFT_KEY)).called) return null
  return { photo: readLoftPrint(readGameStorage(LOFT_PRINT)) }
}

type Print = NonNullable<ReturnType<typeof shelfPrint>>

// The same paper negative is used for the model and the handheld close-up.
export function paintPrint(c: CanvasRenderingContext2D, { photo }: Print, developed?: () => void) {
  c.fillStyle = "#fff5d9"
  c.fillRect(0, 0, 352, 316)
  c.fillStyle = "#224865"
  c.fillRect(16, 16, 320, 240)
  c.fillStyle = "#f5ad45"
  c.beginPath()
  c.arc(171, 123, 85, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = "#55aab0"
  c.fill(new Path2D("M160 146Q181 57 253 36L225 77 247 68 214 103 230 97 184 147Z"))
  c.fillStyle = "#fff5db"
  c.fill(new Path2D("M144 133Q120 55 50 49L91 96 61 81 101 121 86 116 134 151 70 199 128 188 133 195 167 166Q215 166 227 127L255 117 228 111Q215 91 196 108L178 127Z"))
  c.fillStyle = "#162e47"
  c.fillRect(213, 111, 6, 6)
  c.fillStyle = "#fff5db"
  c.textAlign = "center"
  c.font = "bold 17px sans-serif"
  c.fillText("W I L L O W   P L A C E", 172, 237)
  c.fillStyle = "#162e47"
  c.font = "italic bold 30px Georgia, serif"
  c.fillText("Blue Loft", 173, 295)
  if (!photo) return
  const image = new Image()
  image.onload = () => {
    if (image.naturalWidth !== 320 || image.naturalHeight !== 240) return
    c.drawImage(image, 16, 16)
    const date = new Date(photo.taken).toLocaleDateString("en-US", {
      timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric",
    })
    c.fillStyle = "#fff5d9"
    c.fillRect(0, 258, 352, 58)
    c.fillStyle = "#172f4a"
    c.textAlign = "left"
    c.font = "italic bold 30px Georgia, serif"
    c.fillText("Blue Loft", 18, 295)
    c.textAlign = "right"
    c.font = "bold 17px monospace"
    c.fillText(date.toUpperCase(), 334, 292, 170)
    developed?.()
  }
  image.src = photo.jpeg
}
