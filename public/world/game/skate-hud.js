import { grindPoints, lineTotal, linkTrick } from './skate-core.js'
import { appendAir } from './skating.js'

/** Preview the current line without counting a trick or paying its cash. */
export function boardReadout(p) {
  const { skate: s, trick, grind, skateLanding } = p
  if (!s || p.vehicle?.kind !== 'skateboard') return null
  if (skateLanding?.bail) return { title: 'WIPEOUT', detail: 'LINE LOST', warn: true }
  if (s.charge !== null) return { title: 'OLLIE', detail: 'RELEASE TO POP', charge: s.charge / .35 }
  const line = { ...s.line, names: [...s.line.names] }
  let balance, hint = ''
  if (grind) {
    balance = grind.balance
    hint = 'STEER'
    linkTrick(line, grind.kind, grindPoints(grind))
  } else if (trick?.quick) {
    linkTrick(line, trick.name, 100)
  } else if (trick) {
    appendAir(line, trick)
    if (!trick.flip && !trick.grab && !Math.round(trick.yaw / Math.PI)) line.names.push(trick.ramp ? 'RAMP AIR' : 'OLLIE')
  } else if (s.manual) {
    balance = s.manual.balance
    hint = '↑ ↓'
    linkTrick(line, s.manual.sign > 0 ? 'NOSE MANUAL' : 'MANUAL', Math.min(250, Math.floor(s.manual.time * 60)))
  } else if (s.revert) linkTrick(line, 'REVERT', 50)
  if (!line.names.length) return null
  const title = line.names.slice(-3).join(' + ')
  const value = line.base ? `${line.base} × ${line.multiplier} = ${lineTotal(line)}` : ''
  const detail = hint ? `${hint}  ${value || 'BALANCE'}` : value || 'FLIP OR GRAB'
  return { title, detail, balance, warn: Math.abs(balance) >= .75 }
}

export function updateBoardHud(root, p, blocked) {
  if (!root) return
  const view = !blocked && boardReadout(p)
  root.hidden = !view
  if (!view) return
  const [heading, detail, meter] = root.children
  if (heading.textContent !== view.title) heading.textContent = view.title
  if (detail.textContent !== view.detail) detail.textContent = view.detail
  root.classList.toggle('danger', !!view.warn)
  meter.hidden = view.balance == null && view.charge == null
  if (!meter.hidden) {
    const charging = view.charge != null
    meter.classList.toggle('charge', charging)
    meter.style.setProperty('--progress', (charging ? view.charge : .5 + view.balance / 2) * 100 + '%')
  }
}
