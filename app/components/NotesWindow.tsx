"use client"

import { useEffect, useState } from "react"
import { SUBSTACK_ARTICLES } from "@/lib/substack"
import { RESEARCH_PAPERS } from "@/data/research-papers"
import { TALKS, TALKS_URL, talkPlayUrl, talkUrl } from "@/data/talks"
import LectureShelf, { type VisitLesson } from "./LectureShelf"
import WindowShell from "../../components/ui/WindowShell"

interface Article {
  version: string
  title: string
  url: string
  platform?: "linkedin" | "substack"
}

interface Event {
  title: string
  date: string
  location: string
  description: string
  url?: string
  /** Link text for upcoming events; defaults to the Luma RSVP. */
  linkLabel?: string
  status: "upcoming" | "previous"
  type: "speaking" | "keynote" | "panel" | "dj" | "other" | "events" | "poster"
}

interface PressItem {
  title: string
  publication: string
  description: string
  url: string
}

interface Podcast {
  title: string
  show: string
  description: string
  apple: string
  spotify: string
  youtube: string
}

const ARTICLES: Article[] = [
  {
    version: "v12",
    title: "Real or AI? Why Enterprise Needs Provenance-First Verification",
    url: "https://www.linkedin.com/pulse/real-ai-why-enterprise-needs-provenance-first-raffi-khatchadourian-v5rhe/",
    platform: "linkedin",
  },
  {
    version: "v11",
    title: "Singapore, Sovereign AI, and Shipping",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-v11-singapore-khatchadourian-10hae/",
    platform: "linkedin",
  },
  {
    version: "v10",
    title: "When 27B Beats 400B: The Specialization Inflection (and Where Frontier Still Wins)",
    url: "https://www.linkedin.com/pulse/when-27b-beats-400b-specialization-inflection-where-khatchadourian-wicee/",
    platform: "linkedin",
  },
  {
    version: "v9",
    title: "Deterministic AI & System Design: Why 'Same Input, Same Output' Wins in 2025",
    url: "https://www.linkedin.com/pulse/deterministic-ai-system-design-why-same-input-output-khatchadourian-gjtge?trackingId=5qB7ijaFT%2F%2BxvZ5nY5ihCw%3D%3D&lipi=urn%3Ali%3Apage%3Ad_flagship3_detail_base%3BwGOJNykqTpaunCewTRczMA%3D%3D",
    platform: "linkedin",
  },
  {
    version: "v8",
    title: "When Bigger Stops Being Better",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-v8-when-bigger-khatchadourian-gbjee",
    platform: "linkedin",
  },
  {
    version: "v7",
    title: "AI Infrastructure at an Open Source Inflection Point",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-v7-ai-open-khatchadourian-zzsqe",
    platform: "linkedin",
  },
  {
    version: "v6",
    title: "Small Language Models and the Service Layer Reality",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-v6-small-layer-khatchadourian-zmdce",
    platform: "linkedin",
  },
  {
    version: "v5",
    title: "Stress-Testing Blockchain and AI at Global Scale",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-v5-blockchain-khatchadourian-hwske",
    platform: "linkedin",
  },
  {
    version: "v4",
    title: "Shipping Real Value in the AI Champagne Era",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-v4-shipping-khatchadourian-nqmae",
    platform: "linkedin",
  },
  {
    version: "v3",
    title: "Research, but make it deep",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-v3-research-khatchadourian-nqmae",
    platform: "linkedin",
  },
  {
    version: "v2",
    title: "Are Today's AI Agents Actually Agentic?",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-todays-ai-raffi-khatchadourian-zp0ke",
    platform: "linkedin",
  },
  {
    version: "v1",
    title: "AI Agents in Finance and Crypto",
    url: "https://www.linkedin.com/pulse/from-consumer-buzz-enterprise-adoption-ai-agents-raffi-khatchadourian-ulpfe",
    platform: "linkedin",
  },
]

const EVENTS: Event[] = [
  {
    title: "SLM-Agents Workshop @ NeurIPS 2026",
    date: "Dec 13, 2026",
    location: "Paris",
    description:
      "Presenting my poster, When Replay Agreement Misleads: Capture Loss and Cancellation in Local Agents",
    url: "https://slmw2026.github.io/",
    linkLabel: "Workshop site",
    status: "upcoming",
    type: "poster",
  },
  {
    title: "AI4F @ ACM ICAIF",
    date: "Nov 15, 2025",
    location: "Singapore",
    description:
      "LLM Output Drift: Cross-Provider Validation & Mitigation for Financial Workflows - Keynote presentation on AI research for finance",
    url: "https://player.vimeo.com/video/1137311394?h=f943914abd",
    status: "previous",
    type: "keynote",
  },
  {
    title: "Building Gen AI for Capital Markets",
    date: "2025-08-21 at 18:00",
    location: "NYC",
    description: "Deep dive into implementing generative AI solutions for capital markets",
    url: "https://lu.ma/chks6i58",
    status: "previous",
    type: "speaking",
  },
  {
    title: "AI Summit @ Javits Center",
    date: "Dec 2024",
    location: "Javits Center, NYC",
    description:
      "Hyper automation in banking and finance - keynote presentation on the future of AI in financial services",
    url: "https://vimeo.com/1041803978/881d636822",
    status: "previous",
    type: "keynote",
  },
  {
    title: "AI in Finance @ a16z Tech Week NYC",
    date: "May 2025",
    location: "a16z NYC",
    description: "Reliable GenAI in Quant Finance - panel discussion on implementing AI in quantitative finance",
    url: "https://www.linkedin.com/posts/raffi-khatchadourian_genai-finance-modelcompression-activity-7336880144894083072-vH4C",
    status: "previous",
    type: "panel",
  },
  {
    title: "BoweryLand DJ Set",
    date: "Summer 2024",
    location: "NYC",
    description: "DJ performance at BoweryLand event",
    url: "https://x.com/DeadliestKhatch/status/1827123754347925770",
    status: "previous",
    type: "dj",
  },
  {
    title: "BADCOMPANY F/W 21-22 CAPSULE",
    date: "2022",
    location: "NYC",
    description: "Recap video from pop up",
    url: "https://vimeo.com/647500740",
    status: "previous",
    type: "other",
  },
  {
    title: "BADCO WORLD",
    date: "2017-2024",
    location: "NYC",
    description:
      "Events from 2017-2024 (highlights incl Ice Spice NYFW '23, Lil Keed NYFW '22, Drip or Drown pool party series on Arlo Wburg Hotel rooftop)",
    url: "https://www.notgoodcompany.com/",
    status: "previous",
    type: "events",
  },
]

const PRESS: PressItem[] = [
  {
    title: "20-Year-Old Entrepreneur Is Using Data to Retune the Music Industry",
    publication: "General Assembly",
    description: "Interview on indify startup",
    url: "https://generalassemb.ly/blog/20-year-old-entrepreneur-is-using-data-to-retune-the-music-industry/",
  },
]

const PODCASTS: Podcast[] = [
  {
    title: "AI Deployments: A Practical Guide",
    show: "Making Data Simple (IBM)",
    description:
      "Shipping enterprise AI in the real world — replayability, infrastructure, guardrails, and what actually breaks between demo and production.",
    apple: "https://podcasts.apple.com/us/podcast/making-data-simple/id605818735",
    spotify: "https://open.spotify.com/episode/5OxZkTGk7J6rrPswpmQfiy",
    youtube: "https://www.youtube.com/watch?v=-oWAk7dMf9w",
  },
]

interface NotesWindowProps {
  isOpen: boolean
  onClose: () => void
  initialTab?: NotesTab
  tabRequest?: number
  onOpenLabResearch?: () => void
  onVisit: VisitLesson
}

export type NotesTab = "articles" | "research" | "talks" | "lectures"
const NOTES_TABS: readonly NotesTab[] = ["articles", "research", "talks", "lectures"]
const MY_TABS: readonly { tab: NotesTab; label: string }[] = [
  { tab: "articles", label: "📝 Articles" },
  { tab: "research", label: "🎓 Papers" },
  { tab: "talks", label: "🎤 Talks" },
]
const shelfLabel = { fontSize: 12, fontWeight: 700, color: "#4b5563", padding: "0 0.25rem 4px" }
// Events and Podcasts were tabs of their own before they joined Talks.
const OLD_TABS: Record<string, NotesTab> = { events: "talks", podcasts: "talks" }

// Old routes (/events, /writing) land here with ?tab= so the right list opens first.
function notesTabFromLocation(): NotesTab {
  if (typeof window === "undefined") return "articles"
  const tab = new URLSearchParams(window.location.search).get("tab")
  return NOTES_TABS.find((name) => name === tab) ?? (tab ? OLD_TABS[tab] : undefined) ?? "articles"
}

export default function NotesWindow({ isOpen, onClose, initialTab, tabRequest, onOpenLabResearch, onVisit }: NotesWindowProps) {
  const [activeTab, setActiveTab] = useState<NotesTab>(() => initialTab ?? notesTabFromLocation())
  // A new request from a Lab doorway picks its tab in the same render, so the
  // window never shows the previous tab first.
  const [handledRequest, setHandledRequest] = useState({ initialTab, tabRequest })
  if (handledRequest.initialTab !== initialTab || handledRequest.tabRequest !== tabRequest) {
    setHandledRequest({ initialTab, tabRequest })
    if (initialTab) setActiveTab(initialTab)
  }

  const [substack, setSubstack] = useState(SUBSTACK_ARTICLES)
  useEffect(() => {
    if (!isOpen || activeTab !== "articles") return
    const controller = new AbortController()
    async function loadArticles() {
      try {
        const response = await fetch("/api/notes/substack", { signal: controller.signal })
        if (!response.ok) return
        const { articles, fetchedAt } = await response.json()
        if (!controller.signal.aborted && fetchedAt && Array.isArray(articles) && articles.length) setSubstack(articles)
      } catch {
        // Keep the current list on a network failure or if Notes has closed.
      }
    }
    void loadArticles()
    return () => controller.abort()
  }, [isOpen, activeTab])

  if (!isOpen) return null

  const upcomingEvents = EVENTS.filter((event) => event.status === "upcoming")
  const previousEvents = EVENTS.filter((event) => event.status === "previous")

  const getEventTypeLabel = (type: string) => {
    switch (type) {
      case "keynote":
        return "KEYNOTE"
      case "panel":
        return "PANEL"
      case "dj":
        return "DJ SET"
      case "speaking":
        return "SPEAKING"
      case "events":
        return "EVENTS"
      case "poster":
        return "POSTER"
      default:
        return "EVENT"
    }
  }

  const getEventStatusLabel = (status: string) => {
    return status === "upcoming" ? "UPCOMING" : "COMPLETED"
  }

  const tabButtonStyle = (isActive: boolean) => ({
    minHeight: 44,
    padding: "0.5rem 0.75rem",
    fontSize: "0.875rem",
    fontWeight: "500",
    borderBottom: isActive ? "2px solid #245edb" : "2px solid transparent",
    color: isActive ? "#245edb" : "#6b7280",
    backgroundColor: isActive ? "#eff6ff" : "transparent",
    transition: "all 0.2s",
    cursor: "pointer",
    borderTop: "none",
    borderLeft: "none",
    borderRight: "none",
  })

  const cardStyle = {
    backgroundColor: "white",
    border: "1px solid #b9c7d9",
    borderRadius: 6,
    padding: "1rem",
  }

  return (
    <WindowShell title="NOTES" onClose={onClose}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "1.5rem",
          backgroundColor: "#ffffff",
          color: "#111827",
        }}
        className="text-black"
      >
        {/* Header */}
        {activeTab !== "lectures" && <div style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#111827", marginBottom: "0.5rem" }}>
            MY ARTICLES, RESEARCH & TALKS
          </h1>
          <p style={{ color: "#6b7280", fontSize: "0.875rem" }}>
            Collection of writings, research, and speaking engagements
          </p>
        </div>}

        {/* Tab Buttons */}
        <div className="notes-tabs">
          <div role="group" aria-labelledby="notes-mine" className="notes-shelf">
            <h2 id="notes-mine" style={shelfLabel}>By RAF</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4 }}>
              {MY_TABS.map(({ tab, label }) => (
                <button
                  key={tab}
                  aria-pressed={activeTab === tab}
                  className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  onClick={() => setActiveTab(tab)}
                  style={tabButtonStyle(activeTab === tab)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {/* Night School is a shelf of other people's work, so it never sits in the row above. */}
          <div role="group" aria-labelledby="notes-others" className="notes-shelf notes-others">
            <h2 id="notes-others" style={{ ...shelfLabel, color: "#7a5a00" }}>By others, curated by RAF</h2>
            <button
              aria-pressed={activeTab === "lectures"}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              onClick={() => setActiveTab("lectures")}
              style={{ ...tabButtonStyle(activeTab === "lectures"), width: "100%", color: "#10285a", backgroundColor: activeTab === "lectures" ? "#ffda59" : "#fff4c9", borderBottom: "2px solid " + (activeTab === "lectures" ? "#10285a" : "transparent") }}
            >
              🎧 Night School
            </button>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === "lectures" && <LectureShelf key={tabRequest} onVisit={onVisit} />}
        {activeTab !== "lectures" &&
        <div style={{ display: "flex", flexDirection: "column", gap: "2rem", backgroundColor: "#f9fafb", borderRadius: 6, padding: "clamp(0.75rem, 3vw, 1.5rem)" }}>
          {activeTab === "articles" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              {/* Substack Section */}
              <div>
                <div
                  style={{
                    fontSize: "1.125rem",
                    fontWeight: "600",
                    color: "#FF6719",
                    marginBottom: "1rem",
                    borderBottom: "2px solid #FF6719",
                    paddingBottom: "0.25rem",
                    display: "inline-block",
                  }}
                >
                  🧡 Substack
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {substack.map((article, index) => (
                    <a
                      key={article.url}
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="notes-article-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                      style={{ ...cardStyle, textDecoration: "none" }}
                    >
                      <span
                        className="notes-article-version"
                        style={{ fontSize: "0.875rem", fontWeight: "bold", color: "#b5440a", backgroundColor: "#FFF0E5", padding: "0.25rem 0.5rem", borderRadius: "0.25rem" }}
                      >
                        {index === 0 ? "Latest" : article.version}
                      </span>
                      <h4 className="notes-article-title" style={{ fontWeight: "600", color: "#111827", minWidth: 0 }}>
                        {article.title}
                      </h4>
                      <span className="notes-article-action" style={{ color: "#b5440a", fontWeight: "500", fontSize: "0.875rem", whiteSpace: "nowrap" }}>
                        Read →
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              {/* LinkedIn Articles Section */}
              <div>
                <div
                  style={{
                    fontSize: "1.125rem",
                    fontWeight: "600",
                    color: "#2563eb",
                    marginBottom: "1rem",
                    borderBottom: "2px solid #60a5fa",
                    paddingBottom: "0.25rem",
                    display: "inline-block",
                  }}
                >
                  📝 LinkedIn Articles
                </div>
                <div style={{ marginBottom: "1rem" }}>
                  <h3 style={{ fontWeight: "600", color: "#111827", marginBottom: "0.5rem" }}>
                    From Consumer Buzz to Enterprise Adoption Series
                  </h3>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {ARTICLES.filter((a) => a.platform !== "substack").map((article) => (
                    <a
                      key={article.url}
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="notes-article-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                      style={{ ...cardStyle, textDecoration: "none" }}
                    >
                      <span
                        className="notes-article-version"
                        style={{ fontSize: "0.875rem", fontWeight: "bold", color: "#2563eb", backgroundColor: "#dbeafe", padding: "0.25rem 0.5rem", borderRadius: "0.25rem" }}
                      >
                        {article.version}
                      </span>
                      <h4 className="notes-article-title" style={{ fontWeight: "600", color: "#111827", minWidth: 0 }}>
                        {article.title}
                      </h4>
                      <span className="notes-article-action" style={{ color: "#2563eb", fontWeight: "500", fontSize: "0.875rem", whiteSpace: "nowrap" }}>
                        Read →
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              {/* Press Section */}
              <div>
                <div
                  style={{
                    fontSize: "1.125rem",
                    fontWeight: "600",
                    color: "#16a34a",
                    marginBottom: "1rem",
                    borderBottom: "2px solid #4ade80",
                    paddingBottom: "0.25rem",
                    display: "inline-block",
                  }}
                >
                  📰 Press
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {PRESS.map((item, index) => (
                    <div key={index} style={cardStyle}>
                      <div className="notes-content-row">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <h4 style={{ fontWeight: "600", color: "#111827", marginBottom: "0.25rem" }}>{item.title}</h4>
                          <p style={{ fontSize: "0.875rem", color: "#6b7280", marginBottom: "0.25rem" }}>
                            {item.publication}
                          </p>
                          <p style={{ fontSize: "0.875rem", color: "#374151" }}>{item.description}</p>
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tap-target"
                          style={{
                            color: "#16a34a",
                            fontWeight: "500",
                            fontSize: "0.875rem",
                            textDecoration: "none",
                            whiteSpace: "nowrap",
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                          onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                        >
                          Read →
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "research" && (
            <div>
              <div
                style={{
                  fontSize: "1.125rem",
                  fontWeight: "600",
                  color: "#9333ea",
                  marginBottom: "1rem",
                  borderBottom: "2px solid #c084fc",
                  paddingBottom: "0.25rem",
                  display: "inline-block",
                }}
              >
                🎓 Research Papers
              </div>
              {onOpenLabResearch && <button type="button" onClick={onOpenLabResearch} className="tap-target hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#245dda]" style={{ display: "block", marginBottom: 16, color: "#315a40", fontSize: 13, minHeight: 36 }}>Browse these papers in the Lab</button>}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {RESEARCH_PAPERS.map((paper, index) => (
                  <div key={index} style={{ ...cardStyle, borderLeft: "4px solid #22c55e" }}>
                    <div className="notes-content-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.25rem" }}>
                          <span
                            style={{
                              fontSize: "0.75rem",
                              fontWeight: "500",
                              color: "#6b7280",
                              backgroundColor: "#f3f4f6",
                              padding: "0.125rem 0.5rem",
                              borderRadius: "0.25rem",
                            }}
                          >
                            {paper.date}
                          </span>
                        </div>
                        <h4 style={{ fontWeight: "600", color: "#111827" }}>{paper.title}</h4>
                        {paper.venue && (
                          <p style={{ fontSize: "0.8125rem", color: "#6b21a8", marginTop: "0.25rem" }}>{paper.venue}</p>
                        )}
                        {paper.coAuthors && (
                          <p style={{ fontSize: "0.75rem", color: "#6b7280", marginTop: "0.25rem" }}>
                            Co-authors: {paper.coAuthors}
                          </p>
                        )}
                      </div>
                      <a
                        href={paper.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tap-target"
                        style={{
                          color: "#9333ea",
                          fontWeight: "500",
                          fontSize: "0.875rem",
                          textDecoration: "none",
                          whiteSpace: "nowrap",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                        onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                      >
                        {paper.linkLabel ?? "View →"}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "talks" && (
            <div data-notes-talks="true">
              <div
                style={{
                  fontSize: "1.125rem",
                  fontWeight: "600",
                  color: "#b45309",
                  marginBottom: "0.5rem",
                  borderBottom: "2px solid #f59e0b",
                  paddingBottom: "0.25rem",
                  display: "inline-block",
                }}
              >
                🎤 Talks & Slides
              </div>
              <p style={{ margin: "0 0 1rem", color: "#4b5563", fontSize: "0.875rem", lineHeight: 1.5 }}>
                Slides from talks and guest sessions. Each deck runs in the browser: arrow keys move through it, P opens a presenter view, and phones get a scrolling reader.
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {TALKS.map((talk) => (
                  <article key={talk.slug} data-notes-talk={talk.slug} style={{ ...cardStyle, borderLeft: "4px solid #f59e0b" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem", marginBottom: "0.375rem" }}>
                      <span style={{ fontSize: "0.75rem", fontWeight: "500", color: "#6b7280", backgroundColor: "#f3f4f6", padding: "0.125rem 0.5rem", borderRadius: "0.25rem" }}>
                        {talk.when}
                      </span>
                      <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "#b45309" }}>{talk.kind}</span>
                    </div>
                    <h4 style={{ margin: 0, fontWeight: "700", color: "#111827", fontSize: "1.0625rem", lineHeight: 1.3 }}>
                      <a href={talkUrl(talk)} target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: "inherit", textDecoration: "none" }}>
                        {talk.title}
                      </a>
                    </h4>
                    <p style={{ margin: "0.375rem 0 0", fontSize: "0.875rem", color: "#374151", lineHeight: 1.5 }}>{talk.summary}</p>
                    <p style={{ margin: "0.375rem 0 0", fontSize: "0.75rem", color: "#6b7280" }}>{talk.length}</p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem" }}>
                      <a
                        href={talkUrl(talk)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open the slides for ${talk.title}`}
                        className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                        style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 14px", borderRadius: 4, background: "#111827", color: "#ffffff", fontSize: "0.8125rem", fontWeight: 600, textDecoration: "none" }}
                      >
                        Open slides →
                      </a>
                      <a
                        href={talkPlayUrl(talk)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Play ${talk.title} from the start`}
                        className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                        style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 14px", borderRadius: 4, border: "1px solid #b9c7d9", background: "#ffffff", color: "#1f2937", fontSize: "0.8125rem", fontWeight: 600, textDecoration: "none" }}
                      >
                        Play from the start
                      </a>
                    </div>
                  </article>
                ))}
              </div>
              <a
                href={TALKS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
                style={{ display: "inline-flex", alignItems: "center", minHeight: 40, marginTop: "0.5rem", color: "#2563eb", fontSize: "0.875rem", fontWeight: 500, textDecoration: "none" }}
              >
                All talks →
              </a>
            </div>
          )}

          {/* Talks goes on with events, then podcasts and press. */}
          {activeTab === "talks" && (
            <div>
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                {/* Upcoming Events */}
                {upcomingEvents.length > 0 && (
                <div>
                  <div
                    style={{
                      fontSize: "1.125rem",
                      fontWeight: "600",
                      color: "#16a34a",
                      marginBottom: "1rem",
                      borderBottom: "2px solid #4ade80",
                      paddingBottom: "0.25rem",
                      display: "inline-block",
                    }}
                  >
                    📅 UPCOMING EVENTS
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {upcomingEvents.map((event, index) => (
                      <div key={index} style={{ ...cardStyle, borderLeft: "4px solid #22c55e" }}>
                        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
                          <span
                            style={{
                              fontSize: "0.75rem",
                              backgroundColor: "#d1fae5",
                              color: "#166534",
                              padding: "0.25rem 0.5rem",
                              borderRadius: "0.25rem",
                            }}
                          >
                            {getEventTypeLabel(event.type)}
                          </span>
                          <span
                            style={{
                              fontSize: "0.75rem",
                              backgroundColor: "#dbeafe",
                              color: "#1e40af",
                              padding: "0.25rem 0.5rem",
                              borderRadius: "0.25rem",
                            }}
                          >
                            {getEventStatusLabel(event.status)}
                          </span>
                        </div>
                        <div style={{ fontWeight: "600", color: "#111827", marginBottom: "0.25rem" }}>
                          {event.title}
                        </div>
                        <div style={{ fontSize: "0.875rem", color: "#6b7280", marginBottom: "0.5rem" }}>
                          {event.date} • {event.location}
                        </div>
                        <div style={{ fontSize: "0.875rem", color: "#374151", marginBottom: "0.75rem" }}>
                          {event.description}
                        </div>
                        {event.url && (
                          <a
                            href={event.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tap-target"
                            style={{
                              color: "#2563eb",
                              fontWeight: "500",
                              fontSize: "0.875rem",
                              textDecoration: "none",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                            onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                          >
                            {event.linkLabel ?? "RSVP on Luma"} →
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                )}

                {/* Previous Events */}
                {previousEvents.length > 0 && (
                  <div>
                    <div
                      style={{
                        fontSize: "1.125rem",
                        fontWeight: "600",
                        color: "#6b7280",
                        marginBottom: "1rem",
                        borderBottom: "2px solid #9ca3af",
                        paddingBottom: "0.25rem",
                        display: "inline-block",
                      }}
                    >
                      📋 PAST EVENTS
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                      {previousEvents.map((event, index) => (
                        <div key={index} style={{ ...cardStyle, borderLeft: "4px solid #9ca3af" }}>
                          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
                            <span
                              style={{
                                fontSize: "0.75rem",
                                backgroundColor: "#f3f4f6",
                                color: "#374151",
                                padding: "0.25rem 0.5rem",
                                borderRadius: "0.25rem",
                              }}
                            >
                              {getEventTypeLabel(event.type)}
                            </span>
                            <span
                              style={{
                                fontSize: "0.75rem",
                                backgroundColor: "#f3f4f6",
                                color: "#374151",
                                padding: "0.25rem 0.5rem",
                                borderRadius: "0.25rem",
                              }}
                            >
                              {getEventStatusLabel(event.status)}
                            </span>
                          </div>
                          <div style={{ fontWeight: "600", color: "#111827", marginBottom: "0.25rem" }}>
                            {event.title}
                          </div>
                          <div style={{ fontSize: "0.875rem", color: "#6b7280", marginBottom: "0.5rem" }}>
                            {event.date} • {event.location}
                          </div>
                          <div style={{ fontSize: "0.875rem", color: "#374151", marginBottom: "0.75rem" }}>
                            {event.description}
                          </div>
                          {event.url && (
                            <a
                              href={event.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="tap-target"
                              style={{
                                color: "#2563eb",
                                fontWeight: "500",
                                fontSize: "0.875rem",
                                textDecoration: "none",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                              onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                            >
                              {event.type === "keynote" || event.type === "panel"
                                ? "🎥 Watch Replay"
                                : event.type === "events"
                                  ? "View Portfolio"
                                  : "View"}{" "}
                              →
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "talks" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              {/* Podcasts */}
              <div>
                <div
                  style={{
                    fontSize: "1.125rem",
                    fontWeight: "600",
                    color: "#7c3aed",
                    marginBottom: "1rem",
                    borderBottom: "2px solid #a78bfa",
                    paddingBottom: "0.25rem",
                    display: "inline-block",
                  }}
                >
                  🎙️ PODCASTS
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {PODCASTS.map((podcast) => (
                    <div key={podcast.title} style={{ ...cardStyle, borderLeft: "4px solid #7c3aed" }}>
                      <div style={{ fontWeight: "600", color: "#111827", marginBottom: "0.25rem" }}>
                        {podcast.title}
                      </div>
                      <div style={{ fontSize: "0.875rem", color: "#7c3aed", marginBottom: "0.5rem" }}>
                        {podcast.show}
                      </div>
                      <div style={{ fontSize: "0.875rem", color: "#374151", marginBottom: "0.75rem" }}>
                        {podcast.description}
                      </div>
                      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                        {[
                          { label: "Apple Podcasts →", href: podcast.apple },
                          { label: "Spotify →", href: podcast.spotify },
                          { label: "YouTube →", href: podcast.youtube },
                        ].map((link) => (
                          <a
                            key={link.label}
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tap-target"
                            style={{
                              color: "#2563eb",
                              fontWeight: "500",
                              fontSize: "0.875rem",
                              textDecoration: "none",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                            onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                          >
                            {link.label}
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Press */}
              {PRESS.length > 0 && (
                <div>
                  <div
                    style={{
                      fontSize: "1.125rem",
                      fontWeight: "600",
                      color: "#6b7280",
                      marginBottom: "1rem",
                      borderBottom: "2px solid #9ca3af",
                      paddingBottom: "0.25rem",
                      display: "inline-block",
                    }}
                  >
                    📰 IN THE PRESS
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {PRESS.map((item) => (
                      <div key={item.url} style={{ ...cardStyle, borderLeft: "4px solid #9ca3af" }}>
                        <div style={{ fontWeight: "600", color: "#111827", marginBottom: "0.25rem" }}>{item.title}</div>
                        <div style={{ fontSize: "0.875rem", color: "#6b7280", marginBottom: "0.5rem" }}>
                          {item.publication}
                        </div>
                        <div style={{ fontSize: "0.875rem", color: "#374151", marginBottom: "0.75rem" }}>
                          {item.description}
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tap-target"
                          style={{
                            color: "#2563eb",
                            fontWeight: "500",
                            fontSize: "0.875rem",
                            textDecoration: "none",
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                          onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                        >
                          Read →
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>}
        <style jsx>{`
          .notes-tabs { display: flex; flex-wrap: wrap; gap: 10px 14px; padding-bottom: 8px; border-bottom: 1px solid #b9c7d9; }
          .notes-shelf { flex: 3 1 250px; min-width: 0; }
          .notes-others { flex: 1 1 190px; }
          .notes-article-card {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr) auto;
            align-items: center;
            gap: 0.75rem;
          }
          .notes-article-title {
            overflow-wrap: anywhere;
          }
          .notes-article-version {
            justify-self: start;
          }
          .notes-article-card:hover .notes-article-title,
          .notes-article-card:focus-visible .notes-article-title {
            text-decoration: underline;
          }
          .notes-content-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
          }
          @media (max-width: 640px) {
            .notes-article-card {
              grid-template-columns: minmax(0, 1fr) auto;
              gap: 0.5rem;
            }
            .notes-article-title {
              grid-column: 1 / -1;
              grid-row: 2;
            }
            .notes-article-action {
              grid-column: 2;
              grid-row: 1;
            }
            .notes-content-row {
              flex-direction: column;
              align-items: flex-start;
              gap: 0.75rem;
            }
          }
        `}</style>
      </div>
    </WindowShell>
  )
}
