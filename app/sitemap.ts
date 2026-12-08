import type { MetadataRoute } from "next"
import { LAB_POSTS } from "@/data/lab"
import { TALKS, TALKS_URL, talkUrl } from "@/data/talks"

const SITE = "https://raffi.computer"

/** The pages worth a visit on their own: the desktop, the Lab rooms on the shelf, the talks and Raffi World. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/`, changeFrequency: "daily", priority: 1 },
    ...LAB_POSTS.map((post) => ({ url: `${SITE}/lab/${post.slug}`, changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: `${SITE}${TALKS_URL}`, changeFrequency: "monthly", priority: 0.7 },
    ...TALKS.map((talk) => ({ url: `${SITE}${talkUrl(talk)}`, changeFrequency: "yearly" as const, priority: 0.6 })),
    { url: `${SITE}/world/index.html`, changeFrequency: "weekly", priority: 0.5 },
  ]
}
