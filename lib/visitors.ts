import { createHmac } from "node:crypto"
import { isIP } from "node:net"

/**
 * A stable, anonymous key for whoever sent a request, for fair limits like
 * "three listeners per household". It's an HMAC of the address under a server
 * secret, so the address itself is never stored and the key can't be reversed.
 */
export function visitorKey(request: Request, secret: string, vercel = process.env.VERCEL === "1"): string {
  // Vercel overwrites these headers at its edge; anywhere else, everyone shares one bucket.
  const forwarded = vercel ? request.headers.get("x-vercel-forwarded-for") || request.headers.get("x-forwarded-for") : null
  const candidate = forwarded?.split(",")[0].trim() ?? ""
  const address = isIP(candidate) ? candidate.toLowerCase() : "unknown"
  return createHmac("sha256", secret).update("visitor:" + address).digest("hex").slice(0, 32)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** A radio heartbeat: which listener, and whether they're tuned in to the live broadcast. */
export function parseHeartbeat(body: unknown): { listener: string; live: boolean } | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null
  const { listener, live } = body as Record<string, unknown>
  if (typeof listener !== "string" || !UUID.test(listener) || typeof live !== "boolean") return null
  return { listener: listener.toLowerCase(), live }
}
