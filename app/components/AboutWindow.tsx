"use client"
import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import WindowShell from "../../components/ui/WindowShell"

interface AboutWindowProps {
  isOpen: boolean
  onClose: () => void
}

/**
 * The old name, under a black bar until somebody taps it. The About says
 * less on purpose; this is the one place it says DJ.
 */
function OtherName() {
  const [shown, setShown] = useState(false)
  const revealed = useRef<HTMLSpanElement>(null)
  // The bar was focused; hand focus to the name it hid, so it's read out.
  useEffect(() => {
    if (shown) revealed.current?.focus({ preventScroll: true })
  }, [shown])
  if (shown) {
    return (
      <span ref={revealed} tabIndex={-1} data-about-alias className="about-alias" style={{ color: "#111827", fontWeight: 600, outline: "none" }}>
        DJ Sweeterman.
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={() => setShown(true)}
      aria-label="Reveal the other name"
      title="Tap to reveal"
      className="about-redacted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      style={{ display: "inline-block", minHeight: 24, padding: "0 4px", border: 0, borderRadius: 2, background: "#111827", color: "transparent", font: "inherit", lineHeight: "inherit", verticalAlign: "baseline", cursor: "pointer", userSelect: "none" }}
    >
      DJ Sweeterman.
    </button>
  )
}

export default function AboutWindow({ isOpen, onClose }: AboutWindowProps) {
  if (!isOpen) return null

  return (
    <WindowShell id="about" title="ABOUT ME - RAF.TXT" onClose={onClose}>
      <div className="space-y-6 text-gray-900">
        {/* Header with RAF Logo */}
        <div className="flex items-center gap-4 pb-4 border-b border-gray-200">
          <Image
            src="/RAF-logo.png"
            alt="RAF Logo"
            width={80}
            height={80}
            className="rounded-lg border border-gray-200"
          />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              RAFFI
            </h1>
            <p style={{ color: "#1f2937", fontSize: 14, fontWeight: 600, marginTop: 2 }}>
              Field CTO & Account Technical Leader · IBM Financial Services
            </p>
            <p className="text-gray-600">
              builder, and a few things in between.
            </p>
          </div>
        </div>

        {/* Bio Section */}
        <div
          className="bg-white p-6 shadow-sm"
          style={{ border: "1px solid #b9c7d9", borderRadius: 6 }}
        >
          <h2
            className="text-lg font-semibold text-gray-900 mb-3 border-b-2 border-blue-400 pb-1 inline-block"
          >
            🌙 ABOUT
          </h2>
          {/* Lowercase and short on purpose: say less, leave the rest to be found. */}
          <p className="text-gray-700 leading-relaxed">
            music runs through most of it: co&#8209;founding indify, the BADCOMPANY nights. i advise startups too.
          </p>
          <p style={{ color: "#374151", lineHeight: 1.625, marginTop: 12 }}>
            some of you knew me by another name. <OtherName />
          </p>
          <p style={{ color: "#374151", lineHeight: 1.625, marginTop: 12 }}>
            this desktop holds what i pick up along the way. some of it’s finished. some i’m still making and breaking. not everything is on the surface.
          </p>
          <a
            href="https://www.raffisourenkhatchadourian.com/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "inline-block", color: "#1d4ed8", marginTop: 12, fontSize: 14 }}
            className="tap-target hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            the day job ↗
          </a>
        </div>

        {/* Timeline, as on the about slide */}
        <div
          className="bg-white p-6 shadow-sm"
          style={{ border: "1px solid #b9c7d9", borderRadius: 6 }}
        >
          <h2
            className="text-lg font-semibold text-gray-900 mb-3 border-b-2 border-blue-400 pb-1 inline-block"
          >
            🗂️ RAF.TXT
          </h2>
          <dl style={{ display: "grid", gap: 14, margin: 0 }}>
            {[
              {
                name: "YesGoodMusic",
                years: "2011–2014",
                note: "Interviews with Logic (2011) and more. Coverage of Kendrick Lamar, Swedish House Mafia and Bon Iver.",
              },
              {
                name: "Colgate University",
                years: "2013–2017",
                note: "B.A. in Mathematical Economics, minor in Political Science. One spring night, the opening set for Jidenna and iLoveMakonnen. The tape’s around here somewhere.",
              },
              {
                name: "BADCOMPANY",
                years: "2018–2024",
                note: "Nights in NYC with friends. A childhood ticket business paid for the first decks.",
              },
              {
                name: "Research",
                years: "2024–present",
                note: "AI agents, output drift and replayable systems.",
              },
            ].map((entry) => (
              <div key={entry.name}>
                <dt style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 8 }}>
                  <strong style={{ color: "#111827" }}>{entry.name}</strong>
                  <span style={{ color: "#4b5563", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>{entry.years}</span>
                </dt>
                <dd style={{ margin: "2px 0 0", color: "#374151", lineHeight: 1.6 }}>{entry.note}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Contact Section */}
        <div
          className="bg-white p-6 shadow-sm"
          style={{ border: "1px solid #b9c7d9", borderRadius: 6 }}
        >
          <h2
            className="text-lg font-semibold text-gray-900 mb-3 border-b-2 border-blue-400 pb-1 inline-block"
          >
            📧 CONTACT
          </h2>
          <div className="space-y-2">
            <p className="text-gray-700">
              <span className="font-semibold">Email:</span>{" "}
              <a
                href="mailto:raffi@notgoodcompany.com"
                className="text-blue-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
              >
                raffi@notgoodcompany.com
              </a>
            </p>
            <p className="text-gray-700">
              <span className="font-semibold">Location:</span> Brooklyn, NY
            </p>
          </div>
        </div>

        {/* AI Summit Keynote Embed */}
        <div className="bg-white p-6 shadow-sm" style={{ border: "1px solid #b9c7d9", borderRadius: 6 }}>
          <h3
            className="text-lg font-semibold text-gray-900 mb-3 border-b-2 border-blue-400 pb-1 inline-block"
          >
            🌀 BANKING ON AI AGENTS · AI SUMMIT 2024
          </h3>
          <p className="text-gray-600 mb-3">
            Finance stage at Javits Center NYC - Dec 14, 2024
          </p>
          <div className="w-full">
            <div style={{ padding: "56.25% 0 0 0", position: "relative" }}>
              <iframe
                src="https://player.vimeo.com/video/1047612862?badge=0&autopause=0&player_id=0&app_id=58479"
                loading="lazy"
                style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: 0 }}
                allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                title="Banking on AI Agents - Keynote @ AI Summit 12-14-24"
                className="rounded-lg border border-gray-200"
              />
            </div>
          </div>
        </div>

        {/* BADCO F/W Capsule Embed */}
        <div className="bg-white p-6 shadow-sm" style={{ border: "1px solid #b9c7d9", borderRadius: 6 }}>
          <h3
            className="text-lg font-semibold text-gray-900 mb-3 border-b-2 border-blue-400 pb-1 inline-block"
          >
            🎨 BADCO F/W CAPSULE - SCREENPRINTING AND HOSTING POP-UPS
          </h3>
          <p className="text-gray-600 mb-3">
            Bowery Showroom 2021-2023
          </p>
          <div className="w-full">
            <div style={{ padding: "56.25% 0 0 0", position: "relative" }}>
              <iframe
                src="https://player.vimeo.com/video/647500740?badge=0&autopause=0&player_id=0&app_id=58479"
                loading="lazy"
                style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: 0 }}
                allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                title="BADCOMPANY F/W 21-22 CAPSULE"
                className="rounded-lg border border-gray-200"
              />
            </div>
          </div>
        </div>
      </div>
    </WindowShell>
  )
}
