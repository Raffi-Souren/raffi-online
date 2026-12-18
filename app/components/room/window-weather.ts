import * as THREE from "three"
import { paint, random } from "./kit"

// One textured quad per bead. Only the leading beads slide down the sash,
// so the renderer can leave the fine stationary spray on the GPU.
function wetGlass(parent: THREE.Group) {
  const rand = random(594)
  const map = paint(32, 64, c => {
    const sky = c.createLinearGradient(0, 30, 0, 62)
    sky.addColorStop(0, "#09182ca6")
    sky.addColorStop(0.38, "#46638640")
    sky.addColorStop(0.82, "#d7eeffbf")
    sky.addColorStop(1, "#1024428c")
    c.fillStyle = sky
    c.beginPath()
    c.ellipse(16, 46, 14, 16, 0, 0, 2 * Math.PI)
    c.fill()
    c.fillStyle = "#fffde7de"
    c.beginPath()
    c.ellipse(10, 37, 4, 2, -0.6, 0, 2 * Math.PI)
    c.fill()
    const trail = c.createLinearGradient(0, 0, 0, 34)
    trail.addColorStop(0, "#badbff00")
    trail.addColorStop(1, "#badbff73")
    c.fillStyle = trail
    c.fillRect(14, 0, 4, 34)
  })
  const moving = 96
  const drops = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, opacity: 0.72,
  }), 1320)
  const matrix = new THREE.Matrix4()
  const runners: { x: number; y: number; z: number; diameter: number; period: number }[] = []
  for (let i = 0; i < drops.count; i++) {
    const upper = i % 4 < 2
    const x = (i % 2 ? 0.85 : -0.85) + (rand() - 0.5) * 1.025
    const z = -0.023 - (upper ? 0.065 : 0)
    const y = 1.226 + (upper ? 1.126 : 0) + (rand() - 0.5) * 1.04
    if (i < moving) {
      runners.push({ x, y, z, diameter: 0.003 + rand() * 0.003, period: 11_000 + rand() * 17_000 })
    } else {
      const diameter = 0.00075 + rand() ** 3 * 0.003
      drops.setMatrixAt(i, matrix.makeScale(diameter, diameter * 2, 1).setPosition(x, y, z))
    }
  }
  function tick(time: number) {
    for (let i = 0; i < moving; i++) {
      const { x, y, z, diameter, period } = runners[i]
      // Pause, gather, then run. Both ends of the path hide under the rails.
      const phase = (time / period + i * 0.618) % 1
      const t = phase - Math.sin(phase * 8 * Math.PI) / (8 * Math.PI)
      const bottom = i % 4 < 2 ? 1.832 : 0.706
      const height = bottom + (y - bottom + 1.04 * (1 - t)) % 1.04
      drops.setMatrixAt(i, matrix.makeScale(diameter, diameter * 3, 1).setPosition(x, height, z))
    }
    drops.instanceMatrix.clearUpdateRanges()
    drops.instanceMatrix.addUpdateRange(0, moving * 16)
    drops.instanceMatrix.needsUpdate = true
  }
  tick(0)
  parent.add(drops)
  return { drops, tick }
}

export function windowWeather(parent: THREE.Group, sky: THREE.MeshBasicMaterial, requestFrame: () => void) {
  let glass: ReturnType<typeof wetGlass> | undefined
  const preview = new URLSearchParams(location.search).get("roomRain") === "1"
  const lifetime = new AbortController()
  let timer: number | undefined
  let pending: AbortController | undefined
  function suspend() {
    window.clearTimeout(timer)
    pending?.abort()
  }
  async function refresh() {
    suspend()
    if (lifetime.signal.aborted || document.hidden) return
    const request = new AbortController()
    pending = request
    const rain = preview || await fetch("/api/room-weather", { signal: request.signal })
      .then(response => response.ok ? response.json() : null)
      .then(report => report?.rain === true)
      .catch(() => false)
    if (request.signal.aborted || document.hidden) return
    if (!preview) timer = window.setTimeout(refresh, 600_000)
    if (rain === !!glass?.drops.visible) return
    glass ??= wetGlass(parent)
    glass.drops.visible = rain
    sky.color.set(rain ? "#b5cdea" : "#ffffff")
    requestFrame()
  }
  // Add the instances only after static room geometry has been batched.
  queueMicrotask(refresh)
  document.addEventListener("visibilitychange", refresh, { signal: lifetime.signal })
  sky.addEventListener("dispose", () => {
    lifetime.abort()
    suspend()
  })
  return (time: number, glint: number) => {
    if (!glass?.drops.visible) return
    glass.tick(time)
    glass.drops.material.opacity = 0.72 + 0.2 * glint
  }
}
