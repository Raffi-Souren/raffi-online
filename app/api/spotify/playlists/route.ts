import { unstable_cache } from "next/cache"
import { NextResponse } from "next/server"
import { PUBLIC_PLAYLISTS } from "@/lib/spotify"
import { spotifyGrantId, syncSpotify } from "@/lib/spotify-server"

export const dynamic = "force-dynamic"

export async function GET() {
  const headers = { "Cache-Control": "public, max-age=120, s-maxage=300" }
  if (!process.env.SPOTIFY_OWNER) return NextResponse.json({ ...PUBLIC_PLAYLISTS, fetchedAt: null }, { headers })
  try {
    // Both iPods and the radio share a daily shelf. Reconnecting starts a fresh one.
    const daily = unstable_cache(async () => ({ ...await syncSpotify(), fetchedAt: Date.now() }),
      ["raf-public-playlists-v1", process.env.VERCEL_ENV ?? "local", spotifyGrantId()], { revalidate: 86400 })
    const shelf = await daily()
    // Retire outdated links when an owner disconnects or the grant expires.
    if (shelf.fetchedAt > Date.now() - 2 * 86400000) return NextResponse.json(shelf, { headers })
  } catch {
    // Keep the profile link available during a Spotify outage.
  }
  // A parallel refresh may already be filling the cache.
  return NextResponse.json({ months: [], picks: [], fetchedAt: null }, { headers: { "Cache-Control": "no-store" } })
}
