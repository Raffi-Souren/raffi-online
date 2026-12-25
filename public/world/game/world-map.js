/** Full city navigator. All roads, districts and destinations use world data. */
import { state, data, districtAt } from '../engine/state.js'
import { drawRelayMarkers, mapPlaces, drawDriverPin, isDriverPin } from './minimap-details.js'
import { LOFT } from './loft-layout-core.js'
import { getWaypoint, setWaypoint, setObjective } from './hud.js'

let graph, root, canvas, context, notice, places = [], onClose
const COLORS = { heights: '#a98360', downtown: '#7397aa', strip: '#bb718c', yards: '#ac8860', bowl: '#769c85' }

const SHORT_NAMES = { heights: 'HEIGHTS', downtown: 'DOWNTOWN', strip: 'NIGHTLIFE', yards: 'RED HOOK', bowl: 'STADIUM' }

export function initWorldMap(roadGraph, close, apartment = null) {
  graph = roadGraph
  onClose = close
  root = document.getElementById('world-map')
  canvas = document.getElementById('world-map-canvas')
  context = canvas.getContext('2d')
  notice = document.getElementById('world-map-notice')
  places = mapPlaces(data.world, apartment)
  places.sort((a, b) => Number(isDriverPin(b.kind)) - Number(isDriverPin(a.kind)))
  places.push({ ...LOFT.starts.stairs, kind: 'loft', label: 'Blue Loft' })
  const list = document.getElementById('world-map-places')
  // Keep the race starts in the first rows on phones without changing pin draw order.
  const destinations = [...places].sort((a, b) => Number(b.kind === 'race') - Number(a.kind === 'race'))
  for (const place of destinations) {
    const button = document.createElement('button')
    button.type = 'button'
    if (isDriverPin(place.kind)) {
      const icon = document.createElement('canvas')
      icon.width = icon.height = 44
      icon.setAttribute('aria-hidden', 'true')
      drawDriverPin(icon.getContext('2d'), place.kind, 22, 22, 20)
      button.append(icon)
    }
    button.append(place.label)
    button.addEventListener('click', () => markDestination(place, place.label))
    list.append(button)
  }
  document.getElementById('world-map-back').addEventListener('click', onClose)
  const pinAt = (event) => {
    const rect = canvas.getBoundingClientRect()
    const view = projection()
    const x = ((event.clientX - rect.left) * canvas.width / rect.width - view.ox) / view.scale
    const z = ((event.clientY - rect.top) * canvas.height / rect.height - view.oy) / view.scale
    // Prefer a tapped marker to the road under it. Right-click still drops a street pin.
    if (event.type === 'click') {
      let hit = null, reach = 16 * canvas.width / rect.width
      for (const place of places) {
        if (!isDriverPin(place.kind)) continue
        const d = Math.hypot(place.x - x, place.z - z) * view.scale
        if (d < reach) { hit = place; reach = d }
      }
      if (hit) return markDestination(hit, hit.label)
    }
    let closest = null, distance = Infinity
    for (const edge of graph.segments) {
      const dx = edge.bx - edge.ax, dz = edge.bz - edge.az
      const t = Math.max(0, Math.min(1, ((x - edge.ax) * dx + (z - edge.az) * dz) / (dx * dx + dz * dz)))
      const point = { x: edge.ax + dx * t, z: edge.az + dz * t }
      const d = Math.hypot(point.x - x, point.z - z)
      if (d < distance) { distance = d; closest = point }
    }
    if (closest) markDestination(closest, 'YOUR MAP PIN')
  }
  canvas.addEventListener('click', pinAt)
  canvas.addEventListener('contextmenu', (event) => { event.preventDefault(); pinAt(event) })
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return
    const buttons = Array.from(root.querySelectorAll('button:not(:disabled)'))
    const first = buttons[0], last = buttons.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  })
  window.addEventListener('resize', () => { if (isWorldMapOpen()) draw() })
}

function markDestination(place, label) {
  if (state.mission.active) {
    notice.textContent = 'Your active mission keeps its route. Finish it to choose a new destination.'
    return
  }
  if (['race', 'gig'].includes(getWaypoint()?.source)) {
    notice.textContent = 'Finish your current event to choose a new route.'
    return
  }
  setWaypoint(place, label, 'map')
  setObjective('GO TO · ' + label)
  const hint = place.kind === 'race' ? 'Join at the red smoke with no Heat.'
    : place.kind === 'garage' ? 'Park at the garage to buy cars and parts.'
    : place.kind === 'paint' ? 'Stop in the bay for a free repair.' : 'Back to the block when you’re ready.'
  notice.textContent = 'Route set: ' + label + '. ' + hint
  draw()
}

function projection() {
  const b = data.world.bounds
  const pad = Math.min(20 * Math.min(devicePixelRatio || 1, 2), canvas.height * .12)
  const scale = Math.min((canvas.width - pad * 2) / (b.maxX - b.minX), (canvas.height - pad * 2) / (b.maxZ - b.minZ))
  return { scale, ox: (canvas.width - (b.maxX + b.minX) * scale) / 2, oy: (canvas.height - (b.maxZ + b.minZ) * scale) / 2 }
}

function draw() {
  const rect = canvas.getBoundingClientRect()
  const density = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.round(rect.width * density) || 320
  canvas.height = Math.round(rect.height * density) || 240
  const { scale, ox, oy } = projection()
  const x = (v) => ox + v * scale, y = (v) => oy + v * scale
  const ctx = context
  ctx.fillStyle = '#102939'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const b = data.world.bounds
  ctx.fillStyle = '#263c43'
  ctx.fillRect(x(b.minX), y(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale)
  for (const district of data.world.districts) {
    const d = district.bounds
    ctx.fillStyle = COLORS[district.id] + '40'
    ctx.fillRect(x(d.minX), y(d.minZ), (d.maxX - d.minX) * scale, (d.maxZ - d.minZ) * scale)
  }
  ctx.fillStyle = '#102939'
  for (const h of data.world.harbor) ctx.fillRect(x(h.minX), y(h.minZ), (h.maxX - h.minX) * scale, (h.maxZ - h.minZ) * scale)
  ctx.strokeStyle = '#89928d'
  ctx.lineCap = 'round'
  for (const edge of graph.segments) {
    ctx.lineWidth = Math.max(2, edge.halfWidth * scale * 1.1)
    ctx.beginPath(); ctx.moveTo(x(edge.ax), y(edge.az)); ctx.lineTo(x(edge.bx), y(edge.bz)); ctx.stroke()
    if (edge.bulb) {
      ctx.beginPath()
      ctx.arc(x(edge.bx), y(edge.bz), edge.bulb * scale, 0, Math.PI * 2)
      ctx.fillStyle = ctx.strokeStyle
      ctx.fill()
    }
  }
  // Street names along each street, on one stretch of its run.
  const runs = new Map()
  for (const edge of graph.segments) if (edge.name) (runs.get(edge.name) || runs.set(edge.name, []).get(edge.name)).push(edge)
  const longest = new Map()
  for (const [name, edges] of runs) {
    const along = (e) => (e.horizontal ? (e.ax + e.bx) / 2 : (e.az + e.bz) / 2)
    // Avenues label toward their south end, clear of the cross streets' names in the middle.
    const values = edges.map(along), lo = Math.min(...values), hi = Math.max(...values)
    const middle = edges[0].horizontal ? (lo + hi) / 2 : lo + (hi - lo) * 0.8
    longest.set(name, edges.reduce((best, e) => (Math.abs(along(e) - middle) < Math.abs(along(best) - middle) ? e : best)))
  }
  // Reserve the districts and driver pins before placing road names. Measure
  // in CSS pixels first so Retina phones get the same map as ordinary screens.
  const compact = scale / density < .42
  const size = Math.min(density * 12, Math.max(7 * density, scale * 40))
  const regions = data.world.districts.map(({ bounds: d, id, name }) => ({
    text: compact ? SHORT_NAMES[id] || name : name,
    cx: x((d.minX + d.maxX) / 2), cy: y(d.minZ + 24),
    width: (d.maxX - d.minX) * scale - 5 * density,
  }))
  const occupied = regions.map(r => ({ x: r.cx, y: r.cy, w: r.width / 2, h: 8 * density }))
  for (const p of places) {
    if (isDriverPin(p.kind)) occupied.push({ x: x(p.x), y: y(p.z), w: size + 2, h: size + 2 })
  }
  ctx.font = `700 ${Math.max(11 * density, canvas.width / 120)}px sans-serif`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  for (const [name, edge] of longest) {
    const cx = x((edge.ax + edge.bx) / 2), cy = y((edge.az + edge.bz) / 2)
    const half = ctx.measureText(name).width / 2 + 3 * density
    const w = edge.horizontal ? half : 7 * density, h = edge.horizontal ? 7 * density : half
    if (cx < w || cy < h || cx + w > canvas.width || cy + h > canvas.height ||
        occupied.some(r => Math.abs(cx - r.x) < w + r.w && Math.abs(cy - r.y) < h + r.h)) continue
    occupied.push({ x: cx, y: cy, w, h })
    ctx.save()
    ctx.translate(cx, cy)
    if (!edge.horizontal) ctx.rotate(-Math.PI / 2)
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(16, 41, 57, 0.85)'; ctx.strokeText(name, 0, 0)
    ctx.fillStyle = '#f2e7c9'; ctx.fillText(name, 0, 0)
    ctx.restore()
  }
  ctx.font = `600 ${Math.max(11 * density, canvas.width / 65)}px sans-serif`
  ctx.strokeStyle = '#102939'
  ctx.lineWidth = 3 * density
  ctx.fillStyle = '#e7e1ce'
  for (const r of regions) {
    ctx.strokeText(r.text, r.cx, r.cy, r.width)
    ctx.fillText(r.text, r.cx, r.cy, r.width)
  }
  ctx.textBaseline = 'alphabetic'
  for (const place of places) {
    if (isDriverPin(place.kind)) continue
    ctx.fillStyle = place.kind === 'loft' ? '#8ed5ff' : '#efc978'
    ctx.beginPath(); ctx.arc(x(place.x), y(place.z), Math.max(3, canvas.width / 180), 0, Math.PI * 2); ctx.fill()
  }
  for (const tape of state.tapeMarkers || []) {
    ctx.fillStyle = '#e8692f'; ctx.strokeStyle = '#f0e2bd'; ctx.lineWidth = 1.5
    ctx.fillRect(x(tape.x) - 6, y(tape.z) - 4, 12, 8); ctx.strokeRect(x(tape.x) - 6, y(tape.z) - 4, 12, 8)
  }
  for (const gig of state.gigMarkers || []) {
    ctx.strokeStyle = '#f2bd45'; ctx.lineWidth = 3
    ctx.beginPath(); ctx.arc(x(gig.x), y(gig.z), 7, 0, Math.PI * 2); ctx.stroke()
  }
  for (const place of places) {
    if (isDriverPin(place.kind)) drawDriverPin(ctx, place.kind, x(place.x), y(place.z), size)
  }
  const target = getWaypoint()
  if (target) {
    ctx.strokeStyle = '#ffce6b'; ctx.lineWidth = 3
    ctx.beginPath(); ctx.arc(x(target.x), y(target.z), size + 4, 0, Math.PI * 2); ctx.stroke()
  }
  if (state.relayMarkers?.length) drawRelayMarkers(ctx, state.relayMarkers, { cx: ox, cy: oy, scale })
  const p = state.interior?.exit ? { ...state.interior.exit, yaw: state.player.yaw } : state.player
  ctx.save(); ctx.translate(x(p.x), y(p.z)); ctx.rotate(-p.yaw)
  ctx.fillStyle = '#c2f5f4'; ctx.strokeStyle = '#102939'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(0, 11); ctx.lineTo(-7, -7); ctx.lineTo(0, -3); ctx.lineTo(7, -7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore()
  ctx.fillStyle = '#a9c2c8'; ctx.textAlign = 'left'; ctx.font = `${12 * density}px sans-serif`; ctx.fillText('N ↑', 8 * density, 14 * density)
  const dark = state.relayMarkers?.map((relay) => districtAt(relay.x, relay.z)?.name).filter(Boolean)
  const guide = dark?.length ? `Restore power in ${dark.join(', ')} in any order.` : 'Select a named place below to set a route.'
  canvas.setAttribute('aria-label', `Neighborhood map. You are in ${state.district}. ${target ? 'Destination: ' + target.label : 'No destination set'}. ${guide}`)
}

export function showWorldMap() {
  root.classList.remove('hidden')
  notice.textContent = state.relayMarkers?.length ? 'Bolts mark the relays still dark. Visit them in any order.'
    : state.mission.active ? 'Active mission route. Named places remain available after the mission.' : 'Tap a red flag to race at the red smoke. Wrenches mark free repairs.'
  draw()
  document.getElementById('world-map-back').focus()
}
export function hideWorldMap() { root?.classList.add('hidden') }
export function isWorldMapOpen() { return root && !root.classList.contains('hidden') }
