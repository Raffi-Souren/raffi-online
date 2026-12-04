"use client"

import { useCallback, useEffect, useState } from "react"
import type { NewsPayload } from "@/lib/news"

type NewsStatus = "loading" | "ready" | "error"

// One copy for the whole desktop: the welcome card and the News window share it.
let cached: { at: number; payload: NewsPayload } | null = null
let pending: Promise<NewsPayload> | null = null
const FRESH_MS = 10 * 60_000

function load(force: boolean): Promise<NewsPayload> {
  if (!force && cached && Date.now() - cached.at < FRESH_MS && Date.now() < cached.payload.edition.nextAt) {
    return Promise.resolve(cached.payload)
  }
  if (pending) return pending
  pending = fetch("/api/news", { headers: { accept: "application/json" } })
    .then(async (response) => {
      const payload = (await response.json()) as NewsPayload
      if (!response.ok || !Array.isArray(payload?.stories) || !payload.stories.length) throw new Error("no news")
      cached = { at: Date.now(), payload }
      return payload
    })
    .finally(() => {
      pending = null
    })
  return pending
}

/** Today's edition. `enabled` holds the request until the news is on screen. */
export function useNews(enabled = true) {
  const [status, setStatus] = useState<NewsStatus>("loading")
  const [payload, setPayload] = useState<NewsPayload | null>(null)

  const run = useCallback((force: boolean) => {
    if (!force && cached) {
      setPayload(cached.payload)
      setStatus("ready")
    } else {
      setStatus("loading")
    }
    let live = true
    load(force).then(
      (next) => {
        if (!live) return
        setPayload(next)
        setStatus("ready")
      },
      () => {
        if (!live) return
        setStatus((previous) => (cached ? "ready" : previous === "ready" ? "ready" : "error"))
      },
    )
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    return run(false)
  }, [enabled, run])

  return { status, payload, retry: () => run(true) }
}
