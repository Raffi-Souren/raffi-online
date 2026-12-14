import { env } from "node:process"

// Credentials, query parameters and Neon's pooled endpoint can all point at the same database.
function databaseKey(value: string) {
  const url = new URL(value)
  if (!/^postgres(ql)?:$/.test(url.protocol) || !url.hostname || !url.username || url.pathname.length < 2) return null
  const host = url.hostname.toLowerCase().replace(/-pooler\./, ".")
  return `${host}:${url.port || "5432"}${decodeURIComponent(url.pathname)}`
}

/** A preview must never inherit the project's shared database, even for reads that initialize tables. */
export function getDatabaseUrl(config: Record<string, string | undefined> = env) {
  const shared = config.DATABASE_URL?.trim()
  if (config.VERCEL_ENV !== "preview") return shared || null
  const preview = config.PREVIEW_DATABASE_URL?.trim()
  if (!preview) return null
  try {
    const key = databaseKey(preview)
    return key && (!shared || key !== databaseKey(shared)) ? preview : null
  } catch {
    return null
  }
}
