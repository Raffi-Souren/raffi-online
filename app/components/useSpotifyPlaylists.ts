"use client"

import { useEffect, useState } from "react"
import { PUBLIC_PLAYLISTS, SPOTIFY_PROFILE, type SpotifyShelf } from "@/lib/spotify"

export function useSpotifyPlaylists(active: boolean) {
  const [shelf, setShelf] = useState(PUBLIC_PLAYLISTS)
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    fetch("/api/spotify/playlists", { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return
        const data: SpotifyShelf = await response.json()
        if (!controller.signal.aborted && Array.isArray(data.months) && Array.isArray(data.picks)) setShelf(data)
      })
      .catch(() => { /* Keep the last shelf on an interrupted connection. */ })
    return () => controller.abort()
  }, [active])
  return { ...shelf, profile: SPOTIFY_PROFILE }
}
