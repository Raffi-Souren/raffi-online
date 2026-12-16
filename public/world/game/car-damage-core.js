/**
 * RAFFI WORLD — a car takes a beating. Pure rules, no DOM.
 *
 * A hard hit depends on the car, which end it caught and what it hit.
 * Scrapes along a wall and parking taps cost nothing. A beaten car smokes
 * from the hood, loses its top end and its
 * pull, and at the end the engine quits: get out and find another ride, or
 * nurse it to a repaint shop, which fixes it up for free.
 */

export const DAMAGE = {
  minImpact: 5,         // m/s normal to the surface before the bumper gives
  impactScale: 18.75,   // excess m/s for a hard hit in a midsize car
  maxPerHit: 0.78,      // one hit never wrecks a healthy car
  cooldown: 0.3,        // seconds: one crash, not one per frame of contact
  stages: { dented: 0.2, smoking: 0.5, burning: 0.8, wrecked: 1 },
  // At full damage short of wrecked, what is left of the engine.
  topSpeedLoss: 0.45,
  accelLoss: 0.5,
  lossFrom: 0.35,       // the car drives like new until this much damage
}

/**
 * `impact` is the speed into the contact normal, already stripped of the
 * speed carried along the wall. Approximate energy above the bumper margin
 * with a square law and ease towards the cap instead of clipping at city
 * speeds. Mass and footprint stand in for how much structure can crumple.
 * A vehicle can give way: use the reduced mass relative to a rigid wall.
 * The solver treats the other vehicle as stationary at the instant of impact.
 * @returns {{ damage: number, added: number }}
 */
export function addImpactDamage(damage, impact, vehicle = {}, face = 1, struckMass = 0) {
  const before = Math.max(0, Math.min(1, Number(damage) || 0))
  const over = Number(impact) - DAMAGE.minImpact
  if (!(over > 0) || before >= 1) return { damage: before, added: 0 }
  const shape = vehicle.mesh?.userData || vehicle.silhouette || {}
  const mass = vehicle.handling?.mass || 1400
  const area = (shape.length || 4.5) * (shape.width || 1.82)
  const build = (1400 / mass) ** .32 * (4.5 * 1.82 / area) ** .25
  const transfer = struckMass > 0 ? struckMass / (mass + struckMass) : 1
  // Less room to absorb a broadside, less engine damage at the tail.
  const exposure = 1 + .2 * (1 - Math.abs(face)) + .15 * Math.min(0, face)
  const load = (over / DAMAGE.impactScale) ** 2 * build * transfer * exposure
  const added = DAMAGE.maxPerHit * -Math.expm1(-load)
  const next = Math.min(1, before + added)
  return { damage: next, added: next - before }
}

/** 'ok' | 'dented' | 'smoking' | 'burning' | 'wrecked' */
export function damageStage(damage) {
  const d = Number(damage) || 0
  const { stages } = DAMAGE
  if (d >= stages.wrecked) return 'wrecked'
  if (d >= stages.burning) return 'burning'
  if (d >= stages.smoking) return 'smoking'
  if (d >= stages.dented) return 'dented'
  return 'ok'
}

/** Multipliers on top speed and acceleration for a car this damaged (zeros once wrecked). */
export function damagePerformance(damage) {
  const d = Math.max(0, Math.min(1, Number(damage) || 0))
  if (d >= DAMAGE.stages.wrecked) return { topSpeed: 0, accel: 0 }
  const u = Math.max(0, (d - DAMAGE.lossFrom) / (1 - DAMAGE.lossFrom))
  return { topSpeed: 1 - DAMAGE.topSpeedLoss * u, accel: 1 - DAMAGE.accelLoss * u }
}

/**
 * The handling a car this damaged drives with at `speed` (m/s). A beaten engine
 * pulls less and gives out short of the car's old top speed: above that it
 * stops pulling and the car rolls on, slowing as any coasting car does. It
 * never brakes the car, so one that dies at speed coasts to a stop instead of
 * halting on the spot. The top speed in the handling is left alone for that
 * reason (physics pulls anything above it down hard). Wrecked: no pull at all.
 */
export function damagedHandling(handling, damage, speed = 0) {
  const scale = damagePerformance(damage)
  if (scale.topSpeed === 1 && scale.accel === 1) return handling
  const top = handling.topSpeed * scale.topSpeed
  return { ...handling, accel: speed >= top ? 0 : handling.accel * scale.accel }
}

/** The pedal in a car on `handling` from damagedHandling: once the engine has nothing to give, it does nothing, so the car coasts. */
export function damagedControls(ctl, handling) {
  return handling.accel === 0 && ctl.throttle > 0 ? { ...ctl, throttle: 0 } : ctl
}

/** Smoke puffs per second from the hood (0 when it isn't smoking yet), and how dark. */
export function smokeFor(damage) {
  const stage = damageStage(damage)
  if (stage === 'wrecked') return { rate: 9, shade: 0.18 }
  if (stage === 'burning') return { rate: 7, shade: 0.28 }
  if (stage === 'smoking') return { rate: 3.5, shade: 0.62 }
  return { rate: 0, shade: 0.8 }
}
