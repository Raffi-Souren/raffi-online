import { signalChargeSeconds, type SignalEnemy } from "./signal-lost"

// Paint the whole brood once, then sample clipped strips just like the wall textures.
// Every hunter has the same central target. Crests, claws and fins are ornamental.
const brood = [
  { species: "raker", shell: "#198881", rim: "#97f7c9", eye: "#77ffda", height: 1.61 },
  { species: "sail", shell: "#8359a8", rim: "#ffb1bc", eye: "#ff69ae", height: 1.65 },
  { species: "crown", shell: "#a34834", rim: "#ffdc99", eye: "#b7ff58", height: 1.96 },
  { species: "ray", shell: "#326ed7", rim: "#82f8ef", eye: "#8dffff", height: 1.87 },
  { species: "hopper", shell: "#c72c44", rim: "#ff9e77", eye: "#e8fc78", height: 1.66 },
] as const

export const HUNTER_W = 144, HUNTER_H = 164
const STRIDE = 2, CHARGE = 6, FLINCH = 9

export function hunterFrame(e: SignalEnemy, time: number) {
  const row = e.elite ? 2 : e.variant === "ray" ? 3 : e.variant === "hopper" ? 4 : e.id % 2
  const { species, height } = brood[row]
  const pose = e.hit > 0 ? "flinch" : e.charge > 0 ? "charge" : e.walking ? "stride" : "breathe"
  const column = pose === "flinch" ? FLINCH
    : pose === "charge" ? CHARGE + Math.min(2, Math.floor(3 * e.charge / signalChargeSeconds(e)))
    : pose === "stride" ? STRIDE + Math.floor((e.travel ?? 0) / .18) % 4
    : Math.floor(time * 2 + e.id) % 2
  return { species, height, column, row, pose }
}

export function createHunterArt() {
  const sheet = document.createElement("canvas")
  sheet.width = (FLINCH + 1) * HUNTER_W
  sheet.height = brood.length * HUNTER_H
  const c = sheet.getContext("2d")!
  c.lineJoin = "round"
  for (let row = 0; row < brood.length; row++) {
    for (let column = 0; column <= FLINCH; column++) {
      c.save()
      c.translate((column + .5) * HUNTER_W, row * HUNTER_H)
      c.beginPath()
      c.rect(-HUNTER_W / 2, 0, HUNTER_W, HUNTER_H)
      c.clip()
      paintHunter(c, brood[row], column)
      c.restore()
    }
  }
  return sheet
}

function paintHunter(c: CanvasRenderingContext2D, type: typeof brood[number], frame: number) {
  const sail = type.species === "sail", crown = type.species === "crown"
  const flinch = frame === FLINCH
  const fire = !flinch && frame >= CHARGE ? (frame - CHARGE + 1) / 3 : 0
  const stride = frame >= STRIDE && frame < CHARGE ? (frame - STRIDE) * Math.PI / 2 : 0
  const lift = Math.sin(stride), swing = frame >= STRIDE && frame < CHARGE ? Math.cos(stride) : 0
  const heave = (frame === 1 ? -2 : 0) + Math.abs(lift) * 3 - fire * 4 + (flinch ? 5 : 0)
  const ink = "#080e1c", shade = "#1a1b32", bone = flinch ? "#fffef7" : "#ffe7b4"
  const rim = flinch ? "#fffef7" : type.rim, color = flinch ? "#c9faff" : type.shell
  const eye = fire ? "#ffb42a" : type.eye
  const shell = c.createLinearGradient(-5, 12, 16, 92)
  shell.addColorStop(0, rim)
  shell.addColorStop(.38, color)
  shell.addColorStop(1, shade)
  function shape(d: string, fill: string | CanvasGradient, edge = 0) {
    const path = new Path2D(d)
    if (edge) {
      c.strokeStyle = ink
      c.lineWidth = edge
      c.stroke(path)
    }
    c.fillStyle = fill
    c.fill(path)
  }
  function glow(x: number, y: number, radius: number) {
    const halo = c.createRadialGradient(x, y, 0, x, y, radius)
    halo.addColorStop(0, "#ffffda")
    halo.addColorStop(.2, eye)
    halo.addColorStop(.45, eye + "72")
    halo.addColorStop(1, eye + "00")
    c.fillStyle = halo
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  c.fillStyle = "#03071398"
  c.beginPath()
  c.ellipse(0, 154, 51, 8, 0, 0, Math.PI * 2)
  c.fill()

  if (type.species === "ray") {
    // A floating coral ray with two trailing feelers and a ventral eye.
    c.translate(lift * 2, heave)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      shape(`M4 70 Q${46 + swing*9} 105 8 116 Q-2 133 24 143 Q-11 137 6 109 Q21 97 4 70Z`, color, 4)
      c.translate(13, 58)
      c.rotate(swing * .16 + .2 * fire + (flinch ? -.18 : 0))
      shape("M-9 2 Q17 -16 46 -46 Q30 -5 52 20 L40 18 L48 35 L28 27 L37 49 L0 22Z", shell, 5)
      shape("M-5 4 Q20 -22 44 -43 L20 1 L51 19 L14 10 L45 33 L9 18 L32 44Z", rim)
      shape("M-2 2 L27 -19 L15 2 L30 9 L7 6 L16 15 L0 12Z", color)
      c.restore()
    }
    shape("M-33 56 Q-26 21 0 15 Q26 21 33 56 L14 87 L0 105 L-14 87Z", shell, 5)
    shape("M-30 48 L0 56 L30 48 L17 72 L0 91 L-17 72Z", ink)
    shape("M0 20 L7 33 L0 50 L-7 33Z", rim)
    for (const x of [-14, 14]) glow(x, 58, 12)
    glow(0, 72, 7 + 24 * fire)
    return
  }
  if (type.species === "hopper") {
    // A six-legged pouncing shell. Three pairs of knees move out of phase.
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      for (let i = 0; i < 3; i++) {
        c.save()
        c.translate(10 + i*6, 75 + i*19 + Math.min(0, side * (i === 1 ? swing : lift)) * 12)
        c.scale(1 - i*.16, 1)
        shape("M0 0 L35 -37 L55 18 L44 42 L32 -8 L1 23Z", shell, 5)
        shape("M4 0 L35 -36 L51 10 L33 -17Z M46 15 L53 17 L44 41Z", bone)
        c.restore()
      }
      c.restore()
    }
    c.translate(lift * 3, heave)
    shape("M-40 71 Q-37 27 0 21 Q37 27 40 71 L27 103 L0 115 L-27 103Z", shell, 5)
    shape("M-35 65 L-24 41 L0 29 L24 41 L35 65 L18 49 L0 43 L-18 49Z", rim)
    shape("M-32 76 Q0 42 32 76 L10 104 H-10Z", ink, 4)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      glow(9, 69, 9)
      glow(23, 74, 8)
      c.translate(fire * 8, fire * 5)
      shape("M22 81 L40 73 L31 118 L4 129 L16 107Z", color, 4)
      shape("M33 92 L30 117 L4 128 L23 112Z M20 91 L16 108 L10 97Z", bone)
      c.restore()
    }
    if (fire) glow(0, 88, 9 + 25 * fire)
    return
  }

  // Opposing hocks lift from the floor while the supporting toes stay planted.
  for (const side of [-1, 1]) {
    const foot = Math.max(0, side * lift) * 13
    c.save()
    c.scale(side, 1)
    c.translate(side * swing * 4, -foot)
    shape("M4 87 Q32 82 42 105 L29 134 L43 149 L49 155 L23 154 L18 131 L24 111 L5 105Z", shade, 5)
    shape("M7 90 Q27 85 38 103 L26 112 L12 103Z", color)
    shape("M12 89 L32 92 L42 105 L30 97Z M31 111 L39 107 L26 130Z", rim)
    shape("M24 110 L34 111 L22 137 L26 149 L17 130Z", ink)
    shape("M22 139 L36 144 L43 153 L24 150Z", color)
    shape("M33 147 Q44 147 49 155 L40 153Z M27 149 L34 156 L26 154Z", bone)
    c.restore()
  }

  c.translate(lift * 3, heave)
  if (flinch) c.rotate(-.09)
  shape("M-36 50 Q0 26 36 50 L20 72 L12 94 L0 109 L-12 94 L-20 72Z", ink, 5)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    if (sail) {
      // A translucent fan sweeps back from the spine and opens to fire.
      c.save()
      c.translate(24, 52)
      c.rotate(.16 * fire)
      shape("M-6 2 Q7 -27 44 -44 Q29 -3 41 17 Q22 7 15 24Z", "#301b45", 4)
      shape("M0 2 L39 -38 L25 -6 L35 11 L14 6 L15 18Z", color)
      shape("M0 0 L41 -40 L9 -13Z M3 2 L28 -10 L5 7Z M12 10 L36 12 L16 6Z", rim)
      c.restore()
    } else if (crown) {
      // The larger hunter braces two extra emitters for its three-way volley.
      c.save()
      c.translate(26, 54)
      c.rotate(-fire * .5)
      shape("M0 0 L20 -22 L33 -9 L28 2 L22 -9 L8 16Z", color, 5)
      shape("M0 0 L21 -22 L32 -15 L22 -16Z", rim)
      shape("M28 -5 L40 -11 L39 5 L33 0 L24 7 L19 -10Z", bone, 3)
      glow(30, -3, 8 + 13 * fire)
      c.restore()
    } else {
      shape("M13 53 Q30 2 60 9 Q40 19 40 55 M29 55 L65 36 L42 63Z", shell, 5)
      shape("M21 42 Q37 11 58 10 Q37 25 31 43Z M38 52 L63 37 L49 51Z", rim)
    }
    // Segmented breastplate with exposed, luminous gill slits.
    shape("M2 51 Q27 35 41 55 L29 72 L4 79Z", color, 4)
    shape("M5 55 Q24 37 41 54 L29 50 L15 58Z", rim)
    for (let rib = 0; rib < 4; rib++) {
      c.save()
      c.translate(1, 67 + rib * 8)
      c.scale(1 - rib * .13, 1)
      shape("M0 1 Q14 0 25 -10 Q21 7 0 10Z", shade, 2)
      shape("M2 2 L23 -7 Q16 2 2 5Z", rib === 0 ? eye : color)
      c.restore()
    }

    // Long scissor blades fold forward as the throat opens.
    c.save()
    c.translate(34, 58)
    c.rotate(swing * side * .19 - .22 * fire + (flinch ? -.18 : 0))
    shape("M-5 -5 L9 -4 L19 21 L27 9 L20 33 L6 51 L-5 46 L5 23Z", shade, 5)
    shape("M-6 -9 Q13 -13 16 13 L3 18 L-8 6Z", shell, 3)
    shape("M-4 -10 L9 -7 L14 3 L4 -4 L-6 -3Z M12 26 L26 12 L18 31 L6 41Z", rim)
    if (sail) {
      shape("M12 29 L19 59 L-9 71 L-20 54 L-7 59 Q4 55 -3 44Z", color, 4)
      shape("M15 38 L19 59 L-8 70 L10 56Z M-7 59 L-20 54 L-5 66Z", bone)
    } else {
      shape("M12 29 Q26 56 1 78 L4 66 L-9 73 Q9 54 -3 44Z", color, 4)
      shape("M13 31 Q24 60 1 77 Q13 63 13 31Z M6 44 Q7 62 -10 74 L-3 58Z", bone)
    }
    c.restore()
    c.restore()
  }

  // Split crown, recessed eye clusters, ivory barbs and a bioluminescent throat.
  c.translate(0, flinch ? -4 : fire * 7)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    if (crown) {
      shape("M0 35 L3 5 L13 19 L24 4 L26 22 L43 11 L23 45Z", color, 5)
      shape("M4 6 L10 24 L3 20Z M23 6 L22 22 L14 23Z M42 12 L25 30 L26 23Z", bone)
    } else if (sail) {
      shape("M0 37 L0 3 Q22 12 23 43Z", shell, 4)
      shape("M1 4 L5 28 L15 32 L10 14Z", rim)
    }
    c.restore()
  }
  shape("M0 19 Q23 13 27 33 L19 56 L0 68 L-19 56 L-27 33 Q-23 13 0 19Z", ink, 6)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    shape("M-1 18 Q15 11 30 23 L22 32 L3 39 L0 48Z", shell)
    shape("M0 19 Q13 10 30 23 L16 21 L3 30Z M22 37 L29 36 L16 54 L11 51Z", rim)
    if (!sail) {
      glow(12, 38, 11)
      shape("M5 40 L21 33 Q18 42 5 40Z M13 46 L20 41 L17 46Z", "#ffffd8")
      shape("M12 36 L15 36 L13 42Z", ink)
    }
    c.translate(4 * fire, 2 * fire)
    shape("M9 49 L22 43 L18 63 L9 72 L11 57 L4 52Z", color, 3)
    shape("M19 50 L17 63 L7 73 L12 60Z M9 55 L5 63 L4 56Z", bone)
    c.restore()
  }
  if (sail) {
    glow(0, 37, 19)
    shape("M-18 35 Q0 20 18 35 Q0 53 -18 35Z", eye, 4)
    shape("M0 28 Q8 36 0 44 Q-8 36 0 28Z", ink)
    shape("M-15 35 Q-5 28 0 30 L-7 35Z", "#fffad6")
  }
  if (fire) glow(0, 58, 10 + fire * 26)
}
