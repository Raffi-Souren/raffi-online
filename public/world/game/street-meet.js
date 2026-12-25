import * as THREE from 'three'
import { canLineUp, nearestMeet, raceFormat } from './street-meet-core.js'

// One road decal and one upright, camera-facing flare share a single pass.
// Only the closest start needs a mesh. Keep the road clear up close.
function makeFlare() {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    -3.6, 0, -3.6, 3.6, 0, -3.6, 3.6, 0, 3.6, -3.6, 0, 3.6,
    -4, 0, 0, 4, 0, 0, 4, 11, 0, -4, 11, 0,
  ], 3))
  geo.setIndex([0,1,2, 0,2,3, 4,5,6, 4,6,7])
  const bytes = new Uint8Array(64 * 64)
  let seed = 128
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    bytes[i] = seed >>> 24
  }
  const noise = new THREE.DataTexture(bytes, 64, 64, THREE.RedFormat)
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.magFilter = noise.minFilter = THREE.LinearFilter
  noise.needsUpdate = true
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    uniforms: { noiseMap: {value: noise}, seconds: {value: 0}, away: {value: 0} },
    vertexShader: `
      varying vec3 local;
      varying float road;
      void main(){
        local = position;
        road = abs(position.z);
        vec4 p = modelViewMatrix * vec4(position, 1.);
        if (position.z == 0.) {
          p = modelViewMatrix * vec4(0., position.y, 0., 1.);
          p.x += position.x;
        }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;
      uniform float seconds, away;
      varying vec3 local;
      varying float road;
      void main(){
        float a;
        vec3 red = vec3(1., .012, .022), hot = vec3(1., .64, .14);
        vec3 tint;
        if (road > 0.) {
          float r = length(local.xz);
          float edge = 1. - smoothstep(.06, .15, abs(r - 3.));
          float check = mod(floor(local.x * 2.) + floor(local.z * 2.), 2.);
          float stripe = (1. - smoothstep(.46, .51, abs(local.z))) * (1. - smoothstep(2.6, 2.7, abs(local.x)));
          tint = mix(red, hot, .65 * edge);
          tint = mix(tint, vec3(1.,.89,.72), stripe * check);
          a = max(max(edge, stripe) * .95, .57 * (1. - smoothstep(0., 3.6, r)));
        } else {
          float h = local.y / 11.;
          vec2 q = vec2(local.x * .034, (local.y - 2.7 * seconds) * .03);
          float cloud = texture2D(noiseMap, q).r * .55 +
            texture2D(noiseMap, 2.6 * q + vec2(.025 * seconds, 0.)).r * .30 +
            texture2D(noiseMap, 6.2 * q).r * .15;
          float spine = h * (.6 + sin(7. * h - 1.6 * seconds) * .42);
          float d = abs(local.x - spine) / (.48 + 2.7 * h);
          float billow = smoothstep(.0, .58, cloud + .32 - .8 * d);
          float heat = exp(-abs(local.x) * 4. - local.y * 1.3);
          tint = mix(red * (.57 + .63 * cloud), hot, min(1., 2.5 * heat));
          a = max(heat, billow * (.54 + .46 * cloud)) * (1. - smoothstep(.36, 1., h));
          a *= .17 + .83 * smoothstep(3., 14., away);
        }
        gl_FragColor = vec4(tint, a * (1. - smoothstep(94., 130., away)));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = 'Red smoke · street race'
  mesh.visible = false
  return mesh
}

export function createStreetMeet({ scene, events, button, keys, position, current, defaultCar, available, roadY = 0 }) {
  const flare = makeFlare()
  const { away, seconds } = flare.material.uniforms
  scene.add(flare)
  button.type = 'button'
  button.id = 'street-join'
  button.hidden = true
  button.setAttribute('aria-keyshortcuts', 'Y')
  button.innerHTML = '<span><strong></strong><small></small></span><b>Join<span class="kbd-hint"> · Y</span></b>'
  let offered = null
  function clear() {
    if (!flare.visible && !offered) return
    offered = null
    button.hidden = true
    flare.visible = false
  }
  const distance = event => Math.hypot(event.at.x - position.x, event.at.z - position.z)
  function join() {
    if (!offered || !available() || !canLineUp(distance(offered), current(), defaultCar())) return
    if (offered.start()) clear()
  }
  button.addEventListener('click', join)
  keys.addEventListener('keydown', e => {
    if (e.code === 'KeyY' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey &&
        !e.target?.closest?.('input, textarea, [contenteditable], dialog')) join()
  })
  function update(dt, reducedMotion) {
    const event = nearestMeet(events, position)
    if (!event || !available()) return clear()
    flare.position.set(event.at.x, roadY + .045, event.at.z)
    flare.rotation.y = event.at.yaw
    flare.visible = true
    away.value = distance(event)
    if (!reducedMotion) seconds.value += dt
    const candidate = canLineUp(away.value, current(), defaultCar()) ? event : null
    if (candidate === offered) return
    offered = candidate
    button.hidden = !offered
    if (!offered) return
    const detail = raceFormat(event)
    button.querySelector('strong').textContent = event.name
    button.querySelector('small').textContent = detail
    button.setAttribute('aria-label', 'Join ' + event.name + ', ' + detail)
  }
  return { clear, update }
}
