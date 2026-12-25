let raceEvents = [], rivalCars = () => []

// Hicks builds the actual starts from the road graph before either map opens.
export function setRaceMapEvents(events, rivals = () => []) {
  raceEvents = events
  rivalCars = rivals
}

export const isDriverPin = (kind) => kind === "race" || kind === "paint" || kind === "garage"

/** Building origins can be deep inside the walls. Use the same street-side
 * doors and arrival points as the enter prompt and the record shop quest. */
function landmarkArrival(world, landmark) {
  const room = landmark.leadsTo || (landmark.type === "club" ? "club-floor" : null)
  const exit = room && world.interiors?.find((interior) => interior.id === room)?.exit
  if (exit) return exit
  if (landmark.id === "apartment" && world.spawn) return world.spawn
  const district = world.districts?.find((district) => district.id === landmark.district)
  return district?.spawnPoints?.find((point) => point.id === landmark.id || point.id === landmark.id + "-door") || landmark.at
}

export function mapPlaces(world, apartment = null) {
  const kinds = {
    "mobility-hub": ["garage", "GARAGE"],
    storefront: ["record", "RECORDS"],
    club: ["club", "CLUB"],
    "brownstone-hero": ["home", "HOME"],
    "stair-down": ["door", "MAINFRAME"],
  }
  const places = []
  const add = (point, kind, label) => {
    if (Number.isFinite(point?.x) && Number.isFinite(point?.z)) places.push({ x: point.x, z: point.z, kind, label })
  }
  for (const landmark of world?.landmarks || []) {
    const kind = kinds[landmark.type]
    if (apartment && landmark.id === "apartment") add(apartment, "home", "RAFFI’S APARTMENT")
    else if (kind) add(landmarkArrival(world, landmark), kind[0], landmark.name || kind[1])
    if (landmark.transit?.at) {
      add(landmark.transit.at, "transit", landmark.transit.name || "SUBWAY")
    }
  }
  for (const shop of world?.repaintShops || []) {
    // A wall clips the Strip bay's centre. Stop on the approach side, still
    // well inside the parking radius, without moving the shop itself.
    let point = shop.at
    if (point && shop.id === "repaint-strip" && world.repaint?.bayRadius > 0) {
      const inset = world.repaint.bayRadius / 2
      point = { x: point.x - Math.sin(shop.yaw || 0) * inset, z: point.z - Math.cos(shop.yaw || 0) * inset }
    }
    const district = world.districts?.find(d => d.id === shop.district)
    add(point, "paint", district ? "Repair · " + district.name : world.repaint?.label || "REPAINT")
  }
  for (const event of raceEvents) {
    add(event.at, "race", event.name)
  }
  for (const activity of world?.activityPlaces || []) {
    add(activity.at, activity.kind, activity.name)
  }
  // Shopfronts: the barber, the thrift, the venue, and the train upstate.
  const shopKinds = { barber: "barber", thrift: "thrift", station: "train", venue: "venue" }
  for (const front of world?.storefronts || []) {
    const room = world.interiors?.find((room) => front.action === "train" ? room.train : room.id === front.interior)
    add(room?.exit || front, shopKinds[front.style] || "shop", front.map || front.title)
  }
  return places
}

/** The north-up map uses +Z down; camera yaw describes its position behind the view. */
export function mapViewAngle(cameraYaw) {
  return Math.atan2(-Math.cos(cameraYaw), -Math.sin(cameraYaw))
}

/** The same bolt on both maps. On the HUD, distant relays sit on the
 * compass rim with the active waypoint's ring still visible around its bolt. */
export function drawRelayMarkers(ctx, markers, { x = 0, z = 0, cx, cy, scale, radius }) {
  for (const relay of markers) {
    const dx = relay.x - x, dz = relay.z - z
    const k = radius ? Math.min(scale, (radius - 16) / (Math.hypot(dx, dz) || 1)) : scale
    ctx.save()
    ctx.translate(cx + dx * k, cy + dz * k)
    ctx.beginPath()
    ctx.arc(0, 0, 8, 0, Math.PI * 2)
    ctx.fillStyle = relay.accent || "#ffce6b"
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = "#091521"
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(2, -6)
    ctx.lineTo(-5, 1)
    ctx.lineTo(-1, 1)
    ctx.lineTo(-2, 6)
    ctx.lineTo(5, -1)
    ctx.lineTo(1, -1)
    ctx.fillStyle = "#091521"
    ctx.fill()
    ctx.restore()
  }
}

function targetOffset({ x, z, scale, radius, waypoint }) {
  if (!waypoint) return null
  const dx = waypoint.x - x, dz = waypoint.z - z
  const k = Math.min(scale, (radius - 16) / (Math.hypot(dx, dz) || 1))
  return { x: dx * k, y: dz * k }
}

export function visibleMapPlaces(places, view) {
  const { x, z, scale, radius, driving, busy, waypoint } = view
  if (waypoint?.source === "race") return []
  const target = targetOffset(view)
  const guide = driving && !busy
  const candidates = places
    .filter(p => !busy || p.kind !== "race")
    .map(place => ({
      ...place,
      mx: (place.x - x) * scale,
      my: (place.z - z) * scale,
    }))
    .sort((a, b) => {
      if (guide && isDriverPin(a.kind) !== isDriverPin(b.kind)) return isDriverPin(a.kind) ? -1 : 1
      return a.mx * a.mx + a.my * a.my - b.mx * b.mx - b.my * b.my
    })
  const visible = []
  const nearest = new Set()
  for (const place of candidates) {
    const distance = Math.hypot(place.mx, place.my)
    const sign = guide && (place.kind === "race" || place.kind === "paint") && !nearest.has(place.kind)
    if (sign) nearest.add(place.kind)
    if (distance <= 25) continue
    if (distance >= radius - 13) {
      // One bearing per service, with room for north and the distance badge.
      if (!sign || (place.x === waypoint?.x && place.z === waypoint?.z)) continue
      const rim = radius - 17
      const north = place.my < 0 && Math.abs(place.mx / distance) < .23
      const k = Math.min((north ? radius * .64 : rim) / distance, place.my > 0 ? radius * .51 / place.my : 1)
      place.mx *= k
      place.my *= k
      place.edge = true
    }
    if (target && Math.hypot(place.mx - target.x, place.my - target.y) <= 25) continue
    if (visible.every(other => Math.hypot(place.mx - other.mx, place.my - other.my) > 24)) visible.push(place)
  }
  return visible
}

// One set of symbols for both canvases and the route buttons.
export function drawDriverPin(ctx, kind, x, y, radius = 12) {
  const ink = "#0b1824"
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = kind === "race" ? "#e73347" : kind === "paint" ? "#74eed5" : "#ffce6b"
  ctx.fill()
  ctx.strokeStyle = ink
  ctx.lineWidth = radius * .16
  ctx.stroke()
  const u = radius / 12
  if (kind === "race") {
    ctx.fillStyle = "white"
    ctx.fillRect(x - 6*u, y - 6*u, 2*u, 14*u)
    ctx.fillRect(x - 5*u, y - 6*u, 12*u, 9*u)
    ctx.fillStyle = ink
    for (let j = 0; j < 3; j++) {
      for (let i = j % 2; i < 4; i += 2) ctx.fillRect(x + (i*3-5)*u, y + (j*3-6)*u, 3*u, 3*u)
    }
  } else if (kind === "paint") {
    ctx.lineWidth = 4*u
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(x - 5*u, y + 5*u)
    ctx.lineTo(x + 3*u, y - 3*u)
    ctx.stroke()
    ctx.beginPath()
    ctx.lineCap = "butt"
    ctx.arc(x + 3*u, y - 3*u, 3*u, 0, Math.PI * 1.5)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(x - 7*u, y + 6*u)
    ctx.lineTo(x - 7*u, y - 3*u)
    ctx.lineTo(x, y - 7*u)
    ctx.lineTo(x + 7*u, y - 3*u)
    ctx.lineTo(x + 7*u, y + 6*u)
    ctx.stroke()
    ctx.fillStyle = ink
    for (const dy of [-2,1,4]) ctx.fillRect(x - 5*u, y + dy*u, 10*u, 2*u)
  }
  ctx.restore()
}

const rivalColors = ["#ff675e", "#c7a2ff", "#ffce58", "#b4ef72"]

export function drawRaceRivals(ctx, view) {
  if (view.waypoint?.source !== "race") return
  const target = targetOffset(view), drawn = []
  ctx.save()
  rivalCars().forEach((car, i) => {
    const dx = car.x - view.x, dz = car.z - view.z
    const distance = Math.hypot(dx, dz)
    if (!distance || distance * view.scale > view.radius - 10) return
    // Spread a tight starting grid along each bearing, never over our arrow.
    const k = Math.max(view.scale, 32 / distance)
    const x = dx * k, y = dz * k
    if (Math.hypot(x - target.x, y - target.y) < 19 || drawn.some(p => Math.hypot(x - p.x, y - p.y) < 13)) return
    drawn.push({ x, y })
    const sx = Math.sin(car.yaw), sy = Math.cos(car.yaw)
    const cx = view.cx + x, cy = view.cy + y
    ctx.beginPath()
    ctx.moveTo(cx + 8*sx, cy + 8*sy)
    ctx.lineTo(cx - 5*sx + 6*sy, cy - 5*sy - 6*sx)
    ctx.lineTo(cx - 2*sx, cy - 2*sy)
    ctx.lineTo(cx - 5*sx - 6*sy, cy - 5*sy + 6*sx)
    ctx.closePath()
    ctx.fillStyle = car.mesh?.userData?.paint?.[0] || rivalColors[i % rivalColors.length]
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = "#091521"
    ctx.stroke()
  })
  ctx.restore()
}

export function drawMapDetails(ctx, places, view) {
  const { cx, cy, radius, cameraYaw } = view
  const angle = mapViewAngle(cameraYaw)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.arc(cx, cy, radius * 0.68, angle - 0.48, angle + 0.48)
  ctx.closePath()
  ctx.fillStyle = "rgba(174, 218, 231, 0.09)"
  ctx.fill()
  ctx.strokeStyle = "rgba(174, 218, 231, 0.2)"
  ctx.lineWidth = 1
  ctx.stroke()

  const visible = visibleMapPlaces(places, view)
  for (const place of visible) {
    const x = cx + place.mx,
      y = cy + place.my
    if (isDriverPin(place.kind)) {
      if (place.edge) {
        const d = Math.hypot(place.mx, place.my)
        const dx = place.mx / d, dy = place.my / d
        ctx.beginPath()
        ctx.moveTo(x + 17*dx, y + 17*dy)
        ctx.lineTo(x + 10*dx - 6*dy, y + 10*dy + 6*dx)
        ctx.lineTo(x + 10*dx + 6*dy, y + 10*dy - 6*dx)
        ctx.fillStyle = "#fff6d6"
        ctx.fill()
      }
      drawDriverPin(ctx, place.kind, x, y)
      continue
    }
    const color = place.kind === "transit" || place.kind === "train" ? "#a2d6de" : place.kind === "venue" ? "#f2a65a" : "#d7c8ad"
    ctx.fillStyle = "#15232e"
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5
    ctx.fillRect(x - 10, y - 10, 20, 20)
    ctx.strokeRect(x - 10, y - 10, 20, 20)
    ctx.beginPath()
    if (place.kind === "record") {
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.moveTo(x + 1.5, y)
      ctx.arc(x, y, 1.5, 0, Math.PI * 2)
    } else if (place.kind === "home") {
      ctx.moveTo(x - 6, y)
      ctx.lineTo(x, y - 6)
      ctx.lineTo(x + 6, y)
      ctx.moveTo(x - 4, y - 1)
      ctx.lineTo(x - 4, y + 5)
      ctx.lineTo(x + 4, y + 5)
      ctx.lineTo(x + 4, y - 1)
    } else if (place.kind === "mural") {
      ctx.rect(x - 3, y - 3, 6, 9)
      ctx.moveTo(x, y - 3)
      ctx.lineTo(x, y - 6)
      ctx.moveTo(x + 2, y - 5)
      ctx.lineTo(x + 6, y - 6)
    } else if (place.kind === "club") {
      ctx.moveTo(x + 1, y + 4)
      ctx.lineTo(x + 1, y - 6)
      ctx.lineTo(x + 6, y - 4)
      ctx.moveTo(x + 1, y + 4)
      ctx.ellipse(x - 2, y + 4, 3, 2, -0.3, 0, Math.PI * 2)
    } else if (place.kind === "boat") {
      ctx.moveTo(x - 7, y + 1)
      ctx.lineTo(x + 7, y + 1)
      ctx.lineTo(x + 4, y + 5)
      ctx.lineTo(x - 4, y + 5)
      ctx.closePath()
      ctx.moveTo(x - 3, y)
      ctx.lineTo(x - 3, y - 4)
      ctx.lineTo(x + 2, y - 4)
      ctx.lineTo(x + 4, y)
    } else if (place.kind === "sports") {
      ctx.rect(x - 6, y - 6, 12, 12)
      ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y)
      ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6)
    } else if (place.kind === "print") {
      ctx.rect(x - 5, y - 6, 10, 12)
      ctx.moveTo(x - 3, y - 2); ctx.lineTo(x + 3, y - 2)
      ctx.moveTo(x - 3, y + 2); ctx.lineTo(x + 2, y + 2)
    } else {
      ctx.font = "bold 15px sans-serif"
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillStyle = color
      const glyphs = { transit: "M", train: "T", barber: "✂", thrift: "$", venue: "♪" }
      ctx.fillText(glyphs[place.kind] || "↓", x, y + 1)
    }
    ctx.stroke()
  }
  ctx.restore()
  return visible
}
