"use client"

import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react"
import { ArrowUpRight, ChevronLeft, ChevronRight, ListVideo, X } from "lucide-react"
import YouTubePlayer from "react-player/youtube"
import { BADCO_FILMS } from "@/data/badco-films"
import { ANGST_VIDEOS } from "@/data/teenage-angst"
import { TV_CHANNELS, roomTVSound, wrap, type TVChannel } from "@/lib/room-engine"
import styles from "./tv.module.css"
import { HicksVHS } from "./HicksVHS"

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

// The remote stays in the room when you step away from the TV. Capture
// the iframe's setting before any switch, including a tap on the set itself.
export function useRoomTV() {
  const [channel, setChannel] = useState<TVChannel>("scores")
  const [vhs, setVHS] = useState(false)
  const [sound] = useState(roomTVSound)
  const player = useRef<YouTubePlayer>(null)
  const rememberMute = useCallback(() => sound.remember(player.current?.getInternalPlayer()), [sound])
  const tune = useCallback((next: SetStateAction<TVChannel>) => {
    rememberMute()
    setVHS(false)
    setChannel(next)
  }, [rememberMute])
  return { channel, tune, sound, player, rememberMute, vhs, setVHS }
}

interface Props {
  remote: ReturnType<typeof useRoomTV>
  news: () => void
  pauseMusic: () => void
  race: (picture: HTMLCanvasElement) => void
  still: boolean
}

export default function RoomTV({ remote, news, pauseMusic, race, still }: Props) {
  const { channel, tune, sound, player, rememberMute } = remote
  const [lists, setLists] = useState<Record<Show, readonly Clip[]>>({ badco: LINEUP.badco.clips, angst: LINEUP.angst.clips })
  const [spots, setSpots] = useState<Record<Show, number>>({ badco: 0, angst: 0 })
  const [guide, setGuide] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [failed, setFailed] = useState("")
  const guideButton = useRef<HTMLButtonElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const show = channel === "scores" ? null : channel
  const lineup = show ? LINEUP[show] : null
  const films = show ? lists[show] : []
  const index = show ? spots[show] : 0
  const film = films[index] ?? films[0]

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

  if (remote.vhs) return <HicksVHS eject={() => tune("scores")} race={race} />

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
                muted={sound.muted}
                config={{ playerVars: { rel: 0 } }}
                onReady={() => sound.restore(player.current?.getInternalPlayer())}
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
        {!still && <div className={styles.channels} role="group" aria-label="Channels">
          {TV_CHANNELS.map(id => (
            <button type="button" key={id} aria-pressed={channel === id} onClick={() => tune(id)}
              disabled={id !== "scores" && !lists[id].length}>
              <b>{DIAL[id].number}</b> {DIAL[id].name}
            </button>
          ))}
        </div>}
        {lineup && film ? (
          <div className={styles.remote}>
            <button type="button" aria-label={`Previous ${unit}`} onClick={() => select(index - 1)}><ChevronLeft size={19} /></button>
            <button type="button" ref={guideButton} aria-expanded={guide} onClick={() => showGuide(!guide)}>
              <ListVideo size={17} /> Guide
            </button>
            <button type="button" aria-label={`Next ${unit}`} onClick={() => select(index + 1)}><ChevronRight size={19} /></button>
          </div>
        ) : (
          <div className={styles.remote}>
            <button type="button" onClick={news}>Scores in NEWS <ArrowUpRight size={15} /></button>
            <button type="button" className={styles.tapeButton} onClick={() => remote.setVHS(true)}>Hicks VHS</button>
          </div>
        )}
      </footer>
    </>
  )
}
