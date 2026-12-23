/**
 * Raf's look at runtime: repaints the baked player texture into the chosen
 * pieces (rules in player-look-core.js) and fits a cap to his head. The GLB
 * itself is untouched; everything here is derived from it at load.
 */
import * as THREE from 'three'
import { beardDensity, fitRoundLens, shapeRaf, waveOffset } from './portrait-core.js'
import { REGION, tailoredRegion, vertexRegion, rasterizeRegions, regionMedian, restylePixels, resolveLook, hexRgb } from './player-look-core.js'

// Per shared template geometry: bind-pose analysis (done once, at rest).
const analyses = new WeakMap()
// Per original image: the bake's own garment colours.
const garmentCache = new WeakMap()

const BASE_MATERIAL = /baked skin and clothes/

function findMeshes(model) {
  let base = null, hair = null
  model.traverse((object) => {
    if (!object.isSkinnedMesh) return
    if (BASE_MATERIAL.test(object.material?.name || '')) base = object
    else if (/short02|hair/i.test(object.name) || /short02|hair/i.test(object.material?.name || '')) hair = object
  })
  return { base, hair }
}

/** Bind-pose vertex positions in the model's own space (call at rest, unparented). */
function restPositions(mesh) {
  const position = mesh.geometry.attributes.position
  const out = new Float32Array(position.count * 3), v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i)
    mesh.applyBoneTransform(i, v)
    v.applyMatrix4(mesh.matrixWorld)
    out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z
  }
  return out
}

function dominantBones(mesh) {
  const index = mesh.geometry.attributes.skinIndex, weight = mesh.geometry.attributes.skinWeight
  const names = new Array(index.count)
  for (let i = 0; i < index.count; i++) {
    let best = 0, top = -1
    for (let k = 0; k < 4; k++) { const w = weight.getComponent(i, k); if (w > top) { top = w; best = index.getComponent(i, k) } }
    names[i] = mesh.skeleton.bones[best]?.name || ''
  }
  return names
}

/** UVs as plain 0–1 floats (the GLBs store them quantized). */
function plainUv(geometry) {
  const uv = geometry.attributes.uv, out = new Float32Array(uv.count * 2)
  for (let i = 0; i < uv.count; i++) { out[i * 2] = uv.getX(i); out[i * 2 + 1] = uv.getY(i) }
  return out
}

function bounds(positions, keep) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length / 3; i++) {
    if (keep && !keep(i)) continue
    for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], positions[i * 3 + a]); max[a] = Math.max(max[a], positions[i * 3 + a]) }
  }
  return { min, max }
}

function bindScale(mesh) {
  const rig = mesh.skeleton
  return rig.bones[0].matrixWorld.clone().multiply(rig.boneInverses[0]).getMaxScaleOnAxis()
}

// Reuse the skin, joints, UVs and normals. Cache just the fitted positions
// per template and never mutate the geometry shared by other actors.
function fittedGeometry(mesh, analysis, key, rest, scale, fit, indices) {
  if (analysis.shapes.has(key)) return analysis.shapes.get(key)
  const geometry = new THREE.BufferGeometry(), source = mesh.geometry
  const p = source.attributes.position
  const out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2]
    const [px, py, pz] = fit(x, y, z)
    out[i * 3] = p.getX(i) + (px - x) / scale
    out[i * 3 + 1] = p.getY(i) + (py - y) / scale
    out[i * 3 + 2] = p.getZ(i) + (pz - z) / scale
  }
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
  geometry.setAttribute('position', new THREE.BufferAttribute(out, 3))
  geometry.setIndex(indices || source.index)
  geometry.computeBoundingSphere()
  analyses.set(geometry, analysis)
  analysis.shapes.set(key, geometry)
  return geometry
}

function analyse(model) {
  const { base, hair } = findMeshes(model)
  if (!base) return null
  if (analyses.has(base.geometry)) return analyses.get(base.geometry)
  model.updateMatrixWorld(true)
  const positions = restPositions(base), bones = dominantBones(base)
  const torso = bounds(positions, (i) => bones[i] === 'spine_03' || bones[i] === 'spine_02')
  const head = bounds(positions, (i) => bones[i] === 'head')
  const hairPositions = hair ? restPositions(hair) : null
  const hairBox = hairPositions ? bounds(hairPositions) : head
  // The tee shows down the middle of the chest, front half, from the belt to the collar.
  const strip = {
    cx: (torso.min[0] + torso.max[0]) / 2,
    cz: (torso.min[2] + torso.max[2]) / 2 + 0.01,
    halfWidth: (torso.max[0] - torso.min[0]) * 0.115,
    minY: torso.min[1] - 0.25,
    maxY: torso.max[1] - 0.035,
  }
  const regions = new Uint8Array(bones.length)
  for (let i = 0; i < bones.length; i++) regions[i] = vertexRegion(bones[i], positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], strip)
  const headBone = model.getObjectByName('head')
  const texels = texelsOf(base.material.map)
  const waist = texels ? waistLine(base, positions, bones, texels) : torso.min[1] - 0.12
  strip.minY = waist
  // The beard line: stubble below the jaw (and down the neck above the collar) is trimmed.
  const jaw = { y: head.min[1] + (head.max[1] - head.min[1]) * 0.13, front: head.max[2] - 0.042, collar: strip.maxY - 0.02 }
  const result = {
    regions,
    jaw, shapes: new Map(), hairPositions,
    // The GLBs have uniformly quantized positions. Record the scale at
    // rest, before animation, so a mirror change works in any pose.
    baseScale: bindScale(base), hairScale: hair && bindScale(hair),
    refine: {
      positions,
      regions: new Set([REGION.torso, REGION.tee, REGION.head, REGION.leg, REGION.foot]),
      classify: (region, x, y, z, tailored) => {
        if (region === REGION.foot) return y > .094 ? REGION.cuff : region
        if (region === REGION.head) {
          if (y < jaw.y && z < jaw.front) return REGION.shaveHead
          const density = Math.round(beardDensity(x, y, z) * 16)
          return density ? REGION.stubble + density : region
        }
        // The shirt's hem moves with the thighs, but anything above the waist line is shirt.
        if (region === REGION.leg) return y > waist ? vertexRegion('spine_03', x, y, z, strip) : region
        if (region !== REGION.torso && region !== REGION.tee) return region
        if (tailored && z > .042 && y > jaw.collar && y < 1.51 && Math.abs(x) < .08) return REGION.sweater
        if (y > jaw.collar && y < jaw.y + 0.02) return REGION.shave
        if (y < waist) return REGION.waist
        if (tailored) return tailoredRegion(x, y, z) ?? region
        return vertexRegion('spine_03', x, y, z, strip)
      },
    },
    uv: plainUv(base.geometry),
    index: base.geometry.index?.array || null,
    masks: new Map(),
    strip,
    head, hair: hairBox,
    hairTop: hairPositions ? hairTopRegions(hair, hairPositions, hairBox) : null,
    headRestInverse: headBone ? headBone.matrixWorld.clone().invert() : null,
    waist,
    glasses: texels ? findGlasses(base, positions, bones, head, texels) : null,
  }
  analyses.set(base.geometry, result)
  if (hair) analyses.set(hair.geometry, result)
  return result
}

/**
 * The baked acetate frames: connected pieces of head geometry at eye height
 * whose texels are nearly black. Returns the triangles to leave out and the
 * frame's shape (each lens centre and size, the temples' reach), so thin
 * frames can be built in their place.
 */
function findGlasses(base, positions, bones, head, { data: texels, w, h }) {
  if (!base.geometry.index) return null
  const index = base.geometry.index.array, uv = base.geometry.attributes.uv
  const parent = new Int32Array(positions.length / 3).map((_, i) => i)
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i] } return i }
  const headTris = []
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2]
    if (bones[a] !== 'head' || bones[b] !== 'head' || bones[c] !== 'head') continue
    headTris.push(t)
    parent[find(a)] = find(b); parent[find(b)] = find(c)
  }
  const eyeLow = head.min[1] + (head.max[1] - head.min[1]) * 0.34
  const groups = new Map()
  for (const t of headTris) {
    const a = index[t], b = index[t + 1], c = index[t + 2]
    const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3
    const o = (Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w))) * 4
    const dark = 0.299 * texels[o] + 0.587 * texels[o + 1] + 0.114 * texels[o + 2] < 40
    const root = find(a)
    const group = groups.get(root) || { tris: [], dark: 0, y: 0 }
    group.tris.push(t); group.dark += dark ? 1 : 0; group.y += (positions[a * 3 + 1] + positions[b * 3 + 1] + positions[c * 3 + 1]) / 3
    groups.set(root, group)
  }
  const drop = new Set(), verts = new Set()
  for (const group of groups.values()) {
    if (group.dark / group.tris.length < 0.6 || group.y / group.tris.length < eyeLow) continue
    // Some tiny hinge and nose-pad islands are two triangles. Include those
    // near the lenses without removing small dark elements inside the ears.
    if (group.tris.length < 4) {
      const nearLens = group.tris.every(t => positions[index[t] * 3 + 2] > head.max[2] - .026 &&
        Math.abs(positions[index[t] * 3 + 1] - 1.66) < .023)
      if (nearLens) for (const t of group.tris) drop.add(t)
      continue
    }
    for (const t of group.tris) { drop.add(t); verts.add(index[t]); verts.add(index[t + 1]); verts.add(index[t + 2]) }
  }
  if (!drop.size) return null
  const P = [...verts].map((i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]])
  const front = Math.max(...P.map((p) => p[2]))
  const back = Math.min(...P.map((p) => p[2]))
  const lens = (side) => {
    const ring = P.filter((p) => Math.sign(p[0]) === side && p[2] > front - 0.022)
    if (!ring.length) return null
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1])
    const width = Math.max(...xs) - Math.min(...xs), height = Math.max(...ys) - Math.min(...ys)
    return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, z: front - 0.004, rx: width / 2, ry: height / 2, outer: side * Math.max(...xs.map((x) => x * side)) }
  }
  const left = lens(1), right = lens(-1)
  if (!left || !right) return null
  const kept = []
  for (let t = 0; t < index.length; t += 3) if (!drop.has(t)) kept.push(index[t], index[t + 1], index[t + 2])
  return { left, right, back, front, triangles: drop.size, index: kept }
}

function texelsOf(map) {
  if (!map?.image) return null
  const { width: w, height: h } = map.image
  return { data: canvasOf(map.image).pixels.data, w, h }
}

/**
 * Where the shirt ends: the lowest torso and hip vertices whose texel is
 * shirt green rather than denim blue.
 */
function waistLine(base, positions, bones, { data, w, h }) {
  const uv = base.geometry.attributes.uv, samples = []
  for (let i = 0; i < bones.length; i++) {
    if (bones[i] !== 'pelvis' && bones[i] !== 'spine_01' && bones[i] !== 'spine_02' && !bones[i].startsWith('thigh')) continue
    const o = (Math.min(h - 1, Math.floor(uv.getY(i) * h)) * w + Math.min(w - 1, Math.floor(uv.getX(i) * w))) * 4
    const r = data[o], g = data[o + 1], b = data[o + 2]
    if (r > b + 22 || r > 120) continue
    samples.push([positions[i * 3 + 1], g >= b])
  }
  // The shirt hangs over the waistband, so the line sits at the shirt's lowest
  // vertices (ignoring a few strays): anything above it shows as shirt.
  const shirt = samples.filter((s) => s[1]).map((s) => s[0]).sort((a, b) => a - b)
  return shirt.length ? shirt[Math.floor(shirt.length * 0.02)] - 0.004 : 0
}

/** Hair texels near the crown, for frosted tips. */
function hairTopRegions(hair, positions, box) {
  const cut = box.min[1] + (box.max[1] - box.min[1]) * 0.72
  const regions = new Uint8Array(positions.length / 3)
  for (let i = 0; i < regions.length; i++) regions[i] = positions[i * 3 + 1] > cut ? 1 : 0
  return { regions, uv: plainUv(hair.geometry), index: hair.geometry.index?.array || null, masks: new Map() }
}

function maskFor(entry, w, h, tailored = false) {
  const key = `${w}x${h}:${tailored}`
  if (!entry.masks.has(key)) {
    const refine = tailored ? { ...entry.refine, classify: (r, x, y, z) => entry.refine.classify(r, x, y, z, true) } : entry.refine
    entry.masks.set(key, rasterizeRegions(entry.uv, entry.index, entry.regions, w, h, 3, refine))
  }
  return entry.masks.get(key)
}

function canvasOf(image) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width; canvas.height = image.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0)
  return { canvas, context, pixels: context.getImageData(0, 0, canvas.width, canvas.height) }
}

function textureFrom(canvas, original) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = original.flipY
  texture.colorSpace = original.colorSpace
  texture.wrapS = original.wrapS; texture.wrapT = original.wrapT
  texture.magFilter = original.magFilter; texture.minFilter = original.minFilter
  texture.anisotropy = original.anisotropy
  texture.name = original.name + ':look'
  return texture
}

function paintBody(base, analysis, pieces) {
  const original = base.material.userData.lookOriginalMap || base.material.map
  if (!original?.image) return null
  base.material.userData.lookOriginalMap = original
  const { width: w, height: h } = original.image
  const mask = maskFor(analysis, w, h, pieces.top.id === 'bedford-check')
  const { canvas, context, pixels } = canvasOf(original.image)
  if (!garmentCache.has(original.image)) {
    garmentCache.set(original.image, {
      polo: regionMedian(pixels.data, maskFor(analysis, w, h), REGION.torso, 3),
      jeans: regionMedian(pixels.data, mask, REGION.leg, 3),
      skin: regionMedian(pixels.data, mask, REGION.head, 2),
      shoes: regionMedian(pixels.data, mask, REGION.foot, 2),
    })
  }
  const counts = restylePixels(pixels.data, mask, w, pieces, garmentCache.get(original.image))
  context.putImageData(pixels, 0, 0)
  const texture = textureFrom(canvas, original)
  base.material.map = texture
  base.material.needsUpdate = true
  return { texture, counts }
}

function paintHair(hair, analysis, style) {
  const original = hair.material.userData.lookOriginalMap || hair.material.map
  hair.visible = !style.buzz
  if (!original?.image || (!style.color && !style.tips)) { hair.material.map = original; return null }
  hair.material.userData.lookOriginalMap = original
  const { width: w, height: h } = original.image
  const tips = style.tips && analysis.hairTop ? maskFor(analysis.hairTop, w, h) : null
  const { canvas, context, pixels } = canvasOf(original.image)
  const data = pixels.data, color = hexRgb(style.color || '#1a120e'), tip = style.tips ? hexRgb(style.tips) : null
  for (let at = 0; at < w * h; at++) {
    if (data[at * 4 + 3] < 8) continue
    const shade = Math.max(0.6, Math.min(1.6, (data[at * 4] + data[at * 4 + 1] + data[at * 4 + 2]) / 3 / 22))
    const target = tip && tips?.[at] === 1 ? tip : color
    for (let c = 0; c < 3; c++) data[at * 4 + c] = Math.min(255, Math.round(target[c] * shade))
  }
  context.putImageData(pixels, 0, 0)
  const texture = textureFrom(canvas, original)
  hair.material.map = texture
  hair.material.needsUpdate = true
  return texture
}

// ------------------------------------------------------------------ cap ---

/** Collects small vertex-coloured parts into one geometry (one draw). */
function partsBuilder() {
  const positions = [], normals = [], colors = []
  return {
    add(geometry, color) {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry
      flat.computeVertexNormals()
      const p = flat.getAttribute('position'), n = flat.getAttribute('normal'), c = new THREE.Color(color)
      for (let i = 0; i < p.count; i++) { positions.push(p.getX(i), p.getY(i), p.getZ(i)); normals.push(n.getX(i), n.getY(i), n.getZ(i)); colors.push(c.r, c.g, c.b) }
      if (flat !== geometry) flat.dispose()
      geometry.dispose()
    },
    build() {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      geometry.computeBoundingSphere()
      return geometry
    },
  }
}

// Each lock follows a short arc from inside the hair mass to a tapered
// tip. One opaque batch attached to the existing head, hidden under hats.
function fringe(model, analysis) {
  if (!analysis.headRestInverse) return null
  const parts = partsBuilder()
  function curl(points, width, tone) {
    const path = new THREE.CatmullRomCurve3(points.map(([x,y,z]) => new THREE.Vector3(x * .001, 1.7 + y * .001, z * .001)))
    const lock = new THREE.TubeGeometry(path, 9, width * .001, 4, false)
    const p = lock.attributes.position
    for (let ring = 0; ring <= 9; ring++) {
      const u = ring / 9, center = path.getPointAt(u)
      const taper = (1 - u ** 2) * (.8 + .2 * Math.sin(u * Math.PI))
      for (let j = ring * 5; j < ring * 5 + 5; j++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, j).lerp(center, 1 - taper)
        p.setXYZ(j, v.x, v.y, v.z)
      }
    }
    parts.add(lock, tone)
  }
  curl([[-22,53,123],[-10,53,162],[13,24,173],[37,14,156],[49,24,139]],13,'#362720')
  curl([[-20,50,133],[-4,30,165],[14,3,167],[32,-1,155],[40,9,151]],8,'#281e19')
  curl([[-22,42,125],[-35,34,155],[-37,11,155],[-55,2,133],[-59,13,121]],10,'#30231d')
  curl([[-36,38,131],[-27,22,159],[-18,6,164],[-24,-4,158]],5,'#392923')
  curl([[1,62,115],[39,52,144],[67,34,126],[78,29,103],[78,40,93]],12,'#32241e')
  curl([[50,48,91],[76,41,110],[87,11,88],[82,-5,66]],10,'#2b1f1b')
  curl([[-45,46,115],[-73,35,119],[-89,16,91],[-84,-6,81]],10,'#2b201c')
  curl([[-51,59,90],[-38,92,80],[-15,103,91],[1,90,95]],9,'#30221e')
  curl([[0,88,74],[22,103,47],[50,79,48],[67,57,71]],8,'#372820')
  const geometry = parts.build().applyMatrix4(analysis.headRestInverse)
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, envMapIntensity: .55 })
  material.userData.authoredCharacter = true
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'player-fringe'
  mesh.frustumCulled = false
  model.getObjectByName('head').add(mesh)
  return mesh
}

function capGeometry(cap, analysis) {
  const parts = partsBuilder(), add = parts.add
  const { head, hair } = analysis
  const cx = (hair.min[0] + hair.max[0]) / 2, cz = (hair.min[2] + hair.max[2]) / 2
  const rx = (hair.max[0] - hair.min[0]) / 2 + 0.012, rz = (hair.max[2] - hair.min[2]) / 2 + 0.006
  const crown = Math.max(hair.max[1], head.max[1])
  const chin = head.min[1]
  const beanie = !!cap.beanie, conductor = cap.id === 'conductor'
  // The band sits on the forehead, a little over two thirds of the way up the head.
  const rim = chin + (crown - chin) * (beanie ? 0.58 : 0.64)
  const ry = crown - rim + (beanie ? 0.026 : 0.01)
  const tilt = new THREE.Matrix4().makeRotationX(cap.backwards ? 0.1 : -0.06)
  const place = (geometry) => geometry.applyMatrix4(tilt).translate(cx, rim, cz)
  const color = cap.color || '#19191b', strap = cap.strap || '#8b5a35'
  if (conductor) {
    const crownGeometry = new THREE.CylinderGeometry(rx * 1.08, rx * 0.98, ry * 0.95, 20, 1, false)
    crownGeometry.scale(1, 1, rz / rx).translate(0, ry * 0.47, 0)
    add(place(crownGeometry), color)
    const band = new THREE.CylinderGeometry(rx * 1.0, rx * 0.99, ry * 0.22, 20, 1, true)
    band.scale(1.01, 1, (rz / rx) * 1.01).translate(0, ry * 0.12, 0)
    add(place(band), strap)
  } else {
    const dome = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)
    dome.scale(rx, ry, rz)
    add(place(dome), color)
    if (beanie) {
      const cuff = new THREE.CylinderGeometry(rx * 1.04, rx * 1.05, 0.04, 20, 1, true)
      cuff.scale(1, 1, rz / rx).translate(0, 0.012, 0)
      add(place(cuff), color)
    } else {
      // Top button.
      const button = new THREE.SphereGeometry(0.009, 6, 4)
      button.translate(0, ry, 0)
      add(place(button), color)
    }
  }
  if (!beanie) {
    // The brim: a flat half-oval off the front of the band, or the back when worn backwards.
    const length = conductor ? 0.05 : 0.072
    const brim = new THREE.CircleGeometry(1, 14, 0, Math.PI)
    brim.rotateX(-Math.PI / 2) // half-disc now spans z ≤ 0
    brim.scale(rx * 0.92, 1, length)
    if (!cap.backwards) brim.rotateY(Math.PI)
    brim.rotateX(cap.backwards ? -0.12 : 0.12)
    brim.translate(0, 0.004, cap.backwards ? -rz * 0.86 : rz * 0.86)
    add(place(brim), color)
    if (cap.backwards) {
      // The snapback strap shows over the forehead.
      const tab = new THREE.BoxGeometry(0.058, 0.013, 0.006)
      tab.translate(0, 0.022, rz * 0.995)
      add(place(tab), strap)
    }
  }
  return parts.build()
}

function fitCap(model, cap, analysis) {
  if (!cap.color && !cap.beanie) return null
  const headBone = model.getObjectByName('head')
  if (!headBone || !analysis.headRestInverse) return null
  const geometry = capGeometry(cap, analysis)
  geometry.applyMatrix4(analysis.headRestInverse)
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, envMapIntensity: 0.55 })
  material.userData.authoredCharacter = true
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'player-cap:' + cap.id
  mesh.castShadow = true
  mesh.frustumCulled = false
  headBone.add(mesh)
  return mesh
}

/** A thin rod from a to b (model space). */
function rod(a, b, radius) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b)
  const length = from.distanceTo(to)
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 5, 1, true)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
  return geometry
}

function glassesGeometry(piece, frame) {
  const parts = partsBuilder()
  const { back } = frame
  const [left, right] = piece.shield ? [frame.left, frame.right] : [fitRoundLens(frame.left), fitRoundLens(frame.right)]
  const color = piece.color || '#c9a65e'
  if (piece.shield) {
    // One wraparound visor across both eyes, out to the temples.
    const cx = (left.x + right.x) / 2, cy = (left.y + right.y) / 2
    const reach = (left.outer - right.outer) / 2 + 0.012
    const depth = left.z - back
    const band = new THREE.CylinderGeometry(1, 1, Math.max(left.ry, right.ry) * 2.3, 28, 1, true, -1.25, 2.5)
    band.scale(reach, 1, Math.min(depth * 0.7, reach * 1.05))
    band.translate(cx, cy + 0.002, left.z - Math.min(depth * 0.7, reach * 1.05) + 0.009)
    parts.add(band, color)
    const arms = [[left.outer + 0.004, cy + 0.006, left.z - 0.03], [right.outer - 0.004, cy + 0.006, right.z - 0.03]]
    for (const [x, y, z] of arms) parts.add(rod([x, y, z], [x + Math.sign(x) * 0.004, y, back + 0.012], 0.0028), color)
    return parts.build()
  }
  const wire = piece.wire || 0.0012
  for (const lens of [left, right]) {
    const ring = new THREE.TorusGeometry(1, wire / Math.max(lens.rx, lens.ry), 5, 30)
    ring.scale(lens.rx * 0.98, lens.ry * 0.98, Math.max(lens.rx, lens.ry))
    ring.translate(lens.x, lens.y, lens.z)
    parts.add(ring, color)
  }
  // Bridge between the lenses, and the temples back to the ears.
  const bridgeY = (left.y + right.y) / 2 + Math.min(left.ry, right.ry) * 0.35
  const crown = [0, bridgeY + .003, left.z + .002]
  for (const lens of [left, right]) {
    const side = Math.sign(lens.x)
    parts.add(rod([lens.x - side * lens.rx * .92, bridgeY, lens.z], crown, wire), color)
    parts.add(rod([lens.x + side * lens.rx * .94, lens.y + lens.ry * .25, lens.z], [lens.outer, lens.y + lens.ry * .25, lens.z - .002], wire * 1.3), color)
  }
  for (const lens of [left, right]) {
    const side = Math.sign(lens.x)
    parts.add(rod([lens.outer, lens.y + lens.ry * 0.25, lens.z - 0.002], [lens.outer + side * 0.006, lens.y + lens.ry * 0.3, back + 0.062], wire), color)
  }
  return parts.build()
}

/** Swaps the baked frames for the chosen pair (or none); returns what to undo. */
function fitGlasses(model, piece, analysis) {
  const frame = analysis.glasses
  if (!frame || piece.keep) return null
  let mesh = null
  const headBone = model.getObjectByName('head')
  if (!piece.none && headBone && analysis.headRestInverse) {
    const geometry = glassesGeometry(piece, frame)
    geometry.applyMatrix4(analysis.headRestInverse)
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: piece.shield ? 0.18 : 0.32, metalness: piece.shield ? 0.5 : piece.acetate ? .08 : .58, envMapIntensity: 0.8 })
    material.userData.authoredCharacter = true
    mesh = new THREE.Mesh(geometry, material)
    mesh.name = 'player-glasses:' + piece.id
    mesh.frustumCulled = false
    headBone.add(mesh)
  }
  return {
    name: mesh?.name || null,
    dispose() {
      if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose() }
    },
  }
}

/**
 * Dresses a freshly cloned player model in `look` (normalized against the
 * catalog). Returns a handle whose dispose() takes the look off again.
 * Must first run at rest pose (straight after cloning); later calls reuse
 * that analysis.
 */
export function applyPlayerLook(model, look, catalog) {
  const analysis = analyse(model)
  if (!analysis || !catalog) return { pieces: null, counts: null, dispose() {} }
  const pieces = resolveLook(look, catalog)
  const { base, hair } = findMeshes(model)
  const body = paintBody(base, analysis, pieces)
  const hairTexture = hair ? paintHair(hair, analysis, pieces.hair) : null
  const cap = fitCap(model, pieces.cap, analysis)
  const glasses = fitGlasses(model, pieces.glasses, analysis)
  const bodySource = base.geometry, hairSource = hair?.geometry
  const jacket = pieces.top.id === 'bedford-check'
  const removeFrames = !pieces.glasses.keep && analysis.glasses
  base.geometry = fittedGeometry(base, analysis, 'body:' + jacket + ':' + !!removeFrames, analysis.refine.positions,
    analysis.baseScale, (x, y, z) => shapeRaf(x, y, z, jacket), removeFrames?.index)
  const curls = hair && pieces.hair.id === 'natural' && !cap ? fringe(model, analysis) : null
  if (curls) {
    hair.geometry = fittedGeometry(hair, analysis, 'waves', analysis.hairPositions, analysis.hairScale, (x, y, z) => {
      const [dx, dy, dz] = waveOffset(x, y, z)
      return [x + dx, y + dy, z + dz]
    })
  }
  return {
    pieces,
    counts: body?.counts || null,
    cap: cap?.name || null,
    glasses: glasses?.name || null,
    frames: analysis.glasses ? { triangles: analysis.glasses.triangles } : null,
    dispose() {
      base.geometry = bodySource
      if (hair) hair.geometry = hairSource
      glasses?.dispose()
      body?.texture.dispose()
      hairTexture?.dispose()
      for (const mesh of [cap, curls]) {
        if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose() }
      }
      if (base?.material.userData.lookOriginalMap) base.material.map = base.material.userData.lookOriginalMap
      if (hair?.material.userData.lookOriginalMap) hair.material.map = hair.material.userData.lookOriginalMap
      if (hair) hair.visible = true
    },
  }
}

/** Debugging aid for smokes: paints each body part a flat colour on the model. */
export function showLookRegions(model) {
  const analysis = analyse(model), { base } = findMeshes(model)
  const original = base?.material.userData.lookOriginalMap || base?.material.map
  if (!analysis || !original?.image) return false
  const { width: w, height: h } = original.image
  const mask = maskFor(analysis, w, h)
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
  const context = canvas.getContext('2d'), image = context.createImageData(w, h)
  const palette = { 0: [255, 0, 255], 1: [255, 255, 255], 2: [255, 140, 0], 3: [0, 160, 0], 4: [0, 80, 255], 5: [220, 180, 140], 6: [255, 220, 0], 7: [255, 0, 0], 8: [0, 255, 255], 9: [160, 0, 0], 10: [0, 0, 120], 255: [0, 0, 0] }
  for (let at = 0; at < mask.length; at++) { const c = palette[mask[at]] || [128, 128, 128]; image.data.set([c[0], c[1], c[2], 255], at * 4) }
  context.putImageData(image, 0, 0)
  base.material.map = textureFrom(canvas, original)
  return true
}
