import * as THREE from "three"
import type { Track } from "@/data/audio-library"
import { downtownSide } from "@/lib/room-crate-engine"
import { opponent, playedLabel, scoreLine, whenLabel, type TeamScores } from "@/lib/sports"
import { grain, paint, random } from "./kit"

export function scoreScreen() {
  const map = paint(800, 600, () => {})
  const material = new THREE.MeshBasicMaterial({ map })
  const refresh = (teams: TeamScores[] | undefined, failed: boolean) => {
    const c = map.image.getContext("2d")!
    const bg = c.createRadialGradient(400, 300, 105, 400, 300, 505)
    bg.addColorStop(0, "#124782")
    bg.addColorStop(1, "#09162e")
    c.fillStyle = bg
    c.fillRect(0, 0, 800, 600)
    c.fillStyle = "#ffc652"
    c.fillRect(40, 97, 720, 6)
    c.font = "bold 44px monospace"
    c.fillText("RAF   /   SCORES", 46, 76)
    c.font = "bold 26px monospace"
    c.fillText("CH 07", 661, 72)
    if (!teams) c.fillText(failed ? "No signal   /   Open NEWS" : "Tuning in…", 48, 300)
    const now = Date.now()
    teams?.forEach((team, i) => {
      const game = team.live ?? team.last ?? team.next
      const y = 156 + i * 62
      c.fillStyle = i % 2 ? "#ffffff16" : "#09082544"
      c.fillRect(40, y - 41, 720, 59)
      c.font = "bold 32px monospace"
      c.fillStyle = team.live ? "#80ffac" : "#ffffda"
      c.fillText(team.name.toUpperCase(), 54, y, 180)
      if (!game) {
        c.fillText("—", 253, y)
        return
      }
      c.fillText(scoreLine(game) || "—", 251, y, 112)
      c.font = "29px monospace"
      c.fillText(opponent(game), 381, y, 210)
      const when = team.live ? game.status : team.last ? playedLabel(game.at, now) : whenLabel(game.at, now)
      c.fillText(when, 610, y, 137)
    })
    c.fillStyle = "#020a2133"
    for (let i = 0; i < 600; i += 4) c.fillRect(0, i, 800, 2)
    map.needsUpdate = true
  }
  function showFrame(picture: HTMLCanvasElement) {
    map.image.getContext("2d")!.drawImage(picture, 0, 0)
    map.needsUpdate = true
  }
  return { material, refresh, showFrame }
}

// The same block at dinner and after midnight. Keep the skyline identical
// on both sides and let the windows light up on the late cut.
function downtownPrint(c: CanvasRenderingContext2D, side: "A" | "B", track: Track) {
  const late = side === "B"
  const paper = late ? "#15233a" : "#f9e0ad"
  const ink = late ? "#ffd28a" : "#182031"
  const spot = late ? "#7bc5ce" : "#ee5c33"
  const rand = random(64)
  c.fillStyle = paper
  c.fillRect(0, 0, 512, 512)
  c.fillStyle = ink
  c.font = "bold 24px monospace"
  c.fillText(track.artist + "  /  DOWNTOWN 01", 25, 48)
  c.font = "900 55px Arial"
  c.fillText(track.title.toUpperCase(), 21, 108, 467)
  c.fillStyle = spot
  c.beginPath()
  c.arc(256, 296, 161, 0, Math.PI * 2)
  c.fill()
  c.save()
  c.clip()
  c.fillStyle = paper
  for (let y = 167; y < 310; y += 14) c.fillRect(90, y, 335, 3)
  c.fillStyle = ink
  c.font = "900 106px Arial"
  c.fillText(side, 218, 260)
  for (let x = 88; x < 418; x += 35) {
    const roof = Math.floor(273 + rand() * 74)
    c.fillStyle = "#101321"
    c.fillRect(x, roof, 36, 190)
    c.fillRect(x + 4, roof - 8, 17, 8)
    c.fillStyle = late ? ink : spot
    for (let y = roof + 8; y < 445; y += 15) {
      for (let col = 0; col < 3; col++) {
        if (rand() < (late ? 0.62 : 0.16)) c.fillRect(x + 5 + col * 10, y, 5, 8)
      }
    }
  }
  c.restore()
  c.fillStyle = ink
  c.font = "bold 20px monospace"
  c.fillText("BROOKLYN   /   33⅓ RPM   /   SIDE " + side, 26, 490)
  grain(c, 38, rand)
}

// One jacket per track, screen-printed from its id. Labels stay on the
// sleeve when flipping and the canvas is reused across the whole crate.
export function recordSleeve() {
  const map = paint(512, 512, () => {})
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissiveMap: map, emissive: 0x686160 })
  const refresh = (track: Track) => {
    const side = downtownSide(track.url)
    if (side) {
      downtownPrint(map.image.getContext("2d")!, side, track)
      map.needsUpdate = true
      return
    }
    const seed = Array.from(track.id).reduce((n, s) => (Math.imul(n, 31) + s.charCodeAt(0)) | 0, 0)
    const rand = random(seed)
    const palettes = [
      ["#ecb446", "#19181b", "#d54027"],
      ["#202f49", "#fff6cc", "#659ed3"],
      ["#e9dcc7", "#192924", "#0f927d"],
      ["#c53220", "#f4e6bc", "#241820"],
      ["#433254", "#ffba91", "#b04a49"],
      ["#93bab2", "#1f1430", "#ec5327"],
    ]
    const [paper, ink, spot] = palettes[Math.floor(rand() * palettes.length)]
    const c = map.image.getContext("2d")!
    c.fillStyle = paper
    c.fillRect(0, 0, 512, 512)
    c.strokeStyle = ink
    c.lineWidth = 3
    c.strokeRect(7, 7, 498, 498)
    c.fillStyle = ink
    c.font = "900 51px Arial"
    c.fillText(track.title.toUpperCase(), 20, 72, 469)
    c.font = "bold 30px monospace"
    c.fillText(track.artist, 23, 113, 460)
    c.save()
    c.translate(256, 309)
    c.rotate((rand() - 0.5) * 1.5)
    for (let j = 0; j < 17; j++) {
      c.beginPath()
      c.ellipse(-98 + j * 12, 0, 78 + Math.sin(j * 0.7) * 18, 163 - j * 4, rand() * 0.05, 0, Math.PI * 2)
      c.fillStyle = j % 2 ? spot : ink
      c.fill()
    }
    c.restore()
    c.fillStyle = ink
    c.font = "bold 18px monospace"
    c.fillText("R A F    •    B R O O K L Y N    N Y", 24, 487)
    grain(c, 42, rand)
    map.needsUpdate = true
  }
  return { material, refresh }
}
