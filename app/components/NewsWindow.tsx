"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowUpRight, RotateCw } from "lucide-react"
import WindowShell from "../../components/ui/WindowShell"
import { NEWS_FEEDS, NEWS_LANES, editionDay, timeAgo, type NewsLane, type NewsStory } from "@/lib/news"
import { useBackIssue, useNews } from "./news/useNews"
import ScoresBoard, { BoxScore } from "./sports/ScoresBoard"
import { useSports } from "./sports/useSports"

interface NewsWindowProps {
  isOpen: boolean
  onClose: () => void
  /** A story picked on the welcome card, brought into view when the edition is ready. */
  focusStory?: { id: string; request: number } | null
  /** Set when a game on the welcome card was picked: open on the Scores section. */
  scoresRequest?: number | null
  /** Called once the Scores section is showing, so the request isn't replayed. */
  onScoresShown?: () => void
}

/** A lane of stories, every lane, or Raf's teams. */
type Section = NewsLane | "all" | "scores"

const SOURCES = Array.from(new Set(NEWS_FEEDS.map((feed) => feed.name)))
const SECTIONS = NEWS_LANES.map((lane) => lane.label).join(" · ")
const laneOf = (id: NewsLane) => NEWS_LANES.find((lane) => lane.id === id)!

function Story({ story, now, focused }: { story: NewsStory; now: number; focused: boolean }) {
  return (
    <article
      data-news-story={story.id}
      data-focused={focused || undefined}
      className="news-story"
      style={{ padding: "11px 2px 12px", borderTop: "1px solid #e6e1d6" }}
    >
      <a
        href={story.url}
        target="_blank"
        rel="noopener noreferrer"
        className="news-headline hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        style={{ display: "block", color: "#14181e", fontSize: 15, lineHeight: 1.32, fontWeight: 700, letterSpacing: "-.005em", textDecorationThickness: 1 }}
      >
        {story.title}
      </a>
      {story.summary && (
        <p style={{ margin: "4px 0 0", color: "#3c4450", fontSize: 13, lineHeight: 1.5 }}>{story.summary}</p>
      )}
      <p style={{ margin: "5px 0 0", display: "flex", alignItems: "center", gap: 6, color: "#6b7280", fontSize: 11 }}>
        <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: laneOf(story.lane).color, flexShrink: 0 }} />
        <span style={{ fontWeight: 700, color: "#4b5563" }}>{story.source}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={new Date(story.publishedAt).toISOString()}>{timeAgo(story.publishedAt, now)}</time>
        <ArrowUpRight size={12} aria-hidden="true" style={{ marginLeft: "auto", flexShrink: 0 }} />
      </p>
    </article>
  )
}

const textButton = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"

/**
 * The daily news: three editions a day, headlines with a quick summary, every
 * story linked to its source. The last 48 hours of editions stay on file as
 * back issues, listed at the end of the paper.
 */
export default function NewsWindow({ isOpen, onClose, focusStory, scoresRequest, onScoresShown }: NewsWindowProps) {
  const { status, payload, retry } = useNews(isOpen)
  // Scores load with the paper, so the section's chip can say when a game is on.
  const sports = useSports(isOpen)
  const gameOn = Boolean(sports.payload?.teams.some((team) => team.live))
  const [issueId, setIssueId] = useState<string | null>(null)
  const back = useBackIssue(issueId)
  const [lane, setLane] = useState<Section>("all")
  const [focused, setFocused] = useState<string | null>(null)
  const paperRef = useRef<HTMLDivElement>(null)
  const backIssuesRef = useRef<HTMLElement>(null)
  const sectionsRef = useRef<HTMLDivElement>(null)
  const focusHandled = useRef<number | null>(null)
  const now = payload?.generatedAt ? Math.max(Date.now(), payload.generatedAt) : Date.now()

  // The edition on the stands, or the back issue picked from the list.
  const editions = payload?.editions ?? []
  const picked = issueId ? editions.find((entry) => entry.id === issueId) ?? back.payload?.edition ?? null : null
  const shown = issueId ? back.payload : payload
  const shownStatus = issueId ? back.status : status
  const edition = picked ?? payload?.edition

  const groups = useMemo(() => {
    const stories = shown?.stories ?? []
    return NEWS_LANES.filter((entry) => lane === "all" || entry.id === lane)
      .map((entry) => ({ lane: entry, stories: stories.filter((story) => story.lane === entry.id) }))
      .filter((group) => group.stories.length)
  }, [shown, lane])

  // A headline picked on the welcome card is in the edition on the stands:
  // go back to it if a back issue is open, show all lanes, then scroll to it.
  useEffect(() => {
    if (!focusStory || focusHandled.current === focusStory.request) return
    if (issueId !== null) {
      setIssueId(null)
      return
    }
    if (status !== "ready") return
    setLane("all")
    setFocused(focusStory.id)
    const frame = requestAnimationFrame(() => {
      focusHandled.current = focusStory.request
      document.querySelector(`[data-news-story="${CSS.escape(focusStory.id)}"]`)?.scrollIntoView({ block: "center", behavior: "auto" })
    })
    return () => cancelAnimationFrame(frame)
  }, [focusStory, status, issueId])

  // On a phone the section chips scroll sideways: keep the one picked in view.
  useEffect(() => {
    const row = sectionsRef.current
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !chip) return
    const a = row.getBoundingClientRect(), b = chip.getBoundingClientRect()
    if (b.right > a.right) row.scrollLeft += b.right - a.right + 8
    else if (b.left < a.left) row.scrollLeft -= a.left - b.left + 8
  }, [lane, isOpen])

  useEffect(() => {
    if (!scoresRequest) return
    setLane("scores")
    paperRef.current?.scrollIntoView({ block: "start", behavior: "auto" })
    onScoresShown?.()
  }, [scoresRequest, onScoresShown])

  useEffect(() => {
    if (!focused) return
    const clear = window.setTimeout(() => setFocused(null), 2400)
    return () => window.clearTimeout(clear)
  }, [focused])

  if (!isOpen) return null

  const scrollTo = (element: HTMLElement | null) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    element?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" })
  }
  /** `null` is the edition on the stands. */
  const pick = (id: string | null) => {
    setIssueId(id && id !== editions[0]?.id ? id : null)
    paperRef.current?.scrollIntoView({ block: "start", behavior: "auto" })
  }

  return (
    <WindowShell title="NEWS" onClose={onClose} maxWidth="680px">
      <div
        ref={paperRef}
        data-news-window="true"
        data-news-status={shownStatus}
        data-news-edition={edition?.id}
        data-news-back-issue={picked ? "true" : undefined}
        data-news-section={lane}
        style={{ background: "#fffdf8", color: "#14181e", padding: "4px 6px 10px" }}
      >
        <header style={{ textAlign: "center", padding: "6px 0 9px", borderBottom: "3px double #2a2f36" }}>
          <h2 style={{ margin: 0, fontSize: 20, lineHeight: 1.1, fontWeight: 800, letterSpacing: ".12em" }}>RAF DAILY</h2>
          <p style={{ margin: "6px 0 0", display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "2px 10px", color: "#4b5563", fontSize: 10.5, letterSpacing: ".08em", textTransform: "uppercase" }}>
            {edition ? (
              <>
                <span style={{ fontWeight: 700, color: "#14181e" }}>{edition.slot} edition</span>
                <span>{edition.dateLabel}</span>
                <span>{picked ? "Back issue" : `Next at ${edition.nextSlot}`}</span>
              </>
            ) : (
              <span>{SECTIONS}</span>
            )}
          </p>
          {editions.length > 1 && (
            <p style={{ margin: "5px 0 0", fontSize: 10.5, letterSpacing: ".08em", textTransform: "uppercase" }}>
              {picked ? (
                <button type="button" onClick={() => pick(null)} className={textButton} style={{ minHeight: 28, padding: "0 6px", border: 0, background: "none", color: "#163f77", font: "inherit", letterSpacing: "inherit", textTransform: "inherit", textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>
                  ← Today’s paper
                </button>
              ) : (
                <button type="button" onClick={() => {
                  // On the Scores section the back issues aren't on the page yet: go back to the paper first.
                  if (lane !== "scores") return scrollTo(backIssuesRef.current)
                  setLane("all")
                  requestAnimationFrame(() => scrollTo(backIssuesRef.current))
                }} className={textButton} style={{ minHeight: 28, padding: "0 6px", border: 0, background: "none", color: "#163f77", font: "inherit", letterSpacing: "inherit", textTransform: "inherit", textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>
                  Back issues · 48 hrs
                </button>
              )}
            </p>
          )}
        </header>

        {/* One row of sections; on a phone it scrolls sideways rather than stacking. */}
        <div ref={sectionsRef} role="group" aria-label="Sections" className="news-sections" style={{ display: "flex", gap: 6, overflowX: "auto", padding: "10px 0 4px", scrollbarWidth: "none" }}>
          {[{ id: "all" as const, label: "All", color: "#14181e" }, ...NEWS_LANES].map((entry) => {
            const on = lane === entry.id
            return (
              <button
                key={entry.id}
                type="button"
                aria-pressed={on}
                onClick={() => setLane(entry.id)}
                className="tap-target focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0, minHeight: 36, padding: "0 12px", borderRadius: 18, border: `1px solid ${on ? "#14181e" : "#d6d0c2"}`, background: on ? "#14181e" : "#ffffff", color: on ? "#ffffff" : "#2a2f36", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
              >
                {entry.id !== "all" && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: entry.color }} />}
                {entry.label}
              </button>
            )
          })}
          {/* Raf's teams: the paper's sports page. A red light while a game is on. */}
          <button
            type="button"
            aria-pressed={lane === "scores"}
            aria-label={gameOn ? "Scores, a game is on" : "Scores"}
            data-news-scores-tab="true"
            onClick={() => setLane("scores")}
            className="tap-target focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0, minHeight: 36, padding: "0 12px", borderRadius: 18, border: `1px solid ${lane === "scores" ? "#14181e" : "#d6d0c2"}`, background: lane === "scores" ? "#14181e" : "#ffffff", color: lane === "scores" ? "#ffffff" : "#2a2f36", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
          >
            {gameOn ? <span className="scores-live-dot" aria-hidden="true" /> : <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: "#e09a00" }} />}
            Scores
          </button>
        </div>

        {lane === "scores" ? <ScoresBoard sports={sports} /> : (<>

        {/* Above the fold: what's on now and last night's results; today's paper only. */}
        {lane === "all" && !picked && shown && <BoxScore sports={sports} onOpen={() => setLane("scores")} />}

        {shownStatus === "loading" && !shown && (
          <div aria-busy="true" aria-label={picked ? `Loading the ${picked.slot} edition` : "Loading today’s edition"} className="news-skeleton">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} style={{ padding: "13px 2px", borderTop: "1px solid #e6e1d6" }}>
                <span style={{ display: "block", height: 15, width: `${82 - index * 7}%`, borderRadius: 3 }} />
                <span style={{ display: "block", height: 11, width: "94%", marginTop: 9, borderRadius: 3 }} />
                <span style={{ display: "block", height: 11, width: "60%", marginTop: 6, borderRadius: 3 }} />
              </div>
            ))}
          </div>
        )}

        {shownStatus === "error" && !shown && (
          <div role="status" style={{ padding: "28px 8px", textAlign: "center", color: "#3c4450", fontSize: 13, lineHeight: 1.5 }}>
            <p style={{ margin: 0 }}>{picked ? "That edition didn’t come in. It may be out of print." : "The news didn’t come in. Try again in a bit."}</p>
            <button
              type="button"
              onClick={picked ? () => pick(null) : retry}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 3, border: "1px solid #7f9db9", background: "#f5f4ec", color: "#163f77", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}
            >
              {!picked && <RotateCw size={13} aria-hidden="true" />}
              {picked ? "Today’s paper" : "Try again"}
            </button>
          </div>
        )}

        {shown && groups.map((group) => (
          <section key={group.lane.id} aria-labelledby={`news-lane-${group.lane.id}`} style={{ marginTop: 8 }}>
            <h3 id={`news-lane-${group.lane.id}`} style={{ margin: "6px 0 0", display: "flex", alignItems: "center", gap: 7, fontSize: 10.5, letterSpacing: ".12em", textTransform: "uppercase", color: "#14181e" }}>
              <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 2, background: group.lane.color }} />
              {group.lane.label}
            </h3>
            {group.stories.map((story) => <Story key={story.id} story={story} now={now} focused={focused === story.id} />)}
          </section>
        ))}

        {/* The paper closes with the scores, like the back pages; today's paper only, since they're live. */}
        {lane === "all" && !picked && <ScoresBoard sports={sports} closing />}

        {/* The appendix: two days of editions, the one on the stands first. */}
        {editions.length > 1 && (
          <nav ref={backIssuesRef} aria-labelledby="news-back-issues" data-news-back-issues style={{ marginTop: 18, paddingTop: 10, borderTop: "3px double #2a2f36", scrollMarginTop: 8 }}>
            <h3 id="news-back-issues" style={{ margin: 0, display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, fontSize: 10.5, letterSpacing: ".12em", textTransform: "uppercase", color: "#14181e" }}>
              Back issues
              <span style={{ fontWeight: 400, color: "#6b7280" }}>Last 48 hours</span>
            </h3>
            <ul role="list" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, listStyle: "none", margin: "9px 0 0", padding: 0 }}>
              {editions.map((entry, index) => {
                const on = (picked?.id ?? editions[0].id) === entry.id
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      data-edition={entry.id}
                      aria-current={on ? "true" : undefined}
                      onClick={() => pick(index === 0 ? null : entry.id)}
                      className={textButton}
                      style={{ width: "100%", minHeight: 46, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1, padding: "4px 6px", borderRadius: 4, border: `1px solid ${on ? "#14181e" : "#d6d0c2"}`, background: on ? "#14181e" : "#ffffff", color: on ? "#ffffff" : "#2a2f36", cursor: "pointer", fontFamily: "inherit" }}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 800, letterSpacing: ".06em" }}>{entry.slot}</span>
                      <span style={{ fontSize: 10.5, opacity: on ? 0.85 : 0.75 }}>{index === 0 ? "On the stands" : editionDay(entry, now)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>
        )}

        </>)}

        <footer style={{ marginTop: 14, paddingTop: 10, borderTop: "1px solid #2a2f36", color: "#6b7280", fontSize: 10.5, lineHeight: 1.55 }}>
          {lane === "scores"
            ? "Scores from ESPN. Times are New York time. Scores update every minute while a game is on."
            : `Headlines and summaries from ${SOURCES.join(", ")}. New editions at 10AM, 3PM and 8PM, New York time; back issues stay on file for 48 hours.${lane === "all" && !picked ? " Scores from ESPN." : ""}`}
        </footer>
      </div>
    </WindowShell>
  )
}
