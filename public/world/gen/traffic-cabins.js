/** The wheel, the close traffic driver and the character who steps out all
 * share a seat reference. The automated fleet gets only a roof sensor. */
import * as THREE from 'three'
import { MeshBuilder } from './builder.js'
import { driverScale } from './vehicle-kit.js'

// Match the residents in data/population.json without loading a rig and
// textures for every passing car. The last value is the length at the nape.
const looks = [
  { id: 'ari', skin: '#d1a087', shirt: '#ae493e', hair: '#35201c', nape: .068 },
  { id: 'noah', skin: '#8e5b3f', shirt: '#2e6870', hair: '#231b19', nape: 0 },
  { id: 'sam', skin: '#986548', shirt: '#b59b49', hair: '#422b23', nape: .022 },
  { id: 'inez', skin: '#b17d60', shirt: '#6d466b', hair: '#301f21', nape: .078 },
]
export function driverAppearance(index) { return looks[index] || looks[0] }

function pilotGeometry(atlas) {
  const b = new MeshBuilder({}, atlas)
  const rect = atlas.uv('white')
  const faces = ['west', 'east', 'south', 'up', 'north']
  const piece = (x, y, z, w, h, d, color) => b.box({ x, y, z, w, h, d, rect, color, faces })
  piece(0, .055, 0, .72, .11, .4, '#1b313f')
  piece(0, .123, 0, .68, .046, .37, '#67f4e1')
  piece(0, .18, 0, .62, .073, .32, '#e6f3eb')
  piece(0, .24, 0, .23, .075, .19, '#162d44')
  return b.build()
}

// Sculpt in millimetres about the seated head, looking down +Z. Connected
// sections share normals across the seam. Only the profile changes at a cuff
// or hairline so the entire bust still goes through one instanced draw.
function driverGeometry(capacity) {
  const positions = [], colors = [], zones = [], indices = []
  const skin = 0, shirt = 1, hair = 2, eye = 3
  function vertex(zone, x, y, z, shade = 1, nape = 0) {
    positions.push(x / 1000, y / 1000, z / 1000)
    colors.push(shade, shade, shade)
    zones.push(zone, nape)
    return positions.length / 3 - 1
  }
  function surface(zone, sides, rows) {
    let previous
    for (const row of rows) {
      const ring = typeof row === 'function'
        ? Array.from({ length: sides }, (_, i) => {
          const a = i * Math.PI * 2 / sides
          return vertex(zone, ...row(Math.sin(a), Math.cos(a)))
        })
        : [vertex(zone, ...row)]
      if (previous) for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        if (previous.length > 1) indices.push(previous[i], previous[j], ring[i] ?? ring[0])
        if (ring.length > 1) indices.push(ring[i], previous[j] ?? previous[0], ring[j])
      }
      previous = ring
    }
  }
  // Horizontal cross section with independent front and rear extents.
  const oval = (y, width, front, back, shade = 1, x = 0) => (s, c) =>
    [x + width * s, y, (front + back + (front - back) * c) / 2, shade]

  // From jaw to brow. A slightly inset eye line breaks the highlight between
  // the forehead and the cheeks. The chin sits forward of the throat.
  surface(skin, 16, [
    [0, -116, 60, .66], oval(-106, 37, 88, 6, .85), oval(-79, 62, 96, -52),
    oval(-34, 79, 101, -97), oval(-12, 84, 103, -107), oval(6, 85, 96, -109, .83),
    oval(24, 86, 102, -109), oval(68, 81, 92, -95), [0, 107, 0],
  ])
  surface(skin, 8, [
    [0, -43, 96, .55], oval(-34, 18, 120, 91, .85), oval(-27, 13, 127, 90),
    oval(4, 8, 107, 89), [0, 23, 97],
  ])
  // The fringe rises away from the temples and falls behind each ear.
  surface(hair, 16, [
    [0, -44, -45, .62, 1.05],
    (s, c) => [75 * s, -21 + (c > 0 ? 87 * c * c : 40 * c) - 7 * s, -12 + 92 * c, .5, Math.max(0, .56 - c)],
    (s, c) => [91 * s, -22 + (c > 0 ? 96 * c * c : 52 * c) - 9 * s, -9 + 111 * c, .65, Math.max(0, .55 - c)],
    (s, c) => [96 * s, 32 + 55 * c - 9 * s, -9 + 117 * c, .93, Math.max(0, -c * .48)],
    (s, c) => [83 * s - 4, 95 + 14 * c - 6 * s, -8 + 91 * c, 1.23],
    (s, c) => [52 * s - 9, 126 - 6 * s, -8 + 55 * c, 1.4],
    [-13, 136, -3, 1.2],
  ])
  // Contoured strips follow the curve of the face. Keep the eyes quiet at
  // street distance, with a darker upper lid and an iris at the centre.
  function detail(zone, thickness, points) {
    let previous
    for (const [x, y, z, shade, taper = 1] of points) {
      const a = vertex(zone, x, y - thickness * taper, z, shade)
      const b = vertex(zone, x, y + thickness * taper, z, shade)
      if (previous !== undefined) indices.push(previous, a, b, previous, b, previous + 1)
      previous = a
    }
  }
  detail(skin, 3.1, [[-22, -60, 94, .34, .35], [0, -63, 100, .23], [22, -60, 94, .34, .35]])
  for (const side of [-1, 1]) {
    const mirror = points => side > 0 ? points : points.map(([x, ...rest]) => [-x, ...rest]).reverse()
    detail(hair, 3.5, mirror([[16, 23, 101, .92, .65], [37, 26, 93, .83], [54, 19, 77, .65, .38]]))
    detail(eye, 6.4, mirror([[17, 5, 96, .37, .21], [34, 6, 91, .88], [50, 7, 79, .38, .19]]))
    detail(hair, 5, mirror([[29, 7, 94, .75, .76], [34, 6, 93, .6], [39, 7, 90, .75, .76]]))
    detail(hair, 1.5, mirror([[17, 7, 97, 1, .4], [35, 12, 92, .84], [50, 9, 80, .9, .6]]))
    const ear = side * 86
    surface(skin, 6, [
      [ear, -48, -5, .72], oval(-27, 13, 13, -23, .86, ear),
      oval(1, 15, 12, -26, 1, ear), [ear, 15, -13],
    ])
  }

  surface(skin, 8, [oval(-202, 62, 38, -76, .65), oval(-116, 51, 42, -65, .76), oval(-54, 57, 56, -59)])
  surface(shirt, 12, [
    oval(-620, 155, 67, -140, .53), oval(-351, 188, 97, -144, .89),
    oval(-231, 207, 84, -141), oval(-193, 165, 52, -109), oval(-163, 69, 42, -79, .76),
    oval(-171, 52, 34, -65, .46),
  ])
  for (const side of [-1, 1]) {
    // The elbow drops below the rim. Tilt each section perpendicular to
    // its part of the arm to avoid a straight extruded sleeve.
    const arm = (x, y, z, radius, angle, shade = 1) => (s, c) =>
      [side * x + radius * s, y - radius * c * Math.cos(angle), z + radius * c * Math.sin(angle), shade]
    surface(shirt, 8, [
      [side * 153, -213, -75], arm(177, -238, -14, 63, -.34), arm(194, -274, 62, 57, -.71),
      arm(204, -336, 115, 49, -.54, .86), arm(204, -338, 118, 37, -.54, .51),
    ])
    // The 17 cm rim leans forward. The left hand rests a little higher,
    // the fingers curl over the front and the thumb rests inside the rim.
    const y = side > 0 ? -181 : -201, z = side > 0 ? 449 : 442
    const x = side * (side > 0 ? 162 : 167)
    surface(skin, 8, [
      arm(201, -307, 92, 40, -.53, .75), arm(206, -351, 149, 44, .04, .86),
      arm(204, -325, 214, 44, .5), arm(171, y - 14, z - 23, 26, .53),
    ])
    surface(skin, 8, [
      [x, y - 47, z - 21, .72], oval(y - 29, 33, z + 24, z - 55, .97, x),
      oval(y + 11, 37, z + 39, z - 45, 1, x), oval(y + 36, 32, z + 35, z - 24, .93, x),
      [x, y + 46, z + 4],
    ])
    const thumb = x - side * 32
    surface(skin, 6, [
      [x, y - 23, z - 29], oval(y + 9, 17, z + 1, z - 35, .92, thumb),
      [thumb - side * 15, y + 35, z - 3],
    ])
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('driverZone', new THREE.Float32BufferAttribute(zones, 2))
  geometry.computeVertexNormals()
  for (const [name, size] of [['driverSkin', 4], ['driverShirt', 3], ['driverHair', 4]]) {
    const palette = new THREE.InstancedBufferAttribute(new Float32Array(size * capacity), size)
    geometry.setAttribute(name, palette.setUsage(THREE.DynamicDrawUsage))
  }
  return geometry
}

function dressDrivers(material) {
  material.customProgramCacheKey = () => 'fleet-drivers-2'
  material.onBeforeCompile = shader => {
    shader.vertexShader = `
      attribute vec2 driverZone;
      attribute vec3 driverShirt;
      attribute vec4 driverSkin, driverHair;
      vec3 lookIntoTurn(vec3 v) {
        if (position.y < -.12) return v;
        float sn = sin(driverSkin.w), cs = cos(driverSkin.w);
        return vec3(v.x * cs + v.z * sn, v.y, v.z * cs - v.x * sn);
      }
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = lookIntoTurn(objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = lookIntoTurn(transformed);\ntransformed.y -= driverZone.y * driverHair.w;')
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb *= driverZone.x < .5 ? driverSkin.rgb : driverZone.x < 1.5 ? driverShirt : driverZone.x < 2.5 ? driverHair.rgb : vec3(1.0, .95, .87);
      `)
  }
}

export function createTrafficCabins(scene, atlas, capacity) {
  const transform = new THREE.Object3D()
  const palette = looks.map(({ skin, shirt, hair, nape }) => ({
    skin: new THREE.Color(skin), shirt: new THREE.Color(shirt), hair: new THREE.Color(hair), nape,
  }))
  function group(automatic) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true })
    if (!automatic) dressDrivers(material)
    const batch = new THREE.InstancedMesh(automatic ? pilotGeometry(atlas) : driverGeometry(capacity), material, capacity)
    batch.name = automatic ? 'fleet · electric pilot' : 'fleet · drivers'
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    batch.frustumCulled = false
    batch.count = 0
    scene.add(batch)
    return batch
  }
  const drivers = group(false), pilots = group(true)
  const { driverSkin, driverShirt, driverHair } = drivers.geometry.attributes
  const batches = [drivers, pilots]
  return {
    update(rides, camera) {
      for (const batch of batches) batch.count = 0
      for (const ride of rides) {
        const car = ride.mesh, seat = car.userData.driverSeat
        if (!seat || !ride.traffic || ride.occupied || !car.visible || !car.parent) continue
        if (camera.position.distanceToSquared(car.position) > (ride.automatic ? 65 : 41) ** 2) continue
        if (ride.automatic) {
          transform.scale.setScalar(1)
          transform.position.set(0, seat.roof + .016, (seat.roofRear + seat.roofFront) / 2)
        } else {
          if (car.userData.vehicleLodIndex === 1) continue
          transform.position.set(seat.x, seat.y, seat.z)
          transform.scale.setScalar(driverScale(seat))
          const { skin, shirt, hair, nape } = palette[ride.driverLook] || palette[0]
          // The head turns into a corner. Neck and hands stay at the wheel.
          const glance = THREE.MathUtils.clamp((car.userData.instancePose?.[1] || 0) * 1.6, -.24, .24)
          driverSkin.setXYZW(drivers.count, skin.r, skin.g, skin.b, glance)
          driverShirt.setXYZ(drivers.count, shirt.r, shirt.g, shirt.b)
          driverHair.setXYZW(drivers.count, hair.r, hair.g, hair.b, nape)
        }
        transform.updateMatrix()
        if (car.userData.bodyMatrix) transform.matrix.premultiply(car.userData.bodyMatrix)
        const batch = ride.automatic ? pilots : drivers
        batch.setMatrixAt(batch.count++, transform.matrix.premultiply(car.matrixWorld))
      }
      for (const batch of batches) {
        batch.visible = batch.count > 0
        if (!batch.visible) continue
        batch.instanceMatrix.needsUpdate = true
        if (batch === drivers) driverSkin.needsUpdate = driverShirt.needsUpdate = driverHair.needsUpdate = true
      }
    },
    dispose() {
      for (const batch of batches) {
        batch.removeFromParent()
        batch.geometry.dispose()
        batch.material.dispose()
        batch.dispose()
      }
    },
  }
}
