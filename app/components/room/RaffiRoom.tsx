"use client"

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react"
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Disc3,
  Images,
  Flame,
  Gamepad2,
  Heart,
  PawPrint,
  SprayCan,
  Trophy,
  Monitor,
  Pause,
  Play,
  Ticket,
  Volume2,
  VolumeX,
} from "lucide-react"
import { useMotionPreference } from "@/app/context/MotionContext"
import { useAudio } from "@/app/context/AudioContext"
import { BADCOMPANY_MIXES, GRAIL_MIX } from "@/data/audio-library"
import { hasDowntownRecord } from "@/lib/crate-pass"
import { downtownSide, roomCrate } from "@/lib/room-crate-engine"
import { deckTransport, isPrint, petMarni, printIds, brooklynLight, places, platterSeconds, stepChannel, wrap, type DeckSide, type Lighting, type PetResponse, type Place } from "@/lib/room-engine"
import { formatTime } from "@/lib/game-utils"
import { clockNow } from "@/lib/radio-clock"
import { newYorkClock } from "@/lib/on-air"
import { useOnAirNow } from "../radio/presence"
import { useGrail } from "../radio/useGrail"
import { useSports } from "../sports/useSports"
import { createScene } from "./scene"
import { makeFoley } from "./sounds"
import { useRoomPod } from "./useRoomPod"
import type { InstrumentControls } from "./instruments"
import type { PodKey } from "./ipod"
import type { Round } from "./hoops"
import { SHOTS } from "@/lib/hoops-engine"
import { RoomExplore, RoomLighting } from "./RoomExplore"
import RoomTV, { useRoomTV } from "./RoomTV"
import LoftPrint from "./LoftPrint"
import TagWall from "./TagWall"
import RoomHoopsScore from "./RoomHoopsScore"
import styles from "./room.module.css"

export type RoomDestination =
  | "hicks" | "arcade"
  | "desktop" | "world" | "radio" | "ipod" | "studio" | "startup" | "about" | "projects" | "scores" | "research" | "articles"
interface Props {
  desktop: RefObject<HTMLDivElement>
  fromWorld?: boolean
  onLeave: (to: RoomDestination, fromWindow?: boolean) => void
}

const fullTour: Place[] = ["overview", "window", "bench", "mini", "ipod", "parking", "cap", "badco", "posters", "mainstage", "spw", "decks", "speakers", "crate", "books", "radio", "tv", "keys", "door",
  "fireplace", "couch", "college", "bronx", "hoops", "runaway", "rug", "marni"]
// Every stop here has a picture, audio controls or a real desktop destination.
const stillTour: Place[] = ["overview", "window", "bench", "mini", "ipod", "badco", "posters", "mainstage", "spw",
  "decks", "crate", "books", "radio", "tv", "door"]

function RoomStill({ place }: { place: Place }) {
  const print = isPrint(place) ? "badco/" + place : place === "mainstage" ? "spw-main-stage" : place === "spw" ? "spw" : null
  const shot = place === "window" || place === "door" ? place
    : place === "decks" || place === "tickets" || place === "crate" ? "decks" : "overview"
  return (
    <div className={styles.fallback} data-shot={shot}>
      <span className="sr-only" role="status">3D unavailable. Explore {places[place]} in still view.</span>
      {print && <div className={styles.print} role="img" aria-label={places[place]}
        style={{ backgroundImage: `url("/room/${print}.webp")` }} />}
    </div>
  )
}

export default function RaffiRoom({ desktop, onLeave, fromWorld = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createScene>>()
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const tour = failed ? stillTour : fullTour
  const [attempt, setAttempt] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const fromWindow = useRef(false)
  const { reducedMotion } = useMotionPreference()
  const audio = useAudio()
  const grail = useGrail()
  const [round, setRound] = useState<Round>()
  const [reaction, setReaction] = useState<PetResponse>()
  const tv = useRoomTV()
  const [tvReady, setTVReady] = useState(false)
  const [showScores, setShowScores] = useState(false)
  const [painting, setPainting] = useState(false)
  const [cue, setCue] = useState("")
  const needle = useRef({ position: 0, duration: 0 })
  const [place, setPlace] = useState<Place>("overview")
  const pod = useRoomPod(place === "ipod" || place === "radio")
  const [hover, setHover] = useState<Place>()
  const [mode, setMode] = useState<Lighting | "auto">("auto")
  const [time, setTime] = useState(clockNow)
  const [side, setSide] = useState<DeckSide>(0)
  const [sleeve, setSleeve] = useState(0)
  const [record, setRecord] = useState(0)
  const [pressed] = useState(() => hasDowntownRecord())
  const firstDig = useRef(true)
  const [jacketFace, setJacketFace] = useState<"A" | "B">("A")
  const [recordFace, setRecordFace] = useState<"A" | "B">("A")
  const jackets = roomCrate(pressed, jacketFace)
  const crate = roomCrate(pressed, recordFace)
  const [mix, setMix] = useState(0)
  const lastLevel = useRef(80)
  const [foley] = useState(makeFoley)
  const [effects, setEffects] = useState(false)
  const { payload, status } = useSports(!failed)
  const moment = useOnAirNow(place === "radio")
  const light = mode === "auto" ? brooklynLight(time) : mode
  const volume = effects ? audio.volume : 0
  if (audio.volume > 0) lastLevel.current = audio.volume
  const playing = Boolean(audio.currentTrack && audio.isPlaying && !audio.isLoading && !audio.needsTap && !audio.error)
  const vinyl = place === "crate"
  const playlist = vinyl ? jackets : side === 0 ? BADCOMPANY_MIXES : crate
  const index = vinyl ? sleeve : side === 0 ? mix : record
  const track = playlist[index]
  const radio = place === "radio"
  const pick = audio.source === "room" && !audio.onAir ? audio.currentTrack?.url : undefined
  const loaded = pick === BADCOMPANY_MIXES[mix].url ? 0 : pick === crate[record].url ? 1 : null
  const spinning = playing ? loaded : null
  const selected = radio ? audio.onAir : !vinyl && loaded === side
  const back: Place = place === "marni" ? "couch" : isPrint(place) ? "badco" : place === "spw" || place === "mainstage" || place === "bronx" || place === "runaway" ? "posters" : "overview"

  function pet() {
    if (failed || !scene.current) return
    const next = petMarni(reaction, performance.now())
    if (next === reaction) return
    if (next.mood === "purr") foley.tap("purr", 0.1, volume)
    else foley.quiet()
    scene.current.pet(next)
    setReaction(next)
  }
  useEffect(() => {
    if (!reaction) return
    const timer = window.setTimeout(() => setReaction(undefined), reaction.until - performance.now())
    return () => clearTimeout(timer)
  }, [reaction])
  useEffect(() => {
    if (!volume || leaving || place !== "marni") foley.quiet()
  }, [foley, volume, leaving, place])

  function key(key: PodKey) {
    foley.tap("switch", -0.2, volume)
    pod.press(key)
    canvas.current?.focus({ preventScroll: true })
  }

  // The room shares one player with the desktop. Follow its shuffle and
  // auto-advance without replacing the sleeve someone is browsing.
  useEffect(() => {
    if (!pick) return
    const setIndex = BADCOMPANY_MIXES.findIndex(item => item.url === pick)
    if (setIndex >= 0) {
      setMix(setIndex)
      setSide(0)
    } else {
      const face = downtownSide(pick) ?? "A"
      const recordIndex = roomCrate(pressed, face).findIndex(item => item.url === pick)
      if (recordIndex >= 0) {
        setRecordFace(face)
        setRecord(recordIndex)
        setSide(1)
      }
    }
  }, [pick, pressed])

  function putOn(deck: DeckSide, position: number, fromCrate = false) {
    const list = deck === 0 ? BADCOMPANY_MIXES : fromCrate ? jackets : crate
    setSide(deck)
    if (deck === 0) setMix(position)
    else setRecord(position)
    if (fromCrate) {
      setRecordFace(jacketFace)
      visit("decks")
      scene.current?.load(list[position], deck, true)
    }
    // Start in the tap itself. Waiting for the transfer would lose the
    // user gesture that Safari requires for playback.
    audio.setPlaylist(list)
    audio.playTrack(list[position], "room")
  }

  function transport(deck: DeckSide, key: "start-stop" | "rewind") {
    const action = deckTransport(deck, loaded, key, !!audio.error)
    if (!action) return
    scene.current?.cancel()
    setSide(deck)
    foley.tap("switch", deck ? 0.35 : -0.35, volume)
    if (action === "rewind") audio.stopTrack()
    else if (action === "retry") audio.retryTrack()
    else if (action === "toggle") audio.togglePlay()
    else putOn(deck, deck ? record : mix)
  }

  const instruments: InstrumentControls = {
    volume,
    master: audio.volume,
    loaded,
    playing: spinning,
    transport,
    fader: audio.setVolume,
    key,
    turn(steps) {
      foley.tap("switch", -0.2, volume * 0.45)
      pod.turn(steps)
    },
    hold(deck) {
      setSide(deck)
      needle.current = { position: 0, duration: 0 }
      if (deck !== loaded || audio.error || audio.isLoading || audio.needsTap) return () => {}
      // Snapshot the needle once. Progress events can arrive after the grab.
      const release = audio.holdPick()
      const { currentTime, duration } = audio
      if (release || !audio.isPlaying) needle.current = { position: currentTime, duration }
      return (radians) => {
        const seconds = platterSeconds(currentTime, radians, duration)
        if (release) release(seconds)
        else if (!audio.isPlaying && radians && callbacks.current.pick === pick) audio.seekTo(seconds)
      }
    },
    cue(deck, radians = 0) {
      const { position, duration } = needle.current
      const seconds = platterSeconds(position, radians, duration) - position
      setCue(deck == null ? "" : deck !== loaded ? "Press Start to cue this record" :
        !duration ? "Waiting for the needle" :
        (seconds > 0 ? "+" : "") + seconds.toFixed(2) + " s")
    },
  }

  function play() {
    if (vinyl) return putOn(1, sleeve, true)
    if (!radio) return transport(side, "start-stop")
    if (selected) return audio.error ? audio.retryTrack() : audio.togglePlay()
    foley.tap("switch", 0.48, volume)
    audio.goLive()
  }
  function flip(delta: number) {
    foley.tap(vinyl ? "sleeve" : "switch", delta * 0.38, volume)
    if (vinyl) return setSleeve((i) => wrap(i + delta, crate.length))
    scene.current?.cancel()
    if (selected && audio.isPlaying) putOn(side, wrap(index + delta, playlist.length))
    else {
      if (selected) audio.stopTrack()
      if (side === 0) setMix((i) => wrap(i + delta, BADCOMPANY_MIXES.length))
      else setRecord((i) => wrap(i + delta, crate.length))
    }
  }
  function leave(to: RoomDestination, picture?: HTMLCanvasElement) {
    if (leaving) return
    if (failed || !ready || !scene.current) return onLeave(to, fromWindow.current)
    if (to === "world" || to === "hicks" || to === "arcade") {
      // Fetch only the window shell during the door swing. The desktop owns
      // the World iframe and decides whether to resume it or start it once.
      void import("../RaffiWorldWindow").catch(() => undefined)
      foley.tap(picture ? "switch" : "latch", 0.6, volume)
    }
    setLeaving(true)
    if (picture) scene.current.enterTape(picture, () => onLeave(to))
    else scene.current.move(to === "world" || to === "arcade" ? "outside" : "computer", () => onLeave(to, fromWindow.current))
  }
  function visit(next: Place, tape = false): void {
    if (leaving) return
    if (next === "computer") return leave("desktop")
    if (!ready && !failed) return
    if (failed && !tour.includes(next) && !isPrint(next) && next !== "tickets") return
    if (next === "tv" && place === "tv" && tape) {
      tv.tune("scores")
      tv.setVHS(true)
      return
    }
    if (next === place && next !== "overview") {
      if (next === "marni") return pet()
      if (next === "decks" || next === "radio") return play()
      if (next === "crate") return play()
      if (next === "speakers") return visit("decks")
      if (next === "keys") return visit("door")
      if (next === "parking") return visit("keys")
      if (next === "window") return visit("door")
      if (next === "door") return leave("world")
      if (next === "tv") return failed ? leave("scores") : tv.tune(channel => stepChannel(channel, 1))
      if (next === "bench") return leave("studio")
      if (next === "mini") return leave("startup")
      if (next === "ipod") return failed ? leave("ipod") : key("center")
      if (back !== "overview") return visit(back)
      if (next === "books") return leave("research")
      if (next === "posters") return leave("about")
    }
    fromWindow.current = next === "door" && place === "window"
    if (next === "crate") {
      // Keep a newly earned jacket in front, even over a different live pick.
      setSleeve(firstDig.current && pressed ? 0 : record)
      firstDig.current = false
      setJacketFace(recordFace)
    }
    setPlace(next)
    tv.tune("scores")
    if (tape) tv.setVHS(true)
    setTVReady(false)
    if (!failed) scene.current?.move(next, next === "tv" ? () => setTVReady(true) : undefined)
    canvas.current?.focus({ preventScroll: true })
  }
  const callbacks = useRef({ visit, flip, instruments, pick })
  callbacks.current = { visit, flip, instruments, pick }

  useEffect(() => {
    const timer = window.setInterval(() => setTime(clockNow()), 30000)
    return () => {
      clearInterval(timer)
      foley.dispose()
    }
  }, [foley])

  useEffect(() => {
    const el = desktop.current!
    const surface = canvas.current!
    el.inert = true
    el.style.position = "fixed"
    el.style.inset = "0"
    el.style.zIndex = "2"
    el.style.transformOrigin = "0 0"
    el.style.pointerEvents = "none"
    surface.focus()
    let revealed = false
    function lost(event?: Event) {
      event?.preventDefault()
      el.style.visibility = "hidden"
      setHover(undefined)
      setPainting(false)
      setShowScores(false)
      setPlace("overview")
      setReady(false)
      setLeaving(false)
      setFailed(true)
    }
    function sceneFailed(error: unknown) {
      console.warn("Raffi’s room failed to render", error)
      scene.current?.dispose()
      scene.current = undefined
      // A fresh canvas can recover from a transient failure during Zoom Out.
      // Retry only once, and never interrupt a game already in progress.
      if (!revealed && attempt === 0) setAttempt(1)
      else lost()
    }
    const restore = () => setAttempt((n) => n + 1)
    surface.addEventListener("webglcontextlost", lost)
    surface.addEventListener("webglcontextrestored", restore)
    setReady(false)
    setFailed(false)
    setLeaving(false)
    setPlace("overview")
    setPainting(false)
    try {
      scene.current = createScene(
        surface,
        el,
        reducedMotion,
        (p, tape) => callbacks.current.visit(p, tape),
        () => {
          revealed = true
          setReady(true)
        },
        (d) => callbacks.current.flip(d),
        setHover,
        sceneFailed,
        () => callbacks.current.instruments,
        setRound,
      )
    } catch (error) {
      sceneFailed(error)
    }
    return () => {
      surface.removeEventListener("webglcontextlost", lost)
      surface.removeEventListener("webglcontextrestored", restore)
      scene.current?.dispose()
      scene.current = undefined
      el.inert = false
      for (const key of [
        "position",
        "inset",
        "transform",
        "transform-origin",
        "pointer-events",
        "z-index",
        "visibility",
        "border-radius",
      ])
        el.style.removeProperty(key)
      el.querySelector<HTMLButtonElement>('button[aria-label="Zoom Out"]')?.focus({ preventScroll: true })
    }
  }, [desktop, reducedMotion, attempt])

  useEffect(() => scene.current?.illuminate(light), [light, reducedMotion, attempt])
  useEffect(() => scene.current?.screen(pod.display), [pod.display, reducedMotion, attempt])
  useEffect(() => scene.current?.updateDecks(), [loaded, spinning, audio.volume, reducedMotion, attempt])
  useEffect(() => scene.current?.load(BADCOMPANY_MIXES[mix], 0), [mix, reducedMotion, attempt])
  useEffect(() => scene.current?.load(crate[record], 1), [crate, record, reducedMotion, attempt])
  useEffect(() => scene.current?.cover(jackets[sleeve]), [jackets, sleeve, reducedMotion, attempt])
  useEffect(() => scene.current?.scores(payload?.teams, status === "error"), [payload, status, reducedMotion, attempt])

  function keys(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || leaving) return
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      if (place === "tv" && tv.vhs) return tv.tune("scores")
      if (place === "overview") leave(fromWorld ? "world" : "desktop")
      else visit(back)
      return
    }
    if (event.target instanceof HTMLInputElement) return
    if (place === "decks" && event.target === canvas.current && event.key.toLowerCase() === "s") {
      event.preventDefault()
      if (!event.repeat) transport(side, "rewind")
      return
    }
    if (place === "tv" && !failed && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault()
      if (!event.repeat) tv.tune(channel => stepChannel(channel, event.key === "ArrowUp" ? 1 : -1))
      return
    }
    if (place === "hoops" && event.target === canvas.current &&
      (event.key.startsWith("Arrow") || event.key === " " || event.key === "Enter")) {
      event.preventDefault()
      if (!event.repeat || event.key.startsWith("Arrow")) scene.current?.hoopKey(event.key)
      return
    }
    if (!failed && place === "ipod" && event.target === canvas.current) {
      const mapping: Record<string, PodKey> = {
        ArrowLeft: "prev", ArrowRight: "next", Enter: "center", " ": "play", m: "menu", Backspace: "menu",
      }
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault()
        const up = event.key === "ArrowUp"
        return instruments.turn(up === (pod.display.page === "list") ? -1 : 1)
      }
      if (mapping[event.key]) {
        event.preventDefault()
        if (!event.repeat || event.key.startsWith("Arrow")) key(mapping[event.key])
        return
      }
    }
    if (!failed && place === "decks" && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault()
      scene.current?.nudge(event.shiftKey ? 1 : 0, event.key === "ArrowUp" ? 1 : -1)
      return
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault()
      const step = event.key === "ArrowRight" ? 1 : -1
      if (vinyl || place === "decks") flip(step)
      else if (isPrint(place)) visit(printIds[wrap(printIds.indexOf(place) + step, printIds.length)])
      else visit(tour[wrap(tour.indexOf(place) + step, tour.length)])
    }
    if (event.target === canvas.current && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault()
      if (event.repeat) return
      if (vinyl) play()
      else visit(place === "overview" ? (hover ?? "decks") : place)
    }
  }

  function link(to: RoomDestination, label: string) {
    return (
      <button type="button" onClick={() => leave(to)}>
        {label}
        <ArrowUpRight size={15} />
      </button>
    )
  }

  function actions() {
    if (isPrint(place)) {
      const index = printIds.indexOf(place)
      return (
        <>
          <button aria-label="Previous flyer" onClick={() => visit(printIds[wrap(index - 1, printIds.length)])}><ChevronLeft size={18} /></button>
          <span>BADCOMPANY · {index + 1} of {printIds.length}</span>
          <button aria-label="Next flyer" onClick={() => visit(printIds[wrap(index + 1, printIds.length)])}><ChevronRight size={18} /></button>
        </>
      )
    }
    switch (place) {
      case "overview":
        if (failed) return (
          <>
            <button onClick={() => visit("badco")}><Images size={17} /> Flyers</button>
            <button onClick={() => visit("decks")}><Disc3 size={17} /> DJ booth</button>
            <button onClick={() => visit("door")}><DoorOpen size={17} /> Front door</button>
          </>
        )
        return (
          <>
            <button onClick={() => visit("fireplace")}><Flame size={17} /> Fireplace</button>
            <button onClick={() => visit("hoops")}><Trophy size={17} /> Hoops</button>
            <button onClick={() => visit("door")}><DoorOpen size={17} /> Front door</button>
          </>
        )
      case "hoops":
        if (!round || failed) return null
        return (
          <>
            <div className={styles.title} role="status">
              <strong>{round.finished ? "Final" : round.message || "Aim at the rim"} · {round.score} pts · Best {round.best}</strong>
              <small>{round.finished ? "10 shots · 3 for a swish, 2 off the rim or glass" :
                (SHOTS - round.shots) + " left · Drag and release, or tap the rim"}</small>
            </div>
            {round.finished && (
              <>
                <button className={styles.play} onClick={() => {
                  scene.current?.newRound()
                  canvas.current?.focus()
                }}>Play again</button>
                <button onClick={() => setShowScores(true)}><Trophy size={16} /> High scores</button>
              </>
            )}
          </>
        )
      case "badco":
        return (
          <>
            {!failed && <button onClick={() => setPainting(true)}><SprayCan size={17} /> Spray paint</button>}
            <button onClick={() => visit("fabolous")}>Browse flyers <ChevronRight size={16} /></button>
            <button onClick={() => visit("posters")}>SPW flyers</button>
          </>
        )
      case "couch":
      case "fireplace":
        return (
          <>
            {place === "couch" ? <button onClick={() => visit("fireplace")}>Fireplace</button> : <button onClick={() => visit("couch")}>Sectional</button>}
            {place === "couch" && !failed ? <button onClick={() => visit("marni")}><PawPrint size={17} /> Marni</button> : <button onClick={() => visit("college")}>College corner</button>}
            <button onClick={() => visit("hoops")}>Hoops</button>
          </>
        )
      case "college":
        return (
          <>
            <span>Hamilton, NY · Senior year</span>
            <button onClick={() => visit("posters")}>SPW flyers</button>
            <button onClick={() => visit("hoops")}>Hoops</button>
          </>
        )
      case "speakers":
        return <button onClick={() => visit("decks")}>DJ booth</button>
      case "keys":
        return <button onClick={() => visit("door")}><DoorOpen size={17} /> Front door</button>
      case "parking":
        return <button onClick={() => visit("keys")}>Where are my keys?</button>
      case "cap":
        return <span>Ebbets Field Flannels · New York Cubans</span>
      case "rug":
        return (
          <>
            <span>Armenian Liliyan · Floral medallion</span>
            <button onClick={() => visit("couch")}>Sectional</button>
          </>
        )
      case "marni":
        if (failed) return null
        return (
          <div className={styles.pet}>
            {reaction?.mood === "scratch" && !reducedMotion && (
              <svg className={styles.swipe} aria-hidden viewBox="0 0 120 110" fill="currentColor">
                <path d="M92 3 Q67 55 4 77 Q51 51 92 3 M109 11 Q88 67 15 94 Q68 62 109 11 M118 34 Q99 84 42 105 Q84 78 118 34" />
              </svg>
            )}
            <span role="status">
              {reaction?.mood === "scratch" ? "Ouch! Give him a sec." :
                reaction?.mood === "warning" ? "His tail’s twitching…" :
                reaction ? "Prrrrr…" : "Stroke his fur or tap to pet him."}
            </span>
            <button className={styles.play} onClick={pet} aria-disabled={reaction?.mood === "scratch"}>
              {reaction?.mood === "purr" ? <Heart size={17} fill="#be543a" color="#be543a" /> : <PawPrint size={17} />}
              Pet Marni
            </button>
          </div>
        )
      case "bronx":
      case "runaway":
        return (
          <>
            <span>{place === "bronx" ? "Eminem · Home & Home" : "Runaway · Signed by Kanye West"}</span>
            <button onClick={() => visit(place === "bronx" ? "runaway" : "bronx")}>{place === "bronx" ? "Runaway" : "Home & Home"}</button>
            <button onClick={() => visit("hoops")}>Hoops</button>
          </>
        )
      case "tickets":
        return (
          <>
            <span>My childhood ticket business paid for my first decks.</span>
            <button onClick={() => visit("decks")}>Back to the booth</button>
          </>
        )
      case "decks": {
        const label = selected && audio.error ? "Retry" : playing && selected ? "Stop" : "Start"
        const status = selected && audio.error ? "Stream unavailable" :
          selected && audio.needsTap ? "Tap Start" :
          selected && audio.isLoading ? "Cueing…" :
          cue || (failed ? track.artist : selected ? "Drag vinyl to scratch" : "Tap the gold Start button")
        const progress = selected && audio.duration > 0
          ? formatTime(Math.floor(audio.currentTime)) + " / " + formatTime(Math.floor(audio.duration))
          : (index + 1) + "/" + playlist.length
        return (
          <div className={styles.booth}>
            <div className={styles.readout}>
              <strong aria-live="polite" title={track.title}>{track.title}</strong>
              <small>{side === 0 ? "A" : "B"} · {progress} · {status}</small>
            </div>
            <div className={styles.transport} role="group" aria-label="Turntables">
              {([0, 1] as const).map(deck => (
                <button key={deck} aria-label={deck === 0 ? "Deck A, mixes" : "Deck B, records"}
                  title={deck === 0 ? "Left deck · Mixes" : "Right deck · Records"}
                  aria-pressed={side === deck} data-playing={spinning === deck} onClick={() => setSide(deck)}>
                  {deck === 0 ? "A" : "B"}
                </button>
              ))}
              <button onClick={() => flip(-1)} aria-label={side ? "Previous record" : "Previous set"}><ChevronLeft size={20} /></button>
              <button onClick={play} className={styles.play} title="Start or stop here · S rewinds on the deck">
                {label}
              </button>
              <button onClick={() => flip(1)} aria-label={side ? "Next record" : "Next set"}><ChevronRight size={20} /></button>
            </div>
            <div className={styles.mixer}>
              <button onClick={() => audio.setVolume(audio.volume ? 0 : lastLevel.current)} aria-label={audio.volume ? "Mute mixer" : "Unmute mixer"}>
                {audio.volume ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
              <input type="range" aria-label="Mixer volume" min="0" max="100" value={audio.volume}
                aria-valuetext={Math.round(audio.volume) + "%"} onChange={event => audio.setVolume(event.currentTarget.valueAsNumber)} />
              <span aria-hidden="true">{Math.round(audio.volume)}%</span>
              <button onClick={() => visit("crate")} aria-label="Vinyl crate" title={pressed ? "Downtown pressing inside" : "Vinyl crate"}>
                <Disc3 size={18} color={pressed ? "#ffca65" : undefined} />Crate
              </button>
              <button onClick={() => visit("tickets")} title="Under the left deck" aria-label="Under the left deck">
                <Ticket size={19} />
              </button>
            </div>
          </div>
        )
      }
      case "radio":
      case "crate": {
        const label = vinyl ? "Load & play" : selected && audio.error ? "Retry" : playing && selected ? "Pause" : !selected ? "Tune in" : "Play"
        const title = radio ? (moment?.track.title ?? "RAF RADIO") : track.title
        const pressing = vinyl && downtownSide(track.url)
        const caption =
          selected && audio.error
            ? "Stream unavailable"
            : selected && audio.needsTap
              ? "Tap play to start"
              : selected && audio.isLoading
                ? "Cueing…"
                : radio
                  ? moment?.show.name
                  : pressing ? "Downtown pressing · Side " + pressing + " · " + track.artist
                  : track.artist + " · " + (index + 1) + " / " + playlist.length + (failed ? "" : " · Pull up or tap to play on B")
        return (
          <>
            <div aria-live="polite" className={styles.title}>
              <strong>{title}</strong>
              <small>{caption}</small>
            </div>
            {!radio && (
              <button onClick={() => flip(-1)} aria-label="Previous record">
                <ChevronLeft />
              </button>
            )}
            {pressing && (
              <button onClick={() => {
                foley.tap("sleeve", 0, volume)
                setJacketFace(pressing === "A" ? "B" : "A")
              }}>Flip to {pressing === "A" ? "B" : "A"}</button>
            )}
            <button onClick={play} className={styles.play}>
              {playing && selected ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              {label}
            </button>
            {!radio && (
              <button onClick={() => flip(1)} aria-label="Next record">
                <ChevronRight />
              </button>
            )}
            {radio && link("radio", "Tape deck")}
            {radio && pod.latest && (
              <a href={pod.latest.url} target="_blank" rel="noopener noreferrer">
                {pod.latest.name} · Spotify <ArrowUpRight size={15} />
              </a>
            )}
            {radio && !failed && <button onClick={() => { pod.openSpotify(); visit("ipod") }}>Playlists</button>}
          </>
        )
      }
      case "window":
        return (
          <>
            <span>Brooklyn Heights · {newYorkClock(time)}</span>
            <button className={styles.play} onClick={() => visit("door")}><DoorOpen size={17} /> Head out to Raffi World</button>
          </>
        )
      case "bench":
        return (
          <>
            {link("studio", "Architecture Studio")}
            <button onClick={() => visit("mini")}>Mac mini</button>
          </>
        )
      case "mini":
        return link("startup", "Run RAF OS")
      case "books":
        return (
          <>
            <LoftPrint />
            {link("research", "Research papers")}
            {link("articles", "Writing")}
          </>
        )
      case "posters":
        return (
          <>
            <button onClick={() => visit("badco")}>BADCOMPANY</button>
            <button onClick={() => visit("mainstage")}>DJ Sweeterman</button>
            <button onClick={() => visit("spw")}>{GRAIL_MIX.title}</button>
            {!failed && <button onClick={() => visit("college")}>College corner</button>}
            {!failed && <button onClick={() => visit("bronx")}>Childhood prints</button>}
            {link("about", "My story")}
            {link("projects", "Projects")}
          </>
        )
      case "spw":
        return (
          <>
            <span>{GRAIL_MIX.title} · Recorded live when I opened for iLoveMakonnen and Jidenna at Sanford Field House.</span>
            {grail && link("radio", "Gold tape")}
          </>
        )
      case "mainstage":
        return <span>I opened for Pusha T as DJ Sweeterman at Colgate’s Spring Party Weekend.</span>
      case "door":
        return (
          <>
            {!failed && <button onClick={() => visit("keys")}>Car keys</button>}
            <button className={styles.play} onClick={() => leave("world")}><DoorOpen size={17} /> Enter Raffi World</button>
            <button onClick={() => leave("arcade")}><Gamepad2 size={17} /> Arcade bar</button>
          </>
        )
      case "ipod":
        if (failed) return link("ipod", "Open desktop iPod")
        return (
          <>
            <span>{pod.hint}</span>
            <span className="sr-only" aria-live="polite">
              {pod.display.status} · {pod.display.page === "list" ? pod.display.rows[1] :
                pod.display.page === "volume" ? pod.display.volume + "%" : pod.display.title}
            </span>
            {pod.inSpotify ? (
              <>
                <button onClick={() => key("menu")}>Menu</button>
                <button onClick={() => key("prev")} aria-label="Previous playlist"><ChevronLeft size={18} /></button>
                {pod.outbound ? (
                  <a href={pod.outbound.url} target="_blank" rel="noopener noreferrer">
                    {pod.outbound.name} <ArrowUpRight size={15} />
                  </a>
                ) : <button onClick={() => key("center")}>{pod.display.rows[1]}</button>}
                <button onClick={() => key("next")} aria-label="Next playlist"><ChevronRight size={18} /></button>
              </>
            ) : (
              <>
                <button onClick={() => { pod.openSpotify(); canvas.current?.focus() }}>Spotify</button>
                {link("ipod", "Desktop iPod")}
              </>
            )}
          </>
        )
    }
  }

  const home = place === "overview"
  return (
    <div role="dialog" aria-modal="true" aria-label="Raffi’s room" className={styles.room} onKeyDown={keys}>
      <canvas
        key={attempt}
        ref={canvas}
        tabIndex={0}
        aria-label={failed ? "Still view. Use Explore or the arrow keys to visit a place." :
          place === "hoops" ? "Room Hoops. Aim with arrow keys, then press Space to shoot. Ten shots. Three for a swish, two off the rim or glass." :
          place === "marni" ? "Marni on the sectional. Stroke his fur or press Enter to pet him." :
          place === "ipod" ? "iPod. M for menu, arrows to browse or change volume, Enter to select, Space to play or pause." :
          place === "decks" ? "Tap the gold Start/Stop button or press Space. S rewinds. Drag a record to scratch. Up and Down for deck A, add Shift for B. Left and Right choose records. Drag the mixer fader for volume." :
          place === "crate" ? "Swipe sideways or use Left and Right to browse. Pull up, tap the sleeve or press Enter to put this record on deck B and play." :
          place === "tv" ? "TV. Press up or down to change channels: Scores, MTV BADCO and MTV Teenage Angst." :
          "Raffi’s Brooklyn Heights apartment. Drag to look around or use the arrow keys. Enter to interact. Escape to go back."}
        style={{ position: "fixed", inset: 0, width: "100%", height: "100%", outline: "none", touchAction: "none" }}
      />
      {failed && <RoomStill place={place} />}
      {painting && ready && place === "badco" && <TagWall onClose={() => {
        setPainting(false)
        canvas.current?.focus({ preventScroll: true })
      }} />}
      {(ready || failed) && !leaving && !painting && (
        <>
          <header className={styles.top}>
            <button onClick={() => (home ? leave(fromWorld ? "world" : "desktop") : visit(back))}>
              {home ? (fromWorld ? <DoorOpen size={17} /> : <Monitor size={17} />) : <ArrowLeft size={18} />}
              {home ? (fromWorld ? "Outside" : "Desktop") : back === "couch" ? "Sofa" : back !== "overview" ? "Wall" : "Room"}
            </button>
            <RoomExplore places={[...tour, "computer"]} place={place} onSelect={visit} reducedMotion={reducedMotion} />
            <div style={{ flex: 1 }} />
            {audio.isPlaying && !(place === "decks" && selected) && (
              <button onClick={audio.pauseTrack} title="Pause music" aria-label="Pause music">
                <Pause size={17} />
              </button>
            )}
            {failed ? (
              <button className={styles.retry} onClick={() => setAttempt((n) => n + 1)}>Retry 3D</button>
            ) : (
              <button
                onClick={() => {
                  scene.current?.cancel()
                  setEffects(!effects)
                }}
                aria-label="Room sound effects"
                title="Room sound effects and vinyl scratches"
                aria-pressed={effects}
              >
                {effects ? <Volume2 size={17} /> : <VolumeX size={17} />}
                {place === "decks" && <span className="hidden sm:inline">Scratch FX {effects ? "on" : "off"}</span>}
              </button>
            )}
            {!failed && (
              <RoomLighting value={mode} current={light} clock={newYorkClock(time) + " NY"} onSelect={setMode} reducedMotion={reducedMotion} />
            )}
          </header>
          {place === "tv" ? (
            (tvReady || failed) && <RoomTV remote={tv} still={failed} news={() => leave("scores")} pauseMusic={audio.pauseTrack} race={picture => leave("hicks", picture)} />
          ) : (
            <footer className={styles.bottom} data-home={home}>
              {home && <span>{hover ? places[hover] : failed ? "Still view · Choose a place" : "Drag to look around"}</span>}
              {actions()}
            </footer>
          )}
          {showScores && round?.finished && place === "hoops" && (
            <RoomHoopsScore score={round.score} onClose={() => setShowScores(false)} />
          )}
        </>
      )}
    </div>
  )
}
