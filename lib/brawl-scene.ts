import { ARENA_END, BRAWL_CREW, BRAWL_WAVES, brawlLift, type BrawlState } from "./brawl-game"
import { drawBrawler, drawPulse, drawWindup } from "./brawl-fighters"

export function drawBrawl(ctx: CanvasRenderingContext2D, game: BrawlState, width: number, height: number) {
  // Keep fighters legible in a short, wide window while retaining every combat lane.
  const worldWidth = Math.max(480, (width / height) * (width / height > 2 ? 400 : 500))
  const worldHeight = (worldWidth * height) / width
  const offsetY = worldHeight - 500
  const camera = Math.max(0, Math.min(ARENA_END - worldWidth + 70, game.player.x - worldWidth * 0.33))
  ctx.setTransform(width / worldWidth, 0, 0, height / worldHeight, 0, 0)
  ctx.clearRect(0, 0, worldWidth, worldHeight)
  const rooftop = game.wave === BRAWL_WAVES.length - 1
  const sky = ctx.createLinearGradient(0, 0, 0, worldHeight)
  sky.addColorStop(0, rooftop ? "#30254b" : "#8a87b0")
  if (rooftop) sky.addColorStop(.42, "#a36084")
  sky.addColorStop(1, rooftop ? "#ffc271" : "#f3b49a")
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, worldWidth, worldHeight)
  ctx.save()
  ctx.translate(0, offsetY)

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  const text = (label: string, x: number, y: number, size: number, color: string) => {
    ctx.font = `bold ${size}px 'Trebuchet MS', sans-serif`
    ctx.fillStyle = color
    ctx.fillText(label, x, y)
  }

  circle(worldWidth - 90 - camera * 0.03, 75, 39, "#f6d8b0")
  for (let i = -1; i < 18; i++) {
    const x = i * 120 - ((camera * 0.24) % 120)
    const towerHeight = 90 + (((i + 18) * 31) % 95)
    rect(x, 263 - towerHeight, 96, towerHeight, rooftop ? "#594569" : "#776f95")
    rect(x + 11, 252 - towerHeight, 62, 11, "#6b668a")
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        rect(x + 12 + col * 20, 276 - towerHeight + row * 26, 8, 12, rooftop ? (i + row + col) % 3 ? "#744f78" : "#ffcb89" : "#af9fae")
      }
  }

  if (rooftop) {
    const iron = "#312840"
    rect(0, 249, worldWidth, 72, "#624d73")
    for (let x = -((camera * .48) % 510); x < worldWidth + 70; x += 510) {
      for (const dx of [-22, 12]) rect(x + dx, 103, 10, 165, iron)
      for (const y of [109, 132, 201]) rect(x - 20, y, 36, 8, iron)
      ctx.strokeStyle = iron
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(x, 114)
      ctx.quadraticCurveTo(x + 255, 288, x + 510, 114)
      ctx.stroke()
      for (let j = 1; j < 17; j++) {
        const t = j / 17, top = 114 + 348 * t * (1 - t)
        rect(x + 30 * j, top, 2, 225 - top, iron)
      }
    }
    rect(0, 224, worldWidth, 11, iron)
    for (let x = 0; x < worldWidth; x += 50) circle(x, 225, 2, "#ffc387")
    rect(0, 281, worldWidth, 40, "#363048")
    rect(0, 281, worldWidth, 4, "#ed9e87")
  }
  ctx.save()
  ctx.translate(-camera, 0)
  const shopNames = [
    "Fulton St",
    "BODEGA",
    "DEEP CUTS",
    "OPEN LATE",
    "VINYL & TAPES",
    "ROOFTOP RADIO",
    "GOOD NEIGHBORS",
    "THE SOUND SYSTEM",
  ]
  const shopColors = ["#547b86", "#b87d6c", "#78728f", "#8d6375"]
  for (let i = -1; !rooftop && i < 18; i++) {
    const x = i * 270
    if (x > camera + worldWidth + 270 || x < camera - 300) continue
    const color = shopColors[((i % 4) + 4) % 4]
    rect(x, 100, 264, 222, color)
    rect(x, 92, 264, 11, "#43485f")
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < 5; col++) {
        rect(x + 18 + col * 47, 120 + row * 47, 28, 32, "#414c64")
        rect(x + 21 + col * 47, 123 + row * 47, 11, 26, "#f0ce9c")
        rect(x + 33 + col * 47, 123 + row * 47, 10, 26, "#c6ab9a")
      }
    rect(x + 12, 211, 240, 44, "#eee1be")
    text(shopNames[((i % 8) + 8) % 8], x + 23, 239, 20, "#465467")
    rect(x + 12, 255, 240, 67, "#3d445b")
    for (let j = 0; j < 8; j++) rect(x + 12 + j * 30, 255, 15, 14, "#e6a28d")
    rect(x + 163, 278, 59, 44, "#597383")
    rect(x + 17, 279, 131, 35, "#a3aea4")
    for (let record = 0; record < 3; record++) {
      circle(x + 39 + record * 43, 295, 13, "#3e455b")
      circle(x + 39 + record * 43, 295, 4, "#efbb80")
    }
    if (i % 2 === 0) {
      rect(x + 183, 75, 40, 20, "#514e66")
      rect(x + 178, 55, 50, 27, "#675a6b")
      ctx.fillStyle = "#484a60"
      ctx.beginPath()
      ctx.moveTo(x + 176, 55)
      ctx.lineTo(x + 203, 42)
      ctx.lineTo(x + 230, 55)
      ctx.fill()
    }
  }
  rect(camera, 321, worldWidth, 179, rooftop ? "#625e7b" : "#738295")
  rect(camera, 324, worldWidth, 5, "#e5cbb6")
  rect(camera, 450, worldWidth, 50, "#47566f")
  rect(camera, 447, worldWidth, 7, "#bdafae")
  ctx.strokeStyle = rooftop ? "#56536c" : "#627287"
  ctx.lineWidth = 2
  for (let i = 0; i < 43; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 110, 329)
    ctx.lineTo(i * 110 - 40, 447)
    ctx.stroke()
  }
  for (const y of [365, 403]) {
    ctx.beginPath()
    ctx.moveTo(camera, y)
    ctx.lineTo(camera + worldWidth, y)
    ctx.stroke()
  }
  if (!rooftop) for (let i = 0; i < 25; i++) rect(i * 190, 480, 87, 4, "#a8a4ad")

  // Light strings make the recovered street read as a block party.
  ctx.strokeStyle = "#4d4b65"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(camera - 40, 69)
  ctx.quadraticCurveTo(camera + worldWidth / 2, 141, camera + worldWidth + 40, 69)
  ctx.stroke()
  for (let i = 0; i < 27; i++) {
    const x = i * 180
    const local = (x - camera) / worldWidth
    const y = 69 + Math.sin(local * Math.PI) * 36
    if (local < 0 || local > 1) continue
    circle(x, y, 4.5, ["#f6d39a", "#9bd9d3", "#f4b3b5"][i % 3])
  }
  if (rooftop) {
    rect(4236, 265, 168, 59, "#191a34")
    rect(4236, 283, 168, 3, "#ff6b84")
    text("ROOF FM", 4282, 312, 15, "#ffdf82")
    for (const x of [4274, 4366]) {
      ctx.fillStyle = "#090b18"
      ctx.beginPath()
      ctx.ellipse(x, 267, 32, 12, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = "#89ead6"
      ctx.stroke()
      rect(x - 6, 265, 12, 4, "#ff897f")
    }
  }

  for (const secret of game.secrets) {
    if (secret.found) continue
    rect(secret.x - 19, secret.y - 28, 38, 28, "#795747")
    rect(secret.x - 20, secret.y - 31, 40, 5, "#caac7f")
    circle(secret.x, secret.y - 14, 10, "#252a3d")
    circle(secret.x, secret.y - 14, 3, "#f2c974")
    if (Math.abs(game.player.x - secret.x) < 100) text("Punch", secret.x - 22, secret.y - 39, 14, "#fff1bc")
  }
  for (const drop of game.healthDrops) {
    const bob = Math.sin(game.elapsed * 4) * 3
    circle(drop.x, drop.y - 14 + bob, 14, "#f3d09a")
    rect(drop.x - 3, drop.y - 23 + bob, 6, 18, "#b95273")
    rect(drop.x - 9, drop.y - 17 + bob, 18, 6, "#b95273")
  }

  drawPulse(ctx, game)
  for (const enemy of game.enemies) drawWindup(ctx, enemy, game.wave)
  const sorted = [...game.enemies, null].sort((a, b) => (a?.y ?? game.player.y) - (b?.y ?? game.player.y))
  for (const enemy of sorted) drawBrawler(ctx, game, enemy ?? undefined)

  // Nameplates double as the tell. Show them on approach, then leave the
  // melee clear until a fighter commits. Boss names stay up throughout.
  ctx.save()
  ctx.textAlign = "center"
  for (const enemy of game.enemies) {
    if (enemy.health <= 0) continue
    const { name } = BRAWL_CREW[enemy.rival]
    const x = enemy.x, y = enemy.y - brawlLift(enemy) - (enemy.boss ? 157 : 130)
    const warning = enemy.windup > 0
    const label = enemy.boss || warning || Math.abs(x - game.player.x) > 115
    const w = enemy.boss ? 72 : 54
    rect(x - w / 2, y - (label ? 17 : 0), w, label ? 24 : 7, "#201c33")
    if (label) text(warning ? name + " !" : name, x, y - 3, 14, warning ? "#ffdc64" : "#fff1d5")
    rect(x - w / 2 + 2, y + 1, (w - 4) * Math.max(0, enemy.health / enemy.maxHealth), 4, warning ? "#ff8048" : "#ffc757")
  }
  ctx.restore()
  for (const hit of game.hits) {
    ctx.globalAlpha = Math.min(1, hit.time * 2)
    const x = Math.max(camera + 3, Math.min(hit.x - 15, camera + worldWidth - hit.text.length * 12))
    const y = hit.y - (0.7 - hit.time) * 45
    text(hit.text, x + 2, y + 2, 21, "#191b39")
    text(hit.text, x, y, 21, hit.text.startsWith("+") || hit.text === "Bass!" ? "#83ffe4" : "#fff1bb")
  }
  ctx.globalAlpha = 1
  if (game.enemies.length === 0 && game.status === "playing") {
    text(
      game.wave === BRAWL_WAVES.length - 1 ? "Bring the music back!  →" : "Next block  →",
      Math.min(game.player.x + 70, ARENA_END - 202),
      rooftop ? 244 : 275,
      21,
      "#fff4cb",
    )
  }
  ctx.restore()
  ctx.restore()
}
