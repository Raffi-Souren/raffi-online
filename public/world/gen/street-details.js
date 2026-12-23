import * as THREE from 'three'
import { data, makeRng } from '../engine/state.js'
import { MeshBuilder } from './builder.js'
import { RESIDENTIAL_LOTS } from './residential.js'
import { streetUVs, streetTexture } from './street-details-atlas.js'
import { MAX_STREET_INDICES, selectStreetDetails } from './street-details-core.js'

// Use the existing front, stoop and fixture footprints. No new sidewalk
// obstructions, lots or physics bodies. All positions are in world metres.
function buildDetails(world) {
  const b = new MeshBuilder(data.blocks.vertexLighting, streetUVs)
  const displays = []
  function display(at, base, close) {
    const first = b.idx.length
    base()
    const length = b.idx.length - first
    close?.()
    if (b.idx.length > first) displays.push({ ...at, first, base: length, count: b.idx.length - first })
  }

  function frontage(origin, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const pos = (u, y, v) => ({ x: origin.x + u * c - v * s, y, z: origin.z + u * s + v * c })
    const card = (rect, x, y, z, w, h, turn = 0, color) =>
      b.billboard({ ...pos(x, y, z), ry: yaw + turn, w, h, rect, color })
    const box = (rect, x, y, z, w, h, d, topRect, color, topColor) =>
      b.box({ ...pos(x, y, z), ry: yaw, w, h, d, rect, color, topRect, topColor,
        faces: ['south', 'east', 'west', 'north', 'up'] })
    function planter(x, y, z, width, flowers) {
      const leaves = flowers ? 'flowers' : 'herbs'
      display(pos(x, y, z), () => {
        box('cedar', x, y + 0.12, z, width, 0.24, 0.31, 'leaf')
        card(leaves, x, y + 0.435, z, width * 1.18, 0.49)
      }, () => {
        for (const side of [-1, 1]) card('herbs', x + side * width * 0.32, y + 0.39, z, 0.46, 0.42, side * 1.12)
        if (flowers) card('ivy', x - width * 0.24, y + 0.07, z + 0.165, width * 0.55, 0.36)
      })
    }
    return { pos, card, box, planter }
  }

  // Same local +Z front, storey height and bay layout as brooklyn.js.
  function dressRow(row) {
    const yaw = row.yaw || 0, width = row.bayWidth || 6.8
    const count = row.count || 4
    const rowFrame = frontage(row, yaw)
    for (let i = 0; i < count; i++) {
      const house = i + (row.first || 0)
      const center = rowFrame.pos((i - (count - 1) / 2) * width, 0, (row.depth || 18) / 2)
      const { pos, card, box, planter } = frontage(center, yaw)
      if (!row.retail) {
        // First tread inside the handrails, then the garden-level rail behind it.
        for (const side of [-1, 1]) {
          const x = width * 0.29 + side * 0.61
          display(pos(x, 0.7, 2.2), () => {
            box('clay', x, 0.56, 2.2, 0.34, 0.36, 0.34, 'leaf')
            card(house % 2 ? 'flowers' : 'herbs', x, 0.95, 2.2, 0.56, 0.54)
          }, () => card('herbs', x, 0.92, 2.2, 0.48, 0.47, 1.56))
        }
        if (house % 3 !== 2) planter(-1.13, 1.585, 0.17, 1.26, house % 2 === 0)
        if (house % 3 !== 0) planter(-0.2, 1.145, 1.08, 1.19, true)
        if (house % 2 === 0) {
          display(pos(-2.6, 0.7, 0.25), () => {
            box('bin', -2.74, 0.66, 0.23, 0.48, 0.88, 0.45, 'white', '#5984ac', '#314859')
            box('bin', -2.2, 0.62, 0.23, 0.48, 0.8, 0.45, 'white', '#778869', '#3a4638')
          }, () => box('news', -2.19, 1.05, 0.24, 0.32, 0.06, 0.24))
        }
      } else {
        // Suspended from the sloping awning. Leave both the sign and the
        // open door clear, including the wider music venue entrances.
        if (house % 2 || row.identity) for (const side of [-1, 1]) {
          const x = side * (width / 2 - 0.51)
          display(pos(x, 2.6, 0.92), () => {
            card('basket', x, 2.62, 0.92, 0.62, 0.77)
            card('flowers', x, 2.61, 0.95, 0.68, 0.42)
          }, () => {
            b.cylinder({ ...pos(x, 2.335, 0.92), r: 0.155, rTop: 0.232, seg: 6, h: 0.21, rect: 'clay' })
            card('basket', x, 2.62, 0.92, 0.62, 0.77, Math.PI / 2)
            card('herbs', x, 2.58, 0.92, 0.65, 0.32, Math.PI / 2)
            card('ivy', x, 2.28, 1.115, 0.42, 0.37)
          })
        }
        // Only the deli gets a fruit stand. All crates hug the recessed bay.
        if (!row.identity && house % 5 === 0) {
          for (let j = 0; j < 3; j++) {
            const x = -2 + j * 0.72, h = j === 1 ? 0.7 : 0.48
            display(pos(x, h, 0.17), () => {
              box('cedar', x, 0.22 + h / 2, 0.17, 0.69, h, 0.34, j === 1 ? 'leaf' : 'fruit')
            }, () => card('news', x, 0.09 + h, 0.35, 0.18, 0.14))
          }
        }
        if (row.identity || house % 2 === 0) {
          const x = -width / 2 + 0.35
          display(pos(x, 1.56, 0.035), () => card(house % 4 ? 'paper' : 'poster', x, 1.56, 0.035, 0.49, 0.7))
        }
      }
      for (let floor = 1; floor < (row.floors || 4); floor++) {
        if ((house + floor) % 3 !== 1) continue
        const half = !row.retail && house % 4 === 1 ? 0.9 : 0.975
        const sill = 2.55 + floor * 3.05 - half + 0.015
        // Shift off the inner edge of the sill beside the fire escape.
        const x = width * (row.identity ? 0.35 : 0.27) + (row.retail && house % 2 ? 0.14 : 0)
        planter(x, sill, 0.17, 1.1, house % 3 !== 0)
      }
    }
  }

  const authored = new Set(data.world.landmarks.flatMap(({ replaces }) => replaces || []))
  for (const lm of data.world.landmarks) {
    for (const row of lm.row ? [lm.row] : lm.rows || lm.frontage?.rows || []) dressRow(row)
    if (lm.type !== 'promenade') continue
    const k = lm.keepout
    const { pos, card, planter } = frontage({ x: k.minX, z: k.minZ + 0.6 }, 0)
    const posts = Math.floor((k.maxX - k.minX) / 4)
    for (let i = 1; i < posts; i += 3) {
      const x = i * (k.maxX - k.minX) / posts
      if (i % 2) display(pos(x, 0.99, 0.11), () => card('ring', x, 0.99, 0.11, 0.86, 0.86))
      else planter(x, 1.41, 0, 1.56, i % 4 === 0)
    }
  }

  // Low planters sit on retail window bulkheads. Side walls carry paste-ups
  // and recycling bins, leaving the shop doors and loading bays untouched.
  function dressLot(lot) {
    if (RESIDENTIAL_LOTS[lot.id] || authored.has(lot.id)) return
    const arch = data.blocks.archetypes[lot.archetype]
    const retail = arch.ground?.type === 'retail'
    const home = lot.archetype === 'brownstone'
    const works = arch.ground?.type === 'roll-door'
    if (!retail && !home && !works) return
    const local = makeRng('stoop:' + lot.id)
    const frame = frontage(lot, lot.ry || 0)
    if (retail && local.chance(0.55)) {
      // Match the outer two bays in buildings.js addStorefront.
      const bays = Math.max(2, Math.min(4, Math.round(lot.w / 5)))
      for (const side of [-1, 1]) {
        frame.planter(side * lot.w * (0.5 - 0.5 / bays), 0.555, lot.d / 2 + 0.225, 1.55, local.chance(0.6))
      }
    }
    const face = lot.w / 2 + (arch.massing.baseOutset || 0)
    const side = local.chance(0.5) ? 1 : -1
    const { pos, card, box } = frontage(lot, (lot.ry || 0) + side * Math.PI / 2)
    const x = side * (lot.d / 2 - 1.6)
    if (home) {
      const ledge = arch.floorHeight * (arch.massing.baseHeightScale || 1.2)
      display(pos(x, ledge, face), () => {
        card('ivy', x, ledge - 1.25, face + 0.04, 2.12, 2.55)
        card('ivy', x - side * 0.84, ledge - 0.63, face + 0.065, 2.4, 1.3)
      })
    } else {
      display(pos(x, 1.65, face), () => {
        card('paper', x, 1.52, face + 0.025, 1.2, 1.42)
        card(local.pick(['poster', 'poster', 'news']), x + side * 0.65, 1.87, face + 0.04, 0.65, 0.93,
          0, local.pick(['#ffffff', '#97cdf7', '#ffb59b']))
      }, () => {
        if (works || local.chance(0.5)) {
          box('bin', x, 0.46, face + 0.135, 0.59, 1.0, 0.30, 'white', '#687d75', '#394541')
          box('news', x + 0.07, 0.98, face + 0.14, 0.28, 0.04, 0.22)
        }
      })
    }
  }

  for (const district of world.districts.values()) {
    for (const prop of district.colliders) {
      if (prop.tag !== 'street-tree' && prop.tag !== 'trash' && !prop.tag?.startsWith('streetlight-')) continue
      const rng = makeRng('curb:' + prop.x + ':' + prop.z)
      if (prop.tag === 'street-tree') {
        display({ x: prop.x, y: 0.4, z: prop.z }, () => {
          for (const side of [-1, 1]) b.billboard({ x: prop.x + 0.21 * side, y: 0.477, z: prop.z,
            ry: side * 0.93, w: 0.83, h: 0.43, rect: side > 0 ? 'flowers' : 'herbs' })
        })
      } else if (prop.tag === 'trash' && rng.chance(0.66)) {
        const { pos, box } = frontage(prop, rng.range(0, Math.PI))
        display(pos(0, 1.1, 0), () => box('news', 0.11, 1.086, 0.045, 0.31, 0.052, 0.25))
      } else if (prop.tag?.startsWith('streetlight-') && rng.chance(0.71)) {
        const { pos, card, box } = frontage(prop, rng.chance(0.5) ? 0 : Math.PI / 2)
        display(pos(0, 2.4, 0), () => {
          if (rng.chance(0.36)) {
            box('white', 0.56, 4.19, 0, 1.21, 0.052, 0.065, 'white', '#3e4248')
            card('pennant', 0.68, 3.44, 0, 0.89, 1.5)
          }
        }, () => {
          const r = data.props.props[prop.tag]?.parts.find(p => p.shape === 'cyl' && p.h > 1)?.r
          if (!r) return
          b.cylinder({ x: prop.x, y: 1.43, z: prop.z, h: 0.57, r: r + 0.021, seg: 8, caps: false, rect: 'paper' })
        })
      }
    }

    // Projected rear silhouettes inside the existing dark deck openings.
    // No vehicles or street-space parking slots enter the simulation.
    for (const lot of district.lots) {
      if (lot.archetype !== 'parking-structure') {
        dressLot(lot)
        continue
      }
      const rng = makeRng('garage:' + lot.id)
      const fh = data.blocks.archetypes[lot.archetype].floorHeight
      for (const side of [0, Math.PI]) {
        const { pos, card } = frontage(lot, (lot.ry || 0) + side)
        const z = lot.d / 2 + 0.115
        display(pos(0, fh * 0.5, z), () => {
          for (let x = 1.4 - lot.w * 0.45; x < lot.w * 0.45 - 1; x += 2.76) {
            if (rng.chance(0.62)) card('garage', x, fh * 0.5 - 0.08, z, 2.1, 1.54, 0,
              rng.pick(['#aab5c9', '#cb8576', '#f0ebdc', '#70849c']))
          }
        })
      }
    }
  }
  return { geometry: b.build(), displays }
}

export function createStreetDetails(world, scene) {
  let batch, mesh, source, indices
  const eye = new THREE.Vector3()
  let level = 0
  return {
    update(camera, { details = 0, interior }) {
      if (!details || interior) {
        if (mesh) mesh.visible = false
        level = 0
        return
      }
      if (!batch) {
        batch = buildDetails(world)
        if (!batch.geometry) return
        const geometry = batch.geometry
        source = geometry.index.array
        indices = new THREE.BufferAttribute(new source.constructor(MAX_STREET_INDICES), 1)
        indices.setUsage(THREE.DynamicDrawUsage)
        geometry.setIndex(indices)
        mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
          map: streetTexture(), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.94,
        }))
        mesh.name = 'street-details'
        mesh.matrixAutoUpdate = false
        scene.add(mesh)
      }
      if (!mesh || (level === details && eye.distanceToSquared(camera.position) < 1)) return
      level = details
      eye.copy(camera.position)
      const used = selectStreetDetails(batch.displays, eye, level, source, indices.array)
      mesh.visible = used > 0
      mesh.geometry.setDrawRange(0, used)
      indices.needsUpdate = true
    },
  }
}
