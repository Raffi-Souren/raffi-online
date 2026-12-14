import { unstable_cache } from "next/cache"
import { NextResponse } from "next/server"
import { SUBSTACK_ARTICLES } from "@/lib/substack"
import { readSubstack } from "@/lib/substack-server"

export const dynamic = "force-dynamic"

// Keep only titles, dates and links. As with NEWS, a visit triggers refresh
// after the interval and the last successful list can serve during revalidation.
const weeklyArticles = unstable_cache(
  async () => ({ articles: await readSubstack(), fetchedAt: Date.now() }),
  ["notes-raf94-v1"],
  { revalidate: 7 * 24 * 60 * 60, tags: ["notes-substack"] },
)

export async function GET() {
  try {
    return NextResponse.json(await weeklyArticles(), {
      headers: { "Cache-Control": "public, s-maxage=300" },
    })
  } catch {
    return NextResponse.json(
      { articles: SUBSTACK_ARTICLES, fetchedAt: null },
      { headers: { "Cache-Control": "no-store" } },
    )
  }
}
