import { PUDDLES } from './puddles.js'

// High and Ultra use the existing scene colour/depth pair. No extra pass,
// history texture, second camera or mid-frame readback.
export const OPTICS = /* glsl */ `
uniform mat4 uCameraWorld;
uniform mat4 uSceneProjection;
uniform float uRainMirror;
uniform float uFocus;
uniform int uLens;
uniform vec2 uPixel;

${PUDDLES}

// A small, constant-aperture lens, focused at the actual subject distance
// after the camera has been pulled away from walls. Keep the silhouette
// crisp by rejecting foreground samples when gathering background light.
vec3 throughLens(vec3 scene) {
  float depth = viewDepth(vUv);
  float farField = 1.0 - (uFocus + 0.45) / max(depth, 0.01);
  float blur = smoothstep(0.0, 0.72, farField);
  if (blur < 0.01) return scene;
  vec3 light = scene;
  float weight = 1.0;
  // A tracking exposure rotates about the portrait subject. A point at
  // infinity travels the full arc while a point on the subject stays put.
  float sweep = min(0.034, 0.015 * uSceneProjection[0][0]) * farField;
  float radius = min(8.0, 0.007 / uPixel.y) * blur;
  for (int i = 0; i < 12; i++) {
    float f = float(i) + 0.5;
    float angle = f * 2.39996323;
    vec2 offset = uLens == 2
      ? vec2(sweep * (f / 6.0 - 1.0), 0.0)
      : vec2(cos(angle), sin(angle)) * sqrt(f / 12.0) * uPixel * radius;
    vec2 uv = clamp(vUv + offset, uPixel, 1.0 - uPixel);
    float outsideFocus = smoothstep(uFocus + 0.35, uFocus + 0.95, viewDepth(uv));
    light += finite(texture2D(tDiffuse, uv).rgb) * outsideFocus;
    weight += outsideFocus;
  }
  return light / weight;
}

vec2 projectMirror(vec3 p) {
  vec4 clip = uSceneProjection * vec4(p, 1.0);
  return 0.5 + 0.5 * clip.xy / max(clip.w, 0.001);
}

vec3 streetMirror(vec3 scene) {
  vec4 p = uInvProjection * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).x * 2.0 - 1.0, 1.0);
  vec3 eye = p.xyz / p.w;
  vec3 world = (uCameraWorld * vec4(eye, 1.0)).xyz;
  vec3 normal = cross(dFdx(world), dFdy(world));
  // The road is at y = 0.02 m, with markings up to 0.04. Exclude vertical
  // faces, roofs, sidewalks and water, and fade before depth loses precision.
  if (world.y < 0.009 || world.y > 0.052 || normal.y <= 0.93 * length(normal) || -eye.z > 48.0) return scene;
  float pool = puddleMask(world.xz);
  if (pool < 0.01) return scene;
  // Shallow, stationary undulations break up long streaks without introducing
  // temporal sparkle during camera pans.
  vec2 wave = 0.006 * sin(mat2(5.4, 17.1, -19.7, 3.2) * world.xz);
  vec3 up = normalize(vec3(wave.x, 1.0, wave.y) * mat3(uCameraWorld));
  vec3 incoming = normalize(eye);
  vec3 ray = reflect(incoming, up);
  if (ray.z > -0.07) return scene;
  float previous = 0.0;
  for (int i = 1; i <= 12; i++) {
    // Short intervals near a car, longer ones out towards the far storefront.
    float t = 0.19 * float(i * i);
    vec3 candidate = eye + ray * t;
    vec2 uv = projectMirror(candidate);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
    float over = -candidate.z - viewDepth(uv);
    if (over >= 0.0) {
      // A nearer occluder at a depth discontinuity is not a reflection hit.
      if (over > (t - previous) * -ray.z + 0.22) break;
      float crossing = max(previous, t - over / -ray.z);
      vec3 hit = eye + ray * crossing;
      vec2 sampleUV = projectMirror(hit);
      float error = abs(viewDepth(sampleUV) + hit.z);
      if (error > 0.32 + 0.018 * crossing) break;
      vec2 edge = min(sampleUV, 1.0 - sampleUV);
      float fade = smoothstep(0.0, 0.045, min(edge.x, edge.y));
      fade *= (1.0 - smoothstep(24.0, 48.0, -eye.z)) * (1.0 - smoothstep(15.0, 27.0, crossing));
      float sheen = 0.18 + 0.42 * pow(1.0 - clamp(-dot(incoming, up), 0.0, 1.0), 2.0);
      vec3 source = finite(texture2D(tDiffuse, sampleUV).rgb) + texture2D(tBloom, sampleUV).rgb * uBloomStrength;
      return mix(scene, source, uRainMirror * pool * sheen * fade);
    }
    previous = t;
  }
  return scene;
}
`
