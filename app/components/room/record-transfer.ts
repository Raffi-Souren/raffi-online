import * as THREE from "three"
import type { Track } from "@/data/audio-library"
import { downtownSide } from "@/lib/room-crate-engine"
import { paint, random } from "./kit"

type Side = 0 | 1
const { smoothstep, lerp, clamp } = THREE.MathUtils
const radius = .149
const seat = .0029

// A thin pressing with a bevel, an open spindle hole and planar label UVs.
function pressing() {
  const profile = [[.0036, -.001], [.148, -.001], [radius, 0], [.148, .001], [.0036, .001]]
  const shape = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 80)
  const { position, uv } = shape.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, .5 + position.getX(i) / (2 * radius), .5 - position.getZ(i) / (2 * radius))
  }
  return shape
}

// Reuse the two canvases across track changes. The asymmetrical cue tape
// makes a small push back and forth on the record easy to read.
function printRecord(map: THREE.CanvasTexture, side: number, track?: Track) {
  const seed = Array.from(track?.id ?? "").reduce((n, s) => Math.imul(n, 31) + s.charCodeAt(0), 0)
  const rand = random(seed)
  const paper = track
    ? ["#ecb446", "#8cbce9", "#e9dcc7", "#ff7866", "#ffba91", "#93bab2"][Math.floor(rand() * 6)]
    : side ? "#93bab2" : "#ecb446"
  const c = map.image.getContext("2d")!
  c.save()
  c.translate(256, 256)
  c.fillStyle = "#111115"
  c.fillRect(-256, -256, 512, 512)
  for (let r = 93; r < 253; r += 2) {
    c.strokeStyle = r % 32 < 4 ? "#454046" : "#28282e"
    c.lineWidth = r % 32 < 4 ? 1.5 : .85
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.stroke()
  }
  c.fillStyle = paper
  c.beginPath()
  c.arc(0, 0, 85, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = "#191820"
  c.textAlign = "center"
  c.font = "italic 900 36px Arial"
  c.fillText("RAF", 0, -24)
  c.font = "bold 18px monospace"
  const face = track && downtownSide(track.url)
  c.fillText(face ?? (side ? "B" : "A"), -56, 6)
  c.fillText("33", 54, 6)
  c.font = "bold 16px Arial"
  c.fillText(track?.title.toUpperCase().slice(0, 30) ?? (side ? "SCRATCH" : "MIX"), 0, 36, 134)
  c.font = "bold 11px Arial"
  c.fillText(track?.artist ?? "BROOKLYN", 0, 55, 104)
  c.rotate((side ? -.8 : .8) + rand() * .35)
  c.fillStyle = "#fff3cf"
  c.fillRect(-8, -162, 16, 87)
  c.fillStyle = "#ff5e32"
  c.fillRect(-8, -155, 16, 13)
  c.restore()
  map.needsUpdate = true
}

export function recordTransfer(root: THREE.Group, reduced: boolean) {
  const sleeve = root.getObjectByName("sleeve")!
  const fader = root.getObjectByName("volumeFader")!
  const origin = root.worldToLocal(sleeve.getWorldPosition(new THREE.Vector3()))
  const rest = sleeve.position.y
  const tilt = sleeve.rotation.x
  const shape = pressing()
  const decks = root.getObjectsByProperty("name", "platter").map((platter, side) => {
    const map = paint(512, 512, () => {})
    printRecord(map, side)
    const disc = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({
      map, emissiveMap: map, emissive: "#797675", metalness: .14, roughness: .32,
    }))
    disc.name = "decks"
    disc.position.y = seat
    disc.receiveShadow = true
    platter.add(disc)
    const end = root.worldToLocal(disc.getWorldPosition(new THREE.Vector3()))
    const arm = platter.parent!.getObjectByName("tonearm")!
    const key = platter.parent!.getObjectByName("startStop")!
    const marker = platter.parent!.getObjectByName("speedMarker")!
    return { platter, arm, key, marker, map, disc, end, sweep: 0 }
  })

  let transfer: { side: Side; lifted: number; start?: number } | undefined
  let loaded: Side | null = null
  let last = 0

  function land(side: Side) {
    const { disc, platter } = decks[side]
    platter.add(disc)
    disc.position.set(0, seat, 0)
    disc.rotation.set(0, -platter.rotation.y, 0)
    sleeve.position.y = rest
    sleeve.rotation.x = tilt
    transfer = undefined
  }

  function load(track: Track, side: Side, fromCrate: boolean) {
    if (transfer) land(transfer.side)
    const { disc, map } = decks[side]
    printRecord(map, side, track)
    if (reduced || !fromCrate) return
    root.add(disc)
    // Continue from the hand's height on a pull, or lift from rest on a tap.
    transfer = { side, lifted: clamp((sleeve.position.y - rest) / .113, 0, 1) }
  }

  function update(volume: number, selected: Side | null, playing: Side | null, pressed: Side | null) {
    loaded = selected
    decks.forEach((deck, side) => {
      deck.key.position.y = pressed === side ? .097 : .1
      deck.marker.visible = playing === side
    })
    fader.position.x = lerp(-.071, .071, clamp(volume / 100, 0, 1))
  }

  function tick(now: number) {
    const step = reduced ? 1 : clamp((now - last) / 260, 0, .25)
    last = now
    if (transfer) {
      transfer.start ??= now
      const { side, start } = transfer
      const { disc, end } = decks[side]
      const t = (now - start) / 1040
      // The camera leaves the crate in 850 ms. Pull the sleeve with it,
      // clear the open top, then roll the record flat over the spindle.
      const lift = lerp(transfer.lifted, 1, smoothstep(t, 0, .19))
      const peel = .321 * smoothstep(t, .08, .32)
      const carry = smoothstep(t, .3, .78)
      const bank = Math.sin(Math.PI * carry)
      sleeve.position.y = rest + .113 * lift * (1 - smoothstep(t, .32, .59))
      sleeve.rotation.x = tilt + .16 * lift * (1 - smoothstep(t, .32, .59))
      disc.position.set(
        lerp(origin.x, end.x, carry),
        lerp(origin.y + .113 * lift + peel, end.y + .09, carry) + .22 * bank - .09 * smoothstep(t, .78, .87),
        lerp(origin.z - .006 + peel * Math.sin(sleeve.rotation.x), end.z, carry),
      )
      disc.rotation.set((Math.PI / 2 + sleeve.rotation.x) * (1 - carry), .18 * bank, -.23 * bank)
      if (t >= .87) land(side)
    }
    let moving = !!transfer
    decks.forEach((deck, side) => {
      // Stopping the motor leaves the needle on the record for the next start.
      const active = loaded === side && transfer?.side !== side
      const target = active ? 1 : 0
      if (deck.sweep === target) return
      deck.sweep = clamp(deck.sweep + (active ? step : -step), 0, 1)
      const swing = smoothstep(deck.sweep, .06, .94)
      const raise = Math.sin(Math.PI * deck.sweep)
      deck.arm.rotation.set(.008 * swing - .067 * raise, -.395 * swing, 0, "YXZ")
      if (deck.sweep !== target) moving = true
    })
    return moving
  }

  return { load, update, tick }
}
