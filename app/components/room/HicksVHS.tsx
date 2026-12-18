import { useEffect, useRef, useState } from "react"
import { ChevronUp, Pause, Play, RotateCcw } from "lucide-react"
import { useMotionPreference } from "@/app/context/MotionContext"
import { HICKS_TAPE, readHicksTape } from "@/public/world/game/hicks-tape-core.js"
import { readGameStorage } from "@/lib/game-utils"
import { hicksPicture } from "./hicks-picture"
import styles from "./tv.module.css"

export function HicksVHS({ eject, race }: { eject: () => void; race: (picture: HTMLCanvasElement) => void }) {
  const [tape] = useState(() => readHicksTape(readGameStorage(HICKS_TAPE)))
  const { reducedMotion } = useMotionPreference()
  const [playing, setPlaying] = useState(!!tape && !reducedMotion)
  const [ended, setEnded] = useState(false)
  const screen = useRef<HTMLCanvasElement>(null)
  const seek = useRef<HTMLInputElement>(null)
  const head = useRef(0)
  const draw = useRef<ReturnType<typeof hicksPicture>>()

  useEffect(() => {
    draw.current = hicksPicture(screen.current!, tape)
    draw.current?.(0)
  }, [tape])

  useEffect(() => {
    if (!tape || !playing) return
    let frame = 0
    let previous = 0
    function tick(now: number) {
      if (!previous) previous = now
      if (now - previous >= 1000 / 30) {
        head.current = Math.min(tape!.time, head.current + (now - previous) / 1000)
        previous = now
        draw.current?.(head.current)
        if (seek.current) seek.current.value = String(head.current)
        if (head.current >= tape!.time) {
          setEnded(true)
          setPlaying(false)
          return
        }
      }
      frame = requestAnimationFrame(tick)
    }
    function pauseWhenHidden() {
      if (document.hidden) setPlaying(false)
    }
    frame = requestAnimationFrame(tick)
    document.addEventListener("visibilitychange", pauseWhenHidden)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("visibilitychange", pauseWhenHidden)
    }
  }, [playing, tape])

  return (
    <>
      <section className={`${styles.glass} ${styles.vhs}`} aria-label="Hicks Hook replay">
        <canvas ref={screen} width="800" height="600" role="img" aria-label={tape
          ? `${tape.label} at Hicks Hook. Braking in red, exit ${tape.split.toFixed(2)} seconds, finish ${tape.time.toFixed(2)} seconds.`
          : "Hicks Hook. Drive around the amber island and return through the mint stripes to record a best."} />
        <div className={styles.tapeLabel}>
          <strong>HICKS HOOK</strong>
          <span>{tape?.label || "East River"}</span>
          <b>{tape ? ended ? "END" : playing ? "▶ SP" : "Ⅱ SP" : "BLANK"}</b>
        </div>
        {tape && <input ref={seek} type="range" aria-label="Replay position in seconds" min="0"
          step="any" max={tape.time} defaultValue="0" onChange={event => {
            head.current = event.target.valueAsNumber
            setPlaying(false)
            setEnded(head.current >= tape.time)
            draw.current?.(head.current)
          }} />}
      </section>
      <footer className={styles.controls} aria-label="Tape controls">
        <div className={styles.remote}>
          <button type="button" onClick={eject}><ChevronUp size={16} /> Eject</button>
          {tape && <button type="button" aria-label={ended ? "Replay" : playing ? "Pause replay" : "Play replay"}
            onClick={() => {
              if (ended) { head.current = 0; setEnded(false) }
              setPlaying(!playing)
            }}>
            {ended ? <RotateCcw size={17} /> : playing ? <Pause size={17} /> : <Play size={17} />}
          </button>}
          <button className={styles.race} type="button" onClick={() => race(screen.current!)}>{tape ? "Race ghost" : "Run Hicks Hook"}</button>
        </div>
      </footer>
    </>
  )
}
