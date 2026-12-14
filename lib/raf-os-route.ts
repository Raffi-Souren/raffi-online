import { NextResponse } from "next/server"
import { getDatabaseUrl } from "./database-server"
import { readSession } from "./raf-os-server"

/** Shared by the RAF OS routes: review (`/api/raf-os`) and ask (`/api/raf-os/ask`). */
export const RAF_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }

export function rafSessionSecret() {
  return (
    process.env.RAF_OS_SESSION_SECRET?.trim() ||
    process.env.OPENAI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    ""
  )
}

export function rafDatabaseUrl() {
  return process.env.RAF_OS_ENABLED !== "false" && rafSessionSecret() ? getDatabaseUrl() : null
}

export function attachSession(response: NextResponse, session: ReturnType<typeof readSession>) {
  response.cookies.set(session.name, session.value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  })
  return response
}
