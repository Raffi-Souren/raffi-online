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

const unit = n => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0

/** Player-only acoustics. The gearbox supplies the pitch drop. A brief
 * pressure pulse marks each shift or hard lift, even if a slow display
 * missed the 90 ms torque cut. Nothing here writes to the car or its clock. */
export function driveSound(car, profile, note, time, last = null, pavement = car.pavement) {
  const speed = Math.hypot(car.speed || 0, car.lateral || 0)
  const pace = unit(speed / 44)
  const revs = unit((car.rpm - .2) / .8)
  const pressure = unit(car.brakePressure)
  const reverse = car.speed < -.5 && !car.brakeHold
  const pedal = unit(car.pedal ?? car.throttle)
  const load = car.shiftTimer > 0 || pressure ? 0 : reverse ? .48 : pedal
  const boost = car.boosting ? 1 : car.surge > 0 ? .32 : 0
  const gear = car.gear || 1
  const running = note.gain > 0
  const sporty = profile.voice === 'tuned' || profile.voice === 'touring'
  // A pause, remount or time jump must never sound like a gear change.
  if (!last || time < last.time || time - last.time > .25 ||
      Math.hypot(car.x - last.x, car.z - last.z) > 2 + 65 * (time - last.time)) last = null
  const shifted = last && last.gear !== gear && speed > 2
  const lift = last && last.pedal > .65 && pedal < .2 && revs > .45
  const up = shifted && gear > last.gear
  const pop = shifted || lift ? time : last?.pop ?? -Infinity
  const strength = shifted ? (up ? .32 : .15) : lift ? (sporty ? .23 : .085) : last?.strength ?? 0
  const vent = last?.boost === 1 && boost < 1 ? time : last?.vent ?? -Infinity
  const blowoff = Math.exp((vent - time) / .13)
  const thump = running ? strength * Math.exp((pop - time) / .036) : 0
  // Lateral load makes a low scrub before the higher, wavering howl of
  // sliding rubber. The pitch relaxes again as the driver catches the car.
  const corner = unit(Math.abs(car.angularVel || 0) * speed / 11)
  const scrub = unit(corner * .63 + Math.abs(car.lateral || 0) / 5 + pressure * .32 + unit(car.slip) * .55)
  const rolling = unit(speed / 9)
  const texture = .93 + .07 * Math.sin(time * 19) + .035 * Math.sin(time * 7)
  const concrete = unit(pavement)
  const crossing = last ? concrete - last.concrete : 0
  // Front and rear axles load separately. No clock or timers in physics.
  const curb = crossing && speed > .7 ? time : last?.curb ?? -Infinity
  const hit = curb === time ? Math.sqrt(Math.abs(crossing)) * (.35 + .65 * rolling) * (crossing > 0 ? 1 : .72) : last?.hit ?? 0
  const bump = hit * Math.exp((curb - time) / .047)
  const uneven = (.012 * (1 - revs) + unit(car.damage) * .024) * (Math.sin(14 * time) + .6 * Math.sin(23 * time))
  const hz = note.hz * (1 + boost * .065 + .09 * unit((speed / (car.handling?.topSpeed || 40) - 1) / .24))
  return {
    time, x: car.x, z: car.z, pedal, gear, boost, pop, strength, vent, concrete, curb, hit, bump,
    hz, exhaustHz: hz * (1 + uneven),
    cutoff: Math.min(3600, (profile.cutoff ?? 280) * .9 + hz * (1.4 + 3 * load) + 520 * boost),
    exhaust: note.gain * (.88 + .94 * load + .27 * boost) * (profile.voice === 'quiet' ? .44 : 1),
    roadHz: 185 + pace * 515 + scrub * 380 + 610 * concrete,
    road: rolling * (.026 + .115 * pace + .115 * scrub + .062 * concrete) * texture,
    seamHz: speed / 1.55,
    scrub: rolling * scrub,
    howlHz: (630 + 540 * unit(car.slip) + 125 * pace - 110 * concrete) * (.91 + .09 * texture),
    intakeHz: 540 + 880 * revs + 630 * boost + 1300 * blowoff,
    intake: running ? .06 * load * (.15 + revs) + .122 * boost + .19 * blowoff : 0,
    shiftHz: 102 + 250 * thump + 86 * revs,
    thump,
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

/** Rubber catching and releasing excites a narrow wavering resonance under
 * the broad squeal. Wheel slip sets the pitch, ground speed the energy.
 * A rough sidewalk scatters more of it into the high band. */
export function skidSound(config, car, time = 0, pavement = car.pavement) {
  const edge = tireSqueal(config, car.slip)
  const speed = Math.hypot(car.speed || 0, car.lateral || 0)
  const energy = edge.gain * unit((speed - .8) / 8)
  const concrete = unit(pavement)
  const wander = Math.sin(22 * time + .7 * Math.sin(9 * time)) + .46 * Math.sin(37 * time)
  return {
    q: edge.q,
    hz: edge.hz + 170 * concrete + 32 * wander,
    gain: energy * (.78 + .18 * concrete),
    toneHz: 615 + 380 * unit(car.slip) + 175 * unit(speed / 33) - 95 * concrete + 24 * wander,
    toneGain: energy * (1.96 - .65 * concrete) * (1 + .085 * wander),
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

/** A passing scrape has more sheet metal and less bass than a direct hit.
 * Orient the sound for the camera, classify the contact in chassis space. */
export function driverCrash({ speed, dx = 0, dz = 0, yaw = 0, metal = false, mass = 1400 }, earYaw = yaw) {
  if (!(speed > 2)) return []
  const flank = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw))
  const pan = -.65 * (dx * Math.cos(earYaw) - dz * Math.sin(earYaw))
  const rate = Math.max(.74, Math.min(1.15, (1400 / mass) ** .23))
  const glance = flank > .74 && speed < 9
  const gain = Math.min(1.6, .55 + speed / 14)
  const hits = [{ id: crashSound(speed).id, pan, gain: gain * (glance ? .55 : 1), rate }]
  if (glance) hits.push({ id: 'panel-drag', pan, gain, rate: rate * (metal ? 1 : .82) })
  else if (speed > 5) hits.push({ id: 'body-rattle', pan, gain: gain * (metal ? .9 : .55), rate })
  if (speed > 13) hits.push({ id: 'glass', pan, gain: Math.min(1.2, speed / 18), rate: 1 })
  return hits
}

/** Two hands on the wheel of a siren: a long wail, or a quick yelp close in. */
export function sirenPitch(time, { yelp = false, phase = 0 } = {}) {
  const rate = yelp ? 3.1 : .27
  const u = ((time * rate + phase) % 1 + 1) % 1
  const rise = u < .5 ? u * 2 : 2 - u * 2
  return 640 + (yelp ? 620 : 700) * (rise * rise * (3 - 2 * rise))
}

/** The solver's normal points away from contact. Only relative motion along
 * the panel makes friction. Per-tick closing speed measures the pressure
 * holding the panels together after the initial blow. */
export function scrapeSound(vehicle, earYaw = vehicle?.yaw || 0) {
  const silent = { gain: 0, hz: 1200, q: 2.2, pan: 0 }
  const other = vehicle?.lastCollider
  if (vehicle?.kind !== 'car' || !vehicle.stuckFrames || other?.tag === 'pedestrian') return silent
  const yaw = vehicle.yaw || 0
  const nx = vehicle.lastNormalX || 0, nz = vehicle.lastNormalZ || 0
  const vx = Math.sin(yaw) * vehicle.speed + Math.cos(yaw) * (vehicle.lateral || 0) - (other?.vx || 0)
  const vz = Math.cos(yaw) * vehicle.speed - Math.sin(yaw) * (vehicle.lateral || 0) - (other?.vz || 0)
  const along = nx || nz ? Math.abs(vz * nx - vx * nz) : Math.hypot(vx, vz)
  if (!(along > 1.5)) return silent

  const pace = unit((along - 1.5) / 20)
  const pressure = Math.sqrt(unit((vehicle.lastImpact ?? .2) / .45))
  const metal = other?.tag === 'vehicle'
  // Each seam catches, then releases. Short and long grains share the
  // physics clock so a frame drawn twice doesn't advance the pattern.
  const ticks = vehicle.stuckFrames
  const grit = n => ((Math.imul(n, 0x85ebca6b) ^ Math.imul(n, 0xc2b2ae35)) >>> 0) / 0xffffffff
  const grain = .6 * grit(ticks >> 1) + .4 * grit(ticks >> 3)
  const bite = .26 * Math.exp(-ticks / 9) + grain
  return {
    gain: Math.min(.2, Math.sqrt(pace) * (.09 + .15 * pressure) * (.62 + .7 * bite)),
    hz: (metal ? 1230 : 860) + 960 * pace + 380 * pressure + 730 * bite,
    q: (metal ? 2.6 : 1.5) + grain,
    pan: .65 * (nx * Math.cos(earYaw) - nz * Math.sin(earYaw)),
  }
}
