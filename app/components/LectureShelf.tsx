"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { ArrowRight, ArrowUpRight, Check, LockKeyhole, Play, X } from "lucide-react"
import { useWindowActivity } from "@/components/ui/WindowShell"
import { LECTURES, STUDY_PATHS, type LectureId, type LectureSession, type StudyPath } from "@/data/lectures"
import { hasLecture, hasPracticed, isVisitPrint, isWall, latestLecture, nextLesson, selectLecture, stampPractice, subscribeLectures, wallEdition, wallIndex, type StudyStatus } from "@/lib/lectures"
import { LESSONS } from "@/public/world/game/school-core"
import { drawWall } from "@/public/world/game/school-art"
import { useAudio } from "../context/AudioContext"

const doors = { blogroll: "Blogroll", crates: "Digging in the Crates", games: "Games", lab: "Architecture Studio", replay: "REPLAY.EXE", world: "Raffi World" }
const serial = (n: number) => String(n + 1).padStart(2, "0")
const ink = "#10285a"
const blue = "#1844b7"
const yellow = "#ffda59"
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
const paths = Object.keys(STUDY_PATHS) as StudyPath[]
const getProgress = () => LECTURES.map(s => !hasLecture(s.id) ? "0" : hasPracticed(s.id) ? "2" : "1").join("")
const action = { display: "inline-flex", gap: 6, alignItems: "center", justifyContent: "center", padding: "8px 12px", minHeight: 44, fontSize: 14, fontWeight: 700, background: blue, color: "white", borderRadius: 4 }
export type VisitLesson = (app: LectureSession["app"], id: LectureId) => void
// The first move of an exercise, enough to know what you'd be doing.
const teaser = (prompt: string) => {
  const first = /^.*?[.?!](?=\s|$)/.exec(prompt)?.[0] ?? prompt
  return first.length < prompt.length ? first + " …" : first
}
const door = (session: LectureSession, app: LectureSession["app"], earned: boolean) =>
  session.wall ? (earned ? "Back to the " : "Go to the ") + session.wall + " wall"
    : session.spot ? (earned ? "Back to " : "Go to ") + session.spot : "Open " + doors[app]

// A mural card shows its wall: the outline to trace until you earn it, then
// the print you signed there. Redraws when the World saves a new edition.
function Mural({ session, earned }: { session: LectureSession; earned: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [label, setLabel] = useState("")
  const [temporary, setTemporary] = useState(false)
  useEffect(() => {
    const id = session.id
    if (!isWall(id)) return
    const draw = () => {
      const index = wallIndex(id)
      const lesson = LESSONS[index]
      const piece = earned ? wallEdition(id) : null
      const ctx = canvas.current?.getContext("2d")
      if (ctx) drawWall(ctx, lesson, index, piece, !piece)
      setTemporary(earned && isVisitPrint(id))
      setLabel(piece
        ? "Your print at " + session.wall + ": " + lesson.names[piece.name] + ", edition " + piece.issue
        : earned ? "Your study card is earned. This browser has no saved print for " + session.wall
          : "The open wall at " + session.wall + ", with the outline you trace to earn this card")
    }
    draw()
    return subscribeLectures(draw)
  }, [session, earned])
  if (!isWall(session.id)) return null
  return (
    <div style={{ padding: "0 14px 12px" }}>
      <canvas ref={canvas} width={960} height={480} role="img" aria-label={label}
        style={{ display: "block", width: "100%", maxWidth: 480, height: "auto", aspectRatio: "2 / 1", borderRadius: 3, background: "#1c305b" }} />
      {temporary && <p role="status" style={{ fontSize: 13, marginTop: 6 }}>This print is saved for this visit only.</p>}
    </div>
  )
}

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
    <div style={{ padding: "0 14px 8px" }}>
      {session.items.map((item, i) => {
        const video = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})(?:&|$)/.exec(item.url)?.[1]
        const open = active && video && playing === video
        return (
          <div key={item.url} style={{ borderTop: "1px solid #c0cde0", padding: "8px 0" }}>
            {i < 2 && <h4 style={{ fontSize: 12, fontWeight: 750, marginBottom: 4, color: ink }}>{i === 0 ? "Start here" : "More from this card"}</h4>}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <a href={item.url} target="_blank" rel="noopener noreferrer" className={focus + " hover:underline"}
                style={{ flex: "1 1 175px", minHeight: 44, overflowWrap: "anywhere", fontSize: 15, fontWeight: 700, color: blue }}>
                <span style={{ display: "block", color: ink, fontWeight: 800 }}>{item.by}</span>
                {item.title} <ArrowUpRight size={14} aria-label="Opens in a new tab" style={{ display: "inline" }} />
                <span style={{ display: "block", fontSize: 12, color: "#4c627a", fontWeight: 500 }}>{item.kind} · {item.source}</span>
              </a>
              {video && <button type="button" className={focus + " hover:underline"} aria-expanded={!!open}
                aria-label={(open ? "Close video" : "Watch in Notes") + " · " + item.by + " · " + item.title}
                onClick={() => { if (isPlaying) pauseTrack(); setPlaying(open ? null : video) }}
                style={{ minHeight: 44, display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 700, color: ink }}>
                {open ? <X size={16} /> : <Play fill="currentColor" size={15} />} {open ? "Close video" : "Watch here"}
              </button>}
            </div>
            {open && <iframe title={item.by + " · " + item.title} src={"https://www.youtube-nocookie.com/embed/" + video}
              allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen
              style={{ display: "block", width: "100%", aspectRatio: "16/9", margin: "6px 0", border: 0, background: "#111" }} />}
          </div>
        )
      })}
    </div>
  )
}

export default function LectureShelf({ onVisit }: { onVisit: VisitLesson }) {
  const progress = useSyncExternalStore(subscribeLectures, getProgress, () => "")
  const status = Object.fromEntries(LECTURES.map((s, i) => [
    s.id, progress[i] === "2" ? "tried" : progress[i] === "1" ? "collected" : "locked",
  ])) as Record<LectureId, StudyStatus>
  const { active } = useWindowActivity()
  const [selection, pick] = useState<{ id: LectureId; progress: string } | null>(null)
  const picked = selection?.progress === progress ? selection.id : latestLecture()
  const lesson = useRef<HTMLElement>(null)
  const collected = LECTURES.filter(s => status[s.id] !== "locked")
  const tried = collected.filter(s => status[s.id] === "tried")
  const finds = collected.reduce((n, s) => n + s.items.length, 0)
  const showing = LECTURES.find(s => s.id === picked) ?? collected[0] ?? LECTURES[0]
  const path = showing.path
  const track = LECTURES.filter(s => s.path === path)
  const next = nextLesson(path, status)
  const nextPath = paths.find(other => other !== path && nextLesson(other, status))
  const follow = next ?? (nextPath && nextLesson(nextPath, status))
  const practice = showing.practiceApp ?? showing.app
  const choose = (s: LectureSession) => {
    pick({ id: s.id, progress })
    selectLecture(s.id)
    requestAnimationFrame(() => {
      lesson.current?.focus({ preventScroll: true })
      lesson.current?.scrollIntoView({ block: "start" })
    })
  }
  // The linked app can award a card while this list is scrolled down.
  const lastShown = useRef(showing.id)
  useEffect(() => {
    if (!active || showing.id === lastShown.current) return
    lastShown.current = showing.id
    const frame = requestAnimationFrame(() => lesson.current?.scrollIntoView({ block: "nearest" }))
    return () => cancelAnimationFrame(frame)
  }, [active, showing])
  return (
    <section aria-label="Night School study cards" style={{ color: ink, textAlign: "left", overflowWrap: "anywhere" }}>
      <header style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "12px 14px", color: "white", background: ink, borderRadius: "6px 6px 0 0" }}>
        <div style={{ flex: "1 1 140px" }}>
          <h2 style={{ fontWeight: 850, fontSize: 24, lineHeight: 1.15, letterSpacing: "-.035em" }}>Night School</h2>
          <p style={{ fontSize: 14, lineHeight: 1.4, marginTop: 2 }}>Other people’s lectures, interviews and sets, picked by Raffi.</p>
          <p role="status" style={{ color: "#e4edff", fontSize: 13, marginTop: 3 }}>
            {collected.length} of {LECTURES.length} cards · {finds} {finds === 1 ? "pick" : "picks"}
          </p>
        </div>
        <span data-practice-count="" role="status" style={{ color: yellow, fontSize: 13, fontWeight: 700 }}>{tried.length}/{LECTURES.length} tried</span>
      </header>
      <p style={{ background: "#e7effd", padding: "9px 14px", fontSize: 13, lineHeight: 1.45 }}>
        {tried.length === LECTURES.length ? "You tried every exercise. Revisit a favorite or play a different pick."
          : collected.length ? "Each card unlocks a playlist or talk and a hands-on exercise. Save a stamp when you try it."
          : "Pick a path. Earn a card by playing or exploring, then come back for a talk, set or interview and a little experiment."}
      </p>
      <div role="group" aria-label="Night School paths" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 4, margin: "10px 0" }}>
        {paths.map(id => {
          const cards = LECTURES.filter(s => s.path === id)
          const count = cards.filter(s => status[s.id] !== "locked").length
          return (
            <button type="button" key={id} aria-pressed={id === path} className={focus + " hover:underline"}
              onClick={() => choose(nextLesson(id, status) ?? cards[0])}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", textAlign: "center", gap: 4, padding: "8px 2px", minHeight: 48, border: "1px solid #b1c3e2", background: id === path ? ink : "white", color: id === path ? "white" : ink, borderRadius: 4, fontWeight: 700, lineHeight: 1.2, fontSize: 13 }}>
              {STUDY_PATHS[id]}
              <span style={{ fontSize: 11, color: id === path ? yellow : blue }}>{count}/{cards.length} cards</span>
            </button>
          )
        })}
      </div>
      <article ref={lesson} tabIndex={-1} aria-label={showing.title} style={{ border: "2px solid " + ink, borderRadius: 5, overflow: "hidden", background: "white" }}>
        <h3 style={{ display: "flex", alignItems: "center", background: yellow, fontWeight: 800, fontSize: 19, lineHeight: 1.2 }}>
          <span style={{ alignSelf: "stretch", flexShrink: 0, whiteSpace: "nowrap", display: "grid", placeItems: "center", color: ink, fontWeight: 800, fontSize: 17, padding: "10px 12px", borderRight: "2px dashed #947a2d" }}>{serial(LECTURES.indexOf(showing))}</span>
          <span style={{ padding: "10px 12px" }}>{showing.title}</span>
        </h3>
        <p style={{ fontSize: 15, lineHeight: 1.4, fontWeight: 600, padding: "12px 14px" }}>{showing.question}</p>
        <Mural session={showing} earned={status[showing.id] !== "locked"} />
        {status[showing.id] === "locked" ? (
          <div style={{ padding: "0 14px 14px", fontSize: 14, lineHeight: 1.45 }}>
            {/* A preview of what the card holds. Nothing here links or plays until it is earned. */}
            <h4 style={{ fontSize: 12, fontWeight: 750, color: "#435776" }}>Inside · {showing.items.length} {showing.items.length === 1 ? "pick" : "picks"}</h4>
            <ul aria-label={"Inside " + showing.title} style={{ margin: "4px 0 10px" }}>
              {showing.items.map(item => (
                <li key={item.url} style={{ display: "flex", gap: 8, padding: "6px 0", borderTop: "1px dashed #c0cde0" }}>
                  <LockKeyhole size={13} aria-hidden style={{ flexShrink: 0, marginTop: 4, color: "#546785" }} />
                  <span>
                    <span style={{ display: "block", fontWeight: 800 }}>{item.by}</span>
                    <span style={{ display: "block", fontWeight: 600 }}>{item.title}</span>
                    <span style={{ display: "block", fontSize: 12, color: "#4c627a" }}>{item.kind} · {item.source}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p style={{ background: "#fff4c9", padding: "8px 10px", borderRadius: 4 }}><strong>Then try this. </strong>{teaser(showing.prompt)}</p>
            <p style={{ marginTop: 10 }}><strong>To unlock. </strong>{showing.hint}</p>
            <button type="button" className={focus + " hover:underline"}
              onClick={() => onVisit(showing.app, showing.id)}
              style={{ ...action, marginTop: 10 }}>{door(showing, showing.app, false)} <ArrowRight size={15} /></button>
          </div>
        ) : (
          <>
            <Screening key={showing.id} session={showing} />
            <div style={{ padding: "12px 14px", background: "#fff4c9", fontSize: 14, lineHeight: 1.5 }}>
              <p><strong>Try this. </strong>{showing.prompt}</p>
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                <button type="button" className={focus + " hover:underline"} style={action}
                  onClick={() => onVisit(practice, showing.id)}>{door(showing, practice, true)} <ArrowRight size={15} /></button>
                {status[showing.id] === "tried" ? (
                  <strong role="status" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#205b3f" }}>
                    <Check size={16} /> {next ? "Tried" : "Path complete"}
                  </strong>
                ) : (
                  <button type="button" className={focus + " hover:underline"} style={{ ...action, background: "white", color: ink, border: "1px solid #a78636" }}
                    onClick={() => stampPractice(showing.id)}>I tried it</button>
                )}
              </div>
            </div>
            {status[showing.id] === "tried" && follow && (
              <button type="button" className={focus + " hover:underline"} onClick={() => choose(follow)}
                style={{ ...action, background: ink, width: "100%", textAlign: "left", borderRadius: 0 }}>
                Next · {follow.title} <ArrowRight size={16} />
              </button>
            )}
          </>
        )}
      </article>
      <h3 style={{ fontSize: 15, fontWeight: 750, margin: "16px 0 4px" }}>{STUDY_PATHS[path]} cards</h3>
      {track.map(s => {
        const found = status[s.id] !== "locked"
        return (
          <button key={s.id} type="button" className={focus + " hover:underline"} aria-pressed={showing === s} onClick={() => choose(s)}
            style={{ display: "grid", width: "100%", alignItems: "center", gap: 10, gridTemplateColumns: "24px minmax(0,1fr) 18px", padding: "10px 6px", textAlign: "left", minHeight: 54, background: showing === s ? "#e7effd" : "white", color: ink, borderTop: "1px solid #c0cde0" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#546785" }}>{serial(LECTURES.indexOf(s))}</span>
            <span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{s.title}</span>
              <span style={{ display: "block", fontSize: 12, lineHeight: 1.45, color: "#435776" }}>
                {found ? (status[s.id] === "tried" ? "Tried · Revisit" : "Read card") : s.hint}
              </span>
            </span>
            {found ? <Check size={17} aria-label="Collected" /> : <LockKeyhole size={15} aria-label="Locked" />}
          </button>
        )
      })}
      <p style={{ marginTop: 10, fontSize: 12, color: "#435776" }}>Progress stays in this browser. Find your cards in NOTES → Night School.</p>
    </section>
  )
}
