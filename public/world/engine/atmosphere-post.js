import * as THREE from 'three'

// Shares the composer's linear image and depth buffer. No additional render
// target. Each tap asks how much sky a building or tree has left uncovered.
export const AERIAL = /* glsl */ `
uniform vec3 uAirSun;
uniform vec3 uAirGain;
uniform vec3 uAirHaze;
uniform vec4 uAirHeight;
uniform vec2 uAirMode;
vec3 aerial(vec3 colour, vec2 uv) {
  if (uAirMode.x < 0.5) return colour;
  float depth = texture2D(tDepth, uv).r;
  if (depth >= 0.999999) return colour;
  vec4 view = uInvProjection * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 point = view.xyz / view.w;
  float metres = -point.z;
  float height = dot(uAirHeight, vec4(point, 1.0));
  // Aerosol density halves every 14 metres above the waterfront. Keep the
  // near pavement and faces clear, and let the skyline retain its contrast.
  float low = exp2(-max(0.0, height) * 0.072);
  float density = smoothstep(9.0, 122.0, metres) * (0.038 + low * 0.17);
  float value = dot(colour, vec3(0.2126,0.7152,0.0722));
  colour *= 1.0 + uAirGain / (1.0 + 2.0 * value);
  colour = mix(colour, uAirHaze, density);
  vec2 path = uAirSun.xy - uv;
  float falloff = max(0.0, 1.0 - length(path * vec2(uAirMode.y, 1.0)) * 1.34);
  float reach = uAirSun.z * falloff * smoothstep(2.5, 25.0, metres);
  if (reach > 0.001) {
    float lit = 0.0;
    float jitter = ign(gl_FragCoord.xy);
    for (int i=0; i<8; i++) {
      float along = (float(i) + jitter) * 0.125;
      float sampleDepth = texture2D(tDepth, uv + path * along).r;
      lit += step(0.999999, sampleDepth) * (1.0 - along * 0.73);
    }
    colour += vec3(1.0, 0.54, 0.22) * (0.031 * lit * reach);
  }
  return colour;
}
`

export function aerialUniforms() {
  return {
    uAirSun: { value: new THREE.Vector3() }, uAirGain: { value: new THREE.Vector3() },
    uAirHaze: { value: new THREE.Color() }, uAirHeight: { value: new THREE.Vector4() },
    uAirMode: { value: new THREE.Vector2() },
  }
}

const projected = new THREE.Vector3()
export function setAerial(u, options, camera) {
  const enabled = options?.atmosphere && !options.interior && camera?.isPerspectiveCamera
  u.uAirMode.value.set(enabled ? 1 : 0, camera?.aspect || 1)
  if (!enabled) return
  const matrix = camera.matrixWorld.elements
  u.uAirHeight.value.set(matrix[1], matrix[5], matrix[9], matrix[13])
  u.uAirGain.value.fromArray(options.tint)
  u.uAirHaze.value.copy(options.haze)
  const sun = u.uAirSun.value.set(0, 0, 0)
  if (options.golden <= 0) return
  projected.copy(options.sun).transformDirection(camera.matrixWorldInverse)
  if (projected.z >= -0.08) return
  projected.applyMatrix4(camera.projectionMatrix)
  // Fade away before the sampling line would run off an edge.
  const border = Math.max(Math.abs(projected.x), Math.abs(projected.y))
  const strength = options.golden * (1 - THREE.MathUtils.smoothstep(border, 0.85, 1))
  sun.set(0.5 + projected.x * 0.5, 0.5 + projected.y * 0.5, strength)
}
