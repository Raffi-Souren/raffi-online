import { unstable_cache } from "next/cache"
import { NextResponse } from "next/server"
import { centralParkRain } from "@/lib/room-weather-engine"

export const dynamic = "force-dynamic"

// One shared Central Park report. No visitor location, device data or credentials
// leave the server, and a station outage can't delay the room reveal.
const observation = unstable_cache(async () => {
  const response = await fetch("https://aviationweather.gov/api/data/metar?ids=KNYC&format=json", {
    headers: { "User-Agent": "raffi.computer/room-weather (https://raffi.computer)" },
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  })
  return response.ok && response.status !== 204 ? response.json() : null
}, ["room-knyc-v1"], { revalidate: 600 })

export async function GET() {
  const report = await observation().catch(() => null)
  return NextResponse.json({ rain: centralParkRain(report, Date.now()) }, {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
  })
}
