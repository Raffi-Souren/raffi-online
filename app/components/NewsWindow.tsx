"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowUpRight, RotateCw } from "lucide-react"
import WindowShell from "../../components/ui/WindowShell"
import { NEWS_FEEDS, NEWS_LANES, timeAgo, type NewsLane, type NewsStory } from "@/lib/news"
import { useNews } from "./news/useNews"

interface NewsWindowProps {
  isOpen: boolean
  onClose: () => void
  /** A story picked on the welcome card, brought into view when the edition is ready. */
  focusStory?: { id: string; request: number } | null
}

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

/** The daily news: three editions a day, headlines with a quick summary, every story linked to its source. */
export default function NewsWindow({ isOpen, onClose, focusStory }: NewsWindowProps) {
  const { status, payload, retry } = useNews(isOpen)
  const [lane, setLane] = useState<NewsLane | "all">("all")
  const [focused, setFocused] = useState<string | null>(null)
  const now = payload?.generatedAt ? Math.max(Date.now(), payload.generatedAt) : Date.now()

  const groups = useMemo(() => {
    const stories = payload?.stories ?? []
    return NEWS_LANES.filter((entry) => lane === "all" || entry.id === lane)
      .map((entry) => ({ lane: entry, stories: stories.filter((story) => story.lane === entry.id) }))
      .filter((group) => group.stories.length)
  }, [payload, lane])

  // A headline picked on the welcome card: show all lanes, then scroll to it.
  useEffect(() => {
    if (!focusStory || status !== "ready") return
    setLane("all")
    setFocused(focusStory.id)
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-news-story="${CSS.escape(focusStory.id)}"]`)?.scrollIntoView({ block: "center", behavior: "auto" })
    })
    const clear = window.setTimeout(() => setFocused(null), 2400)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(clear)
    }
  }, [focusStory, status])

  if (!isOpen) return null

  const edition = payload?.edition

  return (
    <WindowShell title="NEWS" onClose={onClose} maxWidth="680px">
      <div data-news-window="true" data-news-status={status} style={{ background: "#fffdf8", color: "#14181e", padding: "4px 6px 10px" }}>
        <header style={{ textAlign: "center", padding: "6px 0 9px", borderBottom: "3px double #2a2f36" }}>
          <h2 style={{ margin: 0, fontSize: 20, lineHeight: 1.1, fontWeight: 800, letterSpacing: ".12em" }}>RAF DAILY</h2>
          <p style={{ margin: "6px 0 0", display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "2px 10px", color: "#4b5563", fontSize: 10.5, letterSpacing: ".08em", textTransform: "uppercase" }}>
            {edition ? (
              <>
                <span style={{ fontWeight: 700, color: "#14181e" }}>{edition.slot} edition</span>
                <span>{edition.dateLabel}</span>
                <span>Next at {edition.nextSlot}</span>
              </>
            ) : (
              <span>{SECTIONS}</span>
            )}
          </p>
        </header>

        {/* One row of sections; on a phone it scrolls sideways rather than stacking. */}
        <div role="group" aria-label="Sections" className="news-sections" style={{ display: "flex", gap: 6, overflowX: "auto", padding: "10px 0 4px", scrollbarWidth: "none" }}>
          {[{ id: "all" as const, label: "All", color: "#14181e" }, ...NEWS_LANES].map((entry) => {
            const on = lane === entry.id
            return (
              <button
                key={entry.id}
                type="button"
                aria-pressed={on}
                onClick={() => setLane(entry.id)}
                className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0, minHeight: 36, padding: "0 12px", borderRadius: 18, border: `1px solid ${on ? "#14181e" : "#d6d0c2"}`, background: on ? "#14181e" : "#ffffff", color: on ? "#ffffff" : "#2a2f36", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
              >
                {entry.id !== "all" && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: entry.color }} />}
                {entry.label}
              </button>
            )
          })}
        </div>

        {status === "loading" && !payload && (
          <div aria-busy="true" aria-label="Loading today’s edition" className="news-skeleton">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} style={{ padding: "13px 2px", borderTop: "1px solid #e6e1d6" }}>
                <span style={{ display: "block", height: 15, width: `${82 - index * 7}%`, borderRadius: 3 }} />
                <span style={{ display: "block", height: 11, width: "94%", marginTop: 9, borderRadius: 3 }} />
                <span style={{ display: "block", height: 11, width: "60%", marginTop: 6, borderRadius: 3 }} />
              </div>
            ))}
          </div>
        )}

        {status === "error" && !payload && (
          <div role="status" style={{ padding: "28px 8px", textAlign: "center", color: "#3c4450", fontSize: 13, lineHeight: 1.5 }}>
            <p style={{ margin: 0 }}>The news didn’t come in. Try again in a bit.</p>
            <button
              type="button"
              onClick={retry}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 3, border: "1px solid #7f9db9", background: "#f5f4ec", color: "#163f77", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}
            >
              <RotateCw size={13} aria-hidden="true" />
              Try again
            </button>
          </div>
        )}

        {payload && groups.map((group) => (
          <section key={group.lane.id} aria-labelledby={`news-lane-${group.lane.id}`} style={{ marginTop: 8 }}>
            <h3 id={`news-lane-${group.lane.id}`} style={{ margin: "6px 0 0", display: "flex", alignItems: "center", gap: 7, fontSize: 10.5, letterSpacing: ".12em", textTransform: "uppercase", color: "#14181e" }}>
              <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 2, background: group.lane.color }} />
              {group.lane.label}
            </h3>
            {group.stories.map((story) => <Story key={story.id} story={story} now={now} focused={focused === story.id} />)}
          </section>
        ))}

        <footer style={{ marginTop: 14, paddingTop: 10, borderTop: "1px solid #2a2f36", color: "#6b7280", fontSize: 10.5, lineHeight: 1.55 }}>
          Headlines and summaries from {SOURCES.join(", ")}. New editions at 10AM, 3PM and 8PM, New York time.
        </footer>
      </div>
    </WindowShell>
  )
}
