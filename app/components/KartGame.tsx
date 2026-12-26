"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Disc3, Flag, MapPin, Pause, Play, RotateCcw, Volume2, VolumeX, Zap } from "lucide-react"
import { useWindowActivity } from "../../components/ui/WindowShell"
import {
  CIRCUIT_RUNOFF,
  createRace,
  createSprint,
  currentLap,
  DRAFT_TIME,
  DRIFT_READY,
  formatRaceTime,
  ghostAt,
  initialKartMode,
  racePosition,
  sectorDurations,
  SPRINT_COUNTDOWN,
  SPRINT_TRACK,
  sprintGap,
  sprintGhost,
  sprintPosition,
  sprintResult,
  sprintVerdict,
  stepRace,
  stepSprint,
  validateSprintBest,
  validateSprintGhost,
  type RaceState,
  type RaceStatus,
  type SprintBest,
  type SprintChallenge,
  type SprintGhost,
  type SprintResult,
  type SprintState,
  type SprintVerdict,
} from "../../lib/kart-race"
import { BOROUGHS, cupStandings, finishOrder } from "../../lib/borough-cup-engine"
import { createKartScene, createSprintScene } from "../../lib/kart-scene"
import { createKartSound, readSprintSoundMuted, storeSprintSoundMuted, type KartSound } from "../../lib/kart-sound"
import { TESS_CRATE } from "@/public/world/game/last-record-core"
import { FEATURED_RAFS_CRATE } from "@/data/audio-library"
import { useAudio } from "../context/AudioContext"
import ScoreEntry from "./ScoreEntry"
import HowToPlay from "../../components/ui/HowToPlay"
import GameJoystick from "../../components/ui/GameJoystick"
import GameControlChoice, { useGameControlMode } from "../../components/ui/GameControlChoice"
import { useTouchControls } from "../../components/ui/useTouchControls"

type Mode = "sprint" | "circuit" | "cup"
type Control = "left" | "right" | "throttle" | "brake" | "drift"
const KEY_CONTROLS: Record<string, Control> = {
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
  arrowup: "throttle",
  w: "throttle",
  arrowdown: "brake",
  s: "brake",
  shift: "drift",
  " ": "drift",
}
const shellButton: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  minHeight: 42,
  padding: "8px 12px",
  border: "1px solid #a5b5bc",
  borderRadius: 6,
  background: "#f8f8ec",
  color: "#243f55",
  boxShadow: "0 2px 0 #a8b6ba",
  fontWeight: 700,
}

// The sprint's own look: dark wood, record-shop cream, BADCO orange.
const WOOD = "#1d140e"
const PANEL = "#2a1d16"
const LINE = "#5b4433"
const CREAM = "#f2e6c8"
const ORANGE = "#e8692f"
const TEAL = "#4ac6d0"
const MUTED = "#c9b893"
const darkButton: CSSProperties = { ...shellButton, background: "#3a2a1f", color: CREAM, borderColor: "#8a6b52", boxShadow: "0 2px 0 #0d0906" }
const primaryButton: CSSProperties = { ...shellButton, background: ORANGE, color: "#1b2027", borderColor: "#b84d1c", boxShadow: "0 3px 0 #7d3413", padding: "12px 24px", minHeight: 48, fontSize: 16 }
const linkButton: CSSProperties = { background: "none", border: 0, padding: "10px 6px", minHeight: 44, color: MUTED, textDecoration: "underline", textUnderlineOffset: 3, fontSize: 13, fontWeight: 700 }

const BEST_KEY = "raffi-borough-sprint:v1"
const GHOST_KEY = "raffi-borough-sprint-ghost:v1"
const CIRCUIT_BEST_KEY = "raffi-borough-gp-best"
const SECTOR_LABELS = ["Pier", "Bridge", "Old Fulton", "Shop corner"]

const recordFor = (id: string | null) => TESS_CRATE.find((record) => record.id === id) ?? null
const sprintTime = (seconds: number) => (seconds < 60 ? seconds.toFixed(2) : formatRaceTime(seconds))
const signed = (seconds: number) => `${seconds > 0.005 ? "+" : seconds < -0.005 ? "−" : "±"}${Math.abs(seconds).toFixed(2)}`
const newRaceId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`).toLowerCase()

function readJson(key: string): unknown {
  try {
    const text = localStorage.getItem(key)
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* Records and ghosts are optional; racing works without storage. */
  }
}

interface Meter {
  label: string
  name: string
  progress: number
  color: string
}

function raceMeter(race: RaceState): Meter {
  if (race.wasDrifting) {
    const ready = race.driftCharge >= DRIFT_READY
    return {
      label: ready ? "Release to boost!" : "Hold the drift",
      name: "Drift charge",
      progress: Math.min(1, race.driftCharge / DRIFT_READY),
      color: ready ? "#ffe27a" : "#ff9754",
    }
  }
  if (race.boostSource) {
    const slingshot = race.boostSource === "slingshot"
    return {
      label: slingshot ? "Slingshot! Pass now" : race.boostSource === "drift" ? "Drift boost!" : "Record boost!",
      name: "Boost remaining",
      progress: race.boost / race.boostDuration,
      color: slingshot ? "#65ffda" : "#ffce61",
    }
  }
  const rival = race.rivals[race.draftTarget]
  if (race.draftCharge > 0) {
    return {
      label: rival ? `Drafting ${rival.name}` : "Line up again",
      name: "Slipstream charge",
      progress: race.draftCharge / DRAFT_TIME,
      color: "#68eaff",
    }
  }
  return {
    label: race.draftCooldown > 0
      ? `Draft in ${Math.ceil(race.draftCooldown)}s`
      : race.elapsed < 4 ? "Follow blue arrows" : `${race.pickups} records collected`,
    name: "Slipstream charge",
    progress: 0,
    color: "#fff9e5",
  }
}

function sprintMeter(race: SprintState): Meter {
  if (race.wasDrifting) {
    const ready = race.driftCharge >= DRIFT_READY
    return { label: ready ? "Let go for a boost" : "Hold the drift", name: "Drift charge", progress: Math.min(1, race.driftCharge / DRIFT_READY), color: ready ? "#ffe27a" : "#ff9754" }
  }
  if (race.boostSource) {
    const label = race.boostSource === "slingshot" ? "Slingshot" : race.boostSource === "drift" ? "Drift boost" : "Vinyl boost"
    return { label, name: "Boost remaining", progress: race.boost / race.boostDuration, color: race.boostSource === "slingshot" ? "#ffffff" : "#ffce61" }
  }
  if (race.draftReady) return { label: "Tow ready · swing out", name: "Slipstream charge", progress: 1, color: "#ffffff" }
  if (race.draftCharge > 0) return { label: "In Tess’s wake", name: "Slipstream charge", progress: race.draftCharge / DRAFT_TIME, color: "#68eaff" }
  const pier = SPRINT_TRACK.corners[0]
  const label = race.status !== "ready" && race.distance < pier.start - 15
    ? "Pier ahead: inside or wide?"
    : race.draftCooldown > 0 ? `Tow again in ${Math.ceil(race.draftCooldown)}s` : ""
  return { label, name: "Slipstream charge", progress: 0, color: CREAM }
}

// What flashes in the middle of the screen. Only the most important thing of a frame shows.
const CALLOUTS: Record<string, { text: string; color: string; rank: number }> = {
  go: { text: "GO", color: TEAL, rank: 10 },
  pass: { text: "PASSED TESS", color: TEAL, rank: 9 },
  "clean-exit": { text: "CLEAN EXIT", color: "#ffe27a", rank: 8 },
  slingshot: { text: "SLINGSHOT", color: "#ffffff", rank: 7 },
  "draft-ready": { text: "TOW READY · SWING OUT", color: "#ffffff", rank: 6 },
  scrape: { text: "SCRAPE", color: "#ff7a59", rank: 6 },
  braking: { text: "TESS IS BRAKING", color: "#ff4b3a", rank: 5 },
  vinyl: { text: "VINYL BOOST", color: "#ffce61", rank: 5 },
  "drift-boost": { text: "DRIFT BOOST", color: "#ffe27a", rank: 4 },
  "drift-fizzle": { text: "TOO SOON · NO BOOST", color: "#ff9754", rank: 4 },
  "draft-lost": { text: "TOW FADED", color: MUTED, rank: 3 },
  passed: { text: "TESS IS THROUGH", color: ORANGE, rank: 3 },
  bump: { text: "CONTACT", color: "#ff7a59", rank: 2 },
}

interface SprintFinish {
  won: boolean
  time: number
  rival: number | null
  verdict: SprintVerdict
  newBest: boolean
  previousBest: number | null
  mine: number[]
  theirs: number[] | null
  challenged: boolean
  stake: string | null
  closePasses: number
  cleanExits: number
}

export interface KartGameProps {
  fromFloor?: boolean
  /** Set when the city sends you here to race Tess for a record. */
  challenge?: SprintChallenge | null
  /** Called once for each finished race of a challenge, never for practice. */
  onResult?: (result: SprintResult) => void
  /** Back to the exact spot in the city. */
  onExit?: () => void
  /** Names the place `onExit` goes to. */
  exitLabel?: string
}

export default function KartGame({ fromFloor = false, challenge = null, onResult, onExit, exitLabel = "Back to the block" }: KartGameProps) {
  const { active } = useWindowActivity()
  const { playTrack, currentTrack } = useAudio()
  const [landscape, setLandscape] = useState(false)
  useEffect(() => {
    const query = window.matchMedia("(min-width: 600px) and (max-height: 540px)")
    const sync = () => setLandscape(query.matches)
    sync()
    query.addEventListener("change", sync)
    return () => query.removeEventListener("change", sync)
  }, [])
  // Desktop gives the whole frame to the track; keyboard hints replace the touch pads.
  const touch = useTouchControls()
  const sideControls = landscape && touch
  const hostRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<Mode>(() => initialKartMode(challenge, fromFloor))
  // Commit a result only on Next. Restarting a round cannot bank points twice.
  const [history, setHistory] = useState<number[][]>([])
  const round = history.length
  const course = mode === "cup" ? BOROUGHS[round] : null
  const modeRef = useRef<Mode>(mode)
  modeRef.current = mode
  const circuitRef = useRef(createRace(course ? round : undefined))
  const sprintRef = useRef<SprintState>(createSprint())
  const runId = useRef(0)
  const keysRef = useRef(new Set<string>())
  const touchRef = useRef(new Map<number | string, Control>())
  const stick = useRef({ x: 0, y: 0 })
  const [controlMode, setControlMode] = useGameControlMode("borough-gp")
  const activeRef = useRef(active)
  const resumeStatus = useRef<RaceStatus>("racing")
  const [status, setStatus] = useState<RaceStatus>("ready")
  const [error, setError] = useState(false)
  const [best, setBest] = useState<number | null>(null)
  const [held, setHeld] = useState<Control[]>([])
  const [hud, setHud] = useState({
    lap: 1,
    lane: 0,
    position: 6,
    speed: 0,
    time: "0:00.00",
    meter: raceMeter(circuitRef.current),
    drop: false, launch: false, hits: 0,
    countdown: 3,
  })
  const [map, setMap] = useState({ points: "", x: 50, y: 86, rivals: [] as { x: number; y: number }[] })

  // Sprint: personal best and ghost live in their own keys, apart from three-lap records.
  const bestRef = useRef<SprintBest | null>(null)
  const ghostRef = useRef<SprintGhost | null>(null)
  const [sprintBest, setSprintBest] = useState<SprintBest | null>(null)
  const [sprintHud, setSprintHud] = useState({
    position: 1 as 1 | 2,
    gap: 0,
    time: "0.00",
    speed: 0,
    lane: -2.6,
    meter: sprintMeter(sprintRef.current),
    countdown: 3,
    me: 0,
    tess: 0,
    ghost: null as number | null,
  })
  const [callout, setCallout] = useState<{ text: string; color: string; id: number } | null>(null)
  const [split, setSplit] = useState<{ text: string; delta: string; good: boolean | null; id: number } | null>(null)
  const [finish, setFinish] = useState<SprintFinish | null>(null)
  const [muted, setMuted] = useState(false)
  const soundRef = useRef<KartSound | null>(null)

  // The challenge from the city, and what is on the line for the race being run.
  const challengeRef = useRef<SprintChallenge | null>(challenge)
  const crateRef = useRef<string[]>(challenge?.crate ?? [])
  const [crate, setCrate] = useState<string[]>(challenge?.crate ?? [])
  const stakeRef = useRef<string | null>(challenge?.stake ?? null)
  const [stake, setStake] = useState<string | null>(challenge?.stake ?? null)
  const raceChallengeRef = useRef<SprintChallenge | null>(null)
  const raceStakeRef = useRef<string | null>(null)
  const raceIdRef = useRef("")
  const reportedRef = useRef(new Set<string>())
  const startedChallenge = useRef<string | null>(null)
  const onResultRef = useRef(onResult)
  onResultRef.current = onResult
  const onExitRef = useRef(onExit)
  onExitRef.current = onExit

  const clearControls = useCallback(() => {
    keysRef.current.clear()
    touchRef.current.clear()
    stick.current = { x: 0, y: 0 }
    setHeld([])
  }, [])

  const currentRace = useCallback(() => (modeRef.current === "sprint" ? sprintRef.current : circuitRef.current), [])

  const pause = useCallback(() => {
    const race = currentRace()
    if (race.status !== "racing" && race.status !== "countdown") return
    resumeStatus.current = race.status
    race.status = "paused"
    setStatus("paused")
    clearControls()
  }, [clearControls, currentRace])

  const start = useCallback(() => {
    clearControls()
    runId.current++
    soundRef.current?.unlock()
    if (modeRef.current === "sprint") {
      const race = createSprint()
      race.status = "countdown"
      sprintRef.current = race
      raceChallengeRef.current = challengeRef.current
      raceStakeRef.current = challengeRef.current ? stakeRef.current : null
      raceIdRef.current = newRaceId()
      setFinish(null)
      setCallout(null)
      setSplit(null)
    } else {
      circuitRef.current = createRace(modeRef.current === "cup" ? round : undefined)
      circuitRef.current.status = "countdown"
    }
    setStatus("countdown")
  }, [clearControls, round])

  const resume = useCallback(() => {
    clearControls()
    soundRef.current?.unlock()
    currentRace().status = resumeStatus.current
    setStatus(resumeStatus.current)
  }, [clearControls, currentRace])

  function advanceCup() {
    const race = circuitRef.current
    if (!race.cup || race.status !== "finished") return
    const next = round + 1 === BOROUGHS.length ? [] : [...history, finishOrder(race.distance, race.rivals)]
    clearControls()
    circuitRef.current = createRace(next.length)
    setHistory(next)
    setStatus("ready")
  }

  function dropBass() {
    const race = circuitRef.current
    if (activeRef.current && race.status === "racing" && race.cup?.held) race.cup.use = true
  }

  const switchMode = useCallback((next: Mode) => {
    clearControls()
    setHistory([])
    circuitRef.current = createRace(next === "cup" ? 0 : undefined)
    sprintRef.current = createSprint()
    setFinish(null)
    setCallout(null)
    setSplit(null)
    setError(false)
    setStatus("ready")
    setMode(next)
  }, [clearControls])

  const chooseStake = useCallback((id: string) => {
    if (!crateRef.current.includes(id)) return
    stakeRef.current = id
    setStake(id)
  }, [])

  useEffect(() => {
    activeRef.current = active
    if (!active) pause()
  }, [active, pause])

  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem(CIRCUIT_BEST_KEY))
      if (Number.isFinite(stored) && stored > 0) setBest(stored)
    } catch {
      /* Racing also works when browser storage is unavailable. */
    }
    bestRef.current = validateSprintBest(readJson(BEST_KEY))
    ghostRef.current = validateSprintGhost(readJson(GHOST_KEY))
    setSprintBest(bestRef.current)
    setMuted(readSprintSoundMuted())
    const sound = createKartSound()
    soundRef.current = sound
    return () => {
      soundRef.current = null
      sound.dispose()
    }
  }, [])

  // A new challenge from the cabinet: Tess's crate, the stake, and a start without a menu.
  useEffect(() => {
    challengeRef.current = challenge
    if (!challenge) return
    crateRef.current = [...challenge.crate]
    setCrate([...challenge.crate])
    stakeRef.current = challenge.stake
    setStake(challenge.stake)
    if (challenge.start && startedChallenge.current !== challenge.id && modeRef.current === "sprint") {
      startedChallenge.current = challenge.id
      start()
    }
  }, [challenge, start])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const keys = keysRef.current
    const touch = touchRef.current
    const sprintMode = mode === "sprint"
    let circuitScene: ReturnType<typeof createKartScene> | null = null
    let sprintScene: ReturnType<typeof createSprintScene> | null = null
    try {
      if (sprintMode) sprintScene = createSprintScene(host)
      else circuitScene = createKartScene(host, mode === "cup" ? round : undefined)
    } catch {
      setError(true)
      return
    }
    if (circuitScene) {
      const points = circuitScene.mapPoints
      setMap((previous) => ({ ...previous, points }))
    }
    let frame = 0
    let previousTime = 0
    let previousHud = 0
    let previousStatus: RaceStatus = (sprintMode ? sprintRef.current : circuitRef.current).status
    let savedFinish = false
    let calloutId = 0
    let wasBraking = false
    let closePasses = 0

    const finishSprint = (race: SprintState) => {
      const previous = bestRef.current
      const verdict = sprintVerdict(race, previous)
      const mine = sectorDurations(race.splits) ?? []
      const theirs = sectorDurations(race.rival.splits)
      const time = race.finishTime ?? race.elapsed
      const newBest = race.finishTime !== null && (!previous || race.finishTime < previous.time)
      if (newBest) {
        const record = validateSprintBest({ v: 1, track: SPRINT_TRACK.id, time, splits: mine })
        if (record) {
          bestRef.current = record
          setSprintBest(record)
          writeJson(BEST_KEY, record)
        }
        const ghost = validateSprintGhost(sprintGhost(race))
        if (ghost) {
          ghostRef.current = ghost
          writeJson(GHOST_KEY, ghost)
        }
      }
      const won = sprintPosition(race) === 1
      const raceChallenge = raceChallengeRef.current
      const raceStake = raceStakeRef.current
      // One result per finished race, and only for a race the city asked for.
      if (raceChallenge && raceIdRef.current && !reportedRef.current.has(raceIdRef.current)) {
        reportedRef.current.add(raceIdRef.current)
        const result = sprintResult(race, raceChallenge, raceIdRef.current, raceStake, verdict, newBest)
        if (result) onResultRef.current?.(result)
      }
      if (raceChallenge && won && raceStake) {
        crateRef.current = crateRef.current.filter((id) => id !== raceStake)
        setCrate([...crateRef.current])
        stakeRef.current = crateRef.current[0] ?? null
        setStake(stakeRef.current)
      }
      setFinish({
        won,
        time,
        rival: race.rival.finishTime,
        verdict,
        newBest,
        previousBest: previous?.time ?? null,
        mine,
        theirs,
        challenged: raceChallenge !== null,
        stake: raceStake,
        closePasses: race.closePasses,
        cleanExits: race.cleanExits.length,
      })
    }

    const showEvents = (race: SprintState) => {
      let pick: { text: string; color: string; rank: number } | null = null
      const consider = (key: string, text?: string) => {
        const entry = CALLOUTS[key]
        if (entry && (!pick || entry.rank > pick.rank)) pick = { ...entry, text: text ?? entry.text }
      }
      for (const event of race.events) {
        if (event === "pass") consider("pass", race.closePasses > closePasses ? "CLOSE PASS" : undefined)
        else consider(event)
        if (event === "split") {
          const index = race.splits.reduce<number>((last, value, i) => (value !== null ? i : last), -1)
          const at = race.splits[index]
          if (index >= 0 && at !== null) {
            const reference = bestRef.current
            const tess = race.rival.splits[index]
            let delta = ""
            let good: boolean | null = null
            if (reference) {
              const cumulative = reference.splits.slice(0, index + 1).reduce((sum, value) => sum + value, 0)
              delta = `${signed(at - cumulative)} best`
              good = at <= cumulative
            } else if (tess !== null) {
              delta = `Tess ${signed(at - tess)}`
              good = at <= tess
            } else {
              delta = "ahead of Tess"
              good = true
            }
            setSplit({ text: `${SECTOR_LABELS[index]} ${sprintTime(at)}`, delta, good, id: ++calloutId })
          }
        }
      }
      closePasses = race.closePasses
      // Her tell, said out loud: brake lights on while you are close behind.
      const gap = race.rival.distance - race.distance
      if (race.rival.braking && !wasBraking && gap > 0 && gap < 70) consider("braking")
      wasBraking = race.rival.braking
      const chosen = pick as { text: string; color: string; rank: number } | null
      if (chosen) setCallout({ text: chosen.text, color: chosen.color, id: ++calloutId })
    }

    const animate = (timestamp: number) => {
      const dt = previousTime ? Math.min((timestamp - previousTime) / 1000, 0.05) : 1 / 60
      previousTime = timestamp
      const pressed = (control: Control) =>
        Array.from(touchRef.current.values()).includes(control) || Array.from(keysRef.current).some((key) => KEY_CONTROLS[key] === control)
      const steer = Math.max(-1, Math.min(1, stick.current.x + Number(pressed("right")) - Number(pressed("left"))))
      const input = { steer, throttle: pressed("throttle"), brake: pressed("brake"), drift: pressed("drift"), bend: 0 }
      if (sprintMode && sprintScene) {
        const race = sprintRef.current
        if (activeRef.current) {
          stepSprint(race, input, dt)
          const running = race.status === "racing" || race.status === "countdown"
          const ghost = ghostRef.current && running ? ghostAt(ghostRef.current, race.elapsed) : null
          sprintScene.render(race, dt, steer, ghost)
          soundRef.current?.update(race, true)
          if (race.events.length || race.rival.braking !== wasBraking) showEvents(race)
        } else {
          soundRef.current?.update(race, false)
        }
        const changedStatus = race.status !== previousStatus
        if (changedStatus) {
          setStatus(race.status)
          previousStatus = race.status
        }
        if (race.status === "finished" && !savedFinish) {
          savedFinish = true
          clearControls()
          finishSprint(race)
        }
        if (race.status !== "finished") savedFinish = false
        if (changedStatus || timestamp - previousHud > 65) {
          previousHud = timestamp
          const ghost = ghostRef.current && (race.status === "racing" || race.status === "countdown") ? ghostAt(ghostRef.current, race.elapsed) : null
          setSprintHud({
            position: sprintPosition(race),
            gap: sprintGap(race),
            time: sprintTime(race.finishTime ?? race.elapsed),
            speed: Math.round(race.speed * 2.4),
            lane: race.lane,
            meter: sprintMeter(race),
            countdown: Math.max(1, Math.ceil(race.countdown / (SPRINT_COUNTDOWN / 3) - 1e-9)),
            me: race.distance / SPRINT_TRACK.length,
            tess: race.rival.distance / SPRINT_TRACK.length,
            ghost: ghost ? ghost.distance / SPRINT_TRACK.length : null,
          })
        }
      } else if (circuitScene) {
        const race = circuitRef.current
        if (activeRef.current) {
          stepRace(race, { ...input, bend: circuitScene.bend(race.distance) }, dt, circuitScene.bend)
          circuitScene.render(race, dt, steer)
        }
        soundRef.current?.update(race, activeRef.current)
        const changedStatus = race.status !== previousStatus
        if (changedStatus) {
          setStatus(race.status)
          previousStatus = race.status
        }
        if (race.status === "finished" && !savedFinish) {
          savedFinish = true
          clearControls()
          if (!race.cup) setBest((previous) => {
            const next = previous === null ? race.elapsed : Math.min(previous, race.elapsed)
            try {
              localStorage.setItem(CIRCUIT_BEST_KEY, String(next))
            } catch {
              /* Optional personal record. */
            }
            return next
          })
        }
        if (race.status !== "finished") savedFinish = false
        if (changedStatus || timestamp - previousHud > 65) {
          previousHud = timestamp
          setHud({
            lap: currentLap(race),
            lane: race.lane,
            position: racePosition(race),
            speed: Math.round(race.speed * 2.4),
            time: formatRaceTime(race.elapsed),
            meter: raceMeter(race),
            drop: !!race.cup?.held, launch: !!race.cup?.launch, hits: race.cup?.pulse ? race.cup.hits : 0,
            countdown: Math.max(1, Math.ceil(race.countdown)),
          })
          const point = circuitScene.mapPosition(race.distance)
          const scene = circuitScene
          setMap((previous) => ({
            ...previous,
            ...point,
            rivals: race.rivals.filter((rival) => rival.distance < CIRCUIT_RUNOFF).map((rival) => scene.mapPosition(rival.distance)),
          }))
        }
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !activeRef.current ||
        (event.target instanceof HTMLElement &&
          (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable))
      )
        return
      const key = event.key.toLowerCase()
      const race = sprintMode ? sprintRef.current : circuitRef.current
      if ((key === "p" || key === "escape") && !event.repeat) {
        // Before or after a race, Escape goes straight back to the block.
        if (key === "escape" && (race.status === "ready" || race.status === "finished") && onExitRef.current) {
          event.preventDefault()
          onExitRef.current()
          return
        }
        event.preventDefault()
        if (race.status === "paused") resume()
        else pause()
      } else if (key === "e" && !event.repeat && mode === "cup") {
        dropBass()
      } else if (key === "r" && !event.repeat) {
        start()
      } else if (KEY_CONTROLS[key] && (race.status === "racing" || race.status === "countdown")) {
        if (key === " " && event.target instanceof HTMLButtonElement) return
        event.preventDefault()
        soundRef.current?.unlock()
        keysRef.current.add(key)
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.key.toLowerCase())
    }
    const onVisibility = () => {
      if (document.hidden) pause()
    }
    const onBlur = () => {
      clearControls()
      pause()
    }
    const onContextLost = (event: Event) => {
      event.preventDefault()
      pause()
      setError(true)
    }
    const canvas = host.querySelector("canvas")
    canvas?.addEventListener("webglcontextlost", onContextLost)
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", onBlur)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", onBlur)
      document.removeEventListener("visibilitychange", onVisibility)
      canvas?.removeEventListener("webglcontextlost", onContextLost)
      keys.clear()
      touch.clear()
      soundRef.current?.update(sprintRef.current, false)
      circuitScene?.dispose()
      sprintScene?.dispose()
    }
  }, [mode, round, clearControls, pause, resume, start])

  const sprint = mode === "sprint"
  const cupIntro = course && status === "ready"
  const ended = course && status === "finished"
  const board = ended ? cupStandings([...history, finishOrder(circuitRef.current.distance, circuitRef.current.rivals)]) : []
  const cupPlace = board.findIndex(row => !row.index) + 1
  const nextCourse = BOROUGHS[round + 1]
  const touchButton = (control: Control, label: string, icon: ReactNode, accent = false) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={held.includes(control)}
      disabled={!active || (status !== "racing" && status !== "countdown")}
      className="game-touch focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 active:translate-y-px"
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.preventDefault()
        soundRef.current?.unlock()
        touchRef.current.set(event.pointerId, control)
        setHeld(Array.from(touchRef.current.values()))
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          /* A finger that already lifted still releases through pointerup. */
        }
      }}
      onPointerUp={(event) => {
        touchRef.current.delete(event.pointerId)
        setHeld(Array.from(touchRef.current.values()))
      }}
      onPointerCancel={(event) => {
        touchRef.current.delete(event.pointerId)
        setHeld(Array.from(touchRef.current.values()))
      }}
      onLostPointerCapture={(event) => {
        touchRef.current.delete(event.pointerId)
        setHeld(Array.from(touchRef.current.values()))
      }}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          event.stopPropagation()
          touchRef.current.set(`key-${control}`, control)
          setHeld(Array.from(touchRef.current.values()))
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.stopPropagation()
          touchRef.current.delete(`key-${control}`)
          setHeld(Array.from(touchRef.current.values()))
        }
      }}
      onBlur={() => {
        touchRef.current.delete(`key-${control}`)
        setHeld(Array.from(touchRef.current.values()))
      }}
      style={{
        ...(sprint ? darkButton : shellButton),
        flex: accent ? "1.4 1 0" : "1 1 0",
        flexDirection: control === "left" || control === "right" ? "row" : "column",
        gap: 2,
        minWidth: 0,
        padding: sideControls ? "5px 3px" : "10px 3px",
        minHeight: 48,
        touchAction: "none",
        userSelect: "none",
        background: held.includes(control)
          ? sprint ? "#6b5240" : "#bacbd1"
          : accent ? (sprint ? ORANGE : "#f3b95d") : sprint ? "#3a2a1f" : "#f7f7ec",
        color: sprint && accent ? "#1b2027" : undefined,
        borderColor: accent ? (sprint ? "#b84d1c" : "#c79449") : sprint ? "#8a6b52" : "#a5b5bc",
        fontSize: 12,
      }}
    >
      {icon}
      <span className={control === "left" || control === "right" ? "hidden sm:inline" : undefined}>{label}</span>
    </button>
  )

  const overlay = status === "ready" || status === "paused" || status === "finished"
  const stakeRecord = recordFor(stake)
  const toggleSound = () => {
    const next = !muted
    setMuted(next)
    storeSprintSoundMuted(next)
    soundRef.current?.setMuted(next)
    if (!next) soundRef.current?.unlock()
  }
  const stakeChooser = (label: string) =>
    challenge && crate.length > 1 ? (
      <div role="group" aria-label={label} style={{ margin: "4px 0 12px" }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", color: MUTED, textTransform: "uppercase", marginBottom: 6 }}>{label}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
          {crate.map((id) => {
            const record = recordFor(id)
            if (!record) return null
            return (
              <button key={id} type="button" aria-pressed={stake === id} onClick={() => chooseStake(id)}
                className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
                style={{ minHeight: 40, padding: "6px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700,
                  border: `1px solid ${stake === id ? ORANGE : LINE}`, background: stake === id ? ORANGE : "transparent", color: stake === id ? "#1b2027" : CREAM }}>
                {record.title}
              </button>
            )
          })}
        </div>
      </div>
    ) : null

  return (
    <section
      aria-label={sprint ? "Borough Grand Prix waterfront sprint" : "Borough Grand Prix racing game"}
      data-game="borough-gp"
      data-mode={mode}
      data-round={course ? round + 1 : undefined}
      data-phase={status}
      data-player-lane={(sprint ? sprintHud.lane : hud.lane).toFixed(3)}
      data-player-speed={sprint ? sprintHud.speed : hud.speed}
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
        background: sprint ? WOOD : "#dce5e4",
        color: sprint ? CREAM : "#243f55",
        fontFamily: "'Trebuchet MS', Arial, sans-serif",
      }}
    >
      <style>{`
        @keyframes kart-pop { from { transform: scale(.72); opacity: 0 } 60% { opacity: 1 } to { transform: none; opacity: 1 } }
        @keyframes kart-fade { 0%, 70% { opacity: 1 } to { opacity: 0 } }
        .kart-callout { animation: kart-fade 1.5s ease-in both }
        .kart-split { animation: kart-fade 2.6s ease-in both }
        @media (prefers-reduced-motion: no-preference) {
          .kart-callout strong, .kart-count { animation: kart-pop .3s cubic-bezier(.2, 1.5, .4, 1) both }
        }
      `}</style>
      <div
        style={{
          gridColumn: "1 / -1",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: landscape ? "4px 12px" : "7px 12px",
          background: sprint ? PANEL : "#e8eddf",
          borderBottom: `2px solid ${sprint ? LINE : "#a8b8bc"}`,
          flexShrink: 0,
        }}
      >
        <span style={{ fontWeight: 900, fontSize: 15, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          Borough Grand Prix{" "}
          <span className="hidden sm:inline" style={{ fontWeight: 400, fontSize: 12 }}>
            {" "}
            / {sprint ? (challenge && stakeRecord ? `for ${stakeRecord.title}` : "waterfront sprint") : course ? course.name : "East River circuit"}
          </span>
        </span>
        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={!muted}
              aria-label={muted ? "Turn race sound on" : "Turn race sound off"}
              style={{ ...darkButton, minHeight: 44, minWidth: 44, padding: "5px 9px" }}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          <button
            type="button"
            onClick={status === "paused" ? resume : pause}
            disabled={status === "ready" || status === "finished"}
            aria-label={status === "paused" ? "Resume race" : "Pause race"}
            style={{
              ...(sprint ? darkButton : shellButton),
              minHeight: 44,
              minWidth: 44,
              padding: "5px 9px",
              opacity: status === "ready" || status === "finished" ? 0.45 : 1,
            }}
            className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            {status === "paused" ? <Play size={16} /> : <Pause size={16} />}
          </button>
          <button
            type="button"
            onClick={start}
            aria-label="Restart race"
            style={{ ...(sprint ? darkButton : shellButton), minHeight: 44, minWidth: 44, padding: "5px 9px" }}
            className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      <div
        style={{ position: "relative", gridColumn: 2, gridRow: 2, flex: "1 1 auto", minHeight: 100, overflow: "hidden", background: sprint ? "#0c1524" : "#b9ddec" }}
      >
        <div ref={hostRef} style={{ position: "absolute", inset: 0 }} />
        {sprint ? (
          <>
            <div style={{ position: "absolute", inset: "10px 10px auto", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, pointerEvents: "none" }}>
              <div style={{ padding: "6px 11px", borderRadius: 7, background: "#1b2027e6", border: `1px solid ${LINE}`, fontVariantNumeric: "tabular-nums" }}>
                <strong style={{ fontSize: 28, fontStyle: "italic", lineHeight: 1, color: sprintHud.position === 1 ? TEAL : ORANGE }}>
                  {sprintHud.position === 1 ? "1st" : "2nd"}
                </strong>
                <div style={{ fontSize: 12, color: sprintHud.position === 1 ? TEAL : ORANGE, fontWeight: 700 }}>
                  Tess {status === "ready" ? "—" : signed(sprintHud.gap)}
                </div>
              </div>
              <div style={{ padding: "6px 10px", borderRadius: 7, background: "#1b2027e6", border: `1px solid ${LINE}`, textAlign: "right", fontVariantNumeric: "tabular-nums", fontSize: 12 }}>
                <strong style={{ fontSize: 20 }}>{sprintHud.time}</strong>
                {sprintBest && <div style={{ color: MUTED }}>Best {sprintTime(sprintBest.time)}</div>}
              </div>
            </div>
            <div
              aria-hidden
              style={{ position: "absolute", left: "clamp(84px, 22vw, 140px)", right: "clamp(84px, 22vw, 140px)", top: 18, height: 26, pointerEvents: "none" }}
            >
              <div style={{ position: "absolute", left: 0, right: 0, top: 10, height: 6, borderRadius: 3, background: "#1b2027cc", border: `1px solid ${LINE}` }} />
              {SPRINT_TRACK.sectors.slice(0, -1).map((sector) => (
                <span key={sector.id} style={{ position: "absolute", left: `${(sector.end / SPRINT_TRACK.length) * 100}%`, top: 7, width: 2, height: 12, background: MUTED }} />
              ))}
              {sprintHud.ghost !== null && (
                <span style={{ position: "absolute", left: `${sprintHud.ghost * 100}%`, top: 8, width: 10, height: 10, marginLeft: -5, borderRadius: 5, border: "2px solid #ffffffb0" }} />
              )}
              <span style={{ position: "absolute", left: `${Math.min(1, sprintHud.tess) * 100}%`, top: 6, width: 14, height: 14, marginLeft: -7, borderRadius: 7, background: ORANGE, border: "2px solid #1b2027" }} />
              <span style={{ position: "absolute", left: `${Math.min(1, sprintHud.me) * 100}%`, top: 5, width: 16, height: 16, marginLeft: -8, borderRadius: 8, background: TEAL, border: "2px solid #1b2027" }} />
            </div>
            {callout && status === "racing" && (
              <div key={callout.id} className="kart-callout" role="status" aria-live="polite"
                style={{ position: "absolute", left: 0, right: 0, top: "24%", display: "grid", placeItems: "center", pointerEvents: "none" }}>
                <strong style={{ display: "block", fontSize: "clamp(22px, 6vw, 40px)", fontWeight: 900, fontStyle: "italic", letterSpacing: "-.02em", color: callout.color, textShadow: "0 3px 0 #000, 0 0 18px #000a", textAlign: "center", padding: "0 12px" }}>
                  {callout.text}
                </strong>
              </div>
            )}
            {split && status === "racing" && (
              <div key={split.id} className="kart-split" aria-hidden
                style={{ position: "absolute", left: "50%", top: 54, transform: "translateX(-50%)", padding: "4px 10px", borderRadius: 6, background: "#1b2027e6", border: `1px solid ${LINE}`, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", pointerEvents: "none" }}>
                {split.text} <span style={{ color: split.good === null ? MUTED : split.good ? TEAL : ORANGE }}>{split.delta}</span>
              </div>
            )}
            <div style={{ position: "absolute", right: 10, bottom: 10, textAlign: "right", color: CREAM, background: "#1b2027e6", border: `1px solid ${LINE}`, borderRadius: 8, padding: "6px 10px 9px", fontVariantNumeric: "tabular-nums", pointerEvents: "none" }}>
              <strong style={{ fontSize: 30, fontStyle: "italic", lineHeight: 1 }}>{sprintHud.speed}</strong>
              <span style={{ fontSize: 11 }}> km/h</span>
              <div style={{ marginTop: 3, fontWeight: 800, fontSize: 12, color: sprintHud.meter.color, minHeight: 16 }}>{sprintHud.meter.label}</div>
              <div role="meter" aria-label={sprintHud.meter.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(sprintHud.meter.progress * 100)}
                style={{ width: 116, height: 6, background: "#ffffff26", borderRadius: 3, marginTop: 5, marginLeft: "auto", overflow: "hidden" }}>
                <div style={{ width: `${sprintHud.meter.progress * 100}%`, height: "100%", background: sprintHud.meter.color }} />
              </div>
            </div>
            {status === "countdown" && (
              <div role="status" style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center", pointerEvents: "none", color: CREAM, textShadow: "0 4px 0 #000" }}>
                <div aria-hidden style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 12 }}>
                  {[3, 2, 1].map((light) => (
                    <span key={light} style={{ width: 22, height: 22, borderRadius: 11, border: "2px solid #000", background: sprintHud.countdown <= light ? "#ff4b3a" : "#3a2a1f", boxShadow: sprintHud.countdown <= light ? "0 0 14px #ff4b3a" : "none" }} />
                  ))}
                </div>
                <strong key={sprintHud.countdown} className="kart-count" style={{ fontSize: 76, lineHeight: 1 }}>{sprintHud.countdown}</strong>
                <span style={{ fontWeight: 700, marginTop: 10, fontSize: 14 }}>
                  {stakeRecord && challenge ? `For ${stakeRecord.title}. Hold the gas.` : "Hold the gas."}
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            <div
              style={{
                position: "absolute",
                inset: "12px 12px auto",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 8,
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  padding: "7px 12px",
                  borderRadius: 7,
                  background: "#f8f4e5ed",
                  boxShadow: "0 3px 0 #24485b30",
                  display: "flex",
                  alignItems: "baseline",
                  gap: 4,
                }}
              >
                <strong style={{ fontSize: 32, fontStyle: "italic", lineHeight: 1 }}>{hud.position}</strong>
                <span style={{ fontSize: 13 }}> / 6</span>
              </div>
              <div
                style={{
                  padding: "7px 10px",
                  borderRadius: 7,
                  background: "#f8f4e5ed",
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 12,
                }}
              >
                <strong>Lap {hud.lap} / 3</strong>
                <div>{hud.time}</div>
              </div>
            </div>
            <svg
              viewBox="0 0 100 100"
              aria-label="Circuit map"
              style={{
                position: "absolute",
                width: "clamp(72px, 14vw, 112px)",
                height: "clamp(72px, 14vw, 112px)",
                left: 10,
                bottom: 10,
                opacity: overlay ? 0.3 : 1,
                filter: "drop-shadow(0 2px 2px #193c5960)",
              }}
            >
              <polyline points={map.points} fill="none" stroke="#f7f1de" strokeWidth={5} strokeLinejoin="round" />
              <polyline points={map.points} fill="none" stroke="#516a7b" strokeWidth={2} />
              {map.rivals.map((rival, i) => (
                <circle key={i} cx={rival.x} cy={rival.y} r={2.2} fill="#ec9468" />
              ))}
              <circle cx={map.x} cy={map.y} r={3.6} fill="#42d0db" stroke="#234253" strokeWidth={1.5} />
            </svg>
            <div
              style={{
                position: "absolute",
                right: 12,
                bottom: 12,
                textAlign: "right",
                color: "#fff9e5",
                background: "#132f44db",
                borderRadius: 8,
                padding: "6px 10px 9px",
                fontVariantNumeric: "tabular-nums",
                pointerEvents: "none",
              }}
            >
              <strong style={{ fontSize: 34, fontStyle: "italic", lineHeight: 1 }}>{hud.speed}</strong>
              <span style={{ fontSize: 11 }}> km/h</span>
              <div style={{ marginTop: 3, fontWeight: 800, fontSize: 12, color: hud.meter.color }}>
                {hud.hits ? `Drop ×${hud.hits}` : hud.meter.label}
              </div>
              <div
                role="meter"
                aria-label={hud.meter.name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(hud.meter.progress * 100)}
                style={{
                  width: 116,
                  height: 6,
                  background: "#ffffff30",
                  borderRadius: 3,
                  marginTop: 5,
                  marginLeft: "auto",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${hud.meter.progress * 100}%`,
                    height: "100%",
                    background: hud.meter.color,
                  }}
                />
              </div>
            </div>

            {course && status === "racing" && hud.drop && (
              <button onClick={dropBass} type="button" style={{ ...darkButton, position: "absolute", top: 66, right: 12, minHeight: 44, color: "#fff", background: "#81206a", border: "2px solid #ffabef", touchAction: "manipulation" }}>
                {touch ? "Bass drop" : "E · Bass drop"}
              </button>
            )}
            {status === "countdown" && (
              <div
                role="status"
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "grid",
                  placeContent: "center",
                  textAlign: "center",
                  pointerEvents: "none",
                  color: "#fff6d5",
                  textShadow: "0 4px 0 #284c68",
                }}
              >
                <strong style={{ fontSize: 92, lineHeight: 1 }}>{hud.countdown}</strong>
                <span style={{ fontWeight: 700, marginTop: 12 }}>{course ? hud.launch ? "Launch ready!" : "Hit the gas on 1" : "Hold the gas. Follow the blue arrows."}</span>
              </div>
            )}
          </>
        )}

        {sprint && overlay && !error && (
          <div style={{ position: "absolute", inset: 0, overflowY: "auto", overscrollBehavior: "contain", padding: 12, background: "#0d0a08a8", display: "flex" }}>
            <div className="intro-card" style={{ width: "min(100%, 420px)", margin: "auto", background: PANEL, border: `2px solid ${status === "finished" && finish?.won ? ORANGE : LINE}`, borderRadius: 12, boxShadow: "0 10px 0 #0006", textAlign: "center", padding: "clamp(14px, 3vh, 24px) clamp(14px, 3vw, 24px)" }}>
              {status === "paused" ? (
                <>
                  <h2 style={{ fontWeight: 900, fontSize: "clamp(24px, 4vw, 32px)", margin: "0 0 8px" }}>Pit stop.</h2>
                  <p style={{ fontSize: 13, margin: "0 0 14px", color: MUTED }}>Your race is right where you left it.</p>
                  <button type="button" autoFocus onClick={resume} style={primaryButton} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400">
                    <Play size={17} fill="currentColor" /> Back to the race
                  </button>
                </>
              ) : status === "finished" && finish ? (
                <>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".12em", color: finish.won ? ORANGE : MUTED }}>
                    {finish.won
                      ? finish.challenged && finish.stake ? "THE LAST COPY IS YOURS" : "YOU BEAT TESS"
                      : finish.challenged && finish.stake ? "TESS KEEPS THE RECORD" : "TESS TAKES IT"}
                  </div>
                  <h2 style={{ fontWeight: 900, fontSize: "clamp(24px, 5vw, 34px)", lineHeight: 1.05, letterSpacing: "-.02em", margin: "6px 0 6px" }}>
                    {finish.verdict.headline}
                  </h2>
                  {finish.verdict.tip && <p style={{ fontSize: 14, lineHeight: 1.45, margin: "0 0 10px" }}>{finish.verdict.tip}</p>}
                  <p style={{ fontSize: 13, margin: "0 0 10px", color: MUTED, fontVariantNumeric: "tabular-nums" }}>
                    You <strong style={{ color: CREAM }}>{sprintTime(finish.time)}</strong>
                    {finish.rival !== null && <> · Tess <strong style={{ color: CREAM }}>{sprintTime(finish.rival)}</strong></>}
                    {finish.newBest ? <> · <strong style={{ color: TEAL }}>new best</strong></> : finish.previousBest !== null && <> · best {sprintTime(finish.previousBest)}</>}
                  </p>
                  {finish.mine.length === 4 && (
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, fontVariantNumeric: "tabular-nums", margin: "0 0 12px" }}>
                      <caption className="sr-only">Sector times against Tess</caption>
                      <tbody>
                        {finish.mine.map((value, i) => {
                          const delta = finish.theirs ? value - finish.theirs[i] : null
                          const marked = finish.verdict.sector === i
                          return (
                            <tr key={i} style={{ background: marked ? "#e8692f26" : undefined }}>
                              <th scope="row" style={{ textAlign: "left", fontWeight: marked ? 800 : 400, padding: "3px 6px" }}>{SECTOR_LABELS[i]}</th>
                              <td style={{ textAlign: "right", padding: "3px 6px" }}>{value.toFixed(2)}</td>
                              <td style={{ textAlign: "right", padding: "3px 6px", color: delta === null ? MUTED : delta <= 0 ? TEAL : ORANGE }}>
                                {delta === null ? "" : `${signed(delta)} Tess`}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                  {finish.won && finish.challenged && finish.stake && recordFor(finish.stake) && (
                    <div style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", padding: "10px 12px", margin: "0 0 12px", borderRadius: 8, background: "#1b2027", border: `1px solid ${ORANGE}` }}>
                      <Disc3 size={30} style={{ color: ORANGE, flexShrink: 0 }} />
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.35 }}>
                        <strong style={{ display: "block" }}>{recordFor(finish.stake)!.title}</strong>
                        {recordFor(finish.stake)!.artist}
                        <span style={{ display: "block", color: MUTED, fontSize: 12 }}>Mae can pull your victory flyer at her print table.</span>
                      </span>
                      {FEATURED_RAFS_CRATE.some((track) => track.id === finish.stake) && (
                        <button type="button"
                          onClick={() => { const track = FEATURED_RAFS_CRATE.find((entry) => entry.id === finish.stake); if (track) playTrack(track, "world") }}
                          aria-label={`Play ${recordFor(finish.stake)!.title}`}
                          style={{ ...darkButton, minHeight: 44, padding: "6px 10px", flexShrink: 0 }}
                          className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400">
                          <Play size={14} fill="currentColor" /> {currentTrack?.id === finish.stake ? "Playing" : "Play it"}
                        </button>
                      )}
                    </div>
                  )}
                  {!finish.won && finish.challenged && (
                    <p style={{ fontSize: 12, color: MUTED, margin: "0 0 10px" }}>Tess pinned a rematch card on her board by the cabinet.</p>
                  )}
                  {stakeChooser(stake ? "Next race for" : "")}
                  {challenge && !crate.length && finish.won && <p style={{ fontSize: 12, color: MUTED, margin: "0 0 10px" }}>Tess is out of records. Race her for the time.</p>}
                  <div className="intro-card-action" style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", background: PANEL, paddingBlock: 4 }}>
                    <button type="button" autoFocus onClick={start} style={primaryButton} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400">
                      <RotateCcw size={17} /> {finish.won ? "Race again" : "Rematch"}
                    </button>
                    <button type="button" onClick={() => switchMode("cup")} style={{ ...darkButton, minHeight: 48, borderColor: ORANGE }}>
                      <Flag size={16} /> Five Borough Cup
                    </button>
                    {onExit && (
                      <button type="button" onClick={onExit} style={{ ...darkButton, minHeight: 48 }} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400">
                        <MapPin size={16} /> {exitLabel}
                      </button>
                    )}
                  </div>
                  <p style={{ fontSize: 11, color: MUTED, margin: "10px 0 0" }}>
                    {touch ? "" : `R races again${onExit ? ` · Esc ${exitLabel.toLowerCase()}` : ""} · `}
                    <button type="button" onClick={() => switchMode("circuit")} style={{ ...linkButton, padding: "0 2px", minHeight: 0, fontSize: 11 }}>Three-lap circuit</button>
                  </p>
                </>
              ) : (
                <>
                  <Flag size={24} className="intro-card-decor" style={{ margin: "0 auto 6px", color: ORANGE }} aria-hidden />
                  <h2 style={{ fontWeight: 900, fontSize: "clamp(24px, 4.5vw, 32px)", lineHeight: 1.05, letterSpacing: "-.02em", margin: "0 0 8px" }}>
                    {challenge ? (stakeRecord ? "Race Tess for the last copy." : "Race Tess for the time.") : "Waterfront sprint."}
                  </h2>
                  <p style={{ fontSize: 13, lineHeight: 1.5, margin: "0 0 12px", color: MUTED }}>
                    {challenge && stakeRecord
                      ? `${stakeRecord.title} · ${stakeRecord.artist}. Beat her to the record shop and it’s yours.`
                      : challenge ? "She’s out of records, not out of pride."
                        : "Practice against Tess. She races for records at the Crib Garage cabinet on Willow Place."}
                  </p>
                  {stakeChooser("Race her for")}
                  <HowToPlay style={{ textAlign: "left", fontSize: 12, padding: "9px 12px", background: "#1b2027", borderRadius: 6, lineHeight: 1.7, margin: "0 0 10px" }}>
                    <div><strong>The pier:</strong> drift the inside, or swing wide over the vinyl.</div>
                    <div><strong>The bridge:</strong> sit in Tess’s wake until it glows white, then swing out.</div>
                    <div style={{ color: MUTED }}>
                      {touch ? "Hold Gas, steer, and hold Drift through corners." : "↑ gas · ↓ brake · ← → steer · Shift drift · P pause"}
                    </div>
                  </HowToPlay>
                  <div className="intro-card-action" style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", background: PANEL, paddingBlock: 4 }}>
                    <button type="button" autoFocus onClick={start} style={primaryButton} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400">
                      <Play size={17} fill="currentColor" /> {challenge ? "Race Tess" : "Start"}
                    </button>
                    <button type="button" onClick={() => switchMode("cup")} style={{ ...darkButton, minHeight: 48, borderColor: ORANGE }}>
                      <Flag size={16} /> Five Borough Cup
                    </button>
                    {onExit && (
                      <button type="button" onClick={onExit} style={{ ...darkButton, minHeight: 48 }} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400">
                        <MapPin size={16} /> {exitLabel}
                      </button>
                    )}
                  </div>
                  {sprintBest && <p style={{ fontSize: 11, margin: "10px 0 0", color: MUTED }}>Your best: {sprintTime(sprintBest.time)}{ghostRef.current ? " · your ghost rides along" : ""}</p>}
                  <button type="button" onClick={() => switchMode("circuit")} style={linkButton}>Three-lap circuit with five rivals</button>
                </>
              )}
              {touch && status !== "paused" && (
                <div style={{ marginTop: 8 }}><GameControlChoice value={controlMode} onChange={(next) => { clearControls(); setControlMode(next) }} /></div>
              )}
            </div>
          </div>
        )}

        {!sprint && overlay && !error && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: status === "finished" ? "block" : "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: status === "finished" ? 14 : cupIntro ? "6px 10px" : "clamp(8px, 2.5vh, 14px) 14px",
              background: "#24435740",
              overflowY: status === "finished" ? "auto" : "hidden",
              overscrollBehavior: "contain",
            }}
          >
            <div
              style={{
                width: "min(100%, 390px)",
                margin: status === "finished" ? "0 auto" : undefined,
                // Short screens scroll the rules inside the card; the race button stays in view.
                maxHeight: status === "finished" ? undefined : "100%",
                display: "flex",
                flexDirection: "column",
                background: "#faf5e6",
                border: "3px solid #f1b859",
                borderRadius: 12,
                boxShadow: "0 8px 0 #25475c50",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  flex: "0 1 auto",
                  minHeight: 0,
                  overflowY: status === "finished" ? undefined : "auto",
                  overscrollBehavior: "contain",
                  padding: cupIntro ? "8px 12px 0" : "clamp(12px, min(3vw, 3vh), 26px) clamp(14px, 3vw, 26px) 0",
                }}
              >
                {course && (
                  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 5, marginBottom: cupIntro ? 6 : 8 }}>
                    {BOROUGHS.map((b, i) => <span key={b.tag} aria-label={b.name} aria-current={i === round ? "step" : undefined} style={{ padding: cupIntro ? "2px 8px" : "4px 8px", lineHeight: 1.2, borderRadius: 12, color: "white", fontSize: 12, fontWeight: 900, background: i <= round ? b.accent : "#61707b", outline: i === round ? "2px solid #1c3140" : undefined, outlineOffset: 1 }}>{b.tag}</span>)}
                  </div>
                )}
                {!course && !landscape && <Flag size={25} style={{ margin: "0 auto 8px", color: "#bd654b" }} />}
                <h2
                  style={{
                    fontWeight: 900,
                    fontSize: "clamp(24px, 4vw, 34px)",
                    lineHeight: 1.03,
                    margin: cupIntro ? "0 0 4px" : "0 0 10px",
                    letterSpacing: "-1px",
                  }}
                >
                  {status === "ready"
                    ? course ? "Five Borough Cup" : "Take the long way home."
                    : ended && !nextCourse ? cupPlace === 1 ? "Cup champion!" : `Cup finish · #${cupPlace}`
                    : status === "paused"
                      ? "Pit stop."
                      : hud.position === 1
                        ? "The borough is yours."
                        : `Finished ${hud.position}${hud.position === 2 ? "nd" : hud.position === 3 ? "rd" : "th"}.`}
                </h2>
                <p style={{ fontSize: 13, lineHeight: cupIntro ? 1.25 : 1.5, margin: cupIntro ? "0 0 4px" : "0 0 14px" }}>
                  {status === "ready"
                    ? course ? <><strong style={{ color: course.accent }}>{course.name} · {course.course}</strong><br />6 karts · 3 laps · Race {round + 1} of {BOROUGHS.length}</> : "Three laps along the waterfront. Five rivals. A trunk full of records."
                    : status === "paused"
                      ? "Your race is right where you left it."
                      : `${formatRaceTime(circuitRef.current.elapsed)} · Records ${circuitRef.current.pickups} · Slingshots ${circuitRef.current.slingshots}`}
                </p>
                {cupIntro ? (
                  <div style={{ fontSize: 12, lineHeight: 1.3, padding: "4px 6px", background: "#e6eadd", borderRadius: 5 }}>
                    <div>Steer + <strong>{touch ? "Drift" : "Shift"}</strong>, then release to boost.</div>
                    <div>Gold boosts. Pink gives you a <strong style={{ color: "#922277" }}>bass drop</strong>.</div>
                    <details style={{ marginTop: 2 }}>
                      <summary style={{ fontWeight: 700, cursor: "pointer" }}>Track tips</summary>
                      <div>{course.tip}</div>
                      <div>{touch ? "Hold Gas and steer with the stick or arrows." : "↑ gas · ↓ brake · ← → steer · P pause · R restart"}</div>
                      <div>Steer back into a slide to charge faster. Follow blue arrows to slingshot past a rival.</div>
                      <div>{touch ? "Tap Bass drop" : "Press E"} to slow racers ahead.</div>
                    </details>
                  </div>
                ) : status === "ready" && (
                  <div
                    style={{
                      textAlign: "left",
                      fontSize: 12,
                      padding: "10px 12px",
                      background: "#e6eadd",
                      borderRadius: 5,
                      lineHeight: 1.8,
                    }}
                  >
                    {touch ? <div>Hold Gas and steer with the stick or arrows.</div> : (
                      <div>
                        <strong>↑ / W</strong> gas &nbsp; <strong>↓ / S</strong> brake &nbsp; <strong>← → / A D</strong> steer
                      </div>
                    )}
                    <div>Follow a rival’s <strong style={{ color: "#086780" }}>blue arrows</strong> for a second to slingshot past.</div>
                    <div>
                      <strong>{touch ? "Drift" : "Shift"} + steer</strong> to drift. Release for a boost.
                    </div>
                    <div>Pick up gold record crates for extra speed.</div>
                    <div style={{ color: "#496071" }}>
                      {touch ? "Pause to switch controls." : "P pauses. R restarts."}
                    </div>
                  </div>
                )}
                {ended && (
                  <div style={{ textAlign: "left", background: "#e6eadd", padding: "8px 12px", borderRadius: 6, marginBottom: 10, fontSize: 13 }}>
                    <strong>Five Borough Cup · {round + 1}/5</strong>
                    {board.map(({ index, points }, place) => (
                      <div key={index} style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontWeight: index ? 500 : 900, color: index ? "#324652" : "#9d2c19" }}>
                        <span>{place + 1}. {index ? circuitRef.current.rivals[index - 1].name : "You"}</span>
                        <span>{points} pts</span>
                      </div>
                    ))}
                  </div>
                )}
                {status === "finished" && (
                  <div style={{ display: "flex", justifyContent: "center", gap: 12, fontSize: 11 }}>
                    {circuitRef.current.lapTimes.map((time, i) => (
                      <span key={i}>
                        Lap {i + 1}
                        <br />
                        <strong>{formatRaceTime(time)}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div
                style={{
                  flexShrink: 0,
                  padding: cupIntro ? "8px 8px 0" : `${status === "paused" ? 0 : 15}px clamp(14px, 3vw, 26px) clamp(12px, min(3vw, 3vh), 26px)`,
                }}
              >
                <button
                  type="button"
                  onClick={status === "paused" ? resume : ended ? advanceCup : start}
                  style={{
                    ...shellButton,
                    background: "#27677d",
                    color: "#fff5df",
                    borderColor: "#194b61",
                    boxShadow: "0 3px 0 #163f54",
                    padding: "12px 26px",
                    minHeight: 46,
                  }}
                  className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
                >
                  <Play size={17} fill="currentColor" />
                  {status === "ready" ? "Start race" : status === "paused" ? "Back to the race" : ended ? nextCourse ? `Next · ${nextCourse.name}` : "New cup" : "Race again"}
                </button>
                {!course && best !== null && (
                  <p style={{ fontSize: 11, margin: "12px 0 0", color: "#5d6e76" }}>
                    Your best race: {formatRaceTime(best)}
                  </p>
                )}
                {status !== "paused" && (
                  <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>
                    <button type="button" onClick={() => switchMode("sprint")} aria-label="Waterfront sprint against Tess" style={{ ...linkButton, color: "#496071" }}>
                      {cupIntro ? "Sprint against Tess" : "Waterfront sprint against Tess"}
                    </button>
                    {cupIntro && <button type="button" onClick={() => switchMode("circuit")} style={{ ...linkButton, color: "#496071" }}>
                      East River circuit
                    </button>}
                  </div>
                )}
                {!course && status === "finished" && (
                  <div style={{ marginTop: 16 }}>
                    <ScoreEntry
                      key={`borough-gp-${runId.current}`}
                      gameName="borough-gp"
                      score={Math.round(circuitRef.current.elapsed * 1000)}
                      level={1}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {error && (
          <div
            role="alert"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeContent: "center",
              padding: 24,
              background: sprint ? PANEL : "#f5f0df",
              textAlign: "center",
            }}
          >
            <strong>The track needs WebGL.</strong>
            <p style={{ fontSize: 14, maxWidth: 320 }}>
              Enable graphics acceleration in your browser, then close and reopen this game.
            </p>
            {onExit && (
              <button type="button" onClick={onExit} style={{ ...(sprint ? darkButton : shellButton), margin: "8px auto 0" }}>
                <MapPin size={16} /> {exitLabel}
              </button>
            )}
          </div>
        )}
      </div>

      {touch && <div
        role="group"
        aria-label="Touch driving controls"
        style={{ display: sideControls ? "contents" : "flex", alignItems: "center", gap: 10, padding: "6px 10px", background: sprint ? PANEL : "#e8eddf", borderTop: `2px solid ${sprint ? LINE : "#a8b8bc"}`, flexShrink: 0 }}
      >
        <div style={{ gridColumn: 1, gridRow: 2, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: sideControls ? 8 : 0, flexShrink: 0 }}>
        {controlMode === "stick" ? (
          <GameJoystick
            label="Steer kart"
            axis="horizontal"
            size={88}
            disabled={!active || (status !== "racing" && status !== "countdown")}
            resetKey={runId.current}
            onChange={(value) => { stick.current = value }}
          />
        ) : (
          <div style={{ display: "flex", gap: 5, width: 120 }}>
            {touchButton("left", "Steer left", <ArrowLeft size={20} />)}
            {touchButton("right", "Steer right", <ArrowRight size={20} />)}
          </div>
        )}
        {!sprint && sideControls && overlay && <GameControlChoice value={controlMode} onChange={(next) => { clearControls(); setControlMode(next) }} />}
        </div>
        <div style={{ gridColumn: 3, gridRow: 2, display: "flex", flexDirection: "column", justifyContent: "center", padding: sideControls ? "8px" : 0, gap: 6, flex: 1, minWidth: 0 }}>
          {!sprint && !sideControls && overlay && <GameControlChoice value={controlMode} onChange={(next) => { clearControls(); setControlMode(next) }} />}
          <div style={{ display: "flex", flexDirection: sideControls ? "column" : "row", gap: 5 }}>
            {touchButton("drift", "Drift", <Zap size={19} />)}
            {touchButton("brake", "Brake", <ArrowDown size={20} />)}
            {touchButton("throttle", "Gas", <ArrowUp size={20} />, true)}
          </div>
        </div>
      </div>}
      {!touch && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "2px 14px",
            padding: "7px 12px",
            fontSize: 12,
            lineHeight: 1.5,
            background: sprint ? PANEL : "#e8eddf",
            borderTop: `2px solid ${sprint ? LINE : "#a8b8bc"}`,
            flexShrink: 0,
          }}
        >
          <span>
            <strong>↑ / W</strong> gas
          </span>
          <span>
            <strong>↓ / S</strong> brake
          </span>
          <span>
            <strong>← → / A D</strong> steer
          </span>
          <span>
            <strong>Shift + steer</strong> drift
          </span>
          <span>
            <strong>P</strong> pause
          </span>
          <span>
            <strong>R</strong> restart
          </span>
        </div>
      )}
      <span role="status" className="sr-only">
        {status === "finished"
          ? sprint
            ? finish ? `${finish.won ? "You beat Tess" : "Tess won"}. ${finish.verdict.headline}` : ""
            : `Race finished in position ${hud.position} of six.`
          : status === "paused"
            ? "Race paused."
            : status === "racing"
              ? "Go! Race started."
              : ""}
      </span>
    </section>
  )
}
