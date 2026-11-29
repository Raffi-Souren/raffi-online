/**
 * RAFFI WORLD — gamepads. Pure mapping, no DOM: a standard-mapping pad's
 * axes and buttons become the same actions the keyboard and touch use.
 *
 *   Left stick   move / steer          Right stick  look around
 *   RT / LT      gas / brake           A            interact (E)
 *   B            run, or brake         X            punch
 *   Y            radio                 RB           handbrake / drift
 *   LB           change view           L3           run
 *   Start        pause                 Select       phone
 *   D-pad up     map                   D-pad down   zoom out (up again zooms in)
 *   D-pad left/right  rotate the view
 */

export const PAD_DEADZONE = 0.18

/** Standard mapping button index → action name. */
export const PAD_BUTTONS = {
  0: 'action', 1: 'second', 2: 'punch', 3: 'radio',
  4: 'cam', 5: 'handbrake', 8: 'phone', 9: 'pause',
  10: 'run', 12: 'map', 13: 'zoom-out', 14: 'rotate-left', 15: 'rotate-right',
}

/** A stick's (x, y) with a radial deadzone, rescaled so travel still reaches 1. */
export function deadzone(x = 0, y = 0, zone = PAD_DEADZONE) {
  const length = Math.hypot(x, y)
  if (!(length > zone)) return { x: 0, y: 0 }
  const scaled = Math.min(1, (length - zone) / (1 - zone))
  return { x: (x / length) * scaled, y: (y / length) * scaled }
}

const value = (button) => (typeof button === 'object' && button ? (button.value ?? (button.pressed ? 1 : 0)) : Number(button) || 0)
const down = (button) => (typeof button === 'object' && button ? !!button.pressed || value(button) > 0.5 : !!button)

/**
 * Reads one pad: { move: {x, y} (y+ away from the viewer), look: {x, y},
 * gas, brake (0..1 from the triggers), held: Set of action names }.
 * A pad that isn't standard-mapped or isn't connected reads as idle.
 */
export function readPad(pad) {
  const idle = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, gas: 0, brake: 0, held: new Set(), active: false }
  if (!pad || pad.connected === false || (pad.mapping && pad.mapping !== 'standard')) return idle
  const axes = pad.axes || [], buttons = pad.buttons || []
  const left = deadzone(axes[0], axes[1])
  const right = deadzone(axes[2], axes[3])
  const held = new Set()
  for (const [index, name] of Object.entries(PAD_BUTTONS)) if (down(buttons[index])) held.add(name)
  const gas = value(buttons[7]) > 0.06 ? value(buttons[7]) : 0
  const brake = value(buttons[6]) > 0.06 ? value(buttons[6]) : 0
  const active = !!(left.x || left.y || right.x || right.y || gas || brake || held.size)
  // Sticks read y down; the game's move y is "away from the viewer".
  return { move: { x: left.x, y: -left.y }, look: { x: right.x, y: right.y }, gas, brake, held, active }
}

/** The first connected standard pad in a getGamepads() list. */
export function firstPad(pads) {
  for (const pad of pads || []) if (pad && pad.connected !== false && (!pad.mapping || pad.mapping === 'standard')) return pad
  return null
}
