import * as THREE from 'three'
import { makeRng } from './state.js'

// A ribbon around the horizon, painted once in memory. Red is the depth of
// the silhouette, green the evening windows and blue the aircraft beacons.
// The panorama wraps at the same meridian as the water reflection.
export function skylinePixels() {
  const width = 2048, height = 128
  const data = new Uint8Array(width * height * 4)
  const rng = makeRng('boroughs-across-the-river')
  function paint(x, y, w, h, shade, lamp = 0, beacon = 0) {
    for (let row = y; row < Math.min(height, y + h); row++) {
      for (let col = x; col < x + w; col++) {
        const i = 4 * (row * width + ((col + width) % width))
        data[i] = shade
        data[i + 1] = lamp
        data[i + 2] = beacon
        data[i + 3] = 255
      }
    }
  }
  for (const depth of [0, 1]) {
    for (let x = -6; x < width;) {
      const w = rng.int(5, depth ? 19 : 13)
      const tower = !depth && rng.chance(0.16)
      const h = tower ? rng.int(57, 92) : rng.int(12, depth ? 27 : 52)
      const shade = rng.int(68, 110) + depth * 75
      const split = Math.floor(w * 0.65)
      paint(x, 0, w, h, shade)
      paint(x + split, 0, w - split, h, shade + 29)
      if (tower) {
        const middle = x + (w >> 1)
        paint(x + 1, h, w - 2, 4, shade)
        paint(middle - 1, h + 4, 3, 3, shade)
        if (rng.chance(0.62)) {
          paint(middle, h + 7, 1, 7, shade)
          paint(middle, h + 14, 1, 2, shade, 0, 255)
        }
      } else if (depth && w > 10 && rng.chance(0.29)) {
        // A little water tank on two legs.
        paint(x + 2, h, 1, 2, shade)
        paint(x + 5, h, 1, 2, shade)
        paint(x + 2, h + 2, 4, 4, shade)
        paint(x + 3, h + 6, 2, 1, shade)
      }
      for (let row = 4; row < h - 1; row += 3) {
        const occupancy = rng.range(0.08, 0.58)
        for (let col = 1; col < w - 1; col += 2) {
          if (rng.chance(occupancy)) paint(x + col, row, 1, 1, shade, rng.int(45, 218))
        }
      }
      x += w + rng.int(0, 3)
    }
  }
  return { data, width, height }
}

export function riverTexture() {
  const { data, width, height } = skylinePixels()
  const texture = new THREE.DataTexture(data, width, height)
  texture.name = 'world:river-skyline'
  texture.wrapS = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export const RIVER = /* glsl */ `
uniform sampler2D uRiver;
uniform vec3 uRiverHaze;
uniform float uEvening;
vec3 distantShore(vec3 colour, vec3 d) {
  if (d.y > 0.235 || d.y < -0.03) return colour;
  float turn = atan(d.z, d.x) * 0.15915494 + 0.5;
  vec4 blocks = texture2D(uRiver, vec2(turn, (d.y + 0.007) * 4.1));
  float shore = smoothstep(-0.027, -0.005, d.y);
  vec3 ink = mix(vec3(0.042,0.055,0.107), vec3(0.008,0.016,0.047), uEvening);
  vec3 skyline = mix(uRiverHaze * 0.87, ink, 0.26 + 0.73 * blocks.r);
  skyline += (vec3(2.45, 1.43, 0.65) * blocks.g + vec3(3.3, 0.08, 0.02) * blocks.b) * uEvening;
  return mix(colour, skyline, blocks.a * shore);
}
`

// A small repeating value field supplies all frequencies of cloud detail.
// Drift is in sky coordinates so it never follows the camera's yaw.
export function createRiverSky(base, river) {
  const rng = makeRng('harbour-weather')
  const field = new THREE.DataTexture(Uint8Array.from({ length: 128 * 128 }, () => rng.int(0, 255)), 128, 128, THREE.RedFormat)
  field.wrapS = field.wrapT = THREE.RepeatWrapping
  field.magFilter = THREE.LinearFilter
  field.minFilter = THREE.LinearMipmapLinearFilter
  field.generateMipmaps = true
  field.needsUpdate = true
  return new THREE.ShaderMaterial({
    name: 'world:river-sky', side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: {
      ...base.uniforms, ...river, uField: { value: field },
      uDrift: { value: 0 }, uGold: { value: 0 }, uBlue: { value: 0 }, uNight: { value: 0 },
    },
    vertexShader: base.vertexShader,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon, uGround, uSun, uSunDirection;
      uniform float uSunStrength, uDrift, uGold, uBlue, uNight;
      uniform sampler2D uField;
      varying vec3 vDirection;
      ${RIVER}
      float clouds(vec2 p) {
        mat2 spin = mat2(1.61,1.12,-1.12,1.61);
        float v = 0.51 * texture2D(uField, p).r;
        p = spin * p + 0.12;
        v += 0.26 * texture2D(uField, p).r;
        p = spin * p - 0.11;
        v += 0.15 * texture2D(uField, p).r;
        return v + 0.08 * texture2D(uField, spin * p).r;
      }
      void main() {
        vec3 d = normalize(vDirection);
        float height = max(0.0, d.y);
        float toward = max(dot(d, uSunDirection), 0.0);
        float twilight = uGold + uBlue;
        vec3 band = mix(uHorizon, vec3(0.73,0.223,0.157), twilight * 0.64);
        vec3 sky = mix(uHorizon, band, smoothstep(0.0, 0.16, height));
        sky = mix(sky, uTop, smoothstep(0.044, 0.45, height));
        sky = mix(uGround, sky, smoothstep(-0.13, 0.025, d.y));
        vec3 glare = uSun * uSunStrength;
        sky += glare * (0.10 * pow(toward, 7.0) + 0.26 * pow(toward, 84.0));
        vec2 p = d.xz * vec2(0.032, 0.067) / max(0.13, height + 0.10);
        p += vec2(0.00065, 0.00017) * uDrift;
        float n = clouds(p);
        float cover = smoothstep(0.465 - 0.095*uNight, 0.68, n) * smoothstep(0.025, 0.20, height);
        float edge = clamp(0.67 + 3.9 * (n - clouds(p + vec2(0.0008,0.0036))), 0.0, 1.0);
        vec3 shaded = mix(uTop * 0.52, uHorizon * 0.46, 0.24);
        vec3 silver = mix(vec3(1.29,1.26,1.19), vec3(1.38,0.63,0.36), twilight);
        silver *= (1.0 - 0.48*uBlue) * (1.0 - 0.95*uNight);
        vec3 mist = mix(shaded, silver, edge * (1.0 - 0.56 * cover));
        mist += glare * pow(toward, 13.0) * (1.0 - cover) * 0.43;
        sky = mix(sky, mist, cover * 0.83);
        sky += glare * (0.84 * pow(toward, 580.0) + 6.7 * smoothstep(0.99979, 0.99991, toward)) * (1.0 - 0.86 * cover);
        gl_FragColor = vec4(distantShore(sky, d), 1.0);
      }
    `,
  })
}
