"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react"
import { Anchor, ArrowLeft, AudioLines, ExternalLink, X } from "lucide-react"
import SuperMashBros from "./SuperMashBros"
import { useWindowActivity } from "../../components/ui/WindowShell"
import portraits from "./stoop-lineup.webp"

const DockyardGame = dynamic(() => import("./DockyardGame"), {
  ssr: false,
  loading: () => <p role="status" style={{ margin: "auto" }}>Opening Dockyard…</p>,
})

const StoopFighter = dynamic(() => import("./StoopFighter"), {
  ssr: false,
  loading: () => <p role="status" style={{ position: "absolute", inset: 0, zIndex: 8, margin: 0, display: "grid", placeItems: "center", background: "#14101f" }}>Heading downstairs…</p>,
})
// Sonny, Kit, Roar, Knox, Vega and Circuit on the way down to the stoop.
const faces = [0, 5, 6, 9, 10, 11]
type Bout = { seed: number; onDone: (won: boolean) => void }

const picks = [
  "https://on.soundcloud.com/B8C1zxOKVe8leOQxca",
  "https://on.soundcloud.com/tyrwXnzTPl4hQZLnYS",
  "https://on.soundcloud.com/Yx3NsCRwHPjASuYSoU",
  "https://on.soundcloud.com/blJyXRR0NxXpxnbHuv",
]

const row: CSSProperties = { display: "flex", gap: 6, alignItems: "center", justifyContent: "center", flexWrap: "wrap" }
const control: CSSProperties = {
  ...row, display: "inline-flex", minHeight: 44, minWidth: 44, padding: "0 10px", lineHeight: 1.2,
  cursor: "pointer", border: "1px solid #fff5c152", borderRadius: 10, touchAction: "manipulation",
  background: "#15142a", color: "#fff7da", fontSize: 12, fontWeight: 750,
}

function Mash({ openDockyard }: { openDockyard: () => void }) {
  const { active, minimized } = useWindowActivity()
  // Same building: the roof is Super Mash Bros, the stoop is Stoop Fighter.
  const [stoop, setStoop] = useState<Bout | "ladder" | null>(null)
  const card = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const mix = useRef<{ player: HTMLAudioElement; url: string } | null>(null)
  const [name, setName] = useState("")
  const [error, setError] = useState(false)

  const release = useCallback(() => {
    const track = mix.current
    if (!track) return
    mix.current = null
    track.player.onerror = null
    track.player.pause()
    track.player.removeAttribute("src")
    track.player.load()
    URL.revokeObjectURL(track.url)
  }, [])

  const failed = useCallback((player: HTMLAudioElement) => {
    if (mix.current?.player !== player) return
    release()
    setName("")
    setError(true)
  }, [release])

  // Start inside the player's Start / Resume gesture for mobile autoplay rules.
  const playingChanged = useCallback((playing: boolean) => {
    const player = mix.current?.player
    if (!player) return
    if (!playing) return player.pause()
    void player.play().catch(reason => {
      // Pausing or replacing the file can interrupt a pending play().
      if (reason?.name !== "AbortError") failed(player)
    })
  }, [failed])

  useEffect(() => release, [release])

  function select(file?: File) {
    release()
    setName("")
    setError(false)
    if (!file) return
    try {
      const player = new Audio()
      const url = URL.createObjectURL(file)
      mix.current = { player, url }
      player.loop = true
      player.volume = .6
      player.onerror = () => failed(player)
      player.src = url
      setName(file.name)
    } catch {
      release()
      setError(true)
    }
  }

  const leave = useCallback(() => {
    if (stoop && stoop !== "ladder") return stoop.onDone(false)
    setStoop(null)
    requestAnimationFrame(() => card.current?.focus({ preventScroll: true }))
  }, [stoop])

  return <><SuperMashBros covered={!!stoop} onPlayingChange={playingChanged} onFall={(seed, done) => setStoop({ seed, onDone: won => {
    setStoop(null)
    done(won)
  } })} extras={
    <div style={{ fontSize: 12, textAlign: "center" }}>
      <button ref={card} onClick={() => setStoop("ladder")} aria-label="Play Stoop Fighter" style={{
        ...control, display: "flex", flexWrap: "nowrap", justifyContent: "flex-start", width: "100%", padding: 4, margin: "2px 0 7px",
        gap: 9, textAlign: "left", overflow: "hidden", borderColor: "#ff9d4d", background: "linear-gradient(90deg,#5a2146,#2b1a45)",
      }}>
        <span aria-hidden style={{ display: "flex", flex: "0 1 48%", minWidth: 0, borderRadius: 7, overflow: "hidden" }}>
          {faces.map(i => <i key={i} style={{ flex: "1 1 0", height: 46, backgroundImage: `url(${portraits.src})`,
            backgroundSize: "auto 300%", backgroundPosition: `${i % 4 * 100 / 3}% ${Math.floor(i / 4) * 50}%` }}/>)}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: "block", fontSize: 15, fontStyle: "italic", color: "#ffd34f" }}>Stoop Fighter</b>
          Downstairs. One on one, 12 fighters.
        </span>
      </button>
      <div style={row}>
        <button style={control} onClick={openDockyard}><Anchor size={15} aria-hidden />Play Dockyard</button>
        <input hidden ref={input} type="file" accept="audio/*" aria-label="Choose audio from this device"
          onChange={e => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ""
            if (file) select(file)
          }} />
        <button style={control} onClick={() => input.current?.click()} title="Choose audio from this device">
          <AudioLines size={15} aria-hidden />{name ? "Change mix" : "Your mix"}
        </button>
      </div>
      <div role="status" style={{ ...row, flexWrap: "nowrap", color: error ? "#ffadab" : "#e2def7", marginTop: 3 }}>
        {error ? "Couldn’t play that mix. Try another audio file." : name ? <>
          <span style={{ minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
            Plays with the match · {name}
          </span>
          <button style={control} onClick={() => select()} aria-label="Remove mix"><X size={16}/></button>
        </> : "Your mix plays from this device only."}
      </div>
      <details>
        <summary style={{ cursor: "pointer", color: "#ffdc8d", lineHeight: "44px" }}>Raf’s SoundCloud picks</summary>
        <div style={row}>
          {picks.map((href, i) => <a style={control} href={href} key={href}
            target="_blank" rel="noopener noreferrer" aria-label={`Pick ${i + 1}${i === 3 ? " · Super Mash Bros" : ""} on SoundCloud (new tab)`}>
            {i === 3 ? "4 · Super Mash Bros" : i + 1}<ExternalLink size={12} aria-hidden />
          </a>)}
        </div>
      </details>
    </div>
  }/>
  {stoop && <StoopFighter active={active && !minimized} onClose={leave} bout={stoop === "ladder" ? undefined : stoop}/>}
  </>
}

export default function MashCabinet() {
  const [dockyard, setDockyard] = useState(false)
  if (!dockyard) return <Mash openDockyard={() => setDockyard(true)} />
  return <>
    <button style={{ ...control, alignSelf: "stretch", flexShrink: 0, borderRadius: 0 }} onClick={() => setDockyard(false)}>
      <ArrowLeft size={15} aria-hidden /> Back to Super Mash Bros
    </button>
    <DockyardGame />
  </>
}
