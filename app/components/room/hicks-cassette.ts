import * as THREE from "three"
import { HICKS_TAPE, readHicksTape } from "@/public/world/game/hicks-tape-core.js"
import { readGameStorage } from "@/lib/game-utils"
import { box, face, grain, group, paint, shadow } from "./kit"

// On top of the walnut set, next to the aerial. The wheels and hand-lettered
// masking tape share a single small texture. An unrecorded TV has no prop.
export function hicksCassette(tv: THREE.Group) {
  const tape = readHicksTape(readGameStorage(HICKS_TAPE))
  if (!tape) return
  const tapeBody = group(tv, -.162, .296, -.212, "hicksTape")
  tapeBody.userData.joint = true
  tapeBody.rotation.y = -.1
  const front = paint(564, 312, c => {
    c.fillStyle = "#1d1e21"
    c.fillRect(0, 0, 564, 312)
    for (let i = 0; i < 54; i++) {
      c.fillStyle = "#343237"
      c.fillRect(10, 8 + i * 5.5, 544, 2)
    }
    c.fillStyle = "#111114"
    c.fillRect(7, 6, 550, 44)
    c.fillRect(26, 88, 512, 163)
    for (const left of [42, 414]) {
      c.fillStyle = "#46474a"
      c.fillRect(left, 98, 108, 142)
      for (const [r, color] of [[51, "#101114"], [35, "#ddd8c4"], [22, "#262428"]] as const) {
        c.fillStyle = color
        c.beginPath()
        c.arc(left + 54, 169, r, 0, Math.PI * 2)
        c.fill()
      }
    }
    c.translate(282, 164)
    c.rotate(-.05)
    c.fillStyle = "#fff0c8"
    c.fillRect(-127, -78, 254, 156)
    c.fillStyle = "#b4472c"
    c.fillRect(-127, 48, 254, 13)
    c.textAlign = "center"
    c.fillStyle = "#292332"
    c.font = "italic bold 36px sans-serif"
    c.fillText("Hicks Hook", 0, -24, 237)
    c.font = "bold 33px monospace"
    c.fillText(tape.time.toFixed(2) + "s", 0, 23)
    grain(c, 14)
  })
  shadow(tapeBody, 0, 0, 0, .26, .052)
  box(tapeBody, 0, .052, 0, .188, .104, .025, "#18171b", .003)
  face(tapeBody, 0, .052, .0126, .186, .102, new THREE.MeshStandardMaterial({ map: front, roughness: .46 }))
}
