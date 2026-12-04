import type { AskResult } from "./raf-os-ask"

/**
 * The RAF OS shell: what a line typed at `Command ===>` means. Commands have
 * an ISPF-style option number, a name and a few aliases; a slash command goes
 * to the review program; a plain question is an `ask`.
 */

/** How many times `ask` runs a question, and the longest question it takes. The ask contract reads these too. */
export const ASK_RUNS = 5
export const ASK_QUESTION_CHARACTERS = 280

export type ShellCommand =
  | "review"
  | "ask"
  | "work"
  | "papers"
  | "replay"
  | "radio"
  | "help"
  | "whoami"
  | "date"
  | "history"
  | "clear"
  | "ver"
  | "exit"

export interface ShellCommandInfo {
  name: ShellCommand
  /** The number on the option menu. */
  option?: string
  usage: string
  summary: string
  aliases: readonly string[]
}

export const SHELL_COMMANDS: readonly ShellCommandInfo[] = [
  { name: "review", option: "1", usage: "review", summary: "Venture review: paste a pitch, find the next thing to test", aliases: ["pitch"] },
  { name: "ask", option: "2", usage: "ask <question>", summary: "Ask about Raf's work. Every answer runs five times", aliases: [] },
  { name: "work", option: "3", usage: "work", summary: "What Raf has built", aliases: ["projects", "ls"] },
  { name: "papers", option: "4", usage: "papers", summary: "Research papers", aliases: ["research"] },
  { name: "replay", option: "5", usage: "replay", summary: "Same ending, different path: REPLAY.EXE", aliases: [] },
  { name: "radio", option: "6", usage: "radio", summary: "What's on RAF RADIO", aliases: [] },
  { name: "help", usage: "help", summary: "These commands", aliases: ["?", "h", "man"] },
  { name: "whoami", usage: "whoami", summary: "Who's at the terminal", aliases: [] },
  { name: "date", usage: "date", summary: "The time in New York", aliases: ["time"] },
  { name: "history", usage: "history", summary: "What you've typed", aliases: [] },
  { name: "clear", usage: "clear", summary: "Clear the screen", aliases: ["cls"] },
  { name: "ver", usage: "ver", summary: "RAF OS version", aliases: ["version", "uname"] },
  { name: "exit", usage: "exit", summary: "Close RAF OS", aliases: ["quit", "logout", "x"] },
]

export const MENU_COMMANDS = SHELL_COMMANDS.filter((command) => command.option)

const lookup = new Map<string, ShellCommand>()
for (const command of SHELL_COMMANDS) {
  lookup.set(command.name, command.name)
  if (command.option) lookup.set(command.option, command.name)
  for (const alias of command.aliases) lookup.set(alias, command.name)
}

export type ParsedLine =
  | { kind: "empty" }
  | { kind: "command"; command: ShellCommand; args: string }
  /** A review command such as /analyze, run inside the review program. */
  | { kind: "review"; text: string }
  /** Typed like a question, so it's asked. */
  | { kind: "question"; text: string }
  | { kind: "unknown"; word: string }

const QUESTION_START = /^(what|who|whom|whose|which|where|when|why|how|is|are|was|were|do|does|did|can|could|has|have|tell|explain|describe)\b/i

export function parseLine(line: string): ParsedLine {
  const text = line.trim()
  if (!text) return { kind: "empty" }
  if (text.startsWith("/")) return { kind: "review", text }
  const [first, ...rest] = text.split(/\s+/)
  const word = first.toLowerCase()
  const command = lookup.get(word) ?? lookup.get(word.replace(/[?!.,:;]+$/, ""))
  // "?" alone is help; a question that happens to start with a command word is still a question.
  if (command && !(rest.length && text.endsWith("?") && command !== "ask")) {
    return { kind: "command", command, args: rest.join(" ") }
  }
  if (text.length >= 4 && (text.endsWith("?") || QUESTION_START.test(text))) return { kind: "question", text }
  return { kind: "unknown", word: first.slice(0, 24) }
}

/** Commands that start with what's been typed, for Tab. */
export function completeCommand(prefix: string): string[] {
  const typed = prefix.trim().toLowerCase()
  if (!typed || /\s/.test(typed)) return []
  return SHELL_COMMANDS.map((command) => command.name).filter((name) => name.startsWith(typed))
}

/** Up and Down through what's been typed, newest first, like a shell. */
export function stepHistory(history: readonly string[], index: number, direction: "older" | "newer") {
  if (!history.length) return { index: -1, text: "" }
  const next = direction === "older" ? Math.min(history.length - 1, index + 1) : Math.max(-1, index - 1)
  return { index: next, text: next < 0 ? "" : history[history.length - 1 - next] }
}

function joinList(items: readonly string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
}

function runsLabel(runs: readonly number[]) {
  return runs.length === 1 ? `Run ${runs[0]}` : `Runs ${joinList(runs.map(String))}`
}

/** What the runs outside the largest group did differently, a line each, then the runs that failed. */
export function replayNotes({ replay, cited }: Pick<AskResult, "replay" | "cited">): string[] {
  const [main, ...others] = replay.groups
  if (!main) return []
  const name = (id: string) => cited?.[id] ?? id
  const notes = others.map((group) => {
    const who = runsLabel(group.runs)
    if (!group.answerable) return `${who} found it unanswerable.`
    if (!main.answerable) return `${who} answered from ${joinList(group.facts.map(name))}.`
    const added = group.facts.filter((id) => !main.facts.includes(id)).map(name)
    const dropped = main.facts.filter((id) => !group.facts.includes(id)).map(name)
    if (added.length && dropped.length) return `${who} cited ${joinList(added)} instead of ${joinList(dropped)}.`
    if (added.length) return `${who} also cited ${joinList(added)}.`
    return `${who} left out ${joinList(dropped)}.`
  })
  const voted = new Set(replay.groups.flatMap((group) => group.runs))
  const failed = Array.from({ length: replay.total }, (_, index) => index + 1).filter((run) => !voted.has(run))
  if (failed.length) notes.push(`${runsLabel(failed)} failed and didn't vote.`)
  return notes
}
