/** Waterfront scenery shared by the park matches: a painted skyline, a few regulars and some trees. */
import * as THREE from 'three'

export function sceneryRng(seed) {
  let n = seed >>> 0
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296 }
}

/** Three depths of Manhattan on one card. `lit` paints the evening's windows. */
export function paintSkyline(c, rnd, { far, mid, near, lit = 0 }) {
  c.clearRect(0, 0, 2048, 512)
  for (const [layer, base, tall, color] of [[0, 150, 200, far], [1, 90, 250, mid], [2, 40, 150, near]]) {
    for (let x = -10; x < 2048;) {
      const w = 26 + rnd() * 54, h = base + rnd() ** 3 * tall
      c.fillStyle = color; c.fillRect(x, 512 - h, w + 1, h)
      if (rnd() < .2) c.fillRect(x + w * .3, 512 - h - 22, w * .4, 24)
      if (rnd() < .07 && layer === 1) { c.beginPath(); c.moveTo(x + w * .3, 512 - h); c.lineTo(x + w / 2, 512 - h - 74); c.lineTo(x + w * .7, 512 - h); c.fill() }
      if (layer) for (let wy = 512 - h + 9; wy < 502; wy += 11) for (let wx = x + 5; wx < x + w - 6; wx += 8) {
        if (rnd() < (lit || .5)) { c.fillStyle = !lit ? '#ffffff' : rnd() < .8 ? '#ffd792' : '#cfe3ff'; c.globalAlpha = lit ? .4 + rnd() * .55 : .1; c.fillRect(wx, wy, 3.4, 5); c.globalAlpha = 1 }
      }
      x += w + rnd() * 5
    }
  }
}

/** Seated regulars and trees in two draws, however many there are. */
export function addRegulars(scene, resources, { seats = [], trees = [], rnd }) {
  const boxes = [], rounds = []
  const pick = list => list[Math.floor(rnd() * list.length)]
  for (const [x, y, z, facing] of seats) {
    const skin = pick(['#e2ad79', '#985737', '#7a4b3b', '#ca885b']), shirt = pick(['#346576', '#9d4d39', '#d9cbae', '#28465b', '#b99356', '#6b4a7d'])
    rounds.push([x, y + .35, z, .18, .33, .23, shirt], [x - facing * .05, y + .77, z, .123, .15, .125, skin], [x, y + .85, z, .14, .092, .14, pick(['#1a2226', '#4b2f22', '#c9b48a'])])
    for (const knee of [-.12, .12]) {
      boxes.push([x - facing * .19, y + .105, z + knee, .5, .15, .14, '#2c3a44'], [x - facing * .395, y - .09, z + knee, .14, .46, .14, '#344b57'])
      boxes.push([x - facing * .2, y + .32, z + knee * 1.8, .32, .09, .09, skin])
    }
  }
  for (const [x, z, size = 1] of trees) {
    boxes.push([x, 1.2 * size, z, .26, 2.5 * size, .26, '#523e31'])
    for (let i = 0; i < 6; i++) rounds.push([x + (rnd() - .5) * 2, (2.5 + rnd() * 1.6) * size, z + (rnd() - .5) * 2.4, 1.5 * size, 1.25 * size, 1.5 * size, pick(['#2f5f4c', '#4b7042', '#7f9a52', '#6c8a47'])])
  }
  const batch = (geometry, shapes) => {
    const material = new THREE.MeshLambertMaterial({ flatShading: true }), mesh = new THREE.InstancedMesh(geometry, material, shapes.length), object = new THREE.Object3D()
    shapes.forEach(([x, y, z, w, h, d, color], i) => {
      object.position.set(x, y, z); object.scale.set(w, h, d); object.updateMatrix()
      mesh.setMatrixAt(i, object.matrix); mesh.setColorAt(i, new THREE.Color(color))
    })
    scene.add(mesh); resources.push(mesh, geometry, material)
  }
  if (boxes.length) batch(new THREE.BoxGeometry(), boxes)
  if (rounds.length) batch(new THREE.IcosahedronGeometry(1, 1), rounds)
}
