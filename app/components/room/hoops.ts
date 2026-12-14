import * as THREE from "three"
import { advance, ballStart, launch, SHOTS, type Flight } from "@/lib/hoops-engine"
import { readBest, submitBest } from "@/lib/personal-bests"
import { box, face, paint, radial } from "./kit"
import { buildBall, buildHoop } from "./hoop"

export const COURT_X = -1.98
const GAME = "room-hoops"
export type Round = { shots: number; score: number; best: number; message: string; finished: boolean }

// Painted labels and a live display share a single texture on the wall.
export function buildCourt(wall: THREE.Group, requestFrame: () => void) {
  buildHoop(wall, requestFrame)
  box(wall, 0, 1.398, 0.031, 0.928, 0.294, 0.058, "#261f1b", 0.014)
  const map = paint(960, 288, () => {})
  const context: CanvasRenderingContext2D = map.image.getContext("2d")!
  face(wall, 0, 1.398, 0.061, 0.906, 0.272, new THREE.MeshBasicMaterial({ map }))
  function display({ shots, score, best }: Round) {
    const c = context
    c.fillStyle = "#181719"
    c.fillRect(0, 0, 960, 288)
    c.strokeStyle = "#876d4f"
    c.lineWidth = 4
    c.strokeRect(10, 10, 940, 268)
    c.textAlign = "center"
    const values = [score, SHOTS - shots, best]
    for (const index of [0, 1, 2]) {
      const title = ["SCORE", "SHOTS LEFT", "BEST"][index]
      const x = 160 + 320 * index
      c.fillStyle = "#ead8b4"
      c.font = "bold 37px Arial"
      c.fillText(title, x, 73)
      c.fillStyle = index === 1 ? "#ffca62" : "#ff653c"
      c.shadowBlur = 17
      c.shadowColor = c.fillStyle
      c.font = "bold 160px monospace"
      c.fillText(String(values[index]).padStart(2, "0"), x, 224)
      c.shadowBlur = 0
    }
    map.needsUpdate = true
  }
  return { wall, display, net: wall.getObjectByName("hoopNet")! }
}

// The player, net, guide and ball use the same wall-local coordinates as the
// collision simulation. Only score changes cross the boundary into React.
export function hoops(
  { wall, display, net }: ReturnType<typeof buildCourt>,
  report: (round: Round) => void,
  draw: () => void,
  reduced: boolean,
) {
  const ball = buildBall()
  ball.visible = false
  const guide = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({
    color: 0xffdf90, transparent: true, opacity: 0.86, depthTest: false,
  }), 12)
  guide.frustumCulled = false
  guide.visible = false
  guide.renderOrder = 3
  const shade = new THREE.MeshBasicMaterial({
    color: 0x130b05, map: radial(), transparent: true, depthWrite: false,
  })
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(), shade)
  contact.visible = false
  wall.add(ball, guide, contact)
  const target = new THREE.Vector3()
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.39).applyMatrix4(wall.matrixWorld)
  const round: Round = { shots: 0, score: 0, best: readBest(GAME) || 0, message: "", finished: false }
  let flight: Flight | undefined
  let aimX = 0, aimY = 2.08, scoredAt = 0, lastTick = 0, offset = 0
  function notify(message: string) {
    round.message = message
    display(round)
    report({ ...round })
  }
  function ready() {
    const start = ballStart(round.shots)
    ball.position.copy(start)
    ball.rotation.set(-0.24, -0.35, 0.3)
    net.scale.y = 1
    net.rotation.x = 0
    aimX = start.x
    aimY = 2.08
    if (reduced) offset = start.x
  }
  ready()
  notify("")
  function reset() {
    if (flight) return
    round.score = 0
    round.shots = 0
    round.finished = false
    ball.visible = true
    ready()
    notify("")
    draw()
  }
  function guideShot() {
    if (flight || round.finished) return
    const arc = launch(round.shots, aimX, aimY)
    const matrix = new THREE.Matrix4()
    for (let i = 0; i < guide.count; i++) {
      advance(arc, 0.066)
      guide.setMatrixAt(i, matrix.makeTranslation(arc.x, arc.y, arc.z))
    }
    guide.instanceMatrix.needsUpdate = true
    guide.visible = true
    draw()
  }
  function aim(ray: THREE.Ray) {
    if (flight || round.finished || !ray.intersectPlane(plane, target)) return
    wall.worldToLocal(target)
    aimX = THREE.MathUtils.clamp(target.x, -1.15, 1.15)
    aimY = target.y
    guideShot()
  }
  function cancel() {
    if (guide.visible) {
      guide.visible = false
      draw()
    }
  }
  function shoot() {
    cancel()
    if (flight || round.finished || aimY < 1.33) return
    flight = launch(round.shots, aimX, aimY)
    round.shots++
    lastTick = performance.now()
    notify("")
    draw()
  }
  function key(key: string) {
    if (key === " " || key === "Enter") return round.finished ? reset() : shoot()
    if (flight || round.finished) return
    if (key === "ArrowLeft") aimX -= 0.06
    if (key === "ArrowRight") aimX += 0.06
    if (key === "ArrowUp") aimY += 0.06
    if (key === "ArrowDown") aimY -= 0.06
    aimX = THREE.MathUtils.clamp(aimX, -1, 1)
    aimY = THREE.MathUtils.clamp(aimY, 1.5, 2.68)
    guideShot()
  }
  function tick(now: number, elapsed: number) {
    if (flight) {
      const f = flight
      const previous = f.points
      advance(f, Math.min(0.1, (now - lastTick) / 1000))
      lastTick = now
      ball.position.copy(f)
      // As a shot approaches the backboard the contact shadow tightens
      // and the spin follows the direction of travel.
      ball.rotation.x = f.time * 6.8 - 0.24
      ball.rotation.z = 0.3 - f.vx * f.time * 1.75
      contact.visible = f.z < 0.85
      shade.opacity = Math.max(0, (0.85 - f.z) * 0.86)
      contact.position.set(f.x + f.z * 0.16, f.y - f.z * 0.23, 0.085)
      contact.scale.setScalar(0.25 + f.z * 0.67)
      if (f.points && !previous) {
        scoredAt = f.time
        round.score += f.points
        round.best = submitBest(GAME, round.score, "high").best ?? round.score
        notify(f.points === 3 ? "+3  Swish" : f.bank ? "+2  Off the glass" : "+2  Rolled in")
      }
      if (f.points && !reduced) {
        const t = f.time - scoredAt
        net.scale.y = 1 + Math.sin(t * 21) * 0.23 * Math.exp(-6 * t)
        net.rotation.x = Math.sin(t * 16) * 0.29 * Math.exp(-5 * t)
      }
      if (f.done) {
        flight = undefined
        contact.visible = false
        round.finished = round.shots === SHOTS
        ready()
        ball.visible = !round.finished
        notify(f.points ? round.message : "Miss")
      }
    }
    // Shift the shooting spot a little further each time, so the aim changes.
    const x = ballStart(flight ? round.shots - 1 : round.shots).x
    if (Math.abs(offset - x) > 0.001) offset = THREE.MathUtils.damp(offset, x, 13, elapsed / 1000)
    else offset = x
    return !!flight || offset !== x
  }
  return {
    aim, key, shoot, tick, cancel, reset,
    get offset() { return offset },
    show(active: boolean) {
      ball.visible = active && !round.finished
      if (active) lastTick = performance.now()
      else {
        contact.visible = false
        cancel()
      }
    },
  }
}
