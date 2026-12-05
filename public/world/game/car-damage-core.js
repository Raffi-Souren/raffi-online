/**
 * RAFFI WORLD — a car takes a beating. Pure rules, no DOM.
 *
 * Every hard hit (into a wall, a pole, another car) dents the car a little,
 * more the harder it was; scrapes along a wall and taps under walking pace
 * cost nothing. A beaten car smokes from the hood, loses its top end and its
 * pull, and at the end the engine quits: get out and find another ride, or
 * nurse it to a repaint shop, which fixes it up for free.
 */

export const DAMAGE = {
  minImpact: 4,         // m/s into something before it dents
  perImpact: 0.025,     // damage per m/s over that
  maxPerHit: 0.35,      // one hit never wrecks a healthy car
  cooldown: 0.3,        // seconds: one crash, not one per frame of contact
  stages: { dented: 0.2, smoking: 0.5, burning: 0.8, wrecked: 1 },
  // At full damage short of wrecked, what is left of the engine.
  topSpeedLoss: 0.45,
  accelLoss: 0.5,
  lossFrom: 0.35,       // the car drives like new until this much damage
}

/**
 * Damage after a hit at `impact` m/s.
 * @returns {{ damage: number, added: number }}
 */
export function addImpactDamage(damage, impact) {
  const before = Math.max(0, Math.min(1, Number(damage) || 0))
  const over = (Number(impact) || 0) - DAMAGE.minImpact
  if (!(over > 0) || before >= 1) return { damage: before, added: 0 }
  const added = Math.min(DAMAGE.maxPerHit, over * DAMAGE.perImpact)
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
