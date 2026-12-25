/**
 * RAFFI WORLD — building shape grammar (InfiniTown-inspired massing).
 *
 * High-leverage reads that kill "Minecraft cube" without blur:
 *   1. base / shaft / crown shells (different widths + heights)
 *   2. storey ledges + optional pilasters
 *   3. punched window recesses (ordered grid)
 *   4. ground storefront band for retail
 *   5. layered cornice / parapet / mech crown
 *
 * Window *textures* still come from the atlas; geometry sells depth.
 *
 * PERF (post-massing): detail is LOD'd by height — street-level keeps
 * full windows/ledges; towers thin out faces, drop sills, and use single
 * planes for glass. City is already merged per district (≤3 meshes each).
 */

import { makeRng } from '../engine/state.js'
import { FACADE_BAYS, FACADE_FLOORS } from './atlas.js'
import { lotHalfExtents } from './blocks.js'
import { emitSurfaceTiles, SIDEWALK_Y } from './roads.js'

const SIDES = ['south', 'north', 'east', 'west']
const SIDES_TOP = [...SIDES, 'up']
const SIDES_ALL = [...SIDES, 'up', 'down']

function facadeTile(atlas, facade) { return atlas.uv('wall/' + facade) }
function flatTile(atlas, facade) { return atlas.uv('flat/' + facade) }

/** Local right (+X) and facade/front (+Z) axes for a rotated lot. */
export function lotAxes(lot) {
  const c = Math.cos(lot.ry || 0)
  const s = Math.sin(lot.ry || 0)
  return {
    right: { x: c, z: s },
    front: { x: -s, z: c },
  }
}

/** Converts a point in lot-local X/Z into world space. */
export function lotPoint(lot, localX, localZ) {
  const { right, front } = lotAxes(lot)
  return {
    x: lot.x + right.x * localX + front.x * localZ,
    z: lot.z + right.z * localX + front.z * localZ,
  }
}

/**
 * Plan stacked shells: optional plinth, then shaft with setbacks.
 * InfiniTown / classic city silhouette = not one extruded box.
 */
function planShells(arch, lot, floors, fh) {
  const m = arch.massing || {}
  const setback = arch.setback || { mode: 'none' }
  const shells = []

  // Single-floor sheds / warehouses skip plinth.
  const wantBase = floors >= 2 && m.baseFloors !== 0 && setback.mode !== 'deck'
  const baseFloors = wantBase
    ? Math.min(floors - 1, Math.max(1, m.baseFloors ?? 1))
    : 0
  const baseScale = m.baseHeightScale ?? 1.2
  const baseOut = m.baseOutset ?? 0.14
  const baseH = baseFloors * fh * baseScale
  const upperFloors = floors - baseFloors
  const upperH = Math.max(fh, upperFloors * fh)
  const totalH = baseH + upperH

  let w = lot.w
  let d = lot.d
  let y = 0

  if (baseFloors > 0) {
    shells.push({
      y: baseH / 2,
      h: baseH,
      w: w + baseOut * 2,
      d: d + baseOut * 2,
      role: 'base',
      floors: baseFloors,
      floorH: baseH / baseFloors,
    })
    y = baseH
  }

  // Shaft / tower setbacks apply only to the upper mass.
  if (setback.mode === 'stepped' && upperFloors > 1) {
    const steps = Math.min(setback.steps || 3, Math.max(2, upperFloors))
    const per = upperH / steps
    let sw = w
    let sd = d
    for (let i = 0; i < steps; i++) {
      shells.push({
        y: y + per / 2,
        h: per,
        w: sw,
        d: sd,
        role: i === steps - 1 ? 'crown' : 'shaft',
        floors: Math.max(1, Math.round(per / fh)),
        floorH: fh,
      })
      y += per
      sw *= 1 - (setback.inset || 0.12)
      sd *= 1 - (setback.inset || 0.12)
    }
  } else if (setback.mode === 'single' && upperH > fh * 2) {
    const lowFrac = setback.atFraction ?? 0.72
    const lowH = upperH * lowFrac
    const highH = upperH - lowH
    shells.push({
      y: y + lowH / 2, h: lowH, w, d, role: 'shaft',
      floors: Math.max(1, Math.round(lowH / fh)), floorH: fh,
    })
    const w2 = w * (1 - (setback.inset || 0.14))
    const d2 = d * (1 - (setback.inset || 0.14))
    shells.push({
      y: y + lowH + highH / 2, h: highH, w: w2, d: d2, role: 'crown',
      floors: Math.max(1, Math.round(highH / fh)), floorH: fh,
    })
    y = totalH
  } else if (upperFloors > 0 || baseFloors === 0) {
    const h = baseFloors > 0 ? upperH : totalH || floors * fh
    const startY = baseFloors > 0 ? baseH : 0
    shells.push({
      y: startY + h / 2,
      h,
      w,
      d,
      role: 'shaft',
      floors: Math.max(1, upperFloors || floors),
      floorH: fh,
    })
  }

  return { shells, totalH: shells.length
    ? Math.max(...shells.map((s) => s.y + s.h / 2))
    : floors * fh }
}

/**
 * Emits one building.
 * @returns {object} building collider, optional stairs, roof props and dimensions
 */
export function buildBuilding(set, atlas, lot, cfg, opts = {}) {
  const arch = cfg.archetypes[lot.archetype]
  if (!arch) {
    return {
      collider: { type: 'box', x: lot.x, z: lot.z, hx: lot.w / 2, hz: lot.d / 2, height: 4, tag: 'building' },
      roofProps: [],
      height: 4,
      floors: 1,
    }
  }
  const dcfg = cfg.districts[lot.district]
  const rng = makeRng('bld:' + lot.id + ':' + lot.seed)
  const b = set.opaque
  const m = arch.massing || {}

  const facade = rng.pick(arch.facade)
  const wallRect = facadeTile(atlas, facade)
  const flatRect = flatTile(atlas, facade)
  const wallColor = '#ffffff'
  // Slightly darker base mass — InfiniTown-style plinth read.
  const baseColor = m.baseColor || '#e8e4dc'
  const ledgeColor = m.ledgeColor || '#d4cfc4'
  const frameColor = m.frameColor || '#cfc8bc'

  const floors = Math.max(1, Math.round(rng.int(arch.floors.min, arch.floors.max) * (dcfg?.heightScale ?? 1)))
  const fh = arch.floorHeight
  const { shells, totalH } = planShells(arch, lot, floors, fh)

  const bays = Math.max(1, Math.min(FACADE_BAYS, Math.round(lot.w / (arch.windows?.colsPer || 3.5))))
  const su = bays / FACADE_BAYS
  const retail = arch.ground?.type === 'retail'

  // ----------------------------------------------------------- shells ---
  for (const s of shells) {
    const shellSv = Math.min(1, (s.h / fh) / FACADE_FLOORS)
    const isBase = s.role === 'base'
    b.box({
      x: lot.x, y: s.y, z: lot.z, w: s.w, h: s.h, d: s.d, ry: lot.ry,
      color: isBase ? baseColor : wallColor,
      rect: isBase ? flatRect : wallRect,
      su: isBase ? 1 : su,
      sv: shellSv,
      // The street wall at a shop is built around its display recesses.
      faces: isBase && retail ? ['north', 'east', 'west'] : SIDES,
      topRect: flatRect,
    })

    // Storey ledges (skip parking decks and 1-floor boxes).
    if (m.belts !== false && s.h > fh * 1.1 && arch.cap?.type !== 'open-deck') {
      addStoreyBelts(b, lot, s, ledgeColor, flatRect)
    }

    // Corner pilasters on brownstone-like stock.
    if (m.pilasters && s.role !== 'crown') {
      addPilasters(b, lot, s, frameColor, flatRect, isBase ? 0 : bays)
    }
  }

  const top = shells[shells.length - 1]
  const roofY = top.y + top.h / 2
  const cap = arch.cap || { type: 'parapet', height: 0.6 }
  // Roof deck slightly inset so the cornice / parapet can overshoot.
  {
    emitSurfaceTiles(b, {
      x: lot.x, y: roofY + 0.02, z: lot.z,
      w: top.w * 0.98, d: top.d * 0.98, ry: lot.ry,
      color: '#ffffff', rect: atlas.uv('roof-tar'),
    }, 48)
  }
  // ---------------------------------------------------------- windows ---
  const winStyle = m.windowStyle || (arch.windows?.tile?.includes('curtain') ? 'curtain' : 'recessed')
  if (winStyle !== 'none' && arch.cap?.type !== 'open-deck') {
    addWindowGrid(b, atlas, lot, {
      fine: set.detail || b, shells, floors, fh, bays, totalH, rng, frameColor,
      style: winStyle,
      skipGround: retail, raisedEntry: !!arch.stoop,
    })
  }

  // Parking structure: open horizontal bands instead of punched windows.
  if (arch.cap?.type === 'open-deck') {
    addDeckBands(b, lot, shells, fh, flatRect)
  }

  // --------------------------------------------------------------- cap ---
  addCap(b, lot, top, roofY, cap, flatRect, rng)

  // ------------------------------------------------------------- stoop ---
  const stoop = arch.stoop && rng.chance(arch.stoop.chance)
    ? addStoop(b, lot, arch.stoop, atlas)
    : null

  if (arch.stoop) addEntry(b, lot, atlas, stoop?.h ?? SIDEWALK_Y, frameColor)

  // Match elevated camera blockers to the geometry selected by this lot's
  // seeds. Keep the playable footprint unchanged below them.
  const overhangs = []
  // Decorative only: a separate seed leaves the lot's gameplay layout intact.
  if (m.pilasters && floors >= 3 && makeRng('escape:' + lot.id).chance(0.55)) {
    addFireEscape(b, atlas, lot, floors, fh, overhangs)
  }

  // ------------------------------------------------- ground floor retail ---
  const ground = arch.ground
  if (retail) {
    addStorefront(b, set, atlas, lot, {
      fh: shells[0].h, faceZ: shells[0].d / 2,
      ground, rng, overhangs, shopCount: opts.shopCount || 10, frameColor,
    })
  } else if (ground && ground.type === 'roll-door') {
    addRollDoors(b, lot, ground, atlas, rng)
  }

  // ------------------------------------------------------------- neon ---
  if (arch.neon && rng.chance(arch.neon.chance)) {
    const color = rng.pick(arch.neon.palette)
    const p = lotPoint(lot, 0, lot.d / 2 + 0.12)
    set.emissive.billboard({
      x: p.x,
      y: totalH * 0.72,
      z: p.z,
      w: lot.w * 0.5, h: 2.4, ry: lot.ry,
      color, rect: atlas.uv('white'), emissive: true,
    })
  }

  // ------------------------------------------------------ lit windows ---
  const litChance = arch.windows?.litChance
  if (litChance && winStyle !== 'none') {
    addLitWindows(set, atlas, lot, {
      floors, fh, bays, totalH, litChance, rng, shells, retail, raisedEntry: !!arch.stoop,
    })
  }

  // ------------------------------------------------------- roof props ---
  const rp = arch.roofProps
  const roofProps = []
  if (rp && rng.chance(rp.chance)) {
    const n = rng.int(1, rp.max)
    for (let i = 0; i < n; i++) {
      const p = lotPoint(lot, rng.range(-top.w * 0.3, top.w * 0.3), rng.range(-top.d * 0.3, top.d * 0.3))
      roofProps.push({
        type: rng.pick(rp.types),
        x: p.x,
        z: p.z,
        y: roofY + (cap.height || 0),
        ry: rng.range(0, Math.PI * 2),
      })
    }
  }

  const extents = lotHalfExtents(lot)
  return {
    collider: {
      type: 'box',
      x: lot.x,
      z: lot.z,
      hx: extents.hx,
      hz: extents.hz,
      height: totalH,
      tag: 'building',
      overhangs,
    },
    stoop,
    roofProps,
    height: totalH,
    floors,
  }
}

// ---------------------------------------------------------------- pieces ---

function addStoreyBelts(b, lot, s, color, rect) {
  const shellBot = s.y - s.h / 2
  const shellTop = s.y + s.h / 2
  const step = s.floorH || 3.6
  // Tall shafts: every other floor — silhouette holds, ~half the boxes.
  const stride = s.h > 22 ? step * 2 : step
  const beltH = Math.min(0.2, step * 0.06)
  const out = 0.14
  for (let y = shellBot + step; y < shellTop - 0.35; y += stride) {
    b.box({
      x: lot.x, y, z: lot.z,
      w: s.w + out * 2, h: beltH, d: s.d + out * 2,
      ry: lot.ry, color, rect,
      // Sides + top only (down face never reads).
      faces: SIDES_TOP,
    })
  }
}

function addPilasters(b, lot, s, color, rect, bays) {
  // Corner posts only — mid-face pilasters were a big tri tax for little read.
  const pw = 0.28
  const out = 0.08
  const posts = [
    { x: s.w / 2 + out, z: s.d / 2 + out },
    { x: -s.w / 2 - out, z: s.d / 2 + out },
    { x: s.w / 2 + out, z: -s.d / 2 - out },
    { x: -s.w / 2 - out, z: -s.d / 2 - out },
  ]
  for (const post of posts) {
    const p = lotPoint(lot, post.x, post.z)
    b.box({
      x: p.x, y: s.y, z: p.z,
      w: pw, h: s.h * 0.98, d: pw,
      ry: lot.ry, color, rect, faces: SIDES,
    })
  }
  // One mid pilaster on the street face when the front is wide (not every bay).
  if (bays >= 4 && s.w >= 12) {
    const p = lotPoint(lot, 0, s.d / 2 + out)
    b.box({
      x: p.x, y: s.y, z: p.z,
      w: pw * 0.75, h: s.h * 0.96, d: pw * 0.55,
      ry: lot.ry, color, rect, faces: SIDES,
    })
  }
}

function addWindowGrid(b, atlas, lot, ctx) {
  const { fine, shells, fh, bays, totalH, rng, frameColor, style, skipGround } = ctx
  const darkPane = style === 'curtain' ? '#a5b6c4' : '#d5d1c5'
  const paneRect = atlas.uv('window-reflection')
  const white = atlas.uv('white')

  let placed = 0
  // Hard cap — towers used to place 40+ full boxes × 3 parts.
  const maxPlaced = Math.min(
    style === 'curtain' ? 28 : 22,
    Math.round((totalH / fh) * bays * (style === 'curtain' ? 0.55 : 0.7))
  )

  for (const s of shells) {
    if (s.role === 'base' && skipGround) continue
    const shellBot = s.y - s.h / 2
    const shellTop = s.y + s.h / 2
    const step = s.floorH || fh
    const faceBays = Math.max(1, Math.min(bays, Math.round(s.w / Math.max(s.w / bays, 2.8))))
    const bayW = s.w / faceBays
    const winW = style === 'curtain'
      ? Math.min(bayW * 0.78, 3.2)
      : Math.min(bayW * 0.52, 2.2)
    const winH = style === 'curtain'
      ? Math.min(step * 0.72, 2.6)
      : Math.min(step * 0.46, 1.65)
    const depth = 0.06

    // Street-facing ±Z always. Sides only on low/wide shells (not full towers).
    const faces = [
      { axis: 'z', sign: 1, span: s.w },
      { axis: 'z', sign: -1, span: s.w },
    ]
    if (s.h < 28 && s.w >= 18) {
      faces.push(
        { axis: 'x', sign: 1, span: s.d },
        { axis: 'x', sign: -1, span: s.d },
      )
    }

    // Upper floors: skip every other floor (atlas still shows window grid).
    const floorStride = s.h > 30 || style === 'curtain' ? 2 : 1

    for (const face of faces) {
      const nBays = face.axis === 'z'
        ? faceBays
        : Math.max(1, Math.min(4, Math.round(s.d / Math.max(bayW, 3.2))))
      // Side faces: fewer bays.
      const bayStride = face.axis === 'x' || s.h > 36 ? 2 : 1

      for (let f = 0; ; f += floorStride) {
        const y = shellBot + step * (f + 0.55)
        if (y > shellTop - 0.45) break
        if (y > totalH - 0.5) break
        // Above ~45m: glass only every 3rd floor.
        if (y > 45 && f % 3 !== 0) continue

        for (let i = 0; i < nBays; i += bayStride) {
          if (placed >= maxPlaced) return
          if (rng.chance(style === 'curtain' ? 0.08 : 0.12)) continue

          const t = (-0.5 + (i + 0.5) / nBays) * face.span
          let localX = 0
          let localZ = 0
          let ry = lot.ry
          if (face.axis === 'z') {
            localX = t
            localZ = face.sign * (s.d / 2 + depth)
            ry = lot.ry + (face.sign < 0 ? Math.PI : 0)
          } else {
            localZ = t
            localX = face.sign * (s.w / 2 + depth)
            ry = lot.ry - Math.PI / 2 + (face.sign < 0 ? Math.PI : 0)
          }
          // Count the original window even when a door takes its place. The
          // placement cap and random stream also determine the stairs and roof.
          placed++
          if (ctx.raisedEntry && s.role === 'base' && face.axis === 'z' && face.sign === 1 &&
              Math.abs(t) < winW / 2 + 1.2) continue
          const p = lotPoint(lot, localX, localZ)

          // Single vertical plane (2 tris) instead of a 4-face box (8 tris).
          b.billboard({
            x: p.x, y, z: p.z,
            w: winW, h: winH,
            ry,
            color: darkPane,
            rect: paneRect,
          })

          // Recess reveals, sill and slender mullions catch real light around
          // street windows. They share the city material. Down the block they
          // are thinner than a pixel, so they go in the batch that stops there.
          if (style !== 'curtain' && y < 22) {
            const axis = { x: Math.cos(ry), z: Math.sin(ry) }
            const outward = { x: -Math.sin(ry), z: Math.cos(ry) }
            const edge = (along, vertical, width, height, depth, tint) => fine.box({
              x: p.x + axis.x * along + outward.x * 0.035,
              y: y + vertical,
              z: p.z + axis.z * along + outward.z * 0.035,
              w: width, h: height, d: depth, ry, color: tint, rect: white,
              // Only the exposed faces. The remaining ends run into the
              // surround and the backs sit in the window glass.
              faces: width < height ? ['south', 'east', 'west']
                : vertical < 0 ? ['south', 'up', 'down', 'east', 'west'] : ['south', 'up', 'down'],
            })
            edge(0, -winH * 0.5 - 0.055, winW + 0.24, 0.11, 0.24, frameColor)
            edge(-winW * 0.5 - 0.045, 0, 0.09, winH + 0.14, 0.14, frameColor)
            edge(winW * 0.5 + 0.045, 0, 0.09, winH + 0.14, 0.14, frameColor)
            edge(0, 0, 0.042, winH, 0.07, '#65717a')
            edge(0, winH * 0.02, winW, 0.042, 0.07, '#65717a')
          }
          if (style !== 'curtain' && y < 22 && face.axis === 'z') {
            const lip = 0.08
            const flz = face.sign * (s.d / 2 + 0.03)
            const fp = lotPoint(lot, localX, flz)
            fine.box({
              x: fp.x, y: y + winH * 0.5 + lip * 0.5, z: fp.z,
              w: winW + lip * 2, h: lip, d: 0.1,
              ry, color: frameColor, rect: white, faces: ['up', 'south', 'down'],
            })
          }
        }
      }
    }
  }
}

function addDeckBands(b, lot, shells, fh, rect) {
  for (const s of shells) {
    const bot = s.y - s.h / 2
    const top = s.y + s.h / 2
    // Every other deck band is enough to read as open garage.
    for (let y = bot + fh * 0.5; y < top - 0.2; y += fh * 2) {
      for (const sign of [1, -1]) {
        const p = lotPoint(lot, 0, sign * (s.d / 2 + 0.04))
        b.box({
          x: p.x, y, z: p.z,
          w: s.w * 0.92, h: fh * 0.55, d: 0.12,
          ry: lot.ry, color: '#1a1c20', rect, faces: SIDES,
        })
      }
    }
  }
}

function addCap(b, lot, top, roofY, cap, rect, rng) {
  const capColor = '#ebe6dc'
  const dark = '#9a968e'
  const ring = (w, d, y, h, thickness, color) => {
    for (const sign of [-1, 1]) {
      let p = lotPoint(lot, 0, sign * (d - thickness) / 2)
      b.box({ x: p.x, y, z: p.z, w, h, d: thickness, ry: lot.ry, color, rect, faces: SIDES_ALL })
      p = lotPoint(lot, sign * (w - thickness) / 2, 0)
      b.box({ x: p.x, y, z: p.z, w: thickness, h, d: d - thickness * 2, ry: lot.ry, color, rect, faces: SIDES_ALL })
    }
  }
  switch (cap.type) {
    case 'cornice': {
      const h = cap.height || 0.9
      const over = cap.overhang || 0.45
      ring(top.w + over * 0.6, top.d + over * 0.6, roofY + h * 0.35, h * 0.55, 0.42, capColor)
      ring(top.w + over * 2, top.d + over * 2, roofY + h * 0.85, h * 0.28, over + 0.42, dark)
      break
    }
    case 'parapet': {
      const h = cap.height || 0.8
      const over = cap.overhang || 0.15
      ring(top.w + over * 2, top.d + over * 2, roofY + h / 2, h, 0.34, capColor)
      ring(top.w + over * 2 + 0.12, top.d + over * 2 + 0.12, roofY + h + 0.045, 0.09, 0.47, dark)
      break
    }
    case 'mech-box': {
      const h = cap.height || 5
      const inset = cap.inset || 0.3
      b.box({
        x: lot.x, y: roofY + h / 2, z: lot.z,
        w: top.w * (1 - inset), h, d: top.d * (1 - inset),
        ry: lot.ry, color: '#c8cdd2', rect, faces: SIDES_TOP,
      })
      // Small antenna / pipe accents.
      const p = lotPoint(lot, top.w * 0.12, top.d * 0.08)
      b.box({
        x: p.x, y: roofY + h + 1.2, z: p.z,
        w: 0.18, h: 2.4, d: 0.18, ry: lot.ry,
        color: '#888', rect, faces: SIDES_TOP,
      })
      break
    }
    case 'crown': {
      const steps = 3
      let cw = top.w
      let cd = top.d
      let cy = roofY
      for (let i = 0; i < steps; i++) {
        const h = (cap.height || 6) / steps
        b.box({
          x: lot.x, y: cy + h / 2, z: lot.z, w: cw, h, d: cd,
          ry: lot.ry, color: i === steps - 1 ? dark : capColor, rect, faces: SIDES_TOP,
        })
        cy += h
        cw *= 1 - (cap.inset || 0.4) / steps
        cd *= 1 - (cap.inset || 0.4) / steps
      }
      break
    }
    case 'sawtooth': {
      const teeth = cap.teeth || 5
      const tw = top.w / teeth
      for (let i = 0; i < teeth; i++) {
        const ox = -top.w / 2 + tw * (i + 0.5)
        const px = lot.x + ox * Math.cos(lot.ry)
        const pz = lot.z + ox * Math.sin(lot.ry)
        b.wedge({
          x: px, y: roofY + (cap.height || 2.4) / 2, z: pz,
          w: tw * 0.94, h: cap.height || 2.4, d: top.d * 0.9,
          ry: lot.ry, color: capColor, rect,
        })
      }
      break
    }
    case 'gable':
      b.wedge({
        x: lot.x, y: roofY + (cap.height || 1.8) / 2, z: lot.z,
        w: top.w, h: cap.height || 1.8, d: top.d,
        ry: lot.ry, color: capColor, rect,
      })
      break
    case 'open-deck':
      b.box({
        x: lot.x, y: roofY + (cap.height || 1) / 2, z: lot.z,
        w: top.w * 0.98, h: cap.height || 1, d: top.d * 0.98,
        ry: lot.ry, color: '#a8a49c', rect, faces: SIDES_TOP,
      })
      break
    default:
      break
  }
}

// Henry Street and the other raised stoops need an entrance at landing
// height. A stone hood and two narrow jambs sit proud of the painted panel.
function addEntry(b, lot, atlas, threshold, trim) {
  const rect = atlas.uv('white'), ry = lot.ry
  const at = (x, y, z) => ({ ...lotPoint(lot, x, lot.d / 2 + z), ry, y: y + threshold })
  const paint = makeRng('entry:' + lot.id).pick(['#21423e', '#263448', '#633f38'])
  const panel = (x, y, z, w, h, color, tile = rect) => b.billboard({ ...at(x, y, z), w, h, color, rect: tile })
  panel(0, 1.29, .12, 1.52, 2.58, paint)
  panel(0, 2.32, .13, 1.32, .36, '#b8c7cd', atlas.uv('window-reflection'))
  for (const side of [-1, 1]) {
    b.box({ ...at(side * .86, 1.29, .215), w: .24, h: 2.58, d: .24, rect,
      color: trim, faces: ['south', 'east', 'west'] })
    for (const height of [.58, 1.55]) {
      panel(.33 * side, height, .13, .57, .86, '#1a2630')
      panel(.33 * side, height, .14, .505, .79, paint)
    }
    panel(.071 * side, 1.02, .15, .045, .27, '#d9ad6e')
  }
  b.box({ ...at(0, 2.69, .26), w: 2.18, h: .22, d: .35, rect,
    color: trim, faces: ['up', 'south', 'east', 'west', 'down'] })
}

function addStoop(b, lot, stoop, atlas) {
  const sd = stoop.depth
  const sw = stoop.width
  const steps = stoop.steps
  const top = 1.1
  for (let i = 0; i < steps; i++) {
    const t = i / steps
    const h = top * (1 - t)
    const off = sd * (t + 0.5 / steps)
    const p = lotPoint(lot, 0, lot.d / 2 + off)
    b.box({
      x: p.x, y: h / 2, z: p.z,
      w: sw, h, d: sd / steps, ry: lot.ry,
      color: '#816958', topColor: '#ac9781', rect: atlas.uv('white'), faces: ['up', 'south', 'east', 'west'],
    })
  }
  // Keep the original lot rotation. The tallest tread abuts the facade (-Z).
  const center = lotPoint(lot, 0, lot.d / 2 + sd / 2)
  return { type: 'ramp', tag: 'stoop', ...center, w: sw, d: sd, ry: lot.ry, h: top, baseHeight: 0, steps }
}

function addFireEscape(b, atlas, lot, floors, fh, overhangs) {
  const rect = atlas.uv('white')
  const color = '#39434a'
  const front = lot.d / 2 + 0.9
  const levels = Math.min(floors - 1, 4)
  const piece = (lx, y, lz, w, h, d) => {
    const p = lotPoint(lot, lx, lz)
    b.box({ x: p.x, y, z: p.z, w, h, d, ry: lot.ry, color, rect, faces: SIDES_TOP })
  }
  for (let floor = 1; floor <= levels; floor++) {
    const y = floor * fh + 0.1
    overhangs.push({ type: 'box', tag: 'fire-escape', ...lotPoint(lot, 0, front), y: y - .06,
      hx: 2.1, hz: .7, ry: lot.ry, height: 1.06 })
    piece(0, y, front, 4.2, 0.12, 1.4)
    piece(0, y + 0.95, front + 0.62, 4.2, 0.1, 0.1)
    for (const x of [-2, 0, 2]) piece(x, y + 0.5, front + 0.62, 0.08, 0.9, 0.08)
    if (floor < levels) {
      for (const x of [0.95, 1.65]) piece(x, y + fh / 2, front + 0.1, 0.08, fh, 0.08)
      for (let rung = 1; rung < 5; rung++) piece(1.3, y + rung * fh / 5, front + 0.1, 0.8, 0.08, 0.08)
    }
  }
}

function addStorefront(b, set, atlas, lot, ctx) {
  const { fh, faceZ, ground, rng, shopCount, frameColor } = ctx
  const white = atlas.uv('white')
  const shop = rng.chance(ground.signChance ?? .8) ? rng.int(0, shopCount - 1) : null
  const trim = makeRng('shop:' + lot.id).pick(['#314539', '#633d39', '#32424b', '#433833'])
  const bays = Math.max(2, Math.min(4, Math.round(lot.w / 5)))
  const bayW = lot.w / bays
  const half = lot.w / 2, wing = faceZ - lot.d / 2
  const head = fh * .68 - .1, depth = .94
  const at = (x, y, v) => ({ ...lotPoint(lot, x, faceZ + v), y, ry: lot.ry })
  const strip = (x, y, v, w, h, color, rect = white) =>
    b.billboard({ ...at(x, y, v), w, h, color, rect })
  const recess = (x, y, w, h, color, faces) =>
    b.box({ ...at(x, y, -depth / 2), w, h, d: depth, color, rect: white, faces })

  // A deep shadow box between full-height piers. Keep the outer bays and
  // the 55 cm plant shelf aligned with the flower boxes in street-details.
  recess(0, (head + fh) / 2, lot.w + 2 * wing, fh - head, trim, ['south', 'down', 'up'])
  strip(0, head + .06, .023, lot.w, .115, frameColor)
  for (let i = 0; i <= bays; i++) {
    const x = -half + i * bayW
    // The two outside piers meet the shell exactly, without a duplicate end face.
    const start = i === 0 ? x - wing : x - .17
    const end = i === bays ? x + wing : x + .17
    const faces = i === 0 ? ['south', 'east'] : i === bays ? ['south', 'west'] : ['south', 'east', 'west']
    recess((start + end) / 2, head / 2, end - start, head, trim, faces)
  }
  for (let i = 0; i < bays; i++) {
    const left = -half + i * bayW
    const entry = i === Math.floor(bays / 2) ? 1.48 : 0
    const span = bayW - .34 - entry, center = left + (bayW + entry) / 2
    strip(left + bayW / 2, head / 2, -depth, bayW, head, '#b0bdba', atlas.uv('window-reflection'))
    recess(center, .275, span, .55, '#564733', ['south', 'up'])
    b.box({ ...at(center, .51, .12), w: span, h: .08, d: .24, color: frameColor,
      rect: white, faces: ['south', 'up', 'east', 'west', 'down'] })
    // The transom, displays and divider each occupy a different depth.
    const cord = head - .53
    strip(center, cord, -.2, span, .082, trim)
    strip(center, (head + .55) / 2, -.19, .081, head - .55, trim)
    if (i % 2 === 0) {
      strip(center - span * .24, 1.48, -.57, .67, .93, '#e5d2ae', atlas.uv(shop === 3 || shop === 4 ? 'cafe-menu' : 'music-flyer'))
    } else {
      b.box({ ...at(center, 1.12, -.73), w: span, h: .1, d: .42, color: '#be9667',
        rect: white, faces: ['south', 'up', 'down'] })
      for (let j = -1; j <= 1; j++) {
        const h = j === 0 ? .56 : .38
        b.box({ ...at(center + j * .41, 1.17 + h / 2, -.77), w: .31, h, d: .3,
          color: ['#8d6442', '#c29f6b', '#697b61'][j + 1], rect: white, faces: ['south', 'up', 'east', 'west'] })
      }
    }
    if (entry) {
      const door = left + .17 + entry / 2
      recess(door, .115, entry, .23, frameColor, ['south', 'up'])
      recess(door + entry / 2 - .065, head / 2, .13, head, trim, ['south', 'east', 'west'])
      strip(door, (head + .23) / 2, -.49, entry, head - .23, trim)
      strip(door - .065, 1.5, -.48, 1.15, 1.83, '#c8bfb3', atlas.uv('window-reflection'))
      strip(door + .45, 1.35, -.46, .046, .42, '#ebc16c')
    }
  }

  if (shop !== null) {
    // The old sign sat behind the projecting plinth on every retail lot.
    set.emissive.billboard({
      ...at(0, fh * .87, .033), w: Math.min(lot.w * .72, 10), h: 1.08,
      color: '#ffffff', rect: atlas.uv('shop-' + shop), emissive: true,
    })
  }
  if (rng.chance(ground.awningChance ?? 0.5)) {
    const aw = lot.w * 0.78
    const p = lotPoint(lot, 0, lot.d / 2 + 0.56)
    b.box({
      x: p.x, y: fh * 0.68, z: p.z,
      w: aw, h: 0.14, d: 1.15, ry: lot.ry,
      color: rng.pick(['#8a3a3a', '#2e5a6e', '#3a5a3a', '#6e5a2e', '#c45a2e']),
      rect: atlas.uv('awning-stripe'), faces: SIDES_ALL,
    })
    ctx.overhangs.push({ type: 'box', tag: 'awning', ...p, y: fh * .68 - .36,
      hx: aw / 2, hz: .575, ry: lot.ry, height: .43 })
    const valance = lotPoint(lot, 0, lot.d / 2 + 1.06)
    b.box({ x: valance.x, y: fh * 0.68 - 0.18, z: valance.z,
      w: aw, h: 0.36, d: 0.12, ry: lot.ry, color: '#d2d1c9',
      rect: atlas.uv('awning-stripe'), faces: SIDES_ALL })
  }
}

function addRollDoors(b, lot, ground, atlas, rng) {
  const count = ground.count || 3
  const white = atlas.uv('white')
  for (let i = 0; i < count; i++) {
    const lx = (-0.5 + (i + 0.5) / count) * lot.w * 0.85
    const p = lotPoint(lot, lx, lot.d / 2 + 0.05)
    b.box({
      x: p.x, y: 2.2, z: p.z,
      w: Math.min(4.5, lot.w / count * 0.7), h: 4.2, d: 0.18,
      ry: lot.ry, color: '#3a4048', rect: white, faces: SIDES,
    })
  }
}

function addLitWindows(set, atlas, lot, ctx) {
  const { floors, fh, bays, totalH, litChance, rng, shells } = ctx
  const litRect = atlas.uv('litwindow')
  // Always build the same night set. The earlier presets are prefixes of
  // that set, so changing the hour cannot reshuffle windows or roof props.
  const count = chance => Math.min(8, Math.round(floors * bays * chance * 0.35))
  const day = count(litChance.haze), dusk = count(litChance.dusk), maxLit = count(litChance.night)
  const timing = makeRng('windows:' + lot.district + ':' + lot.id)
  const main = shells[0]
  for (let i = 0; i < maxLit; i++) {
    const f = rng.int(0, Math.max(0, floors - 1))
    const bay = rng.int(0, Math.max(0, bays - 1))
    const side = rng.chance(0.5) ? 1 : -1
    const along = (-0.5 + (bay + 0.5) / bays) * (main?.w || lot.w)
    const wy = f * fh + fh * 0.55
    if (wy > totalH - 0.5) continue
    // Prefer upper floors for night glow (base often retail).
    if (wy < (shells[0]?.role === 'base' ? shells[0].h : 0) + 0.5 && rng.chance(0.5)) continue
    const shell = shells.find((s) => wy >= s.y - s.h / 2 && wy <= s.y + s.h / 2) || main
    const paneAlong = along * (shell.w / (main?.w || lot.w))
    const p = lotPoint(lot, paneAlong, side * (shell.d / 2 + 0.091))
    const color = rng.pick(['#ffe9b8', '#ffd98a', '#d8e4ff', '#ffcf9a', '#fff0c8'])
    const lightAt = i < day ? 0 : i < dusk ? timing.range(.04, .36) : timing.range(.52, .86)
    // A lit room behind an entrance should never float in front of its sign.
    if (side === 1 && shell.role === 'base' && (ctx.retail || (ctx.raisedEntry && Math.abs(along) < 1.6))) continue
    set.emissive.billboard({
      x: p.x, y: wy, z: p.z,
      w: 1.05, h: 0.9,
      ry: lot.ry + (side < 0 ? Math.PI : 0),
      color, rect: litRect, emissive: true, lightAt,
    })
  }
}

/** Builds every lot in a district. Returns colliders + queued roof props. */
export function buildDistrictBuildings(set, atlas, lots, cfg, opts) {
  const colliders = []
  const roofProps = []
  for (const lot of lots) {
    const out = buildBuilding(set, atlas, lot, cfg, opts)
    colliders.push(out.collider)
    if (out.stoop) colliders.push(out.stoop)
    for (const p of out.roofProps) roofProps.push(p)
  }
  return { colliders, roofProps }
}
