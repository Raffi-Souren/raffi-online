"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { ArrowRight, ArrowUpRight, Check, LockKeyhole, Play, X } from "lucide-react"
import { useWindowActivity } from "@/components/ui/WindowShell"
import { LECTURES, type LectureId, type LectureSession } from "@/data/lectures"
import { hasLecture, latestLecture, subscribeLectures } from "@/lib/lectures"
import { useAudio } from "../context/AudioContext"

const doors = { blogroll: "Blogroll", crates: "Digging in the Crates", games: "Games", lab: "Architecture Studio", replay: "REPLAY.EXE", world: "Raffi World" }
const serial = (n: number) => String(n + 1).padStart(2, "0")
const ink = "#10285a"
const blue = "#1844b7"
const yellow = "#ffda59"
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
const getProgress = () => LECTURES.map(s => hasLecture(s.id) ? "1" : "0").join("")

// A video only contacts YouTube after an explicit play request. Leaving the
// class tears down its player, even when the desktop keeps a window mounted.
function Screening({ session }: { session: LectureSession }) {
  const [playing, setPlaying] = useState<string | null>(null)
  const { isPlaying, pauseTrack } = useAudio()
  const { active } = useWindowActivity()
  useEffect(() => {
    if (!active || isPlaying) setPlaying(null)
  }, [active, isPlaying])
  return (
    <div style={{ padding: "0 14px 14px" }}>
      {session.items.map(item => {
        const video = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})(?:&|$)/.exec(item.url)?.[1]
        const open = active && video && playing === video
        return (
          <div key={item.url} style={{ borderTop: "1px solid #c0cde0", padding: "6px 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <a href={item.url} target="_blank" rel="noopener noreferrer" className={focus + " hover:underline"}
                style={{ flex: "1 1 175px", minHeight: 44, overflowWrap: "anywhere", fontSize: 15, fontWeight: 700, color: blue }}>
                <span style={{ display: "block", fontSize: 12, color: "#4c627a", fontWeight: 500 }}>{item.kind} · {item.source}</span>
                {item.title} <ArrowUpRight size={14} aria-label="Opens in a new tab" style={{ display: "inline" }} />
              </a>
              {video && <button type="button" className={focus + " hover:underline"} aria-expanded={!!open}
                aria-label={(open ? "Close video" : "Watch in Notes") + " · " + item.title}
                onClick={() => { if (isPlaying) pauseTrack(); setPlaying(open ? null : video) }}
                style={{ minHeight: 44, display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 700, color: ink }}>
                {open ? <X size={16} /> : <Play fill="currentColor" size={15} />} {open ? "Close video" : "Watch here"}
              </button>}
            </div>
            {open && <iframe title={item.title} src={"https://www.youtube-nocookie.com/embed/" + video}
              allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen
              style={{ display: "block", width: "100%", aspectRatio: "16/9", margin: "6px 0", border: 0, background: "#111" }} />}
          </div>
        )
      })}
      <p style={{ marginTop: 6, padding: "10px 12px", background: "#fff4c9", fontSize: 14, lineHeight: 1.5, color: ink }}>
        <strong>Try this. </strong>{session.prompt}
      </p>
    </div>
  )
}

export default function LectureShelf({ onVisit }: { onVisit: (session: LectureSession) => void }) {
  const progress = useSyncExternalStore(subscribeLectures, getProgress, () => "")
  const { active } = useWindowActivity()
  const [selection, pick] = useState<{ id: LectureId; progress: string } | null>(null)
  const picked = selection?.progress === progress ? selection.id : latestLecture()
  const lesson = useRef<HTMLElement>(null)
  const collected = LECTURES.filter((_, i) => progress[i] === "1")
  const showing = collected.find(s => s.id === picked) ?? collected[0]
  const finds = collected.reduce((n, s) => n + s.items.length, 0)
  // A linked window can award a new class while this list is scrolled down.
  // Wait until NOTES is back in front before revealing it.
  const lastShown = useRef<LectureId>()
  useEffect(() => {
    if (!active || !showing || showing.id === lastShown.current) return
    lastShown.current = showing.id
    const frame = requestAnimationFrame(() => lesson.current?.scrollIntoView({ block: "nearest" }))
    return () => cancelAnimationFrame(frame)
  }, [active, showing])
  return (
    <section aria-label="Night School study cards" style={{ color: ink, textAlign: "left" }}>
      <header style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12, padding: "14px 16px", color: "white", background: ink, borderRadius: "6px 6px 0 0" }}>
        <div style={{ flex: "1 1 160px" }}>
          <h2 style={{ fontWeight: 850, fontSize: 26, lineHeight: 1.15, letterSpacing: "-.035em" }}>Night School</h2>
          <p role="status" style={{ color: "#e4edff", fontSize: 13, marginTop: 3 }}>
            {collected.length} of {LECTURES.length} cards · {finds} {finds === 1 ? "pick" : "picks"}
          </p>
        </div>
        <div aria-hidden="true" style={{ display: "flex", gap: 5 }}>
          {LECTURES.map((s, i) => (
            <span key={s.id} style={{ width: 18, height: 18, display: "grid", placeItems: "center", borderRadius: "50%", background: progress[i] === "1" ? yellow : "#405889", fontSize: 10, color: progress[i] === "1" ? ink : "white" }}>
              {progress[i] === "1" ? <Check size={14} strokeWidth={3} /> : i + 1}
            </span>
          ))}
        </div>
      </header>
      <p style={{ background: "#e7effd", padding: "10px 16px", fontSize: 13, lineHeight: 1.45 }}>
        {collected.length === LECTURES.length ? "Full set. Pick a card to revisit a class." : "Collect cards around the desktop and in Brooklyn. Each opens a class here."} Progress stays in this browser.
      </p>
      {showing && <article ref={lesson} tabIndex={-1} aria-label={showing.title} style={{ border: "2px solid " + ink, marginTop: 16, borderRadius: 5, overflow: "hidden", background: "white" }}>
        <h3 style={{ display: "flex", alignItems: "center", background: yellow, fontWeight: 800, fontSize: 19, lineHeight: 1.2 }}>
          <span style={{ alignSelf: "stretch", display: "grid", placeItems: "center", color: ink, fontWeight: 800, fontSize: 17, padding: "10px 14px", borderRight: "2px dashed #947a2d" }}>{serial(LECTURES.indexOf(showing))}</span>
          <span style={{ padding: "10px 12px" }}>{showing.title}</span>
        </h3>
        <Screening key={showing.id} session={showing} />
      </article>}
      <h3 style={{ fontSize: 15, fontWeight: 750, margin: "16px 0 4px" }}>{collected.length ? "Class list" : "Where to start"}</h3>
      {LECTURES.map((s, i) => {
        const found = progress[i] === "1"
        const current = showing === s
        return (
          <button key={s.id} type="button" className={focus + " hover:underline"} aria-pressed={found ? current : undefined}
            onClick={() => {
              if (!found) return onVisit(s)
              pick({ id: s.id, progress })
              requestAnimationFrame(() => {
                lesson.current?.focus({ preventScroll: true })
                lesson.current?.scrollIntoView({ block: "start" })
              })
            }}
            style={{ display: "grid", width: "100%", alignItems: "center", gap: 10, gridTemplateColumns: "24px minmax(0,1fr) 18px", padding: "10px 6px", textAlign: "left", minHeight: 54, background: current ? "#e7effd" : "white", color: ink, borderTop: "1px solid #c0cde0" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#546785" }}>{serial(i)}</span>
            <span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{s.title}</span>
              <span style={{ display: "block", fontSize: 12, lineHeight: 1.45, color: "#435776" }}>
                {found ? Array.from(new Set(s.items.map(item => item.source))).join(" · ") : s.hint}
                {!found && s.app === "world" && " Already playing? Find Night School on the map."}
              </span>
              {!found && <span style={{ display: "block", fontSize: 12, fontWeight: 650, marginTop: 2, color: blue }}>Open {doors[s.app]} <ArrowRight size={13} style={{ display: "inline" }} /></span>}
            </span>
            {found ? <Check size={17} aria-label="Collected" /> : <LockKeyhole size={15} aria-label="Locked" />}
          </button>
        )
      })}
    </section>
  )
}
