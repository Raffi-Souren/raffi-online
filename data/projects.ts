/** Things Raf has built: the Lab's Projects room and RAF OS's `work` and `ask` read this list. */

/** Where a project lives elsewhere on the desktop, so its card can take you there. */
export type ProjectRoom = "replay" | "changelog" | "output-drift"

export interface Project {
  name: string
  description: string
  github: string
  demo?: string
  /** The project's own results site. */
  lab?: string
  madeWith: string
  year: string
  room?: { label: string; open: ProjectRoom }
}

export const PROJECTS: Project[] = [
  {
    name: "GHOST DECK",
    description:
      "A local-only two-deck DJ experiment: record every control move, then replay the set as an animated ghost mix.",
    github: "https://github.com/Raffi-Souren/ghost-deck",
    demo: "https://raffi-souren.github.io/ghost-deck/",
    madeWith: "Vite + React + Web Audio",
    year: "Aug 2026",
    room: { label: "Replay a set", open: "replay" },
  },
  {
    name: "raffi.computer",
    description: "This website. Windows XP vibes, retro games, iPod music player, and more.",
    github: "https://github.com/Raffi-Souren/raffi-online",
    demo: "https://raffi.computer",
    madeWith: "Next.js + TypeScript",
    year: "2025",
    room: { label: "What’s new", open: "changelog" },
  },
  {
    name: "LLM Output Drift Research",
    description:
      "Measuring temporal drift in LLM outputs for financial applications. Accepted to AI4F Workshop @ ACM ICAIF.",
    github: "https://github.com/ibm-client-engineering/output-drift-financial-llms",
    lab: "https://ibm-client-engineering.github.io/output-drift-financial-llms/",
    madeWith: "IBM Research",
    year: "2025",
    room: { label: "Walk the architecture", open: "output-drift" },
  },
  {
    name: "Is It Real?",
    description: "Multi-signal authenticity verification for images and text. Provenance-first architecture.",
    github: "https://github.com/Raffi-Souren/is-it-real",
    demo: "https://is-it-real.vercel.app",
    madeWith: "Claude Code",
    year: "2025",
  },
  {
    name: "Food Label Analyzer",
    description: "Analyze food labels for authenticity and extract ingredients using OCR and AI.",
    github: "https://github.com/Raffi-Souren/food_label_analyzer",
    madeWith: "Project Bob @ IBM TechXchange",
    year: "2025",
  },
  {
    name: "Capital Markets Agent Factory",
    description: "AI agents for institutional trading, compliance, and research workflows.",
    github: "https://github.com/Raffi-Souren/genai-capital-mkts",
    demo: "https://cap-mkts.vercel.app",
    madeWith: "v0.app",
    year: "2025",
  },
]
