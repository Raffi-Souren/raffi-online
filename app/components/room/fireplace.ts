import * as THREE from "three"
import { box, cylinder, face, grain, group, paint, radial, random, shadow, wire } from "./kit"

const quarter = Math.PI / 2
const black = "#191718"

function stone() {
  const rand = random(1848)
  const map = paint(512, 512, (c) => {
    c.fillStyle = "#f3e6cc"
    c.fillRect(0, 0, 512, 512)
    // Thin mineral seams with a translucent halo of calcite.
    for (let i = 0; i < 19; i++) {
      let x = rand() * 700 - 55
      const direction = (rand() - 0.65) * 2
      c.beginPath()
      c.moveTo(x, 0)
      for (let y = 0; y < 530; y += 6) {
        x += 6 * direction + (rand() - 0.5) * 15
        c.lineTo(x, y)
      }
      c.strokeStyle = i % 4 ? "#81787711" : "#fff8df52"
      c.lineWidth = 10 + rand() * 28
      c.stroke()
      c.strokeStyle = i % 4 ? "#79695938" : "#ffffff96"
      c.lineWidth = rand() * 1.8
      c.stroke()
    }
    grain(c, 13)
  })
  return new THREE.MeshStandardMaterial({ map, roughness: 0.33 })
}

// The same walnut cut runs along the horizontal rails and up the stiles.
// Flow the growth rings around the eyes rather than stretching straight stripes.
function walnut() {
  const rand = random(1893)
  const map = paint(640, 256, (c) => {
    const image = c.getImageData(0, 0, 640, 256)
    const data = image.data
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 640; x++) {
        const d = Math.hypot((x - 428) * 0.23, y - 108)
        const bend = 27 * Math.exp(-d * d / 953) + Math.sin(x / 73 + y / 29) * 4 + Math.sin(x / 16 + y / 5) * 0.6
        const line = y + bend
        const grain = 8 * Math.sin(line * 0.46) + 5 * Math.cos(line * 2.6) + 13 * Math.cos(line * 0.149)
        const value = grain + (rand() - 0.5) * 17 - 23 * Math.exp(-d * d / 50)
        const k = 4 * (y * 640 + x)
        data[k] = 112 + value
        data[k + 1] = 58 + value * 0.74
        data[k + 2] = 33 + value * 0.5
        data[k + 3] = 255
      }
    }
    c.putImageData(image, 0, 0)
  })
  const finish = (grain: THREE.Texture) => new THREE.MeshStandardMaterial({
    map: grain, bumpMap: grain, bumpScale: 0.0009, roughness: 0.39,
  })
  const vertical = map.clone()
  vertical.center.set(0.5, 0.5)
  vertical.rotation = quarter
  return { rail: finish(map), stile: finish(vertical) }
}

function bead(parent: THREE.Group, x: number, y: number, z: number, r: number, metal: THREE.Material) {
  const jewel = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 6), metal)
  jewel.position.set(x, y, z)
  parent.add(jewel)
  return jewel
}

// A closed inverted U, open at the floor. The extruded inner reveal gives
// the insert genuine depth when walking from the door to the hearth.
function arch(parent: THREE.Group, radius: number, tube: number, finish: THREE.Material) {
  const arc = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 7, 40, Math.PI), finish)
  parent.add(arc)
  for (const side of [-1, 1]) cylinder(parent, side * radius, -0.205, 0, tube, 0.41, finish, 10)
}

function surround(wall: THREE.Group, marble: THREE.Material, iron: THREE.Material, brass: THREE.Material) {
  const { rail, stile } = walnut()
  shadow(wall, 0, 0.004, 0.38, 1.95, 1.36, 0.95)
  box(wall, 0, 0.036, 0.37, 1.93, 0.071, 0.74, marble, 0.01)
  box(wall, 0, 0.06, 0.372, 1.94, 0.012, 0.747, "#baa389", 0.004)
  box(wall, 0, 0.073, 0.371, 1.945, 0.018, 0.749, marble, 0.006)
  box(wall, 0, 0.506, 0.06, 1.14, 0.865, 0.014, black)
  box(wall, 0, 0.083, 0.299, 1.14, 0.008, 0.48, iron)
  const surround = new THREE.Shape()
  surround.moveTo(-0.579, 0.082)
  surround.lineTo(-0.579, 1.061)
  surround.lineTo(0.579, 1.061)
  surround.lineTo(0.579, 0.082)
  surround.lineTo(0.448, 0.082)
  surround.lineTo(0.448, 0.491)
  surround.absarc(0, 0.491, 0.448, 0, Math.PI, false)
  surround.lineTo(-0.448, 0.082)
  surround.closePath()
  const insert = new THREE.Mesh(new THREE.ExtrudeGeometry(surround, {
    depth: 0.234, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2, curveSegments: 19,
  }), iron)
  insert.position.z = 0.066
  wall.add(insert)
  arch(group(wall, 0, 0.491, 0.311), 0.459, 0.011, brass)
  arch(group(wall, 0, 0.491, 0.314), 0.493, 0.021, iron)
  arch(group(wall, 0, 0.491, 0.311), 0.532, 0.006, brass)
  for (let i = 0; i <= 34; i++) {
    const a = i * Math.PI / 34
    bead(wall, 0.494 * Math.cos(a), 0.491 + 0.494 * Math.sin(a), 0.334, 0.009, brass)
  }

  for (const s of [-1, 1]) {
    const pier = group(wall, s * 0.685)
    shadow(pier, 0, 0.0835, 0.264, 0.54, 0.658, 0.9)
    box(pier, 0, 0.666, 0.173, 0.24, 1.16, 0.345, stile, 0.006)
    box(pier, 0, 0.185, 0.207, 0.292, 0.207, 0.413, stile, 0.006)
    box(pier, 0, 0.111, 0.218, 0.317, 0.057, 0.436, rail, 0.007)
    box(pier, 0, 0.201, 0.411, 0.234, 0.096, 0.024, rail, 0.01)
    for (const y of [0.288, 0.917]) {
      box(pier, 0, y, 0.202, 0.277, 0.032, 0.404, rail, 0.009)
      box(pier, 0, y + 0.022, 0.196, 0.262, 0.013, 0.388, rail, 0.004)
    }
    for (let i = -2; i <= 2; i++) cylinder(pier, i * 0.043, 0.603, 0.339, 0.02, 0.604, stile, 14)
    // Ogee scroll bracket with a rosette and turned ends under the shelf.
    const bracket = new THREE.Shape()
    bracket.moveTo(0, 0)
    bracket.lineTo(0.034, 0)
    bracket.bezierCurveTo(0.105, 0.05, 0.035, 0.136, 0.142, 0.188)
    bracket.lineTo(0.142, 0.302)
    bracket.lineTo(0, 0.302)
    bracket.closePath()
    const corbel = new THREE.Mesh(new THREE.ExtrudeGeometry(bracket, {
      depth: 0.187, bevelThickness: 0.009, bevelSize: 0.008, bevelSegments: 2, curveSegments: 12,
    }), stile)
    corbel.rotation.y = -quarter
    corbel.position.set(0.0935, 0.927, 0.317)
    pier.add(corbel)
    cylinder(pier, 0, 1.145, 0.448, 0.047, 0.226, stile).rotation.z = quarter
    const ornament = group(pier, 0, 1.145, 0.493)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      const petal = bead(ornament, 0.038 * Math.sin(a), 0.038 * Math.cos(a), 0, 0.015, rail)
      petal.rotation.z = -a
      petal.scale.set(0.84, 1.9, 0.66)
    }
    bead(ornament, 0, 0, 0.012, 0.019, brass)
  }
  box(wall, 0, 1.131, 0.164, 1.178, 0.196, 0.323, rail)
  box(wall, 0, 1.127, 0.332, 1.073, 0.12, 0.03, rail, 0.012)
  for (const y of [1.057, 1.2]) box(wall, 0, y, 0.341, 1.135, 0.022, 0.036, rail, 0.008)
  for (let i = -6; i <= 6; i++) box(wall, i * 0.078, 1.129, 0.35, 0.043, 0.043, 0.008, rail, 0.003).rotation.z = Math.PI / 4
  for (const y of [1.078, 1.177]) box(wall, 0, y, 0.348, 1.048, 0.004, 0.003, brass)
  box(wall, 0, 1.228, 0.228, 1.704, 0.051, 0.456, rail, 0.009)
  box(wall, 0, 1.267, 0.239, 1.747, 0.048, 0.478, rail, 0.012)
  box(wall, 0, 1.291, 0.248, 1.787, 0.012, 0.495, brass, 0.003)
  box(wall, 0, 1.323, 0.258, 1.832, 0.054, 0.516, rail, 0.013)
}

function lookingGlass(wall: THREE.Group, brass: THREE.Material) {
  const glass = group(wall, 0, 1.453, 0.084)
  const shape = new THREE.Shape()
  shape.moveTo(-0.457, 0)
  shape.lineTo(0.457, 0)
  shape.lineTo(0.457, 0.709)
  shape.absarc(0, 0.709, 0.457, 0, Math.PI, false)
  shape.closePath()
  const backing = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
    depth: 0.049, bevelEnabled: false, curveSegments: 24,
  }), brass)
  backing.position.z = -0.055
  glass.add(backing)

  // Antiqued, clouded silvering with a soft impression of the high windows
  // and prints on the opposite wall. No second render pass for the mirror.
  const patina = paint(384, 512, (c) => {
    const grad = c.createLinearGradient(0, 0, 235, 512)
    grad.addColorStop(0, "#4b5059")
    grad.addColorStop(0.46, "#888889")
    grad.addColorStop(1, "#443c39")
    c.fillStyle = grad
    c.fillRect(0, 0, 384, 512)
    c.filter = "blur(7px)"
    c.translate(235, 111)
    c.transform(1, -0.285, 0.06, 1, 0, 0)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      c.fillStyle = j ? "#becada65" : "#c6d8e495"
      c.fillRect(i * 61, j * 133, 40, 112)
    }
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = "#34262888"
    c.fillRect(31, 240, 126, 171)
    c.fillStyle = "#b7734555"
    c.fillRect(48, 261, 88, 134)
    c.filter = "none"
    const rand = random(1849)
    for (let i = 0; i < 1300; i++) {
      c.fillStyle = i % 2 ? "#7d501d35" : "#fff5de22"
      c.fillRect(rand() * 384, rand() * 512, rand() * 3, rand() * 3)
    }
    grain(c, 25)
  })
  const pane = new THREE.ShapeGeometry(shape, 24)
  const uv = pane.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + 0.5, uv.getY(i) * 0.85)
  glass.add(new THREE.Mesh(pane, new THREE.MeshStandardMaterial({
    map: patina, roughness: 0.19, metalness: 0.19, emissiveMap: patina, emissive: "#545968",
  })))
  for (const [r, thickness, z] of [[0.42, 0.008, 0.011], [0.449, 0.021, 0.009], [0.48, 0.009, 0]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, thickness, 8, 42, Math.PI), brass)
    ring.position.set(0, 0.709, z)
    glass.add(ring)
    for (const side of [-1, 1]) cylinder(glass, side * r, 0.354, z, thickness, 0.71, brass, 10)
    box(glass, 0, 0.451 - r, z, r * 2, thickness * 2, thickness * 2, brass)
  }
  for (let i = 0; i < 13; i++) {
    const a = (i - 6) * 0.172
    const crest = bead(glass, Math.sin(a) * 0.092, 1.173 + Math.cos(a) * 0.064, 0.023, 0.017, brass)
    crest.rotation.z = -a
    crest.scale.set(0.71, 2.9, 0.62)
  }

  // Turned brass candlesticks and a small, glazed earthenware vase.
  for (const [x, height, z] of [[-0.696, 0.26, 0.208], [-0.531, 0.169, 0.322]]) {
    const candle = group(wall, x, 1.35, z)
    shadow(candle, 0, 0.002, 0, 0.23, 0.22)
    cylinder(candle, 0, 0.019, 0, 0.075, 0.038, brass, 24, 0.037)
    cylinder(candle, 0, height / 2, 0, 0.015, height, brass, 18, 0.009)
    cylinder(candle, 0, height, 0, 0.025, 0.044, brass, 24, 0.034)
    bead(candle, 0, height - 0.06, 0, 0.028, brass)
    cylinder(candle, 0, height + 0.118, 0, 0.018, 0.208, "#f6e4b6", 18)
    cylinder(candle, 0, height + 0.226, 0, 0.0019, 0.012, black, 7)
  }
  const vase = group(wall, 0.653, 1.35, 0.243)
  shadow(vase, 0, 0.002, 0, 0.34, 0.29)
  const clay = new THREE.MeshStandardMaterial({ color: "#214e4d", roughness: 0.21 })
  const vessel = new THREE.LatheGeometry([
    [0.079, 0], [0.082, 0.021], [0.111, 0.085], [0.111, 0.128], [0.093, 0.165],
    [0.04, 0.211], [0.035, 0.255], [0.042, 0.26], [0.039, 0.269], [0.032, 0.267], [0.031, 0.229],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 32)
  vase.add(new THREE.Mesh(vessel, clay))
  cylinder(vase, 0, 0.256, 0, 0.042, 0.006, brass)
}

// Three octaves of upward-flowing turbulence. Both depth layers share a
// tiny noise tile, and only their phase changes while the visitor is here.
function flames(wall: THREE.Group) {
  const rand = random(232)
  const map = new THREE.DataTexture(Uint8Array.from({ length: 64 * 64 * 4 }, () => rand() * 256), 64, 64)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.needsUpdate = true
  const clock = { value: 0 }
  for (const front of [false, true]) {
    const material = new THREE.MeshBasicMaterial({
      map, transparent: true, depthWrite: false, toneMapped: false,
    })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.fireTime = clock
      shader.uniforms.firePhase = { value: front ? 0.42 : 0 }
      shader.fragmentShader = "uniform float fireTime, firePhase;\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        vec2 p = vMapUv;
        vec2 flow = vec2(p.x * .108 + firePhase, p.y * .065 - fireTime * .045);
        vec3 drift = texture2D(map, flow).rgb - .5;
        vec3 fold = texture2D(map, flow * 2.27 + .015 * drift.xy).rgb - .5;
        vec3 wisp = texture2D(map, flow * 5.9 + .022 * fold.xy).rgb - .5;
        float bend = p.x + (.041 + p.y * .207) * (drift.x + .46 * fold.y + .22 * wisp.x);
        float tongue = sin(bend * 33.0 + 2.7 * drift.z) + .45 * sin(bend * 59.0 + fold.z);
        float fuel = .33 + .13 * sin(14. * bend) + .04 * cos(16. * bend - fireTime * 2.);
        float heat = fuel + .175 * tongue + .49 * drift.y + .23 * fold.x + .12 * wisp.z - p.y * .81;
        float margin = smoothstep(.01, .22, min(p.x, 1.0 - p.x)) * smoothstep(.02, .21, p.y);
        float intensity = smoothstep(-.11, .08, heat) * margin * (1.0 - smoothstep(.72, .98, p.y));
        vec3 ember = mix(vec3(.65,.023,.001), vec3(1.,.235,.006), smoothstep(-.04,.17,heat));
        diffuseColor.rgb = mix(ember, vec3(1.,.76,.18), smoothstep(.13,.54,heat + .12 * fold.y));
        diffuseColor.a = intensity * (.96 - firePhase * .7);
        `,
      )
    }
    if (front) face(wall, 0, 0.38, 0.349, 0.61, 0.438, material)
    else face(wall, 0, 0.515, 0.165, 0.813, 0.707, material)
  }
  const glow = new THREE.MeshBasicMaterial({
    map: radial(), transparent: true, color: "#ff530c", blending: THREE.AdditiveBlending, opacity: 0.18, depthWrite: false,
  })
  face(wall, 0, 0.412, 0.092, 1.12, 0.973, glow)
  face(wall, 0, 0.095, 0.385, 0.979, 0.637, glow).rotation.x = -quarter
  face(wall, 0, 0.409, 0.413, 0.905, 0.78, glow)
  return {
    update(t: number) {
      clock.value = t * 0.001
      glow.opacity = 0.18 + 0.032 * Math.sin(t * 0.014) + 0.024 * Math.sin(t * 0.0237)
    },
  }
}

function grate(wall: THREE.Group, iron: THREE.Material, brass: THREE.Material) {
  const rand = random(879)
  const bark = paint(512, 256, (c) => {
    c.fillStyle = "#17100e"
    c.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 475; i++) {
      const x = rand() * 512
      const y = rand() * 306 - 50
      c.strokeStyle = i % 9 ? "#8d6d6057" : "#ff5912"
      c.lineWidth = 1 + rand() * 6
      c.beginPath()
      c.moveTo(x,y)
      for (let j = 1; j < 8; j++) c.lineTo(x + (rand() - 0.5) * 14, y + j * 8)
      c.stroke()
    }
    grain(c, 45)
  })
  const char = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 0.003, emissiveMap: bark, emissive: "#ffb458" })
  const hot = new THREE.MeshBasicMaterial({ color: "#ed4e11" })
  const coal = new THREE.MeshBasicMaterial({ color: "#98240b" })
  for (let i = 0; i < 68; i++) {
    const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.013 + rand() * 0.022), i % 4 === 0 ? hot : i % 3 === 0 ? iron : coal)
    ember.position.set((rand() - 0.5) * 0.62, 0.112 + rand() * 0.06, 0.18 + rand() * 0.184)
    ember.scale.y = 0.52
    wall.add(ember)
  }
  // Split logs with staggered ends. Break the silhouette and cant the upper
  // pieces into the firebox so their charred end grain faces the room.
  for (const [x, y, z, w, tilt, turn] of [
    [0.014, 0.207, 0.274, 0.587, 0.052, 0.12],
    [-0.092, 0.202, 0.172, 0.416, -0.06, 0.021],
    [-0.189, 0.288, 0.225, 0.321, 0.183, 0.52],
    [0.131, 0.299, 0.223, 0.35, -0.087, -0.634],
    [0.055, 0.343, 0.155, 0.252, 0.324, 0.212],
  ]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.053, w, 11, 8), char)
    const p = log.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i)
      const r = 1 + 0.103 * Math.sin(92 * a + 22 * b + 113 * c)
      p.setXYZ(i, a * r, b + 0.013 * Math.sin(93 * a + 62 * c), Math.min(c * r, 0.029))
    }
    log.geometry.computeVertexNormals()
    log.rotation.set(0.3, turn, quarter + tilt, "YZX")
    log.position.set(x, y, z)
    wall.add(log)
  }
  for (const s of [-1, 1]) {
    const post = group(wall, s * 0.36, 0, 0.394)
    cylinder(post, 0, 0.24, 0, 0.015, 0.312, iron, 12)
    cylinder(post, 0, 0.111, 0, 0.04, 0.055, iron, 12, 0.014)
    cylinder(post, 0, 0.366, 0, 0.021, 0.014, brass, 16)
    bead(post, 0, 0.404, 0, 0.025, brass)
  }
  for (const y of [0.153, 0.216, 0.279]) {
    cylinder(wall, 0, y, 0.395, 0.012, 0.724, iron, 10).rotation.z = quarter
  }
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.076
    wire(wall, [[x, 0.165, 0.154], [x, 0.164, 0.356], [x, 0.235, 0.389], [x, 0.307, 0.39]], 0.007, iron)
  }
}

export function buildFireplace(wall: THREE.Group) {
  const iron = new THREE.MeshStandardMaterial({ color: "#282628", metalness: 0.24, roughness: 0.51 })
  const brass = new THREE.MeshStandardMaterial({ color: "#dfa54f", metalness: 0.44, roughness: 0.34 })
  surround(wall, stone(), iron, brass)
  lookingGlass(wall, brass)
  grate(wall, iron, brass)
  return flames(wall)
}
