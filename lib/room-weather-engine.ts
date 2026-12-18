// NOAA METAR weather groups use RA for rain, DZ for drizzle. Accept showers,
// thunderstorms and mixtures. Nearby (VC) showers don't mean wet glass here.
export function centralParkRain(reports: unknown, now: number): boolean {
  if (!Array.isArray(reports)) return false
  const report = reports.find(row => row?.icaoId === "KNYC")
  if (typeof report?.wxString !== "string" || !Number.isFinite(report.obsTime)) return false
  const age = now - report.obsTime * 1000
  if (age < -5 * 60_000 || age > 2 * 60 * 60_000) return false
  return report.wxString.split(/\s+/).some((group: string) =>
    /^[+-]?(?:SH|TS|FZ)?(?:SN|PL|GR|GS)*(?:RA|DZ)(?:SN|PL|GR|GS)*$/.test(group),
  )
}

// Each approaching car sweeps a small pool of light across the sill as it
// passes the bridge arch. Fade before handing off to the next pair of lamps.
export function passingLight(progress: number) {
  const offset = (progress - 0.5) / 0.04
  if (Math.abs(offset) >= 1) return 0
  return (1 - offset * offset) ** 2
}
