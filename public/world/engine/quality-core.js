/**
 * RAFFI WORLD — automatic graphics quality, pure rules.
 *
 * Auto mode aims for the best picture the device holds at a steady frame
 * rate. It starts from what the GPU looks like, then a governor watches frame
 * times: when frames run long it first lowers the render resolution a step at
 * a time, and only then drops a tier; when frames have been short for a
 * while it raises resolution back, then tries the next tier up. A session
 * ceiling prevents oscillation. Only a measured speedup justifies saving it.
 * No browser, storage or renderer effects here.
 */

export const TIERS = ['performance', 'balanced', 'high', 'ultra']

// Resolve the *active* tier, including each change the governor makes. An
// absent tier (early boot) must never opt a small device into a shader.
const CITY_TIERS = TIERS.map((_, details) => Object.freeze({
  details, atmosphere: details > 0, lens: details >= 2, reflections: details >= 2,
}))
export function cinematicQuality(tier) {
  return CITY_TIERS[TIERS.indexOf(tier)] || CITY_TIERS[0]
}

// The park has its own WebGL canvas. Honor the city's current pixel budget
// (including Auto's last measured scale) while the city itself is paused.
export function courtBuffer(width, height, density, quality) {
  const ratio = Math.min(density, 1.5, quality.pixelRatio,
    Math.sqrt(quality.maxPixels / Math.max(1, width * height))) * (quality.scale ?? 1)
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
    shadows: quality.shadowSize > 0,
  }
}

// Test the swept depth of a caster, not just the caster itself. A ray
// travelling towards the camera can cast into every nearer slice and vice
// versa. Allow the CSM shader's half fade (0.25 * split² / 2) plus four
// metres for filtering, small prop motion and movement between shadow ticks.
export function canShadowCascade(depth, radius, travel, span, start, end) {
  const near = span * (start - 0.125 * start * start)
  const far = span * (end + 0.125 * end * end)
  if (travel <= 0 && depth + radius + 4 < near) return false
  if (travel >= 0 && depth - radius - 4 > far) return false
  return true
}

export const GOVERNOR = {
  /** Frames to ignore after any change: shader compiles and resizes. */
  warmup: 90,
  /** Exponential average weight per frame. */
  alpha: 0.06,
  /** Average frame time (ms) that counts as too slow (under ~48 fps). */
  slowMs: 21,
  /** Below this the frame has room to spare (a steady 60 fps or better). */
  fastMs: 17.6,
  /** Seconds of steady fast frames before trying for more. */
  fastHold: 6,
  /** Seconds frames must stay slow before anything is lowered: one hitch is not a trend. */
  slowHold: 1,
  /** One very long frame counts as this long at most. */
  frameCap: 100,
  /** Seconds between any two changes. */
  cooldown: 2.5,
  /** A probe that turns slow within this many seconds is undone. */
  probeWindow: 8,
  /** A stable 30 Hz display can sit near 33 ms even on an empty page. */
  pacedMaxMs: 35,
  /** Minimum reduction in frame time to carry a limit across sessions. */
  minGain: 0.08,
  minScale: 0.7,
  scaleStep: 0.1,
}

const index = (tier) => Math.max(0, TIERS.indexOf(tier))
const PACE_FRAMES = 60

/**
 * What kind of GPU a WebGL renderer string describes. Software renderers are
 * what headless CI and some locked-down machines use; they get the lightest
 * tier and stay there.
 */
export function classifyGpu(renderer = '', { mobile = false } = {}) {
  const name = String(renderer).toLowerCase()
  if (/swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen|lavapipe/.test(name)) return 'software'
  if (mobile) {
    // Recent Apple and Adreno 7xx parts are console-class; the rest are not.
    if (/apple (a1[5-9]|m\d)|apple gpu|adreno.{0,12}7\d\d|adreno.{0,12}8\d\d/.test(name)) return 'mobile-high'
    return 'mobile'
  }
  if (/nvidia|geforce|quadro|rtx|gtx|radeon (rx|pro|vii)|radeon\(tm\) (rx|pro)|\brx \d{3,4}|arc\(tm\) a|intel.{0,12}arc|apple m\d (pro|max|ultra)/.test(name)) return 'discrete'
  if (/apple m\d|apple gpu/.test(name)) return 'apple'
  if (/intel|uhd|iris|radeon\(tm\) graphics|radeon graphics|vega \d|mali|adreno|powervr/.test(name)) return 'integrated'
  return 'unknown'
}

/** Where auto mode starts, and the highest tier it may ever try. */
export function startPlan(gpuClass) {
  switch (gpuClass) {
    case 'software': return { tier: 'performance', ceiling: 'performance' }
    case 'mobile': return { tier: 'performance', ceiling: 'balanced' }
    case 'mobile-high': return { tier: 'balanced', ceiling: 'high' }
    case 'discrete': return { tier: 'high', ceiling: 'ultra' }
    case 'apple': return { tier: 'high', ceiling: 'ultra' }
    case 'integrated': return { tier: 'balanced', ceiling: 'high' }
    default: return { tier: 'balanced', ceiling: 'ultra' }
  }
}

/** Applies a ceiling learned on this device in an earlier visit. */
export function applyLearnedCeiling(plan, learned) {
  if (!TIERS.includes(learned)) return plan
  const ceiling = TIERS[Math.min(index(plan.ceiling), index(learned))]
  return { tier: TIERS[Math.min(index(plan.tier), index(ceiling))], ceiling }
}

/** Discard old, unverified records and periodically try the GPU's own plan again. */
export function readLearnedCeiling(saved, renderer, now) {
  if (!renderer || saved?.renderer !== renderer || !Number.isFinite(saved.at)) return null
  const age = now - saved.at
  return age >= 0 && age < 7 * 86400000 && TIERS.includes(saved.ceiling) ? saved.ceiling : null
}

export function createGovernor({ tier, ceiling, scale = 1 }) {
  return {
    tier, ceiling, scale, average: 16.7, samples: 0,
    fastFor: 0, slowFor: 0, lastChange: -Infinity, probe: null,
    recent: new Float64Array(PACE_FRAMES), baseline: null, pacedMs: null, learned: null,
  }
}

// Sample only at resolution probes and once per second at 30 Hz while capped.
// Trim the outer 10% on each side so one delayed frame (and its short
// successor) cannot disguise a cap. Frequent missed frames still fail the
// spread check, even if their average happens to be 33 ms.
function steadyInterval(governor) {
  if (governor.samples < PACE_FRAMES) return null
  const sorted = governor.recent.slice().sort()
  const trim = PACE_FRAMES / 10
  const middle = sorted.subarray(trim, PACE_FRAMES - trim)
  if (middle[middle.length - 1] - middle[0] > 8) return null
  return middle.reduce((sum, ms) => sum + ms, 0) / middle.length
}

/**
 * Feeds one frame. `frameMs` is the time since the previous frame; `now` is
 * seconds. Returns null, or the change to make: { scale } or { tier, scale }.
 * The governor state is updated to match the change it returns.
 */
export function stepGovernor(governor, frameMs, now, tuning = GOVERNOR) {
  if (!(frameMs > 0) || frameMs > 1000) return null
  const credited = Math.min(frameMs, tuning.frameCap)
  const delta = credited - governor.average
  governor.average += delta * tuning.alpha
  governor.recent[governor.samples % PACE_FRAMES] = frameMs
  if (++governor.samples < tuning.warmup) return null
  // Once two smaller buffers failed to improve a steady cadence, leave
  // resolution alone until frame times actually move away from that cadence.
  if (governor.pacedMs !== null) {
    if (governor.samples % (PACE_FRAMES / 2) !== 0) return null
    const pace = steadyInterval(governor)
    if (pace !== null && Math.abs(pace - governor.pacedMs) < 2) return null
    governor.pacedMs = null
  }
  governor.fastFor = governor.average < tuning.fastMs ? governor.fastFor + credited / 1000 : 0
  governor.slowFor = governor.average > tuning.slowMs ? governor.slowFor + credited / 1000 : 0
  const slow = governor.slowFor >= tuning.slowHold
  // A tier that was being tried and could not hold goes back, and becomes the limit.
  if (governor.probe && slow && now - governor.probe.at <= tuning.probeWindow) {
    const back = governor.probe.from
    governor.ceiling = back
    governor.probe = null
    return change(governor, { tier: back, scale: 1 }, now)
  }
  if (governor.probe && now - governor.probe.at > tuning.probeWindow) governor.probe = null
  if (now - governor.lastChange < tuning.cooldown) return null
  if (slow) {
    if (governor.scale === 1) governor.baseline = { average: governor.average, pace: steadyInterval(governor) }
    // Recheck at the floor too, but avoid sorting every frame on slow devices.
    const atFloor = governor.scale <= tuning.minScale + 1e-6 && governor.tier === TIERS[0]
    if (atFloor && governor.samples % (PACE_FRAMES / 2) !== 0) return null
    if (governor.baseline?.pace != null && governor.scale <= 1 - 2 * tuning.scaleStep) {
      const pace = steadyInterval(governor)
      if (pace !== null && pace <= tuning.pacedMaxMs && Math.abs(pace - governor.baseline.pace) < 1.5) {
        governor.pacedMs = pace
        return change(governor, { scale: 1 }, now)
      }
    }
    if (governor.scale > tuning.minScale + 1e-6) return change(governor, { scale: round(Math.max(tuning.minScale, governor.scale - tuning.scaleStep)) }, now)
    if (index(governor.tier) > 0) {
      const lower = TIERS[index(governor.tier) - 1]
      // CPU contention or an external frame cap can survive every scale
      // change. Keep those decisions local to this visit.
      governor.ceiling = TIERS[Math.min(index(governor.ceiling), index(lower))]
      if (governor.baseline && governor.average <= governor.baseline.average * (1 - tuning.minGain)) governor.learned = lower
      return change(governor, { tier: lower, scale: 1 }, now)
    }
    return null
  }
  if (governor.fastFor < tuning.fastHold) return null
  if (governor.scale < 1 - 1e-6) return change(governor, { scale: round(Math.min(1, governor.scale + tuning.scaleStep)) }, now)
  if (index(governor.tier) < index(governor.ceiling)) {
    governor.probe = { from: governor.tier, at: now }
    return change(governor, { tier: TIERS[index(governor.tier) + 1], scale: 1 }, now)
  }
  return null
}

function change(governor, next, now) {
  if (next.tier) governor.tier = next.tier
  if (next.scale === 1) governor.baseline = null
  governor.scale = next.scale
  governor.lastChange = now
  governor.samples = 0
  governor.fastFor = 0
  governor.slowFor = 0
  governor.average = 16.7
  return next
}

const round = (value) => Math.round(value * 100) / 100
