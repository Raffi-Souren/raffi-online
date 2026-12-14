import { useEffect, useRef, useState } from "react"
import { useAudio } from "@/app/context/AudioContext"
import { BADCOMPANY_MIXES, CURATED_MIXES, FEATURED_RAFS_CRATE } from "@/data/audio-library"
import { SOUND_SECONDS } from "@/data/radio-lengths"
import { wrap } from "@/lib/room-engine"
import { useSpotifyPlaylists } from "../useSpotifyPlaylists"
import type { PodDisplay, PodKey } from "./ipod"

const playlists = [
  { name: "BADCOMPANY", tracks: BADCOMPANY_MIXES },
  { name: "DJ sets", tracks: CURATED_MIXES },
  { name: "Raf’s crate", tracks: FEATURED_RAFS_CRATE },
]
type Shelf = "monthly" | "picks"
type Page = PodDisplay["page"] | "playlists" | "spotify" | Shelf
const banks = [...playlists.map(p => p.name), "Spotify"]
const folders = ["Monthly", "Raf’s picks", "All public playlists"]

export function useRoomPod(showSpotify: boolean) {
  const audio = useAudio()
  const spotify = useSpotifyPlaylists(showSpotify)
  const [folder, setFolder] = useState(0)
  const [cursor, setCursor] = useState(0)
  const [bank, setBank] = useState(0)
  const [row, setRow] = useState(0)
  const [choice, setChoice] = useState(0)
  const [page, setPage] = useState<Page>("track")
  const [volumeTick, setVolumeTick] = useState(0)
  const volume = useRef(audio.volume)
  volume.current = audio.volume
  const url = audio.onAir ? undefined : audio.currentTrack?.url
  const songs = playlists[bank].tracks
  const song = songs[row]
  const selected = url === song.url
  const active = selected && audio.isPlaying && !audio.error && !audio.needsTap
  const collection = page === "monthly" ? spotify.months : page === "picks" ? spotify.picks : undefined
  const links = collection?.length === 0 ? [{ name: "All public playlists", url: spotify.profile }] : collection
  const inSpotify = page === "spotify" || !!links
  const browsing = page === "list" || page === "playlists" || inSpotify
  const wholeLibrary = page === "playlists"
  const index = links ? Math.min(cursor, links.length - 1) : page === "spotify" ? folder : wholeLibrary ? choice : row
  const total = links ? links.length : page === "spotify" ? folders.length : wholeLibrary ? banks.length : songs.length
  const outbound = links?.[index] ?? (page === "spotify" && folder === 2 ? { name: folders[2], url: spotify.profile } : null)
  const playing = active && !audio.isLoading

  // Follow shared-player auto-advance and picks from the other room objects.
  // Browsing in silence never changes the desktop's queue.
  useEffect(() => {
    if (!url) return
    const group = playlists.findIndex(({ tracks }) => tracks.some((t) => t.url === url))
    if (group < 0) return
    setBank(group)
    setRow(playlists[group].tracks.findIndex((t) => t.url === url))
  }, [url])

  useEffect(() => {
    if (page !== "volume") return
    const timer = window.setTimeout(() => setPage("track"), 1650)
    return () => window.clearTimeout(timer)
  }, [volumeTick, page])

  function start(n: number) {
    audio.setPlaylist(songs)
    audio.playTrack(songs[n], "ipod")
    setPage("track")
  }

  function step(steps: number) {
    if (links) setCursor(i => wrap(Math.min(i, total - 1) + steps, total))
    else if (page === "spotify") setFolder(i => wrap(i + steps, total))
    else if (wholeLibrary) setChoice((i) => wrap(i + steps, total))
    else setRow((i) => wrap(i + steps, total))
  }

  function turn(steps: number) {
    if (browsing) return step(steps)
    // Several wheel events can land before the next React render.
    volume.current = Math.max(0, Math.min(100, volume.current + 5 * steps))
    audio.setVolume(volume.current)
    setVolumeTick((n) => n + 1)
    setPage("volume")
  }

  function openSpotify() {
    setChoice(playlists.length)
    setFolder(0)
    setPage("spotify")
  }

  function press(key: PodKey) {
    if (key === "menu") {
      if (links) return setPage("spotify")
      if (page === "spotify") return setPage("playlists")
      if (page === "list") setChoice(bank)
      return setPage(page === "list" ? "playlists" : wholeLibrary ? "track" : "list")
    }
    if (key === "prev" || key === "next") {
      const delta = key === "next" ? 1 : -1
      step(delta)
      if (!browsing) {
        setPage("track")
        if (active) start(wrap(row + delta, total))
      }
      return
    }
    if (outbound) {
      window.open(outbound.url, "_blank", "noopener,noreferrer")
      return
    }
    if (page === "spotify") {
      setCursor(0)
      return setPage(folder === 0 ? "monthly" : "picks")
    }
    if (wholeLibrary) {
      if (choice === playlists.length) return openSpotify()
      if (choice !== bank) setRow(0)
      setBank(choice)
      return setPage("list")
    }
    if (key === "center" && !browsing) return setPage(page === "volume" ? "track" : "list")
    if (!selected) return start(row)
    setPage("track")
    if (key === "center" && playing) return
    if (audio.error) audio.retryTrack()
    else audio.togglePlay()
  }

  const status = !selected ? "iPod" : audio.error ? "Retry" : audio.needsTap ? "Press play" :
    audio.isLoading ? "Cueing…" : playing ? "Now playing" : "Paused"
  const display: PodDisplay = {
    title: song.title,
    artist: song.artist,
    index, total, playing,
    status: links ? folders[folder] : inSpotify ? "Spotify" : wholeLibrary ? "Playlists" : page === "list" ? playlists[bank].name : status,
    elapsed: selected ? Math.floor(audio.currentTime) : 0,
    duration: (selected && audio.duration) || SOUND_SECONDS[song.url] || 0,
    volume: audio.volume,
    page: page === "track" || page === "volume" ? page : "list",
    rows: [-1, 0, 1].map((d) => {
      const i = wrap(index + d, total)
      if (links) return links[i].name
      return inSpotify ? folders[i] : wholeLibrary ? banks[i] : songs[i].title
    }),
  }
  const hint = outbound ? "Press center to open Spotify" : browsing ? "Turn to browse · Press center to select" : "Turn for volume · Menu to browse"
  return { display, hint, press, turn, openSpotify, inSpotify, outbound, latest: spotify.months[0] }
}
