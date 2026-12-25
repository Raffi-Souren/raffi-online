/**
 * RAFFI WORLD — fog-depth cull for OPAQUE city chunks only.
 *
 * Chunks whose entire bounding sphere sits beyond fog.far in camera-space
 * depth cannot contribute visible colour, so we skip the draw. Opaque emission
 * shares these bounds; alpha, actors, water and no-fog interiors are untouched.
 */

import { Box3 } from 'three'
import { gfx, sunDirection } from './render.js'
import { state } from './state.js'
import { feelState } from '../game/feel.js'
import { CSM_FAR, GROUND, behindWall, cityFrustum, shadowCanReach, shadowEnvelope, staticChunkBox } from './city-visibility-core.js'

const walls = []
const distant = []
const sweptBox = new Box3()

/**
 * @param {import('three').Camera} camera
 * @param {import('three').Object3D} root  city root (or whole scene)
 */
export function updateOpaqueFogCull(camera, root) {
  if (!root || !camera) return
  const fog = gfx.scene?.fog
  if (!fog || fog.far == null) {
    root.traverse((obj) => {
      if (obj.userData?.opaqueChunk) obj.visible = true
    })
    return
  }

  // Cap the cull horizon so haze/night long fogFar cannot re-pull the whole
  // city into the free-camera budget. Geometry past this is fully fogged.
  const far = Math.min(fog.far, 520)
  // High / Ultra only. Keep the original distance test during any vertex
  // deformation, for close-ups with an unusual clip plane and in interiors.
  const occlude = gfx.quality?.csm && !state.interior && !feelState.wobbles.length &&
    camera.isPerspectiveCamera && camera.near <= 0.25 && !camera.parent
  // The lowest exterior surface is at −4 m. Keep 20 m below that and
  // widen for any deeper city chunks without scanning their vertices.
  let floor = -24
  walls.length = distant.length = 0
  // Camera forward in world (Three: -Z).
  const e = camera.matrixWorld.elements
  const fx = -e[8]
  const fy = -e[9]
  const fz = -e[10]
  const cx = camera.position.x
  const cy = camera.position.y
  const cz = camera.position.z

  root.traverse((obj) => {
    if (!obj.userData?.opaqueChunk || !obj.geometry) return
    const sphere = obj.geometry.boundingSphere
    if (!sphere) {
      obj.visible = true
      return
    }
    // World-space sphere centre (district groups are at identity).
    const sx = sphere.center.x
    const sy = sphere.center.y
    const sz = sphere.center.z
    const dx = sx - cx
    const dy = sy - cy
    const dz = sz - cz
    // Signed depth along look + radial distance (behind-camera chunks stay
    // frustum-culled by Three; this only drops fully fogged far mass).
    const depth = dx * fx + dy * fy + dz * fz
    const radial = Math.hypot(dx, dy, dz)
    const r = sphere.radius
    const detailVisible = !obj.userData.opaqueDetail || radial - r < (obj.visible ? 120 : 110)
    obj.visible = detailVisible && (depth - r < far - 8) && (radial - r < far + 12)
    if (!occlude || !obj.visible || obj.userData.opaqueDetail) return
    const box = staticChunkBox(obj)
    if (!box) return
    floor = Math.min(floor, box.min.y - 20)
    if (box.distanceToPoint(camera.position) > 36) {
      distant.push(obj)
      return
    }
    const material = obj.material
    if (!obj.userData.walls || !camera.layers.test(obj.layers) || material !== gfx.materials.opaque ||
        !material.visible || material.transparent || material.alphaTest || material.wireframe) return
    for (let group = obj.parent; group; group = group.parent) if (!group.visible) return
    for (const wall of obj.userData.walls) {
      const front = (camera.position[wall.axis] - wall.plane) * wall.sign
      if (front > 2 && front < 36) walls.push(wall)
    }
  })

  if (!walls.length) return
  const view = cityFrustum(camera)
  for (const obj of distant) {
    if (!view.intersectsSphere(obj.geometry.boundingSphere)) continue
    const box = obj.geometry.boundingBox
    // Keep off-screen casters unless the *entire* shadow is behind the
    // same wall as its source. Include the last cascade's fade.
    const casts = obj.material !== gfx.materials.emissive &&
      shadowCanReach(box, view.planes, sunDirection, 0, CSM_FAR * 1.125, GROUND)
    const bounds = casts ? shadowEnvelope(box, sunDirection, floor, sweptBox) : box
    if (!bounds) continue
    for (const wall of walls) {
      if (behindWall(camera.position, bounds, wall)) { obj.visible = false; break }
    }
  }
}
