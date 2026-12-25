"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowDown, ArrowLeft, ArrowRight, Pause, Play } from "lucide-react"
import { useTouchControls } from "../../components/ui/useTouchControls"
import { useWindowActivity } from "../../components/ui/WindowShell"
import { createMash, stepMash, type MashInput, type MashState } from "@/lib/mash-engine"
import { drawMash } from "@/lib/mash-scene"

type Phase = "ready" | "playing" | "paused" | "result"
type Action = keyof MashInput
type Props = { extras?: ReactNode; onPlayingChange?: (playing: boolean) => void }

const ink = "#15102d"
const yellow = "#ffda56"
const pink = "#ff5272"
const cyan = "#45eeff"
const keys: Record<string, Action> = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "jump", KeyW: "jump", Space: "jump", ArrowDown: "down", KeyS: "down",
  KeyJ: "mash", KeyZ: "mash", KeyK: "mix", KeyX: "mix",
}
const controls: [Action, string, ReactNode][] = [
  ["left", "Move left", <ArrowLeft key="left" />], ["right", "Move right", <ArrowRight key="right" />],
  ["down", "Drop through platform", <ArrowDown key="down" />], ["jump", "Jump", "Jump"], ["mash", "Mash", "Mash"], ["mix", "Mix", "Mix"],
]
const button: CSSProperties = {
  display: "inline-flex", justifyContent: "center", alignItems: "center", gap: 6,
  minHeight: 44, minWidth: 44, padding: "4px 8px", color: ink, background: yellow,
  border: 0, borderRadius: 10, fontSize: 15, fontWeight: 900, cursor: "pointer", touchAction: "manipulation",
}

function guide(game: MashState) {
  const you = game.players[0]
  if (you.respawn) return "Back on the roof in 1…"
  if (you.charge === 100) return "Mix ready • Blast both sides!"
  if (you.deck === -1 && you.y > 315) return "Jump back to the roof!"
  return game.disc.wait ? "Land hits to charge Mix" : "Grab the gold vinyl to fill Mix"
}

export default function SuperMashBros({ extras, onPlayingChange }: Props = {}) {
  const { active, minimized } = useWindowActivity()
  const touch = useTouchControls()
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef(createMash())
  const [phase, setPhase] = useState<Phase>("ready")
  const current = useRef<Phase>("ready")
  const [message, setMessage] = useState("")
  const [result, setResult] = useState("")
  const [charged, setCharged] = useState(false)
  const held = useRef(new Map<string, Action>())
  const taps = useRef<MashInput>({})
  const notify = useRef(onPlayingChange)
  useEffect(() => { notify.current = onPlayingChange }, [onPlayingChange])

  const transition = useCallback((next: Phase) => {
    current.current = next
    setPhase(next)
    held.current.clear()
    taps.current = {}
    notify.current?.(next === "playing")
  }, [])

  const pause = useCallback(() => {
    if (current.current === "playing") transition("paused")
  }, [transition])

  const play = useCallback(() => {
    if (current.current !== "paused") game.current = createMash()
    transition("playing")
    canvas.current?.focus({ preventScroll: true })
  }, [transition])

  useEffect(() => {
    if (!active || minimized) pause()
  }, [active, minimized, pause])

  useEffect(() => {
    const hidden = () => { if (document.hidden) pause() }
    window.addEventListener("blur", pause)
    document.addEventListener("visibilitychange", hidden)
    return () => {
      window.removeEventListener("blur", pause)
      document.removeEventListener("visibilitychange", hidden)
      if (current.current === "playing") notify.current?.(false)
    }
  }, [pause])

  useEffect(() => {
    const screen = canvas.current
    const ctx = screen?.getContext("2d")
    if (!screen || !ctx) return
    ctx.setTransform(screen.width / 720, 0, 0, screen.height / 405, 0, 0)
    const s = game.current
    drawMash(ctx, s)
    if (phase !== "playing") return
    let frame: number
    let last = performance.now()
    let elapsed = 0
    let hint = ""
    function loop(now: number) {
      if (current.current !== "playing" || !ctx) return
      elapsed += Math.min(100, now - last) * 60 / 1000
      last = now
      while (elapsed >= 1 && s.winner === null) {
        const input = taps.current
        held.current.forEach(action => { input[action] = true })
        stepMash(s, input)
        taps.current = {}
        elapsed--
      }
      drawMash(ctx, s)
      if (s.winner !== null) {
        setResult(!s.players[0].stocks && s.players.some(p => p.stocks) ? "Off the roof!" :
          s.winner === -1 ? "Draw!" : !s.winner ? "You own the roof!" : s.players[s.winner].name + " wins!")
        transition("result")
        return
      }
      if (hint !== guide(s)) {
        hint = guide(s)
        setMessage(hint)
        setCharged(s.players[0].charge === 100)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [phase, touch, transition])

  function press(id: string, action: Action) {
    held.current.set(id, action)
    taps.current[action] = true // preserve quick taps between two simulation ticks
  }

  const playing = phase === "playing"
  return (
    <div
      data-game="super-mash-bros"
      data-phase={phase}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) pause() }}
      onKeyDown={event => {
        if (!active || minimized || event.target !== canvas.current) return
        const action = keys[event.code]
        if (event.code === "Escape" || event.code === "KeyP") {
          event.preventDefault()
          event.stopPropagation()
          if (!event.repeat) {
            if (playing) pause()
            else if (phase === "paused") play()
          }
        } else if (playing && action) {
          event.preventDefault()
          event.stopPropagation()
          if (!event.repeat) press(event.code, action)
        }
      }}
      onKeyUp={event => held.current.delete(event.code)}
      style={{
        width: "100%", height: "100%", minHeight: 0, display: "flex", flexDirection: "column",
        position: "relative", overflow: "hidden", color: "#fff4d7", background: ink,
        fontFamily: "Arial, Helvetica, sans-serif", userSelect: "none",
      }}
    >
      {playing && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "0 5px 0 10px", minHeight: 44 }}>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 800, color: charged ? yellow : "#fff4d7" }}>{message}</span>
          <button type="button" aria-label="Pause" onClick={pause} style={{ ...button, background: "#382455", color: "white" }}><Pause size={20} /></button>
        </div>
      )}
      <canvas
        ref={canvas} width={touch ? 720 : 1440} height={touch ? 405 : 810} tabIndex={playing ? 0 : -1}
        aria-label="Rooftop mixer. You wear red. Knock Pip and Rue off the decks."
        style={{ width: "100%", minHeight: 0, flex: "1 1 0", objectFit: "contain", display: "block", outline: "none", touchAction: "none" }}
      />
      {playing && (touch ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(44px, 1fr))", padding: "4px 4px 7px", gap: 3, touchAction: "none" }}>
          {controls.map(([action, label, child]) => (
            <button
              key={action} type="button" aria-label={label}
              className="active:brightness-75"
              style={{
                ...button, padding: 0, fontSize: 13, minHeight: 50, touchAction: "none", WebkitTouchCallout: "none",
                color: action === "jump" || action === "mash" || (charged && action === "mix") ? ink : "white",
                background: action === "mash" ? pink : action === "jump" ? cyan : action === "mix" && charged ? yellow : "#43345f",
              }}
              onContextMenu={event => event.preventDefault()}
              onPointerDown={event => {
                event.preventDefault()
                event.currentTarget.setPointerCapture(event.pointerId)
                press(String(event.pointerId), action)
              }}
              onPointerMove={event => {
                // Let one thumb reverse without lifting while the other keeps attacking.
                if (action !== "left" && action !== "right") return
                const id = String(event.pointerId)
                if (!held.current.has(id)) return
                const bounds = event.currentTarget.getBoundingClientRect()
                const center = action === "left" ? bounds.right + 1.5 : bounds.left - 1.5
                held.current.set(id, event.clientX < center ? "left" : "right")
              }}
              onLostPointerCapture={event => held.current.delete(String(event.pointerId))}
              onPointerCancel={event => held.current.delete(String(event.pointerId))}
              onPointerUp={event => held.current.delete(String(event.pointerId))}
              onClick={event => { if (!event.detail) taps.current[action] = true }}
            >{child}</button>
          ))}
        </div>
      ) : (
        <div style={{ padding: "7px 10px", fontSize: 13, textAlign: "center", fontWeight: 700 }}>
          ← → Move　 ↑ Jump twice　 ↓ Drop　 J Mash　 K Mix　 P Pause
        </div>
      ))}
      {!playing && (
        <div style={{ position: "absolute", inset: 0, display: "flex", overflowY: "auto", padding: 8, background: "#130d2955" }}>
          <div style={{ margin: "auto", width: "100%", maxWidth: 450, borderRadius: 15, background: "#191130f5", border: "2px solid #9961bb", padding: "12px 14px", textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 900, letterSpacing: 2, color: cyan }}>ROOF FM • BROOKLYN</div>
            <div aria-live="polite" style={{ marginTop: 4, fontSize: "clamp(22px,4vw,32px)", fontWeight: 1000, fontStyle: "italic", lineHeight: 1, textShadow: "2px 3px #b62a6b" }}>
              {phase === "paused" ? "Mix paused" : phase === "result" ? result : "Super Mash Bros"}
            </div>
            <button type="button" onClick={play} style={{ ...button, margin: "11px auto 4px", paddingInline: 22 }}>
              <Play size={17} fill={ink} />
              {phase === "paused" ? "Resume" : phase === "result" ? "Rematch" : "Start a mix"}
            </button>
            <div style={{ margin: "6px auto", fontSize: 14, lineHeight: 1.35 }}>
              You’re in red. Hold <strong style={{ color: pink }}>Mash</strong> to hit. Higher % sends a DJ farther. Last one on the roof wins.
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.4, color: "#e0cbff", marginBottom: 8 }}>
              {touch ? "Slide between arrows to turn. Jump twice to recover. ↓ drops a deck." : "← → move, ↑ double jump, ↓ drop. J to Mash, K to Mix."} Grab gold vinyl or land hits for a <strong style={{ color: yellow }}>Mix</strong> blast in both directions.
            </div>
            {extras}
          </div>
        </div>
      )}
    </div>
  )
}
