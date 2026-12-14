import { neon, type NeonQueryFunction } from "@neondatabase/serverless"
import { NextResponse } from "next/server"
import { PROGRAMME } from "@/data/on-air"
import { getDatabaseUrl } from "@/lib/database-server"
import { onAirAt, upNext } from "@/lib/on-air"
import { parseHeartbeat, visitorKey } from "@/lib/visitors"

export const dynamic = "force-dynamic"

// A listener counts while their heartbeat (every 30 seconds) is this fresh.
const FRESH_SECONDS = 75
// One household can't fill the room: at most this many listeners per address.
const PER_VISITOR = 3
// And can't fill the table: an address holds at most this many fresh rows.
const ROWS_PER_VISITOR = 10

type Sql = NeonQueryFunction<false, false>

let schemaReady: Promise<void> | null = null

function database(): { sql: Sql; secret: string } | null {
  const url = getDatabaseUrl()
  return url ? { sql: neon(url), secret: url } : null
}

async function ensureSchema(sql: Sql) {
  schemaReady ??= sql
    .transaction([
      // The lock keeps two cold starts from racing to create the table.
      sql`SELECT pg_advisory_xact_lock(742419377)`,
      sql`
        CREATE TABLE IF NOT EXISTS public.radio_listeners (
          listener UUID PRIMARY KEY,
          visitor TEXT NOT NULL,
          last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `,
      sql`CREATE INDEX IF NOT EXISTS idx_radio_listeners_last_seen ON public.radio_listeners(last_seen)`,
      sql`CREATE INDEX IF NOT EXISTS idx_radio_listeners_visitor ON public.radio_listeners(visitor, last_seen)`,
    ])
    .then(() => undefined)
    .catch((error) => {
      schemaReady = null
      throw error
    })
  await schemaReady
}

function countQuery(sql: Sql) {
  return sql`
    SELECT COALESCE(SUM(LEAST(listeners, ${PER_VISITOR})), 0)::int AS listening
    FROM (
      SELECT visitor, COUNT(*) AS listeners
      FROM public.radio_listeners
      WHERE last_seen > now() - make_interval(secs => ${FRESH_SECONDS})
      GROUP BY visitor
    ) per_visitor
  `
}

function onAirNow(now: number) {
  const moment = onAirAt(now, PROGRAMME)
  if (!moment) return null
  const next = upNext(moment, PROGRAMME)
  const strip = ({ title, artist, url }: { title: string; artist: string; url: string }) => ({ title, artist, url })
  return {
    show: { id: moment.show.id, name: moment.show.name, tape: moment.show.tape },
    track: strip(moment.track),
    startedAt: moment.startedAt,
    endsAt: moment.endsAt,
    next: next ? { show: next.show.name, track: strip(next.track), startsAt: next.startedAt } : null,
  }
}

/**
 * What's on RAF RADIO and how many are listening. Cached briefly at the edge,
 * so the World and the desktop can ask freely; `now` comes with the cache's
 * `Age` so a client can still set its clock from it.
 */
export async function GET() {
  const now = Date.now()
  let listening: number | null = null
  const db = database()
  if (db) {
    try {
      await ensureSchema(db.sql)
      const [row] = (await countQuery(db.sql)) as Array<{ listening: number }>
      listening = row?.listening ?? 0
    } catch {
      listening = null
    }
  }
  return NextResponse.json(
    { now, listening, onAir: onAirNow(now) },
    { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } },
  )
}

/**
 * A listener's heartbeat: `{ listener, live }`. Live listeners count for 75
 * seconds after each beat; `live: false` leaves the room at once. The reply
 * carries the server's clock, uncached, for the radio's shared clock.
 */
export async function POST(request: Request) {
  const now = Date.now()
  const headers = { "Cache-Control": "no-store" }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Expected JSON." }, { status: 400, headers })
  }
  const beat = parseHeartbeat(body)
  if (!beat) return NextResponse.json({ error: "Expected { listener, live }." }, { status: 400, headers })
  const db = database()
  if (!db) return NextResponse.json({ now, listening: null }, { headers })
  try {
    await ensureSchema(db.sql)
    const visitor = visitorKey(request, db.secret)
    // A listener already in the room keeps their seat; a new one gets in
    // while their address holds fewer than ROWS_PER_VISITOR fresh rows.
    const touch = beat.live
      ? db.sql`
          INSERT INTO public.radio_listeners (listener, visitor, last_seen)
          SELECT ${beat.listener}, ${visitor}, now()
          WHERE EXISTS (SELECT 1 FROM public.radio_listeners WHERE listener = ${beat.listener})
            OR (
              SELECT COUNT(*) FROM public.radio_listeners
              WHERE visitor = ${visitor} AND last_seen > now() - make_interval(secs => ${FRESH_SECONDS})
            ) < ${ROWS_PER_VISITOR}
          ON CONFLICT (listener) DO UPDATE SET last_seen = now(), visitor = EXCLUDED.visitor
        `
      : db.sql`DELETE FROM public.radio_listeners WHERE listener = ${beat.listener}`
    // Now and then, sweep out listeners who left without saying so.
    const sweep = Math.random() < 0.05 ? [db.sql`DELETE FROM public.radio_listeners WHERE last_seen < now() - interval '10 minutes'`] : []
    const results = await db.sql.transaction([touch, ...sweep, countQuery(db.sql)])
    const [row] = results[results.length - 1] as Array<{ listening: number }>
    return NextResponse.json({ now: Date.now(), listening: row?.listening ?? 0 }, { headers })
  } catch {
    return NextResponse.json({ now: Date.now(), listening: null }, { headers })
  }
}
