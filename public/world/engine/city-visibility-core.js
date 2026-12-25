/**
 * Shadow receivers live inside the camera frustum. Three tests a bounding
 * sphere against the light frustum, which is particularly loose for wide,
 * flat city chunks. Test their full box against both volumes. An off-camera
 * box can still cast a shadow anywhere along a ray away from the sun.
 */
import { Box3, Frustum, Matrix4, Vector3 } from 'three'

export const CSM_FAR = 230
/** The lowest surface outdoors, the feet of the bridge piers. No shadow lands below it. */
export const GROUND = -4
const SHADOW_PAD = 4

const projection = new Matrix4()
const view = new Matrix4()
const viewProjection = new Matrix4()
const frustum = new Frustum()
const identity = new Matrix4()

// The chunk builder bakes world coordinates. Never apply those assumptions
// to actors, moving props, a transformed district or a nonstandard projection.
export function staticChunkBox(object) {
  if (!object.userData?.opaqueChunk || !object.matrixWorld?.equals(identity)) return null
  return object.geometry?.boundingBox ?? null
}

export function cityFrustum(camera) {
  if (!projection.equals(camera.projectionMatrix) || !view.equals(camera.matrixWorldInverse)) {
    projection.copy(camera.projectionMatrix)
    view.copy(camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(projection, view))
  }
  return frustum
}

// The district builder emits one shop, railing or street fixture at a time.
// Keep those contiguous index runs together until their footprint exceeds
// 12 metres. Test the full bounds, including any large triangle crossing a
// boundary, so a corner in view keeps the whole run.
export function createChunkVisibility(geometry) {
  const { index, attributes: { position } } = geometry
  const source = index.array.slice()
  const point = new Vector3(), triangle = new Box3(), runs = []
  let start = 0, box = new Box3()
  function finish(end) {
    runs.push({ box: box.expandByScalar(.03), indices: source.subarray(start, end), visible: true })
    start = end
    box = new Box3()
  }
  for (let i = 0; i < source.length; i += 3) {
    triangle.makeEmpty()
    for (let k = i; k < i + 3; k++) triangle.expandByPoint(point.fromBufferAttribute(position, source[k]))
    if (i > start && (Math.max(box.max.x, triangle.max.x) - Math.min(box.min.x, triangle.min.x) > 12 ||
      Math.max(box.max.z, triangle.max.z) - Math.min(box.min.z, triangle.min.z) > 12)) finish(i)
    box.union(triangle)
  }
  finish(source.length)

  // No extra draws. Only upload a new index order when a section enters
  // or leaves the view. Both halves retain their original winding and
  // ordering. Raycasts and shadows still have every triangle.
  return view => {
    let count = 0, changed = false
    for (const run of runs) {
      const visible = view.intersectsBox(run.box)
      if (visible !== run.visible) changed = true
      run.visible = visible
      if (visible) count += run.indices.length
    }
    if (changed) {
      let front = 0, back = count
      for (const run of runs) {
        index.array.set(run.indices, run.visible ? front : back)
        if (run.visible) front += run.indices.length
        else back += run.indices.length
      }
      index.needsUpdate = true
    }
    return count
  }
}

/**
 * For each plane, bound when *any* point on the translated box can be on
 * the inner side. The intersection of those intervals must contain the
 * travel time of every real shadow. Four metres cover PCF and normal bias.
 * Given the lowest `ground`, a shadow also ends there: without it, a sun low
 * over the roofs seems to reach the picture from any distance.
 */
export function shadowCanReach(box, planes, sun, near = 0, far = Infinity, ground = -Infinity) {
  let enter = 0, exit = sun.y > 0.01 ? (box.max.y + SHADOW_PAD - ground) / sun.y : Infinity
  for (let i = 0; i < 6; i++) {
    const plane = planes[i], n = plane.normal
    // Three's last two planes are far and near. Use the near plane's
    // depth axis to restrict both ends to this cascade's receiver slice.
    const distance = i === 4 ? far - planes[5].constant : i === 5 ? plane.constant - near : plane.constant
    const reach = distance + SHADOW_PAD +
      n.x * (n.x > 0 ? box.max.x : box.min.x) +
      n.y * (n.y > 0 ? box.max.y : box.min.y) +
      n.z * (n.z > 0 ? box.max.z : box.min.z)
    const slope = n.dot(sun)
    if (slope > 0) exit = Math.min(exit, reach / slope)
    else if (slope < 0) enter = Math.max(enter, reach / slope)
    else if (reach < 0) return false
    if (exit < enter) return false
  }
  return true
}

export function cascadeBoxVisible(object, lightFrustum, camera, sun, start = 0, end = 1, maxFar = Infinity) {
  const box = staticChunkBox(object)
  if (!box || !camera.isPerspectiveCamera) return true
  if (!lightFrustum.intersectsBox(box)) return false
  const span = Math.min(camera.far, maxFar) - camera.near
  return shadowCanReach(box, cityFrustum(camera).planes, sun,
    span * (start - 0.125 * start * start) - camera.near,
    span * (end + 0.125 * end * end) - camera.near, GROUND)
}

// Return a conservative AABB for the caster and *all* its potential
// receivers down to the bottom of the exterior. If the sun is on the
// horizon, no finite downward sweep is safe. Never trim the caster itself.
export function shadowEnvelope(box, sun, floor, out) {
  if (!(sun.y > 0.05) || box.min.y - SHADOW_PAD < floor) return null
  out.copy(box).expandByScalar(SHADOW_PAD)
  const travel = (out.max.y - floor) / sun.y
  for (const axis of ['x', 'z']) {
    const offset = -sun[axis] * travel
    out.min[axis] += Math.min(offset, 0)
    out.max[axis] += Math.max(offset, 0)
  }
  out.min.y = floor
  return out
}

// Project the box onto the wall from the eye. The extremum on each edge
// occurs at either the closest or furthest face, depending on the sign of
// its offset from the eye. Leave a seam margin around all four edges.
export function behindWall(eye, box, wall) {
  const { axis, plane, sign } = wall
  const front = sign * (eye[axis] - plane)
  if (front <= 0) return false
  const near = sign * (eye[axis] - (sign > 0 ? box.max : box.min)[axis])
  if (near < front + 0.15) return false
  const far = sign * (eye[axis] - (sign > 0 ? box.min : box.max)[axis])
  const along = axis === 'x' ? 'z' : 'x'
  return covered(box.min[along], box.max[along], eye[along], wall.lo, wall.hi, front, near, far) &&
    covered(box.min.y, box.max.y, eye.y, 0, wall.top, front, near, far)
}

function covered(min, max, eye, lo, hi, front, near, far) {
  return (min - eye) * front > (lo + 0.15 - eye) * (min < eye ? near : far) &&
    (max - eye) * front < (hi - 0.15 - eye) * (max > eye ? near : far)
}
