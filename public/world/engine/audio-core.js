/** Browser-independent audio preferences and distance-based footstep cadence. */
export function normalizeVolume(value, fallback = 1) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '' || (typeof value === 'string' && !value.trim())) return fallback
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback
}
/** Engine pitch follows revs. Single-speed rides still use road speed. */
export function vehicleMotorSignature(profile = {}, speed = 0, throttle = 0, vehicle = null) {
  const velocity = Number.isFinite(speed) ? Math.min(60, Math.abs(speed)) : 0
  const revs = Number.isFinite(vehicle?.rpm) ? Math.max(0, Math.min(1, (vehicle.rpm - .2) / .8)) : null
  const pitch = revs === null ? velocity : revs * (vehicle.handling?.topSpeed ?? 35)
  const shifting = vehicle?.shiftTimer > 0
  const load = !shifting && Number.isFinite(throttle) ? Math.max(0, Math.min(1, throttle)) : 0
  const gain = (profile.gain ?? .04) + Math.min(.025, velocity * .0015)
  return {
    hz: (profile.idleHz ?? 35) + pitch * (profile.speedHz ?? 4) + load * (profile.throttleHz ?? 8),
    cutoff: (profile.cutoff ?? 280) + load * 180,
    gain: vehicle?.damage >= 1 ? 0 : gain * (shifting ? .55 : 1),
    wave: profile.wave === 'triangle' ? 'triangle' : 'sawtooth',
  }
}

/** The same band of seeded noise follows the tires through a slide. */
export function tireSqueal(config = {}, slip = 0) {
  const amount = Number.isFinite(slip) ? Math.max(0, Math.min(1, slip)) : 0
  const threshold = config.slipThreshold ?? .42
  return {
    hz: (config.baseHz ?? 1800) - 150 + amount * 450,
    q: config.noiseQ ?? 7.5,
    gain: amount > threshold ? .18 * (amount - threshold) / (1 - threshold) : 0,
  }
}

/** Urethane on concrete, a wheel scrub or the narrower ring of a truck on metal. */
export function skateContactSound(sfx, board) {
  const key = board.grinding ? 'skate-grind' : board.powerslide ? 'skate-slide' : 'skate-roll'
  const tone = sfx[key]
  const speed = Number.isFinite(board.speed) ? Math.abs(board.speed) : 0
  const pace = Math.min(1, speed / (board.handling?.topSpeed ?? 14.5))
  return {
    hz: tone.bpf + (board.grinding ? 280 * pace : 0),
    q: tone.q,
    gain: board.boardAirborne || speed < .1 ? 0 : tone.gain * Math.sqrt(pace),
  }
}

export function stepFootsteps(previous, player, enabled, config) {
  const fresh = { x: player.x, z: player.z, distance: 0, total: previous?.total || 0 }
  if (!Number.isFinite(player.x) || !Number.isFinite(player.z)) return { state: null, count: 0 }
  if (!previous || !enabled) return { state: fresh, count: 0 }
  const travel = Math.hypot(player.x - previous.x, player.z - previous.z)
  if (travel > config.teleportThreshold) return { state: fresh, count: 0 }
  const stride = Math.abs(player.speed || 0) > config.runSpeed ? config.runStride : config.walkStride
  const accumulated = previous.distance + travel
  const count = Math.min(4, Math.floor(accumulated / stride))
  return { state: { ...fresh, distance: accumulated % stride, total: fresh.total + count }, count }
}

/**
 * No two steps alike: each footfall gets its own loudness, pitch and
 * brightness, a little to the side of the foot that landed, and running
 * lands harder and brighter than walking. Deterministic per step index.
 */
export function stepVariation(index, { speed = 0, foot = null, runSpeed = 4.2 } = {}) {
  const hash = (salt) => {
    let x = Math.imul((index | 0) + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35)
    x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12
    return ((x >>> 0) % 10007) / 10006
  }
  const run = Math.max(0, Math.min(1, ((speed || 0) - 2.6) / Math.max(0.1, runSpeed - 2.6)))
  const side = foot === 'l' ? -1 : foot === 'r' ? 1 : index % 2 ? 1 : -1
  return {
    run,
    gain: (0.82 + hash(1) * 0.3) * (1 + run * 0.45),
    rate: 0.94 + hash(2) * 0.12 - run * 0.04,
    bright: (0.86 + hash(3) * 0.28) * (1 + run * 0.25),
    pan: side * 0.12,
  }
}

/**
 * BADCO FM plays real mixes through the desktop's player. Only a World
 * embedded in the desktop has that player; on its own page, or while a story
 * scene owns the music, the station's synth plays instead.
 */
export function hostPlaysStation(station, { hosted = false, storyPlayingMusic = false } = {}) {
  return !!station?.hostMixes && hosted && !storyPlayingMusic
}

/**
 * A smooth reading of a coarse clock. Browsers move the audio clock in blocks
 * (a few milliseconds, more on some phones), so a beat read straight off it
 * stutters. This runs the last reading on with the frame clock and eases
 * toward each new block; it never steps back for jitter, and only follows the
 * clock outright on a real jump (a resume, a stall). Times in seconds;
 * `anchor` is the previous result's (null to start).
 */
export function smoothClock(anchor, reported, now, { snap = 0.08, pull = 0.08 } = {}) {
  if (!anchor || !Number.isFinite(anchor.time) || !Number.isFinite(reported)) return { time: reported, anchor: { time: reported, at: now } }
  const predicted = anchor.time + Math.max(0, now - anchor.at)
  const error = reported - predicted
  if (Math.abs(error) > snap) return { time: reported, anchor: { time: reported, at: now } }
  const time = Math.max(anchor.time, predicted + error * pull)
  return { time, anchor: { time, at: now } }
}

/**
 * Where a sound in the street sits for you: quieter with distance (gone at
 * `reach`), off to its side, and duller the further it has come. `yaw` is the
 * way the camera looks.
 */
export function placeSound(source, listener, reach = 80) {
  const dx = source.x - listener.x, dz = source.z - listener.z
  const distance = Math.hypot(dx, dz)
  const near = Math.max(0, 1 - distance / reach)
  if (!near) return null
  const side = distance > .5 ? (dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)) / distance : 0
  return {
    gain: near * near * (3 - 2 * near) * .75 + near * .25,
    // Facing +z, +x is on your left.
    pan: -side * .85 * Math.min(1, distance / 6),
    bright: .35 + .65 * near,
  }
}

/** Which crash that was, by how hard. */
export function crashSound(speed) {
  if (!(speed > 1.2)) return null
  if (speed < 3.5) return { id: 'crash-tap', gain: .5 + speed * .12 }
  if (speed < 9) return { id: 'car-hit', gain: Math.min(1.2, .5 + speed / 12) }
  if (speed < 15) return { id: 'crash', gain: Math.min(1.5, .5 + speed / 14) }
  return { id: 'crash-heavy', gain: Math.min(1.5, .7 + speed / 30) }
}

/** Two hands on the wheel of a siren: a long wail, or a quick yelp close in. */
export function sirenPitch(time, { yelp = false, phase = 0 } = {}) {
  const rate = yelp ? 3.1 : .27
  const u = ((time * rate + phase) % 1 + 1) % 1
  const rise = u < .5 ? u * 2 : 2 - u * 2
  return 640 + (yelp ? 620 : 700) * (rise * rise * (3 - 2 * rise))
}

/** Metal dragged along a wall or another car: by how fast, and only while it touches. */
export function scrapeSound(vehicle) {
  const touching = vehicle?.stuckFrames > 1 && vehicle.kind === 'car'
  const speed = touching ? Math.hypot(vehicle.speed || 0, vehicle.lateral || 0) : 0
  return { gain: speed > 1.5 ? Math.min(.2, .03 + speed * .012) : 0, hz: 900 + Math.min(20, speed) * 85, q: 2.2 }
}
