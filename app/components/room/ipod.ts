import * as THREE from "three"
import { box, cylinder, face, group, paint } from "./kit"

export type PodKey = "menu" | "prev" | "next" | "play" | "center"
export interface PodDisplay {
  title: string
  artist: string
  index: number
  total: number
  playing: boolean
  status: string
  elapsed: number
  duration: number
  volume: number
  page: "track" | "list" | "volume"
  rows: string[]
}

// Both the camera and the pick ray use the same player-local coordinates.
export const POD_WHEEL = { y: -0.026, z: 0.0165, radius: 0.03, center: 0.011 }
export const POD_LCD = { y: 0.033, z: 0.0156, width: 0.064, height: 0.048 }

type Context = CanvasRenderingContext2D
const ink = "#102633"
const mint = "#daefec"
const font = (size: number) => `bold ${size}px Arial, sans-serif`

function stamp(seconds: number) {
  const t = Math.max(0, Math.floor(seconds || 0))
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0")
}

function drawTitle(c: Context, title: string) {
  // Prefer two large lines, allowing a third on the longer DJ sets.
  for (const size of [63, 56, 48, 42]) {
    c.font = font(size)
    const lines: string[] = []
    let line = ""
    for (const word of title.split(/\s+/)) {
      const next = line ? line + " " + word : word
      if (line && c.measureText(next).width > 600) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
    if (lines.length > (size > 48 ? 2 : 3) && size > 42) continue
    if (lines.length > 3) lines.splice(2, lines.length, lines.slice(2).join(" "))
    lines.forEach((text, i) => c.fillText(text, 320, 192 + (i - (lines.length - 1) / 2) * (size + 2), 600))
    return
  }
}

function drawLCD(c: Context, d: PodDisplay) {
  const bg = c.createLinearGradient(0, 0, 0, 480)
  bg.addColorStop(0, "#bbdcd9")
  bg.addColorStop(0.3, mint)
  bg.addColorStop(1, "#b6d6d7")
  c.fillStyle = bg
  c.fillRect(0, 0, 640, 480)
  c.textAlign = "center"
  c.textBaseline = "middle"
  c.fillStyle = ink
  c.font = font(45)
  const heading = d.page === "volume" ? "Volume" : d.status || "Now playing"
  c.fillText(heading, 320, 44, 350)
  c.fillRect(0, 84, 640, 5)
  c.font = font(36)
  c.fillText((d.index + 1) + "/" + d.total, 70, 44, 117)
  if (d.playing) {
    c.beginPath()
    c.moveTo(551, 21)
    c.lineTo(591, 43)
    c.lineTo(551, 65)
    c.fill()
  } else {
    for (const x of [548, 574]) c.fillRect(x, 22, 14, 42)
  }

  if (d.page === "list") {
    d.rows.forEach((text, i) => {
      const y = 154 + i * 130
      c.textAlign = "left"
      c.font = font(i === 1 ? 49 : 45)
      c.fillStyle = ink
      if (i === 1) {
        c.fillRect(0, y - 65, 640, 130)
        c.fillStyle = mint
        c.fillText("›", 587, y)
      }
      while (text.length > 1 && c.measureText(text).width > 532) text = text.slice(0, -2) + "…"
      c.fillText(text, 28, y)
    })
  } else if (d.page === "volume") {
    const volume = Math.max(0, Math.min(100, Math.round(d.volume)))
    c.font = font(108)
    c.fillText(volume + "%", 320, 210)
    for (let i = 0; i < 20; i++) {
      c.fillStyle = i * 5 < volume ? ink : "#96b8bb"
      c.fillRect(42 + i * 28, 311, 23, 74)
    }
  } else {
    drawTitle(c, d.title)
    c.font = font(44)
    c.fillText(d.artist, 320, 314, 595)
    c.strokeStyle = ink
    c.lineWidth = 5
    c.strokeRect(31, 363, 578, 29)
    if (d.duration > 0) c.fillRect(31, 363, 578 * THREE.MathUtils.clamp(d.elapsed / d.duration, 0, 1), 29)
    c.font = font(40)
    c.textAlign = "left"
    c.fillText(stamp(d.elapsed), 28, 438)
    c.textAlign = "right"
    c.fillText(d.duration > 0 ? stamp(d.duration) : "–:––", 612, 438)
  }
}

function drawWheel(c: Context, key?: PodKey, pressed = false) {
  c.save()
  c.translate(256, 256)
  const finish = c.createLinearGradient(-110, -256, 110, 256)
  finish.addColorStop(0, "#a3a7ac")
  finish.addColorStop(0.48, "#909499")
  finish.addColorStop(1, "#767c81")
  c.fillStyle = finish
  c.fillRect(-256, -256, 512, 512)
  if (key && key !== "center") {
    const angle = { menu: -1, prev: 2, next: 0, play: 1 }[key] * Math.PI / 2
    c.fillStyle = pressed ? "#254460" : "#5e788e"
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, 256, angle - Math.PI / 4, angle + Math.PI / 4)
    c.fill()
  }
  c.fillStyle = "#ffffff"
  c.shadowColor = "#343b44"
  c.shadowBlur = 3
  c.shadowOffsetY = 1
  c.font = font(40)
  c.textAlign = "center"
  c.fillText("MENU", 0, -161)
  function triangle(x: number, y: number) {
    c.beginPath()
    c.moveTo(x, y - 21)
    c.lineTo(x + 30, y)
    c.lineTo(x, y + 21)
    c.fill()
  }
  triangle(-34, 175)
  c.fillRect(5, 154, 10, 42)
  c.fillRect(23, 154, 10, 42)
  for (const direction of [-1, 1]) {
    c.save()
    c.scale(direction, 1)
    triangle(139, 0)
    triangle(166, 0)
    c.fillRect(197, -21, 10, 42)
    c.restore()
  }
  c.restore()
}

interface PodControls {
  update(display: PodDisplay): boolean
  highlight(key: PodKey | undefined, pressed: boolean): void
}

const controls = new WeakMap<THREE.Object3D, PodControls>()

export function podControls(player: THREE.Object3D) {
  return controls.get(player)!
}

export function buildPod(dock: THREE.Group, silver: THREE.Material) {
  const player = group(dock, 0, 0.092, -0.005, "clickwheel")
  player.rotation.x = -0.17
  const white = new THREE.MeshStandardMaterial({ color: "#fffefa", roughness: 0.29, emissive: "#585857" })
  box(player, 0, 0, 0, 0.08, 0.135, 0.023, silver, 0.009)
  box(player, 0, 0, 0.01, 0.078, 0.133, 0.01, white, 0.005)
  box(player, -0.019, 0.0674, 0, 0.014, 0.001, 0.004, "#c8c6c1")
  cylinder(player, 0.022, 0.0675, 0, 0.0023, 0.0003, "#292834")

  const lcd = paint(640, 480, (c) => {
    c.fillStyle = mint
    c.fillRect(0, 0, 640, 480)
    c.font = font(88)
    c.fillStyle = ink
    c.textAlign = "center"
    c.fillText("iPod", 320, 270)
  })
  const screen = POD_LCD
  box(player, 0, screen.y, 0.0149, 0.066, 0.05, 0.001, "#414950", 0.0005)
  face(player, 0, screen.y, screen.z, screen.width, screen.height, new THREE.MeshBasicMaterial({ map: lcd }))

  const wheel = paint(512, 512, drawWheel)
  const { y, z, radius, center } = POD_WHEEL
  cylinder(player, 0, y, z - 0.001, radius + 0.0006, 0.0017, "#73777d", 72).rotation.x = Math.PI / 2
  const dial = new THREE.Mesh(new THREE.CircleGeometry(radius, 72), new THREE.MeshBasicMaterial({ map: wheel }))
  dial.position.set(0, y, z)
  player.add(dial)
  const button = white.clone()
  cylinder(player, 0, y, z + 0.0001, center + 0.0006, 0.0005, "#727478", 52).rotation.x = Math.PI / 2
  cylinder(player, 0, y, z + 0.0005, center, 0.0012, button, 52).rotation.x = Math.PI / 2

  // Bake keeps these material maps. Only upload new pixels on a visible change.
  let lastFrame = ""
  let hover: PodKey | undefined
  let down = false
  controls.set(player, {
    update(display) {
      const d = { ...display, elapsed: Math.floor(display.elapsed), duration: Math.floor(display.duration) }
      const frame = JSON.stringify(d)
      if (frame === lastFrame) return false
      lastFrame = frame
      drawLCD(lcd.image.getContext("2d")!, d)
      lcd.needsUpdate = true
      return true
    },
    highlight(key, pressed) {
      if (hover === key && down === pressed) return
      hover = key
      down = pressed
      button.color.set(key === "center" ? (pressed ? "#486e94" : "#96d0ff") : "#fffefa")
      button.emissive.set(key === "center" ? (pressed ? "#142838" : "#2e6588") : "#585857")
      drawWheel(wheel.image.getContext("2d")!, key, pressed)
      wheel.needsUpdate = true
    },
  })
}
