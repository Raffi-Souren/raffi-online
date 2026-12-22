import { claimTip, handoffTip, HANDOFF_MPH, REQUEST_LISTEN, scoreDrive, scoreHandoff } from './courier-core.js'
import { earn } from './life.js'
import { mph, toast } from './hud.js'
import { queueDialogue } from './dialogue.js'
import { data, device, state } from '../engine/state.js'
import { input } from '../engine/input.js'

// What the engineer can ask for: any music station you have, never talk or one of your tapes.
function radioNow() {
  const stations = data.radio?.stations || []
  return {
    on: !!state.radio?.on,
    station: stations[state.radio?.stationIndex]?.id || null,
    choices: stations.filter(station => station.unlocked && !station.talkStation && !station.hostMixes).map(station => station.id),
  }
}

const REQUEST_LINES = { played: 'm-escort-played', lapsed: 'm-escort-lapsed' }
function announce({ type, station, first }) {
  const name = data.radio?.stations?.find(entry => entry.id === station)?.name || station
  const line = type === 'request' ? (first ? 'm-escort-request' : 'm-escort-request-2') : REQUEST_LINES[type]
  if (line) queueDialogue(line, { substitutions: { station: name } })
  if (type === 'request' && first) {
    const control = input.padActive ? 'PRESS Y' : device.touch ? 'TAP RADIO' : 'PRESS R'
    toast(control + ' TO TUNE · STAY ON IT FOR 1S', 3.4)
  }
}

// One extra line under the job clock. No new touch targets or popups.
let row
/** Any job's cue: what to do now, and how it is going. */
export function courierRow(cue, value, { alert = false } = {}) {
  if (!row) {
    const objective = document.getElementById('objective')
    if (!objective) return false
    row = document.createElement('div')
    row.id = 'courier'
    row.append(document.createElement('span'), document.createElement('b'))
    objective.after(row)
  }
  if (row.firstChild.textContent !== cue) row.firstChild.textContent = cue
  if (row.lastChild.textContent !== value) row.lastChild.textContent = value
  if (row.hasAttribute('data-alert') !== alert) row.toggleAttribute('data-alert', alert)
  return true
}

function paint(run, score) {
  const handoff = run.mission.id === 'deal-clock'
  const value = handoff ? score.clean + '/' + run.route.points.length : Math.round(score.quality * 100) + '%'
  const request = score.requests
  const want = request?.want
  const tuning = want && request.listened > 0
  const cue = tuning ? 'Tuning ' + want
    : score.hold > 0 ? score.cue
    : handoff ? (score.brake ? 'Brake' : 'Tip $' + handoffTip(score)) + ' ≤' + HANDOFF_MPH + ' mph'
      : want ? 'Play ' + want + ' · ' + Math.ceil(request.timer) + 's'
        : run.escort ? 'Ride · ' + mph(run.escort.speedLimit) + ' mph' : 'Cargo'
  const warning = handoff ? (score.hold > 0 ? score.cue === 'Too fast' : score.brake)
    : score.hold > 0 || score.quality < .5
  if (!courierRow(cue, value, { alert: warning })) return
  if (row.hasAttribute('data-request') !== !!want) row.toggleAttribute('data-request', !!want)
  if (tuning) row.style.setProperty('--tuned', request.listened / REQUEST_LISTEN)
  else if (row.style.getPropertyValue('--tuned')) row.style.removeProperty('--tuned')
}

export function stepCourier(run, vehicle, dt) {
  const score = scoreDrive(run, vehicle, dt, run.escort ? radioNow() : null)
  if (score?.event) announce(score.event)
  if (score) paint(run, score)
  else if (row) closeCourier()
}

/** True for a smooth Deal Clock handoff, false for a rushed one. */
export function courierStop(run, event) {
  return scoreHandoff(run, event)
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
  const played = run.escort ? run.courier?.requests?.played || 0 : 0
  const sweep = run.mission.id === 'deal-clock' && run.courier?.clean === run.route.points.length
  return reason + ' +$' + earn(tip) + (played ? ' · ' + played + (played === 1 ? ' REQUEST' : ' REQUESTS') : '') +
    (sweep ? ' · CLEAN SWEEP' : '')
}
