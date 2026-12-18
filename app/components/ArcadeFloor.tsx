"use client"

import { Fragment, useCallback, useEffect, useRef, useState } from "react"
import { Anchor, ArrowLeft, ArrowRight, Beer, Disc3, DoorOpen, Flag, Goal, List, RadioTower, RotateCcw, Speaker, X } from "lucide-react"
import { ARCADE } from "@/public/world/game/arcade-core"
import { cabinetBest, floorReady, signCabinet, type CabinetBest } from "@/lib/arcade-engine"
import { isArcadeId, type ArcadeEntry, type ArcadeId } from "./WorldArcade"
import styles from "./ArcadeFloor.module.css"

const symbols = {
  "borough-gp": Flag,
  overtime: Goal,
  "block-party-brawl": Speaker,
  dockyard: Anchor,
  "signal-lost": RadioTower,
  "dead-wax": Disc3,
}

interface FloorProps {
  active: boolean
  entry: ArcadeEntry
  onPlay: (id: ArcadeId) => void
}

function readRecords() {
  return ARCADE.map(({ id }) => cabinetBest(id)).filter((r): r is CabinetBest => r !== null)
}

function Signature({ name, record, refresh }: { name: string; record: CabinetBest; refresh: () => void }) {
  const [tag, setTag] = useState(record.initials)
  const [failed, setFailed] = useState(false)
  const signed = !!tag && tag === record.initials
  return (
    <form aria-label={`${name} personal best`} className={styles.signature} onSubmit={e => {
      e.preventDefault()
      setFailed(!signCabinet(record, tag))
      refresh()
    }}>
      <span role="status">{failed ? "Couldn’t save initials" : `Best · ${record.label}`}</span>
      <input aria-label={`Initials for ${name} on this device`} maxLength={3} autoComplete="off"
        placeholder="–––" value={tag} onChange={e => {
          setFailed(false)
          setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3))
        }} />
      <button type="submit" disabled={tag === record.initials}>
        {signed ? "Signed" : !tag && record.initials ? "Clear" : "Sign"}
      </button>
    </form>
  )
}

export default function ArcadeFloor({ active, entry, onPlay }: FloorProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading")
  const [mountRoom, setMountRoom] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<ArcadeId | "bar">(entry.cabinet ?? "borough-gp")
  const [directory, setDirectory] = useState(false)
  const [zooming, setZooming] = useState(false)
  const [records, setRecords] = useState<CabinetBest[]>([])
  const [pick, setPick] = useState(0)
  const [explored, setExplored] = useState(!!entry.cabinet)
  const onFloor = active && !directory
  useEffect(() => {
    if (!onFloor || mountRoom) return
    // A quick choice cancels the second WebGL context. Don't wait on the
    // hidden city itself, since its first draw waits for Back to city.
    const touchEntry = !entry.cabinet && window.matchMedia("(pointer: coarse)").matches
    let elapsed = 0
    let last = performance.now()
    const step = (now: number) => {
      elapsed += Math.min(40, Math.max(0, now - last))
      last = now
      if (floorReady(elapsed, entry.cityLoading, touchEntry)) setMountRoom(true)
      else frameId = requestAnimationFrame(step)
    }
    let frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [onFloor, mountRoom, entry.cityLoading, entry.cabinet])

  const post = useCallback((action: string, value?: string | boolean) => {
    frame.current?.contentWindow?.postMessage({ type: "willow:control", action, value }, location.origin)
  }, [])

  useEffect(() => {
    // Keep synchronous storage reads off the immediate game shortcut path.
    if (directory || status !== "loading") setRecords(readRecords())
  }, [directory, status])

  useEffect(() => {
    if (status !== "ready") return
    for (const { id } of ARCADE) {
      const r = records.find(row => row.id === id)
      post("record:" + id, r ? (r.initials || "BEST") + " · " + r.label.toUpperCase() : "")
    }
  }, [post, records, status])

  useEffect(() => {
    function receive(e: MessageEvent) {
      if (e.origin !== location.origin || !frame.current || e.source !== frame.current.contentWindow ||
          e.data?.type !== "willow:room") return
      const { action, value } = e.data
      if (action === "zoom") setZooming(value === true)
      if (action === "fallback") {
        setZooming(false)
        setStatus("fallback")
      }
      if (action === "ready") setStatus("ready")
      if (action === "select" && (value === "bar" || isArcadeId(value))) {
        setSelected(value)
        if (status === "ready") setExplored(true)
      }
      if (action === "play" && status === "ready" && onFloor && isArcadeId(value)) onPlay(value)
    }
    window.addEventListener("message", receive)
    return () => window.removeEventListener("message", receive)
  }, [onFloor, onPlay, status])

  useEffect(() => {
    if (!mountRoom || status !== "loading") return
    const timeout = window.setTimeout(() => setStatus("fallback"), 30000)
    return () => window.clearTimeout(timeout)
  }, [status, attempt, mountRoom])

  useEffect(() => {
    post("active", onFloor)
    if (onFloor && status === "ready") frame.current?.focus({ preventScroll: true })
  }, [post, onFloor, status])

  const list = directory || status === "fallback"
  function play(id: ArcadeId) {
    if (status !== "ready") return onPlay(id)
    setDirectory(false)
    post("active", true)
    post("play", id)
    frame.current?.focus()
  }
  const atBar = selected === "bar"
  const current = ARCADE.find(game => game.id === selected)
  const record = records.find(r => r.id === selected)
  const special = ARCADE[pick]
  const query = new URLSearchParams({ tier: entry.tier })
  if (entry.cabinet) query.set("cabinet", entry.cabinet)
  return (
    <section className={styles.room} data-zoom={zooming} aria-label="Willow Place Arcade Bar"
      onKeyDown={e => {
        if (directory && e.key === "Escape") {
          e.stopPropagation()
          setDirectory(false)
        }
      }}>
      {mountRoom && status !== "fallback" &&
        <iframe key={attempt} ref={frame} title="Walk around Willow Place Arcade Bar"
          src={`/arcade/index.html?${query}`} aria-hidden={directory} tabIndex={directory ? -1 : 0}
          onLoad={() => post("active", onFloor)} allow="autoplay"
          onError={() => setStatus("fallback")} />}
      {!list && status === "loading" &&
        <div className={styles.loading} role="status">
          Lighting up Willow Place…
          <small>Pick a game below to play now</small>
        </div>}

      {status !== "fallback" && <div className={styles.top}>
        <button aria-expanded={directory} onClick={() => setDirectory(!directory)}>
          {directory ? <X /> : <List />} {directory ? "Close" : "Games"}
        </button>
        {status === "ready" && !list &&
          <button onClick={() => { post(atBar ? "home" : "bar"); setExplored(true) }}>
            {atBar ? <DoorOpen /> : <Beer />} {atBar ? "Entrance" : "Bar"}
          </button>}
      </div>}

      {!list && status === "ready" &&
        <div className={styles.nav}>
          {atBar ? (
            <div className={styles.special}>
              <strong>House pick · {special.name}</strong>
              <span>{special.description}</span>
              <button onClick={() => post("seek", special.id)}>Show me</button>
              <button onClick={() => setPick(i => (i + 1) % ARCADE.length)}>Another pick</button>
            </div>
          ) : (
            <>
              {!explored && <p>Tap the floor to walk · Drag to look around</p>}
              {record && explored && <p className={styles.best}>{record.initials || "Best"} · {record.label}</p>}
              <div className={styles.selector}>
                <button aria-label="Previous cabinet" onClick={() => post("previous")}><ArrowLeft /></button>
                <button className={styles.start} style={{ background: current?.color }}
                  onClick={() => { if (current && isArcadeId(current.id)) play(current.id) }}>
                  <span>Start · {current?.name}</span>
                </button>
                <button aria-label="Next cabinet" onClick={() => post("next")}><ArrowRight /></button>
              </div>
            </>
          )}
        </div>}

      {/* This is also the complete launcher while 3D boots or recovers. */}
      <div className={list ? styles.directory : styles.strip}>
        {list && <header>
          <h2>Willow Place Arcade Bar</h2>
          <p>{status === "fallback" ? "The 3D room couldn’t open. Every game is still here." : "Six machines · Free play"}</p>
          {records.length > 0 && <p>Sign your personal best to put your initials on the cabinet. Signatures stay on this device.</p>}
          {status === "fallback" &&
            <button onClick={() => { setAttempt(n => n + 1); setDirectory(false); setStatus("loading") }}>
              <RotateCcw /> Retry 3D
            </button>}
        </header>}
        {ARCADE.map(({ id, name, color, description }) => {
          if (!isArcadeId(id)) return null
          const Symbol = symbols[id]
          const best = records.find(r => r.id === id)
          return <Fragment key={id}>
            <button title={name} aria-label={`Play ${name}`} aria-current={selected === id ? "true" : undefined}
              onClick={() => play(id)} style={{ color }}>
              {list ? <img alt="" width={96} height={72} src={`/arcade/screens/${id}.webp`} /> : <Symbol aria-hidden="true" />}
              <span>{name}{list && <small>{description}</small>}</span>
            </button>
            {list && best && <Signature key={best.result} name={name} record={best} refresh={() => setRecords(readRecords())} />}
          </Fragment>
        })}
      </div>
    </section>
  )
}
