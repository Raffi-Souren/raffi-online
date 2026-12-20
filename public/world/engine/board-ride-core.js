/** Fixed-step push impulse. The recovery half of a stroke still takes
 * time if the player drums on the key. Partial taps never grant a kick. */
const CYCLE = .52, STROKE = .24
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

export function stepBoardPush(v, h, throttle, brake, steer, slide, dt) {
  const pedal = brake > .05 ? -brake : throttle
  const stopping = pedal * v.speed < 0 && Math.abs(v.speed) > .12
  v.powerslide = Math.abs(v.speed) > 1 && (slide || (brake > .15 && Math.abs(steer) > .65))
  const push = !v.powerslide && !stopping && Math.abs(pedal) > .05
  const t = v.pushPhase || 0
  const stroke = Math.min(STROKE, t + dt)
  const max = pedal < 0 ? h.reverse : h.pushSpeed
  v.push = 0
  if (v.powerslide || stopping) {
    const scrub = v.powerslide ? h.powerslideDecel : h.brake * Math.abs(pedal)
    v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), scrub * dt)
  } else if (push && t < STROKE && Math.abs(v.speed) < max) {
    // Integral of a half sine over this tick. A kick adds 2.4 m/s
    // from rest and eases off as the rider reaches cruising speed.
    const impulse = 1.2 * (Math.cos(Math.PI * t / STROKE) - Math.cos(Math.PI * stroke / STROKE))
    const effort = clamp((max - Math.abs(v.speed)) / 4, .15, 1)
    const gain = Math.min(max - Math.abs(v.speed), impulse * effort * Math.abs(pedal))
    v.speed += Math.sign(pedal) * gain
    v.push = Math.sign(pedal) * Math.sin(Math.PI * stroke / STROKE) * effort
  } else if (!push) {
    v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), h.coastFriction * dt)
  }
  v.pushPhase = push ? (t + dt) % CYCLE : t && t + dt < CYCLE ? t + dt : 0
  v.speed = clamp(v.speed * (1 - h.drag * .12 * dt), -h.reverse, h.topSpeed)
}
