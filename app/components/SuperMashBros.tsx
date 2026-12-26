"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowDown, ArrowLeft, ArrowRight, Pause, Play, Volume2, VolumeX } from "lucide-react"
import { useTouchControls } from "../../components/ui/useTouchControls"
import { useWindowActivity } from "../../components/ui/WindowShell"
import { canClimb, climbBack, createMash, MASH_DECKS, mashRecoveryHint, stepMash, type MashInput, type MashState } from "@/lib/mash-engine"
import { drawMash, drawMashLineup } from "@/lib/mash-scene"
import { createMashSound } from "@/lib/mash-sound"
import styles from "./SuperMashBros.module.css"

type Phase = "ready" | "playing" | "paused" | "finish" | "result"
type Action = keyof MashInput
type Props = {
  covered?: boolean
  extras?: ReactNode
  /** Fight one round downstairs for a way back up. */
  onFall?: (seed: number, done: (won: boolean) => void) => void
  onPlayingChange?: (playing: boolean) => void
}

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
  const roof = MASH_DECKS[0]
  if (you.respawn) return "Back on the roof in 1…"
  if (you.grip) return "Mash to counter · Jump to vault"
  if (you.follow) return "Jump now for an uppercut!"
  if (you.stun) return you.vx < 0 ? "Steer right to slow the hit" : "Steer left to slow the hit"
  if (you.deck === -1 && (you.x < roof.x || you.x > roof.right || you.y > roof.y)) {
    return mashRecoveryHint(you)
  }
  if (you.charge === 100) return "Mix ready · Blast both sides!"
  if (you.shield) return "Shield up until you attack"
  if (you.deck > 0) return "↓ + Mash to slam the roof"
  if (game.tick < 180) return "You’re red · Hold Mash up close"
  return game.disc.wait ? "Jump + Mash for a flying kick" : "Grab the gold record to fill Mix"
}

function readout(s: MashState) {
  return {
    cue: s.players[0].grip ? "mash" : s.players[0].follow ? "jump" : null,
    hint: guide(s), seconds: Math.ceil(s.remaining / 60),
    players: s.players.slice(0, s.duel ? 2 : 3).map(({ name, damage, charge, stocks }) => ({ name, damage, charge, stocks })),
  }
}

function Lineup() {
  const banner = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = banner.current?.getContext("2d")
    if (ctx) drawMashLineup(ctx)
  }, [])
  return <canvas className={styles.banner} width={720} height={200} ref={banner} aria-hidden="true" />
}

export default function SuperMashBros({ covered = false, extras, onFall, onPlayingChange }: Props = {}) {
  const { active, minimized } = useWindowActivity()
  const touch = useTouchControls()
  const canvas = useRef<HTMLCanvasElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const rematch = useRef<HTMLButtonElement>(null)
  const [initial] = useState(createMash)
  const game = useRef(initial)
  const sound = useRef<ReturnType<typeof createMashSound> | null>(null)
  const [effects, setEffects] = useState(true)
  const [portrait, setPortrait] = useState(false)
  const [phase, setPhase] = useState<Phase>("ready")
  const current = useRef<Phase>("ready")
  const [hud, setHud] = useState(() => readout(initial))
  const [result, setResult] = useState("")
  const charge = hud.players[0].charge
  const held = useRef(new Map<string, Action>())
  const taps = useRef<MashInput>({})
  const notify = useRef(onPlayingChange)
  useEffect(() => { notify.current = onPlayingChange }, [onPlayingChange])

  const transition = useCallback((next: Phase) => {
    current.current = next
    setPhase(next)
    held.current.clear()
    taps.current = {}
    if (next !== "playing" && next !== "finish") sound.current?.pause()
    notify.current?.(next === "playing")
  }, [])

  const pause = useCallback(() => {
    if (current.current === "playing") transition("paused")
  }, [transition])

  // The stoop covers this cabinet without unmounting the match. Restore
  // keyboard control only once the controls underneath can take focus again.
  useEffect(() => {
    if (root.current) root.current.inert = covered
    if (covered || !active || minimized) return
    if (phase === "playing") canvas.current?.focus({ preventScroll: true })
    else if (phase === "result" && game.current.climbed) rematch.current?.focus({ preventScroll: true })
  }, [covered, active, minimized, phase])

  function resume() {
    setHud(readout(game.current))
    if (effects) {
      sound.current ??= createMashSound()
      sound.current.unlock()
    }
    transition("playing")
  }

  function play(duel = game.current.duel) {
    if (current.current !== "paused") game.current = createMash(duel)
    resume()
  }

  function goDown() {
    const s = game.current
    onFall?.(s.tick, won => {
      if (!won) {
        s.climbed = true
        setHud(readout(s))
        return
      }
      climbBack(s)
      resume()
    })
  }

  useEffect(() => {
    // Let the last hit land before putting menu actions under busy thumbs.
    if (phase !== "finish") return
    const reveal = window.setTimeout(() => transition("result"), 700)
    return () => window.clearTimeout(reveal)
  }, [phase, transition])

  useEffect(() => {
    try { setEffects(localStorage.getItem("raffi-world-muted") !== "1") } catch {}
    const size = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setPortrait(height >= 350 && height >= width * .9)
    })
    if (root.current) size.observe(root.current)
    return () => {
      size.disconnect()
      sound.current?.dispose()
      sound.current = null
    }
  }, [])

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
    drawMash(ctx, s, !portrait || !touch)
    if (phase !== "playing") return
    let frame: number
    let last = performance.now()
    let elapsed = 0
    let hint = "", seconds = -1
    function loop(now: number) {
      if (current.current !== "playing" || !ctx) return
      elapsed += Math.min(100, now - last) * 60 / 1000
      last = now
      let changed = false
      while (elapsed >= 1 && s.winner === null) {
        const input = taps.current
        held.current.forEach(action => { input[action] = true })
        stepMash(s, input)
        if (s.cues.length) changed = true
        for (const cue of s.cues) sound.current?.play(cue)
        taps.current = {}
        elapsed--
      }
      drawMash(ctx, s, !portrait || !touch)
      if (s.winner !== null) {
        setResult(!s.players[0].stocks && s.players.some(p => p.stocks) ? "Off the roof!" :
          s.winner === -1 ? "Draw!" : !s.winner ? "You own the roof!" : s.players[s.winner].name + " wins!")
        setHud(readout(s))
        transition("finish")
        return
      }
      if (changed || hint !== guide(s) || seconds !== Math.ceil(s.remaining / 60)) {
        hint = guide(s)
        seconds = Math.ceil(s.remaining / 60)
        setHud(readout(s))
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [phase, touch, portrait, transition])

  function press(id: string, action: Action) {
    held.current.set(id, action)
    taps.current[action] = true // preserve quick taps between two simulation ticks
  }

  const playing = phase === "playing"
  const falling = phase === "result" && !!onFall && canClimb(game.current)
  const { duel, players: [you] } = game.current
  return (
    <div
      ref={root} className={styles.cabinet}
      data-game="super-mash-bros" data-touch={touch} data-tall={portrait && touch}
      data-phase={phase}
      // Phone taps can blur the canvas to the surrounding surface or to
      // nothing. Keep pointer holds, but never strand a keyboard direction.
      onBlur={event => {
        const next = event.relatedTarget
        if (next && event.currentTarget.contains(next)) return
        if (touch && (!next || next.contains?.(event.currentTarget))) {
          held.current.forEach((_, key) => { if (keys[key]) held.current.delete(key) })
          return
        }
        pause()
      }}
      onKeyDown={event => {
        if (covered || !active || minimized || event.target !== canvas.current) return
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
        <div className={styles.top}>
          {touch && portrait && <div className={styles.scores}>
            {hud.players.map((p, i) => (
              <div key={p.name} style={{ color: [pink, cyan, "#c2fc64"][i] }}>
                <span>{i ? p.name : "You"} {"●".repeat(p.stocks)}</span>
                <strong>{p.stocks ? p.damage + "%" : "Out"}</strong>
                <i style={{ width: p.charge + "%", backgroundColor: p.charge === 100 ? yellow : "currentColor" }} />
              </div>
            ))}
            <b>{hud.seconds}</b>
          </div>}
          <span className={styles.hint}>{hud.hint}</span>
          <button type="button" aria-label="Pause" onClick={pause} style={{ ...button, background: "#382455", color: "white" }}><Pause size={20} /></button>
        </div>
      )}
      <canvas
        ref={canvas} width={touch ? 720 : 1440} height={touch ? 405 : 810} tabIndex={playing ? 0 : -1}
        aria-label={duel ? "You wear red. Knock Pip off the roof." : "Rooftop mixer. You wear red. Knock Pip and Rue off the decks."}
        className={styles.stage}
      />
      {playing && (touch ? (
        <>
          {portrait && <div className={styles.tip}>{hud.hint}</div>}
          <div className={styles.pad} onPointerDown={event => event.preventDefault()}>
            {controls.map(([action, label, child]) => (
              <button
                key={action} type="button" aria-label={label}
                data-action={action} data-cue={action === hud.cue} data-ready={action === "mix" && charge === 100}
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
                  const center = action === "left" ? bounds.right : bounds.left
                  held.current.set(id, event.clientX < center ? "left" : "right")
                }}
                onLostPointerCapture={event => held.current.delete(String(event.pointerId))}
                onPointerCancel={event => held.current.delete(String(event.pointerId))}
                onPointerUp={event => held.current.delete(String(event.pointerId))}
                onClick={event => { if (!event.detail) taps.current[action] = true }}
              ><span>{child}{action === "mix" && (charge === 100 ? "!" : " " + charge + "%")}</span></button>
            ))}
          </div>
        </>
      ) : (
        <div style={{ padding: "7px 10px", fontSize: 13, textAlign: "center", fontWeight: 700 }}>
          ← → Move　 ↑ Jump twice　 ↓ Drop　 J Mash　 K Mix　 P Pause
        </div>
      ))}
      {phase === "finish" && <div role="status" className={styles.finish}>{result}</div>}
      {!playing && phase !== "finish" && (
        <div className={styles.overlay}>
          <div className={styles.menu}>
            {phase === "ready" && <Lineup />}
            <div className={styles.content}>
              <div className={styles.label}>Roof FM · Brooklyn</div>
              <h2 aria-live="polite">{phase === "paused" ? "Mix paused" : phase === "result" ? result : "Super Mash Bros"}</h2>
              <div className={styles.actions}>
                {falling && <button type="button" onClick={goDown} style={button}>
                  <ArrowDown size={17} /> Fight on the stoop
                </button>}
                <button ref={rematch} type="button" onClick={() => play()} style={falling ? { ...button, color: "#fff4d7", background: "#403364" } : button}>
                  <Play size={17} fill="currentColor" />
                  {phase === "paused" ? "Resume" : phase === "result" ? "Rematch" : "Start a mix"}
                </button>
                {phase !== "paused" && <button type="button" onClick={() => play(!duel)}
                  style={{ ...button, color: cyan, background: "#403364" }}>{duel ? "Play trio" : "Duel Pip"}</button>}
                <button type="button" aria-label="Sound effects" aria-pressed={effects} onClick={() => setEffects(v => !v)}
                  style={{ ...button, color: "#fff4d7", background: "#403364" }}>
                  {effects ? <Volume2 size={19}/> : <VolumeX size={19}/>}
                </button>
              </div>
              {phase === "result"
                ? falling ? <p>You landed on somebody’s stoop. Win one round there and climb back up with a life.</p> : <p>{you.hits} {you.hits === 1 ? "hit" : "hits"} · {you.stocks} {you.stocks === 1 ? "life" : "lives"} left · {Math.ceil(game.current.tick / 60)}s played</p>
                : <p>You’re <strong style={{ color: pink }}>red</strong>. {duel ? "Knock Pip off the roof." : "Knock both DJs off the roof."} Higher damage sends them farther.</p>}
              <p className={styles.moves}>{touch
                ? "Hit with Mash, then Jump for an uppercut. Jump twice to recover or Mash from a ledge. ↓ + Mash slams."
                : "← → move · ↑ double jump · J punch, kick or ledge counter · J then ↑ uppercut · ↓ + J slam · K Mix · P pause"}</p>
              <p>Land hits or grab gold vinyl for a <strong style={{ color: yellow }}>Mix</strong> blast.</p>
              {extras}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
