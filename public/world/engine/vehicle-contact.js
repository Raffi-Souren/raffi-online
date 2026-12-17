import * as THREE from 'three'
import { cameraBoomFraction } from './camera-obstruction.js'

// A single driver footprint in the road material. It follows the rendered
// body even between sun-map refreshes, including on curbs and ramps.
const centre = new THREE.Vector4(0, 0, 0, 0)
const body = new THREE.Vector4()
const axles = new THREE.Vector2()
const contacts = new THREE.Vector4()
const cast = new THREE.Vector2()
const slope = new THREE.Vector4()
const forward = new THREE.Vector3()
const right = new THREE.Vector3()
const hub = new THREE.Vector3()
const upright = new THREE.Vector3(0, 1, 0)
const yaw = new THREE.Quaternion()
const uniforms = {
  uRideCentre: { value: centre }, uRideBody: { value: body },
  uRideAxles: { value: axles }, uRideCast: { value: cast }, uRideSlope: { value: slope },
  uRideContacts: { value: contacts },
}

const origin = new THREE.Vector3(), end = new THREE.Vector3(), beam = new THREE.Vector3()
const nearby = [], walls = []
const reach = 7

// A bumper can extend through a thin wall before the centre collider stops.
// Sweep from inside the car, then measure clearance from the actual lamp.
// The squared fade cancels the spotlight's near-field inverse-square spike.
function beamGain(light, world, nose, time) {
  beam.subVectors(light.target.position, light.position).normalize()
  origin.copy(light.position).addScaledVector(beam, -nose)
  end.copy(light.position).addScaledVector(beam, reach)
  const span = reach + nose
  world.query((origin.x + end.x) * .5, (origin.z + end.z) * .5, span * .5 + .3, nearby)
  walls.length = 0
  for (const c of nearby) {
    if (c.type === 'ramp') continue
    // A passing parking meter or post should never blink the whole beam.
    if ((c.type === 'circle' ? c.r : Math.max(c.hx, c.hz)) < .6) continue
    walls.push(c)
  }
  const distance = cameraBoomFraction(origin, end, walls, .24, true) * span - nose
  const safe = THREE.MathUtils.smoothstep(distance, 0, reach) ** 2
  // Dim immediately. Ease back up when the beam clears a building corner.
  const previous = light.userData
  const dt = time - previous.beamTime
  previous.beamTime = time
  previous.beamGain = dt >= 0 && dt < .5 && previous.beamGain < safe
    ? THREE.MathUtils.damp(previous.beamGain, safe, 14, dt) : safe
  return previous.beamGain
}

/** Compare with a tiny tolerance at exact multiples of the 60 Hz physics
 * step. Accumulated roundoff otherwise skips a whole frame unpredictably. */
export function shadowDue(time, previous, hz) {
  return time < previous || time - previous + 1e-8 >= 1 / hz
}

/** Use the same interpolated transform as the vehicle batch. Physics may
 * already be half a metre ahead of the visible nose at cruising speed. */
export function updateDriverLight(light, player, silhouette, mesh, sun, low, collision, time) {
  if (!silhouette) { centre.w = 0; light.userData.beamTime = undefined; return 0 }
  const position = mesh?.position || player
  const rotation = mesh?.quaternion || yaw.setFromAxisAngle(upright, player.yaw)
  forward.set(0, 0, 1).applyQuaternion(rotation)
  right.set(1, 0, 0).applyQuaternion(rotation)
  const width = mesh?.userData.width ?? silhouette.width
  const length = mesh?.userData.length ?? silhouette.length
  const nose = length * .5 + .14 // just clear of the bumper and lamp housing
  light.position.set(0, .85, nose)
  light.target.position.set(0, -.3, 30)
  const suspended = mesh?.userData.bodyMatrix
  if (suspended) {
    light.position.applyMatrix4(suspended)
    light.target.position.applyMatrix4(suspended)
  }
  light.position.applyQuaternion(rotation).add(position)
  light.target.position.applyQuaternion(rotation).add(position)

  // Invert the two projected chassis axes once. On steps the projected
  // wheelbase shortens and each corner has a different contact height.
  // A tire touches directly below its rotated hub, one radius down in
  // world space. Mirror settleChassis' compensation for that vertical drop.
  const radius = mesh?.userData.wheels?.[0]?.pivot.y ?? silhouette.wheelRadius ?? 0
  hub.set(0, radius, 0).applyQuaternion(rotation)
  centre.set(position.x + hub.x, position.y + (hub.y - radius), position.z + hub.z, 1)
  const det = Math.max(.1, right.x * forward.z - right.z * forward.x)
  // Travel is along chassis up. Evaluating the tilted plane at the new
  // contact XZ leaves a vertical residual of travel / dot(up, worldUp).
  if (mesh?.userData.suspension) contacts.fromArray(mesh.userData.suspension.travel).multiplyScalar(1 / det)
  else contacts.set(0, 0, 0, 0)
  body.set(forward.z / det, forward.x / det, width * .5, length * .5)
  slope.set(-right.z / det, right.x / det, right.y, forward.y)
  axles.set(silhouette.trackWidth * .5, silhouette.wheelbase * .5)
  // Performance has no directional shadow map. Project a short soft shade
  // away from the key light there, without doubling real cast shadows.
  const shade = low ? -.9 / Math.max(.45, sun.y) : 0
  cast.set(sun.x * shade, sun.z * shade)
  return collision ? beamGain(light, collision, nose, time) : 1
}

export function applyVehicleContact(shader) {
  Object.assign(shader.uniforms, uniforms)
  shader.fragmentShader = /* glsl */ `
    uniform vec4 uRideCentre, uRideBody, uRideSlope, uRideContacts;
    uniform vec2 uRideAxles, uRideCast;
    vec2 rideLocal(vec2 offset) {
      return vec2(dot(offset, uRideBody.xy * vec2(1.0, -1.0)), dot(offset, uRideSlope.xy));
    }
    float rideShade(vec3 delta) {
      vec2 local = rideLocal(delta.xz);
      float above = delta.y - dot(local, uRideSlope.zw);
      float height = abs(above);
      if (height >= 0.42) return 0.0;
      vec2 tire = (abs(local) - uRideAxles) * vec2(1.0, 0.73);
      vec2 pair = local.x > 0.0 ? uRideContacts.zw : uRideContacts.xy;
      float lift = abs(above - (local.y > 0.0 ? pair.y : pair.x));
      float contact = (1.0 - smoothstep(0.002, 0.09, dot(tire, tire)))
                    * (1.0 - smoothstep(0.035, 0.19, lift));
      vec2 gap = max(abs(local) - uRideBody.zw + vec2(0.33, 0.46), 0.0);
      float shade = 0.54 * (1.0 - smoothstep(0.0, 0.74, dot(gap, gap)));
      if (dot(uRideCast, uRideCast) > 0.0) {
        vec2 projected = rideLocal(delta.xz - uRideCast);
        gap = max(abs(projected) - uRideBody.zw + vec2(0.3, 0.36), 0.0);
        shade = max(shade, 0.36 * (1.0 - smoothstep(0.03, 1.0, dot(gap, gap))));
      }
      return shade * (1.0 - smoothstep(0.18, 0.42, height)) + 0.34 * contact;
    }
  ` + shader.fragmentShader
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
    if (uRideCentre.w > 0.0 && vSurfaceUp > 0.75) {
      vec3 delta = vSurfaceWorld - uRideCentre.xyz;
      if (dot(delta, delta) < 81.0) outgoingLight *= 1.0 - rideShade(delta);
    }
    #include <opaque_fragment>
  `)
}
