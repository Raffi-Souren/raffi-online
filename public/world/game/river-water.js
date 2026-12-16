import { skylineBoxes } from './river-banks.js'

/** East River. +X is starboard and +Z is aft. All distances are in metres. */

// Share the swell with the launch, the floating marks and the foam. Each
// component is [wave vector x,z, angular frequency, amplitude].
const SWELL = [
  [.47, .65, -2.8, .057],
  [-1.19, .37, -3.5, .033],
  [.63, -1.84, -4.3, .018],
]

export function riverHeight(x, z, time) {
  let y = 0
  for (const [kx, kz, frequency, amplitude] of SWELL) {
    y += amplitude * Math.sin(kx * x + kz * z + frequency * time)
  }
  return y
}

const surface = /* glsl */ `
  uniform float uTime;
  uniform vec2 uBoat;
  vec3 wave(vec2 p, vec2 k, float frequency, float amplitude) {
    float a = dot(p, k) + uTime * frequency;
    return amplitude * vec3(k * cos(a), sin(a));
  }
  vec3 swell(vec2 p) {
    // Ease displacement out where the grid is coarser than the chop.
    float fade = 1. - smoothstep(9., 38., length(p - uBoat));
    return fade * (${SWELL.map(([x, z, f, a]) => `wave(p, vec2(${x},${z}), ${f}, ${a})`).join(' + ')});
  }
`

// One tile for all the capillary ripples, bubbles and wisps of mist.
// RG hold the gradient of B. Mips average the normals at grazing angles.
function rippleTexture(T) {
  const size = 128, field = new Float32Array(size * size)
  let seed = 384
  for (const span of [16, 8, 4, 2]) {
    const n = size / span
    const grid = Float32Array.from({ length: n * n }, () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      return seed / 4294967296
    })
    const at = (x, z) => grid[(z % n) * n + (x % n)]
    const blend = t => t * t * (3 - 2 * t)
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const i = Math.floor(x / span), j = Math.floor(z / span)
        const u = blend(x / span - i), v = blend(z / span - j)
        const a = (1 - u) * at(i, j) + u * at(i + 1, j)
        const b = (1 - u) * at(i, j + 1) + u * at(i + 1, j + 1)
        field[z * size + x] += ((1 - v) * a + v * b) * .25
      }
    }
  }
  const pixels = new Uint8ClampedArray(field.length * 4)
  const sample = (x, z) => field[((z + size) % size) * size + (x + size) % size]
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = (z * size + x) * 4
      pixels[i] = 128 + (sample(x + 1, z) - sample(x - 1, z)) * 375
      pixels[i + 1] = 128 + (sample(x, z + 1) - sample(x, z - 1)) * 375
      pixels[i + 2] = 255 * sample(x, z)
      pixels[i + 3] = 255
    }
  }
  const tile = new T.DataTexture(new Uint8Array(pixels.buffer), size, size)
  tile.wrapS = tile.wrapT = T.RepeatWrapping
  tile.minFilter = T.LinearMipmapLinearFilter
  tile.magFilter = T.LinearFilter
  tile.generateMipmaps = true
  tile.needsUpdate = true
  return tile
}

// Four rows of riverfront buildings packed into RGBA, one texel every
// two metres. Reflect those rows at their own depths without a second
// scene render. Missing blocks and gaps between piers keep the sky visible.
function skylineTexture(T) {
  const data = new Uint8Array(1024 * 2 * 4)
  for (const { x, z, d, h } of skylineBoxes()) {
    const row = Math.abs(x) < 210 ? 0 : Math.abs(x) < 280 ? 1 : Math.abs(x) < 370 ? 2 : 3
    const offset = (x > 0 ? 1024 : 0) + 512
    for (let i = Math.floor((z - d / 2) / 2); i < (z + d / 2) / 2; i++) {
      data[(offset + i) * 4 + row] = Math.min(255, h)
    }
  }
  const banks = new T.DataTexture(data, 1024, 2)
  banks.magFilter = banks.minFilter = T.LinearFilter
  banks.needsUpdate = true
  return banks
}

const waterVertex = /* glsl */ `
  ${surface}
  varying vec3 vPoint;
  varying vec2 vSlope;
  void main() {
    vec2 q = vec2(position.x, -position.y);
    vec2 q2 = q * q;
    // Keep close vertices under half a metre apart. The same continuous
    // grid reaches the horizon. Wave phases always use world coordinates.
    vec2 p = uBoat + q * (20. + q2 * q2 * q2 * vec2(315., 1420.));
    p.x = clamp(p.x, -142., 142.);
    vec3 sea = swell(p);
    vSlope = sea.xy;
    vPoint = vec3(p.x, sea.z, p.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vPoint, 1.);
  }
`

const waterFragment = /* glsl */ `
  uniform vec3 uSun, uSky, uRipple;
  uniform vec2 uBridgeZ;
  #ifdef ATMOSPHERE
    uniform vec3 uPier;
  #endif
  uniform sampler2D uTile;
  #ifdef REFLECTIONS
    uniform sampler2D uBanks;
    vec3 riverfront(vec3 sky, vec2 p, vec3 ray, float night) {
      float side = step(0., ray.x);
      vec4 depth = (vec4(170., 230., 307., 405.) - p.x * (2. * side - 1.)) / max(.04, abs(ray.x));
      vec4 z = (p.y + ray.z * depth) / 2048. + .5;
      float bank = .25 + .5 * side;
      vec4 heights = 255. * vec4(
        texture2D(uBanks, vec2(z.r, bank)).r, texture2D(uBanks, vec2(z.g, bank)).g,
        texture2D(uBanks, vec2(z.b, bank)).b, texture2D(uBanks, vec2(z.a, bank)).a);
      vec4 projected = heights - depth * max(.01, ray.y);
      vec4 blocked = smoothstep(vec4(-3.), vec4(3.), projected) *
        (1. - smoothstep(vec4(405.), vec4(890.), depth));
      float silhouette = max(max(blocked.r, blocked.g), max(blocked.b, blocked.a));
      vec2 windowsUV = vec2(z.r * 17., ray.y * depth.r * .007);
      float lamps = smoothstep(.49, .67, texture2D(uTile, windowsUV).b) * blocked.x;
      vec3 windows = vec3(.96, .50, .17) * lamps * night;
      return mix(sky, sky * vec3(.28, .34, .45) + windows, .81 * silhouette);
    }
  #endif
  float underDeck(vec2 p, vec3 ray) {
    vec2 depth = vec2(26., 32.) / max(.01, ray.y);
    vec2 hit = p.y + depth * ray.z - uBridgeZ;
    vec2 shadow = 1. - smoothstep(vec2(3., 2.), vec2(20., 18.), abs(hit));
    shadow *= 1. - smoothstep(vec2(129.), vec2(174.), abs(p.x + depth * ray.x));
    shadow *= 1. - smoothstep(vec2(180.), vec2(520.), depth);
    return max(shadow.x, shadow.y);
  }
  uniform float uTime, uNight, uFog;
  uniform vec2 uBoat, uAft;
  varying vec3 vPoint;
  varying vec2 vSlope;
  void main() {
    vec2 p = vPoint.xz;
    vec3 eye = normalize(cameraPosition - vPoint);
    float distanceToEye = length(cameraPosition - vPoint);
    // The long swell carries the little ripples. Backtrack a short distance
    // along its slope so the two scales roll together instead of sliding.
    vec2 skin = p - 1.25 * vSlope;
    vec3 crossSea = texture2D(uTile, skin * vec2(.075, .13) + vec2(.033, -.046) * uTime).rgb;
    vec2 slope = vSlope + (crossSea.rg - .5) * .32;
    #ifdef ATMOSPHERE
      vec3 chop = texture2D(uTile, skin.yx * vec2(.31, .22) + vec2(.08, .046) * uTime).rgb;
      slope += (chop.gr - .5) * .22;
      vec2 offshore = texture2D(uTile, p * vec2(.012, .019) + vec2(.009, -.022) * uTime).rg;
      slope += (offshore - .5) * .24 * smoothstep(11., 33., distanceToEye);
      // The lure pushes a train of concentric ripples across the chop.
      vec2 delta = p - uRipple.xy;
      float radius = length(delta);
      float age = uRipple.z;
      float front = radius - age * 1.8;
      slope += delta / max(.04, radius) * cos(front * 21.) * .22
        * (1. - smoothstep(.1, .9, abs(front + .37))) * (1. - smoothstep(.25, 2.8, age));
    #endif

    vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
    float graze = 1. - clamp(dot(eye, n), 0., 1.);
    float fresnel = .042 + .90 * pow(graze, 4.);
    vec3 ray = reflect(-eye, n);
    vec3 reflection = mix(uSky, uSky * vec3(.30, .54, .77), smoothstep(.02, .75, ray.y));
    #ifdef REFLECTIONS
      vec3 broad = reflect(-eye, normalize(vec3(-slope.x, 2.9, -slope.y)));
      reflection = riverfront(reflection, p, broad, uNight);
      reflection *= 1. - .42 * underDeck(p, broad);
    #endif
    float gold = 1. - smoothstep(.13, .56, uSun.y);
    vec3 sunColour = mix(vec3(1., .96, .85), vec3(1., .57, .25), gold);
    sunColour = mix(sunColour, vec3(.30, .54, .90), uNight);
    vec3 deep = mix(vec3(.010, .070, .081), vec3(.001, .009, .021), uNight);
    float lift = clamp(.38 + (crossSea.b - .5) * .9 + .75 * dot(n, vec3(uSun.x, 0., uSun.z)), 0., 1.);
    deep += vec3(.012, .082, .083) * lift * (1. - .89 * uNight);

    // Keep a contact shadow where the hull pushes into the surface.
    vec2 local = vec2(dot(p - uBoat, vec2(uAft.y, -uAft.x)), dot(p - uBoat, uAft));
    float occlusion = smoothstep(.72, 1.45, length(local * vec2(.68, .33)));
    vec3 colour = mix(deep, reflection, fresnel);
    // Two specular lobes for a broad path of silver and pinpricks of sun.
    float glint = max(dot(ray, uSun), 0.);
    colour += sunColour * (.43 * pow(glint, 24.) + 5.8 * pow(glint, 315.)) * (1. - .77 * uNight);
    colour *= .38 + .62 * occlusion;
    #ifdef ATMOSPHERE
      colour *= 1. - .38 * underDeck(p, uSun) * (1. - uNight);
      // Water curls around the four rectangular bridge footings. A rising
      // crest catches air against the stone, breaking into flecks as it falls.
      vec2 spans = abs(p.y - uBridgeZ);
      vec2 edge = vec2(abs(abs(p.x) - uPier.x), min(spans.x, spans.y)) - uPier.yz;
      if (max(edge.x, edge.y) < 2.) {
        float gap = length(max(edge, vec2(0.)));
        float crest = smoothstep(-.08, .11, vPoint.y + .32 * (crossSea.b - .5));
        float bubbles = smoothstep(.34, .67, chop.b + .16 * crest);
        float wash = 1. - smoothstep(.04, .22 + .55 * crest, gap);
        vec3 froth = vec3(.57, .67, .64) * (1. - .91 * uNight) + .3 * uSky;
        colour *= .67 + .33 * smoothstep(.1, 2., gap);
        colour = mix(colour, froth, wash * bubbles * (.18 + .52 * crest));
      }
    #endif
    float haze = 1. - exp(-pow(distanceToEye * uFog, 2.));
    gl_FragColor = vec4(mix(colour, uSky, haze), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// Record the actual stern track in half-metre steps rather than per frame.
// At rest the history expires in place. A reset never leaves a streak.
const STEP = .65, LIFETIME = 4, LIMIT = 136, STERN = 2.6
const HULL_ROWS = 9
function makeTrail(T, columns) {
  const track = []
  const geometry = new T.PlaneGeometry(2, 2, columns, LIMIT + HULL_ROWS - 1)
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  const pos = geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  const wake = new T.BufferAttribute(new Float32Array(pos.count * 3), 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('aWake', wake)
  let rows

  function row(x, z, yaw, distance, age, power) {
    const s = Math.sin(yaw), c = Math.cos(yaw)
    const width = 2.65 + distance * .34 + age * .36
    for (let j = 0; j <= columns; j++) {
      const i = rows * (columns + 1) + j
      const across = width * (j * 2 / columns - 1)
      pos.setXYZ(i, x + c * across, across, z - s * across)
      wake.setXYZ(i, distance, age, power)
    }
    rows++
  }

  function update(x, z, yaw, time, dt, power) {
    const sx = x + STERN * Math.sin(yaw), sz = z + STERN * Math.cos(yaw)
    const last = track[0]
    const gap = last ? Math.hypot(sx - last.x, sz - last.z) : 0
    if (last && (time < last.time || gap > 1.6 + 30 * Math.min(.15, dt))) track.length = 0
    while (track.length && time - track[track.length - 1].time > LIFETIME) track.pop()

    if (!track.length) {
      if (power > 0) track.push({ x: sx, z: sz, time, yaw, power })
    } else if (gap >= STEP) {
      const turn = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw))
      for (let d = STEP; d <= gap; d += STEP) {
        const f = d / gap
        track.unshift({
          x: last.x + (sx - last.x) * f, z: last.z + (sz - last.z) * f,
          time: last.time + (time - last.time) * f, yaw: last.yaw + turn * f, power,
        })
      }
      if (track.length > LIMIT) track.length = LIMIT
    }
    if (!track.length) {
      geometry.setDrawRange(0, 0)
      return false
    }
    rows = 0
    for (let i = 0; i < HULL_ROWS; i++) {
      const offset = STERN * (2 * i / (HULL_ROWS - 1) - 1)
      row(x + Math.sin(yaw) * offset, z + Math.cos(yaw) * offset, yaw, offset, 0, power)
    }
    let distance = STERN + Math.hypot(sx - track[0].x, sz - track[0].z)
    for (const point of track) {
      row(point.x, point.z, point.yaw, distance, time - point.time, point.power)
      distance += STEP
    }
    geometry.setDrawRange(0, (rows - 1) * columns * 6)
    pos.needsUpdate = wake.needsUpdate = true
    return true
  }
  return { geometry, update }
}

const wakeVertex = /* glsl */ `
  ${surface}
  attribute vec3 aWake;
  varying vec4 vWake;
  varying vec2 vPoint;
  void main() {
    vPoint = position.xz;
    vWake = vec4(position.y, aWake);
    float crest = abs(position.y) - (1.44 + aWake.x * .25 + aWake.y * .32);
    float y = swell(vPoint).z + .048 + .16 * max(0., 1. - abs(crest)) * aWake.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPoint.x, y, vPoint.y, 1.);
  }
`

const foamLight = /* glsl */ `
  uniform vec3 uSky;
  uniform float uNight;
  vec3 foamLight() {
    return vec3(.67, .75, .73) * (1. - .88 * uNight) + .50 * uSky;
  }
`
const wakeFragment = /* glsl */ `
  ${foamLight}
  uniform sampler2D uTile;
  uniform float uTime;
  varying vec4 vWake;
  varying vec2 vPoint;
  void main() {
    float across = abs(vWake.x), d = vWake.y, age = vWake.z;
    float width = .48 + .16 * vWake.w + .025 * d;
    float foam = texture2D(uTile, vPoint * .26 - .036 * uTime).b;
    #ifdef ATMOSPHERE
      foam += .64 * (texture2D(uTile, vPoint.yx * 1.14 + .10 * uTime).b - .5);
    #endif
    // Prop wash churns in the middle. Each outer crest peels into two
    // strands, breaking up on the underlying water as the bubbles cool.
    float froth = smoothstep(.27, .61, foam);
    float crest = (across - 1.44 - .25 * d - .32 * age) / width + (foam - .5) * 2.9;
    float edge = 1. - smoothstep(.08, 1.28, abs(crest));
    float curl = 1. - smoothstep(.08, .52, abs(crest - 1.22 - .21 * sin(2.7 * d - age)));
    float wash = (1. - smoothstep(.43, 1.7 + .09 * d, across)) * smoothstep(2., 3.6, d)
      * (1. - smoothstep(4., 29., d));
    float fade = smoothstep(-2.6, -1., d) * (1. - smoothstep(.45, ${LIFETIME}.0, age))
      * (1. - smoothstep(57., 84., d)) * vWake.w;
    float alpha = (.89 * edge + .44 * curl + wash) * (.19 + 1.04 * froth) * fade;
    gl_FragColor = vec4(foamLight() * (.78 + .44 * froth), min(.98, alpha));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function sprayGeometry(T, count) {
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  geometry.instanceCount = count
  return geometry
}

const sprayVertex = /* glsl */ `
  uniform vec2 uAft, uBoat;
  uniform float uTime, uPower;
  varying vec2 vUv;
  varying float vOpacity;
  void main() {
    float id = float(gl_InstanceID);
    vec3 seed = fract(id * vec3(.6180339, .4142136, .2469796));
    float age = fract(uTime * (1.54 + .90 * seed.z) + seed.x);
    float side = mod(id, 2.) * 2. - 1.;
    vec2 right = vec2(uAft.y, -uAft.x) * side;
    vec2 p = uBoat + right * (.91 + age * (1. + 1.8 * seed.y) * uPower)
      + uAft * (-2. + .92 * seed.z + age * (2. + 6. * uPower));
    // A low burst of spray arcs away from the bow and lands in the wake.
    float h = .045 + (1.8 + 2.3 * seed.y) * uPower * age * (1. - age);
    vec4 center = viewMatrix * vec4(p.x, h, p.y, 1.);
    center.xy += position.xy * (.044 + .44 * seed.z * seed.z) * (.59 + age);
    vUv = uv * 2. - 1.;
    vOpacity = uPower * (1. - age * age) * (.95 - .60 * seed.z);
    gl_Position = projectionMatrix * center;
  }
`

const sprayFragment = /* glsl */ `
  ${foamLight}
  varying vec2 vUv;
  varying float vOpacity;
  void main() {
    float alpha = 1. - smoothstep(.06, 1., dot(vUv, vUv));
    gl_FragColor = vec4(foamLight(), vOpacity * alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function makeRiverWater(T, scene, quality) {
  const { atmosphere, reflections, details } = quality
  const defines = {}
  if (atmosphere) defines.ATMOSPHERE = 1
  if (reflections) defines.REFLECTIONS = 1
  const uniforms = {
    uTime: { value: 0 }, uPower: { value: 0 }, uNight: { value: 0 }, uFog: { value: .0015 },
    uBoat: { value: new T.Vector2() }, uAft: { value: new T.Vector2(0, 1) },
    // makeBanks places the 12 × 34 m footings on both sides of each span.
    uBridgeZ: { value: new T.Vector2(100, -390) },
    uPier: { value: new T.Vector3(131, 6, 17) },
    uSun: { value: new T.Vector3() }, uSky: { value: new T.Color() },
    uRipple: { value: new T.Vector3(0, 0, 4) },
    uTile: { value: rippleTexture(T) }, uBanks: { value: reflections ? skylineTexture(T) : null },
  }
  const meshes = []
  function add(name, geometry, vertexShader, fragmentShader, transparent = false) {
    const material = new T.ShaderMaterial({
      uniforms, defines, vertexShader, fragmentShader, transparent, depthWrite: !transparent,
      side: transparent ? T.DoubleSide : T.FrontSide,
    })
    material.forceSinglePass = true
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'east-river:' + name
    mesh.frustumCulled = false
    mesh.renderOrder = meshes.length
    meshes.push(mesh)
    scene.add(mesh)
    return mesh
  }
  const [nx, nz] = [[44, 56], [78, 96], [100, 126], [116, 146]][details]
  add('water', new T.PlaneGeometry(2, 2, nx, nz), waterVertex, waterFragment)
  const trail = makeTrail(T, atmosphere ? 12 : 6)
  const wake = add('wake', trail.geometry, wakeVertex, wakeFragment, true)
  const spray = atmosphere && add('spray', sprayGeometry(T, details * 120), sprayVertex, sprayFragment, true)
  wake.visible = false
  if (spray) spray.visible = false
  let still = false

  return {
    height(x, z, time) {
      return riverHeight(x, z, still ? 0 : time)
    },
    update({ time, dt, x, z, yaw, speed, sun, sky, night, reduced, ripple }) {
      still = reduced
      const power = Math.max(0, Math.min(1, (speed - .38) / 13))
      uniforms.uPower.value = power
      uniforms.uTime.value = still ? 0 : time
      uniforms.uBoat.value.set(x, z)
      uniforms.uAft.value.set(Math.sin(yaw), Math.cos(yaw))
      uniforms.uSun.value.copy(sun)
      uniforms.uSky.value.copy(sky)
      uniforms.uNight.value = night
      uniforms.uFog.value = scene.fog?.density ?? .0015
      if (ripple && !still) uniforms.uRipple.value.set(ripple.x, ripple.z, ripple.age)
      else uniforms.uRipple.value.z = 4
      wake.visible = trail.update(x, z, yaw, time, dt, power)
      if (spray) spray.visible = !still && power > .24
    },
    dispose() {
      for (const mesh of meshes) {
        scene.remove(mesh)
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      uniforms.uTile.value.dispose()
      uniforms.uBanks.value?.dispose()
    },
  }
}
