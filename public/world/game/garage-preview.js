/** The garage's side elevation. Paint and silhouette come from the same car
 * as the street mesh. No extra WebGL scene, materials or downloaded art. */
const paint = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
const metres = (value, fallback) => Math.round(500 * (Number.isFinite(value) && value > 0 && value < 12 ? value : fallback)) / 10

const lighting = `<defs>
  <linearGradient id="crib-clearcoat" x2="0" y2="1">
    <stop stop-color="#fff4d4" stop-opacity=".65"/>
    <stop offset=".14" stop-color="#fffbe3" stop-opacity=".22"/>
    <stop offset=".34" stop-color="#e9f6ff" stop-opacity=".03"/>
    <stop offset=".37" stop-color="#061428" stop-opacity=".24"/>
    <stop offset=".72" stop-color="#061428" stop-opacity=".05"/>
    <stop offset="1" stop-color="#020a14" stop-opacity=".65"/>
  </linearGradient>
  <linearGradient id="crib-glass" x2=".32" y2="1">
    <stop stop-color="#b7d7dc"/><stop offset=".48" stop-color="#415e6b"/>
    <stop offset=".5" stop-color="#132b39"/><stop offset="1" stop-color="#091321"/>
  </linearGradient>
  <linearGradient id="crib-alloy" x2=".28" y2="1">
    <stop stop-color="#fff3cf"/><stop offset=".5" stop-color="#8098a8"/><stop offset="1" stop-color="#d6e6ef"/>
  </linearGradient>
  <radialGradient id="crib-light">
    <stop stop-color="#ffe2a9" stop-opacity=".29"/><stop offset="1" stop-color="#ffe2a9" stop-opacity="0"/>
  </radialGradient>
</defs>
<rect width="320" height="116" rx="8" fill="#152733"/>
<ellipse cx="160" cy="58" rx="159" ry="58" fill="url(#crib-light)"/>
<path d="M0 89H320V108Q320 116 312 116H8Q0 116 0 108Z" fill="#0d1923"/>
<path d="M0 89H320M13 111L47 89M307 111L273 89" stroke="#a4bdc8" opacity=".2"/>
<path d="M20 8H108M212 8H300" stroke="#ffdf9b" stroke-width="2"/>
<path d="M8 14V84M312 14V84" stroke="#607380" opacity=".4"/>`

function wheel(x, radius, sport) {
  const spokes = sport ? 5 : 8
  let rim = ''
  for (let i = 0; i < spokes; i++) {
    rim += `<path transform="rotate(${360 * i / spokes})" d="M-1.6 0L-2.3 -11.6H.3L2 0Z"/>`
  }
  return `<g class="tyre" transform="translate(${x} ${100 - radius}) scale(${(radius / 18).toFixed(4)})">
    <circle r="18" fill="#060a10"/><circle r="15.8" fill="#17202a"/>
    <circle r="12.9" fill="url(#crib-alloy)"/><circle r="11.6" fill="#070f16"/>
    <circle r="9" fill="#41505d" stroke="#778592" stroke-width=".6"/>
    <rect x="6" y="-4" width="3.5" height="8" rx="1" fill="${sport ? '#e96c38' : '#18232d'}"/>
    <g fill="url(#crib-alloy)">${rim}<circle r="3.8"/></g><circle r="2.1" fill="#18232d"/>
  </g>`
}

export function garagePreview(id, archetype, body, roof) {
  const s = archetype?.silhouette
  const colors = archetype?.colors?.[0]
  body = paint(body, paint(colors?.[0], '#307363'))
  roof = paint(roof, paint(colors?.[1], body))
  // Work at 50 units per metre, then fit the whole model in the bay.
  const length = metres(s?.length, 4.5), radius = metres(s?.wheelRadius, .33)
  const front = (length - metres(s?.wheelbase, 2.72)) / 2, back = length - front
  const floor = 100 - metres(s?.rideHeight, .24)
  const belt = floor - metres(s?.hood?.height, .72)
  const top = belt - metres(s?.cabin?.height, .66)
  const scale = Math.min(1.1, 264 / length, 83 / (100 - top))
  const sport = ['grand-tourer', 'coupe-sport', 'track-coupe'].includes(id)
  const hatch = ['compact', 'wagon', 'van', 'rideshare-suv', 'bus'].includes(id)
  const utility = !!(s?.bed || s?.boxBody)
  const hood = metres(s?.hood?.length, 1.15) - (sport ? 6 : 0)
  const rear = hatch ? length - 6 : hood + metres(s?.cabin?.length, 2) + (sport ? 20 : 0)
  const a = hood + (sport ? 42 : utility ? 18 : 26)
  const b = rear - (id === 'compact' ? 19 : hatch ? 10 : utility ? 4 : 26)
  const pillar = (a + b) / 2 + (sport ? 6 : hatch ? -15 : -4)
  const fourDoor = !sport && !utility && id !== 'van'
  const rearSeam = sport ? pillar - 1 : utility || !fourDoor ? rear : back - 7

  const cabin = `M${hood - 5} ${belt + 3} Q${a - 12} ${top + 1} ${a} ${top} Q${(a + b) / 2} ${top - 2} ${b} ${top}
    Q${b + (sport ? 14 : 6)} ${top + 1} ${rear + (id === 'grand-tourer' ? 29 : sport ? 15 : 3)} ${belt} Z`
  const glass = `M${hood + 3} ${belt - 1} Q${a - 9} ${top + 3} ${a + 1} ${top + 3}
    L${b - 4} ${top + 3} Q${b + 1} ${top + 3} ${rear - 5} ${belt - 5} Z`
  const panel = `M0 ${floor - 5} L2 ${belt + 13} Q7 ${belt + 1} ${hood} ${belt - 1}
    Q${pillar} ${belt} ${back} ${belt - 5} L${length - 9} ${belt - 5}
    Q${length} ${belt - 5} ${length} ${belt + 3}
    L${length - 2} ${floor - 7} L${back + radius + 6} ${floor} H${front - radius - 6} Z`
  const door = `M${hood + 5} ${belt} L${hood + 4} ${floor - 10} Q${hood + 4} ${floor - 5} ${hood + 10} ${floor - 5}
    H${Math.min(rearSeam - 5, back - radius - 6)} L${rearSeam} ${belt - 3}`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 320 116" aria-hidden="true">
    ${lighting}
    <g transform="translate(${160 - length * scale / 2} ${100 - 100 * scale}) scale(${scale})" stroke-linejoin="round">
      <ellipse cx="${length / 2}" cy="98" rx="${length / 2 + 5}" ry="6" fill="#02090f" opacity=".85"/>
      ${s?.boxBody ? `<rect x="${rear + 6}" y="${top}" width="${length - rear - 6}" height="${belt - top}" fill="${body}"/>` : ''}
      <path d="${cabin}" fill="${roof}" stroke="#fff3ce" stroke-opacity=".6" stroke-width="1.2"/>
      <path d="${glass}" fill="url(#crib-glass)" stroke="#101c25" stroke-width="2"/>
      <path d="M${pillar} ${top + 3} l-3 ${belt - top - 5}" stroke="#0a141e" stroke-width="4"/>
      ${hatch && fourDoor ? `<path d="M${rearSeam - 3} ${top + 3} l5 ${belt - top - 7}" stroke="#0a141e" stroke-width="3"/>` : ''}
      <path d="M${a + 3} ${top + 4} l-13 ${belt - top - 7} h6 l13 ${7 + top - belt}Z" fill="white" opacity=".14"/>
      ${id === 'track-coupe' ? `<path d="M${length - 12} ${belt}v-13m-7 0h19" stroke="#101923" stroke-width="4"/>` : ''}
      <path d="${panel}" fill="${body}"/><path d="${panel}" fill="url(#crib-clearcoat)"/>
      ${s?.bed ? `<path d="M${rear + 4} ${belt - 3}L${length - 5} ${belt - 5}" stroke="#141f28" stroke-width="3"/>` : ''}
      <path d="M10 ${belt + 9} Q${hood} ${belt + 6} ${length - 8} ${belt + 2}" fill="none" stroke="#fff6db" opacity=".55"/>
      <path d="M${front + radius + 3} ${floor - 6}Q${pillar} ${floor - 7} ${back - radius - 3} ${floor - 14}l-4 8Z" fill="#bfe9ff" opacity=".18"/>
      ${sport ? `<path d="M${front + radius + 4} ${belt + 9}h9l-7 4Z" fill="#111b26"/>` : ''}
      <path d="M4 ${floor - 2} H${back + radius} L${length - 1} ${floor - 9}" stroke="#070f18" stroke-width="3" fill="none"/>
      <path d="${door} ${fourDoor ? `M${pillar - 3} ${belt - 2}v${floor - belt - 3}` : ''}" fill="none" stroke="#071725" stroke-opacity=".68" stroke-width=".8"/>
      <path d="M${pillar - 15} ${belt + 5}h8 ${fourDoor ? `M${back - 22} ${belt + 4}h8` : ''}" stroke="#c5d4da" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M${hood + 9} ${belt}l-4 -5h-8q-1 6 12 5Z" fill="${roof}" stroke="#1a2932"/>
      <path d="M3 ${belt + 12}l18 -5 -6 6 -13 3Z" fill="#ffedbd"/>
      <path d="M2 ${floor - 11}h14l-4 6H1Z" fill="#0b1723"/>
      <path d="M${length} ${belt}h-16l6 6h10Z" fill="#ff4656"/>
      <path d="M${length - 13} ${belt + 1}h13" stroke="#ffd7bd"/>
      <path d="M${length - 12} ${floor - 11}h8" stroke="#fb7762" stroke-width="1.5"/>
      ${[front, back].map(x => `<path d="M${x - radius - 2} ${100 - radius} a${radius + 2} ${radius + 2} 0 0 1 ${2 * radius + 4} 0" fill="#02070c" stroke="white" stroke-opacity=".33"/>${wheel(x, radius, sport)}`).join('')}
    </g>
  </svg>`
}
