export interface SubstackArticle {
  version: string
  title: string
  url: string
  publishedAt?: number
}

// Available on first paint and when the weekly feed is unavailable. Keep
// curated Variables titles and edition labels even after they leave RSS.
export const SUBSTACK_ARTICLES: readonly SubstackArticle[] = [
  {
    version: "Dec 2026",
    publishedAt: Date.parse("2026-12-12"),
    title: "Outsourcing thinking",
    url: "https://raf94.substack.com/p/outsourcing-thinking",
  },
  {
    version: "Aug 2026",
    publishedAt: Date.parse("2026-08-23"),
    title: "Is AI punk?",
    url: "https://raf94.substack.com/p/is-ai-punk",
  },
  {
    version: "v5",
    title: "From Prompting Agents to Governing Loops & Buying Real Estate",
    url: "https://raf94.substack.com/p/variables-v5-from-prompting-agents",
  },
  {
    version: "v4",
    title: "Closed Gates, Open Weights",
    url: "https://open.substack.com/pub/raf94/p/variables-v4-closed-gates-open-weights",
  },
  {
    version: "v3",
    title: "Messaging, Infrastructure and Purpose",
    url: "https://raf94.substack.com/p/messaging-infrastructure-and-purpose",
  },
  {
    version: "v2",
    title: "Ideas and Execution - Thoughts on IP, Patents, Trademarks",
    url: "https://raf94.substack.com/p/ideas-and-execution-thoughts-on-ip",
  },
  {
    version: "v1",
    title: "Variables - A series bridging academic & professional",
    url: "https://open.substack.com/pub/raf94/p/variables-a-series-bridging-academic?r=1vmhm5&utm_campaign=post&utm_medium=web",
  },
]
