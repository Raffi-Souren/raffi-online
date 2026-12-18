import { tapePose, type HicksTape } from "@/public/world/game/hicks-tape-core.js"
import { random } from "./kit"

// An overhead cable-TV reconstruction. Use the actual 10 Hz driving line,
// including the brake pedal, without starting a second World renderer.
export function hicksPicture(canvas: HTMLCanvasElement, tape: HicksTape | null) {
  const c = canvas.getContext("2d")
  if (!c) return
  const paper = document.createElement("canvas")
  paper.width = 800
  paper.height = 600
  const g = paper.getContext("2d")!
  const rand = random(1883)
  const x = (metres: number) => 105 + metres * 6.1
  const y = (metres: number) => 295 - metres * 6.1
  function dot(cx: number, cy: number, radius: number, color: string) {
    g.beginPath()
    g.arc(cx, cy, radius, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
  }
  const river = g.createLinearGradient(0, 135, 730, 510)
  river.addColorStop(0, "#1a5561")
  river.addColorStop(1, "#072535")
  g.fillStyle = river
  g.fillRect(0, 0, 800, 600)
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = i % 3 ? "#8bebce24" : "#00172555"
    g.fillRect(rand() * 800, rand() * 600, rand() * 27, 1 + rand())
  }
  // Timber piers, mooring lights and a pair of warehouse roofs.
  for (const row of [0, 1]) {
    g.save()
    if (row) { g.translate(0, 590); g.scale(1, -1) }
    for (let i = 0; i < 4; i++) {
      const px = i * 118 - 32
      const top = i % 2 ? 95 : 133
      g.fillStyle = "#101d28"
      g.fillRect(px, top, 86, 247 - top)
      g.fillStyle = "#534d4c"
      g.fillRect(px, top, 80, 247 - top)
      for (let j = 4; j < 80; j += 6) {
        g.fillStyle = "#433d41"
        g.fillRect(px + j, top, 2, 247 - top)
      }
      if (i % 2) {
        g.fillStyle = "#203142"
        g.fillRect(px + 8, top + 7, 64, 114)
        g.fillStyle = "#975945"
        g.fillRect(px + 9, top + 7, 31, 110)
        g.fillStyle = "#52383b"
        g.fillRect(px + 40, top + 7, 29, 110)
        for (let j = 0; j < 4; j++) {
          g.fillStyle = "#e8af79"
          g.fillRect(px + 21, top + 19 + 24 * j, 9, 11)
        }
      }
      for (const a of [px + 3, px + 77]) dot(a, top + 2, 2.4, "#ffd398")
    }
    g.restore()
  }
  const apex = x(81)
  for (const [width, color] of [[14, "#081d27"], [10, "#9a805d"], [8, "#333442"]] as const) {
    g.fillStyle = color
    g.fillRect(0, y(6) - width, apex, 73.2 + 2 * width)
    dot(apex, y(0), 17 * 6.1 + width, color)
  }
  for (let i = 0; i < 2000; i++) {
    g.fillStyle = i % 4 ? "#0002" : "#fffaee17"
    g.fillRect(rand() * 670, 254 + rand() * 82, 1 + rand() * 2, 1)
  }
  g.fillStyle = "#e7b260b0"
  for (let i = 0; i < 484; i += 30) g.fillRect(i, 294, 16, 2)
  dot(apex, 295, 32, "#ffc25a")
  dot(apex, 295, 28, "#10222b")
  dot(apex, 295, 20, "#385144")
  for (const z of [0, 49, 49.8]) {
    g.fillStyle = "#9ef7d7"
    g.fillRect(x(z), y(6), 2.6, 73)
  }
  for (const side of [-1, 1]) {
    for (let n = 1; n <= 3; n++) {
      for (let i = 0; i < n; i++) {
        g.fillStyle = "#ffc25a"
        g.fillRect(x(49 - n * 10 + i * .85), y(side * 5.6) - 4, 3, 8)
      }
    }
  }
  const shade = g.createLinearGradient(0, 0, 0, 600)
  for (const [v, color] of [[0, "#041019"], [.35, "#04101900"], [.62, "#04101900"], [1, "#041019"]] as const)
    shade.addColorStop(v, color)
  g.fillStyle = shade
  g.fillRect(0, 0, 800, 600)
  g.fillStyle = "#f7e2b5"
  g.font = "bold 22px monospace"
  g.fillText("GRID", 78, 380)
  g.fillText("EXIT", 378, 380)
  if (!tape) {
    g.fillStyle = "#fff6dd"
    g.font = "bold 34px monospace"
    g.fillText("ORBIT AMBER. RETURN CLEAN.", 63, 478)
    g.font = "26px monospace"
    g.fillText("A new best records your first tape.", 63, 525)
  }
  return (seconds: number) => {
    c.drawImage(paper, 0, 0)
    if (!tape) return
    const pose = tapePose(tape, seconds)
    c.save()
    c.lineWidth = 4
    c.lineCap = "round"
    for (let i = 1; i < tape.frames.length; i++) {
      const a = tape.frames[i - 1], b = tape.frames[i]
      if (a[0] > seconds * 1000) break
      c.strokeStyle = a[4] ? "#ff715c" : "#6dffda"
      c.beginPath()
      c.moveTo(x(a[2] / 100), y(a[1] / 100))
      if (b[0] > seconds * 1000) c.lineTo(x(pose.z), y(pose.x))
      else c.lineTo(x(b[2] / 100), y(b[1] / 100))
      c.stroke()
    }
    c.translate(x(pose.z), y(pose.x))
    c.rotate(-pose.yaw)
    const lights = c.createLinearGradient(14, 0, 67, 0)
    lights.addColorStop(0, "#fff4baaa")
    lights.addColorStop(1, "#fff4ba00")
    c.fillStyle = lights
    c.beginPath()
    c.moveTo(14, -9)
    c.lineTo(67, -24)
    c.lineTo(67, 24)
    c.lineTo(14, 9)
    c.fill()
    c.fillStyle = "#ffd685"
    c.shadowBlur = 9
    c.shadowColor = "#140a09"
    c.beginPath()
    c.roundRect(-17, -9, 34, 18, 5)
    c.fill()
    c.fillStyle = "#102137"
    c.fillRect(3, -7, 6, 14)
    c.fillRect(-12, -7, 4, 14)
    c.fillStyle = c.shadowColor = pose.brake ? "#ff4633" : "#ab3024"
    for (const side of [-1, 1]) c.fillRect(-18, 6 * side - 2, 4, 4)
    c.restore()
    c.fillStyle = pose.brake ? "#ff886d" : "#91ffdc"
    c.font = "bold 29px monospace"
    c.fillText(seconds >= tape.time ? "FINISH" : pose.brake ? "BRAKE" : seconds >= tape.split ? "EXIT" : "RUN", 55, 480)
    c.fillStyle = "#fff4df"
    c.fillText(seconds.toFixed(2) + "s", 55, 521)
    c.textAlign = "right"
    c.fillText("EXIT " + tape.split.toFixed(2) + "s", 745, 480)
    c.fillText("BEST " + tape.time.toFixed(2) + "s", 745, 521)
    c.textAlign = "left"
  }
}
