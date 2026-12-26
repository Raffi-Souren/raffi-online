"use client"

import { type RefObject, useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { ArrowLeft, DoorOpen, Gamepad2, Maximize, Minimize } from "lucide-react"

import WindowShell, { useWindowActivity } from "../../components/ui/WindowShell"
import WorldArcade, { isArcadeId, type ArcadeEntry, type ArcadeId } from "./WorldArcade"
import type { BarTab } from "./ArcadeFloor"
import GameShelfNav from "./GameShelfNav"
import { useAudio } from "../context/AudioContext"
import { BADCOMPANY_MIXES, type Track } from "@/data/audio-library"
import { pickWorldMix, readFoundTapes } from "@/lib/world-mix"
import { getLabPost, type LabSlug } from "@/data/lab"
import { isWall, receiveFieldNote, receiveWallEdition, selectLecture, unlockLecture } from "@/lib/lectures"
import { LECTURES, type LectureId } from "@/data/lectures"
import { validateSprintChallenge, type SprintChallenge, type SprintResult } from "@/lib/kart-race"

const CrateQuestGame = dynamic(() => import("./CrateQuestGame"), {
  ssr: false,
  loading: () => (
    <p role="status" style={{ padding: 24, color: "#e8debd" }}>
      Opening the record shop…
    </p>
  ),
})

interface RaffiWorldWindowProps {
  inRoom: boolean
  onOpenApartment: () => void
  fromWindow?: boolean
  hicksRequest: number
  /** Each new number walks you from Raffi's front door into the arcade across the street. */
  arcadeRequest: number
  /** A study card earned in the World: where a first visit starts, or a trip in an open one. */
  firstCard?: LectureId
  cardRequest?: { id: LectureId }
  /** The iframe stays mounted when hidden so reopening preserves the run. */
  isOpen: boolean
  onClose: () => void
  /** Minimize the world and bring the Games shelf forward. */
  onOpenShelf?: () => void
  cheatRequest?: { id: number; code: string | null } | null
  /** The World's phone opens a Lab room in the desktop's Lab window. */
  onOpenLab?: (slug: LabSlug) => void
  onOpenLectures?: () => void
}

const WORLD_SRC = "/world/index.html"
const FORWARDED_WORLD_PARAMS = ["entry", "wall", "debug", "auto", "seed", "to", "grade", "district", "hour", "lowfi", "quality", "tier"]

function resolveWorldSrc(fromWindow: boolean, firstCard?: LectureId) {
  if (typeof window === "undefined") return WORLD_SRC
  const incoming = new URLSearchParams(window.location.search)
  const forwarded = new URLSearchParams()
  if (fromWindow) forwarded.set("entry", "window")
  for (const key of FORWARDED_WORLD_PARAMS) {
    const value = incoming.get(key)
    if (value !== null) forwarded.set(key, value)
  }
  if (isWall(firstCard)) {
    forwarded.set("entry", "school")
    forwarded.set("wall", firstCard)
  } else if (firstCard) forwarded.set("card", firstCard)
  const query = forwarded.toString()
  return query ? `${WORLD_SRC}?${query}` : WORLD_SRC
}

// The strip above an immersive World that holds the floating Back and window controls.
const IMMERSIVE_STRIP = "calc(env(safe-area-inset-top, 0px) + 60px)"

/** Keep the city mounted. The same surface fills the viewport when a phone
 * doesn't allow native fullscreen or the browser declines the request. */
function useWorldFullscreen(iframe: RefObject<HTMLIFrameElement>, load: number, active: boolean) {
  const surface = useRef<HTMLDivElement>(null)
  const requested = useRef(false)
  const [expanded, setExpanded] = useState(false)
  const [needsExit, setNeedsExit] = useState(false)

  const exit = useCallback(() => {
    requested.current = false
    setExpanded(false)
    if (document.fullscreenElement && document.fullscreenElement === surface.current) {
      void document.exitFullscreen().catch(() => {})
    }
  }, [])
  const enter = useCallback(() => {
    // Step outside can also be tapped after a manual expansion during boot.
    if (!active || requested.current) return
    requested.current = true
    setExpanded(true)
    iframe.current?.focus({ preventScroll: true })
    // Must run in the tap, before a render or asynchronous message.
    if (document.fullscreenEnabled) void surface.current?.requestFullscreen?.().catch(() => {})
  }, [active, iframe])
  const toggle = useCallback(() => requested.current ? exit() : enter(), [enter, exit])

  useEffect(() => {
    if (!active && requested.current) exit()
  }, [active, exit])

  useEffect(() => {
    // Escape or the browser's own exit control can end native fullscreen.
    // A delayed request can also finish after we've left the city.
    const changed = () => {
      if (document.fullscreenElement !== surface.current || !requested.current) exit()
    }
    document.addEventListener("fullscreenchange", changed)
    return () => document.removeEventListener("fullscreenchange", changed)
  }, [exit])

  useEffect(() => {
    const frame = iframe.current?.contentWindow
    if (!load || !frame) return
    const fromPause = (event: Event) => {
      event.preventDefault()
      toggle()
    }
    frame.addEventListener("raffi-world:enter-fullscreen", enter)
    frame.addEventListener("raffi-world:toggle-fullscreen", fromPause)
    frame.dispatchEvent(new CustomEvent("raffi-world:fullscreen", { detail: { active: expanded } }))
    return () => {
      frame.removeEventListener("raffi-world:enter-fullscreen", enter)
      frame.removeEventListener("raffi-world:toggle-fullscreen", fromPause)
    }
  }, [enter, expanded, iframe, load, toggle])

  useEffect(() => {
    if (!expanded) return
    const frame = iframe.current?.contentWindow
    const doc = frame?.document
    // Boot and the graphics recovery screen have no Pause menu.
    const boot = doc?.getElementById("boot")
    const error = doc?.getElementById("graphics-error")
    const sync = () => setNeedsExit(!boot?.classList.contains("hidden") || (!!error && !error.classList.contains("hidden")))
    sync()
    const observer = new MutationObserver(sync)
    for (const panel of [boot, error]) {
      if (panel) observer.observe(panel, { attributes: true, attributeFilter: ["class"] })
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || event.defaultPrevented) return
      // A game dialog owns Escape until the player closes it.
      if (doc?.querySelector('[role="dialog"][aria-modal="true"]:not(.hidden, [hidden], [aria-hidden="true"])')) return
      event.preventDefault()
      event.stopImmediatePropagation()
      exit()
    }
    window.addEventListener("keydown", escape, true)
    frame?.addEventListener("keydown", escape, true)
    return () => {
      observer.disconnect()
      window.removeEventListener("keydown", escape, true)
      frame?.removeEventListener("keydown", escape, true)
    }
  }, [expanded, exit, iframe, load])
  // Leaving the apartment via the animated door is outside the gesture
  // needed for native fullscreen. Restore the same edge-to-edge layout.
  const restoreLayout = useCallback(() => {
    requested.current = true
    setExpanded(true)
  }, [])
  return { surface, expanded, needsExit, toggle, exit, restoreLayout }
}

export default function RaffiWorldWindow({ isOpen, onClose, onOpenShelf, cheatRequest, onOpenLab, onOpenLectures, inRoom, onOpenApartment, fromWindow = false, firstCard, cardRequest, hicksRequest, arcadeRequest }: RaffiWorldWindowProps) {
  // Resolve once: changing iframe src would restart the game.
  const [src] = useState(() => resolveWorldSrc(fromWindow, firstCard))
  const [compact, setCompact] = useState(false)
  // A phone held sideways: the window's title bar, shelf bar and the taskbar left the
  // game about 250px of height, and its touch buttons ran into each other. There the
  // window fills the screen like the shelf games, with its controls floating above.
  const [immersive, setImmersive] = useState(false)
  const [arcade, setArcade] = useState<ArcadeId | "menu" | null>(null)
  const [entry, setEntry] = useState<ArcadeEntry>({ tier: "auto", cityLoading: true })
  // A game started on the arcade floor hands you back to the floor, beside that machine.
  const [fromFloor, setFromFloor] = useState(false)
  const barTab = useRef<BarTab>({ glass: null, strong: 0 })
  const [questOpen, setQuestOpen] = useState(false)
  // Tess's challenge from the city, and the request the arcade menu sent for one.
  const [raceChallenge, setRaceChallenge] = useState<SprintChallenge | null>(null)
  const raceRequested = useRef(false)
  const arcadeRef = useRef(arcade)
  arcadeRef.current = arcade
  const sentResults = useRef(new Set<string>())
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const enterBar = useCallback(() => {
    const city = iframeRef.current?.contentDocument
    const tier = city?.querySelector<HTMLCanvasElement>("canvas[data-world-tier]")?.dataset.worldTier
    const current = arcadeRef.current
    const requested = new URLSearchParams(location.search).get("tier")
    setEntry({
      tier: tier || requested || "auto",
      cabinet: isArcadeId(current) ? current : undefined,
      cityLoading: !city?.querySelector("#boot.scene-ready"),
    })
    raceRequested.current = false
    setRaceChallenge(null)
    setFromFloor(false)
    setArcade("menu")
  }, [])
  const directVisit = useRef(false)
  useEffect(() => {
    if (!isOpen || directVisit.current) return
    directVisit.current = true
    if (!hicksRequest && new URLSearchParams(location.search).get("arcade") === "1") enterBar()
  }, [isOpen, enterBar, hicksRequest])
  const openLabRef = useRef(onOpenLab)
  openLabRef.current = onOpenLab
  const openShelfRef = useRef(onOpenShelf)
  openShelfRef.current = onOpenShelf
  const questRef = useRef<HTMLDivElement>(null)
  const { active } = useWindowActivity()
  useEffect(() => {
    if (active && isOpen && isArcadeId(arcade)) unlockLecture("games")
  }, [active, isOpen, arcade])
  const { source, error, isPlaying, isLoading, needsTap, pauseTrack, resumeTrack, currentTrack, playTrack, setPlaylist, volume, setVolume } = useAudio()
  // BADCO FM in the World plays real mixes through this shared player. Only a
  // mix the World started is stopped when it tunes away.
  const worldMixRef = useRef<string | null>(null)
  const carriedIntoRoom = useRef<string | null>(null)
  const worldBaseVolumeRef = useRef<number | null>(null)
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  const nextMixRef = useRef(0)
  /** The found tape the World is tuned to, when the player chose one. */
  const wantedTapeRef = useRef<string | null>(null)
  const currentTrackRef = useRef(currentTrack)
  currentTrackRef.current = currentTrack

  const syncWorldActivity = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: "raffi-world:activity", active: isOpen && active && !arcade },
      window.location.origin,
    )
  }, [isOpen, active, arcade])
  useEffect(syncWorldActivity, [syncWorldActivity])
  // A single press of Race ghost can open a new iframe or resume a warm one.
  // Never replay the request on focus, iframe reload or exiting another game.
  const [frameLoaded, setFrameLoaded] = useState(0)
  const screen = useWorldFullscreen(iframeRef, frameLoaded, isOpen && active && !arcade && !questOpen)
  const { restoreLayout } = screen
  const apartmentVisit = useRef<{ expanded: boolean } | null>(null)
  useEffect(() => {
    if (inRoom || !apartmentVisit.current) return
    const { expanded } = apartmentVisit.current
    apartmentVisit.current = null
    if (!active || !isOpen || arcade || questOpen) return
    if (expanded) restoreLayout()
    const frame = requestAnimationFrame(() => iframeRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [active, arcade, inRoom, isOpen, questOpen, restoreLayout])
  // A new object represents a new map request, including a repeat trip.
  // Keep a paused arcade game or crate hunt intact until the player returns.
  const handledCard = useRef<typeof cardRequest>()
  useEffect(() => {
    if (!cardRequest || handledCard.current === cardRequest) return
    if (isOpen && (!frameLoaded || !active || inRoom || arcade || questOpen)) return
    handledCard.current = cardRequest
    const type = isWall(cardRequest.id) ? "raffi-world:route-wall" : "raffi-world:route-card"
    if (isOpen) iframeRef.current?.contentWindow?.postMessage({ type, id: cardRequest.id }, window.location.origin)
  }, [active, arcade, cardRequest, frameLoaded, inRoom, isOpen, questOpen])
  const handledArcade = useRef(0)
  useEffect(() => {
    if (arcadeRequest === handledArcade.current || !isOpen || inRoom) return
    handledArcade.current = arcadeRequest
    // A game or a crate hunt you left open is still yours to finish.
    if (!arcade && !questOpen) enterBar()
  }, [arcade, arcadeRequest, enterBar, inRoom, isOpen, questOpen])
  const handledHicks = useRef(0)
  const [resumeNotice, setResumeNotice] = useState(0)
  useEffect(() => {
    if (!resumeNotice) return
    if (!isOpen || (!arcade && !questOpen)) {
      setResumeNotice(0)
      return
    }
    const timer = window.setTimeout(() => setResumeNotice(0), 5500)
    return () => window.clearTimeout(timer)
  }, [resumeNotice, arcade, questOpen, isOpen])
  useEffect(() => {
    if (!hicksRequest || hicksRequest === handledHicks.current) return
    if (!isOpen || arcade || questOpen || inRoom) {
      // A minimized game might have an unfinished run. Keep it intact and
      // explain how to reach the waterfront once the player is ready.
      if (isOpen && !inRoom && (arcade || questOpen)) setResumeNotice(hicksRequest)
      handledHicks.current = hicksRequest
      return
    }
    if (!frameLoaded || !active) return
    handledHicks.current = hicksRequest
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:hicks", action: "race" }, window.location.origin)
  }, [active, arcade, frameLoaded, hicksRequest, inRoom, isOpen, questOpen])
  const syncCheatRequest = useCallback(() => {
    if (!cheatRequest || !isOpen) return
    iframeRef.current?.contentWindow?.postMessage(
      { type: "raffi-world:cheats", action: "open", requestId: cheatRequest.id, code: cheatRequest.code },
      window.location.origin,
    )
  }, [cheatRequest, isOpen])
  useEffect(syncCheatRequest, [syncCheatRequest])
  // A loading or tap-blocked tape holds audio focus before it can animate the city.
  const tapePlaying = source === "world" && isPlaying && !isLoading && !needsTap && !error &&
    BADCOMPANY_MIXES.some((mix) => mix.id === currentTrack?.id)
  const syncHostAudio = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:host-audio", playing: isPlaying, tapePlaying }, window.location.origin)
  }, [isPlaying, tapePlaying])
  useEffect(syncHostAudio, [syncHostAudio])

  // iPhone holds a mix the World asks for outside a tap (picking up a tape, tuning in
  // while driving), and a tap inside the World never reaches the site, so the player
  // waited for a tap that could not come and the station stayed silent. While a World
  // mix has not started (still loading, or held for a tap), the next tap in the World
  // starts it, inside that gesture; if it is still waiting, the World says so.
  const worldMixWaiting =
    isPlaying && (needsTap || isLoading) && worldMixRef.current !== null && worldMixRef.current === currentTrack?.id
  useEffect(() => {
    if (!worldMixWaiting) return
    const frame = iframeRef.current?.contentWindow
    if (!frame) return
    const start = () => {
      if (worldMixRef.current) resumeTrack()
    }
    frame.addEventListener("touchend", start, true)
    frame.addEventListener("click", start, true)
    const hint = window.setTimeout(
      () => frame.postMessage({ type: "raffi-world:radio-now", title: "tap the screen to hear it" }, window.location.origin),
      needsTap ? 0 : 2500,
    )
    return () => {
      window.clearTimeout(hint)
      frame.removeEventListener("touchend", start, true)
      frame.removeEventListener("click", start, true)
    }
  }, [worldMixWaiting, needsTap, resumeTrack])

  const playWorldMix = useCallback((mix: Track, shelf: readonly Track[]) => {
    worldMixRef.current = mix.id
    setPlaylist([...shelf])
    playTrack(mix, "world")
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:radio-now", title: mix.title.slice(0, 140) }, window.location.origin)
  }, [playTrack, setPlaylist])
  // A mix runs out and the next tape follows: the dial in the World moves with it.
  useEffect(() => {
    if (!currentTrack || !worldMixRef.current || worldMixRef.current === currentTrack.id) return
    if (!BADCOMPANY_MIXES.some((mix) => mix.id === currentTrack.id)) return
    worldMixRef.current = currentTrack.id
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:radio-now", title: currentTrack.title.slice(0, 140) }, window.location.origin)
  }, [currentTrack])

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return
      if (!event.data || typeof event.data !== "object" || Array.isArray(event.data)) return
      if (Object.keys(event.data).length !== 2) return
      if (event.data.type === "raffi-world:audio-focus" && event.data.action === "radio") pauseTrack()
      if (event.data.type === "raffi-world:radio-mix" && event.data.action === "play") {
        const playing = currentTrackRef.current
        // The iframe went idle while the shared player stayed live. On
        // return, respect a pause or new selection made in the room.
        if (carriedIntoRoom.current) {
          if (playing?.id === carriedIntoRoom.current) {
            worldMixRef.current = playing.id
            worldBaseVolumeRef.current = volumeRef.current
          }
          carriedIntoRoom.current = null
          return
        }
        const { mix, shelf } = pickWorldMix(BADCOMPANY_MIXES, { wanted: wantedTapeRef.current, playing: playing?.id, found: readFoundTapes(), turn: nextMixRef.current++ })
        if (worldBaseVolumeRef.current === null) worldBaseVolumeRef.current = volumeRef.current
        playWorldMix(mix, shelf)
      }
      if (event.data.type === "raffi-world:radio-tape" && typeof event.data.id === "string") {
        // Sent just before "play", and again whenever the dial moves to another tape.
        wantedTapeRef.current = event.data.id
        const { mix, shelf } = pickWorldMix(BADCOMPANY_MIXES, { wanted: event.data.id, playing: worldMixRef.current, found: readFoundTapes(), turn: 0 })
        if (worldMixRef.current && worldMixRef.current !== mix.id) playWorldMix(mix, shelf)
      }
      if (event.data.type === "raffi-world:radio-mix" && event.data.action === "stop") {
        if (inRoom) carriedIntoRoom.current = worldMixRef.current
        else if (worldMixRef.current && BADCOMPANY_MIXES.some((mix) => mix.id === currentTrackRef.current?.id)) pauseTrack()
        if (worldBaseVolumeRef.current !== null) setVolume(worldBaseVolumeRef.current)
        worldBaseVolumeRef.current = null
        worldMixRef.current = null
        wantedTapeRef.current = null
      }
      if (event.data.type === "raffi-world:radio-volume" && typeof event.data.volume === "number" && Number.isFinite(event.data.volume) && event.data.volume >= 0 && event.data.volume <= 1 && worldBaseVolumeRef.current !== null) {
        setVolume(worldBaseVolumeRef.current * event.data.volume)
      }
      if (event.data.type === "raffi-world:race-challenge") {
        const challenge = validateSprintChallenge(event.data.challenge)
        // From the cabinet or the phone while the city is up, or the answer to the menu's request.
        const answer = arcadeRef.current === "borough-gp" && raceRequested.current
        if (challenge && isOpen && active && !questOpen && (!arcadeRef.current || answer)) {
          raceRequested.current = false
          setRaceChallenge(challenge)
          if (!answer) setFromFloor(false)
          setArcade("borough-gp")
        }
      }
      if (isOpen && active && !questOpen && !arcade) {
        if (event.data.type === "raffi-world:apartment" && event.data.action === "enter" && !inRoom) {
          apartmentVisit.current = { expanded: screen.expanded }
          onOpenApartment()
        }
        if (event.data.type === "raffi-world:lecture") {
          if (event.data.note) receiveFieldNote(event.data.note)
          else receiveWallEdition(event.data.wall?.id, event.data.wall?.edition)
        }
        const card = event.data.type === "raffi-world:open-lectures" && LECTURES.find(s => s.app === "world" && s.id === event.data.id)
        if (card) {
          selectLecture(card.id)
          onOpenLectures?.()
        }
        if (event.data.type === "raffi-world:arcade" && event.data.game === "menu") enterBar()
        else if (event.data.type === "raffi-world:arcade" && isArcadeId(event.data.game)) {
          setFromFloor(false)
          setArcade(event.data.game)
        }
        if (event.data.type === "raffi-world:crate-quest" && event.data.action === "open") setQuestOpen(true)
      }
      if (event.data.type === "raffi-world:open-shelf" && event.data.action === "open") openShelfRef.current?.()
      if (event.data.type === "raffi-world:open-lab" && typeof event.data.slug === "string") {
        const post = getLabPost(event.data.slug)
        if (post) openLabRef.current?.(post.slug)
      }
    }
    window.addEventListener("message", receive)
    return () => window.removeEventListener("message", receive)
  }, [isOpen, active, questOpen, arcade, enterBar, inRoom, pauseTrack, playWorldMix, setVolume, onOpenLectures, onOpenApartment, screen.expanded])

  // A different desktop track takes ownership back, with its original volume.
  useEffect(() => {
    if (!worldMixRef.current || !currentTrack || BADCOMPANY_MIXES.some((mix) => mix.id === currentTrack.id)) return
    if (worldBaseVolumeRef.current !== null) setVolume(worldBaseVolumeRef.current)
    worldBaseVolumeRef.current = null
    worldMixRef.current = null
  }, [currentTrack, setVolume])

  useEffect(() => {
    if (!questOpen || !isOpen || !active) return
    const frame = requestAnimationFrame(() => questRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [questOpen, isOpen, active])

  const returnToWorld = useCallback((action: "complete" | "exit") => {
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:crate-quest", action }, window.location.origin)
    setQuestOpen(false)
    requestAnimationFrame(() => iframeRef.current?.focus({ preventScroll: true }))
  }, [])

  useEffect(() => {
    const shortViewport = window.matchMedia("(max-height: 520px)")
    const touch = window.matchMedia("(pointer: coarse)")
    const sync = () => {
      setCompact(shortViewport.matches)
      setImmersive(shortViewport.matches && touch.matches)
    }
    sync()
    shortViewport.addEventListener("change", sync)
    touch.addEventListener("change", sync)
    return () => {
      shortViewport.removeEventListener("change", sync)
      touch.removeEventListener("change", sync)
    }
  }, [])

  const toFloor = fromFloor && isArcadeId(arcade)
  function leaveArcade() {
    setArcade(null)
    setFromFloor(false)
    setRaceChallenge(null)
    raceRequested.current = false
    // They clear your glass when you go.
    barTab.current = { glass: null, strong: 0 }
  }
  function toCity() {
    leaveArcade()
    requestAnimationFrame(() => iframeRef.current?.focus({ preventScroll: true }))
  }
  function back() {
    if (!arcade) onOpenShelf?.()
    else if (toFloor) enterBar()
    else toCity()
  }

  // Borough GP from the arcade menu asks the city for Tess's challenge; with no
  // answer (a job in progress, an old World) the sprint is practice.
  const playArcade = useCallback((id: ArcadeId) => {
    setRaceChallenge(null)
    setFromFloor(true)
    raceRequested.current = id === "borough-gp"
    arcadeRef.current = id
    if (id === "borough-gp") {
      iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:race-request", action: "challenge" }, window.location.origin)
    }
    setArcade(id)
  }, [])

  // A finished race goes back to the city once, typed and already checked.
  const sendRaceResult = useCallback((result: SprintResult) => {
    if (sentResults.current.has(result.race)) return
    sentResults.current.add(result.race)
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:race-result", result }, window.location.origin)
  }, [])
  const backLabel = toFloor ? "Back to the arcade" : arcade ? "Back to city" : "Game shelf"
  const expandButton = !questOpen && !arcade && (
    <button
      type="button"
      aria-label="Full screen"
      title="Full screen · Return through Pause"
      onClick={screen.toggle}
      className="game-touch hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
        minHeight: 44, minWidth: 44, flexShrink: 0, padding: "0 8px",
        borderRadius: immersive ? 99 : 4, fontWeight: 700, fontSize: 12,
        color: immersive ? "#f4ecd8" : "#294b67",
        border: immersive ? "1px solid #f4ecd859" : "1px solid #b4c1bd",
      }}
    >
      <Maximize size={18} aria-hidden="true" />
      {!immersive && <span className="hidden sm:inline">Full screen</span>}
    </button>
  )
  // Beside the way back: into the arcade from the street, or out to the street from a machine inside.
  const arcadeLink = !questOpen && arcade !== "menu" && (
    <button
      type="button"
      onClick={toFloor ? toCity : enterBar}
      className="game-touch hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
      style={{
        display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 13px",
        borderRadius: immersive ? 99 : 4, fontWeight: 700, fontSize: 13,
        background: "#173e42", color: "#f9f2df",
      }}
    >
      {toFloor ? <><DoorOpen size={18} /> Back to city</> : <><Gamepad2 size={18} /> Arcade</>}
    </button>
  )

  return (
    <WindowShell
      title="RAFFI WORLD"
      initialFocusRef={iframeRef}
      onClose={() => { leaveArcade(); onClose() }}
      hidden={!isOpen}
      fullBleed
      fill
      compact={compact}
      immersive={screen.expanded ? "fullscreen" : immersive}
      maxWidth="min(1400px, 100%)"
      closeOnEscape={false}
    >
      {screen.expanded ? null : immersive ? (
        <nav aria-label="Game navigation" style={{
          touchAction: "manipulation",
          height: IMMERSIVE_STRIP, flexShrink: 0, background: "#0b1418", display: "flex", alignItems: "center",
          gap: 8, paddingLeft: "calc(env(safe-area-inset-left, 0px) + 8px)", paddingTop: "env(safe-area-inset-top, 0px)",
        }}>
          <button type="button" onClick={back}
            className="game-touch focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 14px",
              borderRadius: 999, border: "1px solid #f4ecd859", color: "#f4ecd8", fontSize: 13, fontWeight: 700 }}>
            <ArrowLeft size={16} /> {backLabel}
          </button>
          {arcadeLink}
          {expandButton}
        </nav>
      ) : (
        <GameShelfNav onBack={back} backLabel={backLabel} compact={compact}>
          {!arcade && <span className="hidden sm:inline" style={{ fontSize: 11, color: "#5d6f7a", marginLeft: "auto", paddingRight: 4 }}>Your session stays open</span>}
          {arcadeLink}
          {expandButton}
        </GameShelfNav>
      )}
      <div
        ref={screen.surface}
        style={{
          flex: "1 1 auto", minHeight: 0, background: "#05070c",
          position: screen.expanded ? "fixed" : arcade ? "absolute" : "relative",
          inset: screen.expanded || arcade ? 0 : undefined,
          padding: screen.expanded ? "env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)" : undefined,
          visibility: questOpen || arcade ? "hidden" : undefined,
          pointerEvents: questOpen || arcade ? "none" : undefined,
        }}
      >
        <iframe
          ref={iframeRef}
          src={src}
          onLoad={() => { syncWorldActivity(); syncCheatRequest(); syncHostAudio(); setFrameLoaded(count => count + 1) }}
          title="RAFFI WORLD"
          tabIndex={questOpen || arcade ? -1 : 0}
          aria-hidden={questOpen || arcade ? "true" : undefined}
          allow="autoplay; fullscreen; gamepad; accelerometer; gyroscope"
          style={{ border: "none", display: "block", height: "100%", width: "100%" }}
        />
        {screen.expanded && screen.needsExit && (
          <button
            type="button"
            aria-label="Exit full screen"
            title="Exit full screen"
            onClick={screen.exit}
            className="game-touch focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300"
            style={{
              position: "absolute", top: "calc(8px + env(safe-area-inset-top))", right: "calc(8px + env(safe-area-inset-right))",
              display: "grid", placeItems: "center", width: 44, height: 44, borderRadius: 10,
              color: "#f4ecd8", border: "1px solid #f4ecd859", background: "rgba(16, 24, 32, 0.8)",
            }}
          >
            <Minimize size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {arcade && (
        <WorldArcade entry={entry} active={isOpen && active} game={arcade} tab={barTab} onPlay={playArcade} fromFloor={toFloor} raceChallenge={raceChallenge} onRaceResult={sendRaceResult} onExit={back} exitLabel={toFloor ? "Back to the arcade" : undefined} />
      )}
      {questOpen && (
        <div
          ref={questRef}
          tabIndex={-1}
          role="region"
          aria-label="Crate Quest — record shop mission"
          style={{
            position: "absolute",
            inset: 0,
            // Below the floating strip, so the window controls never cover the hunt's own.
            top: immersive ? IMMERSIVE_STRIP : 0,
            background: "#182d31",
            display: "flex",
            flexDirection: "column",
            overflow: "auto",
          }}
        >
          <CrateQuestGame
            active={isOpen && active}
            onComplete={() => returnToWorld("complete")}
            onExit={() => returnToWorld("exit")}
          />
        </div>
      )}
      {resumeNotice > 0 && (arcade || questOpen) && (
        <div role="status" style={{
          position: "absolute", zIndex: 5, pointerEvents: "none", left: "50%", transform: "translateX(-50%)",
          top: immersive ? IMMERSIVE_STRIP : 60, width: "min(90%, 360px)", padding: "9px 14px", borderRadius: 8,
          textAlign: "center", fontSize: 13, lineHeight: 1.4, background: "#101c27ef", color: "#fff3dc",
        }}>
          {arcade ? "The Arcade" : "Crate Quest"} is still open. For Hicks Hook, return to the city and pick Phone → East River.
        </div>
      )}
    </WindowShell>
  )
}
