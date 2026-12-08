/**
 * Talks: slide decks that run in the browser, newest first. Each deck is one
 * self-contained page at public/talks/<slug>/index.html, served at
 * /talks/<slug> (see the rewrites in next.config.mjs), and /talks lists them
 * all (public/talks/index.html). NOTES shows them under Talks, and RAF OS can
 * answer questions about them.
 *
 * The copy here is public: no hosts, clients or other private details. Say
 * those out loud in the room instead.
 */

export interface Talk {
  /** The deck's folder under public/talks/, and its URL. */
  slug: string
  title: string
  /** When it was given, as the talks page shows it, e.g. "Dec 2026". */
  when: string
  /** "Guest session", "Keynote"… */
  kind: string
  summary: string
  /** Slides and running time. */
  length: string
}

export const TALKS: readonly Talk[] = [
  {
    slug: "agent-drift",
    title: "Same Decision, Different Path",
    when: "Dec 2026",
    kind: "Guest session",
    summary:
      "Agent reliability and drift monitoring in finance: output drift, path drift, capture loss, consistency versus accuracy, and whether authority still holds after a retry, a model change or a fresh approval.",
    length: "25 slides · about 35 minutes plus discussion",
  },
]

export const TALKS_URL = "/talks"
export const talkUrl = (talk: Talk) => `${TALKS_URL}/${talk.slug}`
/** Starts the deck at slide one in presentation mode. */
export const talkPlayUrl = (talk: Talk) => `${talkUrl(talk)}?play=1&p=1`
