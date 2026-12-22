import * as THREE from "three"
import { BADCO_PRINTS, printIds, type Place } from "@/lib/room-engine"
import { box, cylinder, face, grain, group, paint, radial, random, shadow, wire, wood } from "./kit"
import { buildWindows } from "./windows"
import { liliyanRug } from "./rug"
import { buildDesk } from "./desk"
import { buildBooth } from "./booth"
import { boxingGloves } from "./gloves"

export const screen = new THREE.Vector3(-1.7, 1.16, 0.82)

// Use only the brick cell from World's CC0 urban atlas, keeping the city asleep.
function brickWall(root: THREE.Group, requestFrame: () => void) {
  const map = paint(1024, 1024, (c) => {
    c.fillStyle = "#af8774"
    c.fillRect(0, 0, 1024, 1024)
    const rand = random(74)
    for (let j = 0; j < 16; j++)
      for (let i = -1; i < 5; i++) {
        c.fillStyle = ["#ab6043", "#814732", "#96523c", "#904f35"][Math.floor(rand() * 4)]
        c.fillRect(i * 205 + (j % 2) * 102, j * 64, 199, 59)
      }
    grain(c, 60)
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(4.9, 2.35)
  const image = new Image()
  image.onload = () => {
    const c = map.image.getContext("2d")!
    c.drawImage(image, 0, 0, 1024, 1024, 0, 0, 1024, 1024)
    map.needsUpdate = true
    requestFrame()
  }
  image.src = "/world/assets/materials/urban/albedo.webp"
  face(
    root,
    0,
    1.675,
    0,
    7,
    3.35,
    new THREE.MeshStandardMaterial({
      color: 0xffcab0,
      map,
      bumpMap: map,
      bumpScale: 0.007,
      roughness: 0.91,
    }),
  )
}

function parquet(root: THREE.Group) {
  const rand = random(44)
  const boards = ["#97562e", "#b07647", "#875034", "#a96840", "#904d27", "#ab6536"].map(wood)
  box(root, 0, -0.065, 2.75, 7, 0.12, 5.5, "#28130f")
  for (let j = 0; j < 39; j++) {
    let x = -3.5
    while (x < 3.499) {
      const w = Math.min(3.5 - x, x === -3.5 ? 0.24 + rand() * 1.9 : 1.45 + rand() * 1.1)
      box(root, x + w / 2, -0.017, 0.071 + j * 0.142, w - 0.002, 0.034, 0.14, boards[Math.floor(rand() * boards.length)])
      x += w
    }
  }

  const map = liliyanRug()
  const rug = group(root, -0.19, 0.005, 2.47, "rug")
  rug.rotation.y = -0.055
  face(rug, 0, 0.002, 0, 3.45, 2.37, new THREE.MeshStandardMaterial({ map, roughness: 1 })).rotation.x = -Math.PI / 2
  for (const side of [-1, 1])
    for (let i = 0; i < 197; i++) {
      box(rug, side * 1.74, 0, i * 0.012 - 1.18, 0.05 + rand() * 0.033, 0.004, 0.009, "#d7b690").rotation.y = rand() * 0.22
    }
}

function framePrint(panel: THREE.Group, w: number, h: number) {
  box(panel, 0, 0, -0.024, w + 0.076, h + 0.076, 0.046, "#1e1817", 0.006)
  box(panel, 0, 0, 0.001, w + 0.035, h + 0.035, 0.005, "#eee0c6")
}

function printShadow(panel: THREE.Group, w: number, h: number) {
  face(
    panel,
    0.012,
    -0.018,
    -0.001,
    w * 1.2,
    h * 1.16,
    new THREE.MeshBasicMaterial({
      map: radial(),
      color: 0x150907,
      transparent: true,
      depthWrite: false,
      opacity: 0.95,
    }),
  )
}

// Each scene owns its own loaders. Only the print being inspected needs its
// full source. Keep the preview visible until the larger image has decoded.
type WallArt = { requestFrame: () => void; details: Map<Place, () => void> }
function wallTexture(
  file: string,
  width: number,
  height: number,
  requestFrame: () => void,
  draw: (c: CanvasRenderingContext2D, image: HTMLImageElement) => void,
  detail?: { art: WallArt; place: Place },
) {
  const map = paint(width, height, (c) => {
    c.fillStyle = "#efdfc1"
    c.fillRect(0, 0, width, height)
  })
  let disposed = false
  map.addEventListener("dispose", () => {
    disposed = true
  })
  const loader = new THREE.ImageLoader()
  let sharp = false
  function load(path: string, full: boolean) {
    loader.load("/room/" + path, (image) => {
      if (disposed || sharp) return
      const c = map.image.getContext("2d")!
      c.imageSmoothingQuality = "high"
      draw(c, image)
      sharp = full
      map.needsUpdate = true
      requestFrame()
    }, undefined, () => {
      if (disposed || !detail || sharp) return
      if (full) detail.art.details.set(detail.place, upgrade)
      else detail.art.details.get(detail.place)?.()
    })
  }
  function upgrade() {
    if (!detail || disposed || !detail.art.details.delete(detail.place)) return
    load(file, true)
  }
  if (detail) {
    detail.art.details.set(detail.place, upgrade)
    load("preview/" + file.split("/").pop(), false)
  } else load(file, true)
  return map
}

function flyer(file: string, aspect: number, art: WallArt, place: Place) {
  const edge = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches ? 1024 : 1536
  const width = Math.round(edge * aspect)
  return flyerPaper(wallTexture(file, width, edge, art.requestFrame, (c, image) => {
    c.drawImage(image, 0, 0, width, edge)
  }, { art, place }))
}

function flyerPaper(art: THREE.CanvasTexture) {
  art.anisotropy = 8
  return new THREE.MeshStandardMaterial({
    map: art,
    color: 0xafafaf,
    roughness: 0.82,
    emissiveMap: art,
    emissive: 0xffffff,
    emissiveIntensity: 0.42,
  })
}

function springParty(root: THREE.Group, art: WallArt) {
  const main = group(root, 0.6, 2.035, 0.052, "mainstage")
  framePrint(main, 0.95, 0.95)
  face(main, 0, 0, 0.005, 0.95, 0.95, flyer("spw-main-stage.webp", 1, art, "mainstage"))
  printShadow(main, 0.95, 0.95)

  const panel = group(root, 1.46, 2.17, 0.03, "spw")
  const aspect = 1080 / 1847
  const h = 1.04
  const w = h * aspect
  face(panel, 0, 0, 0, w, h, flyer("spw.webp", aspect, art, "spw"))
  for (const side of [-1, 1]) {
    box(panel, side * (w / 2 - 0.064), h / 2 - 0.004, 0.001, 0.09, 0.022, 0.001, "#cbaf80")
  }
  printShadow(panel, w, h)
}

// The listing photos were taken at an angle. Map the four paper corners
// to the inner mat, keeping the original files intact and the floor out of frame.
export function bedroomPrints(wall: THREE.Group, art: WallArt) {
  const lerp = THREE.MathUtils.lerp
  for (const [id, file, x, aspect, corners] of [
    ["bronx", "home-home.webp", -0.978, 900 / 1600, [0.009, 0.072, 0.887, 0.041, 0.072, 0.826, 0.986, 0.79]],
    ["runaway", "runaway.webp", 0.978, 1098 / 1600, [0.043, 0.012, 0.97, 0.019, 0.001, 0.987, 0.999, 0.99]],
  ] as const) {
    const panel = group(wall, x, 1.966, 0.052, id)
    const w = 0.786, h = 1.182
    framePrint(panel, w, h)
    printShadow(panel, w, h)
    const paper = new THREE.PlaneGeometry(w, h, 12, 16)
    const uv = paper.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const u = 0.014 + uv.getX(i) * 0.972
      const v = 0.989 - uv.getY(i) * 0.978
      const sample = (j: number) =>
        lerp(lerp(corners[j], corners[j + 2], u), lerp(corners[j + 4], corners[j + 6], u), v)
      uv.setXY(i, sample(0), 1 - sample(1))
    }
    const picture = new THREE.Mesh(paper, flyer(file, aspect, art, id))
    picture.position.z = 0.005
    panel.add(picture)
  }
}

function musicSigns(root: THREE.Group, requestFrame: () => void) {
  const sign = group(root, 0.6, 2.765, 0.022, "posters")
  sign.scale.setScalar(0.76)
  const red = wallTexture("badcompany.webp", 800, 360, requestFrame, (c, image) => {
    c.drawImage(image, 25, 23, 750, 313)
    grain(c, 32)
  })
  box(sign, 0, 0, -0.006, 1.008, 0.458, 0.021, "#703221", 0.006)
  const enamel = new THREE.MeshStandardMaterial({ map: red, roughness: 0.68, emissiveMap: red, emissive: 0x605858 })
  face(sign, 0, 0, 0.005, 1, 0.45, enamel)
  for (const x of [-0.486, 0.486]) {
    for (const y of [-0.211, 0.211]) cylinder(sign, x, y, 0.006, 0.006, 0.003, "#54483b", 12).rotation.x = Math.PI / 2
  }
  printShadow(sign, 1, 0.45)

  // Centre on the Aiwa, with the top aligned to the SPW flyer and room for the handle below.
  const plaques = group(root, 2.49, 2.297, 0.025, "posters")
  const width = 0.608, height = width * 210 / 640
  const logos = ["yesgoodmusic.png", "indify.svg", "nameless.png"]
  logos.forEach((file, i) => {
    const plate = group(plaques, 0, (1 - i) * 0.29)
    const art = wallTexture(file, 640, 210, requestFrame, (c, image) => {
      c.fillStyle = "#fff8ea"
      c.fillRect(0, 0, 640, 210)
      const interviews = file === "yesgoodmusic.png"
      const w = interviews ? 216 : 544
      const h = w * image.naturalHeight / image.naturalWidth
      c.globalCompositeOperation = "multiply"
      c.drawImage(image, 48, (210 - h) / 2, w, h)
      c.globalCompositeOperation = "source-over"
      if (interviews) {
        c.fillStyle = "#332922"
        c.fillRect(294, 44, 3, 122)
        c.textAlign = "center"
        c.font = "bold 39px Arial"
        c.fillText("INTERVIEWS", 454, 96)
        c.font = "32px Arial"
        c.fillText("2011 – 2014", 454, 143)
      }
      grain(c, 20)
    })
    box(plate, 0, 0, -0.01, width + 0.006, height + 0.006, 0.018, "#493125", 0.003)
    face(plate, 0, 0, 0, width, height, new THREE.MeshStandardMaterial({ map: art, emissiveMap: art, emissive: 0x646464 }))
    printShadow(plate, width, height)
  })
}

// Use identical outer frames. The original square and portrait artwork fits
// inside each mat with its full edges visible, including the fine print.
function badCompanyGallery(root: THREE.Group, art: WallArt) {
  const w = 0.532, h = 0.557, lip = 0.014
  const matW = w - 2 * lip, matH = h - 2 * lip
  const height = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches ? 768 : 1080
  const width = Math.round(height * matW / matH)
  for (const id of printIds) {
    const { x, y } = BADCO_PRINTS[id]
    const panel = group(root, x, y, 0.052, id)
    box(panel, 0, 0, -0.025, w, h, 0.048, "#211c1a", 0.003)
    const mat = wallTexture(`badco/${id}.webp`, width, height, art.requestFrame, (c, image) => {
      c.fillStyle = "#f4eada"
      c.fillRect(0, 0, width, height)
      const scale = 0.94 * Math.min(width / image.naturalWidth, height / image.naturalHeight)
      const pw = image.naturalWidth * scale, ph = image.naturalHeight * scale
      c.drawImage(image, (width - pw) / 2, (height - ph) / 2, pw, ph)
    }, { art, place: id })
    face(panel, 0, 0, 0, matW, matH, flyerPaper(mat))
    printShadow(panel, w, h)
  }
}

function wallArt(root: THREE.Group, art: WallArt) {
  badCompanyGallery(root, art)
  musicSigns(root, art.requestFrame)
  springParty(root, art)
  boxingGloves(root)
  const scarf = group(root, -1.83, 2.975, 0.05, "tv")
  const knit = paint(1024, 156, (c) => {
    c.fillStyle = "#af0d22"
    c.fillRect(0, 0, 1024, 156)
    c.fillStyle = "#f8eacb"
    c.textAlign = "center"
    c.font = "bold 94px Georgia"
    c.fillText("LIVERPOOL", 512, 111)
    for (const x of [25, 57, 92, 905, 940, 973]) c.fillRect(x, 0, 19, 156)
    for (let y = 0; y < 156; y += 3) {
      c.fillStyle = "#40161b50"
      c.fillRect(0, y, 1024, 1)
    }
    grain(c, 38)
  })
  face(scarf, 0, 0, 0, 1.7, 0.255, new THREE.MeshStandardMaterial({ map: knit }))
  for (const s of [-1, 1])
    for (let i = 0; i < 28; i++)
      box(scarf, s * 0.89, i * 0.009 - 0.123, 0, 0.09, 0.007, 0.003, i % 2 ? "#9f1829" : "#edd9b9")
}

function trim(root: THREE.Group, requestFrame: () => void) {
  const left = group(root, -3.5, 0, 2.75)
  left.rotation.y = Math.PI / 2
  const right = group(root, 3.5, 0, 2.75)
  right.rotation.y = -Math.PI / 2
  const plaster = "#a99a7c"
  for (const s of [-1, 1]) box(left, s * 2.125, 1.675, -0.075, 1.25, 3.35, 0.15, plaster)
  box(left, 0, 1.675, -0.075, 0.4, 3.35, 0.15, plaster)
  box(left, 0, 0.315, -0.075, 3, 0.63, 0.15, plaster)
  box(left, 0, 3.15, -0.075, 3, 0.4, 0.15, plaster)
  box(right, 0, 1.675, -0.09, 5.5, 3.35, 0.18, "#62726a")
  box(root, 0, 1.675, 5.56, 7, 3.35, 0.12, "#927c64")
  box(root, 0, 3.41, 2.75, 7, 0.12, 5.5, "#e8d9c2")
  const rear = group(root, 0, 0, 5.5)
  rear.rotation.y = Math.PI
  for (const wall of [root, right, left, rear]) {
    const width = wall === root || wall === rear ? 7 : 5.5
    for (const [y, h, d] of [
      [0.082, 0.164, 0.036],
      [0.177, 0.025, 0.05],
      [0.201, 0.02, 0.025],
      [3.19, 0.038, 0.065],
      [3.24, 0.071, 0.085],
      [3.3, 0.052, 0.12],
      [3.34, 0.025, 0.18],
    ]) {
      box(wall, 0, y, d / 2, width, h, d, "#ddc4a2", 0.004)
    }
    if (wall === left) continue
    const occlusion = paint(16, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256)
      g.addColorStop(0, "#000a")
      g.addColorStop(0.25, "#0000")
      g.addColorStop(0.63, "#0000")
      g.addColorStop(1, "#000c")
      c.fillStyle = g
      c.fillRect(0, 0, 16, 256)
    })
    face(wall, 0, 1.675, 0.009, width, 3.35, new THREE.MeshBasicMaterial({ map: occlusion, transparent: true, depthWrite: false }))
  }
  // Recessed panels under the picture rail on the fireplace wall.
  box(rear, 0, 0.439, 0.012, 7, 0.687, 0.024, "#665044")
  for (const y of [0.227, 0.756, 0.784]) box(rear, 0, y, 0.026, 7, 0.029, 0.045, "#b99a71", 0.004)
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.778
    for (const sign of [-1, 1]) {
      box(rear, x + sign * 0.337, 0.492, 0.027, 0.018, 0.418, 0.018, "#947357", 0.004)
      box(rear, x, 0.492 + sign * 0.2, 0.027, 0.674, 0.018, 0.018, "#947357", 0.004)
    }
  }
  // Steam radiator and exposed pipework beside the desk.
  for (let i = 0; i < 20; i++) {
    box(left, 0.27 + i * 0.062, 0.315, 0.136, 0.044, 0.48, 0.167, "#b9aa94", 0.02)
  }
  for (const y of [0.136, 0.5]) {
    cylinder(left, 0.87, y, 0.12, 0.039, 1.34, "#928570").rotation.z = Math.PI / 2
  }
  wire(
    left,
    [
      [1.5, 0.135, 0.12],
      [1.63, 0.135, 0.12],
      [1.635, 0, 0.12],
    ],
    0.019,
    "#78634e",
  )
  shadow(left, 0.9, 0.003, 0.18, 2, 0.55)
  return buildWindows(left, requestFrame)
}

export function apartment(root: THREE.Group, art: WallArt) {
  const setVista = trim(root, art.requestFrame)
  brickWall(root, art.requestFrame)
  parquet(root)
  wallArt(root, art)
  buildDesk(group(root, -1.7, 0, 0.64))
  const own = wallTexture("own-records.webp", 1536, 768, art.requestFrame, (c, image) => c.drawImage(image, 0, 0, 1536, 768))
  buildBooth(group(root, 0.61, 0, 0.55), new THREE.MeshStandardMaterial({ map: own, roughness: 0.62 }))
  for (const x of [-1.7, 0.61]) shadow(root, x, 0.004, 0.47, 3.4, 2, 0.9)
  return setVista
}
