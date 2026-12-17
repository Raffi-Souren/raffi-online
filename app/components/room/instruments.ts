import * as THREE from "three"
import { deckKey, faderOffset, mixerVolume, rotationDelta, scratchTurn, SPINDLE_X, wheelKey, type DeckSide as Side } from "@/lib/room-engine"
import { POD_WHEEL, podControls, type PodDisplay, type PodKey } from "./ipod"
import { makeScratch } from "./scratch"

type Finger = { x: number; y: number }

export interface InstrumentControls {
  volume: number
  master: number
  playing: Side | null
  loaded: Side | null
  transport(side: Side, key: "start-stop"): void
  fader(volume: number): void
  key(key: PodKey): void
  turn(steps: number): void
  hold(side: Side): (radians: number) => void
  cue(side?: Side, radians?: number): void
}

const angle = (p: Finger) => Math.atan2(p.y, p.x)

export function instruments(
  player: THREE.Object3D,
  discs: THREE.Object3D[],
  controls: () => InstrumentControls,
  redraw: () => void,
  reduced: boolean,
) {
  const lcd = podControls(player)
  const scratch = makeScratch()
  const wheelPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -POD_WHEEL.z).applyMatrix4(player.matrixWorld)
  const centers = discs.map((d) => d.getWorldPosition(new THREE.Vector3()))
  const vinylPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -centers[0].y - 0.004)
  const keysPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -centers[0].y + 0.018)
  const mixerX = (centers[0].x + centers[1].x) / 2 - SPINDLE_X
  const point = new THREE.Vector3()
  function wheel(ray: THREE.Ray) {
    if (!ray.intersectPlane(wheelPlane, point)) return
    player.worldToLocal(point)
    return { x: point.x / POD_WHEEL.radius, y: (POD_WHEEL.y - point.y) / POD_WHEEL.radius }
  }
  // Intersect the physical plane rather than a circle in screen pixels. The
  // projected ellipse changes with the camera, especially in portrait.
  function vinyl(ray: THREE.Ray, side: Side) {
    if (!ray.intersectPlane(vinylPlane, point)) return
    const c = centers[side]
    return { x: (point.x - c.x) / 0.151, y: (point.z - c.z) / 0.151 }
  }
  function transport(ray: THREE.Ray) {
    if (!ray.intersectPlane(keysPlane, point)) return
    for (const side of [0, 1] as const) {
      const key = deckKey(point.x - centers[side].x, point.z - centers[side].z)
      if (key) return { side, key } as const
    }
  }
  function faderX(ray: THREE.Ray, held = false) {
    if (!ray.intersectPlane(vinylPlane, point)) return
    const x = point.x - mixerX
    if (held || (Math.abs(x) <= 0.1 && Math.abs(point.z - centers[0].z - 0.187) <= 0.047)) return x
  }
  function hit(ray: THREE.Ray) {
    for (const side of [0, 1] as const) {
      const p = vinyl(ray, side)
      if (p && Math.hypot(p.x, p.y) <= 1.04) return { side, p }
    }
  }

  let lastKey: PodKey | undefined
  let pressing = false
  function highlight(key?: PodKey, pressed = false) {
    if (key === lastKey && pressing === pressed) return
    lcd.highlight(key, pressed)
    lastKey = key
    pressing = pressed
    redraw()
  }
  type Dial = { kind: "wheel"; key: PodKey; swept: number; remainder: number }
  type RecordGrip = { kind: "record"; side: Side; turn: number; linear: boolean; axis?: "x" | "y"; release: (turn: number) => void }
  type Transport = { kind: "transport"; side: Side; key: "start-stop"; over: boolean }
  type Fader = { kind: "fader"; volume: number; offset: number }
  let grip: ((Dial | RecordGrip) & { p: Finger; time: number; moved: boolean }) | Transport | Fader | undefined
  let stroke: { side: Side; start: number; previous: number } | undefined

  function endStroke() {
    if (!stroke) return
    discs[stroke.side].rotation.y += stroke.previous
    stroke = undefined
    scratch.release()
    redraw()
  }

  function begin(ray: THREE.Ray, pod: boolean, time: number) {
    endStroke()
    if (pod) {
      const p = wheel(ray)
      const key = p && wheelKey(p.x, p.y)
      if (!p || !key) return false
      highlight(key, true)
      grip = { kind: "wheel", p, time, key, moved: false, swept: 0, remainder: 0 }
    } else {
      const x = faderX(ray)
      if (x !== undefined) {
        const { master, fader } = controls()
        const offset = faderOffset(x, master)
        const volume = mixerVolume(x - offset)
        grip = { kind: "fader", volume, offset }
        if (volume !== master) fader(volume)
        return true
      }
      const vinylHit = hit(ray)
      if (!vinylHit) {
        const button = transport(ray)
        if (!button) return false
        grip = { kind: "transport", ...button, over: true }
        redraw()
        return true
      }
      const { p, side } = vinylHit
      const release = controls().hold(side)
      scratch.grab(side, controls().volume)
      grip = { kind: "record", p, time, side, moved: false, turn: 0, linear: Math.hypot(p.x, p.y) < 0.36, release }
      controls().cue(side, 0)
    }
    return true
  }

  function drag(ray: THREE.Ray, time: number) {
    if (!grip) return
    const g = grip
    if (g.kind === "transport") {
      const button = transport(ray)
      const over = button?.side === g.side
      if (over !== g.over) {
        g.over = over
        redraw()
      }
      return
    }
    if (g.kind === "fader") {
      const x = faderX(ray, true)
      if (x === undefined) return
      const volume = mixerVolume(x - g.offset)
      if (volume !== g.volume) {
        g.volume = volume
        controls().fader(volume)
      }
      return
    }
    const p = g.kind === "wheel" ? wheel(ray) : vinyl(ray, g.side)
    if (!p) return
    const dt = Math.max(4, time - g.time)
    const before = g.p
    g.p = p
    g.time = time
    if (g.kind === "wheel") {
      const r = Math.hypot(p.x, p.y)
      if (r > 1.45) g.moved = true
      if (g.key === "center") {
        if (r > 0.5) g.moved = true
        return
      }
      const key = wheelKey(p.x, p.y)
      highlight(key, true)
      if (r < 0.37 || Math.hypot(before.x, before.y) < 0.37) {
        g.moved = true
        return
      }
      const delta = rotationDelta(angle(before), angle(p))
      g.swept += Math.abs(delta)
      g.remainder += delta
      if (g.swept > 0.15) g.moved = true
      const notch = Math.PI / 8
      const steps = Math.trunc(g.remainder / notch)
      if (steps) {
        controls().turn(steps)
        g.remainder -= steps * notch
      }
      return
    }
    // A push across the label has no bearing. Lock the dominant axis for
    // the stroke so a diagonal drag can't cancel its own return movement.
    if (g.linear && !g.axis) {
      const dx = Math.abs(p.x - before.x), dy = Math.abs(p.y - before.y)
      if (Math.max(dx, dy) < .02) {
        g.p = before
        return
      }
      g.axis = dx >= dy ? "x" : "y"
    }
    const delta = scratchTurn(before, p, g.axis)
    if (Math.abs(delta) < 0.0001) return
    g.turn += delta
    if (Math.abs(g.turn) > 0.035) g.moved = true
    discs[g.side].rotation.y -= delta
    scratch.move(delta, dt)
    controls().cue(g.side, g.turn)
    redraw()
  }

  function finish(cancelled: boolean) {
    const g = grip
    grip = undefined
    highlight()
    if (!g) return
    if (g.kind === "fader") return
    if (g.kind === "transport") {
      redraw()
      if (!cancelled && g.over) controls().transport(g.side, g.key)
      return
    }
    if (g.kind === "wheel") {
      if (!cancelled && !g.moved) controls().key(g.key)
      return
    }
    if (cancelled) {
      discs[g.side].rotation.y += g.turn
      redraw()
    }
    g.release(cancelled ? 0 : g.turn)
    controls().cue()
    if (!cancelled && !g.moved && !reduced) {
      stroke = { side: g.side, start: performance.now(), previous: 0 }
      redraw()
    } else scratch.release()
  }

  function tick(now: number, spin: number, elapsed: number) {
    const side = controls().playing
    if (spin && side !== null && (grip?.kind !== "record" || grip.side !== side)) discs[side].rotation.y -= spin
    if (!stroke) return false
    const t = THREE.MathUtils.clamp((now - stroke.start) / 260, 0, 1)
    const offset = Math.sin(t * Math.PI) * 0.88
    const delta = offset - stroke.previous
    discs[stroke.side].rotation.y -= delta
    stroke.previous = offset
    scratch.move(delta, elapsed)
    if (t === 1) endStroke()
    return !!stroke
  }

  function cancel() {
    finish(true)
    endStroke()
  }
  return {
    begin, drag, finish, tick, cancel,
    pressedDeck: () => grip?.kind === "transport" && grip.over ? grip.side : null,
    hover(ray: THREE.Ray, pod: boolean) {
      if (!pod) {
        if (faderX(ray) !== undefined) return "ew-resize"
        if (hit(ray)) return "grab"
        if (transport(ray)) return "pointer"
        return
      }
      const p = wheel(ray)
      const key = p && wheelKey(p.x, p.y)
      highlight(key)
      if (key) return "pointer"
    },
    clearHover: () => highlight(),
    screen(display: PodDisplay) {
      if (lcd.update(display)) redraw()
    },
    nudge(side: Side, direction: number) {
      if (grip) return
      endStroke()
      const release = controls().hold(side)
      scratch.grab(side, controls().volume)
      const delta = direction * Math.PI / 2
      discs[side].rotation.y -= delta
      scratch.move(delta, 115)
      release(delta)
      redraw()
    },
    dispose() {
      cancel()
      scratch.dispose()
    },
  }
}
