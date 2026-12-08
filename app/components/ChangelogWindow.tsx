"use client"

import { useMemo, useState } from "react"
import { ArrowUpRight } from "lucide-react"
import WindowShell from "../../components/ui/WindowShell"
import { CHANGE_KINDS, CHANGELOG, changeDayLabel, type ChangeKind, type ChangeLink } from "@/data/changelog"

interface ChangelogWindowProps {
  isOpen: boolean
  onClose: () => void
  /** Opens the part of the desktop a line is about. */
  onOpen: (link: ChangeLink) => void
}

const FILTERS: Array<{ id: ChangeKind | "all"; label: string }> = [
  { id: "all", label: "All" },
  ...(Object.keys(CHANGE_KINDS) as ChangeKind[]).map((id) => ({ id, label: CHANGE_KINDS[id].label })),
]

const OPEN_LABEL: Record<ChangeLink, string> = {
  radio: "Open the radio",
  news: "Open the news",
  scores: "Open the scores",
  talks: "Open the talks",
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
export default function ChangelogWindow({ isOpen, onClose, onOpen }: ChangelogWindowProps) {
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
        <p className="changelog-intro">What’s new on the site: mixes, experiments, tweaks and fixes, newest first.</p>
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
