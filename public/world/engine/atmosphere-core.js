// Grade IDs remain the radio, save and mission contract. The hour changes
// the light within dusk without introducing a fourth outdoor grade.
const DAY = {
  skyTop: '#347cb7', skyBottom: '#d2e6ef', fogColor: '#b1cbdc', waterColor: '#286882',
  post: { exposure: 1.04, saturation: 1.055, bloomStrength: 0.075 },
  lighting: { sun: 4.56, sky: 1.02, env: 0.71, disk: 4.0 },
}
const GOLD = {
  skyTop: '#4771ac', skyBottom: '#ffc181', fogColor: '#e3a68a', ambient: '#847ea1',
  key: '#ffcd8b', keyDir: { x: 0.84, y: -0.27, z: 0.47 }, shadowTint: '#293865',
  waterColor: '#2d6076', post: { exposure: 1.13, saturation: 1.11, contrast: 1.16, bloomStrength: 0.16 },
  lighting: { sun: 5.35, sky: 1.13, env: 0.76, disk: 5.1 },
}
const BLUE = {
  skyTop: '#223678', skyBottom: '#ed8e80', fogColor: '#8e86ad', ambient: '#5a699a',
  key: '#ffc293', keyDir: { x: 0.88, y: -0.115, z: 0.46 }, shadowTint: '#202655',
  waterColor: '#1c496c', post: { exposure: 1.07, saturation: 1.11, contrast: 1.14, bloomStrength: 0.18 },
  lighting: { sun: 1.35, sky: 1.24, env: 0.73, disk: 0.45 },
}
const NIGHT = {
  skyTop: '#0e1d3d', skyBottom: '#473e66', fogColor: '#333453', ambient: '#5a6990',
  key: '#acd1ff', shadowTint: '#111937', waterColor: '#102840',
  post: { exposure: 1.06, saturation: 1.10, contrast: 1.15, bloomStrength: 0.255 },
  lighting: { sun: 0.68, sky: 0.87, env: 0.54, disk: 0.32 },
}

export function cityGrade(base, id, blue = false) {
  const light = id === 'dusk' ? (blue ? BLUE : GOLD) : id === 'night' ? NIGHT : id === 'haze' ? DAY : null
  if (!light) return base
  return { ...base, ...light, post: { ...base.post, ...light.post } }
}

const unit = value => Math.min(1, Math.max(0, value))

// Every radio station brings its own light, so a new one can be asked for at
// any moment. Nothing on screen may jump: turning back retraces the fade, and
// any other light waits for the one that is arriving.
export function askForLight(grade, id) {
  grade.next = null
  if (grade.target === id) return
  const fading = grade.blend < 1
  if (fading && grade.current !== id) {
    grade.next = id
    return
  }
  grade.current = grade.target
  grade.target = id
  grade.blend = fading ? 1 - grade.blend : 0
}

export function fadeLight(grade, amount, apply) {
  if (grade.blend >= 1) return
  grade.blend = unit(grade.blend + amount)
  apply(grade.target, grade.blend, grade.current)
  if (grade.blend < 1) return
  grade.current = grade.target
  if (grade.next) askForLight(grade, grade.next)
}
export function blueHour(hour, minute = 0, leavingDusk = false) {
  // The 20:00 fade starts from the last blue sky. Avoid a flash of the
  // earlier orange grade on the very first frame of the night transition.
  if (leavingDusk && hour >= 20) return 1
  if (hour < 18 || hour >= 20) return 0
  const t = unit((hour - 18 + minute / 60 - 0.4) / 0.6)
  return t * t * (3 - 2 * t)
}

/** The blue a dusk already on screen keeps until its fade is over, or null when the clock decides. */
export function heldBlue(shown, t) {
  const dusk = shown?.enabled && (shown.id === 'dusk' || (shown.fromId === 'dusk' && shown.t < 1))
  return dusk && t < 1 ? shown.blue : null
}

// Strengths cross-fade alongside the same authored grade transition used by
// the player. Rain is visual only. Entering a building shuts off every layer.
export function outdoorLight(id, fromId, t, blue, enabled) {
  const mix = unit(t)
  const weight = target => Number((fromId || id) === target) * (1 - mix) + Number(id === target) * mix
  const night = weight('night'), dusk = weight('dusk')
  const cool = dusk * unit(blue)
  return {
    night: enabled ? night : 0,
    golden: enabled ? dusk - cool : 0,
    blue: enabled ? cool : 0,
    rain: enabled ? night * night : 0,
    lamps: night + dusk * 0.5 + weight('mainframe') + (enabled ? 0.31 * cool : 0),
  }
}

// Small linear-light gains leave the brightest surfaces and neutral signage
// close to white. Fade towards a common grade along the district boundaries.
const TINT = {
  heights: [0.115, 0.027, -0.045], downtown: [-0.08, 0.023, 0.125],
  strip: [0.099, -0.046, 0.152], yards: [0.155, 0.004, -0.105],
  bowl: [-0.043, 0.068, 0.03],
}
const NEUTRAL = [0, 0, 0]
export function districtLook(id, bounds, x, z) {
  if (!bounds || !Object.hasOwn(TINT, id)) return NEUTRAL
  const inward = Math.min(x - bounds.minX, bounds.maxX - x, z - bounds.minZ, bounds.maxZ - z)
  if (!(inward > 0)) return NEUTRAL
  if (inward >= 16) return TINT[id]
  return TINT[id].map(component => component * inward / 16)
}
