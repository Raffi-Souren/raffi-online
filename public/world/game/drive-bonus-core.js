/**
 * Rewards use actual, post-collision street positions on the fixed clock.
 * A traffic car must go from ahead to clear of our tail to count. Seeing a
 * car in the other lane, nudging its bumper or turning in place pays nothing.
 */
const unit = n => Math.max(0, Math.min(1, n))

export function openNitro(v, controls, held) {
  return !!held && controls.throttle > .2 && !controls.brake && !controls.handbrake &&
    v.speed >= 0 && (v.nitro ?? 1) > .05
}

export function startDrive(nitro = 1) {
  return {
    nitro, rearLock: 0, boosting: false, drift: 0, driftCharge: 0, surge: 0,
    draft: 0, passes: null, nearMiss: 0, driftExit: false,
  }
}

// Compare consecutive samples in our local frame. Retain clean approaches
// while alongside, then require the complete vehicle length to pass.
function trafficBonuses(v, traffic, now, dt, blocked) {
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw)
  const length = v.mesh?.userData?.length || 4.5
  let drafting = false, nearMiss = 0
  // Most ticks have no nearby traffic. Allocate only for a tracked pass.
  let passes = null
  for (const other of traffic) {
    if (!other.traffic || other === v || other.occupied || !other.id) continue
    const last = v.passes?.get(other.id)
    if (last?.until > now) (passes ??= new Map()).set(other.id, last)
    if (blocked || v.speed <= 12 || other.speed <= .5) continue
    const x = other.x - v.x, z = other.z - v.z
    if (Math.abs(x) > 20 || Math.abs(z) > 20) continue
    const along = sin * x + cos * z, across = cos * x - sin * z
    const dot = Math.cos(other.yaw - v.yaw)
    const clear = (length + (other.mesh?.userData?.length || 4.5)) / 2
    if (dot > .92 && along > clear && along < 18 && Math.abs(across) < 1.8) drafting = true
    if (passes?.has(other.id) || v.speed <= 16 || Math.abs(dot) < .8 || Math.abs(across) > 6) continue
    if (along >= clear && along < 18) {
      (passes ??= new Map()).set(other.id, { along })
    } else if (last?.along > along && last.along - along < 4) {
      const gap = (v.mesh?.userData?.width || 1.8) / 2 + (other.mesh?.userData?.width || 1.8) / 2
      if (Math.abs(across) <= gap) continue
      const side = last.side || (Math.abs(across) < 3.2 ? Math.sign(across) : 0)
      if (along > -clear) (passes ??= new Map()).set(other.id, { along, side })
      else if (side) {
        (passes ??= new Map()).set(other.id, { until: now + 2.5 })
        nearMiss = side
      }
    }
  }
  return { passes, nearMiss, draft: drafting ? unit((v.draft || 0) + dt / 1.5) : 0 }
}

export function stepDriveBonus(v, traffic, now, dt, touched = false) {
  const blocked = !!(touched || v.lastImpact > 0 || v.stuckFrames || v.damage >= 1)
  const { passes, nearMiss, draft } = trafficBonuses(v, traffic, now, dt, blocked)
  const drift = unit(Math.abs(v.lateral) / 3.5)
  // Cash out only when the wheels straighten, at speed, under power.
  const clean = !blocked && v.speed > 8 && v.pedal > .25
  const driftCharge = clean && (v.rearLock || v.driftCharge) && Math.abs(v.lateral) > 1.8 ? (v.driftCharge || 0) + dt : 0
  const driftExit = clean && !driftCharge && v.driftCharge > .7
  const surge = driftExit ? .6 : blocked ? 0 : Math.max(0, (v.surge || 0) - dt)
  const nitro = unit((v.nitro ?? 1) + (driftExit ? .18 : 0) + (nearMiss ? .15 : 0) +
    ((draft ? .12 : 0) - (v.boosting ? .32 : 0)) * dt)
  return { passes, nearMiss, draft, nitro, drift, driftCharge, driftExit, surge }
}
