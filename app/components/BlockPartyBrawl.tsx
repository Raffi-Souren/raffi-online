"use client"

import HowToPlay from "@/components/ui/HowToPlay"

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronsRight,
  Disc3,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Zap,
} from "lucide-react"
import { useWindowActivity } from "../../components/ui/WindowShell"
import { BASS_PULSE, BRAWL_WAVES, createBrawl, stepBrawl, type BrawlStatus } from "../../lib/brawl-game"
import { drawBrawl } from "../../lib/brawl-scene"
import ScoreEntry from "./ScoreEntry"
import PersonalBestLine from "./PersonalBestLine"
import GameJoystick from "../../components/ui/GameJoystick"
import GameControlChoice, { useGameControlMode } from "../../components/ui/GameControlChoice"
import { useTouchControls } from "../../components/ui/useTouchControls"

type Control = "left" | "right" | "up" | "down" | "attack" | "jump" | "dodge" | "pulse"
const KEYS: Record<string, Control> = {
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
  arrowup: "up",
  w: "up",
  arrowdown: "down",
  s: "down",
  j: "attack",
  " ": "jump",
  k: "dodge",
  l: "pulse",
}
const buttonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  border: "1px solid #454357",
  borderRadius: 6,
  minHeight: 40,
  padding: "8px 12px",
  color: "#fcf1d6",
  background: "#645c7a",
  boxShadow: "0 3px 0 #302d43",
  fontWeight: 700,
  fontSize: 12,
}

export default function BlockPartyBrawl() {
  const { active } = useWindowActivity()
  const [landscape, setLandscape] = useState(false)
  useEffect(() => {
    const query = window.matchMedia("(min-width: 600px) and (max-height: 540px)")
    const sync = () => setLandscape(query.matches)
    sync()
    query.addEventListener("change", sync)
    return () => query.removeEventListener("change", sync)
  }, [])
  // Desktop gives the whole frame to the street; keyboard hints replace the touch pads.
  const touch = useTouchControls()
  const sideControls = landscape && touch
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef(createBrawl())
  const runId = useRef(0)
  const keysRef = useRef(new Set<string>())
  const touchesRef = useRef(new Map<number | string, Control>())
  const stick = useRef({ x: 0, y: 0 })
  const [controlMode, setControlMode] = useGameControlMode("block-party-brawl")
  const pendingRef = useRef(new Set<Control>())
  const activeRef = useRef(active)
  const [status, setStatus] = useState<BrawlStatus>("ready")
  const [held, setHeld] = useState<Control[]>([])
  const [hud, setHud] = useState({ x: 160, y: 375, health: 100, score: 0, wave: 0, enemies: 3, combo: 0, dodge: 0, charge: 0, pulseCooldown: 0 })
  const clearInput = useCallback(() => {
    gameRef.current.charge = 0
    keysRef.current.clear()
    touchesRef.current.clear()
    stick.current = { x: 0, y: 0 }
    pendingRef.current.clear()
    setHeld([])
  }, [])
  const pause = useCallback(() => {
    if (gameRef.current.status !== "playing") return
    gameRef.current.status = "paused"
    setStatus("paused")
    clearInput()
  }, [clearInput])
  const resume = useCallback(() => {
    if (gameRef.current.status !== "paused") return
    clearInput()
    gameRef.current.status = "playing"
    setStatus("playing")
  }, [clearInput])
  const start = useCallback(() => {
    clearInput()
    runId.current++
    gameRef.current = createBrawl()
    gameRef.current.status = "playing"
    setStatus("playing")
  }, [clearInput])

  useEffect(() => {
    activeRef.current = active
    if (!active) pause()
  }, [active, pause])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (!canvas || !context) return
    const keys = keysRef.current
    const touches = touchesRef.current
    const pending = pendingRef.current
    let frame = 0
    let previous = 0
    let lastHud = 0
    let oldStatus: BrawlStatus = "ready"
    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round(bounds.width * ratio))
      canvas.height = Math.max(1, Math.round(bounds.height * ratio))
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    const animate = (timestamp: number) => {
      const dt = previous ? Math.min((timestamp - previous) / 1000, 0.05) : 1 / 60
      previous = timestamp
      const game = gameRef.current
      const down = (control: Control) =>
        pending.has(control) || Array.from(touches.values()).includes(control) || Array.from(keys).some((key) => KEYS[key] === control)
      if (activeRef.current) {
        stepBrawl(
          game,
          {
            x: Math.max(-1, Math.min(1, stick.current.x + Number(down("right")) - Number(down("left")))),
            y: Math.max(-1, Math.min(1, stick.current.y + Number(down("down")) - Number(down("up")))),
            attack: down("attack"),
            jump: down("jump"),
            dodge: down("dodge"),
            pulse: down("pulse"),
          },
          dt,
        )
        drawBrawl(context, game, canvas.width, canvas.height)
        pending.clear()
      }
      if (game.status !== oldStatus) {
        oldStatus = game.status
        setStatus(game.status)
        if (game.status === "won" || game.status === "lost") clearInput()
      }
      if (timestamp - lastHud > 90) {
        lastHud = timestamp
        setHud({
          x: game.player.x,
          y: game.player.y,
          health: game.player.health,
          score: game.score,
          wave: game.wave,
          enemies: game.enemies.filter(e => e.health > 0).length,
          combo: game.combo,
          dodge: game.dodgeCooldown,
          charge: game.charge,
          pulseCooldown: game.pulseCooldown,
        })
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    const keyDown = (event: KeyboardEvent) => {
      if (
        !activeRef.current ||
        (event.target instanceof HTMLElement &&
          (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable))
      )
        return
      const key = event.key.toLowerCase()
      if ((key === "escape" || key === "p") && !event.repeat) {
        event.preventDefault()
        if (gameRef.current.status === "paused") resume()
        else pause()
      } else if (key === "r" && !event.repeat) {
        start()
      } else if (KEYS[key] && gameRef.current.status === "playing") {
        if (key === " " && event.target instanceof HTMLButtonElement) return
        event.preventDefault()
        keys.add(key)
        pending.add(KEYS[key])
      }
    }
    const keyUp = (event: KeyboardEvent) => {
      keys.delete(event.key.toLowerCase())
    }
    const visibility = () => {
      if (document.hidden) pause()
    }
    const blur = () => {
      clearInput()
      pause()
    }
    window.addEventListener("keydown", keyDown)
    window.addEventListener("keyup", keyUp)
    window.addEventListener("blur", blur)
    document.addEventListener("visibilitychange", visibility)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      keys.clear()
      touches.clear()
      pending.clear()
      window.removeEventListener("keydown", keyDown)
      window.removeEventListener("keyup", keyUp)
      window.removeEventListener("blur", blur)
      document.removeEventListener("visibilitychange", visibility)
    }
  }, [clearInput, pause, resume, start])

  const pulseState = hud.pulseCooldown > 0 ? "recharging" : hud.charge >= 1 ? "ready" : hud.charge > 0 ? "charging" : "idle"
  const pulsePercent = Math.floor((hud.pulseCooldown > 0 ? 1 - hud.pulseCooldown / BASS_PULSE.cooldown : hud.charge) * 100)
  const pulseColor = pulseState === "ready" ? "#ffca4c" : pulseState === "recharging" ? "#c7bfcb" : "#61f0db"
  const pulseLabel = pulseState === "ready" ? "Release!"
    : pulseState === "recharging" ? `Pulse · ${hud.pulseCooldown.toFixed(1)}s`
    : pulseState === "charging" ? `Pulse · ${pulsePercent}%`
    : touch ? "Hold Pulse" : "Hold L"
  const pulseMeter = (
    <div style={{ marginTop: landscape ? 0 : 5, width: landscape ? 120 : "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 5, color: pulseColor, fontSize: 11, fontWeight: 700 }}>
        <Disc3 size={13} aria-hidden="true" /> {pulseLabel}
      </div>
      <div
        role="progressbar"
        aria-label="Bass Pulse"
        aria-valuenow={pulsePercent}
        aria-valuetext={pulseLabel}
        style={{ height: 4, marginTop: 2, background: "#27253b", borderRadius: 2, overflow: "hidden" }}
      >
        <div style={{ width: `${pulsePercent}%`, height: "100%", background: pulseColor }} />
      </div>
    </div>
  )
  const cancelTouch = (pointer: number | string) => {
    // A true pointer-up already removed this pointer. Losing capture early
    // (or blurring an accessible control) should cancel, never fire a pulse.
    if (touchesRef.current.get(pointer) === "pulse") {
      gameRef.current.charge = 0
      pendingRef.current.delete("pulse")
    }
    touchesRef.current.delete(pointer)
    setHeld(Array.from(touchesRef.current.values()))
  }
  const controlButton = (control: Control, label: string, icon: ReactNode, color?: string, shortcut?: string) => (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      aria-pressed={held.includes(control)}
      disabled={!active || status !== "playing"}
      onPointerDown={(event) => {
        event.preventDefault()
        try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* Release handlers still clear a lifted pointer. */ }
        touchesRef.current.set(event.pointerId, control)
        pendingRef.current.add(control)
        setHeld(Array.from(touchesRef.current.values()))
      }}
      onPointerUp={(event) => {
        touchesRef.current.delete(event.pointerId)
        setHeld(Array.from(touchesRef.current.values()))
      }}
      onPointerCancel={(event) => cancelTouch(event.pointerId)}
      onLostPointerCapture={(event) => cancelTouch(event.pointerId)}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          event.stopPropagation()
          touchesRef.current.set(`key-${control}`, control)
          pendingRef.current.add(control)
          setHeld(Array.from(touchesRef.current.values()))
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.stopPropagation()
          touchesRef.current.delete(`key-${control}`)
          setHeld(Array.from(touchesRef.current.values()))
        }
      }}
      onBlur={() => cancelTouch(`key-${control}`)}
      onContextMenu={(event) => event.preventDefault()}
      className="game-touch active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      style={{
        ...buttonStyle,
        minWidth: 44,
        minHeight: 44,
        flex: 1,
        flexDirection: "column",
        gap: 2,
        padding: "3px 1px",
        fontSize: sideControls ? 10 : 12,
        lineHeight: 1,
        ...(control === "pulse" && { borderColor: pulseColor, color: pulseColor }),
        background: held.includes(control) ? "#383248" : color || "#625b72",
        touchAction: "none",
        userSelect: "none",
      }}
    >
      {icon}
      {["attack", "jump", "dodge", "pulse"].includes(control) && <span>{label}</span>}
      {shortcut && (
        <kbd
          aria-hidden="true"
          style={{
            font: "bold 11px monospace",
            padding: "2px 4px",
            border: "1px solid #f1dfbd88",
            borderRadius: 3,
            background: "#28223366",
          }}
        >
          {shortcut}
        </kbd>
      )}
    </button>
  )

  return (
    <section
      aria-label="Block Party Brawl game"
      data-game="block-party-brawl"
      data-phase={status}
      data-pulse={pulseState}
      data-player-x={hud.x.toFixed(3)}
      data-player-y={hud.y.toFixed(3)}
      className="game-touch"
      data-landscape-controls={sideControls || undefined}
      style={{
        display: sideControls ? "grid" : "flex",
        gridTemplateColumns: "160px minmax(0, 1fr) 104px",
        gridTemplateRows: "auto minmax(0, 1fr)",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        minHeight: 0,
        background: "#464052",
        color: "#faefd6",
        fontFamily: "'Trebuchet MS', Arial, sans-serif",
      }}
    >
      <div
        style={{
          gridColumn: "1 / -1",
          display: "flex",
          gap: 12,
          alignItems: "center",
          justifyContent: "space-between",
          background: "#51485f",
          padding: landscape ? "4px 12px" : "8px 12px",
          borderBottom: "2px solid #342e45",
          flexShrink: 0,
        }}
      >
        <strong style={{ fontSize: 15 }}>Block Party Brawl</strong>
        {landscape && pulseMeter}
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            aria-label={status === "paused" ? "Resume brawl" : "Pause brawl"}
            disabled={status !== "playing" && status !== "paused"}
            onClick={status === "paused" ? resume : pause}
            style={{
              ...buttonStyle,
              minHeight: 44,
              minWidth: 44,
              padding: "5px 9px",
              opacity: status !== "playing" && status !== "paused" ? 0.4 : 1,
            }}
          >
            {status === "paused" ? <Play size={16} /> : <Pause size={16} />}
          </button>
          <button
            type="button"
            aria-label="Restart brawl"
            onClick={start}
            style={{ ...buttonStyle, minHeight: 44, minWidth: 44, padding: "5px 9px" }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>
      <div style={{ position: "relative", gridColumn: 2, gridRow: 2, flex: "1 1 auto", minHeight: 100, overflow: "hidden" }}>
        <canvas
          ref={canvasRef}
          aria-label="A street brawl on Fulton Street. Move Raf between lanes to dodge rival crews and reach the rooftop."
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        />
        <div
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            right: 12,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
            pointerEvents: "none",
          }}
        >
          <div style={{ padding: "8px 10px", borderRadius: 6, background: "#383348dc", minWidth: 120 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
              <Heart size={13} fill="#e9a297" color="#e9a297" />
              <strong>{hud.health}</strong>
              <span style={{ color: "#c7bfcb" }}> / 100</span>
            </div>
            <div
              role="meter"
              aria-label="Player health"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={hud.health}
              style={{ height: 6, marginTop: 5, background: "#27253b", borderRadius: 3, overflow: "hidden" }}
            >
              <div
                style={{ width: `${hud.health}%`, height: "100%", background: hud.health < 30 ? "#ef8b83" : "#aad5bb" }}
              />
            </div>
            {!landscape && pulseMeter}
          </div>
          <div
            style={{ textAlign: "right", padding: "8px 10px", borderRadius: 6, background: "#383348dc", fontSize: 11 }}
          >
            <strong style={{ fontSize: 13 }}>
              {hud.wave + 1}/{BRAWL_WAVES.length} · {BRAWL_WAVES[hud.wave]}
            </strong>
            <div>
              {hud.enemies} {hud.enemies === 1 ? "rival" : "rivals"} left · {hud.score.toLocaleString()} pts
            </div>
          </div>
        </div>
        {hud.combo > 1 && status === "playing" && (
          <div
            style={{
              position: "absolute",
              left: 20,
              top: landscape ? 72 : 94,
              color: "#fff0bd",
              fontSize: landscape ? 17 : 25,
              fontWeight: 900,
              fontStyle: "italic",
              textShadow: "2px 2px #5c486a",
            }}
          >
            {hud.combo} hit combo
          </div>
        )}
        {status !== "playing" && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              padding: 14,
              display: status === "won" || status === "lost" ? "block" : "flex",
              alignItems: "center",
              justifyContent: "center",
              overflowY: "auto",
              overscrollBehavior: "contain",
              background: "#38314b60",
            }}
          >
            <div
              className="intro-card"
              style={{
                width: "min(390px, 100%)",
                margin: status === "won" || status === "lost" ? "0 auto" : "auto",
                padding: "clamp(16px, 3vw, 24px)",
                borderRadius: 10,
                border: "3px solid #d39ab2",
                background: "#f3e6d0",
                color: "#4d445d",
                textAlign: "center",
                boxShadow: "0 7px 0 #382a4f50",
              }}
            >
              <h2 style={{ margin: "0 0 10px", fontWeight: 900, fontSize: 30, lineHeight: 1.06, letterSpacing: -1 }}>
                {status === "ready"
                  ? "Save the block party."
                  : status === "paused"
                    ? "On a break."
                    : status === "won"
                      ? "Turn it up. You did it."
                      : "One more round?"}
              </h2>
              <p style={{ fontSize: 13, margin: "0 0 15px", lineHeight: 1.5 }}>
                {status === "ready"
                  ? `Five crews guard the rooftop. Hold ${touch ? "Pulse" : "L"} on the move. Release on gold to blast rivals on both sides.`
                  : status === "paused"
                    ? `Dodge the lit lane. Hold ${touch ? "Pulse" : "L"} and release on gold when rivals surround you.`
                    : status === "won"
                      ? `All five blocks cleared. ${hud.score.toLocaleString()} points. The party is back.`
                      : `${hud.score.toLocaleString()} points. Watch the pavement light up, then jump or dodge.`}
              </p>
              {status === "ready" && (
                <HowToPlay
                  style={{
                    textAlign: "left",
                    background: "#e5d9c9",
                    borderRadius: 5,
                    padding: "10px 12px",
                    fontSize: 12,
                    lineHeight: 1.8,
                    marginBottom: 16,
                  }}
                >
                  {!touch && (
                    <>
                      <div>
                        <strong>Arrows / WASD</strong> move &nbsp; <strong>J</strong> punch
                      </div>
                      <div>
                        <strong>Space</strong> jump &nbsp; <strong>K</strong> dodge
                      </div>
                    </>
                  )}
                  <div>Jump + punch for a kick. Step out of the lit lane to dodge.</div>
                  <div>Grab health drops. Follow the arrows between blocks.</div>
                  <div>
                    {touch
                      ? "Hold Punch for combos. Choose stick or arrows below. Pause to switch."
                      : "Hold J for punch combos. Esc pauses. R restarts."}
                  </div>
                </HowToPlay>
              )}
              <button
                type="button"
                onClick={status === "paused" ? resume : start}
                style={{ ...buttonStyle, background: "#925274", padding: "12px 24px", minHeight: 46 }}
                className="intro-card-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-purple-800"
              >
                <Play size={16} fill="currentColor" />
                {status === "ready" ? "Hit the street" : status === "paused" ? "Back to the block" : "Play again"}
              </button>
              {(status === "won" || status === "lost") && (
                <div style={{ marginTop: 16 }}>
                  <PersonalBestLine key={`brawl-best-${runId.current}`} id="block-party-brawl" value={gameRef.current.score} color="#5b2c4a" />
                  <ScoreEntry
                    key={`block-party-brawl-${runId.current}`}
                    gameName="block-party-brawl"
                    score={gameRef.current.score}
                    level={gameRef.current.wave + 1}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {touch && <div style={{ display: sideControls ? "contents" : "flex", gap: 10, alignItems: "center", padding: "6px 10px", borderTop: "2px solid #342e45", flexShrink: 0 }}>
        <div style={{ gridColumn: 1, gridRow: 2, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: sideControls ? 8 : 0, flexShrink: 0 }}>
        {controlMode === "stick" ? (
          <GameJoystick
            label="Move brawler"
            size={88}
            disabled={!active || status !== "playing"}
            resetKey={runId.current}
            onChange={(value) => { stick.current = value }}
          />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 44px)", gap: 3 }}>
            <span />
            {controlButton("up", "Move up", <ArrowUp size={18} />)}
            <span />
            {controlButton("left", "Move left", <ArrowLeft size={18} />)}
            {controlButton("down", "Move down", <ArrowDown size={18} />)}
            {controlButton("right", "Move right", <ArrowRight size={18} />)}
          </div>
        )}
        {sideControls && status !== "playing" && <GameControlChoice value={controlMode} onChange={(mode) => { clearInput(); setControlMode(mode) }} />}
        </div>
        <div style={{ gridColumn: 3, gridRow: 2, display: "flex", flexDirection: "column", justifyContent: "center", padding: sideControls ? 6 : 0, gap: 6, flex: 1, minWidth: 0 }}>
          {!sideControls && status !== "playing" && <GameControlChoice value={controlMode} onChange={(mode) => { clearInput(); setControlMode(mode) }} />}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(44px, 1fr))", gap: 4 }}>
            {controlButton("dodge", "Dodge", <ChevronsRight size={20} />, "#5c7890")}
            {controlButton("jump", "Jump", <ArrowUp size={20} />, "#817087")}
            {controlButton("pulse", "Pulse", <Disc3 size={20} />, "#194551")}
            {controlButton("attack", "Punch", <Zap size={20} />, "#a65e7b")}
          </div>
          <span style={{ textAlign: "right", fontSize: 11, color: "#d8ceda" }}>
            {hud.dodge > 0 ? "Dodge recharging…" : "Dodge ready"}
          </span>
        </div>
      </div>}
      {!touch && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "4px 14px",
            padding: "7px 12px",
            borderTop: "2px solid #342e45",
            fontSize: 12,
            lineHeight: 1.5,
            color: "#e6dcea",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px" }}>
            <span>
              <strong style={{ color: "#fcf1d6" }}>Arrows / WASD</strong> move
            </span>
            <span>
              <strong style={{ color: "#fcf1d6" }}>J</strong> punch
            </span>
            <span>
              <strong style={{ color: "#fcf1d6" }}>Space</strong> jump
            </span>
            <span>
              <strong style={{ color: "#fcf1d6" }}>K</strong> dodge
            </span>
            <span>
              Hold <strong style={{ color: "#fcf1d6" }}>L</strong> for Pulse
            </span>
            <span>
              <strong style={{ color: "#fcf1d6" }}>Esc</strong> pause
            </span>
          </div>
          <span>{hud.dodge > 0 ? "Dodge recharging…" : "Dodge ready"}</span>
        </div>
      )}
      <span role="status" className="sr-only">
        {status === "won"
          ? "All five blocks cleared. You win."
          : status === "lost"
            ? "Out of health. Game over."
            : status === "paused"
              ? "Game paused."
              : ""}
      </span>
    </section>
  )
}
