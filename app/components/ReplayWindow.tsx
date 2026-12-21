"use client"

import { Fragment, useEffect, useMemo, useState } from "react"
import { ArrowUpRight, Pause, Play, RotateCcw, Rows3, SkipForward, Split } from "lucide-react"
import WindowShell from "../../components/ui/WindowShell"
import { REPLAYS, type Replay } from "@/data/replay"
import { unlockLecture } from "@/lib/lectures"
import LectureDoor from "./LectureDoor"
import { agreement, alignRuns, describeSplit, samePath, type ReplayRun, type ReplayStep } from "@/lib/replay"

interface ReplayWindowProps {
  onOpenLectures: () => void
  isOpen: boolean
  onClose: () => void
}

const STEP_MS = 1100
const PAPER_URL = "https://arxiv.org/abs/2607.20491"
const ALL = Number.POSITIVE_INFINITY

type Compare = Record<Replay["id"], string>

/** The baseline run, the run opposite it, and the two lined up. */
function pairUp(replay: Replay, compare: string) {
  const a = replay.runs.find((run) => run.id === replay.baseline) ?? replay.runs[0]
  const b = replay.runs.find((run) => run.id === compare && run.id !== a.id) ?? replay.runs.find((run) => run.id !== a.id)!
  const rows = alignRuns(a.steps, b.steps)
  return { a, b, rows, split: describeSplit(rows) }
}

/** A tool name breaks after an underscore on a narrow deck, never mid-word. */
function Code({ name }: { name: string }) {
  const parts = name.split("_")
  return (
    <span className="replay-code">
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part}
          {index < parts.length - 1 && <>_<wbr /></>}
        </Fragment>
      ))}
    </span>
  )
}

function Step({ step, code }: { step: ReplayStep; code: boolean }) {
  return (
    <span className="replay-step">
      {step.at && <span className="replay-at">{step.at}</span>}
      <span className="replay-label">{code ? <Code name={step.label} /> : step.label}</span>
      {step.detail && <span className="replay-detail">{step.detail}</span>}
    </span>
  )
}

/** What a run did where the two split: its own step, or the other's done later, or nothing. */
function Move({ run, step, other, code }: { run: ReplayRun; step: ReplayStep | null; other: ReplayStep | null; code: boolean }) {
  if (step) return code ? <Code name={step.label} /> : <span>{step.label}</span>
  const later = Boolean(other && run.steps.some((entry) => entry.id === other.id))
  return <span className="replay-move-none">{later ? "does that later" : "skips it"}</span>
}

function Deck({ replay, compare, onCompare, head }: { replay: Replay; compare: string; onCompare: (run: string) => void; head: number | "split" }) {
  const { a, b, rows, split } = useMemo(() => pairUp(replay, compare), [replay, compare])
  const summary = useMemo(() => agreement(replay.runs), [replay])
  const code = replay.id === "agent"
  // "split" stops each deck on its own split row.
  const shown = head === "split" ? split?.step ?? rows.length : Math.min(head, rows.length)
  const settled = head !== "split" && shown >= rows.length
  // A gap opposite a step: the run did it elsewhere (a reorder), or not at all.
  const gap = (index: number, side: "a" | "b", id: string | undefined) => {
    const at = id ? rows.findIndex((row) => row[side]?.id === id) : -1
    return at < 0 ? "skipped" : at > index ? "does it later" : "did it earlier"
  }

  return (
    <section className="replay-deck" data-replay={replay.id} aria-labelledby={`replay-${replay.id}`}>
      <header className="replay-deck-head">
        <span className="replay-source">{replay.source}</span>
        <h3 id={`replay-${replay.id}`}>{replay.title}</h3>
        <p>{replay.brief}</p>
      </header>

      {replay.runs.length > 2 && (
        <div className="replay-runs" role="group" aria-label={`Compare ${a.label} with`}>
          {replay.runs.filter((run) => run.id !== a.id).map((run) => {
            const same = samePath(run, a)
            return (
              <button key={run.id} type="button" className="tap-target" aria-pressed={run.id === b.id} onClick={() => onCompare(run.id)}>
                {run.label}
                <span aria-hidden="true" className="replay-run-mark" data-same={same}>{same ? "=" : "≠"}</span>
                <span className="sr-only">{same ? ", same path" : ", different path"}</span>
              </button>
            )
          })}
        </div>
      )}

      <table className="replay-table">
        <caption className="sr-only">{a.label} and {b.label}, step by step</caption>
        <thead>
          <tr>
            <th scope="col">{a.label}</th>
            <th scope="col">{b.label}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const isSplit = split?.step === index + 1
            const state = index >= shown ? "ahead" : index === shown - 1 && !settled ? "now" : "played"
            return (
              <tr key={`${row.a?.id ?? "-"}:${row.b?.id ?? "-"}:${index}`} data-kind={row.kind} data-split={isSplit || undefined} data-state={state}>
                <td>
                  {isSplit && <span className="replay-split-tag"><Split size={10} aria-hidden="true" />Split</span>}
                  {row.a ? <Step step={row.a} code={code} /> : <span className="replay-skipped">{gap(index, "a", row.b?.id)}</span>}
                </td>
                <td>{row.b ? <Step step={row.b} code={code} /> : <span className="replay-skipped">{gap(index, "b", row.a?.id)}</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <footer className="replay-deck-foot">
        {split ? (
          <div className="replay-split" data-replay-split={replay.id}>
            <p className="replay-split-head">
              <Split size={13} aria-hidden="true" />
              Where they split: step {split.step}{split.at ? `, ${split.at}` : ""}
            </p>
            <dl>
              <div><dt>{a.label}</dt><dd><Move run={a} step={split.a} other={split.b} code={code} /></dd></div>
              <div><dt>{b.label}</dt><dd><Move run={b} step={split.b} other={split.a} code={code} /></dd></div>
            </dl>
          </div>
        ) : (
          <p className="replay-split replay-split-none" data-replay-split={replay.id}>Same path, step for step.</p>
        )}
        <p className="replay-ending">
          <span>{replay.endingLabel}</span>
          <strong>{a.outcome}</strong>
          {a.outcome === b.outcome ? <em>same for both</em> : <em data-differs="true">{b.label}: {b.outcome}</em>}
        </p>
        {replay.runs.length > 2 && (
          <p className="replay-agreement" data-replay-agreement={replay.id}>
            {summary.outcome.runs} of {summary.total} runs decided {summary.outcome.value} · {summary.path.runs} of {summary.total} took the same path
          </p>
        )}
        <a className="replay-link tap-target" href={replay.link.url} target="_blank" rel="noopener noreferrer">
          {replay.link.label}
          <ArrowUpRight size={12} aria-hidden="true" />
        </a>
      </footer>
    </section>
  )
}

/**
 * REPLAY.EXE: a mix and an agent run, replayed side by side. In each pair
 * both runs end the same way, and the replay shows where their paths split,
 * the point of DFAH-Bench: agreeing on the answer isn't agreeing on the work.
 */
export default function ReplayWindow({ isOpen, onClose, onOpenLectures }: ReplayWindowProps) {
  const [compare, setCompare] = useState<Compare>(() => ({ mix: REPLAYS[0].compare, agent: REPLAYS[1].compare }))
  const pairs = useMemo(() => REPLAYS.map((replay) => pairUp(replay, compare[replay.id])), [compare])
  const length = Math.max(...pairs.map((pair) => pair.rows.length))
  // Every step shows until a replay starts from the top.
  const [head, setHead] = useState(ALL)
  const [atSplit, setAtSplit] = useState(false)
  const [playing, setPlaying] = useState(false)
  const shown = Math.min(head, length)

  useEffect(() => {
    if (!playing) return
    if (shown >= length) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setHead((current) => Math.min(length, current + 1)), STEP_MS)
    return () => window.clearTimeout(timer)
  }, [playing, shown, length])

  // Closing puts the tape back: the window reopens showing every step.
  useEffect(() => {
    if (isOpen) return
    setPlaying(false)
    setAtSplit(false)
    setHead(ALL)
  }, [isOpen])

  if (!isOpen) return null

  const finished = shown >= length && !atSplit
  const play = () => {
    if (playing) return setPlaying(false)
    if (finished) setHead(1)
    else if (atSplit) setHead(Math.max(...pairs.map((pair) => pair.split?.step ?? 0)))
    setAtSplit(false)
    setPlaying(true)
  }
  const step = () => {
    setPlaying(false)
    if (atSplit) setHead(Math.max(...pairs.map((pair) => pair.split?.step ?? 0)) + 1)
    else setHead(finished ? 1 : shown + 1)
    setAtSplit(false)
  }
  const toSplit = () => {
    unlockLecture("replay")
    setPlaying(false)
    setAtSplit(true)
  }
  const showAll = () => {
    setPlaying(false)
    setAtSplit(false)
    setHead(ALL)
  }

  const playLabel = playing ? "Pause" : finished ? "Replay" : "Play"
  const counter = atSplit ? "At the split" : playing || shown < length ? `Step ${shown} of ${length}` : `All ${length} steps`

  return (
    <WindowShell id="replay" title="REPLAY.EXE" onClose={onClose} maxWidth="1000px">
      <div className="replay">
        <div className="replay-top">
          <div className="replay-intro">
            <h2 className="replay-title">Same ending, different path.</h2>
            <p className="replay-note">
              Two runs can land in the same place by different moves. These replays are illustrations, not results from the study.{" "}
              <a href={PAPER_URL} target="_blank" rel="noopener noreferrer">Read DFAH-Bench<ArrowUpRight size={11} aria-hidden="true" /></a>
            </p>
          </div>
          <div className="replay-transport" role="group" aria-label="Replay controls">
            <button type="button" className="replay-play tap-target" onClick={play} aria-label={playing ? "Pause the replay" : finished ? "Replay from the top" : "Play on"}>
              {playing ? <Pause size={14} aria-hidden="true" /> : finished ? <RotateCcw size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              {playLabel}
            </button>
            <button type="button" className="tap-target" onClick={step} aria-label="Next step">
              <SkipForward size={14} aria-hidden="true" />
              Step
            </button>
            <button type="button" className="tap-target" onClick={toSplit} aria-pressed={atSplit}>
              <Split size={14} aria-hidden="true" />
              To the split
            </button>
            <button type="button" className="replay-all tap-target" onClick={showAll} aria-label="Show every step" disabled={finished && !playing}>
              <Rows3 size={14} aria-hidden="true" />
              <span className="replay-wide-only">All</span>
            </button>
            <span className="replay-counter" role="status" data-replay-counter>{counter}</span>
          </div>
        </div>
        <LectureDoor id="replay" onOpen={onOpenLectures} />
        <div className="replay-decks">
          {REPLAYS.map((replay) => (
            <Deck
              key={replay.id}
              replay={replay}
              compare={compare[replay.id]}
              onCompare={(run) => setCompare((previous) => ({ ...previous, [replay.id]: run }))}
              head={atSplit ? "split" : shown}
            />
          ))}
        </div>
      </div>
    </WindowShell>
  )
}
