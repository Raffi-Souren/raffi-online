import { FEATURED_RAFS_CRATE, RAFS_CRATE } from "../data/audio-library"

// The two Feed The Streets cuts share one physical slot. Only the side
// loaded onto the platter joins the player's queue, even with shuffle on.
const dinner = RAFS_CRATE.find(track => track.id === "ftsv1dinner")
const late = RAFS_CRATE.find(track => track.id === "ftsv1latenightsnacc")
const front = dinner && late ? [dinner, ...FEATURED_RAFS_CRATE] : FEATURED_RAFS_CRATE
const back = dinner && late ? [late, ...FEATURED_RAFS_CRATE] : FEATURED_RAFS_CRATE

export function downtownSide(url: string) {
  if (dinner && late) {
    if (url === dinner.url) return "A"
    if (url === late.url) return "B"
  }
}

export function roomCrate(earned: boolean, face: "A" | "B") {
  if (!earned) return FEATURED_RAFS_CRATE
  return face === "A" ? front : back
}

// Lift the 12" over the crate rail before turning it towards the viewer.
// Swap the printed face edge-on to the slightly off-centre crate camera.
export function sleeveTurn(progress: number) {
  const edge = Math.min(1, Math.max(0, Math.min(progress, 1 - progress) / .25))
  const t = Math.min(1, Math.max(0, (progress - .25) * 2))
  const angle = Math.PI * t * t * (3 - 2 * t)
  const reach = Math.sin(angle)
  const rear = angle >= Math.PI / 2 - .115
  return {
    lift: edge * edge * (3 - 2 * edge),
    x: -.02 * reach, z: .156 * reach,
    yaw: rear ? angle - Math.PI : angle, rear,
  }
}
