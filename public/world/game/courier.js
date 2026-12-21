import { claimTip, HANDOFF_MPH, scoreDrive, scoreHandoff } from './courier-core.js'
import { earn } from './life.js'
import { mph } from './hud.js'

// One extra line under the job clock. No new touch targets or popups.
let row
function paint(run, score) {
  if (!row) {
    const objective = document.getElementById('objective')
    if (!objective) return
    row = document.createElement('div')
    row.id = 'courier'
    row.append(document.createElement('span'), document.createElement('b'))
    objective.after(row)
  }

  const handoff = run.mission.id === 'deal-clock'
  const value = handoff ? score.clean + '/' + run.route.points.length : Math.round(score.quality * 100) + '%'
  const cue = score.hold > 0 ? score.cue
    : handoff ? (score.brake ? 'Brake' : 'Tip') + ' ≤' + HANDOFF_MPH + ' mph'
      : run.escort ? 'Ride · ' + mph(run.escort.speedLimit) + ' mph' : 'Cargo'
  const warning = handoff ? (score.hold > 0 ? score.cue === 'Too fast' : score.brake)
    : score.hold > 0 || score.quality < .5
  if (row.firstChild.textContent !== cue) row.firstChild.textContent = cue
  if (row.lastChild.textContent !== value) row.lastChild.textContent = value
  if (row.hasAttribute('data-alert') !== warning) row.toggleAttribute('data-alert', warning)
}

export function stepCourier(run, vehicle, dt) {
  const score = scoreDrive(run, vehicle, dt)
  if (score) paint(run, score)
  else if (row) closeCourier()
}

export function courierStop(run, event) {
  scoreHandoff(run, event)
}

export function closeCourier() {
  row?.remove()
  row = null
}

// Only the mission win can settle a pending tip. Include it with the
// mission's own toast so one message never obscures the other.
export function finishCourier(run) {
  const tip = claimTip(run)
  if (!tip) return ''
  const reason = run.escort ? 'COMFORT' : run.mission.id === 'yard-run' ? 'CARGO' : 'HANDOFFS'
  return reason + ' +$' + earn(tip)
}
