/**
 * REPLAY.EXE: two runs that reach the same ending can still take different
 * paths. A run is the ordered steps it took and what it decided. These helpers
 * line two runs up step by step, find where they split, and count how many
 * runs agree on the decision and on the exact path, the two questions
 * DFAH-Bench keeps apart.
 */

export interface ReplayStep {
  /** What was done, the same id in every run that did it (a tool name, a mix move). */
  id: string
  label: string
  /** When, on the run's own clock, for display ("2:41"). */
  at?: string
  detail?: string
}

export interface ReplayRun {
  id: string
  label: string
  steps: readonly ReplayStep[]
  /** The ending: the agent's decision, or the track the mix lands on. */
  outcome: string
}

export type AlignedKind = "same" | "changed" | "only-a" | "only-b"

export interface AlignedRow {
  kind: AlignedKind
  a?: ReplayStep
  b?: ReplayStep
}

/**
 * Lines two paths up for reading side by side: steps both runs took, in the
 * same order, share a row; the rest sit opposite a gap, or opposite each
 * other when both runs did something different at that point.
 */
export function alignRuns(a: readonly ReplayStep[], b: readonly ReplayStep[]): AlignedRow[] {
  // Longest common subsequence of step ids.
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i].id === b[j].id ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }
  const rows: AlignedRow[] = []
  let i = 0
  let j = 0
  const onlyA: ReplayStep[] = []
  const onlyB: ReplayStep[] = []
  // Steps unique to each side between two shared steps pair up as "changed".
  const flush = () => {
    const paired = Math.min(onlyA.length, onlyB.length)
    for (let k = 0; k < paired; k++) rows.push({ kind: "changed", a: onlyA[k], b: onlyB[k] })
    for (let k = paired; k < onlyA.length; k++) rows.push({ kind: "only-a", a: onlyA[k] })
    for (let k = paired; k < onlyB.length; k++) rows.push({ kind: "only-b", b: onlyB[k] })
    onlyA.length = 0
    onlyB.length = 0
  }
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].id === b[j].id) {
      flush()
      rows.push({ kind: "same", a: a[i], b: b[j] })
      i++
      j++
    } else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1])) {
      onlyA.push(a[i++])
    } else {
      onlyB.push(b[j++])
    }
  }
  flush()
  return rows
}

/** The first row where two runs part ways, or -1 when they took the same path. */
export function splitAt(rows: readonly AlignedRow[]): number {
  return rows.findIndex((row) => row.kind !== "same")
}

export const samePath = (a: ReplayRun, b: ReplayRun) =>
  a.steps.length === b.steps.length && a.steps.every((step, index) => step.id === b.steps[index].id)

export interface Agreement {
  /** The most common decision, and how many runs reached it. */
  outcome: { value: string; runs: number }
  /** How many runs took the most common exact path. */
  path: { runs: number; model: ReplayRun }
  total: number
}

/** "5 of 5 runs agreed on HOLD; 3 of 5 took the same path." */
export function agreement(runs: readonly ReplayRun[]): Agreement {
  if (!runs.length) throw new Error("No runs to compare.")
  const outcomes = new Map<string, number>()
  for (const run of runs) outcomes.set(run.outcome, (outcomes.get(run.outcome) ?? 0) + 1)
  const [value, outcomeRuns] = Array.from(outcomes.entries()).sort((x, y) => y[1] - x[1])[0]
  let model = runs[0]
  let pathRuns = 0
  for (const run of runs) {
    const count = runs.filter((other) => samePath(run, other)).length
    if (count > pathRuns) {
      pathRuns = count
      model = run
    }
  }
  return { outcome: { value, runs: outcomeRuns }, path: { runs: pathRuns, model }, total: runs.length }
}

/** The first place two runs part, for "Where they split". Null when they never do. */
export function describeSplit(rows: readonly AlignedRow[]): { step: number; a: ReplayStep | null; b: ReplayStep | null; at?: string } | null {
  const index = splitAt(rows)
  if (index < 0) return null
  const row = rows[index]
  return { step: index + 1, a: row.a ?? null, b: row.b ?? null, at: row.a?.at ?? row.b?.at }
}
