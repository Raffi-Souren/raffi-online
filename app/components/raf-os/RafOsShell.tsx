"use client"

import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { ArrowUpRight, CornerDownLeft } from "lucide-react"
import { PROGRAMME } from "@/data/on-air"
import { PROJECTS } from "@/data/projects"
import { RESEARCH_PAPERS } from "@/data/research-papers"
import type { AskOpen, AskResult } from "@/lib/raf-os-ask"
import { NEW_YORK, newYorkWall, onAirAt, showHour } from "@/lib/on-air"
import { clockNow } from "@/lib/radio-clock"
import {
  ASK_QUESTION_CHARACTERS,
  ASK_RUNS,
  MENU_COMMANDS,
  SHELL_COMMANDS,
  completeCommand,
  parseLine,
  replayNotes,
  stepHistory,
  type ShellCommand,
} from "@/lib/raf-os-shell"
import { useListening, useOnAirNow } from "../radio/presence"

/**
 * The RAF OS shell: the menu RAF OS opens on. It looks like an ISPF primary
 * option menu on a 3270 (a numbered menu, `Command ===>`, F-keys and a status
 * line along the bottom) and answers like a modern prompt: commands, history,
 * Tab completion, and questions about Raf's work, each answer replayed five
 * times with its replay check printed underneath.
 */

export const SHELL_VERSION = "4.0"
const MAX_ENTRIES = 80
const REVIEW_COMMANDS = ["/analyze", "/deck", "/compare", "/iterate", "/pilot", "/valueprop", "/export", "/clear", "/menu"]
const POST = ["640K OK", "PLEX MONO OK", "EVIDENCE-V1 OK"]
const BOOT_STEP_MS = 140
const RUNS_WORD = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][ASK_RUNS] ?? String(ASK_RUNS)

type OpenHandler = (open: AskOpen, fact?: string) => void
type Tone = "info" | "ok" | "warn" | "error" | "dim"
type Entry =
  | { id: number; kind: "input"; text: string }
  | { id: number; kind: "line"; tone: Tone; code?: string; text: string }
  | { id: number; kind: "help" | "work" | "papers" | "radio" }
  | { id: number; kind: "history"; lines: string[] }
  | { id: number; kind: "consent"; question: string; settled?: "sent" | "cancelled" }
  | { id: number; kind: "running"; question: string }
  | { id: number; kind: "answer"; result: AskResult }
type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, "id"> : never) : never

export interface RafOsShellProps {
  /** Hidden while the review program runs; the shell keeps its screen. */
  hidden: boolean
  /** False once the window closes: a question being asked is cancelled. */
  open: boolean
  /** The window is on screen (open, not minimized): live readouts only tick while it is. */
  shown: boolean
  /** Whether RAF OS can reach its models; null while it checks. */
  available: boolean | null
  inputRef: RefObject<HTMLInputElement>
  headingRef: RefObject<HTMLHeadingElement>
  /** Start the review program, optionally running one of its slash commands. */
  onReview: (command?: string) => void
  /** Open the desktop window an answer's source or a command points to. */
  onOpen: OpenHandler
  onExit: () => void
}

const finePointer = () => window.matchMedia("(pointer: fine)").matches

function commonPrefix(words: string[]) {
  let prefix = words[0] ?? ""
  for (const word of words) while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1)
  return prefix
}

/** A reply the shell can show, or null. */
function readResult(value: unknown): AskResult | null {
  const result = value as Partial<AskResult> | null
  const replay = result?.replay
  if (!result || typeof result.answer !== "string" || !Array.isArray(result.facts) || typeof result.model !== "string") return null
  if (!replay || typeof replay.agreed !== "number" || typeof replay.total !== "number" || !Array.isArray(replay.groups) || !replay.groups.length)
    return null
  return result as AskResult
}

/** The New York clock, to the minute, while `active`. */
function useNewYorkMinute(active: boolean) {
  const [now, setNow] = useState(() => clockNow())
  useEffect(() => {
    if (!active) return
    let timer = 0
    const tick = () => {
      const time = clockNow()
      setNow(time)
      timer = window.setTimeout(tick, 60_000 - (time % 60_000) + 50)
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [active])
  const wall = newYorkWall(now)
  return `${String(wall.hour).padStart(2, "0")}:${String(wall.minute).padStart(2, "0")}`
}

function Key({ children }: { children: ReactNode }) {
  return <span className="raf-shell-key">{children}</span>
}

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="raf-shell-link tap-target" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={11} aria-hidden="true" />
      <span className="sr-only"> (opens a new tab)</span>
    </a>
  )
}

function Help({ available }: { available: boolean | null }) {
  return (
    <div className="raf-shell-block" data-shell-help>
      <p className="raf-shell-head"><Key>Commands</Key></p>
      <dl className="raf-shell-help">
        {SHELL_COMMANDS.map((command) => (
          <div key={command.name}>
            <dt>
              <span className="raf-shell-num">{command.option ?? ""}</span>
              {command.usage}
            </dt>
            <dd>
              {command.summary}
              {command.name === "ask" && available === false ? " (offline)" : ""}
              {command.aliases.length > 0 && <span className="raf-shell-dim"> · also {command.aliases.join(", ")}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p><Key>In review</Key>{REVIEW_COMMANDS.join(" ")}</p>
      <p><Key>Keys</Key>↑ ↓ retrieve · Tab completes · Esc clears · F1 help · F3 exit</p>
      <p className="raf-shell-dim">Or just type a question, like “what is DFAH-Bench?”</p>
    </div>
  )
}

function Work({ onOpen }: { onOpen: OpenHandler }) {
  return (
    <div className="raf-shell-block" data-shell-work>
      <p className="raf-shell-head">
        <Key>Work</Key>
        {PROJECTS.length} projects
        <button type="button" className="raf-shell-inline tap-target" onClick={() => onOpen("projects")}>Open in the LAB</button>
      </p>
      <ul className="raf-shell-list">
        {PROJECTS.map((project) => (
          <li key={project.name}>
            <span className="raf-shell-when">{project.year}</span>
            <span>
              <strong>{project.name}</strong> {project.description}
              <span className="raf-shell-links">
                {project.demo && <External href={project.demo}>demo</External>}
                {project.lab && <External href={project.lab}>study</External>}
                <External href={project.github}>code</External>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Papers({ onOpen }: { onOpen: OpenHandler }) {
  return (
    <div className="raf-shell-block" data-shell-papers>
      <p className="raf-shell-head">
        <Key>Papers</Key>
        {RESEARCH_PAPERS.length} papers
        <button type="button" className="raf-shell-inline tap-target" onClick={() => onOpen("notes", "papers")}>Open NOTES</button>
      </p>
      <ul className="raf-shell-list">
        {RESEARCH_PAPERS.map((paper) => (
          <li key={paper.id}>
            <span className="raf-shell-when">{paper.date.split(" · ")[0]}</span>
            <span>
              <External href={paper.url}>{paper.title}</External>
              {paper.venue && <span className="raf-shell-dim"> {paper.venue}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** How many are tuned in. Mounted only while the shell is on screen, so a closed RAF OS doesn't poll. */
function Listening() {
  const listening = useListening()
  if (listening === null) return null
  return <>{listening > 0 ? ` ${listening} listening.` : " Nobody's tuned in yet."}</>
}

/** What's on RAF RADIO, kept current while it's on screen. */
function Radio({ onTune, live: active }: { onTune: () => void; live: boolean }) {
  const [first] = useState(() => onAirAt(clockNow(), PROGRAMME))
  const live = useOnAirNow(active)
  const moment = live ?? first
  if (!moment) return <p className="raf-shell-line" data-tone="warn">RAF RADIO has nothing to play right now.</p>
  return (
    <div className="raf-shell-block" data-shell-radio>
      <p className="raf-shell-head">
        <Key>On air</Key>
        <strong>{moment.show.name}</strong>
        <span className="raf-shell-dim"> · from {showHour(moment.show)}, New York time</span>
      </p>
      <p className="raf-shell-track">
        {moment.track.title}
        <span className="raf-shell-dim"> · {moment.track.artist}</span>
      </p>
      <p className="raf-shell-dim">
        {moment.show.blurb}
        {active && <Listening />}
      </p>
      <button type="button" className="raf-shell-inline tap-target" onClick={onTune}>Tune in</button>
    </div>
  )
}

function Answer({ result, onOpen }: { result: AskResult; onOpen: OpenHandler }) {
  const { replay } = result
  const main = replay.groups[0]
  const runState = new Map<number, "agree" | "differ">()
  replay.groups.forEach((group, index) => group.runs.forEach((run) => runState.set(run, index === 0 ? "agree" : "differ")))
  const cells = Array.from({ length: replay.total }, (_, index) => runState.get(index + 1) ?? "fail")
  const all = replay.agreed === replay.total
  const low = replay.agreed * 2 <= replay.total
  const verdict = main.answerable
    ? `${replay.agreed} of ${replay.total} runs agreed`
    : `${replay.agreed} of ${replay.total} runs agreed the site doesn't say`
  const provider = result.routing?.provider === "gemini" ? "Gemini" : result.routing?.provider === "openai" ? "OpenAI" : null
  return (
    <div className="raf-shell-answer" data-shell-answer>
      <p className="raf-shell-answer-text">{result.answer}</p>
      {result.facts.length > 0 && (
        <div className="raf-shell-sources">
          <Key>Sources</Key>
          <ul>
            {result.facts.map((fact) => (
              <li key={fact.id}>
                {fact.open ? (
                  <button type="button" className="raf-shell-chip tap-target" onClick={() => onOpen(fact.open!, fact.id)}>
                    {fact.label}
                  </button>
                ) : (
                  <span className="raf-shell-chip">{fact.label}</span>
                )}
                {fact.url && (
                  <a className="raf-shell-chip raf-shell-chip-out tap-target" href={fact.url} target="_blank" rel="noopener noreferrer" aria-label={`${fact.label}, opens a new tab`}>
                    <ArrowUpRight size={12} aria-hidden="true" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="raf-shell-replay" data-shell-replay={`${replay.agreed}/${replay.total}`}>
        <p className="raf-shell-verdict" data-level={all ? "all" : low ? "low" : "most"}>
          <Key>Replay check</Key>
          <span className="raf-shell-meter" aria-hidden="true">
            {cells.map((state, index) => (
              <span key={index} data-run={state}>{state === "fail" ? "×" : ""}</span>
            ))}
          </span>
          <strong>{verdict}</strong>
        </p>
        {replayNotes(result).map((note) => (
          <p key={note} className="raf-shell-note">{note}</p>
        ))}
        {low && (
          <p className="raf-shell-note" data-tone="warn">
            <span className="raf-shell-code">RAF207W</span>
            Under half the runs agreed. Check the sources before you rely on it.
          </p>
        )}
      </div>
      <p className="raf-shell-meta">
        {[result.model, provider, `${(result.elapsedMs / 1000).toFixed(1)} s`, result.policy].filter(Boolean).join(" · ")}
        {" · "}
        <button type="button" className="raf-shell-inline tap-target" onClick={() => onOpen("replay")}>What a replay checks</button>
      </p>
    </div>
  )
}

export default function RafOsShell({ hidden, open, shown, available, inputRef, headingRef, onReview, onOpen, onExit }: RafOsShellProps) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [line, setLine] = useState("")
  const [history, setHistory] = useState<string[]>([])
  const [consented, setConsented] = useState(false)
  const [busy, setBusy] = useState(false)
  const [booted, setBooted] = useState(0)
  const historyIndex = useRef(-1)
  const request = useRef<AbortController | null>(null)
  const nextId = useRef(0)
  const screen = useRef<HTMLDivElement>(null)
  const onScreen = shown && !hidden
  const clock = useNewYorkMinute(onScreen)

  // A power-on self test, once: each check prints OK, then READY.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBooted(POST.length + 2)
      return
    }
    let step = 0
    const timer = window.setInterval(() => {
      step += 1
      setBooted(step)
      if (step >= POST.length + 2) window.clearInterval(timer)
    }, BOOT_STEP_MS)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!open) request.current?.abort()
  }, [open])
  useEffect(() => () => request.current?.abort(), [])

  // Keep the latest command in view, with what it printed under it.
  useEffect(() => {
    const view = screen.current
    if (!view) return
    const echoes = view.querySelectorAll<HTMLElement>("[data-shell-echo]")
    const last = echoes[echoes.length - 1]
    view.scrollTop = last ? Math.max(0, last.offsetTop - 8) : 0
  }, [entries])

  const push = (...next: NewEntry[]) => {
    const ids = next.map(() => ++nextId.current)
    setEntries((previous) => [...previous, ...next.map((entry, index) => ({ ...entry, id: ids[index] }) as Entry)].slice(-MAX_ENTRIES))
    return ids[ids.length - 1]
  }
  const replace = (id: number, next: NewEntry) =>
    setEntries((previous) => previous.map((entry) => (entry.id === id ? ({ ...next, id } as Entry) : entry)))
  const settle = (id: number, settled: "sent" | "cancelled") =>
    setEntries((previous) => previous.map((entry) => (entry.id === id && entry.kind === "consent" ? { ...entry, settled } : entry)))
  const waitingConsent = () => {
    const last = [...entries].reverse().find((entry) => entry.kind === "consent")
    return last?.kind === "consent" && !last.settled ? last : null
  }

  async function send(question: string) {
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    const id = push({ kind: "running", question })
    try {
      const response = await fetch("/api/raf-os/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, consent: true }),
        signal: controller.signal,
        cache: "no-store",
      })
      const data: unknown = await response.json().catch(() => null)
      if (controller.signal.aborted) throw new Error("cancelled")
      if (!response.ok) {
        const error = (data as { error?: unknown } | null)?.error
        replace(id, {
          kind: "line",
          tone: response.status === 429 ? "warn" : "error",
          code: `RAF${response.status}${response.status === 429 ? "W" : "E"}`,
          text: typeof error === "string" ? error : "RAF OS couldn't answer just now. Please try again later.",
        })
        return
      }
      const result = readResult(data)
      replace(id, result ? { kind: "answer", result } : { kind: "line", tone: "error", code: "RAF502E", text: "The answer came back incomplete. Please try again." })
    } catch {
      replace(
        id,
        controller.signal.aborted
          ? { kind: "line", tone: "dim", text: "Cancelled." }
          : { kind: "line", tone: "error", code: "RAF000E", text: "Connection lost. Please try again." },
      )
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }

  function ask(question: string) {
    if (question.length < 2) return push({ kind: "line", tone: "error", code: "RAF400E", text: `Ask a question of 2 to ${ASK_QUESTION_CHARACTERS} characters.` })
    if (available === false)
      return push({ kind: "line", tone: "error", code: "RAF503E", text: "ask is offline right now. work and papers still answer, from this page." })
    if (busy) return push({ kind: "line", tone: "warn", code: "RAF409W", text: "Still asking the last question. Esc cancels it." })
    if (!consented) return push({ kind: "consent", question })
    void send(question)
  }

  function approve(entry: { id: number; question: string }) {
    settle(entry.id, "sent")
    setConsented(true)
    void send(entry.question)
  }

  function command(name: ShellCommand, args: string, typed: string[]) {
    switch (name) {
      case "review":
        return onReview()
      case "ask":
        if (args.trim()) return ask(args.trim())
        setLine("ask ")
        return push({ kind: "line", tone: "info", text: "ask <question>. For example: ask what is DFAH-Bench?" })
      case "work":
      case "papers":
      case "radio":
      case "help":
        return push({ kind: name })
      case "replay":
        push({ kind: "line", tone: "info", text: "Opening REPLAY.EXE: two runs, the same ending, different paths." })
        return onOpen("replay")
      case "whoami":
        return push({ kind: "line", tone: "info", text: "guest. Nothing typed here is kept; a reload clears it." })
      case "date": {
        const format = new Intl.DateTimeFormat("en-US", { timeZone: NEW_YORK, weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
        return push({ kind: "line", tone: "info", text: `${format.format(new Date(clockNow()))} in New York.` })
      }
      case "history":
        return push({ kind: "history", lines: typed })
      case "clear":
        return setEntries([])
      case "ver":
        return push({ kind: "line", tone: "info", text: `RAF OS ${SHELL_VERSION} · review: evidence-v1 · ask: ask-replay-v1, ${ASK_RUNS} runs · (C) RAF 2026` })
      case "exit":
        return onExit()
    }
  }

  /** Run a line as if typed at `Command ===>`. */
  function enter(raw: string) {
    const text = raw.trim().slice(0, ASK_QUESTION_CHARACTERS)
    if (!text) return
    const typed = history[history.length - 1] === text ? history : [...history, text].slice(-50)
    setHistory(typed)
    push({ kind: "input", text })
    // A consent prompt waits for y or n. Anything else drops the question and runs as typed.
    const waiting = waitingConsent()
    if (waiting) {
      const reply = text.toLowerCase()
      if (/^(y|yes|send)$/.test(reply)) return approve(waiting)
      settle(waiting.id, "cancelled")
      if (/^(n|no|cancel)$/.test(reply)) return push({ kind: "line", tone: "dim", text: "Not sent." })
    }
    const parsed = parseLine(text)
    switch (parsed.kind) {
      case "empty":
        return
      case "review":
        if (parsed.text.toLowerCase() === "/menu") return push({ kind: "line", tone: "dim", text: "You're at the menu." })
        return onReview(parsed.text)
      case "question":
        return ask(parsed.text)
      case "command":
        return command(parsed.command, parsed.args, typed)
      case "unknown":
        if (/^(hi|hello|hey|yo|sup)$/i.test(parsed.word)) return push({ kind: "line", tone: "info", text: "Hello. Type help, or ask a question about Raf's work." })
        if (/^sudo$/i.test(parsed.word)) return push({ kind: "line", tone: "error", code: "RAF403E", text: "guest can't sudo." })
        return push({ kind: "line", tone: "error", code: "RAF404E", text: `Command not found: ${parsed.word}. Type help, or ask a question.` })
    }
  }

  function submit() {
    const text = line
    setLine("")
    historyIndex.current = -1
    enter(text)
  }

  function retrieve() {
    const step = stepHistory(history, historyIndex.current, "older")
    historyIndex.current = step.index
    setLine(step.text)
    inputRef.current?.focus()
  }

  function choose(name: ShellCommand) {
    enter(name)
    // Stay at the prompt for what prints here; review and REPLAY.EXE take focus themselves.
    if (name === "ask" || (finePointer() && (name === "work" || name === "papers" || name === "radio"))) inputRef.current?.focus()
  }

  function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault()
      const step = stepHistory(history, historyIndex.current, event.key === "ArrowUp" ? "older" : "newer")
      historyIndex.current = step.index
      setLine(step.text)
    } else if (event.key === "Tab" && !event.shiftKey) {
      const typed = line.trim()
      const matches = typed && !/\s/.test(typed) ? completeCommand(typed) : []
      if (!matches.length) return
      event.preventDefault()
      if (matches.length === 1) return setLine(matches[0] === "ask" ? "ask " : matches[0])
      const common = commonPrefix(matches)
      if (common.length > typed.length) setLine(common)
      else push({ kind: "line", tone: "dim", text: matches.join("   ") })
    } else if (event.key === "Escape") {
      // Esc cancels a question, then clears the line; on an empty line it closes the window.
      if (busy) {
        event.preventDefault()
        request.current?.abort()
      } else if (line) {
        event.preventDefault()
        setLine("")
        historyIndex.current = -1
      }
    }
  }

  function onShellKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "F1") {
      event.preventDefault()
      enter("help")
    } else if (event.key === "F3") {
      event.preventDefault()
      onExit()
    }
  }

  function render(entry: Entry) {
    switch (entry.kind) {
      case "input":
        return (
          <p className="raf-shell-echo" data-shell-echo>
            <span aria-hidden="true">===&gt; </span>
            <span className="sr-only">You entered: </span>
            {entry.text}
          </p>
        )
      case "line":
        return (
          <p className="raf-shell-line" data-tone={entry.tone}>
            {entry.code && <span className="raf-shell-code">{entry.code}</span>}
            {entry.text}
          </p>
        )
      case "help":
        return <Help available={available} />
      case "work":
        return <Work onOpen={onOpen} />
      case "papers":
        return <Papers onOpen={onOpen} />
      case "radio":
        return <Radio onTune={() => onOpen("radio")} live={onScreen} />
      case "history":
        return (
          <ol className="raf-shell-history" data-shell-history>
            {entry.lines.map((text, index) => (
              <li key={index}>
                <span className="raf-shell-num">{index + 1}</span>
                {text}
              </li>
            ))}
          </ol>
        )
      case "consent":
        return (
          <div className="raf-shell-consent" data-shell-consent>
            <p>
              <span className="raf-shell-code">RAF100I</span>
              ask sends your question to OpenAI or Google Gemini {RUNS_WORD} times, to see whether the answers agree. This site
              doesn&apos;t store it; a provider may keep it for abuse checks, up to 30 days at OpenAI or 55 at Google.
            </p>
            {entry.settled ? (
              <p className="raf-shell-dim">{entry.settled === "sent" ? "Sent." : "Not sent."}</p>
            ) : (
              <p className="raf-shell-choices">
                Send it?
                <button type="button" className="raf-shell-inline tap-target" onClick={() => { approve(entry); if (finePointer()) inputRef.current?.focus() }}>
                  Send it (y)
                </button>
                <button type="button" className="raf-shell-inline tap-target" onClick={() => { settle(entry.id, "cancelled"); push({ kind: "line", tone: "dim", text: "Not sent." }) }}>
                  Not now (n)
                </button>
              </p>
            )}
          </div>
        )
      case "running":
        return (
          <p className="raf-shell-running" data-shell-running>
            <span className="raf-shell-runs" aria-hidden="true">
              {Array.from({ length: ASK_RUNS }, (_, index) => <span key={index} />)}
            </span>
            Asking {RUNS_WORD} times…
            <button type="button" className="raf-shell-inline tap-target" onClick={() => request.current?.abort()}>Cancel</button>
          </p>
        )
      case "answer":
        return <Answer result={entry.result} onOpen={onOpen} />
    }
  }

  return (
    <section className="raf-shell" hidden={hidden} aria-label="RAF OS menu" onKeyDown={onShellKey} data-shell>
      <header className="raf-shell-bar">
        <span>RAF OS {SHELL_VERSION}</span>
        <span className="raf-shell-rule" aria-hidden="true" />
        <h2 ref={headingRef} tabIndex={-1}>
          <span className="raf-shell-wide">Primary </span>Option Menu
        </h2>
        <span className="raf-shell-rule" aria-hidden="true" />
        <span>Guest</span>
      </header>
      <div className="raf-shell-screen" ref={screen}>
        <p className="raf-shell-post">
          {POST.map((item, index) => booted > index && <span key={item}>{item}</span>)}
          {booted > POST.length && (
            <span data-ok={available !== false}>{available === false ? "ASK ×5 OFFLINE" : "ASK ×5 OK"}</span>
          )}
          {booted > POST.length + 1 && <span className="raf-shell-ready">READY</span>}
          <span className="raf-shell-copy">(C) RAF 2026</span>
        </p>
        <div className="raf-shell-panel">
          <ol className="raf-shell-menu" aria-label="Options">
            {MENU_COMMANDS.map((command) => (
              <li key={command.name}>
                <button
                  type="button"
                  className="raf-shell-option tap-target"
                  data-shell-option={command.name}
                  onClick={() => choose(command.name)}
                  data-offline={command.name === "ask" && available === false ? "true" : undefined}
                >
                  <span className="raf-shell-num">{command.option}</span>
                  <span className="raf-shell-name">{command.name.toUpperCase()}</span>
                  <span className="raf-shell-desc">{command.summary}</span>
                </button>
              </li>
            ))}
          </ol>
          <dl className="raf-shell-info" aria-label="Session">
            <div><dt>User ID . :</dt><dd>GUEST</dd></div>
            <div><dt>Time. . . :</dt><dd>{clock}</dd></div>
            <div><dt>Terminal. :</dt><dd>3278</dd></div>
            <div><dt>System ID :</dt><dd>RAFOS</dd></div>
            <div><dt>Release . :</dt><dd>{SHELL_VERSION}</dd></div>
          </dl>
        </div>
        <p className="raf-shell-hint">Type a number, a command or a question. help lists them all.</p>
        <div className="raf-shell-log" role="log" aria-live="polite" aria-label="Output">
          {entries.map((entry) => (
            <Fragment key={entry.id}>{render(entry)}</Fragment>
          ))}
        </div>
      </div>
      <form
        className="raf-shell-command"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label htmlFor="raf-shell-input">
          Command<span aria-hidden="true"> ===&gt;</span>
        </label>
        <input
          id="raf-shell-input"
          ref={inputRef}
          value={line}
          onChange={(event) => {
            setLine(event.target.value)
            historyIndex.current = -1
          }}
          onKeyDown={onInputKey}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="send"
          maxLength={ASK_QUESTION_CHARACTERS}
        />
        <button type="submit" className="raf-shell-enter tap-target" aria-label="Enter">
          <CornerDownLeft size={15} aria-hidden="true" />
        </button>
      </form>
      <div className="raf-shell-keys" role="group" aria-label="Function keys">
        <button type="button" className="tap-target" onClick={() => enter("help")}><kbd>F1</kbd>=Help</button>
        <button type="button" className="tap-target" onClick={onExit}><kbd>F3</kbd>=Exit</button>
        <button type="button" className="tap-target" onClick={retrieve} disabled={!history.length}><kbd>↑</kbd>=Retrieve</button>
        <span className="raf-shell-keys-hint">Tab=Complete  Esc=Clear</span>
      </div>
      <div className="raf-shell-oia" aria-hidden="true">
        <span className="raf-shell-oia-tag">RAF</span>
        <span data-busy={busy || undefined}>{busy ? `X SYSTEM · ASKING ×${ASK_RUNS}` : "READY"}</span>
        <span className="raf-shell-oia-pos">{String(line.length).padStart(3, "0")}/{ASK_QUESTION_CHARACTERS}</span>
      </div>
    </section>
  )
}
