// East River Landing. Metres, seconds and radians. No city or save mutations.
const clamp = (a, b, x) => Math.max(a, Math.min(b, x))
const approach = (x, to, rate, dt) => to + (x - to) * Math.exp(-rate * dt)
export const channel = [
  { x: 0, z: 244 }, { x: 38, z: 121 }, { x: -37, z: -8 },
  { x: -65, z: -126 }, { x: 15, z: -260 }, { x: 0, z: -417 },
]
export const species = ['Bluefish', 'Striped bass', 'Summer flounder']

export function createBoat() {
  return { x: 0, z: 320, yaw: 0, yawRate: 0, speed: 0, cruise: true,
    racing: true, gate: 0, elapsed: 0, best: null, turn: 0, flash: 0, time: 0 }
}

// Cruise control is the throttle. Sightseeing stays untimed even at full speed.
export function createCruise() {
  return { ...createBoat(), racing: false }
}

export function riverBearing(boat, target) {
  const angle = Math.atan2(boat.x - target.x, boat.z - target.z) - boat.yaw
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  if (Math.abs(turn) < .09) return '↑'
  if (Math.abs(turn) > Math.PI - .09) return '↓'
  if (Math.abs(turn) > Math.PI / 2) return turn > 0 ? '↙' : '↘'
  return turn > 0 ? '↖' : '↗'
}

// Drag anywhere on the water. The same thumb can bank and accelerate.
export function riverDrag(dx, dy, width) {
  const travel = clamp(50, 96, width * .17)
  return { steer: Math.sign(dx) * clamp(0, 1, (Math.abs(dx) - 6) / travel) || 0,
    throttle: dy < -32 ? 1 : dy > 32 ? -1 : 0 }
}

// A bank or the end of the channel turns the boat back into open water.
// The propeller can still turn the hull at idle. No reverse-camera flip.
export function stepBoat(boat, { steer = 0, throttle = 0, anchored = false }, dt) {
  const b = { ...boat }
  if (throttle !== 0 || anchored) b.cruise = false
  while (dt > 1e-8) {
    const h = Math.min(1 / 120, dt)
    dt -= h
    b.time += h
    b.flash = Math.max(0, b.flash - h)
    if (anchored) {
      b.yawRate = b.speed = 0
      continue
    }
    const target = throttle > 0 ? 22 : b.cruise ? 11 : 0
    b.speed = approach(b.speed, target, throttle < 0 ? 2.8 : target ? 1.06 : .43, h)
    if (b.speed < .01) b.speed = 0
    b.turn = Math.max(0, b.turn - h)
    let rudder = steer
    // Hands off on cruise, bank into a return trip before reaching the end
    // of the channel. Manual steering always takes the helm.
    if (!rudder && b.cruise && (Math.abs(b.z) > 520 || Math.abs(b.x) > 86)) {
      const home = Math.atan2(b.x, b.z) - b.yaw
      rudder = -2 * Math.atan2(Math.sin(home), Math.cos(home))
    }
    b.yawRate = approach(b.yawRate, -clamp(-1, 1, rudder) * (1.43 - .027 * b.speed), 5, h)
    b.yaw += b.yawRate * h
    const x = b.x - Math.sin(b.yaw) * b.speed * h
    const z = b.z - Math.cos(b.yaw) * b.speed * h
    b.x = clamp(-118, 118, x)
    b.z = clamp(-553, 553, z)
    if (b.x !== x || b.z !== z) {
      b.yaw = Math.atan2(b.x !== x ? -Math.sin(b.yaw) : Math.sin(b.yaw),
        b.z !== z ? -Math.cos(b.yaw) : Math.cos(b.yaw))
      b.turn = 1.5
      b.speed *= .64
      b.yawRate = 0
    }
    if (!b.racing) continue
    if (b.gate > 0 && b.gate < channel.length) b.elapsed += h
    const mark = channel[b.gate]
    if (mark && Math.abs(b.z - mark.z) <= 5 && Math.abs(b.x - mark.x) < 16) {
      b.gate++
      b.flash = 1.45
      if (b.gate === channel.length) b.best = Math.min(b.best ?? Infinity, b.elapsed)
    }
  }
  return b
}

// Fishing spots reward looking at the shoreline. Under either span, the
// striped bass work the shade. Out along the piers, flounder hug the bottom.
export function fishingSpot({ x, z }) {
  if (Math.abs(x) > 77) return 2
  return Math.min(Math.abs(z - 100), Math.abs(z + 390)) < 66 ? 1 : 0
}

// Aim into the habitat, well clear of the bank. The piers line up with the
// jetties in river-banks.js so the cue leads to something visible.
const fishingMarks = [
  ...[100, -390].map(z => ({ x: 0, z, spot: 1 })),
  ...[320, 198, 0, -230, -490].map(z => ({ x: 0, z, spot: 0 })),
  ...[-526, -304, -102, 26, 218, 424].map(z => ({ x: 95, z, spot: 2 })),
  ...[-475, -205, -43, 184, 337, 515].map(z => ({ x: -95, z, spot: 2 })),
]
export function riverDestination(boat, book) {
  const here = fishingSpot(boat)
  // Leaving the landing, follow the channel to the stone span first.
  if (here === 0 && boat.z > 100 && !book.has(species[1])) return fishingMarks[0]
  let next = null, distance = Infinity
  for (const mark of fishingMarks) {
    if (mark.spot === here || book.has(species[mark.spot])) continue
    const d = (boat.x - mark.x) ** 2 + (boat.z - mark.z) ** 2
    if (d < distance) {
      next = mark
      distance = d
    }
  }
  return next
}

export function createFishing(boat = { x: 0, z: 320 }) {
  const spot = fishingSpot(boat)
  return { phase: 'aim', age: 0, power: 0, cast: 0, progress: 0, tension: 0, pull: 0,
    ease: false, spot, species: species[spot], wait: 0, length: 0, reason: '' }
}
function changePhase(f, phase, reason = '') {
  return { ...f, phase, age: 0, reason }
}
export function strike(f) {
  if (f.phase === 'aim') {
    const accuracy = 1 - Math.abs(f.power - .75)
    return changePhase({ ...f, wait: 1 + 3.6 * (1 - accuracy) + .18 * f.spot,
      length: Math.round([31, 48, 26][f.spot] * (1 + .8 * accuracy)) }, 'cast')
  }
  if (f.phase === 'wait') return changePhase(f, 'away', 'Too soon. Let the float go under.')
  if (f.phase === 'bite') return changePhase({ ...f, tension: .32 }, 'fight')
  return f
}

// One action throughout. Cast on a rising or falling meter. After a bite,
// hold through the lulls and ease off when the fish takes a run.
export function stepFishing(fish, held, dt) {
  let f = { ...fish }
  while (dt > 1e-8 && f.phase !== 'caught' && f.phase !== 'away') {
    const h = Math.min(1 / 120, dt)
    dt -= h
    f.age += h
    switch (f.phase) {
      case 'aim':
        f.power = 1 - Math.abs(f.age % 2 - 1)
        break
      case 'cast':
        f.cast = Math.min(1, f.age / .62)
        if (f.cast === 1) f = changePhase(f, 'wait')
        break
      case 'wait':
        if (f.age >= f.wait) f = changePhase(f, 'bite')
        break
      case 'bite':
        if (f.age >= 2.25) f = changePhase(f, 'away', 'Missed the bite. Tap when the float dips.')
        break
      case 'fight': {
        const surge = (f.age + f.spot * .23) % (2.45 + f.spot * .19)
        f.pull = surge > 1.45 && surge < 2.18 ? 1 : 0
        f.tension += ((held ? .305 : -.56) + .48 * f.pull) * h
        f.tension = Math.max(.04, f.tension)
        // Keep the release cue steady until the line has some give again.
        f.ease = !!f.pull || f.tension > .72 || (f.ease && f.tension > .4)
        if (held) f.progress += (f.pull ? .063 : .23) * h
        else if (f.tension < .18) f.progress = Math.max(0, f.progress - .11 * h)
        if (f.tension >= 1) f = changePhase({ ...f, tension: 1 }, 'away', 'Line snapped. Ease off as it pulls.')
        else if (f.progress >= 1) f = changePhase({ ...f, progress: 1 }, 'caught')
        else if (f.age > 24) f = changePhase(f, 'away', 'It slipped loose. Keep reeling in the lulls.')
        break
      }
    }
  }
  return f
}
