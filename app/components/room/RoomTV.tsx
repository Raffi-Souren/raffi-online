"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, ChevronLeft, ChevronRight, ListVideo, X } from "lucide-react"
import YouTubePlayer from "react-player/youtube"
import { BADCO_FILMS } from "@/data/badco-films"
import { ANGST_VIDEOS } from "@/data/teenage-angst"
import { TV_CHANNELS, wrap, type TVChannel } from "@/lib/room-engine"
import styles from "./tv.module.css"

const number = (i: number) => String(i + 1).padStart(2, "0")

function playerError(code: unknown) {
  if (code === 153) return "YouTube couldn’t verify this site."
  return "The YouTube player couldn’t start."
}

/** One YouTube clip on a video channel; the note is the neighborhood or the artist. */
interface Clip { id: string; title: string; note: string }
type Show = Exclude<TVChannel, "scores">

const LINEUP: Record<Show, { number: string; name: string; unit: "film" | "video"; clips: readonly Clip[] }> = {
  badco: { number: "08", name: "MTV BADCO", unit: "film", clips: BADCO_FILMS.map(f => ({ id: f.id, title: f.title, note: f.district })) },
  angst: { number: "09", name: "MTV Teenage Angst", unit: "video", clips: ANGST_VIDEOS.map(v => ({ id: v.id, title: v.title, note: v.artist })) },
}
const DIAL: Record<TVChannel, { number: string; name: string }> = { scores: { number: "07", name: "Scores" }, ...LINEUP }

interface Props {
  channel: TVChannel
  tune: (channel: TVChannel) => void
  news: () => void
  pauseMusic: () => void
}

export default function RoomTV({ channel, tune, news, pauseMusic }: Props) {
  const [lists, setLists] = useState<Record<Show, readonly Clip[]>>({ badco: LINEUP.badco.clips, angst: LINEUP.angst.clips })
  const [spots, setSpots] = useState<Record<Show, number>>({ badco: 0, angst: 0 })
  const [guide, setGuide] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [failed, setFailed] = useState("")
  const [muted, setMuted] = useState(false)
  const player = useRef<YouTubePlayer>(null)
  const guideButton = useRef<HTMLButtonElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const show = channel === "scores" ? null : channel
  const lineup = show ? LINEUP[show] : null
  const films = show ? lists[show] : []
  const index = show ? spots[show] : 0
  const film = films[index] ?? films[0]

  // The iframe owns its mute button. Sample it before changing clips or
  // tuning away, including when the room handles the channel keys.
  function rememberMute() {
    const choice = player.current?.getInternalPlayer()?.isMuted?.()
    if (typeof choice === "boolean") setMuted(choice)
  }

  useEffect(() => {
    function beforeTune(event: KeyboardEvent) {
      if (!guide && (event.key === "ArrowUp" || event.key === "ArrowDown")) rememberMute()
    }
    window.addEventListener("keydown", beforeTune, true)
    return () => window.removeEventListener("keydown", beforeTune, true)
  }, [guide])

  useEffect(() => {
    if (guide) {
      current.current?.focus({ preventScroll: true })
      current.current?.scrollIntoView({ block: "center" })
    }
  }, [guide])

  useEffect(() => {
    setGuide(false)
    setPlaying(true)
    setFailed("")
  }, [show])

  useEffect(() => {
    if (show && !films.length) tune("scores")
  }, [show, films.length, tune])

  function showGuide(open: boolean) {
    setGuide(open)
    if (!open) guideButton.current?.focus({ preventScroll: true })
  }

  function playbackError(code: unknown) {
    if (!show) return
    // Availability can change after publication. Drop only clips that
    // YouTube says cannot be embedded, never cycle through network failures.
    if (code === 100 || code === 101 || code === 150) {
      const remaining = films.filter(f => f.id !== film.id)
      setLists(all => ({ ...all, [show]: remaining }))
      setSpots(all => ({ ...all, [show]: index < remaining.length ? index : 0 }))
      setPlaying(true)
      return
    }
    setFailed(playerError(code))
  }

  function select(i: number) {
    if (!show) return
    rememberMute()
    setSpots(all => ({ ...all, [show]: wrap(i, films.length) }))
    setPlaying(true)
    setFailed("")
    if (guide) showGuide(false)
  }

  const unit = lineup?.unit ?? "film"
  const Unit = unit === "film" ? "Film" : "Video"

  return (
    <>
      {lineup && film && (
        <section className={styles.glass} aria-label={lineup.name} onKeyDown={event => {
          if (guide && event.key.startsWith("Arrow")) {
            event.preventDefault()
            event.stopPropagation()
            const rows = current.current?.parentElement?.querySelectorAll("button")
            if (!rows) return
            const focus = Array.from(rows).findIndex(row => row === event.target)
            const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1
            rows[wrap(focus + step, rows.length)].focus()
          }
          if (guide && event.key === "Escape") {
            event.preventDefault()
            event.stopPropagation()
            showGuide(false)
          }
        }}>
          <div className={styles.station}>
            <strong>{lineup.name}</strong><span>{film.note}</span><b>CH {lineup.number}</b>
          </div>
          <div className={styles.picture} hidden={guide}>
            {failed ? (
              <div className={styles.error} role="status">
                <strong>{failed}</strong>
                <a href={`https://www.youtube.com/watch?v=${film.id}`} target="_blank" rel="noopener noreferrer">
                  Open on YouTube <ArrowUpRight size={14} />
                </a>
                <button type="button" onClick={() => select(index + 1)}>Skip {unit} <ChevronRight size={16} /></button>
              </div>
            ) : (
              <YouTubePlayer
                key={film.id}
                ref={player}
                url={`https://www.youtube-nocookie.com/embed/${film.id}`}
                width="100%"
                height="100%"
                controls
                playsinline
                playing={playing && !guide}
                muted={muted}
                config={{ playerVars: { rel: 0 } }}
                onReady={() => {
                  // YouTube can restore a previous session's mute even when
                  // its URL requests sound. Apply this tuning choice once.
                  const video = player.current?.getInternalPlayer()
                  if (!muted && video?.isMuted?.()) video.unMute()
                }}
                onPlay={() => { setPlaying(true); pauseMusic() }}
                onPause={() => { if (!guide) setPlaying(false) }}
                onEnded={() => select(index + 1)}
                onError={playbackError}
              />
            )}
          </div>
          <div className={styles.caption} aria-live="polite">
            <b>{number(index)} / {String(films.length).padStart(2, "0")}</b><span>{film.title}</span>
          </div>
          {guide && (
            <div className={styles.guide} aria-label={`${Unit} guide`} role="group">
              <div className={styles.head}>
                <strong>{lineup.name}</strong><span>{unit.toUpperCase()} GUIDE</span>
                <button type="button" aria-label={`Close ${unit} guide`} onClick={() => showGuide(false)}><X size={17} /></button>
              </div>
              <div className={styles.list}>
                {films.map((f, i) => (
                  <button type="button" key={f.id} onClick={() => select(i)}
                    aria-current={i === index} ref={i === index ? current : undefined}>
                    <b>{number(i)}</b><span>{f.title}</span><small>{f.note}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      <footer className={styles.controls} aria-label="TV controls">
        {(Object.keys(LINEUP) as Show[]).filter(id => !lists[id].length).map(id => (
          <span key={id} role="status">No {LINEUP[id].unit}s available on {LINEUP[id].name}</span>
        ))}
        <div className={styles.channels} role="group" aria-label="Channels">
          {TV_CHANNELS.map(id => (
            <button type="button" key={id} aria-pressed={channel === id} onClick={() => { rememberMute(); tune(id) }}
              disabled={id !== "scores" && !lists[id].length}>
              <b>{DIAL[id].number}</b> {DIAL[id].name}
            </button>
          ))}
        </div>
        {lineup && film ? (
          <div className={styles.remote}>
            <button type="button" aria-label={`Previous ${unit}`} onClick={() => select(index - 1)}><ChevronLeft size={19} /></button>
            <button type="button" ref={guideButton} aria-expanded={guide} onClick={() => showGuide(!guide)}>
              <ListVideo size={17} /> Guide
            </button>
            <button type="button" aria-label={`Next ${unit}`} onClick={() => select(index + 1)}><ChevronRight size={19} /></button>
          </div>
        ) : (
          <button type="button" onClick={news}>Scores in NEWS <ArrowUpRight size={15} /></button>
        )}
      </footer>
    </>
  )
}
