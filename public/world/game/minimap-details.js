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
    add(point, "paint", world.repaint?.label || "REPAINT")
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

export function visibleMapPlaces(places, { x, z, scale, radius, waypoint }) {
  let target = null
  if (waypoint) {
    const dx = waypoint.x - x,
      dz = waypoint.z - z
    const distance = Math.hypot(dx, dz)
    const projected = Math.min(distance * scale, radius - 16)
    target = { x: distance ? (dx / distance) * projected : 0, y: distance ? (dz / distance) * projected : -projected }
  }
  const candidates = places
    .map((place) => ({
      ...place,
      mx: (place.x - x) * scale,
      my: (place.z - z) * scale,
    }))
    .filter((place) => {
      const distance = Math.hypot(place.mx, place.my)
      return (
        distance > 25 &&
        distance < radius - 13 &&
        (!target || Math.hypot(place.mx - target.x, place.my - target.y) > 25)
      )
    })
    .sort((a, b) => Math.hypot(a.mx, a.my) - Math.hypot(b.mx, b.my))
  const visible = []
  for (const place of candidates) {
    if (visible.every((other) => Math.hypot(place.mx - other.mx, place.my - other.my) > 24)) visible.push(place)
  }
  return visible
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
    const color = place.kind === "transit" || place.kind === "train" ? "#a2d6de" : place.kind === "paint" ? "#b9d5ac" : place.kind === "venue" ? "#f2a65a" : "#d7c8ad"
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
    } else if (place.kind === "paint") {
      ctx.rect(x - 6, y - 5, 10, 4)
      ctx.moveTo(x + 4, y - 3)
      ctx.lineTo(x + 6, y - 3)
      ctx.lineTo(x + 6, y + 1)
      ctx.lineTo(x, y + 1)
      ctx.lineTo(x, y + 6)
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
      const glyphs = { transit: "M", garage: "G", train: "T", barber: "✂", thrift: "$", venue: "♪" }
      ctx.fillText(glyphs[place.kind] || "↓", x, y + 1)
    }
    ctx.stroke()
  }
  ctx.restore()
  return visible
}
