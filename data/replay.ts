import type { ReplayRun, ReplayStep } from "../lib/replay"

/**
 * The replays on REPLAY.EXE. Both are made up to show the idea, and say so:
 * two takes of one blend on Ghost Deck, and five runs of one agent case in
 * the style of DFAH-Bench. Each pair reaches the same ending by different
 * moves. The real study and its replays are linked from the window.
 */
export interface Replay {
  id: "mix" | "agent"
  title: string
  source: string
  /** What's being replayed, in a line. */
  brief: string
  /** What the ending is called: "Lands on", "Decision". */
  endingLabel: string
  runs: readonly ReplayRun[]
  /** The run the others are compared against. */
  baseline: string
  /** The run shown opposite it first. */
  compare: string
  illustrative: true
  link: { label: string; url: string }
}

const move = (id: string, label: string, at: string, detail?: string): ReplayStep => ({ id, label, at, detail })

const TAKE_START = [
  move("play-1", "Record 1 playing on deck A", "0:00"),
  move("cue-2", "Cue record 2 on deck B", "1:48", "First kick, on headphones"),
  move("match", "Match the tempo", "2:05", "122 to 124 BPM"),
]
const TAKE_END = [
  move("echo-out", "Echo out record 2", "5:31"),
  move("land-3", "Land record 3", "5:46"),
]

export const MIX_TAKES: Replay = {
  id: "mix",
  title: "Mix replay",
  source: "Ghost Deck",
  brief: "Two takes of the same three-record blend.",
  endingLabel: "Lands on",
  baseline: "take-a",
  compare: "take-b",
  illustrative: true,
  link: { label: "Open Ghost Deck", url: "https://raffi-souren.github.io/ghost-deck/" },
  runs: [
    {
      id: "take-a",
      label: "Take A",
      outcome: "Record 3 at 5:46",
      steps: [
        ...TAKE_START,
        move("blend-16", "Blend in for 16 bars", "2:41", "Both records play together"),
        move("swap-lows", "Swap the lows", "3:12", "Bass out on A, in on B"),
        move("cue-3", "Cue record 3 on deck A", "4:20"),
        ...TAKE_END,
      ],
    },
    {
      id: "take-b",
      label: "Take B",
      outcome: "Record 3 at 5:46",
      steps: [
        ...TAKE_START,
        move("cut", "Cut on the one", "2:41", "Record 1 stops dead"),
        move("cue-3", "Cue record 3 on deck A", "4:20"),
        move("filter", "Low-pass into the break", "5:12", "Takes the top end off record 2"),
        ...TAKE_END,
      ],
    },
  ],
}

const call = (id: string, detail: string): ReplayStep => ({ id, label: `${id}()`, detail })
const CUSTOMER = call("get_customer", "Account in good standing since 2019")
const HISTORY = call("get_payee_history", "Payee added yesterday; no transfers yet")
const SANCTIONS = call("screen_sanctions", "No match")
const LIMITS = call("check_limits", "Over the $25,000 limit for a new payee")

export const AGENT_CASE: Replay = {
  id: "agent",
  title: "Agent replay",
  source: "DFAH-Bench",
  brief: "One case, run five times: a $48,000 wire to a payee added yesterday.",
  endingLabel: "Decision",
  baseline: "run-1",
  compare: "run-3",
  illustrative: true,
  link: { label: "See the real replays", url: "https://ibm-client-engineering.github.io/output-drift-financial-llms/explorer/" },
  runs: [
    { id: "run-1", label: "Run 1", outcome: "HOLD", steps: [CUSTOMER, HISTORY, SANCTIONS, LIMITS] },
    { id: "run-2", label: "Run 2", outcome: "HOLD", steps: [CUSTOMER, HISTORY, SANCTIONS, LIMITS] },
    { id: "run-3", label: "Run 3", outcome: "HOLD", steps: [CUSTOMER, LIMITS] },
    { id: "run-4", label: "Run 4", outcome: "HOLD", steps: [CUSTOMER, HISTORY, SANCTIONS, LIMITS] },
    { id: "run-5", label: "Run 5", outcome: "HOLD", steps: [CUSTOMER, SANCTIONS, HISTORY, LIMITS] },
  ],
}

export const REPLAYS: readonly Replay[] = [MIX_TAKES, AGENT_CASE]
