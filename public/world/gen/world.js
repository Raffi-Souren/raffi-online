/**
 * RAFFI WORLD — scene assembly.
 *
 * Compiles the /data files into a scene graph and a collision world. One
 * builder set per district keeps the merged geometry small enough to cull, and
 * gives the streaming system something to unload later.
 */

import * as THREE from 'three'
import { makeRng } from '../engine/state.js'
import { makeBuilderSet, meshesFrom } from './builder.js'
import { buildRoadGraph, buildRoadGeometry, emitSurfaceTiles, emitPavement } from './roads.js'
import { layoutLots, findOpenSpots } from './blocks.js'
import { buildDistrictBuildings } from './buildings.js'
import { emitProp, placeStreetFurniture, placeRoofProps } from './props.js'
import { buildBrownstoneRow, buildBrooklynBlock, buildMusicVenue } from './brooklyn.js'
import { buildPromenadeBridge } from './promenade-bridge.js'
import { buildLanding } from './landing.js'
import { buildShopRow } from './odettes.js'
import { buildLobbyRow } from './lobbies.js'
import { buildHarborYard } from './red-hook.js'
import { buildMatchDay } from './match-day.js'
import { buildDowntown } from './downtown.js'
import { buildShopHouse } from './shop-houses.js'
import { buildFulton, buildShopWindow } from './fulton.js'
import { buildShoreline, buildWaterfront, promenadeInlet } from './shoreline.js'
import { buildLookout } from './lookout.js'
import { buildFoliage } from './foliage.js'
import { RESIDENTIAL_LOTS, buildResidentialLot } from './residential.js'

/** Big flat water plane plus the harbour cut-ins. */
function buildWater(scene, world, materials) {
  const b = world.bounds
  const pad = 900
  const geo = new THREE.PlaneGeometry(
    b.maxX - b.minX + pad * 2,
    b.maxZ - b.minZ + pad * 2
  )
  geo.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(geo, materials.water)
  mesh.position.set((b.minX + b.maxX) / 2, world.seaLevel, (b.minZ + b.maxZ) / 2)
  mesh.name = 'water'
  mesh.matrixAutoUpdate = false
  mesh.updateMatrix()
  scene.add(mesh)
  return mesh
}

/** Fill the walkable land between district pads without painting over harbor water. */
export function landBasePatches(world, inlet = promenadeInlet(world)) {
  let patches = [{ ...world.bounds }]
  const cuts = [...(world.harbor || [])]
  if (inlet) cuts.push(inlet)
  for (const cut of cuts) {
    patches = patches.flatMap((p) => {
      const x0 = Math.max(p.minX, cut.minX), x1 = Math.min(p.maxX, cut.maxX)
      const z0 = Math.max(p.minZ, cut.minZ), z1 = Math.min(p.maxZ, cut.maxZ)
      if (x0 >= x1 || z0 >= z1) return [p]
      return [
        { ...p, maxX: x0 }, { ...p, minX: x1 },
        { minX: x0, maxX: x1, minZ: p.minZ, maxZ: z0 },
        { minX: x0, maxX: x1, minZ: z1, maxZ: p.maxZ },
      ].filter((r) => r.maxX > r.minX && r.maxZ > r.minZ)
    })
  }
  return patches
}

/** Unreachable painted backdrop. Always stays a card. */
function buildFogCards(set, atlas, world) {
  for (const card of world.fogCards || []) {
    const rng = makeRng('card:' + card.id + ':' + card.seed)
    // ~half the silhouettes — backdrop should haze, not compete with city tris.
    const count = Math.max(8, Math.floor(card.width / 48))
    const facingZ = card.facing === 'south' || card.facing === 'north'
    for (let i = 0; i < count; i++) {
      const t = i / count
      const along = (t - 0.5) * card.width
      const h = card.silhouette === 'cranes'
        ? card.height * rng.range(0.4, 0.8)
        : card.height * rng.range(0.28, 1.0)
      const w = rng.range(18, 36)
      const x = facingZ ? card.at.x + along : card.at.x
      const z = facingZ ? card.at.z : card.at.z + along
      // Keep the painted skyline rooted in the water below street level.
      set.opaque.box({
        x, y: (h + world.seaLevel) / 2, z, w: facingZ ? w : 8,
        h: h - world.seaLevel, d: facingZ ? 8 : w,
        color: '#2a3348', rect: atlas.uv('white'),
        faces: facingZ ? ['south', 'north', 'up'] : ['east', 'west', 'up'],
      })
    }
  }
}

/**
 * What the streets themselves are made of: rows of houses with an address in
 * them, shops with a building of their own, and the three neighborhoods laid out
 * by hand. They are street rather than landmark, so each answers to a triangle
 * cap of its own (tools/lobbies, grounds and downtown.test.mjs).
 */
const STREETS = {
  'lobby-row': (set, atlas, props, world, row) => buildLobbyRow(set, atlas, props, row),
  'harbor-yard': (set, atlas, props) => buildHarborYard(set, atlas, props),
  'match-day': (set, atlas, props) => buildMatchDay(set, atlas, props),
  'downtown-streets': (set, atlas) => buildDowntown(set, atlas),
  'shop-houses': (set, atlas, props, world, { fronts }) => (world.storefronts || []).filter(({ id }) => fronts.includes(id)).flatMap(front => buildShopHouse(set, atlas, front)),
}
export function buildStreets(set, atlas, propsData, world, districtId) {
  return (world.landmarks || []).filter(({ type, district }) => district === districtId && STREETS[type]).flatMap(row => STREETS[row.type](set, atlas, propsData, world, row))
}

/** The named hero structures the block grammar is told to build around. */
export function buildLandmarks(set, atlas, propsData, world, districtId) {
  const colliders = []
  const white = atlas.uv('white')
  const groundProp = (type, x, z, ry, rng) => {
    const collider = emitProp(set, atlas, propsData, type, x, 0, z, ry, rng)
    if (collider) colliders.push(collider)
  }

  for (const lm of world.landmarks || []) {
    if (lm.district !== districtId) continue
    const rng = makeRng('landmark:' + lm.id)

    switch (lm.type) {
      case 'stadium': {
        // Ring of raked seating with floodlight pylons; interior pitch is a
        // separate interior scene.
        const seg = 22
        const rOuter = lm.radius
        const rInner = lm.radius * 0.62
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * Math.PI * 2
          const a1 = ((i + 1) / seg) * Math.PI * 2
          const mid = (a0 + a1) / 2
          const w = ((rOuter - rInner) * 1.0)
          const len = (2 * Math.PI * ((rOuter + rInner) / 2)) / seg + 1.5
          const cx = lm.at.x + Math.cos(mid) * ((rOuter + rInner) / 2)
          const cz = lm.at.z + Math.sin(mid) * ((rOuter + rInner) / 2)
          set.opaque.box({
            x: cx, y: 11, z: cz, w, h: 22, d: len, ry: mid,
            color: '#8e8b82', rect: white, faces: ['east', 'west', 'south', 'north', 'up'],
          })
          set.opaque.box({
            x: cx, y: 23.6, z: cz, w: w * 0.9, h: 3.2, d: len, ry: mid,
            color: '#6e6a62', rect: white, faces: ['east', 'west', 'south', 'north', 'up'],
          })
          colliders.push({ type: 'box', x: cx, z: cz, hx: w / 2, hz: len / 2, ry: mid, height: 25.2, tag: 'stadium' })
        }
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.4
          groundProp('floodlight-pylon',
            lm.at.x + Math.cos(a) * (rOuter + 8), lm.at.z + Math.sin(a) * (rOuter + 8), a + Math.PI, rng)
        }
        break
      }

      case 'tower-hero': {
        // The tallest thing in Port Vantage; visible from every district and
        // the main navigation landmark alongside the stadium floodlights.
        const h = lm.height
        const w = 42
        const shells = 4
        let cw = w
        let cy = 0
        for (let i = 0; i < shells; i++) {
          const sh = h / shells
          set.opaque.box({
            x: lm.at.x, y: cy + sh / 2, z: lm.at.z, w: cw, h: sh, d: cw,
            color: '#ffffff', rect: atlas.uv('wall/glass-blue'), su: 1, sv: 1,
            faces: ['east', 'west', 'south', 'north'],
          })
          cy += sh
          cw *= 0.86
        }
        set.opaque.plane({ x: lm.at.x, y: h, z: lm.at.z, w: cw, d: cw, color: '#5a5e62', rect: white })
        emitProp(set, atlas, propsData, 'mast', lm.at.x, h, lm.at.z, 0, rng)
        set.emissive.billboard({
          x: lm.at.x, y: h * 0.55, z: lm.at.z + w / 2 + 0.2, w: 22, h: 5,
          color: '#ffffff', rect: atlas.uv('sign-lobby'), emissive: true,
        })
        colliders.push({ type: 'box', x: lm.at.x, z: lm.at.z, hx: w / 2, hz: w / 2, height: h, tag: 'tower' })
        break
      }

      case 'lobby': {
        const w = 76
        const d = 44
        const h = 14
        const panel = 24
        const thickness = 1.4
        // Both doors lead through to the plaza. Match the glass on both
        // sides to the volumes used by the walker and the camera.
        function glass(x, z, width, depth, shop = null) {
          const wall = { type: 'box', x, z, hx: width / 2, hz: depth / 2, height: h, tag: 'lobby' }
          set.opaque.box({
            x, y: h / 2, z, w: width, h, d: depth,
            color: '#ffffff', rect: atlas.uv('wall/glass-smoke'),
            faces: shop ? ['east', 'west', 'south'] : ['east', 'west', 'south', 'north'],
          })
          if (shop) buildShopWindow(set, atlas, wall, shop)
          colliders.push(wall)
        }
        for (const side of [-1, 1]) {
          const x = lm.at.x + side * (w - panel) / 2
          glass(lm.at.x + side * (w - thickness) / 2, lm.at.z, thickness, d - thickness)
          const shop = side < 0 ? 'coffee' : 'press'
          glass(x, lm.at.z - d / 2, panel, thickness, lm.fulton && shop)
          glass(x, lm.at.z + d / 2, panel, thickness)
          // Leave the central passage open to the overhead views.
          set.opaque.plane({ x, y: h, z: lm.at.z, w: panel, d: d + thickness, color: '#6e7276', rect: white })
        }
        if (lm.fulton) colliders.push(...buildFulton(set, atlas, propsData, lm.fulton))
        break
      }

      case 'storefront':
      case 'club': {
        if (lm.frontage) {
          colliders.push(...buildMusicVenue(set, atlas, propsData, lm))
          break
        }
        const isClub = lm.type === 'club'
        const w = isClub ? 72 : 62
        const d = isClub ? 58 : 44
        set.opaque.box({
          x: lm.at.x, y: 6, z: lm.at.z, w, h: 12, d,
          color: '#ffffff', rect: atlas.uv(isClub ? 'wall/panel-black' : 'flat/brick-brown'),
          faces: ['east', 'west', 'south', 'north', 'up'],
        })
        set.emissive.billboard({
          x: lm.at.x, y: 9.5, z: lm.at.z - d / 2 - 0.2, w: w * 0.6, h: 4,
          ry: Math.PI,
          color: '#ffffff', rect: atlas.uv(isClub ? 'sign-club' : 'sign-records'), emissive: true,
        })
        const frontZ = lm.at.z - d / 2
        const overhangs = []
        const trim = isClub ? '#6f596b' : '#b5a081'
        set.opaque.box({
          x: lm.at.x, y: 12.1, z: lm.at.z, w: w + 0.8, h: 0.55, d: d + 0.8,
          color: trim, rect: white, faces: ['east', 'west', 'south', 'north', 'up'],
        })
        for (const side of [-1, 1]) {
          const x = lm.at.x + side * w * 0.26
          overhangs.push({ type: 'box', tag: 'awning', x, z: frontZ - 1.11, hx: w * .18, hz: 1.11, y: 5.95, height: 1.15 })
          set.opaque.billboard({
            x, y: 3.8, z: frontZ - 0.12, w: w * 0.34, h: 5.5, ry: Math.PI,
            color: isClub ? '#344453' : '#ffffff', rect: atlas.uv(isClub ? 'glasspane' : 'record-window'),
          })
          set.opaque.box({
            x, y: 6.7, z: frontZ - 0.9, w: w * 0.36, h: 0.28, d: 1.8,
            color: isClub ? '#685268' : '#35565d', rect: white,
          })
        }
        set.opaque.billboard({
          x: lm.at.x, y: 3.2, z: frontZ - 0.14, w: 4.4, h: 6, ry: Math.PI,
          color: '#202e3a', rect: white,
        })
        set.emissive.billboard({
          x: lm.at.x, y: 6.7, z: frontZ - 0.15, w: 4.4, h: 0.3, ry: Math.PI,
          color: isClub ? '#eda5b6' : '#e6be7b', rect: white, emissive: true,
        })
        colliders.push({ type: 'box', x: lm.at.x, z: lm.at.z, hx: w / 2, hz: d / 2, height: 12.4, tag: lm.type, overhangs })
        if (isClub) {
          groundProp('neon-pole', lm.at.x - w / 2 - 3, lm.at.z - d / 2 + 6, 0, rng)
          groundProp('neon-pole', lm.at.x + w / 2 + 3, lm.at.z - d / 2 + 6, 0, rng)
        } else {
          emitSurfaceTiles(set.opaque, { x: lm.at.x, y: 12.4, z: lm.at.z, w: w - 1, d: d - 1, color: '#ffffff', rect: atlas.uv('roof-tar') })
          emitPavement(set.opaque, colliders, { x: lm.at.x, y: 0.225, z: frontZ - 3.5, w, d: 7, color: '#a4a29a', rect: atlas.uv('sidewalk') })
          // Shop bays sit inside the existing facade collider. Only the two
          // planters and lamps below add solid ground props, away from the door.
          for (const offset of [-29, -4, 4, 29]) {
            set.opaque.box({ x: lm.at.x + offset, y: 3.5, z: frontZ + 0.18, w: 1, h: 7, d: 0.35, color: '#ae9879', rect: white })
          }
          for (const side of [-1, 1]) {
            const x = lm.at.x + side * w * 0.26
            const half = w * 0.18
            set.opaque.quad([
              { x: x - half, y: 7.1, z: frontZ - 0.03 },
              { x: x + half, y: 7.1, z: frontZ - 0.03 },
              { x: x + half, y: 6.45, z: frontZ - 2.2 },
              { x: x - half, y: 6.45, z: frontZ - 2.2 },
            ], '#ffffff', atlas.uv('awning-stripe'))
            set.opaque.billboard({ x, y: 6.2, z: frontZ - 2.21, w: half * 2, h: 0.5, ry: Math.PI, color: '#ffffff', rect: atlas.uv('awning-stripe') })
            set.emissive.billboard({ x, y: 6.1, z: frontZ - 0.16, w: half * 1.8, h: 0.13, ry: Math.PI, color: '#e1b879', rect: white, emissive: true })
            const treeX = lm.at.x + side * 27
            groundProp('planter-tree', treeX, frontZ - 4, 0, rng)
            set.opaque.sphere({ x: treeX, y: 4.7, z: frontZ - 4, r: 2.5, seg: 6, color: '#617753', rect: white })
            groundProp('streetlight-heritage', lm.at.x + side * 8, frontZ - 3, 0, rng)
            set.alpha.plane({ x: lm.at.x + side * 8, y: 0.24, z: frontZ - 4, w: 10, d: 9, color: '#ffffff', rect: atlas.uv('warm-pool'), emissive: true })
          }
          emitProp(set, atlas, propsData, 'water-tank', lm.at.x + 20, 12.4, lm.at.z + 12, 0, rng)
        }
        break
      }

      case 'shop-row':
        colliders.push(...buildShopRow(set, atlas, propsData, lm))
        break

      case 'brownstone-hero': {
        colliders.push(...buildBrownstoneRow(set, atlas, lm.row || {
          x: lm.at.x, z: lm.at.z, count: 4, depth: 22,
        }, 'apartment'))
        break
      }

      case 'brooklyn-block': {
        colliders.push(...buildBrooklynBlock(set, atlas, propsData, lm))
        break
      }

      case 'promenade': {
        const k = lm.keepout
        const w = k.maxX - k.minX
        const cx = (k.minX + k.maxX) / 2
        const cz = (k.minZ + k.maxZ) / 2
        set.opaque.plane({ x: cx, y: 0.3, z: cz, w, d: k.maxZ - k.minZ, color: '#8e8b82', rect: atlas.uv('sidewalk') })
        // Railing along the water edge.
        const posts = Math.floor(w / 4)
        for (let i = 0; i <= posts; i++) {
          const x = k.minX + (w * i) / posts
          // Pavement and the wider handrail close both ends of each post.
          set.opaque.box({ x, y: 0.85, z: k.minZ + 0.6, w: 0.16, h: 1.1, d: 0.16, color: '#3a3e42', rect: white, faces: ['north', 'east', 'south', 'west'] })
        }
        set.opaque.box({ x: cx, y: 1.35, z: k.minZ + 0.6, w: w + .2, h: 0.12, d: .2, color: '#3a3e42', rect: white })
        buildLanding(set, atlas, world, k.minZ + .6)
        buildShoreline(set.opaque, world)
        colliders.push({ type: 'box', x: cx, z: k.minZ + 0.4, hx: w / 2, hz: 0.6, tag: 'railing' })
        break
      }

      case 'suspension-bridge':
        buildPromenadeBridge(set.opaque, atlas, lm)
        break

      case 'gantry-cranes': {
        for (let i = 0; i < (lm.count || 3); i++) {
          const z = lm.keepout.minZ + ((lm.keepout.maxZ - lm.keepout.minZ) * (i + 0.5)) / (lm.count || 3)
          groundProp('crane-small', lm.at.x, z, -Math.PI / 2, rng)
        }
        break
      }

      case 'mobility-hub': {
        // The authored hub is a list of ordinary prop recipes. Adding or
        // rearranging a ride bay stays a data edit in world.json/props.json.
        for (const prop of lm.props || []) {
          const c = emitProp(
            set,
            atlas,
            propsData,
            prop.type,
            prop.at.x,
            prop.y || 0,
            prop.at.z,
            prop.yaw || 0,
            rng
          )
          if (c) colliders.push(c)
        }
        break
      }

      default:
        break
    }
  }

  return colliders
}

/** Builds one district into its own group. */
export function buildDistrict(district, ctx) {
  const { data, atlas, materials } = ctx
  const foliageStart = atlas.foliageSources?.length || 0
  const dcfg = data.blocks.districts[district.id]
  const set = makeBuilderSet(data.blocks.vertexLighting, atlas)
  const colliders = []

  // District pads must leave the same harbor openings as the land base.
  for (const b of landBasePatches({ bounds: district.bounds, harbor: data.world.harbor }, null)) {
    emitSurfaceTiles(set.opaque, {
      x: (b.minX + b.maxX) / 2,
      y: 0.005,
      z: (b.minZ + b.maxZ) / 2,
      w: b.maxX - b.minX,
      d: b.maxZ - b.minZ,
      color: dcfg.ground?.tint || '#ffffff',
      rect: atlas.uv(dcfg.ground?.tile || 'dirt'),
    }, 36)
  }

  colliders.push(...buildRoadGeometry(set, atlas, ctx.graph, data.world, district))

  const lots = layoutLots(district, data.blocks, ctx.graph, data.world)
  // A landmark can put its own building on a lot. The lot keeps its number, so nothing else moves.
  const authored = new Set((data.world.landmarks || []).flatMap(({ replaces }) => replaces || []))
  const residential = lots.filter(lot => RESIDENTIAL_LOTS[lot.id]).map(lot => buildResidentialLot(lot, atlas, materials, data.blocks.vertexLighting))
  const built = buildDistrictBuildings(set, atlas, lots.filter(lot => !RESIDENTIAL_LOTS[lot.id] && !authored.has(lot.id)), data.blocks, {
    grade: ctx.grade,
    shopCount: atlas.shopCount,
  })
  colliders.push(...built.colliders)
  colliders.push(...residential.map(building => building.collider))
  placeRoofProps(set, atlas, data.props, built.roofProps)

  colliders.push(...placeStreetFurniture(set, atlas, data.props, district, ctx.graph, data.blocks, data.world))
  colliders.push(...buildLandmarks(set, atlas, data.props, data.world, district.id))
  colliders.push(...buildStreets(set, atlas, data.props, data.world, district.id))

  // Reply All Repaint shops.
  const rngShop = makeRng('repaint:' + district.id)
  for (const shop of data.world.repaintShops || []) {
    if (shop.district !== district.id) continue
    paintBay(set.opaque, atlas.uv('white'), shop.at)
    const sign = emitProp(set, atlas, data.props, 'repaint-sign', shop.at.x, 0, shop.at.z + 8, shop.yaw, rngShop)
    if (sign) colliders.push(sign)
  }

  // A little scatter so open ground is not empty (capped for perf).
  const scatterN = district.id === 'yards' ? 24 : district.id === 'bowl' ? 12 : 8
  const scatter = findOpenSpots(district, lots, ctx.graph, data.world, scatterN, 'scatter')
  const rngScatter = makeRng('scatter:' + district.id)
  for (const spot of scatter) {
    const name = rngScatter.weighted(dcfg.propWeights)
    if (!data.props.props[name]) continue
    // Skip heavy multi-part props in scatter (containers still ok in yards).
    if (name === 'crane-small' || name === 'bus-shelter' || name === 'bleacher') continue
    const c = emitProp(set, atlas, data.props, name, spot.x, 0, spot.z, rngScatter.range(0, 6.28), rngScatter)
    if (c) colliders.push(c)
  }

  colliders.push(...buildWaterfront(set.opaque, atlas, data.world, district, ctx.graph))
  colliders.push(...buildLookout(set, atlas, data.world, district, ctx.graph, colliders))
  const group = meshesFrom(set, materials, 'district:' + district.id)
  group.userData.district = district.id
  const foliage = buildFoliage((atlas.foliageSources || []).slice(foliageStart), materials.foliage)
  group.add(foliage.group)
  for (const building of residential) group.add(building.group)
  return { group, colliders, lots, triangles: set.triangleCount + foliage.triangles + residential.reduce((sum, building) => sum + building.triangles, 0) }
}

/** Where they fix your car: corner brackets round the bay and a row of fresh paint. */
export function paintBay(b, rect, { x, z }) {
  const mark = (dx, dz, w, d, color) => b.plane({ x: x + dx, y: .06, z: z + dz, w, d, color, rect })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mark(sx * 4.9, sz * 6.4, 3, .28, '#ffe347')
    mark(sx * 6.26, sz * 5.1, .28, 2.32, '#ffe347')
  }
  for (const [i, color] of ['#d9483b', '#ffe347', '#3f8f6b', '#2f6fc4', '#e9e4d6'].entries()) mark((i - 2) * 1.5, 0, 1.15, 2.6, color)
}

/** Builds the whole world. Returns groups, colliders and stats. */
export function buildWorld(ctx) {
  const { data, atlas, materials, scene } = ctx
  const graph = buildRoadGraph(data.world)
  ctx.graph = graph

  buildWater(scene, data.world, materials)

  const root = new THREE.Group()
  root.name = 'city'
  scene.add(root)
  const landSet = makeBuilderSet(data.blocks.vertexLighting, atlas)
  const inlet = promenadeInlet(data.world)
  for (const p of landBasePatches(data.world, inlet)) {
    landSet.opaque.plane({
      x: (p.minX + p.maxX) / 2, y: -0.04, z: (p.minZ + p.maxZ) / 2,
      w: p.maxX - p.minX, d: p.maxZ - p.minZ, color: '#a8a59a', rect: atlas.uv('white'),
    })
  }
  root.add(meshesFrom(landSet, materials, 'land-base'))

  const collision = inlet ? [inlet.barrier] : []
  const districts = new Map()
  let triangles = 0

  for (const district of data.world.districts) {
    const out = buildDistrict(district, ctx)
    root.add(out.group)
    districts.set(district.id, out)
    collision.push(...out.colliders)
    triangles += out.triangles
  }

  // Backdrop last so it never fights the city for the depth buffer.
  const cardSet = makeBuilderSet(data.blocks.vertexLighting, atlas)
  buildFogCards(cardSet, atlas, data.world)
  const fogCards = meshesFrom(cardSet, materials, 'fogcards')
  root.add(fogCards)

  return { root, graph, districts, collision, triangles, fogCards }
}
