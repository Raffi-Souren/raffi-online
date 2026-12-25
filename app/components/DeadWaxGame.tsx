"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from "lucide-react"
import {
  DW_CHAPTERS,
  DW_H,
  DW_IDLE,
  DW_W,
  advanceStory,
  createDeadWax,
  dwCoffeeHint,
  dwPad,
  dwRecordsFound,
  retryChapter,
  skipStory,
  startDeadWax,
  stepDeadWax,
  type DwInput,
  type DwState,
} from "@/lib/dead-wax"
import { DW_PALETTE, renderDeadWax } from "@/lib/dead-wax-render"
import PersonalBestLine from "./PersonalBestLine"
import { useTouchControls } from "../../components/ui/useTouchControls"
import { useWindowActivity } from "../../components/ui/WindowShell"

const [P0, P1, P2, P3] = DW_PALETTE
const SHELL = "#101b11"
const pixelFont = "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace"

const button: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  padding: "8px 14px",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 7,
  fontFamily: pixelFont,
  fontSize: 12,
  letterSpacing: 1,
  textTransform: "uppercase",
  color: P3,
  background: P1,
  border: `2px solid ${P2}`,
  borderRadius: 4,
  cursor: "pointer",
}
const primary: CSSProperties = { ...button, color: P0, background: P3, borderColor: P3, fontWeight: 700 }

/** Keys that drive the game while it has focus. */
const GAME_KEYS = new Set([
  "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "KeyA", "KeyD", "KeyS", "KeyW",
  "Space", "KeyJ", "KeyZ", "KeyX", "KeyK", "ShiftLeft", "ShiftRight", "KeyL", "KeyC", "KeyR", "Enter",
])

function readHud(s: DwState) {
  return {
    phase: s.phase,
    chapter: s.chapter,
    panel: s.panel,
    x: s.x,
    lift: Math.round(s.lift),
    coffee: dwCoffeeHint(s),
    posture: s.posture,
    clip: s.clip,
    meter: Math.round(s.meter),
    health: Math.round(s.health),
    score: s.score,
    records: dwRecordsFound(s),
    slowed: s.slowed,
  }
}

type Held = Partial<Pick<DwInput, "move" | "jump" | "crouch" | "fire" | "slow">>

export default function DeadWaxGame() {
  const { active: windowActive } = useWindowActivity()
  const activeRef = useRef(windowActive)
  const root = useRef<HTMLDivElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const state = useRef(createDeadWax())
  const keys = useRef(new Set<string>())
  const held = useRef(new Map<number | string, Held>())
  const edges = useRef({ dive: false, jump: false, reload: false, fire: false })
  const audio = useRef<AudioContext | null>(null)
  const muted = useRef(false)
  const [hud, setHud] = useState(() => readHud(state.current))
  const [sound, setSound] = useState(true)
  const touch = useTouchControls()
  const [scale, setScale] = useState(3)
  const [runKey, setRunKey] = useState(0)

  const tone = useCallback((frequency: number, duration: number, type: OscillatorType = "square", volume = 0.05, slide = 0.3) => {
    const context = audio.current
    if (!context || muted.current || context.state !== "running") return
    const oscillator = context.createOscillator(),
      gain = context.createGain(),
      now = context.currentTime
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, now)
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency * slide), now + duration)
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + duration)
    oscillator.onended = () => {
      oscillator.disconnect()
      gain.disconnect()
    }
  }, [])

  const releaseInput = useCallback(() => {
    keys.current.clear()
    held.current.clear()
    edges.current = { dive: false, jump: false, reload: false, fire: false }
  }, [])
  const sync = useCallback(() => setHud(readHud(state.current)), [])

  const pause = useCallback(() => {
    if (state.current.phase !== "playing") return
    state.current.phase = "paused"
    releaseInput()
    sync()
  }, [releaseInput, sync])

  const wakeAudio = () => {
    try {
      audio.current ||= new AudioContext()
      void audio.current.resume().catch(() => {})
    } catch {
      /* Sound is optional. */
    }
  }

  const focusGame = () => canvas.current?.focus({ preventScroll: true })

  /** The one action button for each screen: start, next panel, resume, retry, again. */
  const primaryAction = useCallback(() => {
    const s = state.current
    if (s.phase === "ready" || s.phase === "won") {
      startDeadWax(s)
      setRunKey((key) => key + 1)
    } else if (s.phase === "story") advanceStory(s)
    else if (s.phase === "paused") s.phase = "playing"
    else if (s.phase === "lost") {
      retryChapter(s)
      setRunKey((key) => key + 1)
    }
    releaseInput()
    sync()
  }, [releaseInput, sync])

  useEffect(() => {
    activeRef.current = windowActive
    if (!windowActive) pause()
  }, [windowActive, pause])

  // Fit the 160×144 screen.
  useEffect(() => {
    const el = screen.current
    if (!el) return
    const fit = () => {
      // Leave room for the 10px padding and the 7px bezel drawn round the canvas.
      const box = el.getBoundingClientRect()
      const raw = Math.min((box.width - 34) / DW_W, (box.height - 34) / DW_H)
      // Big screens snap to whole pixels; a phone uses all the width it has.
      setScale(raw >= 4 ? Math.floor(raw) : Math.max(0.5, raw))
    }
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    fit()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext("2d")
    if (!el || !ctx) return
    const keyDown = (event: KeyboardEvent) => {
      if (!activeRef.current || !root.current?.contains(document.activeElement)) return
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) return
      const s = state.current
      if (event.code === "Escape" || event.code === "KeyP") {
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        if (s.phase === "playing") pause()
        else if (s.phase === "paused") primaryAction()
        return
      }
      // Buttons keep Space and Enter for themselves.
      if (event.target instanceof HTMLButtonElement && (event.code === "Space" || event.code === "Enter")) return
      if (!GAME_KEYS.has(event.code)) return
      event.preventDefault()
      if (s.phase !== "playing") {
        if (!event.repeat && ["Enter", "Space", "KeyJ", "KeyZ", "KeyX", "KeyK"].includes(event.code) && s.phase !== "cleared" && s.phase !== "dying") {
          wakeAudio()
          primaryAction()
        }
        return
      }
      keys.current.add(event.code)
      if (event.repeat) return
      if (["ArrowUp", "KeyW"].includes(event.code)) edges.current.jump = true
      if (["KeyX", "KeyK"].includes(event.code)) edges.current.dive = true
      if (event.code === "KeyR") edges.current.reload = true
      // A tap shorter than a frame still fires once.
      if (["Space", "KeyJ", "KeyZ"].includes(event.code)) edges.current.fire = true
    }
    const keyUp = (event: KeyboardEvent) => keys.current.delete(event.code)
    const release = (event: PointerEvent) => held.current.delete(event.pointerId)
    const hide = () => {
      if (document.hidden) pause()
    }
    window.addEventListener("keydown", keyDown)
    window.addEventListener("keyup", keyUp)
    window.addEventListener("pointerup", release)
    window.addEventListener("pointercancel", release)
    window.addEventListener("blur", pause)
    document.addEventListener("visibilitychange", hide)

    // A small square-wave bassline: at 33⅓ it slows and drops with the world.
    const BASS = [110, 110, 130.81, 110, 82.41, 98, 110, 82.41, 110, 110, 146.83, 130.81, 98, 98, 82.41, 73.42]
    let step = 0,
      nextBeat = 0
    let frame = 0,
      last = performance.now(),
      uiAt = 0
    const loop = (now: number) => {
      const s = state.current
      const before = {
        phase: s.phase,
        shots: s.shots,
        enemyShots: s.enemyShots,
        hits: s.hits,
        kills: s.kills,
        posture: s.posture,
        health: s.health,
        records: dwRecordsFound(s),
        reload: s.reload,
      }
      const pressed = (...codes: string[]) => codes.some((code) => keys.current.has(code))
      const input: DwInput = { ...DW_IDLE }
      input.move = (pressed("ArrowRight", "KeyD") ? 1 : 0) - (pressed("ArrowLeft", "KeyA") ? 1 : 0)
      input.crouch = pressed("ArrowDown", "KeyS")
      input.fire = pressed("Space", "KeyJ", "KeyZ") || edges.current.fire
      input.slow = pressed("ShiftLeft", "ShiftRight", "KeyL", "KeyC")
      for (const control of Array.from(held.current.values())) {
        input.move += control.move || 0
        input.crouch ||= Boolean(control.crouch)
        input.fire ||= Boolean(control.fire)
        input.slow ||= Boolean(control.slow)
      }
      input.move = Math.max(-1, Math.min(1, input.move))
      input.jump = edges.current.jump
      input.dive = edges.current.dive
      input.reload = edges.current.reload
      edges.current = { dive: false, jump: false, reload: false, fire: false }
      const seconds = (now - last) / 1000
      // Every screen animates (rain, the turning record); only play reads the input.
      if (activeRef.current) stepDeadWax(s, input, seconds)

      if (s.shots > before.shots) tone(330, 0.07, "square", 0.05, 0.2)
      if (s.enemyShots > before.enemyShots) tone(150, 0.12, "sawtooth", 0.035, 0.4)
      if (s.hits > before.hits) tone(80, 0.2, "square", 0.06, 0.5)
      if (s.kills > before.kills) tone(523, 0.16, "triangle", 0.06, 0.5)
      if (s.posture === "dive" && before.posture !== "dive") tone(260, 0.4, "sine", 0.05, 0.4)
      if (dwRecordsFound(s) > before.records || s.health > before.health + 1) {
        tone(660, 0.08, "square", 0.04, 1)
        window.setTimeout(() => tone(880, 0.1, "square", 0.04, 1), 90)
      }
      if (before.reload === 0 && s.reload > 0) tone(200, 0.05, "square", 0.03, 1.5)

      const context = audio.current
      if (context && context.state === "running" && !muted.current && s.phase === "playing") {
        const slow = s.slowed ? 45 / (100 / 3) : 1
        if (nextBeat < context.currentTime) nextBeat = context.currentTime + 0.05
        while (nextBeat < context.currentTime + 0.12) {
          const note = BASS[step % BASS.length] / slow
          const osc = context.createOscillator(),
            gain = context.createGain()
          osc.type = "square"
          osc.frequency.setValueAtTime(note, nextBeat)
          gain.gain.setValueAtTime(0.022, nextBeat)
          gain.gain.exponentialRampToValueAtTime(0.001, nextBeat + 0.22 * slow)
          osc.connect(gain)
          gain.connect(context.destination)
          osc.start(nextBeat)
          osc.stop(nextBeat + 0.24 * slow)
          osc.onended = () => {
            osc.disconnect()
            gain.disconnect()
          }
          nextBeat += 0.3125 * slow
          step += 1
        }
      }

      renderDeadWax(ctx, s)
      if (now - uiAt > 90 || s.phase !== before.phase) {
        setHud(readHud(s))
        uiAt = now
      }
      if (s.phase !== before.phase && s.phase !== "playing") releaseInput()
      last = now
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("keydown", keyDown)
      window.removeEventListener("keyup", keyUp)
      window.removeEventListener("pointerup", release)
      window.removeEventListener("pointercancel", release)
      window.removeEventListener("blur", pause)
      document.removeEventListener("visibilitychange", hide)
      void audio.current?.close().catch(() => {})
      audio.current = null
    }
  }, [pause, primaryAction, releaseInput, tone])

  const pad = (label: string, value: Held, children: ReactNode, style: CSSProperties = {}, dive = false) => (
    <button
      type="button"
      aria-label={label}
      className="game-touch"
      style={{
        ...button,
        width: "100%",
        height: 48,
        padding: 0,
        fontSize: 18,
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (state.current.phase !== "playing") return
        event.preventDefault()
        held.current.set(event.pointerId, value)
        if (dive) edges.current.dive = true
        if (value.jump) edges.current.jump = true
        if (value.fire) edges.current.fire = true
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          /* The window's pointerup still lets go. */
        }
      }}
      onPointerMove={(event) => {
        const heldBefore = held.current.get(event.pointerId)
        if (!heldBefore || !(value.move || value.jump || value.crouch)) return
        const box = event.currentTarget.parentElement!.getBoundingClientRect()
        const next = dwPad((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height)
        if (next.jump && !heldBefore.jump) edges.current.jump = true
        held.current.set(event.pointerId, next)
      }}
      onPointerUp={(event) => { held.current.delete(event.pointerId) }}
      onPointerCancel={(event) => { held.current.delete(event.pointerId) }}
      onLostPointerCapture={(event) => { held.current.delete(event.pointerId) }}
    >
      {children}
    </button>
  )

  const phase = hud.phase
  const playing = phase === "playing"
  const ended = phase === "lost" || phase === "won"
  const chapter = DW_CHAPTERS[hud.chapter]
  const primaryLabel =
    phase === "ready" ? "Start a run" : phase === "story" ? "Next panel" : phase === "paused" ? "Resume" : phase === "lost" ? "Retry the track" : phase === "won" ? "Play again" : null

  return (
    <div
      ref={root}
      data-game="dead-wax"
      data-phase={phase}
      data-chapter={hud.chapter + 1}
      data-panel={hud.panel}
      data-player-x={hud.x.toFixed(2)}
      data-posture={hud.posture}
      data-player-lift={hud.lift}
      data-clip={hud.clip}
      data-meter={hud.meter}
      data-health={hud.health}
      data-score={hud.score}
      data-slowed={hud.slowed ? "true" : "false"}
      className="game-touch"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 0,
        flex: "1 1 auto",
        display: "flex",
        flexDirection: "column",
        background: SHELL,
        color: P3,
        fontFamily: pixelFont,
        overflow: "hidden",
      }}
    >
      <div
        ref={screen}
        style={{ flex: "1 1 0", minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 10 }}
      >
        <canvas
          ref={canvas}
          width={DW_W}
          height={DW_H}
          tabIndex={0}
          aria-label={
            phase === "story"
              ? "Dead Wax comic panel. Press Enter or tap for the next one."
              : touch
                ? "Dead Wax. Slide a thumb to move. Up jumps, Down drops or crouches. Walk over coffee to heal."
                : "Dead Wax. Arrows or WASD move, Up jumps, Down drops or crouches. Space fires, X dives, Shift slows time, R reloads, P pauses. Walk over coffee to heal."
          }
          onPointerDown={() => {
            wakeAudio()
            focusGame()
            if (state.current.phase === "story" || state.current.phase === "ready") primaryAction()
          }}
          style={{
            width: DW_W * scale,
            height: DW_H * scale,
            imageRendering: "pixelated",
            background: P0,
            boxShadow: `0 0 0 4px ${P1}, 0 0 0 7px #070d08`,
            borderRadius: 2,
            outline: "none",
            touchAction: "none",
            cursor: phase === "story" || phase === "ready" ? "pointer" : "default",
          }}
        />
      </div>

      <span className="sr-only" role="status">{hud.coffee}</span>
      <div style={{ flex: "0 0 auto", padding: "0 12px calc(12px + env(safe-area-inset-bottom, 0px))", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        {ended && (
          <PersonalBestLine key={`dead-wax-${runKey}-${phase}`} id="dead-wax" value={hud.score} color={P3} />
        )}
        {!playing && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            {primaryLabel && (
              <button
                type="button"
                style={primary}
                onClick={() => {
                  wakeAudio()
                  primaryAction()
                  focusGame()
                }}
              >
                {phase === "story" ? <SkipForward size={14} /> : <Play size={14} />}
                {primaryLabel}
              </button>
            )}
            {phase === "story" && (
              <button
                type="button"
                style={button}
                onClick={() => {
                  skipStory(state.current)
                  sync()
                  focusGame()
                }}
              >
                Skip story
              </button>
            )}
            {(phase === "paused" || phase === "lost") && (
              <button
                type="button"
                style={button}
                onClick={() => {
                  startDeadWax(state.current)
                  setRunKey((key) => key + 1)
                  releaseInput()
                  sync()
                  focusGame()
                }}
              >
                <RotateCcw size={14} />
                New run
              </button>
            )}
            <button
              type="button"
              style={button}
              aria-label={sound ? "Mute Dead Wax" : "Turn Dead Wax sound on"}
              onClick={() => {
                muted.current = !muted.current
                setSound(!muted.current)
              }}
            >
              {sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
          </div>
        )}
        {playing && !touch && (
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 11, color: P2, flexWrap: "wrap", justifyContent: "center" }}>
            <span>{chapter.title} · {chapter.place}</span>
            <span>← → move · ↑ jump · ↓ drop or crouch · Space fire · X dive · Shift slow · R reload</span>
            <button type="button" style={{ ...button, minHeight: 32, padding: "4px 10px" }} onClick={pause} aria-label="Pause Dead Wax">
              <Pause size={13} />
            </button>
          </div>
        )}
        {(phase === "ready" || phase === "paused") && (
          <p style={{ margin: 0, fontSize: 11, color: P2, textAlign: "center", lineHeight: 1.6, maxWidth: 460 }}>
            {touch ? "Slide to move. ▲ jumps, ▼ drops or crouches." : "Arrows or WASD move. ↑ jump · ↓ drop or crouch · Space fire · X dive · Shift slow · R reload · P pause"}
            <br />Walk over coffee to heal up to 35 HP.
          </p>
        )}
        {playing && touch && (
          <div style={{ width: "100%", maxWidth: 364, display: "grid", gridTemplateColumns: "minmax(136px, 3fr) minmax(92px, 2fr)", gap: 12 }}>
            <div role="group" aria-label="Movement" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gridTemplateRows: "48px 48px", gap: 2, alignItems: "center" }}>
              {pad("Move left", { move: -1 }, "◀", { gridRow: "1 / span 2" })}
              {pad("Jump", { jump: true }, "▲")}
              {pad("Move right", { move: 1 }, "▶", { gridColumn: 3, gridRow: "1 / span 2" })}
              {pad("Crouch", { crouch: true }, "▼")}
            </div>
            <div role="group" aria-label="Actions" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, alignItems: "center" }}>
              {pad("Slow time", { slow: true }, "Slow", { fontSize: 11, height: 44 })}
              <button type="button" style={{ ...button, minHeight: 44, minWidth: 44, padding: "4px 10px" }} onClick={pause} aria-label="Pause Dead Wax">
                <Pause size={15} />
              </button>
              {pad("Dive", {}, "Dive", { fontSize: 12, borderRadius: 24 }, true)}
              {pad("Fire", { fire: true }, "Fire", { fontSize: 12, borderRadius: 24, background: P3, color: P0, fontWeight: 700, borderColor: P3 })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
