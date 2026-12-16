"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowUpRight, MessageSquare } from "lucide-react"
import WindowShell from "../../components/ui/WindowShell"
import { feedbackLinks, CHANGE_KINDS, CHANGELOG, changeDayLabel, type ChangeKind, type ChangeLink } from "@/data/changelog"

interface ChangelogWindowProps {
  isOpen: boolean
  feedbackRequest: number
  onClose: () => void
  /** Opens the part of the desktop a line is about. */
  onOpen: (link: ChangeLink) => void
}

const FILTERS: Array<{ id: ChangeKind | "all"; label: string }> = [
  { id: "all", label: "All" },
  ...(Object.keys(CHANGE_KINDS) as ChangeKind[]).map((id) => ({ id, label: CHANGE_KINDS[id].label })),
]

const OPEN_LABEL: Record<ChangeLink, string> = {
  articles: "Read my essays",
  room: "Zoom out to Raffi’s room",
  radio: "Open the radio",
  news: "Open the news",
  scores: "Open the scores",
  talks: "Open the talks",
  lectures: "Open Night School in Notes",
  studio: "Open the Architecture Studio",
  world: "Open Raffi World",
  games: "Open the games",
  blogroll: "Open the blogroll",
  system: "Open System Properties",
  replay: "Open REPLAY.EXE",
  startup: "Open RAF OS",
  about: "Open About",
}

/**
 * CHANGELOG.txt: a plain text file in the Start menu, newest day first. Each
 * line is marked by kind (+ new, ♪ mix, ~ tweak, ✓ fix, – retired), and lines
 * about a place on the desktop open it.
 */
export default function ChangelogWindow({ isOpen, onClose, onOpen, feedbackRequest }: ChangelogWindowProps) {
  const feedback = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!isOpen || !feedbackRequest || !feedback.current) return
    feedback.current.open = true
    const frame = requestAnimationFrame(() => {
      feedback.current?.scrollIntoView({ block: "nearest" })
      feedback.current?.querySelector("a")?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [feedbackRequest, isOpen])
  const [filter, setFilter] = useState<ChangeKind | "all">("all")
  const days = useMemo(
    () => CHANGELOG
      .map((day) => ({ ...day, changes: day.changes.filter((change) => filter === "all" || change.kind === filter) }))
      .filter((day) => day.changes.length > 0),
    [filter],
  )

  if (!isOpen) return null

  return (
    <WindowShell id="changelog" title="CHANGELOG.txt" onClose={onClose} maxWidth="600px">
      <div className="changelog">
        <details ref={feedback} style={{ borderBottom: "1px solid #ccd3db", marginBottom: 12 }}>
          <summary className="hover:underline focus-visible:outline focus-visible:outline-blue-700" style={{ cursor: "pointer", minHeight: 44, color: "#214f98", fontWeight: 600 }}>
            <MessageSquare size={15} aria-hidden style={{ display: "inline", margin: "0 5px", verticalAlign: "middle" }} />
            Send feedback on GitHub
          </summary>
          <p className="changelog-intro">GitHub opens a draft for you to review. Sign in to submit. Issues are public, so leave out private information.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, paddingBottom: 12 }}>
            {feedbackLinks.map(({ label, href }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                className="hover:brightness-95 focus-visible:outline focus-visible:outline-blue-700"
                style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#194a93", background: "#f0f5ff", border: "1px solid #becde5", minHeight: 44, padding: "6px 10px", borderRadius: 4, fontSize: 13 }}>
                {label}<ArrowUpRight size={14} aria-hidden />
              </a>
            ))}
          </div>
        </details>
        <div className="changelog-filters" role="group" aria-label="Show">
          {FILTERS.map((entry) => (
            <button key={entry.id} type="button" aria-pressed={filter === entry.id} onClick={() => setFilter(entry.id)}>
              {entry.id !== "all" && <span aria-hidden="true" className="changelog-mark">{CHANGE_KINDS[entry.id].mark}</span>}
              {entry.label}
            </button>
          ))}
        </div>
        {days.map((day) => (
          <section key={day.date} className="changelog-day" aria-labelledby={`changelog-${day.date}`}>
            <h3 id={`changelog-${day.date}`}>{changeDayLabel(day.date)}</h3>
            <ul>
              {day.changes.map((change) => (
                <li key={change.text} data-kind={change.kind}>
                  <span className="changelog-mark" title={CHANGE_KINDS[change.kind].label}>
                    <span aria-hidden="true">{CHANGE_KINDS[change.kind].mark}</span>
                    <span className="sr-only">{CHANGE_KINDS[change.kind].label}:</span>
                  </span>
                  <span className="changelog-text">
                    {change.text}
                    {change.open && (
                      <button type="button" className="changelog-open" onClick={() => onOpen(change.open!)} aria-label={OPEN_LABEL[change.open]}>
                        Open
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="changelog-foot">End of file.</p>
      </div>
    </WindowShell>
  )
}
