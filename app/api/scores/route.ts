import { neon } from "@neondatabase/serverless"
import { NextResponse } from "next/server"
import { getDatabaseUrl } from "@/lib/database-server"
import { getScoreboard, parseScoreQuery, SCORE_SCHEMA_VERSION, validateScoreSubmission } from "@/lib/scoreboards"

export const dynamic = "force-dynamic"
const responseHeaders = { "Cache-Control": "no-store" }
let schemaReady: Promise<void> | null = null

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: responseHeaders })
}

function getSql() {
  const url = getDatabaseUrl()
  if (!url) throw new Error("Score database is unavailable")
  return neon(url)
}

async function ensureScoreSchema(sql: ReturnType<typeof getSql>) {
  if (!schemaReady) {
    schemaReady = (async () => {
      const [schema] = await sql`
        SELECT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = to_regclass('public.game_scores')
            AND conname = 'valid_game_name_scoreboards_v4' AND convalidated
        ) AS ready
      `
      if (schema.ready) return

      // The transaction lock serializes cold starts; the DO block rechecks after acquiring it.
      // Replacing the old CHECK widens the allowlist without deleting or rewriting any scores.
      await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(742419201)`,
        sql`
          CREATE TABLE IF NOT EXISTS public.game_scores (
            id SERIAL PRIMARY KEY,
            player_name VARCHAR(50) NOT NULL,
            game_name VARCHAR(50) NOT NULL,
            score INTEGER NOT NULL,
            level INTEGER DEFAULT 1,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
          )
        `,
        sql`
          DO $$
          BEGIN
            IF NOT EXISTS (
              SELECT 1 FROM pg_constraint
              WHERE conrelid = 'public.game_scores'::regclass
                AND conname = 'valid_game_name_scoreboards_v4' AND convalidated
            ) THEN
              ALTER TABLE public.game_scores
                DROP CONSTRAINT IF EXISTS valid_game_name,
                DROP CONSTRAINT IF EXISTS valid_game_name_scoreboards_v2,
                DROP CONSTRAINT IF EXISTS valid_game_name_scoreboards_v3,
                DROP CONSTRAINT IF EXISTS valid_game_name_scoreboards_v4;
              -- Older deployments check these names on cold start. Keep both markers
              -- so only the current constraint controls which game names are allowed.
              ALTER TABLE public.game_scores
                ADD CONSTRAINT valid_game_name_scoreboards_v2 CHECK (game_name IS NOT NULL),
                ADD CONSTRAINT valid_game_name_scoreboards_v3 CHECK (game_name IS NOT NULL),
                ADD CONSTRAINT valid_game_name_scoreboards_v4 CHECK (game_name IN (
                  'snake', 'brickbreaker', 'parachute', 'block-party-brawl', 'borough-gp',
                  'dockyard', 'minesweeper', 'signal-lost', 'overtime', 'room-hoops'
                ));
            END IF;
          END;
          $$
        `,
        sql`CREATE INDEX IF NOT EXISTS idx_game_scores_game_score ON public.game_scores(game_name, score DESC)`,
        sql`CREATE INDEX IF NOT EXISTS idx_game_scores_created_at ON public.game_scores(created_at DESC)`,
      ])
    })().catch((error) => {
      schemaReady = null
      throw error
    })
  }
  await schemaReady
}

function rankedScores(sql: ReturnType<typeof getSql>, gameName: string, level: number | null, limit: number) {
  const board = getScoreboard(gameName)!
  // Only this allowlisted constant enters SQL as syntax; all user values remain parameters.
  const direction = sql.unsafe(board.order === "asc" ? "ASC" : "DESC")
  return sql`
    WITH best_runs AS (
      SELECT player_name, score, level, created_at, id,
        ROW_NUMBER() OVER (
          PARTITION BY LOWER(BTRIM(player_name))
          ORDER BY score ${direction}, created_at ASC, id ASC
        ) AS player_rank
      FROM public.game_scores
      WHERE game_name = ${gameName}
        AND (${level}::integer IS NULL OR level = ${level})
    )
    SELECT player_name, score, level, created_at
    FROM best_runs
    WHERE player_rank = 1
    ORDER BY score ${direction}, created_at ASC, id ASC
    LIMIT ${limit}
  `
}

export async function GET(request: Request) {
  const query = parseScoreQuery(new URL(request.url).searchParams)
  if (!query.ok) return json({ error: query.error }, 400)
  const { gameName, limit, level } = query.value
  const board = getScoreboard(gameName)!
  try {
    const sql = getSql()
    await ensureScoreSchema(sql)
    const scores = await rankedScores(sql, gameName, level, limit)
    return json({
      scores,
      game: gameName,
      metric: board.metric,
      order: board.order,
      schemaVersion: SCORE_SCHEMA_VERSION,
    })
  } catch {
    return json({ error: "Leaderboards are temporarily unavailable. Try again shortly." }, 503)
  }
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: "Invalid JSON submission." }, 400)
  }
  const submission = validateScoreSubmission(body)
  if (!submission.ok) return json({ error: submission.error }, 400)
  const { playerName, gameName, score, level } = submission.value
  try {
    const sql = getSql()
    await ensureScoreSchema(sql)
    const [inserted, leaders] = await sql.transaction([
      sql`
        INSERT INTO public.game_scores (player_name, game_name, score, level)
        VALUES (${playerName}, ${gameName}, ${score}, ${level})
        RETURNING id, player_name, score, level, created_at
      `,
      rankedScores(sql, gameName, null, 10),
    ])
    const saved = inserted[0]
    // Reposting an equal personal best still counts if the first response was lost.
    const cratePass = score > 0 && leaders.some(run => run.score === score && run.player_name.trim().toLowerCase() === playerName.toLowerCase())
    return json({ success: true, score: saved, cratePass })
  } catch {
    return json({ error: "Couldn't save your result. Try again shortly." }, 503)
  }
}
