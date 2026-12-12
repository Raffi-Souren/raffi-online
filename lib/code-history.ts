/**
 * The art of code: one small job, adding up 1 to 10, written five ways, from
 * assembler to agents. Each era is a machine that comes apart into layers
 * (bottom to top), and a screen in that era's look. Pure data and a tiny
 * highlighter, shared by the 3D scene and the page.
 */

export type CodeEraId = "assembler" | "code" | "completion" | "ide" | "agents"

export interface CodeEraLayer {
  label: string
  description: string
}

export interface CodeEra {
  id: CodeEraId
  label: string
  years: string
  tagline: string
  story: string
  /** Bottom to top: the order the machine comes apart in. */
  layers: readonly CodeEraLayer[]
  /** The same small job in this era's look. */
  screen: {
    title: string
    lines: readonly string[]
    status: string
    /** The completion list, for the era that invented it. The last entry is the one picked. */
    popup?: readonly string[]
  }
}

export const CODE_ERAS: readonly CodeEra[] = [
  {
    id: "assembler",
    label: "Assembler",
    years: "1940s–60s",
    tagline: "Speak the machine’s language.",
    story: "Every line is one step for the processor: move this, add that, loop back. An assembler turns the short words into the numbers the machine runs. You keep the whole computer in your head.",
    layers: [
      { label: "Cabinet", description: "Racks of logic and tape drives. A room-sized machine doing one thing at a time." },
      { label: "Core memory", description: "Tiny magnetic rings on a grid of wires. Each ring holds one bit, even with the power off." },
      { label: "Front panel", description: "Switches to load a program by hand, lamps to read the registers. The lamps here read 110111: 55." },
      { label: "Punch cards", description: "One line of the program per card. Drop the deck and you sort it again by hand." },
      { label: "The listing", description: "The program as written: a label for the loop, one mnemonic per line." },
    ],
    screen: {
      title: "SUM.MAC",
      lines: [
        "; ADD 1 TO 10. TOTAL IN R1.",
        "        MOV   #10., R2",
        "        CLR   R1",
        "LOOP:   ADD   R2, R1",
        "        SOB   R2, LOOP",
        "        HALT",
      ],
      status: "R1 = 000067 OCTAL = 55.",
    },
  },
  {
    id: "code",
    label: "Code",
    years: "1950s–80s",
    tagline: "Write it for people. The compiler talks to the machine.",
    story: "FORTRAN, then C, let you write a loop as a loop. A compiler turns your words into machine code, so the same program runs on machines you’ll never see.",
    layers: [
      { label: "Minicomputer", description: "The machine down the hall, shared by everyone on a terminal." },
      { label: "Compiler", description: "Reads your words and writes the machine code. Mistakes come back as line numbers." },
      { label: "Keyboard", description: "Every keystroke goes down the wire to the machine." },
      { label: "Terminal", description: "Eighty columns, twenty-four lines, no mouse." },
      { label: "The screen", description: "Amber text: write the file, compile it, run it." },
    ],
    screen: {
      title: "tty1",
      lines: [
        "$ cat sum.c",
        "#include <stdio.h>",
        "main()",
        "{",
        "    int i, total = 0;",
        "    for (i = 1; i <= 10; i++)",
        "        total += i;",
        "    printf(\"%d\\n\", total);",
        "}",
        "$ cc sum.c && ./a.out",
        "55",
      ],
      status: "$ _",
    },
  },
  {
    id: "completion",
    label: "Code completion",
    years: "1990s",
    tagline: "The editor starts finishing your sentences.",
    story: "The editor reads your code as you type and keeps an index of every name in it. Type a dot and it lists what can come next, so you stop looking things up in the manual.",
    layers: [
      { label: "Tower", description: "A beige PC under the desk, finally fast enough to read code while you type it." },
      { label: "Symbol index", description: "Every class, method and variable, filed as you go." },
      { label: "Keyboard and mouse", description: "Point, click, type less." },
      { label: "Monitor", description: "A window with menus, colors for keywords and a blinking cursor." },
      { label: "Suggestions", description: "The list that pops up after the dot. Arrow down, press Enter." },
    ],
    screen: {
      title: "Sum.java",
      lines: [
        "public class Sum {",
        "  public static void main(String[] args) {",
        "    int total = 0;",
        "    for (int i = 1; i <= 10; i++) total += i;",
        "    System.out.pr|",
        "  }",
        "}",
      ],
      status: "Ln 5, Col 18",
      popup: ["print(int)", "println()", "println(int)"],
    },
  },
  {
    id: "ide",
    label: "IDEs",
    years: "2000s–10s",
    tagline: "One window for the whole job.",
    story: "Edit, build, debug, test and commit without leaving the window. Pause on a line and watch total reach 55. Rename a function and every call follows.",
    layers: [
      { label: "Laptop", description: "The whole studio fits in a bag." },
      { label: "Version control", description: "Every change is a commit you can compare or roll back." },
      { label: "Editor", description: "Colors, errors underlined as you type, refactoring at a keystroke." },
      { label: "Files and debugger", description: "The project on the left, live variables on the right." },
      { label: "Tests", description: "Green checks after every change." },
    ],
    screen: {
      title: "sum.ts",
      lines: [
        "export function sum(n: number) {",
        "  let total = 0",
        "  for (let i = 1; i <= n; i++) total += i",
        "  return total",
        "}",
      ],
      status: "total = 55 · ✓ 3 tests passed · main",
    },
  },
  {
    id: "agents",
    label: "Agentic engineering",
    years: "2020s",
    tagline: "Say what you want. Agents do the steps.",
    story: "First AI finished your lines, then whole functions. Now you describe the change, and agents plan it, edit the files, run the tests and open a pull request. The craft is deciding what to build and checking the work.",
    layers: [
      { label: "Desk", description: "Your laptop, now mostly for reading and reviewing." },
      { label: "Repository", description: "The code, its history, and the pull request waiting on you." },
      { label: "Checks", description: "Tests and reviews run before anything merges." },
      { label: "Agents", description: "A planner and workers, each in its own sandbox, working in parallel." },
      { label: "Your ask", description: "One sentence: what should change, and why." },
    ],
    screen: {
      title: "agent session",
      lines: [
        "› sum() should reject negative n. Add tests.",
        "  plan  read sum.ts · guard n < 0 · 2 tests",
        "  edit  src/sum.ts       +3",
        "  edit  src/sum.test.ts  +11",
        "  run   npm test  ✓ 5 passed",
        "  pr    Reject negative n in sum()",
      ],
      status: "3 agents · ready for your review",
    },
  },
]

export function getCodeEra(id: string): CodeEra {
  return CODE_ERAS.find((era) => era.id === id) ?? CODE_ERAS[0]
}

export type Tone = "text" | "dim" | "key" | "num" | "str" | "ok" | "accent"
export interface Token { text: string; tone: Tone }

/** Each era's screen: its background, its ink for every tone, and the phosphor glow where there was one. */
export const SCREEN_LOOKS: Record<CodeEraId, { background: string; glow?: string; tones: Record<Tone, string> }> = {
  assembler: { background: "#03140a", glow: "#46f08a", tones: { text: "#46f08a", dim: "#1f9a52", key: "#b6ffd2", num: "#e6ff9d", str: "#46f08a", ok: "#46f08a", accent: "#ffffff" } },
  code: { background: "#140c02", glow: "#ffb23e", tones: { text: "#ffb23e", dim: "#9a6414", key: "#ffd894", num: "#fff1c9", str: "#ffe2a8", ok: "#ffb23e", accent: "#ffffff" } },
  completion: { background: "#ffffff", tones: { text: "#111111", dim: "#6b6b6b", key: "#0000c8", num: "#8a1f1f", str: "#1f7a1f", ok: "#1f7a1f", accent: "#000000" } },
  ide: { background: "#1f2228", tones: { text: "#d5d9e0", dim: "#7d8591", key: "#e3a06b", num: "#7cb7ff", str: "#9ad08a", ok: "#7fd36b", accent: "#c3a6ff" } },
  agents: { background: "#0f1318", tones: { text: "#e6edf3", dim: "#8b949e", key: "#7aa2ff", num: "#e6edf3", str: "#e6edf3", ok: "#56d364", accent: "#ffffff" } },
}

// Just enough highlighting to read like each era's screen.
const RULES: Record<CodeEraId, ReadonlyArray<readonly [RegExp, Tone]>> = {
  assembler: [[/^;.*/, "dim"], [/^[A-Z]+:/, "accent"], [/^#\d+\.?/, "num"], [/^(MOV|CLR|ADD|SOB|HALT)\b/, "key"]],
  code: [[/^\$/, "accent"], [/^#include\b/, "key"], [/^<[^>]+>/, "str"], [/^"[^"]*"/, "str"], [/^(int|for)\b/, "key"], [/^\d+/, "num"]],
  completion: [[/^"[^"]*"/, "str"], [/^(public|class|static|void|int|for)\b/, "key"], [/^\d+/, "num"], [/^\|/, "accent"]],
  ide: [[/^(export|function|let|for|return)\b/, "key"], [/^(number)\b/, "accent"], [/^\d+/, "num"]],
  agents: [[/^›.*/, "accent"], [/^(plan|edit|run|pr)\b/, "key"], [/^✓ \d+ passed/, "ok"], [/^\+\d+/, "ok"]],
}

const plainToken = new RegExp("^\\w+|^\\s+|^.", "u")

/** A line split into colored runs for one era's screen. */
export function tokens(era: CodeEraId, line: string): Token[] {
  const out: Token[] = []
  const push = (text: string, tone: Tone) => {
    const last = out[out.length - 1]
    if (last && last.tone === tone) last.text += text
    else out.push({ text, tone })
  }
  let rest = line
  while (rest) {
    const rule = RULES[era].find(([pattern]) => pattern.test(rest))
    const text = rule ? rest.match(rule[0])![0] : rest.match(plainToken)![0]
    push(text, rule ? rule[1] : "text")
    rest = rest.slice(text.length)
  }
  return out
}

/** A layer's tag on the stage: where its pin points, in CSS pixels, and the tag's size. */
export interface TagSpot {
  x: number
  y: number
  width: number
  height: number
  visible: boolean
}

/** How far a tag rises on a longer pin, and slides sideways along it. */
export interface TagPlacement {
  lift: number
  shift: number
  hidden?: boolean
}

export const TAG_PIN = 12
const TAG_GAP = 4

/** Fit the history stage in camera space. The camera's zoom stays a separate
 * user control, so a resize or a change in separation never resets it. */
export function historyFrame(
  bounds: { min: { x: number; y: number }; max: { x: number; y: number } },
  width: number, height: number, separation: number,
) {
  const { min, max } = bounds
  const margin = Math.min(24, 0.065 * Math.min(width, height))
  // Make room for two rows of tags gradually, before they appear.
  const header = Math.min(TAG_PIN + 36, height * 0.23) * Math.min(1, separation / 0.45)
  const units = Math.max(
    (max.x - min.x) / (width - 2 * margin),
    (max.y - min.y) / (height - 2 * margin - header),
  )
  const x = (min.x + max.x) / 2
  const y = (min.y + max.y + header * units) / 2
  return {
    left: x - width * units / 2, right: x + width * units / 2,
    top: y + height * units / 2, bottom: y - height * units / 2,
  }
}

/**
 * Keeps the pulled-apart layers' tags from covering each other. Each tag first
 * tries its own spot, then slides along its pin, then rises on a longer pin.
 * Tags earlier in `order` keep the better spots.
 */
export function placeTags(tags: readonly TagSpot[], bounds: { width: number; height: number }, order: readonly number[]): TagPlacement[] {
  const out: TagPlacement[] = tags.map(() => ({ lift: 0, shift: 0 }))
  const taken: Array<{ left: number; right: number; top: number; bottom: number }> = []
  // Five tags, with the preferred placement tried first. Back up when a
  // centered tag would leave a neighbor no room near the top or a side.
  function place(position: number, allowHiding: boolean): boolean {
    if (position === order.length) return true
    const index = order[position]
    const tag = tags[index]
    if (!tag?.visible || !tag.width) return place(position + 1, allowHiding)
    const reach = Math.max(0, tag.width / 2 - 6)
    const leftmost = Math.max(-reach, TAG_GAP - tag.x + tag.width / 2)
    const rightmost = Math.min(reach, bounds.width - TAG_GAP - tag.x - tag.width / 2)
    const preferred = Math.max(leftmost, Math.min(rightmost, 0))
    const shifts = leftmost <= rightmost ? Array.from(new Set([preferred, leftmost, rightmost])) : []
    const lifts = taken.map(({ top }) => Math.ceil(tag.y - TAG_PIN - top + TAG_GAP)).filter((lift) => lift > 0)
    for (const lift of [0, ...lifts.sort((a, b) => a - b)]) {
      const bottom = tag.y - TAG_PIN - lift
      const top = bottom - tag.height
      if (top < TAG_GAP) break
      for (const shift of shifts) {
        const left = tag.x - tag.width / 2 + shift
        const right = left + tag.width
        if (taken.some((other) => right + TAG_GAP > other.left && left < other.right + TAG_GAP && bottom + TAG_GAP > other.top && top < other.bottom + TAG_GAP)) continue
        out[index] = { lift, shift }
        taken.push({ left, right, top, bottom })
        if (place(position + 1, allowHiding)) return true
        taken.pop()
      }
    }
    if (!allowHiding) return false
    out[index] = { lift: 0, shift: 0, hidden: true }
    return place(position + 1, true)
  }
  // A manual zoom can leave too little room. Keep the selected tag first
  // and let the keyboard-accessible list carry the remaining labels.
  if (!place(0, false)) place(0, true)
  return out
}
