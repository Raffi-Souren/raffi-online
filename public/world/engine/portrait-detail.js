import * as THREE from 'three'

// Landmarks in mm relative to the hairline on the two player rigs. The
// sweep changes direction at the off-centre part, then falls over one brow.
const waves = [
  [[-25,47,111],[-16,56,158],[15,30,172],[46,18,150],[69,34,112]],
  [[-24,40,129],[-8,35,166],[18,9,170],[45,8,147],[50,22,141]],
  [[-20,36,133],[-14,17,161],[2,-3,169],[17,-6,165],[22,4,155]],
  [[-15,52,134],[15,70,144],[51,41,144],[76,24,116],[88,43,81]],
  [[-20,48,128],[-43,36,152],[-45,9,147],[-31,-2,151],[-26,9,156]],
  [[-14,35,131],[-31,30,157],[-24,5,163],[-15,0,160],[-14,-11,152]],
  [[-28,52,115],[-57,50,137],[-76,24,113],[-79,-1,88],[-90,-8,75]],
  [[-44,28,119],[-68,11,130],[-79,5,108],[-74,21,96]],
  [[44,52,109],[68,38,124],[87,14,98],[86,-8,77],[79,-15,60]],
  [[-61,47,69],[-50,65,100],[-14,76,94],[23,72,85],[54,78,55]],
  [[-46,23,109],[-67,44,101],[-63,66,90],[-32,67,132]],
  [[-12,59,125],[8,65,120],[48,58,104],[73,45,71]],
  [[22,63,72],[53,66,53],[75,53,24],[83,19,39]],
  [[-34,64,19],[-60,60,5],[-86,30,27],[-85,-7,44]],
  [[-55,35,-6],[-32,63,-18],[0,66,3],[26,72,-10],[39,42,-12]],
]

/** Slim ridged ribbons, iris, lid line and catchlight in one opaque draw. */
export function portraitDetail(hair) {
  const xyz = [], rgb = [], index = []
  const c = new THREE.Color()
  function point(x,y,z,tone) {
    xyz.push(x / 1000, y / 1000, z / 1000)
    rgb.push(tone.r, tone.g, tone.b)
    return xyz.length / 3 - 1
  }
  function strip(i, row) {
    index.push(i - row - 1, i - row, i, i - row - 1, i, i - 1)
  }
  // Use the lids' actual arc. Keep the iris clipped at both edges and
  // the highlights on the same side of each pupil.
  for (const side of [-1, 1]) {
    const xs = [-12,-10,-7,-5.7,-5,-3.1,-2.4,0,2.4,3.1,5,5.7,7,10,12]
    const ys = [-1,-.8,-.56,0,.54,.79,.9,1]
    const depth = x => 144.7 - .25 * x - .03 * x*x
    for (let j = 0; j < ys.length; j++) for (let k = 0; k < xs.length; k++) {
      const x = xs[k], u = x / 12, v = ys[j]
      const y = (v > 0 ? 4.8 : 4.1) * v * (1 - u*u) + .9*u
      const radius = Math.hypot(x+.3, y-.3)
      c.set(radius > 5.6 ? '#e3d2c8' : radius > 4.8 || radius < 2.9 ? '#20151a' : '#734327')
      c.multiplyScalar(1 - .42 * Math.abs(u) - .35 * Math.max(0, v))
      if (v === 1) c.set('#312123')
      const i = point(side * (30.4 + x), 1658 + y, depth(x) - .047 * y*y, c)
      if (k && j) strip(i, xs.length)
    }
    const center = point(side * 30.4 - 1.6, 1659.4, depth(-1.6 * side) + .3, c.set('#fff8e8'))
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * i / 3
      const p = point(side * 30.4 - 1.6 + .84 * Math.cos(a), 1659.4 + .76 * Math.sin(a), depth(-1.6 * side) + .22, c)
      if (i) index.push(center, p-1, p)
    }
  }

  if (hair) waves.forEach((path, n) => {
    const curve = new THREE.CatmullRomCurve3(path.map(([x,y,z]) => new THREE.Vector3(x,y+1700,z)))
    for (const fine of [false, true]) {
      const width = fine ? 1.3 : 8.6 + 2 * Math.sin(n * 5)
      const steps = 11, columns = fine ? 2 : 6
      const origin = new THREE.Vector3(0, 1685, 52)
      for (let j = 0; j <= steps; j++) {
        const t = j / steps
        const center = curve.getPoint(t)
        const normal = center.clone().sub(origin).normalize()
        const across = curve.getTangent(t).cross(normal).normalize()
        const taper = .04 + .96 * (1 - t*t*t)
        for (let k = 0; k < columns; k++) {
          const u = 2 * k / (columns - 1) - 1
          const lift = fine ? 3.2 : 3.1 - 5*u*u
          const p = center.clone().addScaledVector(across, width * taper * u + (fine ? 5 * Math.sin(t*4+n) : 0))
            .addScaledVector(normal, lift * taper)
          c.set(fine ? '#422d23' : '#36251e').multiplyScalar((.76 + .24 * Math.cos(3*n + t*7)) * (k % 2 ? 1.32 : .76))
          const i = point(p.x,p.y,p.z,c)
          if (j && k) strip(i, columns)
        }
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
