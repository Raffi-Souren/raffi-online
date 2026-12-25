/**
 * Raf's look (data/looks.json): which pieces he wears, and the pure rules
 * that restyle the baked player texture into them. No DOM, no three.js:
 * the runtime (player-look.js) hands in plain arrays and gets pixels back.
 *
 * The baked map holds skin, a green polo and navy jeans. Each texel is given
 * the body part its triangle belongs to (by the bone that moves it most),
 * then garment colours are swapped by nearest garment colour, so seams and
 * baked shading survive the change.
 */

export const REGION = { other: 0, tee: 1, forearm: 2, torso: 3, leg: 4, head: 5, upperArm: 6, shave: 7, foot: 8, shaveHead: 9, waist: 10, lapel: 11, sweater: 12, crew: 13, welt: 14, cuff: 15, stubble: 16, neckband: 33, wrist: 34, unset: 255 }

const TORSO_BONES = new Set(['spine_01', 'spine_02', 'spine_03', 'pelvis', 'clavicle_l', 'clavicle_r', 'neck_01'])

/** The body part a bone carries. */
export function boneRegion(name = '') {
  if (name === 'lowerarm_l' || name === 'lowerarm_r') return REGION.forearm
  if (name === 'upperarm_l' || name === 'upperarm_r') return REGION.upperArm
  if (TORSO_BONES.has(name)) return REGION.torso
  if (/^(thigh|calf)_[lr]$/.test(name)) return REGION.leg
  if (name === 'head') return REGION.head
  if (/^(foot|ball)_[lr]$/.test(name)) return REGION.foot
  return REGION.other
}

/**
 * A vertex's part. `strip` is where an open overshirt shows the tee: the
 * front of the torso within halfWidth of the centre line, between minY and
 * maxY (bind pose, metres, +Z forward).
 */
export function vertexRegion(boneName, x, y, z, strip) {
  const region = boneRegion(boneName)
  if (region === REGION.torso && strip && z > strip.cz && Math.abs(x - strip.cx) < strip.halfWidth && y > strip.minY && y < strip.maxY) return REGION.tee
  return region
}

/** Cut the fronts in metres on the bind pose, so the
 * lapel edges on either side of a UV seam still meet when Raf moves. */
export function tailoredRegion(x, y, z, blazer = true) {
  const side = Math.abs(x)
  // A perpendicular cuff across the wrist instead of a jagged boundary
  // between the hand and forearm skin weights.
  if (side > .6) return side < .65 ? REGION.forearm : side < .664 ? REGION.wrist : REGION.other
  if (z <= 0.042 || y < 0.913 || y > 1.526 || side > 0.18) return null
  // The jacket hangs open, narrowing at the first button.
  const opening = 0.036 + Math.abs(y - 1.09) * 0.12
  if (!blazer) return side < opening ? REGION.tee : side < opening + .006 ? REGION.welt : REGION.torso
  if (side < opening) {
    // Cotton follows the garment all the way to its real cut edge.
    // Its height increases around the sides as the chest recedes.
    const depth = y - (1.475 + 6.3 * side * side - .8 * Math.max(0, z - .09))
    if (depth >= 0) return REGION.crew
    return depth >= -.011 ? REGION.neckband : REGION.sweater
  }
  if (y > 1.49) return null
  if (side < opening + 0.0035) return REGION.welt

  // A slanted breast pocket on the wearer’s left.
  if (x > 0.098 && x < 0.173 && Math.abs(y - 1.30 - (x - 0.098) * 0.1) < 0.005) return REGION.welt
  if (y <= 1.09) return null
  // Broad lapel, notch, then the collar folds back toward the neck.
  const edge = y < 1.39 ? 0.041 + (y - 1.09) * 0.38
    : y < 1.407 ? 0.155 - (y - 1.39) * 2.8
    : y < 1.435 ? 0.107 + (y - 1.407) * 0.95
    : 0.134 - (y - 1.435) * 0.72
  if (side > edge) return null
  // The short gorge seam runs from the notch back to the roll line.
  const gorge = 1.407 + (0.107 - side) * 0.52
  const seam = side <= 0.107 && Math.abs(y - gorge) < 0.0018
  return seam || side > edge - 0.0035 ? REGION.welt : REGION.lapel
}

/** The part most of a triangle's corners share (ties keep the first corner's). */
function majority(a, b, c) {
  if (a === b || a === c) return a
  if (b === c) return b
  return a
}

/**
 * Paints each triangle's part into a w×h mask in UV space (glTF UVs: v down),
 * then grows the parts a few texels into the empty padding so mip filtering
 * at seams never pulls in the old colour. With `refine` ({ positions, regions,
 * classify }), triangles touching a refined part decide each texel from its
 * interpolated bind-pose position instead, so a strip gets straight edges.
 */
export function rasterizeRegions(uv, index, regions, w, h, grow = 3, refine = null) {
  const mask = new Uint8Array(w * h).fill(REGION.unset)
  const count = index ? index.length : regions.length
  const corner = (k) => (index ? index[k] : k)
  for (let t = 0; t + 2 < count; t += 3) {
    const i0 = corner(t), i1 = corner(t + 1), i2 = corner(t + 2)
    const region = majority(regions[i0], regions[i1], regions[i2])
    const x0 = uv[i0 * 2] * w, y0 = uv[i0 * 2 + 1] * h
    const x1 = uv[i1 * 2] * w, y1 = uv[i1 * 2 + 1] * h
    const x2 = uv[i2 * 2] * w, y2 = uv[i2 * 2 + 1] * h
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if (!area) continue
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)))
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)))
    const sign = area > 0 ? 1 : -1
    const fine = refine && (refine.regions.has(regions[i0]) || refine.regions.has(regions[i1]) || refine.regions.has(regions[i2]))
    const P = refine?.positions
    // Half a texel of slack along each edge so thin slivers still own their texels.
    const s0 = -0.5 * Math.hypot(x1 - x0, y1 - y0), s1 = -0.5 * Math.hypot(x2 - x1, y2 - y1), s2 = -0.5 * Math.hypot(x0 - x2, y0 - y2)
    for (let py = minY; py <= maxY; py++) {
      const cy = py + 0.5
      for (let px = minX; px <= maxX; px++) {
        const cx = px + 0.5
        const e0 = ((x1 - x0) * (cy - y0) - (y1 - y0) * (cx - x0)) * sign
        const e1 = ((x2 - x1) * (cy - y1) - (y2 - y1) * (cx - x1)) * sign
        const e2 = ((x0 - x2) * (cy - y2) - (y0 - y2) * (cx - x2)) * sign
        if (e0 < s0 || e1 < s1 || e2 < s2) continue
        if (!fine) { mask[py * w + px] = region; continue }
        // Barycentric weights, clamped and renormalised (slack texels sit just outside).
        const wa = Math.max(0, e1), wb = Math.max(0, e2), wc = Math.max(0, e0), sum = wa + wb + wc || 1
        const a = wa / sum, b = wb / sum, c = wc / sum
        const x = P[i0 * 3] * a + P[i1 * 3] * b + P[i2 * 3] * c
        const y = P[i0 * 3 + 1] * a + P[i1 * 3 + 1] * b + P[i2 * 3 + 1] * c
        const z = P[i0 * 3 + 2] * a + P[i1 * 3 + 2] * b + P[i2 * 3 + 2] * c
        mask[py * w + px] = refine.classify(region, x, y, z)
      }
    }
  }
  for (let pass = 0; pass < grow; pass++) {
    const before = mask.slice()
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const at = py * w + px
        if (before[at] !== REGION.unset) continue
        if (px > 0 && before[at - 1] !== REGION.unset) mask[at] = before[at - 1]
        else if (px < w - 1 && before[at + 1] !== REGION.unset) mask[at] = before[at + 1]
        else if (py > 0 && before[at - w] !== REGION.unset) mask[at] = before[at - w]
        else if (py < h - 1 && before[at + w] !== REGION.unset) mask[at] = before[at + w]
      }
    }
  }
  return mask
}

/** Median colour of the texels in one part: what the bake used for that garment. */
export function regionMedian(rgba, mask, region, sample = 1) {
  const channels = [[], [], []]
  for (let at = 0; at < mask.length; at += sample) {
    if (mask[at] !== region) continue
    channels[0].push(rgba[at * 4]); channels[1].push(rgba[at * 4 + 1]); channels[2].push(rgba[at * 4 + 2])
  }
  if (!channels[0].length) return null
  return channels.map((values) => { values.sort((a, b) => a - b); return values[values.length >> 1] })
}

export function hexRgb(hex) {
  const value = parseInt(String(hex).replace('#', ''), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b

/** Small stable noise per texel block, for paint and wear. */
function blockNoise(x, y, size, salt = 0) {
  let h = Math.imul(Math.floor(x / size) + 374761393 * (salt + 1), 668265263) ^ Math.imul(Math.floor(y / size), 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/**
 * How a pattern changes one texel of a piece: a brightness factor and how far
 * to pull it toward a second colour. `rib` corduroy wales, `paint` a hand
 * painted wash, `stitch` loose contrast basting, `quilt` diamond quilting,
 * `panel` a reflective band.
 */
export function patternAt(pattern, x, y) {
  switch (pattern) {
    case 'houndstooth': {
      // Four dark yarns, four light. In mixed squares a 2/2 twill
      // alternates the warp and weft, yielding the broken check.
      const warp = (x & 4) === 0, weft = (y & 4) === 0
      const dark = ((x - y) & 3) < 2 ? warp : weft
      return { factor: dark ? 0.91 : 1.09, mix: 0 }
    }
    case 'rib': return { factor: x % 3 === 0 ? 0.8 : 1.06, mix: 0 }
    case 'paint': {
      const wash = blockNoise(x, y, 6, 1) * 0.6 + blockNoise(x, y, 2, 2) * 0.4
      return { factor: 0.92 + wash * 0.14, mix: wash < 0.18 ? 0.55 : 0 }
    }
    case 'stitch': return { factor: 1, mix: x % 28 === 0 && y % 6 < 3 ? 0.9 : 0 }
    case 'quilt': return { factor: (x + y) % 18 === 0 || (x - y + 1800) % 18 === 0 ? 0.72 : 1.03, mix: 0 }
    case 'panel': return { factor: 1, mix: y % 64 < 5 ? 0.85 : 0 }
    default: return { factor: 1, mix: 0 }
  }
}

/**
 * Restyles the baked texels in place. `pieces` are resolved catalog entries
 * ({ top, tee, bottom, shoes, beard }): `color` hex values, `keep` leaves the
 * baked garment, `pattern` / `accent` add a pattern. `garments` are the bake's
 * own colours ({ polo, jeans, skin, shoes }: [r,g,b]). Garments are told
 * apart by body part and hue (the polo is green, the denim blue), so baked
 * shading at hems and seams changes with them. Returns counts, for tests.
 */
export function restylePixels(rgba, mask, w, pieces, garments) {
  const counts = { top: 0, tee: 0, sleeve: 0, bottom: 0, shoes: 0, shave: 0 }
  const { top, tee, bottom, shoes, beard } = pieces
  const topRgb = top?.color ? hexRgb(top.color) : null
  const tailored = top?.id === 'bedford-check'
  const sweaterRgb = tailored ? hexRgb(top.sweater) : null
  const crewRgb = tailored ? hexRgb(top.crew) : null
  const teeRgb = tee?.color ? hexRgb(tee.color) : [235, 232, 223]
  const bottomRgb = bottom?.color ? hexRgb(bottom.color) : null
  const shoeRgb = shoes?.color ? hexRgb(shoes.color) : null
  const skinRgb = garments.skin || null
  const poloLuma = garments.polo ? Math.max(1, luma(...garments.polo)) : 1
  const jeansLuma = garments.jeans ? Math.max(1, luma(...garments.jeans)) : 1
  const shoeLuma = garments.shoes ? Math.max(1, luma(...garments.shoes)) : 1
  const skinLuma = skinRgb ? luma(...skinRgb) : 0
  const open = !!top?.open, sleeves = !!top?.longSleeves, teeOnly = top?.kind === 'tee'
  const paint = (at, rgb, shade, piece) => {
    const x = at % w, y = (at / w) | 0
    const { factor, mix } = patternAt(piece?.pattern, x, y)
    const accent = mix ? hexRgb(piece.accent || '#f1eee6') : null
    const f = Math.max(0.55, Math.min(1.45, shade)) * factor
    for (let c = 0; c < 3; c++) {
      const base = rgb[c] * f
      rgba[at * 4 + c] = Math.min(255, Math.round(accent ? base + (accent[c] - base) * mix : base))
    }
  }
  for (let at = 0; at < mask.length; at++) {
    let region = mask[at]
    if (region === REGION.unset) continue
    const r = rgba[at * 4], g = rgba[at * 4 + 1], b = rgba[at * 4 + 2]
    const skinish = r > b + 22 && r >= g
    if (region === REGION.shave || region === REGION.shaveHead) {
      if (skinish) {
        // A tidy neckline: stubble below the jaw goes, leaving the skin's own shading.
        if (beard?.trim && skinRgb && luma(r, g, b) < skinLuma * 0.97) {
          const n = 0.96 + blockNoise(at % w, (at / w) | 0, 2, 7) * 0.05
          for (let c = 0; c < 3; c++) rgba[at * 4 + c] = Math.min(255, Math.round(skinRgb[c] * n))
          counts.shave++
        }
        continue
      }
      region = region === REGION.shave ? REGION.torso : REGION.head
    }
    if (sleeves && region === REGION.wrist) {
      paint(at, tailored ? sweaterRgb : topRgb, tailored ? .91 : .74)
      continue
    }
    if (open && region === REGION.welt && !skinish) {
      paint(at, topRgb, .68)
      continue
    }
    if (tailored && region === REGION.neckband) {
      if (!skinish) paint(at, sweaterRgb, 1.22)
      continue
    }
    if (region > REGION.stubble && region <= REGION.stubble + 16) {
      if (beard?.trim && r > b && r > 45) {
        const seed = blockNoise(at % w, (at / w) | 0, 1, 13)
        const shade = (region - REGION.stubble) / 16 * (.57 + .41 * seed)
        for (let c = 0; c < 3; c++) {
          const from = rgba[at * 4 + c]
          rgba[at * 4 + c] = Math.round(from + (34 - c * 5 - from) * shade)
        }
      }
      continue
    }
    if (region === REGION.head) continue
    const l = luma(r, g, b)
    if (tailored && !skinish && region >= REGION.lapel && region <= REGION.welt) {
      const shade = l / poloLuma
      // The original buttons and tabs contain nearly black texels and
      // white highlights. Knit and cotton should read as one continuous rim.
      if (region === REGION.crew) paint(at, crewRgb, 0.95)
      else if (region === REGION.sweater) paint(at, sweaterRgb, 0.88 + 0.12 * Math.min(1.5, shade))
      else if (region === REGION.welt) paint(at, topRgb, shade * 0.60)
      else paint(at, topRgb, 1.04 + .12 * Math.min(1.5, shade), top)
      counts.top++
      continue
    }
    // Cloth is the dark texels that are not warm skin or pale socks. Which
    // garment is decided by where it sits (the bake bleeds denim into the
    // shirt hem), except the trainers' saturated blue.
    const shoeBlue = b > r + 48 && b > 80
    const cloth = !skinish && l < 150 && Math.max(g, b) >= r - 6
    const armOrTorso = region === REGION.torso || region === REGION.tee || region === REGION.upperArm || region === REGION.forearm
    if (region === REGION.cuff) region = shoes?.id === 'bone' ? REGION.leg : REGION.foot
    if (region === REGION.foot) {
      if (shoes?.id === 'bone' && !skinish) { paint(at, shoeRgb, .62 + .38 * l / shoeLuma, shoes); counts.shoes++ }
      else if (cloth && !shoeBlue && l < 100 && bottomRgb && !bottom?.keep) { paint(at, bottomRgb, l / jeansLuma, bottom); counts.bottom++ }
      else if (shoeRgb && !shoes?.keep && !skinish) { paint(at, shoeRgb, l / shoeLuma, shoes); counts.shoes++ }
      continue
    }
    // The open front shows only the tee: buttons and placket shading go too.
    const polo = (cloth || (region === REGION.tee && !skinish)) && armOrTorso
    const jeans = cloth && !shoeBlue && (region === REGION.leg || region === REGION.waist)
    if (tailored && (region === REGION.upperArm || region === REGION.forearm)) {
      paint(at, topRgb, skinish ? .94 : .76 + .18 * Math.min(1.5, l / poloLuma), top)
      counts.sleeve++
    } else if (polo && !top?.keep) {
      const shade = l / poloLuma
      if (teeOnly || (open && region === REGION.tee)) { paint(at, teeRgb, shade, tee); counts.tee++ }
      else { paint(at, topRgb, shade, top); counts.top++ }
    } else if (jeans && bottomRgb && !bottom?.keep) {
      paint(at, bottomRgb, l / jeansLuma, bottom); counts.bottom++
    } else if (sleeves && topRgb && (region === REGION.forearm || region === REGION.upperArm)) {
      // Long sleeves cover the bare arm down to the wrist (hands are their own bones).
      paint(at, topRgb, 1, top); counts.sleeve++
    }
  }
  return counts
}

/** Default pieces: Raf's usual. */
export const DEFAULT_LOOK = Object.freeze({ top: 'cord-black', tee: 'white', bottom: 'stone', shoes: 'trainers', cap: 'back-black', glasses: 'wire-gold', hair: 'natural', beard: 'trim' })

const SLOTS = { top: 'tops', tee: 'tees', bottom: 'bottoms', shoes: 'shoes', cap: 'caps', glasses: 'glasses', hair: 'hair', beard: 'beards' }

/** A saved or requested look, keeping only pieces the catalog knows. */
export function normalizeLook(look, catalog) {
  const base = { ...DEFAULT_LOOK, ...(catalog?.default || {}) }
  const out = {}
  for (const [slot, list] of Object.entries(SLOTS)) {
    const wanted = look?.[slot]
    out[slot] = wanted && catalog?.[list]?.[wanted] ? wanted : base[slot]
  }
  return out
}

/** Catalog entries for each slot of a look. */
export function resolveLook(look, catalog) {
  const normal = normalizeLook(look, catalog)
  return Object.fromEntries(Object.entries(SLOTS).map(([slot, list]) => [slot, { id: normal[slot], ...(catalog?.[list]?.[normal[slot]] || {}) }]))
}

/** A stable key for caching a painted texture. */
export function lookKey(look) {
  return Object.keys(SLOTS).map((slot) => look?.[slot] || '').join('|')
}

/** Every piece you own: the defaults, anything free, and what you have bought or found. */
export function ownedPieces(catalog, owned = []) {
  const have = new Set(owned)
  for (const [slot, list] of Object.entries(SLOTS)) {
    for (const [id, entry] of Object.entries(catalog?.[list] || {})) if (!entry.price && !entry.find && !entry.reward) have.add(`${slot}:${id}`)
    have.add(`${slot}:${normalizeLook({}, catalog)[slot]}`)
  }
  return have
}

// ----------------------------------------------------------- wardrobe ---

export const WARDROBE_KEY = 'raffi-world:wardrobe:v1'

/** A saved wardrobe (what you wear, what you own), keeping only known pieces. */
export function readWardrobe(raw, catalog) {
  let value = raw
  if (typeof raw === 'string') { try { value = JSON.parse(raw) } catch { value = null } }
  const fresh = { version: 1, look: normalizeLook({}, catalog), owned: [] }
  if (!value || typeof value !== 'object' || value.version !== 1) return fresh
  const known = (entry) => {
    if (typeof entry !== 'string') return false
    const [slot, id] = entry.split(':')
    return !!(SLOTS[slot] && catalog?.[SLOTS[slot]]?.[id])
  }
  const owned = [...new Set((Array.isArray(value.owned) ? value.owned : []).filter(known))].slice(0, 200)
  const have = ownedPieces(catalog, owned)
  const look = normalizeLook(value.look, catalog)
  // Never wear something you do not own (a hand-edited save, a removed piece).
  const base = normalizeLook({}, catalog)
  for (const slot of Object.keys(SLOTS)) if (!have.has(`${slot}:${look[slot]}`)) look[slot] = base[slot]
  return { version: 1, look, owned }
}

export function writeWardrobe(wardrobe) {
  return JSON.stringify({ version: 1, look: wardrobe.look, owned: wardrobe.owned })
}

/** What a shop sells, with whether you already own each piece. */
export function shopStock(catalog, shop, owned = []) {
  const have = ownedPieces(catalog, owned)
  const stock = []
  for (const [slot, list] of Object.entries(SLOTS)) {
    for (const [id, entry] of Object.entries(catalog?.[list] || {})) {
      if (entry.shop !== shop) continue
      stock.push({ slot, id, name: entry.name, price: entry.price || 0, owned: have.has(`${slot}:${id}`) })
    }
  }
  return stock
}

/** Pieces you could put on in a slot (the ones you own). */
export function wearable(catalog, slot, owned = []) {
  const have = ownedPieces(catalog, owned)
  return Object.entries(catalog?.[SLOTS[slot]] || {}).filter(([id]) => have.has(`${slot}:${id}`)).map(([id, entry]) => ({ id, name: entry.name }))
}

export const LOOK_SLOTS = Object.keys(SLOTS)
