"use client"

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react"
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pause, Volume2, VolumeX, Volleyball, X } from "lucide-react"
import { useTouchControls } from "@/components/ui/useTouchControls"
import { readGameStorage, writeGameStorage } from "@/lib/game-utils"
import { advanceBout, advanceStoop, boutResult, createBout, createStoop, rivalFor, stepStoop, stoopFinishFrame, STOOP_FINISH_FRAMES, STOOP_IDLE, STOOP_CAST, STOOP_LADDER, type StoopInput } from "@/lib/stoop-fighter-engine"
import { createStoopBall, stepStoopBall, STOOP_HOT } from "@/lib/stoop-ball-engine"
import { createStoopScene, loadStoopPictures, stoopScore, type StoopPictures, VENUES } from "@/lib/stoop-fighter-scene"
import { fetchStoopFile } from "@/lib/stoop-fighter-model"
import { createRingView } from "@/lib/stoop-ring"
import { createStoopSound } from "@/lib/stoop-sound"
import portraits from "./stoop-lineup.webp"
import styles from "./StoopFighter.module.css"

type Action = keyof StoopInput
type Panel = "ready" | "playing" | "paused" | "finishing" | "result"
const keys: Record<string, Action> = {
  a: "left", d: "right", w: "up", s: "down",
  arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down",
  j: "punch", k: "kick", l: "guard",
}
const directions = [
  ["left", "Left", ChevronLeft], ["up", "Jump", ChevronUp],
  ["down", "Crouch", ChevronDown], ["right", "Right", ChevronRight],
] as const
const attacks = [["punch","Punch"],["kick","Kick"],["guard","Guard"]] as const
const soundKey = "raffi-stoop-sound-v1"
const rallyKey = "raffi-stoop-ball-best-v1"

type Props = {
  active?: boolean
  onClose: () => void
  /** One round for a way back up to the roof, instead of the ladder. */
  bout?: { seed: number; onDone: (won: boolean) => void }
}

function Health({ name, value }: { name: string; value: ReturnType<typeof stoopScore>["player"] }) {
  const { hp, worn, wins } = value
  return <div className={styles.side}>
    <div className={styles.rail} role="meter" aria-label={name + " health"}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={hp}>
      <i style={{ width: worn + "%" }} />
      <b style={{ width: hp + "%" }} data-low={hp <= 25} />
    </div>
    <div className={styles.plate}>
      <strong>{name}</strong>
      <span>{hp}%</span>
      <span className={styles.rounds} role="img" aria-label={name + " rounds won: " + wins}>
        <i data-won={wins >= 1}/><i data-won={wins >= 2}/>
      </span>
    </div>
  </div>
}

function BallStrip({ rally, charge }: { rally: number; charge: number }) {
  const hot = charge >= STOOP_HOT
  return <div className={styles.strip} data-hot={hot}>
    <span>Rally {rally}</span>
    <div className={styles.power} role="progressbar" aria-label="Ball charge" aria-valuenow={charge}
      aria-valuetext={charge + (hot ? "% · Breaks guard" : "%")}>
      <i style={{ width: charge + "%" }} />
      <b style={{ left: STOOP_HOT + "%" }} />
    </div>
    <span>{hot ? "Hot" : "Charge"} {charge}%</span>
  </div>
}

export default function StoopFighter({ active = true, onClose, bout }: Props) {
  const touch = useTouchControls()
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof createRingView>>(null)
  const [fallback, setFallback] = useState(false)
  // Fighters arrive one file each; the bell waits until both are in the ring.
  const [painted, setPainted] = useState("")
  const [pictures, setPictures] = useState<StoopPictures | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const primary = useRef<HTMLButtonElement>(null)
  const [match, setMatch] = useState(() => bout ? createBout(bout.seed) : createStoop())
  const [score, setScore] = useState(() => stoopScore(match))
  const [ballScore, setBallScore] = useState({ rally: 0, charge: 0 })
  const [best, setBest] = useState(0)
  const isBall = !!match.ball
  const { pick, rival: opponent, stage: venue } = match
  const pairing = [fallback, pick, opponent, venue].join("-")
  const arriving = painted !== pairing
  const pair = pictures?.pick === pick && pictures.rival === opponent ? pictures : null
  const choose = useCallback((index: number, ball = false) => {
    const next = ball ? createStoopBall(index) : createStoop(index)
    setPainted("")
    setMatch(next)
    setPhase("intro")
    setScore(stoopScore(next))
    if (next.ball) setBallScore({ rally: next.ball.rally, charge: next.ball.charge })
  }, [])
  const [panel, show] = useState<Panel>("ready")
  const [phase, setPhase] = useState(match.phase)
  const [muted, setMuted] = useState(false)
  const sound = useRef<ReturnType<typeof createStoopSound> | null>(null)
  const inputs = useRef(new Map<string | number, Action>())
  // Even a tap that starts and ends between two display frames gets a tick.
  const taps = useRef(new Set<Action>())
  const live = useRef(false)
  const change = useCallback((next: Panel) => {
    live.current = next === "playing"
    inputs.current.clear()
    taps.current.clear()
    if (!live.current && next !== "finishing") sound.current?.mute(true)
    show(next)
  }, [])

  const pause = useCallback(() => {
    if (live.current) change("paused")
  }, [change])

  useEffect(() => {
    const target = stage.current
    if (!target || fallback) return
    // An embedded phone can already have the city and bar in GPU memory.
    // Lose only the 3D view if the device refuses another context.
    const lost = () => { setFallback(true); pause() }
    target.addEventListener("webglcontextlost", lost)
    try { view.current = createRingView(target) } catch { view.current = null }
    if (!view.current) setFallback(true)
    let gone = false
    view.current?.broken.catch(() => { if (!gone) setFallback(true) })
    return () => {
      gone = true
      target.removeEventListener("webglcontextlost", lost)
      view.current?.dispose()
      view.current = null
    }
  }, [fallback, pause])

  useEffect(() => {
    const audio = createStoopSound()
    sound.current = audio
    setMuted(readGameStorage(soundKey) === "off")
    setBest(Number(readGameStorage(rallyKey)) || 0)
    return () => { audio.dispose(); sound.current = null }
  }, [])
  useEffect(() => {
    if (!active && panel === "finishing") change("result")
    else if (!active) pause()
    else if (panel === "playing") canvas.current?.focus({ preventScroll: true })
    else primary.current?.focus({ preventScroll: true })
  }, [active, panel, pause, change, isBall])

  useEffect(() => {
    if (panel === "result" && match.ball && match.ball.best > best) {
      setBest(match.ball.best)
      writeGameStorage(rallyKey, String(match.ball.best))
    }
  }, [panel, match, best])

  function go() {
    if (!active) return
    if (panel === "result" && bout) {
      const settled = boutResult(match)
      if (settled) return bout.onDone(settled === "won")
      advanceBout(match)
    } else if (panel === "result" && !isBall) advanceStoop(match)
    if (panel === "result" && isBall) choose(pick, true)
    else setPhase(match.phase)
    sound.current?.mute(muted)
    if (!muted) sound.current?.unlock()
    change("playing")
  }

  const close = useCallback(() => {
    if (bout && boutResult(match) === "won") bout.onDone(true)
    else onClose()
  }, [bout, match, onClose])

  function flipMute() {
    setMuted(!muted)
    writeGameStorage(soundKey, muted ? "on" : "off")
    sound.current?.mute(!muted)
    if (muted && live.current) sound.current?.unlock()
  }

  useEffect(() => {
    if (!fallback) return
    setFailed(false)
    setPictures(null)
    return loadStoopPictures(pick, opponent, setPictures, () => setFailed(true))
  }, [fallback, pick, opponent, retry])

  useEffect(() => {
    if (!active || !canvas.current || (fallback ? !pair : !view.current)) return
    const overlay = createStoopScene(canvas.current, pair)
    let lastScore: ReturnType<typeof stoopScore> | undefined
    let lastRally = -1, lastCharge = -1
    function draw(state = match) {
      const ring = view.current
      const facing = panel === "ready"
      if (!facing) {
        const next = stoopScore(state, lastScore)
        if (next !== lastScore) setScore(next)
        lastScore = next
        if (state.ball && (state.ball.rally !== lastRally || state.ball.charge !== lastCharge)) {
          lastRally = state.ball.rally
          lastCharge = state.ball.charge
          setBallScore({ rally: lastRally, charge: lastCharge })
        }
      }
      const projection = ring ? { impact: ring.paint(state,facing) } : undefined
      overlay(state, facing && bout ? "bout" : facing, projection)
      if (!ring || ring.ready(state)) setPainted(pairing)
      // A still picture is drawn once more when somebody steps in.
      if (ring) ring.arrived = () => draw(state)
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (panel === "result") {
      draw(stoopFinishFrame(match,STOOP_FINISH_FRAMES))
      return
    }
    draw()
    if (panel === "ready" && !reduced) {
      // Animate the selection preview at half rate, off the combat clock.
      let id = 0, previous = 0
      const preview = (now: number) => {
        if (now - previous >= 1000/30 && !document.hidden) {
          draw({ ...match, frame: Math.floor(now*.06) })
          previous = now
        }
        id = requestAnimationFrame(preview)
      }
      id = requestAnimationFrame(preview)
      return () => cancelAnimationFrame(id)
    }
    // Let the bell ring and the fighters land before showing the next
    // round. No inputs, audio triggers or combat ticks during the finish.
    if (panel === "finishing") {
      const start = performance.now()
      let finalFrame = 0
      const land = (now: number) => {
        const t = Math.floor((now-start)*.06)
        draw(stoopFinishFrame(match,t))
        if (t < STOOP_FINISH_FRAMES) finalFrame = requestAnimationFrame(land)
        else change("result")
      }
      finalFrame = requestAnimationFrame(land)
      return () => cancelAnimationFrame(finalFrame)
    }
    if (panel !== "playing") return
    let last = performance.now(), debt = 0, frame = 0
    const tick = (now: number) => {
      if (!live.current) return
      debt += Math.min(.1, (now - last)/1000)
      last = now
      if (view.current && !view.current.ready(match)) {
        debt = 0
        draw()
        frame = requestAnimationFrame(tick)
        return
      }
      while (debt >= 1/60) {
        const input = { ...STOOP_IDLE }
        inputs.current.forEach(a => { input[a] = true })
        taps.current.forEach(a => { input[a] = true })
        taps.current.clear()
        const before = match.phase
        if (match.ball) stepStoopBall(match, input)
        else stepStoop(match, input)
        sound.current?.update(match)
        debt -= 1/60
        if (before !== match.phase) {
          setPhase(match.phase)
          if (match.phase !== "fight") {
            change(!reduced && (!match.player.hp || !match.cpu.hp) ? "finishing" : "result")
            return
          }
        }
      }
      draw()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active, panel, match, change, fallback, bout, pair, pairing])

  const next = phase === "match" && !bout && !isBall ? STOOP_LADDER[match.stage+1] : null
  const upNext = next && rivalFor(match.pick,match.stage+1)
  useEffect(() => {
    // Read the result while the next rival walks over.
    if (panel === "result" && upNext !== null && !fallback) fetchStoopFile(upNext).catch(() => {})
  }, [panel, upNext, fallback])

  useEffect(() => {
    if (!active) return
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const key = e.key.toLowerCase()
      if (panel === "ready" && !bout && !isBall && ["arrowleft","arrowright","arrowup","arrowdown"].includes(key)) {
        e.preventDefault()
        if (e.repeat) return
        const offset = key === "arrowleft" ? -1 : key === "arrowright" ? 1 : key === "arrowup" ? -4 : 4
        choose((match.pick+offset+STOOP_CAST.length)%STOOP_CAST.length)
        primary.current?.focus({ preventScroll: true })
      } else if (key === "escape" || key === "p") {
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) {
          if (live.current) pause()
          else if (key === "escape") close()
          else if (panel === "paused") primary.current?.click()
        }
      } else if (live.current && keys[key]) {
        e.preventDefault()
        if (!e.repeat) {
          inputs.current.set(key,keys[key])
          taps.current.add(keys[key])
        }
      }
    }
    const up = (e: KeyboardEvent) => inputs.current.delete(e.key.toLowerCase())
    const blur = () => panel === "finishing" ? change("result") : pause()
    const hidden = () => { if (document.hidden) blur() }
    window.addEventListener("keydown",down,true)
    window.addEventListener("keyup",up)
    window.addEventListener("blur",blur)
    document.addEventListener("visibilitychange",hidden)
    return () => {
      window.removeEventListener("keydown",down,true)
      window.removeEventListener("keyup",up)
      window.removeEventListener("blur",blur)
      document.removeEventListener("visibilitychange",hidden)
    }
  }, [active, panel, pause, close, choose, match.pick, change, bout, isBall])

  function pad(action: Action) {
    const release = (e: PointerEvent<HTMLButtonElement>) => { inputs.current.delete(e.pointerId) }
    return {
      "data-pad": action,
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        inputs.current.set(e.pointerId,action)
        taps.current.add(action)
      },
      onPointerMove(e: PointerEvent<HTMLButtonElement>) {
        if (!inputs.current.has(e.pointerId)) return
        const target = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-pad]")
        const next = target?.dataset.pad as Action | undefined
        if (next && next !== inputs.current.get(e.pointerId)) {
          inputs.current.set(e.pointerId,next)
          taps.current.add(next)
        }
      },
      onPointerUp: release, onLostPointerCapture: release, onPointerCancel: release,
      onClick(e: React.MouseEvent) { if (e.detail === 0) taps.current.add(action) },
    }
  }
  const started = panel === "playing"
  const selecting = panel === "ready" && !bout && !isBall
  const backToRoster = () => { choose(pick); change("ready") }
  const player = STOOP_CAST[match.pick]
  const rival = STOOP_CAST[match.rival]
  const stageInfo = STOOP_LADDER[match.stage]
  const settled = bout && panel === "result" ? boutResult(match) : null
  const title = bout && panel !== "paused" ? (settled === "won" ? "Back up you go!" : settled === "lost" ? "Out cold" : panel === "result" ? "Draw. Go again" : "You landed on the stoop") : panel === "paused" ? "Paused"
    : phase === "won" ? "Block champion!" : phase === "lost" ? "Match lost" : phase === "match" ? "Match won" : match.prompt
  const button = bout && panel !== "paused" ? (settled === "won" ? "Climb to the roof" : settled === "lost" ? "Leave it there" : "Fight") : panel === "ready" ? "Fight" : panel === "paused" ? "Resume" : phase === "lost" ? "Rematch"
    : phase === "won" ? "New ladder" : phase === "match" ? "Next fighter" : "Next round"

  return <section role="dialog" aria-modal="true" aria-label="Stoop Fighter" data-stoop-phase={started ? phase : panel} data-view={fallback ? "illustrated" : "3d"}
    data-stoop-mode={isBall ? "ball" : bout ? "bout" : "ladder"}
    data-stoop-rally={isBall ? ballScore.rally : undefined} data-stoop-charge={isBall ? ballScore.charge : undefined}
    data-fighters={arriving ? "arriving" : "ready"} data-bout={!!bout} data-pick={player.name} className={styles.cabinet}>
    <div className={styles.top}>
      <span>{isBall ? `Stoop Ball · ${VENUES[match.stage]}` : bout ? `Stoop Fighter · ${VENUES[match.stage]}` : panel === "ready" ? "Stoop Fighter · Arcade mode" : `${match.stage+1}/${STOOP_LADDER.length} · ${stageInfo.title} · ${VENUES[match.stage]}`}</span>
      <button onClick={flipMute} aria-label={muted ? "Turn fight sound on" : "Mute fight"}>{muted ? <VolumeX/> : <Volume2/>}</button>
      {started ? <button onClick={pause} aria-label="Pause fight"><Pause/></button>
        : <button onClick={close} aria-label="Leave fight"><X/></button>}
    </div>
    <div className={styles.arena} aria-busy={arriving}>
      {!fallback && <canvas ref={stage} width={960} height={540} aria-hidden="true" />}
      <canvas ref={canvas} tabIndex={-1} width={1280} height={720} aria-label={selecting
        ? `${player.name} · Arcade ladder: ${STOOP_LADDER.map((_,i)=>STOOP_CAST[rivalFor(match.pick,i)].name).join(", ")}`
        : `${isBall ? "Stoop Ball · " : ""}${player.name} versus ${rival.name}`}/>
      {panel !== "ready" && !arriving && <div className={styles.score} role="group" aria-label="Fight score">
        <Health name={player.name} value={score.player}/>
        <div className={styles.clock} data-urgent={score.seconds <= 10}>
          <span role="timer" aria-label="Seconds remaining">{score.seconds}</span>
          <small>{isBall ? "SEC" : `R${score.round}`}</small>
        </div>
        <Health name={rival.name} value={score.cpu}/>
      </div>}
      {arriving && (failed
        ? <button className={styles.retry} onClick={() => setRetry(n => n + 1)}>Retry loading fighters</button>
        : <div className={styles.arriving} role="status">Fighters stepping up…</div>)}
    </div>
    {isBall && (started || panel === "finishing") && <BallStrip {...ballScore}/>}
    {selecting ? <div className={styles.select}>
      <div className={styles.roster} role="group" aria-label="Choose your fighter">
        {STOOP_CAST.map(({name}, i) =>
          <button key={name} aria-pressed={match.pick === i} onClick={()=>choose(i)}
            style={{ backgroundImage:`url(${portraits.src})`, backgroundPosition:`${i%4*100/3}% ${Math.floor(i/4)*50}%` }}>
            <span>{name}</span>
          </button>)}
      </div>
      <div className={styles.selection}>
        <div aria-live="polite"><strong>{player.name}</strong><span>{player.perk}</span></div>
        <button className={styles.ballButton} onClick={() => choose(pick, true)}>
          <Volleyball size={18} aria-hidden/>Stoop Ball
        </button>
        <button ref={primary} onClick={go}>Fight</button>
      </div>
      <div className={styles.hint}>{touch ? "Punch → Kick → Punch to juggle · Hold ↓ for lows" : "Arrows move · J punch · K kick · L guard · P pause"}</div>
    </div> : match.ball && !started && panel !== "finishing" ? <div className={styles.menu}>
      <div className={styles.rules}>
        <h2 aria-live="polite">{panel === "ready" ? "Stoop Ball" : panel === "paused" ? "Paused" :
          phase === "won" ? "Pier champ!" : phase === "lost" ? "Match lost" : "Draw"}</h2>
        {panel === "result" ? <>
          <b>Longest rally {match.ball.best} · Personal best {Math.max(match.ball.best, best)}</b>
          <p>{player.name} {match.player.hp}% · {rival.name} {match.cpu.hp}%</p>
        </> : <>
          <b>{player.name} vs {rival.name}{best > 0 && ` · Best rally ${best}`}</b>
          <p>Hit your rival with the ball or land it on their side. Win by K.O. or lead after 60 seconds.</p>
          <p>{touch ? "Punch to lob. Kick to smash." : "Arrows move. J to lob. K to smash."} Guard{!touch && " (L)"} below {STOOP_HOT}% to set up a jump kick.</p>
        </>}
      </div>
      <div className={styles.ballActions}>
        <button ref={primary} onClick={go}>{panel === "ready" ? "Start rally" : panel === "paused" ? "Resume" : "Rematch"}</button>
        <button onClick={backToRoster}>Change fighter</button>
      </div>
    </div> : !started && panel !== "finishing" ? <div className={styles.menu}>
      <div className={styles.rules}>
        <h2 aria-live="polite">{title}</h2>
        <b>{bout ? "" : `${match.score} pts · `}{next && upNext !== null ? `${next.title} vs ${STOOP_CAST[upNext].name}` : `${rival.name} · ${rival.style}`}</b>
        <p>{bout && panel === "ready" ? `${rival.name} was sitting there. Win one round and you climb back up with a life.` : settled ? (settled === "won" ? "They’re still up there. You get one life and a full Mix." : "The roof is theirs tonight.") : panel === "result" ? (phase === "won" ? `${player.name} cleared all four matches.` : (next ?? stageInfo).tip) : touch ? "Punch → Kick → Punch to juggle. Hold Guard and tap ↑ to sidestep. Double-tap away to dash back. Hold ↓ for lows." :
          "Arrows move. J punch · K kick · L guard · P pause. J → K → J to juggle. L + ↑ to sidestep. Double-tap away to dash back."}</p>
      </div>
      <button ref={primary} onClick={go}>{button}</button>
      {!bout && (phase === "lost" || phase === "won") && <button onClick={backToRoster}>Change fighter</button>}
    </div> : touch ? <div className={styles.pad} onContextMenu={e => e.preventDefault()}>
      <div className={styles.directions}>
        {directions.map(([action,label,Icon]) => <button key={action} {...pad(action)} aria-label={label}><Icon/></button>)}
      </div>
      <div className={styles.actions}>
        {attacks.map(([action,label]) => <button key={action} {...pad(action)}>{label}</button>)}
      </div>
    </div> : <div className={styles.keys}>Move ← → · Jump ↑ · Low ↓ · J Punch · K Kick · L Guard</div>}
  </section>
}
