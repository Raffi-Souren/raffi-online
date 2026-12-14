import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"
import { neon } from "@neondatabase/serverless"
import { getDatabaseUrl } from "./database-server"
import { PUBLIC_PLAYLISTS, RAF_SPOTIFY_ID, spotifyLink, type PlaylistLink, type SpotifyShelf } from "./spotify"

const months = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
const dates = new RegExp("^(" + months + ")(?:[ .–—/-]+(" + months + "))?[ .–—/-]+(20[0-9]{2})$", "i")
const order = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ")

// Match the exact naming convention, including “Sept 2026” and “April-May-2026”.
// A date buried inside a party name or client set isn't a monthly playlist.
export function monthlyOrder(name: string) {
  const m = dates.exec(name)
  return m ? Number(m[3]) * 12 + order.indexOf((m[2] || m[1]).slice(0, 3).toLowerCase()) : -1
}

type Playlist = { owner?: { id?: string }; public?: boolean; collaborative?: boolean; name?: string; id?: string }
export function publicShelf(items: (Playlist | null)[]): SpotifyShelf {
  const records = new Map<string, PlaylistLink>()
  for (const p of items) {
    if (p?.public !== true || p.collaborative || p.owner?.id !== RAF_SPOTIFY_ID) continue
    if (typeof p.id !== "string" || !/^[a-zA-Z0-9]{22}$/.test(p.id) || typeof p.name !== "string") continue
    const name = p.name.trim()
    if (!name || name.length > 120) continue
    const url = spotifyLink(p.id)
    records.set(url, { name, url })
  }
  const picks = PUBLIC_PLAYLISTS.picks.flatMap(p => records.get(p.url) ?? [])
  const months = Array.from(records.values()).filter(p => !picks.includes(p) && monthlyOrder(p.name) >= 0)
    .sort((a, b) => monthlyOrder(b.name) - monthlyOrder(a.name))
  return { months, picks }
}

// The access token and full response stay outside Next's fetch cache. Only
// sanitized links leave this function. Never follow a response-supplied URL.
export async function readLibrary(token: string, request: typeof fetch = fetch): Promise<SpotifyShelf> {
  const signal = AbortSignal.timeout(12000)
  const items: Playlist[] = []
  for (let offset = 0; offset < 5000; offset += 50) {
    const response = await request("https://api.spotify.com/v1/me/playlists?limit=50&offset=" + offset, {
      headers: { authorization: "Bearer " + token }, cache: "no-store", redirect: "error", signal,
    })
    if (!response.ok) throw Error("Playlist request failed")
    const page = await response.json()
    if (!Array.isArray(page?.items) || page.items.length > 50) throw Error("Invalid playlist page")
    items.push(...page.items)
    if (!page.next) return publicShelf(items)
  }
  throw Error("Incomplete playlist library")
}

export function seal(refresh: string, key: Buffer) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const data = Buffer.concat([cipher.update(refresh, "utf8"), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url")
}

export function unseal(value: string, key: Buffer) {
  const raw = Buffer.from(value, "base64url")
  const cipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12))
  cipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([cipher.update(raw.subarray(28)), cipher.final()]).toString("utf8")
}

function spotifyOwner() {
  const { id, key, refresh } = JSON.parse(process.env.SPOTIFY_OWNER || "{}")
  if (!refresh || !id || !key) throw Error("Spotify owner not connected")
  const secret = Buffer.from(key, "base64url")
  if (secret.length !== 32) throw Error("Invalid Spotify connection")
  const grant = createHash("sha256").update(secret).digest("hex")
  return { id, refresh, secret, grant }
}

// A fresh local authorization gets a new key. Only its fingerprint belongs
// in the Next cache key, which can appear in revalidation logs.
export function spotifyGrantId() {
  return spotifyOwner().grant
}

// If Spotify rotates its refresh token, keep only the latest encrypted
// replacement. The current grant can outlive the cleanup window.
export async function syncSpotify() {
  const { id, refresh, secret, grant } = spotifyOwner()
  const url = getDatabaseUrl()
  if (!url) throw Error("Spotify database unavailable")
  const sql = neon(url)
  await sql`CREATE TABLE IF NOT EXISTS spotify_owner (
    grant_id text PRIMARY KEY, rotated text, busy_until timestamptz, created_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`DELETE FROM spotify_owner WHERE grant_id <> ${grant}
    AND created_at < now() - interval '180 days' AND (busy_until IS NULL OR busy_until < now())`
  const [lease] = await sql`INSERT INTO spotify_owner (grant_id, busy_until)
    VALUES (${grant}, now() + interval '30 seconds')
    ON CONFLICT (grant_id) DO UPDATE SET busy_until = EXCLUDED.busy_until
    WHERE spotify_owner.busy_until IS NULL OR spotify_owner.busy_until < now() RETURNING rotated`
  if (!lease) throw Error("Playlist refresh in progress")
  const response = await fetch("https://accounts.spotify.com/api/token", {
    body: new URLSearchParams({
      grant_type: "refresh_token", client_id: id,
      refresh_token: lease.rotated ? unseal(lease.rotated, secret) : refresh,
    }),
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6500),
  })
  if (!response.ok) throw Error("Owner authorization unavailable")
  const auth = await response.json()
  // OAuth allows the refresh response to omit the original, unchanged scope.
  if (!auth.access_token || (auth.scope != null && auth.scope.trim() !== "playlist-read-private")) {
    throw Error("Expected playlist read access only")
  }
  const next = auth.refresh_token ? seal(auth.refresh_token, secret) : lease.rotated
  await sql`UPDATE spotify_owner SET rotated = ${next}, busy_until = NULL WHERE grant_id = ${grant}`
  return readLibrary(auth.access_token)
}
