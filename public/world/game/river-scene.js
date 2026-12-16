import { cinematicQuality } from '../engine/quality-core.js'
import { channel } from './river-core.js'
import { makeBanks } from './river-banks.js'
import { makeRiverWater } from './river-water.js'
import { makeLaunch } from './river-launch.js'
import { makeFishing } from './river-fish.js'

// The launch takes the city's light with it. The disc and its reflection
// share one direction, with low amber light over the downriver span.
export function makeRiverScene(T, scene, camera, { tier, hour, reduced }) {
  const quality = cinematicQuality(tier)
  const altitude = Math.sin((hour - 6) * Math.PI / 12)
  const night = 1 - T.MathUtils.smoothstep(altitude, -.24, .03)
  const gold = (1 - T.MathUtils.smoothstep(altitude, .02, .56)) * (1 - night)
  const sun = new T.Vector3(hour >= 12 ? -.195 : .195, .1 + .91 * Math.abs(altitude), -1).normalize()
  const tint = (a, b, c) => new T.Color(a).lerp(new T.Color(b), gold).lerp(new T.Color(c), night)
  const sky = tint(0xaedced, 0xffb571, 0x253868)
  scene.fog = new T.FogExp2(sky, .0013 + .0002 * gold + .0005 * night)
  const dome = new T.Mesh(new T.SphereGeometry(1550, 24, 14), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: {
      sun: { value: sun }, horizon: { value: sky }, night: { value: night }, gold: { value: gold },
      top: { value: tint(0x2872bd, 0x66457a, 0x060c24) },
    },
    vertexShader: `varying vec3 dir;
      void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 sun, horizon, top;
      uniform float night, gold;
      varying vec3 dir;
      void main() {
        vec3 d = normalize(dir);
        float h = max(d.y,0.);
        float dist = length(d-sun);
        vec3 ambient = mix(horizon,top,1.-exp(-h*4.6));
        vec3 light = mix(vec3(1.,.86,.57),vec3(.62,.77,1.),night);
        float core = 1. - smoothstep(.023,.026,dist);
        float halo = exp(-dist*6.)*(.4+gold*1.2)+exp(-dist*26.);
        vec3 color = ambient + light * (core*6. + halo * (1.-.78*night));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  dome.renderOrder = -2
  scene.add(dome)
  const key = new T.DirectionalLight(tint(0xfff5da, 0xffb366, 0x739fff), 2.5 - night)
  key.position.copy(sun)
  scene.add(key, new T.HemisphereLight(tint(0xf9faff, 0xffeadb, 0x98bcff), 0x6c717d, 2.1 - night * .7))
  const water = makeRiverWater(T, scene, quality)
  const banks = makeBanks(T, scene, { night, sun, quality })
  const boatMesh = makeLaunch(T)
  scene.add(boatMesh)
  const rod = makeFishing(T, scene)
  const marks = channel.map(({ x, z }) => {
    const pair = new T.Group()
    const color = new T.MeshBasicMaterial({ color: 0xff6b28 })
    const band = new T.MeshBasicMaterial({ color: 0xffedb1 })
    for (const side of [-16, 16]) {
      const buoy = new T.Mesh(new T.CylinderGeometry(.46, 1.15, 2.2, 8), color)
      const lamp = new T.Mesh(new T.CylinderGeometry(.69, .82, .46, 8), band)
      buoy.position.set(side, .78, 0)
      lamp.position.set(side, 1.38, 0)
      pair.add(buoy, lamp)
    }
    pair.position.set(x, 0, z)
    scene.add(pair)
    return pair
  })
  const look = new T.Vector3()
  const eye = new T.Vector3()
  const rotation = new T.Euler()
  let heading
  let fishing = 0
  camera.near = .045
  camera.far = 1650
  function update({ boat, fish, time, dt }) {
    const { x, z, speed, yaw } = boat
    const active = !!fish
    const turn = reduced ? 0 : boat.yawRate * speed / 22
    const ripple = fish?.phase === 'wait' || fish?.phase === 'bite' ? {
      x: x + 2 * Math.cos(yaw) + 8 * Math.sin(yaw),
      z: z - 2 * Math.sin(yaw) + 8 * Math.cos(yaw), age: fish.age,
    } : null
    water.update({ time, dt, x, z, yaw, speed, sun, sky, night, reduced, ripple })
    if (!reduced) banks.update(time)
    boatMesh.position.set(x, water.height(x, z, time) + .025, z)
    boatMesh.rotation.set(reduced ? 0 : speed * .002 + .012 * Math.sin(time * 2.8),
      yaw, turn * .19, 'YXZ')
    rod.update({ ...fish, active, x, z, yaw, time, waterHeight: water.height, reduced })
    marks.forEach((pair, i) => {
      pair.visible = boat.racing && !active && (i === boat.gate || i === boat.gate + 1)
      if (pair.visible) pair.position.y = water.height(pair.position.x, pair.position.z, time)
    })

    // Damped chase on turns. Pan round the starboard quarter to fish,
    // keeping the eye outside the cabin for the whole swing.
    const narrow = camera.aspect < .86
    if (reduced || heading == null || active || boat.turn > 1.4) heading = yaw
    heading += Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading)) * (1 - Math.exp(-dt * 5.7))
    const dest = active ? 1 : 0
    fishing = reduced ? dest : T.MathUtils.clamp(fishing + (active ? dt : -dt) * 1.56, 0, 1)
    const u = fishing * fishing * (3 - 2 * fishing)
    rotation.set(0, heading, 0)
    const arc = Math.sin(Math.PI * u)
    eye.set(.85 * u + arc * 3.8, (narrow ? 5.3 : 4.9) * (1 - u) + 2 * u,
      ((narrow ? 12.3 : 10.7) + (reduced ? 0 : speed * .044)) * (1 - u) + 1.2 * u)
    look.set(2 * u, (narrow ? 1.85 : 2.64) * (1 - u) + .04 * u, -1 + 9 * u)
    eye.applyEuler(rotation)
    look.applyEuler(rotation)
    camera.position.set(eye.x + x, eye.y, eye.z + z)
    camera.lookAt(look.x + x, look.y, look.z + z)
    camera.rotateZ(turn * .025)
    camera.fov = (narrow ? 68 : 54) + (reduced ? 0 : speed * .32)
    camera.updateProjectionMatrix()
    dome.position.copy(camera.position)
  }
  return { update, dispose() {
    rod.dispose()
    water.dispose()
    const resources = new Set()
    scene.traverse(o => {
      if (o.geometry) resources.add(o.geometry)
      if (o.material) {
        for (const m of [].concat(o.material)) {
          resources.add(m)
          if (m.map) resources.add(m.map)
        }
      }
    })
    resources.forEach(item => item.dispose())
    scene.clear()
  } }
}
