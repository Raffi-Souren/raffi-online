import { cinematicQuality } from './quality-core.js'

const SHARP = ['Sharp']
const STILL = ['Sharp', 'Portrait']
const ALL = ['Sharp', 'Portrait', 'Pan']

/** The phone starts sharp. Pan simulates a slow shutter as the camera
 * sweeps sideways around Raf, even though the scene itself is paused. */
export function photoLenses(tier, reducedMotion) {
  if (!cinematicQuality(tier).lens) return SHARP
  return reducedMotion ? STILL : ALL
}

/** Only the dedicated phone camera carries a focus distance and lens.
 * Recheck the tier at render time, including when auto quality steps down. */
export function lensIndex(tier, reducedMotion, photo) {
  if (!Number.isFinite(photo?.focus) || photo.focus <= 0) return 0
  return Math.max(0, photoLenses(tier, reducedMotion).indexOf(photo.lens))
}

/** The environment supplies the broad gloss. Only outdoor puddles need a
 * second image of nearby traffic and storefronts. */
export function reflectionAmount({ tier, interior, rain }) {
  if (!cinematicQuality(tier).reflections || interior || !Number.isFinite(rain)) return 0
  return Math.min(1, Math.max(0, rain))
}
