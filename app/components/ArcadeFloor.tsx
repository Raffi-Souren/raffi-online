"use client"

import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type MutableRefObject } from "react"
import { ArrowLeft, ArrowRight, Beer, Crosshair, CupSoda, Disc3, DoorOpen, Flag, Gift, GlassWater, Goal, List, RotateCcw, Sparkles, Swords, Wine, X, Zap } from "lucide-react"
import { ARCADE } from "@/public/world/game/arcade-core"
import { DRINKS, SIPS, countAfter, drinkById, pourFor, readGlass } from "@/public/arcade/drinks"
import { cabinetBest, floorReady, signCabinet, type CabinetBest } from "@/lib/arcade-engine"
import { isBarCue, makeBarSound } from "@/lib/bar-sound"
import { useAudio } from "../context/AudioContext"
import { isArcadeId, type ArcadeEntry, type ArcadeId } from "./WorldArcade"
import type { Bank } from "@/lib/pocket-prizes-engine"
import styles from "./ArcadeFloor.module.css"

const PocketPrizes = lazy(() => import("./PocketPrizes"))
const StoopFighter = lazy(() => import("./StoopFighter"))
type Extra = { game: "prizes"; bank: Bank } | { game: "stoop" }

const symbols = {
  "borough-gp": { Symbol: Flag, short: "Borough" },
  overtime: { Symbol: Goal, short: "Overtime" },
  "block-party-brawl": { Symbol: Zap, short: "Brawl" },
  dockyard: { Symbol: Sparkles, short: "Mash" },
  "signal-lost": { Symbol: Crosshair, short: "Alien" },
  "dead-wax": { Symbol: Disc3, short: "Dead Wax" },
}
const pours: Record<string, typeof Beer> = { beer: Beer, wine: Wine, soft: CupSoda, water: GlassWater }

type Glass = NonNullable<ReturnType<typeof readGlass>>
/** What you have had and where your glass is. It outlives the floor, so a game never clears it away. */
export interface BarTab {
  glass: Glass | null
  strong: number
}

interface FloorProps {
  active: boolean
  entry: ArcadeEntry
  tab: MutableRefObject<BarTab>
  onPlay: (id: ArcadeId) => void
}

function readRecords() {
  // Dockyard still owns its mission times, even though it shares Mash's slot.
  return ARCADE.filter(({ id }) => id !== "dockyard")
    .map(({ id }) => cabinetBest(id)).filter((r): r is CabinetBest => r !== null)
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

export default function ArcadeFloor({ active, entry, tab, onPlay }: FloorProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading")
  const [mountRoom, setMountRoom] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<ArcadeId | "bar">(entry.cabinet ?? "borough-gp")
  const [directory, setDirectory] = useState(false)
  const [extra, setExtra] = useState<Extra | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const fighterButton = useRef<HTMLButtonElement>(null)
  const closeExtra = useCallback(() => setExtra(null), [])
  const [zooming, setZooming] = useState(false)
  const [records, setRecords] = useState<CabinetBest[]>([])
  const [pick, setPick] = useState(0)
  const [explored, setExplored] = useState(!!entry.cabinet)
  const [glass, setGlass] = useState(tab.current.glass)
  // The glass this room opened with. Its address must not change under a live room.
  const [kept, setKept] = useState(tab.current.glass)
  const [pouring, setPouring] = useState(false)
  const { volume } = useAudio()
  const sound = useRef<ReturnType<typeof makeBarSound>>()
  const onFloor = active && !directory && !extra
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

  const hold = useCallback((next: Glass | null) => {
    tab.current.glass = next
    setGlass(next)
  }, [tab])
  const order = useCallback((id: string) => {
    const drink = pourFor(id, tab.current.strong)
    if (!drink) return
    sound.current ??= makeBarSound()
    sound.current.unlock()
    post("pour", drink.id)
  }, [post, tab])
  useEffect(() => () => sound.current?.dispose(), [])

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
      if (action === "prizes" && status === "ready" && onFloor && (value === 0 || value === 1)) {
        setExtra({ game: "prizes", bank: value })
      }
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
      if (action === "sound" && isBarCue(value)) sound.current?.play(value, volume)
      if (action === "drink") {
        const next = readGlass(value)
        const drink = next && drinkById(next.id)
        if (!next || !drink) return
        setPouring(value.state === "pouring")
        // It counts once it is in front of you, not when you change your mind.
        if (value.state === "ready" && next.left === 1 && next.at === "bar") tab.current.strong = countAfter(drink, tab.current.strong)
        hold(next)
      }
      if (action === "service" && status === "ready" && onFloor) {
        const mine = tab.current.glass
        const full = mine?.at === "bar" && mine.left > 0
        const pair = DRINKS.find(drink => drink.game === ARCADE[pick].id)
        if (typeof value?.order === "string") order(value.order)
        else if (value?.sip || (value?.enter && full)) post("sip")
        else if (value?.enter && pair) order(pair.id)
      }
    }
    window.addEventListener("message", receive)
    return () => window.removeEventListener("message", receive)
  }, [hold, onFloor, onPlay, order, pick, post, status, tab, volume])

  useEffect(() => {
    if (!mountRoom || status !== "loading") return
    const timeout = window.setTimeout(() => setStatus("fallback"), 30000)
    return () => window.clearTimeout(timeout)
  }, [status, attempt, mountRoom])

  useEffect(() => {
    post("active", onFloor)
    // The player may already have returned from a bout when the room finishes loading.
    if (onFloor && status === "ready" && document.activeElement !== fighterButton.current) {
      frame.current?.focus({ preventScroll: true })
    }
  }, [post, onFloor, status])

  useEffect(() => {
    if (extra || !active || !opener.current) return
    // If the 3D room fell back to the directory, its shortcut was replaced.
    const target = opener.current.isConnected ? opener.current : fighterButton.current
    target?.focus({ preventScroll: true })
    opener.current = null
  }, [active, extra])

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
  const pair = DRINKS.find(drink => drink.game === special.id)
  const here = glass?.at === selected ? glass : null
  const drink = here && drinkById(here.id)
  const Pour = drink ? pours[drink.kind] : Beer
  // Every beer and wine has its own machine. The rest go with tonight's pick.
  const partner = (drink && ARCADE.find(game => game.id === drink.game)) || special
  const query = new URLSearchParams({ tier: entry.tier })
  if (entry.cabinet) query.set("cabinet", entry.cabinet)
  if (kept) for (const key of ["id", "left", "at"] as const) query.set("glass-" + key, String(kept[key]))
  function take(id: string) {
    if (here) hold({ ...here, at: id })
    post("carry", id)
  }
  const fighter = (
    <button ref={fighterButton} className={styles.fighter}
      onClick={e => { opener.current = e.currentTarget; setExtra({ game: "stoop" }) }}>
      <Swords aria-hidden="true" /> Stoop Fighter
    </button>
  )
  const floor = (
    <section className={styles.room} data-zoom={zooming} aria-label="Willow Place Arcade Bar" aria-hidden={!!extra}
      onKeyDown={e => {
        if (directory && e.key === "Escape") {
          e.stopPropagation()
          setDirectory(false)
        }
      }}>
      {mountRoom && status !== "fallback" &&
        <iframe key={attempt} ref={frame} title="Walk around Willow Place Arcade Bar"
          src={`/arcade/index.html?${query}`} aria-hidden={directory || !!extra} tabIndex={directory || extra ? -1 : 0}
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
        {!list && !atBar && fighter}
        {status === "ready" && !list &&
          <button className={styles.bar} onClick={() => { post(atBar ? "home" : "bar"); setExplored(true) }}>
            {atBar ? <DoorOpen /> : <Beer />} {atBar ? "Entrance" : "Bar"}
          </button>}
      </div>}

      {!list && status === "ready" &&
        <div className={styles.nav}>
          {atBar ? (
            <div className={styles.special} data-bar-card={drink ? "drink" : "menu"}>
              {here && drink ? (
                <>
                  <strong>{drink.name} <i className={styles.sips} aria-hidden="true">
                    {Array.from({ length: SIPS }, (_, i) => <b key={i} data-left={!pouring && here.left * SIPS > i + .01} />)}
                  </i></strong>
                  <span role="status">
                    {pouring ? "Coming right up." : here.left > 0 ? `${drink.style}. ${drink.note}` : "All gone. Same again?"}
                    {!pouring && here.left > 0 && drink.game ? ` Goes with ${partner.name}.` : ""}
                  </span>
                  {pouring || here.left > 0 ? (
                    <>
                      <button disabled={pouring} onClick={() => post("sip")}>Take a sip</button>
                      <button disabled={pouring} aria-label={`Take it to ${partner.name}`} onClick={() => take(partner.id)}>
                        <i className={styles.full}>Take it to {partner.name}</i>
                        <i className={styles.short}>Take it to {symbols[partner.id as ArcadeId].short}</i>
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => order(drink.id)}>Same again</button>
                      <button onClick={() => post("seek", partner.id)}>Show me the machine</button>
                    </>
                  )}
                </>
              ) : (
                <>
                  <strong>House pick · {special.name}</strong>
                  <span>{special.description}{pair ? ` Goes with ${pair.name}, the ${pair.style.toLowerCase()}.` : ""}</span>
                  {pair && <button onClick={() => order(pair.id)}>Pour it</button>}
                  <button onClick={() => post("seek", special.id)}>Show me</button>
                  <button onClick={() => setPick(i => (i + 1) % ARCADE.length)}>Another pick</button>
                </>
              )}
            </div>
          ) : (
            <>
              {!explored && <p>Tap the floor to walk · Drag to look around</p>}
              {record && explored && <p className={styles.best}>{record.initials || "Best"} · {record.label}</p>}
              <div className={styles.selector} data-glass={!!here && here.left > 0}>
                <button aria-label="Previous cabinet" onClick={() => post("previous")}><ArrowLeft /></button>
                <button className={styles.start} style={{ background: current?.color }}
                  onClick={() => { if (current && isArcadeId(current.id)) play(current.id) }}>
                  <span>Start · {current?.name}</span>
                </button>
                <button aria-label="Next cabinet" onClick={() => post("next")}><ArrowRight /></button>
                {here && drink && here.left > 0 &&
                  <button aria-label={`Take a sip of ${drink.name}`} title={drink.name} style={{ color: drink.color }}
                    onClick={() => post("sip")}><Pour /></button>}
              </div>
            </>
          )}
        </div>}

      {/* This is also the complete launcher while 3D boots or recovers. At the bar it's the menu. */}
      <div className={list ? styles.directory : styles.strip}>
        {list && <header>
          <h2>Willow Place Arcade Bar</h2>
          <p>{status === "fallback" ? "The 3D room couldn’t open. Every game is still here." : "Six machines · Two extras · Free play"}</p>
          {records.length > 0 && <p>Sign your personal best to put your initials on the cabinet. Signatures stay on this device.</p>}
          {status === "fallback" &&
            <button onClick={() => { hold(null); setKept(null); setAttempt(n => n + 1); setDirectory(false); setStatus("loading") }}>
              <RotateCcw /> Retry 3D
            </button>}
        </header>}
        {list && <div className={styles.extras} role="group" aria-label="Arcade extras">
          <button onClick={e => { opener.current = e.currentTarget; setExtra({ game: "prizes", bank: 0 }) }}>
            <Gift aria-hidden="true" /> Pocket Prizes
          </button>
          {fighter}
        </div>}
        {atBar && !list && status === "ready" ? DRINKS.map(({ id, name, short, kind, style, color }) => {
          const Symbol = pours[kind]
          return <button key={id} title={`${name} · ${style}`} aria-label={`Order ${name}, ${style}`} data-drink-kind={kind}
            aria-current={here?.id === id ? "true" : undefined} onClick={() => order(id)} style={{ color }}>
            <Symbol aria-hidden="true" />
            <span>{name}</span>
            <small>{short}</small>
          </button>
        }) : ARCADE.map(({ id, name, color, description }) => {
          if (!isArcadeId(id)) return null
          const { Symbol, short } = symbols[id]
          const best = records.find(r => r.id === id)
          return <Fragment key={id}>
            <button title={name} aria-label={`Play ${name}`} aria-current={selected === id ? "true" : undefined}
              onClick={() => play(id)} style={{ color }}>
              {list ? <img alt="" width={96} height={72} src={`/arcade/screens/${id}.webp`} /> : <Symbol aria-hidden="true" />}
              <span>{name}{list && <small>{description}</small>}</span>
              {!list && <small>{short}</small>}
            </button>
            {list && best && <Signature key={best.result} name={name} record={best} refresh={() => setRecords(readRecords())} />}
          </Fragment>
        })}
      </div>
    </section>
  )
  return <>
    {floor}
    {extra && <Suspense fallback={
      <div className={styles.loading}>
        <span role="status">Loading {extra.game === "prizes" ? "Pocket Prizes" : "Stoop Fighter"}…</span>
        <button onClick={closeExtra}>Cancel</button>
      </div>
    }>
      {extra.game === "prizes"
        ? <PocketPrizes active={active} initialBank={extra.bank} onClose={closeExtra} />
        : <StoopFighter active={active} onClose={closeExtra} />}
    </Suspense>}
  </>
}
