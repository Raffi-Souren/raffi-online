"use client"

import { Check, Trash2, Undo2 } from "lucide-react"
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import styles from "./TagWall.module.css"

const cans = [
  ["Ivory", "#fff6dc"], ["Black", "#101017"], ["Cherry", "#ff394b"],
  ["Taxi", "#ffcb37"], ["Mint", "#40efbb"], ["Blue", "#4076ff"], ["Orchid", "#c794ff"],
] as const
const caps = [["Fine", 10], ["Medium", 24], ["Wide", 52]] as const
type Point = { x: number; y: number }
type Stroke = { tip: HTMLCanvasElement; diameter: number; points: Point[] }

// A cloud of droplets around a denser core. Turn the stamp along each stroke
// so the overspray scatters, even on a perfectly straight line.
function nozzle(color: string) {
  const stamp = document.createElement("canvas")
  stamp.width = stamp.height = 128
  const c = stamp.getContext("2d")!
  const cloud = c.createRadialGradient(64, 64, 2, 64, 64, 48)
  cloud.addColorStop(0, color + "a0")
  cloud.addColorStop(0.6, color + "53")
  cloud.addColorStop(1, color + "00")
  c.fillStyle = cloud
  c.fillRect(0, 0, 128, 128)
  c.fillStyle = color
  for (let i = 0; i < 520; i++) {
    const a = Math.random() * 2 * Math.PI
    const r = Math.random() * 62
    const d = 0.8 + Math.random() * 2.4
    c.globalAlpha = 0.88 - r / 89
    c.fillRect(64 + r * Math.cos(a), 64 + r * Math.sin(a), d, d)
  }
  return stamp
}

function spray(canvas: HTMLCanvasElement, stroke: Stroke, index: number) {
  const c = canvas.getContext("2d")!
  const end = stroke.points[index]
  const start = stroke.points[index - 1] ?? end
  const dx = (end.x - start.x) * canvas.width
  const dy = (end.y - start.y) * canvas.height
  const size = stroke.diameter * Math.min(canvas.width, canvas.height) * 2
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (size * 0.085)))
  c.save()
  for (let i = 1; i <= steps; i++) {
    const angle = index * 2.4 + i * 1.73
    const x = start.x * canvas.width + dx * i / steps
    const y = start.y * canvas.height + dy * i / steps
    const a = Math.cos(angle), b = Math.sin(angle)
    c.setTransform(a, b, -b, a, x, y)
    c.drawImage(stroke.tip, -size / 2, -size / 2, size, size)
  }
  c.restore()
}

// Coordinates are fractions of the wall so rotating a phone keeps the tag.
// Each clear is an undoable boundary. No pixel snapshots or storage.
function redraw(canvas: HTMLCanvasElement, history: (Stroke | null)[]) {
  canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height)
  for (let i = history.lastIndexOf(null) + 1; i < history.length; i++) {
    const stroke = history[i]
    stroke?.points.forEach((_, index) => spray(canvas, stroke, index))
  }
}

function SprayHand({ color }: { color: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 76 139" aria-hidden>
      <defs>
        <linearGradient id={id + "metal"}>
          <stop stopColor="#181717" /><stop offset=".26" stopColor="#766f65" />
          <stop offset=".68" stopColor="#241f1a" /><stop offset="1" stopColor="#15120e" />
        </linearGradient>
        <radialGradient id={id + "palm"} cx=".38" cy=".68" r=".68">
          <stop stopColor="#ffe8bd" stopOpacity=".34" /><stop offset=".79" stopColor="#ffefda" stopOpacity=".7" />
          <stop offset="1" stopColor="#fffbda" stopOpacity=".91" />
        </radialGradient>
      </defs>
      <g stroke="#fff8dc9c">
        <rect x="11" y="14" width="12" height="14" rx="2" fill="#c7bdb1" />
        <path d="M1 34Q2 24 20 21T43 34V124Q42 133 22 133T1 124Z" fill={`url(#${id}metal)`} />
        <path fill={color} d="M1 34Q22 40 43 34V72L1 86Z" />
        <path d="M1 123Q22 131 43 123M1 120Q22 127 43 120M11 108H33M11 111H33" fill="none" />
        <path d="M64 88Q52 82 44 85Q43 75 35 69L8 55Q1 52 4 46Q7 42 13 44L25 48L27 36L10 18Q4 10 11 7Q16 5 21 11L34 21Q39 18 43 24Q49 23 52 30Q57 29 61 36L69 49Q73 57 68 66Z"
          strokeWidth="1.5" fill={`url(#${id}palm)`} />
        <path d="M35 22L46 36M44 25L53 37M53 31L60 41M25 48Q33 47 38 54" fill="none" />
      </g>
    </svg>
  )
}

export default function TagWall({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const wall = useRef<HTMLCanvasElement>(null)
  const cursor = useRef<HTMLSpanElement>(null)
  const history = useRef<(Stroke | null)[]>([])
  const tips = useRef<HTMLCanvasElement[]>([])
  const active = useRef<number | "keyboard">()
  const aim = useRef<Point>({ x: 0.5, y: 0.5 })
  const [color, setColor] = useState(5)
  const [cap, setCap] = useState(1)
  const [steps, setSteps] = useState(0)
  const diameter = caps[cap][1]

  useEffect(() => {
    const panel = dialog.current!
    panel.addEventListener("cancel", onClose)
    return () => panel.removeEventListener("cancel", onClose)
  }, [onClose])

  useEffect(() => {
    const panel = dialog.current!
    const canvas = wall.current!
    panel.showModal()
    canvas.focus({ preventScroll: true })
    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = canvas
      if (!w || !h) return
      const scale = Math.min(window.devicePixelRatio, 2, 4096 / Math.max(w, h))
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
      redraw(canvas, history.current)
    })
    resize.observe(canvas)
    return () => { resize.disconnect(); panel.close() }
  }, [])

  function edit(clear: boolean) {
    if (active.current !== undefined) return
    const actions = history.current
    if (clear) actions.push(null)
    else actions.pop()
    redraw(wall.current!, actions)
    setSteps(actions.length)
  }

  function point(x: number, y: number) {
    aim.current = { x, y }
    const ring = cursor.current!
    ring.hidden = false
    ring.style.left = x * 100 + "%"
    ring.style.top = y * 100 + "%"
    const stroke = history.current.at(-1)
    if (active.current === undefined || !stroke) return
    stroke.points.push(aim.current)
    spray(wall.current!, stroke, stroke.points.length - 1)
  }

  function begin(source: number | "keyboard") {
    active.current = source
    const canvas = wall.current!
    const tip = tips.current[color] ??= nozzle(cans[color][1])
    history.current.push({ tip, diameter: diameter / Math.min(canvas.clientWidth, canvas.clientHeight), points: [] })
    setSteps(history.current.length)
  }

  function pointer(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || (active.current !== undefined && active.current !== e.pointerId)) return
    if (e.type === "pointerdown") {
      if (e.button !== 0) return
      e.currentTarget.focus({ preventScroll: true })
      e.currentTarget.setPointerCapture(e.pointerId)
      begin(e.pointerId)
    }
    const rect = e.currentTarget.getBoundingClientRect()
    point((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
  }

  function drawKey(e: KeyboardEvent<HTMLCanvasElement>) {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")
    const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")
    if (!dx && !dy && e.key !== " ") return
    e.preventDefault()
    if (active.current !== undefined && active.current !== "keyboard") return
    if (e.key === " " && !e.repeat) begin("keyboard")
    const step = e.shiftKey ? 2 : 7
    point(Math.min(1, Math.max(0, aim.current.x + dx * step / e.currentTarget.clientWidth)),
      Math.min(1, Math.max(0, aim.current.y + dy * step / e.currentTarget.clientHeight)))
  }

  return (
    <dialog ref={dialog} className={styles.wall} aria-label="Spray paint"
      onKeyDown={e => {
        e.stopPropagation()
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
          e.preventDefault()
          edit(false)
        }
      }} onKeyUp={e => e.stopPropagation()}>
      <canvas ref={wall} tabIndex={0} role="application"
        aria-label="Flyer wall. Drag to spray, or aim with the arrow keys and hold Space to paint. Escape to leave and erase your drawing."
        onPointerDown={pointer} onPointerMove={pointer}
        onLostPointerCapture={e => {
          if (active.current === e.pointerId) active.current = undefined
          if (e.pointerType !== "mouse") cursor.current!.hidden = true
        }}
        onPointerLeave={() => { cursor.current!.hidden = true }}
        onKeyDown={drawKey} onKeyUp={e => {
          if (e.key === " " && active.current === "keyboard") active.current = undefined
        }}
        onBlur={() => { active.current = undefined; cursor.current!.hidden = true }}
      />
      <span hidden ref={cursor} className={styles.cursor} style={{ width: diameter, height: diameter, borderColor: cans[color][1] }}>
        <SprayHand color={cans[color][1]} />
      </span>
      <div className={styles.top}>
        <div className={styles.hint}>Drag to spray · Clears on exit</div>
        <div className={styles.caps} role="group" aria-label="Spray size">
          {caps.map(([name], i) => (
            <button key={name} type="button" aria-label={name} title={name} aria-pressed={i === cap} onClick={() => setCap(i)}>
              <span style={{ width: 6 + 6 * i, height: 6 + 6 * i }} />
            </button>
          ))}
        </div>
        <button type="button" disabled={!steps} aria-label="Undo" onClick={() => edit(false)}><Undo2 size={18} /><span>Undo</span></button>
        <button type="button" disabled={!steps || history.current.at(-1) === null} aria-label="Clear" onClick={() => edit(true)}><Trash2 size={17} /><span>Clear</span></button>
        <button type="button" className={styles.done} onClick={onClose}><Check size={17} /> Done</button>
      </div>
      <div className={styles.cans} role="group" aria-label="Paint color">
        {cans.map(([name, paint], i) => (
          <button key={name} type="button" aria-label={name} title={name} aria-pressed={i === color} onClick={() => setColor(i)}>
            <span className={styles.can} aria-hidden style={{ backgroundColor: paint, color: paint }}>
              <i /><b>BC</b>
            </span>
          </button>
        ))}
      </div>
    </dialog>
  )
}
