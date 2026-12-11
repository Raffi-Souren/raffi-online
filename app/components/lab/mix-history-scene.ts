import * as THREE from "three"
import { getMixEra, MIX_LOOKS, mixTokens, type MixEra, type MixEraId } from "@/lib/mix-history"
import { createExplodedScene, MONO, SANS, type ExplodedSceneController, type ExplodedSceneState, type Layer, type LayerLabelPoint, type SceneKit, type Stage, type Vec } from "./exploded-scene"

export type { LayerLabelPoint }
export type MixHistorySceneState = ExplodedSceneState<MixEraId>
export type MixHistorySceneController = ExplodedSceneController<MixEraId>

/** Each era's room: the backdrop and the platform the setup stands on. */
const STAGES: Record<MixEraId, Stage> = {
  // The setups are low and wide, so they stand a little closer than the code eras' machines.
  vinyl: { clear: 0x1a1210, floor: 0x3b2a20, scale: 1.12 },
  timecode: { clear: 0x0e171b, floor: 0x203339, scale: 1.1 },
  cdj: { clear: 0x0c0c13, floor: 0x24222f, scale: 1.1 },
  standalone: { clear: 0x140f1d, floor: 0x2d2440, scale: 1.12 },
  open: { clear: 0x0a1410, floor: 0x1c3326, scale: 1.12 },
}

// A record turns at 33⅓ revolutions a minute.
const THIRTY_THREE = 100 / 3 / 60
const TABLE_TOP = 0.78

/**
 * The art of the mix, as five DJ setups that come apart in layers. Every model
 * is schematic and unbranded: plain shapes, drawn screens, no logos.
 */
export function createMixHistoryScene(
  host: HTMLDivElement,
  initial: MixHistorySceneState,
  onContextLost: () => void,
  onLabels: (points: LayerLabelPoint[]) => void,
): MixHistorySceneController {
  return createExplodedScene(host, initial, onContextLost, onLabels, { stages: STAGES, build: buildEra })
}

function buildEra(eraId: MixEraId, kit: SceneKit) {
  const { standard, geometry, keep, box, cylinder, texture, picture, card, many, grid, layer, spread, spin } = kit
  const era = getMixEra(eraId)

  // ------------------------------------------------------------ pictures ---

  /** A record's face: grooves, a run-out, and a paper label in the middle. */
  function recordFace(label: string, color: string, options: { vinyl?: string; ink?: string; tone?: boolean } = {}) {
    return texture(512, 512, (context) => {
      context.fillStyle = options.vinyl ?? "#141414"
      context.beginPath(); context.arc(256, 256, 256, 0, Math.PI * 2); context.fill()
      // Grooves: tight rings, with a wider gap between the tracks.
      for (let radius = 250; radius > 96; radius -= 3) {
        const gap = [196, 150].some((edge) => Math.abs(radius - edge) < 4)
        context.strokeStyle = gap ? "rgba(255, 255, 255, 0.02)" : options.tone ? "rgba(140, 200, 255, 0.16)" : "rgba(255, 255, 255, 0.08)"
        context.lineWidth = 1.2
        context.beginPath(); context.arc(256, 256, radius, 0, Math.PI * 2); context.stroke()
      }
      // A sheen across the grooves, so the record reads as turning.
      const sheen = context.createLinearGradient(80, 80, 432, 432)
      sheen.addColorStop(0.35, "rgba(255, 255, 255, 0)")
      sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.12)")
      sheen.addColorStop(0.65, "rgba(255, 255, 255, 0)")
      context.fillStyle = sheen
      context.beginPath(); context.arc(256, 256, 250, 0, Math.PI * 2); context.arc(256, 256, 92, 0, Math.PI * 2, true); context.fill()
      context.fillStyle = color
      context.beginPath(); context.arc(256, 256, 88, 0, Math.PI * 2); context.fill()
      context.fillStyle = options.ink ?? "#f6efe0"
      context.textAlign = "center"
      context.font = `bold 34px ${SANS}`
      context.fillText(label, 256, 230)
      context.font = `18px ${SANS}`
      context.fillText(options.tone ? "33⅓ · CONTROL" : "33⅓ RPM", 256, 300)
      context.fillStyle = "#cfcfcf"
      context.beginPath(); context.arc(256, 256, 7, 0, Math.PI * 2); context.fill()
    })
  }

  /** A scrolling waveform, the picture DJs started mixing by. */
  function waveform(width: number, height: number, color: string, beatEvery: number, phase = 0) {
    return card(width, height, "#0b0d10", (context) => {
      const middle = height / 2
      for (let x = 0; x < width; x += 3) {
        const beat = ((x + phase) % beatEvery) < beatEvery * 0.18
        const level = (beat ? 0.9 : 0.32) * (0.75 + 0.25 * Math.sin((x + phase) * 0.21)) * (height / 2 - 4)
        context.fillStyle = beat ? color : `${color}99`
        context.fillRect(x, middle - level, 2, level * 2)
      }
      context.fillStyle = "#ffffff"
      context.fillRect(width / 2 - 1, 0, 2, height)
    })
  }

  /** The era's screen as the DJ saw it, in the era's colors, tempos lit. */
  function screenTexture(target: MixEra, options: { width?: number; height?: number; size?: number; line?: number; top?: number; left?: number } = {}) {
    const look = MIX_LOOKS[target.id]
    const width = options.width ?? 640
    const height = options.height ?? 360
    const size = options.size ?? 24
    const line = options.line ?? 50
    const left = options.left ?? 22
    const font = look.font === "mono" ? MONO : look.font
    return card(width, height, look.background, (context) => {
      context.font = `${size - 6}px ${font}`
      context.fillStyle = look.tones.dim
      context.fillText(target.screen.title.toUpperCase(), left, 14)
      context.font = `${size}px ${font}`
      target.screen.lines.forEach((text, row) => {
        let x = left
        for (const token of mixTokens(text)) {
          context.fillStyle = look.tones[token.tone]
          context.fillText(token.text, x, (options.top ?? 48) + row * line)
          x += context.measureText(token.text).width
        }
      })
      context.font = `${size - 5}px ${font}`
      context.fillStyle = look.tones.dim
      context.fillText(target.screen.status, left, height - size - 6)
    })
  }

  // --------------------------------------------------------------- parts ---

  function table(entry: Layer, width: number, depth: number, color: number, z = 0) {
    box(entry.group, [width, 0.12, depth], [0, TABLE_TOP - 0.06, z], standard(color, { rough: 0.7 }))
    for (const x of [-width / 2 + 0.25, width / 2 - 0.25]) box(entry.group, [0.1, TABLE_TOP - 0.12, depth - 0.25], [x, (TABLE_TOP - 0.12) / 2, z], standard(color, { rough: 0.7 }))
  }

  /** A direct-drive turntable, parted out into the layers it's given. */
  function turntable(x: number, z: number, into: { plinth: Layer; motor: Layer; arm: Layer; record: Layer }, record: { label: string; color: string; vinyl?: string; ink?: string; tone?: boolean }) {
    const top = TABLE_TOP + 0.3
    const centre: Vec = [x - 0.24, 0, z]
    // The plinth: brushed metal, rubber feet, the start button and the pitch fader.
    const metal = standard(0x9aa1a8, { metal: 0.6, rough: 0.38 })
    box(into.plinth.group, [1.95, 0.3, 1.5], [x, TABLE_TOP + 0.15, z], metal)
    box(into.plinth.group, [1.97, 0.02, 1.52], [x, top - 0.005, z], standard(0x2b2e33, { rough: 0.5 }))
    for (const dx of [-0.82, 0.82]) for (const dz of [-0.6, 0.6]) cylinder(into.plinth.group, 0.08, 0.04, [x + dx, TABLE_TOP + 0.02, z + dz], standard(0x18191b), undefined, 12)
    box(into.plinth.group, [0.24, 0.03, 0.16], [x - 0.78, top + 0.01, z + 0.6], standard(0xd8dde2, { metal: 0.4 }))
    box(into.plinth.group, [0.05, 0.012, 0.56], [x + 0.78, top + 0.002, z + 0.32], standard(0x0e0f10))
    box(into.plinth.group, [0.14, 0.05, 0.09], [x + 0.78, top + 0.03, z + 0.26], standard(0x1c1d20))
    cylinder(into.plinth.group, 0.05, 0.02, [x + 0.62, top + 0.01, z - 0.62], standard(0xff5a3c, { emissive: 0xff3b1f, glow: 1.1 }), undefined, 12)
    // The motor, and the platter that sits right on it, its strobe dots round the rim.
    cylinder(into.motor.group, 0.28, 0.12, [centre[0], top - 0.06, z], standard(0x8a6a3c, { metal: 0.7, rough: 0.3 }))
    const platter = new THREE.Group()
    platter.position.set(centre[0], top + 0.05, z)
    cylinder(platter, 0.66, 0.1, [0, 0, 0], standard(0xc8cdd2, { metal: 0.75, rough: 0.25 }), undefined, 64)
    const dots = Array.from({ length: 48 }, (_, index): Vec => {
      const angle = (index / 48) * Math.PI * 2
      return [Math.cos(angle) * 0.665, 0, Math.sin(angle) * 0.665]
    })
    many(platter, new THREE.BoxGeometry(0.018, 0.03, 0.018), standard(0x3a3d41), dots)
    cylinder(platter, 0.62, 0.012, [0, 0.056, 0], standard(0x26272a, { rough: 0.95 }), undefined, 48)
    into.motor.group.add(platter)
    spin(platter, THIRTY_THREE)
    // The tonearm: a pivot at the back right, the arm reaching onto the outer grooves.
    const pivot: Vec = [x + 0.66, top, z - 0.48]
    const needle: Vec = [centre[0] + 0.34, top + 0.13, z + 0.3]
    const reach = Math.hypot(needle[0] - pivot[0], needle[2] - pivot[2])
    const heading = Math.atan2(needle[0] - pivot[0], needle[2] - pivot[2])
    const chrome = standard(0xdfe3e7, { metal: 0.85, rough: 0.2 })
    cylinder(into.arm.group, 0.15, 0.06, [pivot[0], top + 0.03, pivot[2]], standard(0x2a2c30, { metal: 0.5 }))
    cylinder(into.arm.group, 0.05, 0.14, [pivot[0], top + 0.12, pivot[2]], chrome, undefined, 16)
    const arm = new THREE.Group()
    arm.position.set(pivot[0], top + 0.17, pivot[2])
    arm.rotation.y = heading
    box(arm, [0.035, 0.035, reach], [0, 0, reach / 2], chrome)
    box(arm, [0.12, 0.03, 0.17], [0, -0.02, reach + 0.04], standard(0x1b1c1f))
    cylinder(arm, 0.08, 0.14, [0, 0, -0.17], standard(0x2c2e31, { metal: 0.6 }), [Math.PI / 2, 0, 0], 20)
    into.arm.group.add(arm)
    // The record, turning with the platter.
    const disc = new THREE.Group()
    disc.position.set(centre[0], top + 0.12, z)
    cylinder(disc, 0.6, 0.016, [0, 0, 0], standard(record.vinyl ? new THREE.Color(record.vinyl).getHex() : 0x111111, { rough: 0.35 }), undefined, 64)
    const face = new THREE.Mesh(geometry(new THREE.CircleGeometry(0.6, 64)), keep(new THREE.MeshBasicMaterial({ map: recordFace(record.label, record.color, record), toneMapped: false })))
    face.rotation.x = -Math.PI / 2
    face.position.y = 0.0085
    disc.add(face)
    into.record.group.add(disc)
    spin(disc, THIRTY_THREE)
    return { centre, top }
  }

  /** A mixer face: rows of knobs per channel, then the channel faders, then a crossfader. */
  function mixerFace(entry: Layer, x: number, z: number, width: number, depth: number, channels: number, y: number, color = 0x1c1e22) {
    box(entry.group, [width, 0.03, depth], [x, y, z], standard(color, { rough: 0.45 }))
    const step = width / (channels + 0.6)
    const first = x - (step * (channels - 1)) / 2
    const knobs = grid(channels, 4, [first, y + 0.05, z - depth / 2 + 0.22], [step, 0.2])
    many(entry.group, new THREE.CylinderGeometry(0.045, 0.05, 0.07, 14), standard(0x2b2d31, { rough: 0.4 }), knobs)
    many(entry.group, new THREE.BoxGeometry(0.012, 0.005, 0.04), standard(0xf2f2f2), knobs.map(([kx, , kz]): Vec => [kx, y + 0.087, kz - 0.025]))
    for (let channel = 0; channel < channels; channel++) {
      const fx = first + channel * step
      box(entry.group, [0.02, 0.006, 0.36], [fx, y + 0.018, z + depth / 2 - 0.42], standard(0x08090a))
      box(entry.group, [0.1, 0.05, 0.07], [fx, y + 0.04, z + depth / 2 - 0.36 - (channel % 2) * 0.1], standard(0xe5e7ea))
      // A level meter beside each fader.
      for (let led = 0; led < 5; led++) box(entry.group, [0.03, 0.01, 0.025], [fx + step * 0.32, y + 0.02, z + depth / 2 - 0.3 - led * 0.05], standard(led < 3 ? 0x5bff7a : 0xffc23d, { emissive: led < 3 ? 0x2bd94e : 0xff9d1f, glow: led < 3 - channel % 2 ? 1.3 : 0.1 }))
    }
    box(entry.group, [width * 0.5, 0.006, 0.02], [x, y + 0.018, z + depth / 2 - 0.1], standard(0x08090a))
    box(entry.group, [0.07, 0.05, 0.11], [x - 0.04, y + 0.04, z + depth / 2 - 0.1], standard(0xe5e7ea))
  }

  function laptop(entry: Layer, at: Vec, width: number, tilt: number, screen: THREE.Texture) {
    const shell = standard(0xb9bfc6, { metal: 0.55, rough: 0.35 })
    const depth = width * 0.68
    box(entry.group, [width, 0.05, depth], [at[0], at[1] + 0.025, at[2]], shell)
    box(entry.group, [width * 0.86, 0.006, depth * 0.45], [at[0], at[1] + 0.053, at[2] - depth * 0.1], standard(0x1d2026))
    const lid = width * 0.64
    const hinge: Vec = [at[0], at[1] + 0.05, at[2] - depth / 2]
    const onLid = (up: number, out = 0): Vec => [hinge[0], hinge[1] + up * Math.cos(tilt) + out * Math.sin(tilt), hinge[2] - up * Math.sin(tilt) + out * Math.cos(tilt)]
    box(entry.group, [width, lid, 0.035], onLid(lid / 2, -0.02), shell, [-tilt, 0, 0])
    picture(entry.group, [width * 0.93, lid * 0.9], onLid(lid / 2, 0.002), screen, [-tilt, 0, 0])
    return { onLid, lid }
  }

  /** Headphones, left on the table between mixes. */
  function headphones(entry: Layer, at: Vec, turn: number) {
    const group = new THREE.Group()
    group.position.set(...at)
    group.rotation.y = turn
    const band = new THREE.Mesh(geometry(new THREE.TorusGeometry(0.2, 0.022, 8, 24, Math.PI)), standard(0x1b1b1e))
    band.rotation.x = -Math.PI / 2
    group.add(band)
    for (const side of [-1, 1]) cylinder(group, 0.1, 0.06, [side * 0.2, 0.03, 0], standard(0x232326, { rough: 0.5 }), undefined, 20)
    entry.group.add(group)
  }

  /** The club's player: a deck with a jog wheel and a display, simplified. */
  function player(into: { body: Layer; jog: Layer; screen: Layer }, x: number, z: number, display: THREE.Texture, options: { width?: number } = {}) {
    const width = options.width ?? 1.55
    const top = TABLE_TOP + 0.32
    box(into.body.group, [width, 0.32, 2.0], [x, TABLE_TOP + 0.16, z], standard(0x1a1b1f, { metal: 0.25, rough: 0.45 }))
    box(into.body.group, [width - 0.06, 0.012, 1.94], [x, top + 0.004, z], standard(0x2a2c31, { rough: 0.5 }))
    // Play and cue, lit, at the front left; tempo fader on the right; the slot for your stick.
    cylinder(into.body.group, 0.1, 0.04, [x - width / 2 + 0.22, top + 0.02, z + 0.78], standard(0x47ff8a, { emissive: 0x1fd660, glow: 1.4 }), undefined, 24)
    cylinder(into.body.group, 0.1, 0.04, [x - width / 2 + 0.22, top + 0.02, z + 0.5], standard(0xffa43d, { emissive: 0xff8a1f, glow: 1.2 }), undefined, 24)
    box(into.body.group, [0.03, 0.006, 0.62], [x + width / 2 - 0.17, top + 0.008, z + 0.4], standard(0x08090a))
    box(into.body.group, [0.12, 0.05, 0.08], [x + width / 2 - 0.17, top + 0.03, z + 0.32], standard(0xd5d8dc))
    box(into.body.group, [0.22, 0.02, 0.05], [x - width / 2 + 0.25, top + 0.01, z - 0.82], standard(0x7cc8ff, { emissive: 0x3aa8ff, glow: 1.1 }))
    // The jog wheel and the ring display at its centre.
    const jog = new THREE.Group()
    jog.position.set(x, top + 0.05, z + 0.32)
    cylinder(jog, 0.5, 0.08, [0, 0, 0], standard(0x2e3035, { metal: 0.4, rough: 0.3 }), undefined, 48)
    cylinder(jog, 0.45, 0.012, [0, 0.045, 0], standard(0xbfc4ca, { metal: 0.8, rough: 0.25 }), undefined, 48)
    cylinder(jog, 0.16, 0.014, [0, 0.055, 0], standard(0x10151c, { emissive: 0x2a6fd6, glow: 0.7 }), undefined, 32)
    into.jog.group.add(jog)
    // The display, tilted up at the back.
    picture(into.screen.group, [width * 0.68, width * 0.38], [x, top + 0.2, z - 0.62], display, [-0.75, 0, 0])
    box(into.screen.group, [width * 0.74, width * 0.43, 0.04], [x, top + 0.19, z - 0.645], standard(0x121317), [-0.75, 0, 0])
    return jog
  }

  function playerDisplay(bpm: string, pitch: string, track: string) {
    return card(400, 220, "#050a12", (context) => {
      context.font = `bold 22px ${MONO}`
      context.fillStyle = "#6f8ab2"
      context.fillText(track, 14, 12)
      context.fillStyle = "#e9f1ff"
      context.font = `bold 52px ${MONO}`
      context.fillText(bpm, 14, 44)
      context.font = `bold 26px ${MONO}`
      context.fillStyle = "#ff4c4c"
      context.fillText(pitch, 250, 64)
      // The track's overview, with the play head.
      for (let x = 14; x < 386; x += 3) {
        const level = 10 + 18 * Math.abs(Math.sin(x * 0.07) * Math.cos(x * 0.013))
        context.fillStyle = x < 150 ? "#3b5a86" : "#7fb2ff"
        context.fillRect(x, 168 - level, 2, level * 2)
      }
      context.fillStyle = "#ffffff"
      context.fillRect(150, 130, 2, 76)
    })
  }

  // -------------------------------------------------------------- setups ---

  function buildVinyl() {
    // 0 · the table, the decks' cases, a crate on the floor
    const base = layer(0, [0, 0, 0], [-3.15, TABLE_TOP + 0.1, 0.9])
    table(base, 6.9, 2.3, 0x6b4a32)
    // 1 · the motors and platters
    const motors = layer(1, [0, 1.05, 0], [-2.44, TABLE_TOP + 0.45, 0.55])
    // 2 · the mixer
    const mixer = layer(2, [0, 1.75, 0.55], [0, TABLE_TOP + 0.35, -0.1])
    // 3 · the tonearms
    const arms = layer(3, [0, 2.35, -0.2], [2.86, TABLE_TOP + 0.55, -0.48])
    // 4 · the records
    const records = layer(4, [0, 3.05, 0.1], [-2.44, TABLE_TOP + 0.45, 0])
    turntable(-2.2, 0, { plinth: base, motor: motors, arm: arms, record: records }, { label: "A1", color: "#b8322a" })
    turntable(2.2, 0, { plinth: base, motor: motors, arm: arms, record: records }, { label: "B2", color: "#e9dcc0", ink: "#2c2a25" })
    box(mixer.group, [0.9, 0.3, 1.4], [0, TABLE_TOP + 0.15, 0], standard(0x2a2c30, { metal: 0.3, rough: 0.45 }))
    mixerFace(mixer, 0, 0, 0.84, 1.34, 2, TABLE_TOP + 0.315, 0x3b3e43)
    headphones(base, [-0.95, TABLE_TOP + 0.03, 0.88], 0.4)
    // A crate on the floor, records standing in it.
    const crate = standard(0x8a6a44, { rough: 0.8 })
    box(base.group, [0.85, 0.5, 0.7], [3.85, 0.25, 1.35], crate)
    const sleeves = [0x2b5fa8, 0xe2c14a, 0x1a1a1a, 0xc23b2e, 0xe8e2d4, 0x3a8a5c, 0x1a1a1a, 0xd77a2b]
    sleeves.forEach((color, index) => box(base.group, [0.66, 0.62, 0.02], [3.85, 0.42, 1.08 + index * 0.075], standard(color, { rough: 0.85 }), [-0.12 + (index % 3) * 0.06, 0, 0]))
    // The next record's sleeve, notes in pencil, by the right deck.
    const notes = card(512, 512, MIX_LOOKS.vinyl.background, (context) => {
      context.fillStyle = "#d9ccaf"
      context.fillRect(0, 0, 512, 34)
      context.fillStyle = MIX_LOOKS.vinyl.tones.text
      context.font = `30px ${MIX_LOOKS.vinyl.font}`
      era.screen.lines.forEach((text, row) => {
        let x = 26
        for (const token of mixTokens(text)) {
          context.fillStyle = MIX_LOOKS.vinyl.tones[token.tone]
          context.fillText(token.text, x, 70 + row * 80)
          x += context.measureText(token.text).width
        }
      })
    })
    const sleeve = picture(records.group, [0.95, 0.95], [1.05, TABLE_TOP + 0.005, 1.55], notes, [-Math.PI / 2, 0, 0.18])
    spread(records, sleeve, [0.3, -1.2, 0.2], [0.9, 0, 0])
  }

  function buildTimecode() {
    // 0 · the same decks and mixer, now remote controls for the laptop
    const base = layer(0, [0, 0, 0], [-3.15, TABLE_TOP + 0.35, 0.95])
    table(base, 6.9, 2.7, 0x3e4a50, -0.15)
    // 1 · the control vinyl
    const control = layer(1, [0, 1.25, 0.25], [-2.44, TABLE_TOP + 0.45, 0.2])
    // 2 · the interface box
    const box2 = layer(2, [0, 1.45, 0.2], [-0.86, TABLE_TOP + 0.3, -0.95])
    // 3 · the laptop
    const computer = layer(3, [0, 1.6, -0.25], [0.85, TABLE_TOP + 1.25, -0.95])
    // 4 · the waveforms float off the screen
    const waves = layer(4, [0, 2.35, 0.6], [0, TABLE_TOP + 1.45, -0.6])
    const parts = { plinth: base, motor: base, arm: base, record: control }
    turntable(-2.2, 0.2, parts, { label: "CONTROL A", color: "#f2f2f2", vinyl: "#e9edf1", ink: "#1a1d22", tone: true })
    turntable(2.2, 0.2, parts, { label: "CONTROL B", color: "#f2f2f2", vinyl: "#e9edf1", ink: "#1a1d22", tone: true })
    box(base.group, [0.9, 0.3, 1.4], [0, TABLE_TOP + 0.15, 0.2], standard(0x2a2c30, { metal: 0.3, rough: 0.45 }))
    mixerFace(base, 0, 0.2, 0.84, 1.34, 2, TABLE_TOP + 0.315, 0x3b3e43)
    // The interface: a small metal box, its jacks along the front, wired to both decks and the laptop.
    box(box2.group, [0.62, 0.16, 0.42], [-0.86, TABLE_TOP + 0.08, -0.95], standard(0xb7bdc4, { metal: 0.6, rough: 0.3 }))
    many(box2.group, new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10), standard(0xd9b24a, { metal: 0.8, rough: 0.3 }), grid(6, 1, [-1.1, TABLE_TOP + 0.09, -0.73], [0.095, 0]), [Math.PI / 2, 0, 0])
    cylinder(box2.group, 0.022, 0.02, [-0.62, TABLE_TOP + 0.165, -0.82], standard(0x5bd3ff, { emissive: 0x2ab8ff, glow: 1.3 }), undefined, 10)
    const cable = standard(0x101214, { rough: 0.6 })
    box(box2.group, [1.0, 0.02, 0.02], [-1.6, TABLE_TOP + 0.01, -0.98], cable)
    box(box2.group, [0.02, 0.02, 0.4], [-0.86, TABLE_TOP + 0.01, -0.55], cable)
    // The laptop on its stand, behind the mixer.
    box(computer.group, [0.9, 0.04, 0.65], [0.6, TABLE_TOP + 0.42, -0.95], standard(0xcfd3d8, { metal: 0.6, rough: 0.3 }))
    for (const dx of [-0.38, 0.38]) box(computer.group, [0.04, 0.42, 0.04], [0.6 + dx, TABLE_TOP + 0.21, -0.75], standard(0xcfd3d8, { metal: 0.6, rough: 0.3 }), [0.35, 0, 0])
    const deckView = card(640, 400, MIX_LOOKS.timecode.background, (context) => {
      context.font = `22px ${MONO}`
      const look = MIX_LOOKS.timecode
      for (const [row, text] of [[0, era.screen.lines[0]], [1, era.screen.lines[2]]] as const) {
        let x = 18
        for (const token of mixTokens(text)) {
          context.fillStyle = look.tones[token.tone]
          context.fillText(token.text, x, 18 + row * 170)
          x += context.measureText(token.text).width
        }
      }
      context.fillStyle = look.tones.dim
      context.fillText("crate ▸ 10,214 tracks", 18, 352)
    })
    const { onLid, lid } = laptop(computer, [0.6, TABLE_TOP + 0.44, -0.9], 1.4, 0.32, deckView)
    computer.anchor.set(...onLid(lid, 0.05))
    // Two waveforms, A over B, kicks lined up down the middle.
    const upper = picture(waves.group, [1.15, 0.2], onLid(lid * 0.66, 0.03), waveform(512, 88, "#ff8a3d", 64), [-0.32, 0, 0])
    const lower = picture(waves.group, [1.15, 0.2], onLid(lid * 0.24, 0.03), waveform(512, 88, "#3fd2ff", 64, 9), [-0.32, 0, 0])
    spread(waves, upper, [0, 0.5, 0.25], [0.32, 0, 0])
    spread(waves, lower, [0, 0, 0.45], [0.32, 0, 0])
    waves.follow = upper
    waves.anchor.set(0, 0.16, 0)
  }

  function buildCdj() {
    // 0 · the booth
    const booth = layer(0, [0, 0, 0], [-3.2, TABLE_TOP - 0.1, 1.1])
    box(booth.group, [7.0, TABLE_TOP, 2.5], [0, TABLE_TOP / 2, 0], standard(0x15161b, { rough: 0.55 }))
    box(booth.group, [7.02, 0.06, 2.52], [0, TABLE_TOP - 0.03, 0], standard(0x2c2e36, { rough: 0.4 }))
    box(booth.group, [7.02, 0.05, 0.02], [0, 0.35, 1.26], standard(0xff3b5c, { emissive: 0xff1f45, glow: 1.2 }))
    // 1 · the four-channel mixer
    const mixer = layer(1, [0, 1.45, 0.55], [0, TABLE_TOP + 0.5, -0.4])
    box(mixer.group, [1.3, 0.34, 2.0], [0, TABLE_TOP + 0.17, 0], standard(0x1f2025, { metal: 0.25, rough: 0.45 }))
    mixerFace(mixer, 0, 0, 1.24, 1.94, 4, TABLE_TOP + 0.355, 0x2a2c31)
    picture(mixer.group, [0.5, 0.18], [0, TABLE_TOP + 0.373, -0.86], card(256, 92, "#08121c", (context) => {
      context.font = `bold 30px ${MONO}`
      context.fillStyle = "#7fd3ff"
      context.fillText("FX  ECHO  1/2", 14, 30)
    }), [-Math.PI / 2, 0, 0])
    // 2 · the players · 3 · their jog wheels · 4 · their screens
    const players = layer(2, [0, 0.9, 0], [-2.88, TABLE_TOP + 0.4, 0.6])
    const jogs = layer(3, [0, 1.95, 0.25], [-2.15, TABLE_TOP + 0.5, 0.32])
    const screens = layer(4, [0, 2.65, -0.25], [2.15, TABLE_TOP + 0.75, -0.62])
    const left = player({ body: players, jog: jogs, screen: screens }, -2.15, 0, playerDisplay("124.00", "+0.0%", "TRACK A"))
    player({ body: players, jog: jogs, screen: screens }, 2.15, 0, playerDisplay("124.0", "+2.5%", "TRACK B"))
    jogs.follow = left
    jogs.anchor.set(0, 0.05, 0)
    headphones(booth, [-0.98, TABLE_TOP + 0.03, 1.0], -0.3)
  }

  function buildStandalone() {
    // 0 · one case
    const chassis = layer(0, [0, 0, 0], [-2.8, TABLE_TOP + 0.2, 0.95])
    table(chassis, 6.6, 2.5, 0x2b2533)
    const shell = standard(0x17171b, { metal: 0.3, rough: 0.45 })
    box(chassis.group, [5.4, 0.22, 2.3], [0, TABLE_TOP + 0.11, 0], shell)
    for (const x of [-2.69, 2.69]) box(chassis.group, [0.06, 0.32, 2.3], [x, TABLE_TOP + 0.16, 0], shell)
    // 1 · the computer inside
    const computer = layer(1, [0, 0.95, 0], [0.95, TABLE_TOP + 0.35, -0.55])
    box(computer.group, [4.9, 0.04, 1.95], [0, TABLE_TOP + 0.24, 0], standard(0x1f5b3c, { rough: 0.5 }))
    many(computer.group, new THREE.BoxGeometry(0.26, 0.05, 0.18), standard(0x15181b), grid(4, 2, [-0.6, TABLE_TOP + 0.28, -0.7], [0.4, 0.34]))
    box(computer.group, [0.62, 0.12, 0.62], [0.95, TABLE_TOP + 0.32, -0.55], standard(0x9aa3ad, { metal: 0.7, rough: 0.3 }))
    for (let fin = 0; fin < 7; fin++) box(computer.group, [0.62, 0.1, 0.02], [0.95, TABLE_TOP + 0.42, -0.82 + fin * 0.09], standard(0xb5bdc6, { metal: 0.7, rough: 0.3 }))
    const label = card(256, 64, "#15181b", (context) => {
      context.font = `bold 34px ${MONO}`
      context.fillStyle = "#f6d28b"
      context.fillText("linux", 46, 12)
    })
    picture(computer.group, [0.36, 0.09], [-0.2, TABLE_TOP + 0.311, -0.7], label, [-Math.PI / 2, 0, 0])
    // 2 · the mixer section
    const mixer = layer(2, [0, 1.5, 0.15], [0, TABLE_TOP + 0.5, 0.3])
    mixerFace(mixer, 0, 0, 1.76, 2.2, 4, TABLE_TOP + 0.265, 0x232429)
    // 3 · the decks: jogs, pads, pitch faders
    const decks = layer(3, [0, 2.1, 0.3], [-1.85, TABLE_TOP + 0.55, 0.15])
    for (const side of [-1, 1]) {
      const x = side * 1.85
      box(decks.group, [1.95, 0.03, 2.2], [x, TABLE_TOP + 0.265, 0], standard(0x232429, { rough: 0.45 }))
      const jog = new THREE.Group()
      jog.position.set(x, TABLE_TOP + 0.32, 0.12)
      cylinder(jog, 0.55, 0.08, [0, 0, 0], standard(0x2e3035, { metal: 0.4, rough: 0.3 }), undefined, 48)
      cylinder(jog, 0.5, 0.012, [0, 0.045, 0], standard(0xbfc4ca, { metal: 0.8, rough: 0.25 }), undefined, 48)
      decks.group.add(jog)
      const pads = [0xff4d6d, 0xffb02e, 0x3fd2ff, 0x7cf29c]
      for (let row = 0; row < 2; row++) for (let column = 0; column < 4; column++) {
        box(decks.group, [0.2, 0.04, 0.14], [x - 0.45 + column * 0.3, TABLE_TOP + 0.295, 0.82 + row * 0.2], standard(pads[column], { emissive: pads[column], glow: row ? 0.5 : 1.0 }))
      }
      box(decks.group, [0.03, 0.006, 0.9], [x + side * 0.82, TABLE_TOP + 0.284, 0.05], standard(0x08090a))
      box(decks.group, [0.13, 0.05, 0.08], [x + side * 0.82, TABLE_TOP + 0.305, -0.05], standard(0xd5d8dc))
    }
    // 4 · the touchscreen, folded up at the back of the mixer
    const screen = layer(4, [0, 2.6, -0.2], [0, TABLE_TOP + 1.25, -1.05])
    box(screen.group, [1.6, 0.95, 0.05], [0, TABLE_TOP + 0.72, -1.0], standard(0x0f1013), [-0.42, 0, 0])
    picture(screen.group, [1.5, 0.84], [0, TABLE_TOP + 0.73, -0.975], screenTexture(era, { width: 704, height: 394, size: 27, line: 58, top: 50, left: 24 }), [-0.42, 0, 0])
  }

  function buildOpen() {
    // 0 · the circuit boards, on a bench, between the club's own players
    const boards = layer(0, [0, 0, 0], [-0.9, TABLE_TOP + 0.12, 0.85])
    table(boards, 6.9, 2.5, 0x9c7a52)
    box(boards.group, [2.0, 0.05, 2.1], [0, TABLE_TOP + 0.03, 0.05], standard(0x1d6b45, { rough: 0.45 }))
    const traces = card(512, 512, "#1d6b45", (context) => {
      context.strokeStyle = "#d9b24a"
      context.lineWidth = 4
      for (let line = 0; line < 14; line++) {
        context.beginPath()
        context.moveTo(30 + line * 32, 500)
        context.lineTo(30 + line * 32, 300 - (line % 4) * 30)
        context.lineTo(250 + (line % 5) * 40, 120 + (line % 3) * 40)
        context.stroke()
        context.fillStyle = "#e6c867"
        context.beginPath(); context.arc(250 + (line % 5) * 40, 120 + (line % 3) * 40, 7, 0, Math.PI * 2); context.fill()
      }
    })
    picture(boards.group, [1.96, 2.06], [0, TABLE_TOP + 0.056, 0.05], traces, [-Math.PI / 2, 0, 0])
    // Plywood sides: a deck built at home.
    const ply = standard(0xc9a46c, { rough: 0.85 })
    for (const x of [-1.02, 1.02]) box(boards.group, [0.04, 0.34, 2.1], [x, TABLE_TOP + 0.17, 0.05], ply)
    box(boards.group, [2.08, 0.34, 0.04], [0, TABLE_TOP + 0.17, 1.12], ply)
    // The club's players, either side.
    const club = { body: boards, jog: boards, screen: boards }
    player(club, -2.35, 0, playerDisplay("124.0", "MASTER", "PLAYER 1"), { width: 1.35 })
    player(club, 2.35, 0, playerDisplay("124.0", "SYNC", "PLAYER 2"), { width: 1.35 })
    // 1 · the Raspberry Pi
    const pi = layer(1, [0, 1.05, 0], [-0.4, TABLE_TOP + 0.25, -0.45])
    box(pi.group, [0.85, 0.03, 0.56], [-0.4, TABLE_TOP + 0.13, -0.45], standard(0x2f8f4e, { rough: 0.45 }))
    box(pi.group, [0.2, 0.03, 0.2], [-0.5, TABLE_TOP + 0.16, -0.45], standard(0xb8bec5, { metal: 0.7 }))
    for (let port = 0; port < 3; port++) box(pi.group, [0.14, 0.12, 0.15], [-0.04, TABLE_TOP + 0.2, -0.62 + port * 0.17], standard(0xc9cfd6, { metal: 0.7, rough: 0.3 }))
    many(pi.group, new THREE.CylinderGeometry(0.012, 0.012, 0.06, 6), standard(0xd9b24a, { metal: 0.8 }), grid(10, 2, [-0.78, TABLE_TOP + 0.16, -0.7], [0.07, 0.05]))
    // 2 · the controller chip, and the salvaged jog wheel it reads
    const controller = layer(2, [0, 1.65, 0.35], [0.45, TABLE_TOP + 0.55, 0.35])
    box(controller.group, [0.36, 0.02, 0.22], [0.55, TABLE_TOP + 0.13, -0.3], standard(0x1b1b1f))
    box(controller.group, [0.2, 0.04, 0.16], [0.6, TABLE_TOP + 0.16, -0.3], standard(0xc8ced5, { metal: 0.8, rough: 0.25 }))
    box(controller.group, [2.0, 0.025, 2.1], [0, TABLE_TOP + 0.35, 0.05], standard(0x1f2024, { rough: 0.5 }))
    const jog = new THREE.Group()
    jog.position.set(0, TABLE_TOP + 0.4, 0.35)
    cylinder(jog, 0.55, 0.08, [0, 0, 0], standard(0x2e3035, { metal: 0.4, rough: 0.3 }), undefined, 48)
    cylinder(jog, 0.5, 0.012, [0, 0.045, 0], standard(0xbfc4ca, { metal: 0.8, rough: 0.25 }), undefined, 48)
    cylinder(jog, 0.17, 0.014, [0, 0.055, 0], standard(0x10151c, { emissive: 0x7cf29c, glow: 0.5 }), undefined, 32)
    controller.group.add(jog)
    for (let index = 0; index < 4; index++) cylinder(controller.group, 0.06, 0.06, [-0.7 + index * 0.18, TABLE_TOP + 0.39, -0.6], standard(0x2b2d31), undefined, 14)
    // 3 · Mixxx on a small touchscreen
    const software = layer(3, [0, 2.2, -0.1], [0, TABLE_TOP + 1.2, -0.85])
    box(software.group, [1.3, 0.78, 0.05], [0, TABLE_TOP + 0.72, -0.82], standard(0x111214), [-0.4, 0, 0])
    picture(software.group, [1.22, 0.7], [0, TABLE_TOP + 0.73, -0.795], screenTexture(era, { width: 640, height: 368, size: 24, line: 54, top: 46 }), [-0.4, 0, 0])
    // 4 · the link: a cable to each of the club's players, lit while they talk
    const link = layer(4, [0, 0.55, 0.15], [1.25, TABLE_TOP + 0.35, -0.9])
    const lit = standard(0x7cf29c, { emissive: 0x3fe07a, glow: 1.6 })
    for (const side of [-1, 1]) {
      box(link.group, [1.0, 0.03, 0.03], [side * 1.32, TABLE_TOP + 0.12, -0.9], lit)
      box(link.group, [0.12, 0.08, 0.1], [side * 0.86, TABLE_TOP + 0.12, -0.9], standard(0xdfe3e7, { metal: 0.6 }))
    }
  }

  if (era.id === "vinyl") buildVinyl()
  else if (era.id === "timecode") buildTimecode()
  else if (era.id === "cdj") buildCdj()
  else if (era.id === "standalone") buildStandalone()
  else buildOpen()
}
