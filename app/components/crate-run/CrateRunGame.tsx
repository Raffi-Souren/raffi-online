"use client"

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { ArrowUp, ChevronLeft, ChevronRight, Disc3, Pause, Play, Trophy } from "lucide-react"
import { useWindowActivity } from "../../../components/ui/WindowShell"
import GameJoystick from "../../../components/ui/GameJoystick"
import GameControlChoice, { useGameControlMode } from "../../../components/ui/GameControlChoice"
import {
  PIER_COLUMN,
  VIEW_H,
  TILE,
  VIEW_W,
  STARTING_LIVES,
  createCrateRun,
  digReport,
  startCrateRun,
  stepCrateRun,
  type CrateRunInput,
  type DigReport,
} from "@/lib/crate-run-engine"
import { hasGrailHint } from "@/lib/grail"
import { PALETTE, drawCrateRun } from "./draw"

type Control = Exclude<keyof CrateRunInput, "axis">
const RELEASED = { left: false, right: false, jump: false, toss: false }

interface CrateRunGameProps {
  onCleared: (report: DigReport) => void
  onUsePass?: () => void
  onRetry: () => void
}

const STEP = 1 / 60
const RENDER_SCALE = 2
/** Narrow portrait screens zoom the camera in so the player stays at least 24 CSS px tall. */
const PHONE_VIEW_W = 192
const PHONE_BREAKPOINT = 420
const KEY_CONTROLS: Record<string, Control> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "jump",
  KeyW: "jump",
  Space: "jump",
  KeyZ: "jump",
  KeyX: "toss",
}

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`

export default function CrateRunGame({ onCleared, onUsePass, onRetry }: CrateRunGameProps) {
  const { active, minimized } = useWindowActivity()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const [fieldSize, setFieldSize] = useState({ width: 256, height: 160 })
  const [viewW, setViewW] = useState(VIEW_W)
  const stateRef = useRef(createCrateRun())
  // A run after one that missed the grail finds its spot chalked.
  useEffect(() => {
    stateRef.current.grailHint = hasGrailHint()
  }, [])
  const keysRef = useRef<CrateRunInput>(RELEASED)
  const touchesRef = useRef(new Map<number, Control>())
  const pending = useRef({ jump: false, toss: false })
  const stickRef = useRef(0)
  const [controlMode, setControlMode] = useGameControlMode("brooklyn-dig")
  const [paused, setPaused] = useState(false)
  const [compact, setCompact] = useState(false)
  // Start with touch controls so phones never flash the keyboard legend; fine pointers switch after mount.
  const [touchUi, setTouchUi] = useState(true)
  const [finePointer, setFinePointer] = useState(false)
  const runningRef = useRef(active && !minimized)
  const clearedRef = useRef(onCleared)
  const [hud, setHud] = useState({ phase: stateRef.current.phase, records: 0, total: stateRef.current.totalRecords, seconds: 0, grail: false, lives: STARTING_LIVES, respawning: false, armed: false, flying: false, pier: false })
  const [pressed, setPressed] = useState<Record<Control, boolean>>(RELEASED)

  useEffect(() => {
    clearedRef.current = onCleared
  }, [onCleared])

  useEffect(() => {
    const query = window.matchMedia("(max-height: 520px) and (orientation: landscape)")
    const sync = () => setCompact(query.matches)
    sync()
    query.addEventListener("change", sync)
    return () => query.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine) and (hover: hover)").matches
    setFinePointer(fine)
    setTouchUi(!fine)
    const onPointer = (event: PointerEvent) => { if (event.pointerType === "touch") setTouchUi(true) }
    window.addEventListener("pointerdown", onPointer, { passive: true })
    return () => window.removeEventListener("pointerdown", onPointer)
  }, [])

  useEffect(() => {
    const field = fieldRef.current
    if (!field) return
    const resize = () => {
      const nextViewW = field.clientWidth < PHONE_BREAKPOINT ? PHONE_VIEW_W : VIEW_W
      stateRef.current.viewW = nextViewW
      setViewW(nextViewW)
      const width = Math.min(field.clientWidth, field.clientHeight * nextViewW / VIEW_H)
      setFieldSize({ width, height: width * VIEW_H / nextViewW })
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(field)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    runningRef.current = active && !minimized && !paused
    if (!runningRef.current) {
      keysRef.current = RELEASED
      touchesRef.current.clear()
      pending.current = { jump: false, toss: false }
      stickRef.current = 0
      setPressed(RELEASED)
    }
  }, [active, minimized, paused])

  useEffect(() => {
    const blur = () => {
      keysRef.current = RELEASED
      touchesRef.current.clear()
      pending.current = { jump: false, toss: false }
      stickRef.current = 0
      setPressed(RELEASED)
      setPaused(true)
    }
    const hidden = () => { if (document.hidden) blur() }
    window.addEventListener("blur", blur)
    document.addEventListener("visibilitychange", hidden)
    return () => {
      window.removeEventListener("blur", blur)
      document.removeEventListener("visibilitychange", hidden)
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let idleTime = 0
    let frame = 0
    let previous = 0
    let accumulator = 0
    let clearTimer: ReturnType<typeof setTimeout> | null = null

    const input = (): CrateRunInput => {
      const touch = { ...RELEASED }
      touchesRef.current.forEach((control) => (touch[control] = true))
      // A quick tap can finish between simulation steps; retain its rising edge.
      const jump = pending.current.jump || keysRef.current.jump || touch.jump
      const toss = pending.current.toss || keysRef.current.toss || touch.toss
      pending.current = { jump: false, toss: false }
      return {
        left: keysRef.current.left || touch.left,
        right: keysRef.current.right || touch.right,
        axis: stickRef.current,
        toss,
        jump,
      }
    }

    const loop = (now: number) => {
      const state = stateRef.current
      const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0
      previous = now
      if (runningRef.current && !document.hidden) {
        accumulator += dt
        let steps = 0
        while (accumulator >= STEP && steps < 6) {
          const controls = input()
          if (state.phase === "ready" && (controls.left || controls.right || controls.axis || controls.jump)) startCrateRun(state)
          stepCrateRun(state, controls, STEP)
          const { onGround, vx, grace } = state.player
          idleTime = state.phase === "playing" && onGround && vx === 0 && !grace ? idleTime + STEP : 0
          accumulator -= STEP
          steps++
        }
        if (steps === 6) accumulator = 0
      } else {
        accumulator = 0
      }

      // Resizing the canvas resets its context, so reapply the pixel transform every frame.
      ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0)
      ctx.imageSmoothingEnabled = false
      drawCrateRun(ctx, state, state.viewW, reducedMotion.matches ? 0 : idleTime)

      setHud((current) => {
        const seconds = Math.floor(state.elapsed)
        const respawning = state.phase === "playing" && state.player.grace > 0
        const armed = state.hasDisc
        const flying = !!state.disc
        const pier = state.player.x >= PIER_COLUMN * TILE
        if (current.armed === armed && current.flying === flying && current.pier === pier &&
          current.phase === state.phase && current.records === state.records && current.seconds === seconds &&
          current.grail === state.grail && current.lives === state.lives && current.respawning === respawning) return current
        return { phase: state.phase, records: state.records, total: state.totalRecords, seconds, grail: state.grail, lives: state.lives, respawning, armed, flying, pier }
      })

      if (state.phase === "cleared" && !clearTimer) {
        clearTimer = setTimeout(() => clearedRef.current(digReport(state)), 1100)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      if (clearTimer) clearTimeout(clearTimer)
    }
  }, [])

  useEffect(() => {
    if (!active || minimized) return
    const handle = (event: KeyboardEvent, down: boolean) => {
      // Keys can target window or document, which have no closest().
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return
      if (stateRef.current.phase === "gameover") return
      if (["KeyP", "Escape"].includes(event.code)) {
        event.preventDefault()
        if (down && !event.repeat) setPaused((value) => !value)
        return
      }
      const control = KEY_CONTROLS[event.code]
      if (!control) return
      // Let Space/arrows activate a focused button rather than steal it.
      if (target?.tagName === "BUTTON" && (event.code === "Space" || event.code === "Enter")) return
      if (paused && down) return
      event.preventDefault()
      if ((control === "jump" || control === "toss") && down && !event.repeat) pending.current[control] = true
      keysRef.current = { ...keysRef.current, [control]: down }
    }
    const onDown = (event: KeyboardEvent) => handle(event, true)
    const onUp = (event: KeyboardEvent) => handle(event, false)
    window.addEventListener("keydown", onDown)
    window.addEventListener("keyup", onUp)
    return () => {
      window.removeEventListener("keydown", onDown)
      window.removeEventListener("keyup", onUp)
      keysRef.current = RELEASED
      pending.current = { jump: false, toss: false }
    }
  }, [active, minimized, paused])

  const syncPressed = () => {
    const next = { ...RELEASED }
    touchesRef.current.forEach((control) => (next[control] = true))
    setPressed(next)
  }

  const press = (control: Control) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    if (!runningRef.current) return
    touchesRef.current.set(event.pointerId, control)
    if (control === "jump" || control === "toss") pending.current[control] = true
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture can fail on a pointer that already lifted; the control still registers.
    }
    syncPressed()
  }

  const release = (event: ReactPointerEvent<HTMLElement>) => {
    const control = touchesRef.current.get(event.pointerId)
    if (!touchesRef.current.delete(event.pointerId)) return
    if ((control === "jump" || control === "toss") && event.type !== "pointerup") pending.current[control] = false
    syncPressed()
  }

  const start = () => startCrateRun(stateRef.current)

  // A touch on the right half of the field counts as Jump, so one thumb can stay on the stick.
  const pressField = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    start()
    if (event.pointerType !== "touch" || !runningRef.current) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (event.clientX - rect.left < rect.width / 2) return
    event.preventDefault()
    touchesRef.current.set(event.pointerId, "jump")
    pending.current.jump = true
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture can fail on a pointer that already lifted; the jump still registers.
    }
    syncPressed()
  }

  const controlButton = (control: Control, label: string, icon: ReactNode, width: number, height = 56) => (
    <button
      type="button"
      disabled={controlsDisabled}
      aria-label={label}
      onPointerDown={press(control)}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={(event) => {
        if (event.code !== "Space" && event.code !== "Enter") return
        event.preventDefault()
        event.stopPropagation()
        if (!runningRef.current) return
        if ((control === "jump" || control === "toss") && !event.repeat) pending.current[control] = true
        keysRef.current = { ...keysRef.current, [control]: true }
      }}
      onKeyUp={(event) => {
        if (event.code !== "Space" && event.code !== "Enter") return
        event.preventDefault()
        event.stopPropagation()
        keysRef.current = { ...keysRef.current, [control]: false }
      }}
      onBlur={() => { keysRef.current = { ...keysRef.current, [control]: false } }}
      onClick={(event) => {
        if ((control === "jump" || control === "toss") && event.detail === 0 && runningRef.current) pending.current[control] = true
      }}
      onContextMenu={(event) => event.preventDefault()}
      className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width,
        height,
        flexShrink: 0,
        border: `2px solid ${PALETTE.ink}`,
        borderRadius: control === "jump" || control === "toss" ? height / 2 : 10,
        background: pressed[control] ? PALETTE.amber : control === "jump" ? PALETTE.brick : control === "toss" && !hud.flying ? "#155567" : PALETTE.navy,
        color: pressed[control] ? PALETTE.ink : PALETTE.cream,
        boxShadow: pressed[control] ? "none" : `0 4px 0 ${PALETTE.ink}`,
        transform: pressed[control] ? "translateY(4px)" : "none",
        touchAction: "none",
        cursor: "pointer",
        outlineColor: PALETTE.amber,
      }}
    >
      {icon}
    </button>
  )

  const gameOver = hud.phase === "gameover"
  const controlsDisabled = !active || minimized || paused || hud.phase === "cleared" || gameOver
  const sideControls = compact && touchUi
  const runControl = controlMode === "stick" ? (
    <GameJoystick label="Downtown Dig run stick" axis="horizontal" size={96} disabled={controlsDisabled} onChange={({ x }) => { stickRef.current = x }} />
  ) : (
    <div style={{ display: "flex", flexDirection: sideControls ? "column" : "row", gap: 10 }}>
      {controlButton("left", "Move left", <ChevronLeft size={28} aria-hidden="true" />, 52)}
      {controlButton("right", "Move right", <ChevronRight size={28} aria-hidden="true" />, 52)}
    </div>
  )
  const jumpSize = sideControls ? 60 : 76
  const jumpControl = controlButton("jump", "Jump", <ArrowUp size={30} aria-hidden="true" />, jumpSize, jumpSize)
  const throwControl = hud.armed && controlButton("toss", "Throw vinyl", (
    <span style={{ display: "grid", justifyItems: "center", gap: 1, fontSize: 11, fontWeight: 700 }}>
      <Disc3 size={19} aria-hidden="true" />
      {hud.flying ? "Out" : "Throw"}
    </span>
  ), 52, 52)
  const actions = (
    <div style={{ display: "flex", gap: 6, alignItems: "flex-end", justifyContent: "flex-end" }}>
      {throwControl}
      {jumpControl}
    </div>
  )
  const passButton = onUsePass && (
    <button
      type="button"
      onClick={onUsePass}
      className="hover:underline focus-visible:outline focus-visible:outline-2"
      style={{ minHeight: 44, padding: "0 4px", border: 0, background: "transparent", color: PALETTE.amber, fontSize: 13, cursor: "pointer", outlineColor: PALETTE.amber }}
    >
      Use crate pass{hud.grail ? " (the grail stays behind)" : ""}
    </button>
  )
  const kbd = (label: string) => (
    <kbd style={{ padding: "1px 6px", borderRadius: 4, border: `1px solid ${PALETTE.navy}`, background: PALETTE.navyDeep, color: PALETTE.cream, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}>{label}</kbd>
  )

  return (
    <div data-game="brooklyn-dig" data-phase={paused ? "paused" : hud.phase} className="game-touch" style={{ display: "grid", height: compact ? "100%" : undefined, minHeight: 0, gridTemplateColumns: sideControls ? "auto minmax(0, 1fr) auto" : "minmax(0, 1fr)", gridTemplateRows: sideControls ? "44px minmax(0, 1fr)" : compact ? "44px minmax(0, 1fr) auto" : "44px auto auto", gap: 10, background: PALETTE.ink, padding: 10 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          color: PALETTE.cream,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 13,
          letterSpacing: "0.04em",
          gridColumn: "1 / -1",
        }}
      >
        <span>
          {hud.pier ? "PIER" : "WORLD"} <strong style={{ color: PALETTE.amber }}>{hud.pier ? "6" : "1-1"}</strong>
        </span>
        <span role="status" style={{ color: "#ffa899", whiteSpace: "nowrap" }}>
          <span aria-hidden="true">{"♥".repeat(hud.lives)}{"♡".repeat(STARTING_LIVES - hud.lives)}</span>
          <span className="sr-only">{hud.lives} {hud.lives === 1 ? "life" : "lives"} left</span>
        </span>
        <span aria-live="polite" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <Disc3 size={15} aria-hidden="true" style={{ color: PALETTE.amber }} />
          <span className="sr-only">Records found:</span>
          {hud.records}/{hud.total}
          {hud.grail && (
            <span data-grail-found title="The holy grail. Carry it to Raf’s Records." style={{ display: "inline-flex", marginLeft: 4, color: "#ffe08a" }}>
              <Trophy size={15} aria-hidden="true" />
              <span className="sr-only">You found the holy grail. Carry it to Raf’s Records.</span>
            </span>
          )}
        </span>
        <span>
          <span className="sr-only">Time:</span>
          {formatTime(hud.seconds)}
        </span>
        <button type="button" disabled={gameOver || hud.phase === "cleared"} aria-label={paused ? "Resume Downtown Dig" : "Pause Downtown Dig"} onClick={() => setPaused(!paused)} style={{ minWidth: 44, minHeight: 44, display: "grid", placeItems: "center", color: PALETTE.cream, background: PALETTE.navy, borderRadius: 6 }}>
          {paused ? <Play size={18} /> : <Pause size={18} />}
        </button>
      </div>

      {sideControls && (
        <div style={{ gridColumn: 1, gridRow: 2, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 8 }}>
          {runControl}
        </div>
      )}

      <div ref={fieldRef} style={{ gridColumn: sideControls ? 2 : "1 / -1", gridRow: 2, minWidth: 0, minHeight: 0, aspectRatio: compact ? undefined : `${viewW} / ${VIEW_H}`, maxHeight: compact ? undefined : "calc(100dvh - 330px)", display: "grid", placeItems: "center" }}>
      <div style={{ position: "relative", width: fieldSize.width, height: fieldSize.height, borderRadius: 6, overflow: "hidden", background: PALETTE.navyDeep, border: `2px solid ${PALETTE.navy}` }}>
        <canvas
          ref={canvasRef}
          width={viewW * RENDER_SCALE}
          height={VIEW_H * RENDER_SCALE}
          role="img"
          aria-label="Downtown Dig: cross Pier 6 to reach Raf's Records"
          onPointerDown={pressField}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          style={{ display: "block", width: "100%", height: "100%", objectFit: "contain", imageRendering: "pixelated", touchAction: "none" }}
        />

        {hud.respawning && !paused && (
          <span aria-hidden="true" style={{ position: "absolute", top: 8, left: 8, padding: "3px 8px", background: PALETTE.ink, color: PALETTE.cream, borderRadius: 4, fontSize: 13 }}>{hud.lives} {hud.lives === 1 ? "life" : "lives"} left</span>
        )}
        {(hud.phase === "ready" || paused || gameOver) && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "safe center",
              // A small phone held sideways leaves 200px here: Start has to fit in it.
              gap: compact ? 4 : 8,
              padding: compact ? "4px 8px" : 12,
              background: "rgba(18, 24, 38, 0.72)",
              color: PALETTE.cream,
              textAlign: "center",
              overflowY: "auto",
            }}
          >
            {!compact && <p style={{ margin: 0, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11, letterSpacing: "0.2em", color: PALETTE.amber }}>
              {gameOver ? "DOWNTOWN DIG" : paused ? "TAKE A BREATHER" : "SECRET LEVEL UNLOCKED"}
            </p>}
            <h2 className="text-balance" style={{ margin: 0, fontSize: 22, lineHeight: 1.1, fontWeight: 800 }}>
              {gameOver ? "Game over" : "Downtown Dig"}
            </h2>
            <p className="text-pretty" style={{ margin: 0, maxWidth: 260, fontSize: 13, lineHeight: 1.45 }}>
              {gameOver ? (onUsePass ? "Your crate pass opens the shop. Try again to hunt for the grail." : "Reach the shop on a fresh run, beat Raffi World, or post a global top 10 in the arcade to open the crate.") : "Reach Raf’s Records via Pier 6. Look for blue vinyl above the first block."}
            </p>
            {touchUi && !gameOver && <GameControlChoice value={controlMode} onChange={(mode) => { touchesRef.current.clear(); pending.current = { jump: false, toss: false }; stickRef.current = 0; syncPressed(); setControlMode(mode) }} />}
            <button
              type="button"
              onClick={gameOver ? onRetry : () => { setPaused(false); start() }}
              className="hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                minHeight: 44,
                padding: "0 22px",
                marginTop: 2,
                border: 0,
                borderRadius: 8,
                background: PALETTE.amber,
                color: PALETTE.ink,
                fontWeight: 800,
                fontSize: 15,
                cursor: "pointer",
                outlineColor: PALETTE.cream,
              }}
            >
              {gameOver ? "Try again" : paused ? "Resume" : "Start"}
            </button>
          </div>
        )}

        {hud.armed && <span role="status" className="sr-only">Blue vinyl found. Press X or tap Throw to hit CDs.</span>}
        {hud.phase === "cleared" && (
          <div
            role="status"
            style={{
              position: "absolute",
              left: "50%",
              top: "38%",
              transform: "translate(-50%, -50%)",
              padding: "8px 14px",
              borderRadius: 6,
              border: `2px solid ${PALETTE.ink}`,
              background: PALETTE.amber,
              color: PALETTE.ink,
              fontFamily: "ui-monospace, Menlo, monospace",
              fontWeight: 800,
              fontSize: 14,
              whiteSpace: "nowrap",
            }}
          >
            CRATE FOUND
            {hud.grail && <span style={{ display: "block", fontSize: 11, textAlign: "center", letterSpacing: "0.12em" }}>+ THE GRAIL</span>}
          </div>
        )}
      </div>
      </div>

      {sideControls ? (
        <div style={{ gridColumn: 3, gridRow: 2, width: 118, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 6, paddingBottom: 8 }}>
          {actions}
          {passButton}
        </div>
      ) : (
        <div style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", minHeight: 0, gap: 8 }}>
          {touchUi && (
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 10 }}>
              {runControl}
              {actions}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {touchUi ? (
              <p className="text-pretty" style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: PALETTE.cream, opacity: 0.8 }}>
                {hud.armed ? "Throw vinyl at CDs. It comes back." : controlMode === "stick" ? "Nudge to walk, push to run." : "Arrows to run."} Tap the right side to jump. Hold for height.
              </p>
            ) : (
              <p style={{ margin: 0, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: 13, lineHeight: 1.6, color: PALETTE.cream }}>
                {kbd("A")}{kbd("D")} or {kbd("\u2190")}{kbd("\u2192")} run <span aria-hidden="true">{"\u00b7"}</span> {kbd("Space")} jump {hud.armed && <>{kbd("X")} throw vinyl</>} <span aria-hidden="true">{"\u00b7"}</span> {kbd("P")} pause
              </p>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              {finePointer && (
                <button
                  type="button"
                  aria-pressed={touchUi}
                  onClick={() => setTouchUi((value) => !value)}
                  className="hover:underline focus-visible:outline focus-visible:outline-2"
                  style={{ minHeight: 44, padding: "0 4px", border: 0, background: "transparent", color: PALETTE.cream, fontSize: 13, cursor: "pointer", outlineColor: PALETTE.amber }}
                >
                  {touchUi ? "Hide touch controls" : "Show touch controls"}
                </button>
              )}
              {passButton}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
