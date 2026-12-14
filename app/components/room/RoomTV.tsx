"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, ChevronLeft, ChevronRight, ListVideo, X } from "lucide-react"
import YouTubePlayer from "react-player/youtube"
import { BADCO_FILMS } from "@/data/badco-films"
import { wrap } from "@/lib/room-engine"
import styles from "./tv.module.css"

const number = (i: number) => String(i + 1).padStart(2, "0")

function playerError(code: unknown) {
  if (code === 153) return "YouTube couldn’t verify this site."
  return "The YouTube player couldn’t start."
}

interface Props {
  badco: boolean
  tune: (film: boolean) => void
  news: () => void
  pauseMusic: () => void
}

export default function RoomTV({ badco, tune, news, pauseMusic }: Props) {
  const [films, setFilms] = useState<readonly (typeof BADCO_FILMS)[number][]>(BADCO_FILMS)
  const [index, setIndex] = useState(0)
  const [guide, setGuide] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [failed, setFailed] = useState("")
  const [muted, setMuted] = useState(true)
  const player = useRef<YouTubePlayer>(null)
  const guideButton = useRef<HTMLButtonElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const film = films[index] ?? films[0]

  useEffect(() => {
    if (guide) {
      current.current?.focus({ preventScroll: true })
      current.current?.scrollIntoView({ block: "center" })
    }
  }, [guide])

  useEffect(() => {
    if (badco && !films.length) tune(false)
    if (badco) return
    setGuide(false)
    setPlaying(true)
    setFailed("")
    setMuted(true)
  }, [badco, films.length, tune])

  function showGuide(open: boolean) {
    setGuide(open)
    if (!open) guideButton.current?.focus({ preventScroll: true })
  }

  function playbackError(code: unknown) {
    // Availability can change after publication. Drop only films that
    // YouTube says cannot be embedded, never cycle through network failures.
    if (code === 100 || code === 101 || code === 150) {
      const remaining = films.filter(f => f.id !== film.id)
      setFilms(remaining)
      setIndex(index < remaining.length ? index : 0)
      setPlaying(true)
      if (!remaining.length) tune(false)
      return
    }
    setFailed(playerError(code))
  }

  function select(i: number) {
    // Retain a listener's explicit unmute while flipping between clips.
    setMuted(player.current?.getInternalPlayer()?.isMuted?.() ?? muted)
    setIndex(wrap(i, films.length))
    setPlaying(true)
    setFailed("")
    if (guide) showGuide(false)
  }

  return (
    <>
      {badco && film && (
        <section className={styles.glass} aria-label="MTV BADCO" onKeyDown={event => {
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
            <strong>MTV BADCO</strong><span>{film.district}</span><b>CH 08</b>
          </div>
          <div className={styles.picture} hidden={guide}>
            {failed ? (
              <div className={styles.error} role="status">
                <strong>{failed}</strong>
                <a href={`https://www.youtube.com/watch?v=${film.id}`} target="_blank" rel="noopener noreferrer">
                  Open on YouTube <ArrowUpRight size={14} />
                </a>
                <button type="button" onClick={() => select(index + 1)}>Skip film <ChevronRight size={16} /></button>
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
            <div className={styles.guide} aria-label="Film guide" role="group">
              <div className={styles.head}>
                <strong>MTV BADCO</strong><span>FILM GUIDE</span>
                <button type="button" aria-label="Close film guide" onClick={() => showGuide(false)}><X size={17} /></button>
              </div>
              <div className={styles.list}>
                {films.map((f, i) => (
                  <button type="button" key={f.id} onClick={() => select(i)}
                    aria-current={i === index} ref={i === index ? current : undefined}>
                    <b>{number(i)}</b><span>{f.title}</span><small>{f.district}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      <footer className={styles.controls} aria-label="TV controls">
        {!films.length && <span role="status">No films available</span>}
        <div className={styles.channels} role="group" aria-label="Channels">
          <button type="button" aria-pressed={!badco} onClick={() => tune(false)}><b>07</b> Scores</button>
          <button type="button" aria-pressed={badco} disabled={!films.length} onClick={() => tune(true)}><b>08</b> MTV BADCO</button>
        </div>
        {badco && film ? (
          <div className={styles.remote}>
            <button type="button" aria-label="Previous film" onClick={() => select(index - 1)}><ChevronLeft size={19} /></button>
            <button type="button" ref={guideButton} aria-expanded={guide} onClick={() => showGuide(!guide)}>
              <ListVideo size={17} /> Guide
            </button>
            <button type="button" aria-label="Next film" onClick={() => select(index + 1)}><ChevronRight size={19} /></button>
          </div>
        ) : (
          <button type="button" onClick={news}>Scores in NEWS <ArrowUpRight size={15} /></button>
        )}
      </footer>
    </>
  )
}
