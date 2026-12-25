import * as THREE from "three"

type Point = [number, number, number]
type Paint = number | THREE.Color
const skies = [
  [0x534880, 0xd46d77, 0xffbd73, 0xffeca2, 0xb16b75, 0x714d69, 0x493247],
  [0x2361a4, 0x6cbacc, 0xffddae, 0xfff7d4, 0x7593af, 0x4b718a, 0x2a455d],
  [0x312a68, 0xac4e8b, 0xff9a6d, 0xffcd96, 0x924c77, 0x603d68, 0x30253f],
  [0x0d133a, 0x34316e, 0x95618a, 0xfff3d6, 0x463a69, 0x282947, 0x15172e],
]

// Baked light keeps the scenery stable under the fighters' transient hit lights.
// Geometry is batched into a single opaque draw and a soft glow overlay.
class Batch {
  positions: number[] = []
  colors: number[] = []
  indices: number[] = []

  vertex(p: Point, color: Paint, alpha = 1) {
    const c = tint(color)
    this.positions.push(...p)
    this.colors.push(c.r, c.g, c.b, alpha)
  }

  quad(a: Point, b: Point, c: Point, d: Point, base: Paint, top: Paint = base) {
    const n = this.positions.length / 3
    this.vertex(a, base)
    this.vertex(b, base)
    this.vertex(c, top)
    this.vertex(d, top)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }

  // Facades use a center x, bottom y, front z. A cap and two returns give
  // the near buildings, rails and platforms depth as the fight camera orbits.
  face(x: number, y: number, z: number, width: number, h: number, color: Paint, top = color) {
    const l = x - width / 2
    const r = x + width / 2
    this.quad([l,y,z], [r,y,z], [r,y+h,z], [l,y+h,z], color, top)
  }

  slab(x: number, y: number, z: number, w: number, d: number, color: Paint, far = color) {
    const l = x - w / 2
    const r = x + w / 2
    this.quad([l,y,z], [r,y,z], [r,y,z-d], [l,y,z-d], color, far)
  }

  block(x: number, y: number, z: number, w: number, h: number, d: number, color: Paint) {
    this.face(x, y, z, w, h, tint(color, 0.82), color)
    this.slab(x, y + h, z, w, d, tint(color, 1.33))
    for (const dir of [-1, 1]) {
      const edge = x + dir * w / 2
      this.quad([edge,y,z], [edge,y,z-d], [edge,y+h,z-d], [edge,y+h,z], tint(color, dir > 0 ? 0.64 : 0.48))
    }
  }

  bar(x: number, y: number, x2: number, y2: number, z: number, width: number, color: Paint) {
    const h = width * 0.5 / Math.hypot(x2 - x, y2 - y)
    const a = (y2-y) * h
    const b = (x-x2) * h
    this.quad([x+a,y+b,z], [x2+a,y2+b,z], [x2-a,y2-b,z], [x-a,y-b,z], color)
  }

  glow(x: number, y: number, z: number, rx: number, ry: number, color: Paint, opacity = 1, segments = 14) {
    const n = this.positions.length / 3
    this.vertex([x,y,z], color, opacity)
    for (let i = 0; i < segments; i++) {
      const a = 2 * Math.PI * i / segments
      this.vertex([x + Math.cos(a)*rx, y + Math.sin(a)*ry, z], color, opacity === 1 ? 1 : 0)
      this.indices.push(n, n + 1 + i, n + 1 + (i + 1) % segments)
    }
  }

  mesh(name: string, transparent: boolean) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 4))
    geometry.setIndex(this.indices)
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.DoubleSide, transparent, depthWrite: !transparent,
      fog: false, toneMapped: false,
    })
    material.forceSinglePass = true
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    return mesh
  }
}

function tint(color: Paint, scale = 1) {
  return (typeof color === "number" ? new THREE.Color(color) : color.clone()).multiplyScalar(scale)
}

/** Static, local-space sparring yard. z=0 is the clear sparring lane. */
export function createStoopVenue(stage: number, scene?: THREE.Scene): THREE.Group {
  const index = Math.max(0, Math.min(3, Math.trunc(stage)))
  const [dusk, mid, horizon, sun, haze, city, dark] = skies[index]
  const sunset = index === 0
  const pier = index === 1
  const fulton = index === 2
  const night = index === 3
  const yard = new THREE.Group()
  const b = new Batch()
  const soft = new Batch()
  // Local seeded stream only. Rebuilding a venue never advances game state.
  let seed = (index + 1) * 31337
  function roll() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  if (scene) scene.background = new THREE.Color(horizon)

  function lamp(x: number, y: number, z: number, size: number, color = 0xffd984) {
    b.glow(x, y, z, size, size, color, 1, 10)
    soft.glow(x, y, z + 0.01, size * 5, size * 5, color, 0.23)
    soft.glow(x, y, z + 0.02, size * 2, size * 2, 0xffecd0, 0.36)
  }

  // Warm layers of haze behind two distinct clusters of Manhattan towers.
  b.face(0, -32, -62, 170, 34, dark, horizon)
  b.face(0, 2, -62, 170, 9, horizon, mid)
  b.face(0, 11, -62, 170, 13, mid, dusk)
  b.face(0, 24, -62, 170, 44, dusk)
  const sx = [3.4, -6, 2.2, -2.6][index]
  const sy = [6.8, 8.9, 5.9, 7][index]
  soft.glow(sx, sy, -40.1, 10, 10, sun, 0.22, 42)
  soft.glow(sx, sy, -40.05, 4.6, 4.6, sun, 0.32, 42)
  const radius = night ? 1.13 : 1.97
  b.glow(sx, sy, -40, radius, radius, sun, 1, 56)
  for (let i = 0; i < (night ? 116 : 55); i++) {
    const x = roll() * 58 - 29
    const y = 3 + roll() * 14
    if (night) b.face(x, y, -43, 0.045, 0.045, sun)
    else soft.glow(x, y, -39, 1 + roll() * 7, 0.04 + roll() * 0.22, sun, 0.26)
  }
  for (let row = 0; row < 2; row++) {
    const z = -32 + row * 10
    for (let i = -22; i <= 22; i++) {
      const x = i * (row ? 1.05 : 1.39)
      const w = 0.72 + roll() * 1.4
      const h = 1.2 + roll() ** 2 * (row ? 3.2 : 6.2)
      const fill = tint(row ? city : haze, 0.78 + 0.34 * roll())
      const front = z + roll()
      b.block(x, -3, front, w, h+3, 1.2, fill)
      b.face(x-0.1, h, front, w*0.55, 0.16 + roll()*0.45, fill)
      if (i % 3 === 0) b.face(x, h, front, 0.045, 1.18, fill)
      if (!row) continue
      for (let y = 0.3; y < h - 0.25; y += 0.33) {
        for (let k = -1; k <= 1; k++) {
          if (roll() > (night ? 0.66 : 0.34)) continue
          const light = night && roll() < 0.4 ? 0x84b5e4 : sun
          b.face(x + k*w*0.245, y, front+0.008, 0.13, 0.13, tint(light, pier ? 0.47 : 0.74))
        }
      }
    }
  }
  if (!pier) {
    const x = night ? 3.5 : -2.15
    const z = -18.4
    const h = night ? 6.1 : 4.8
    b.block(x, -1, z, 1.7, h+1, 1.2, city)
    for (let i = 0; i < 8; i++) b.face(x - 0.65 + i*0.18, 0.1, z+0.02, 0.055, h - 0.2, tint(haze, night ? 1.9 : 0.9))
    for (let i = 0; i < 5; i++) {
      const crown = 1.35 - 0.25*i
      b.block(x, h + i*0.22, z-0.1, crown, 0.23, 0.85, city)
      b.face(x, h + i*0.22, z-0.09, crown, 0.077, i % 2 ? 0xff9866 : sun)
    }
    b.face(x, h+1, z, 0.044, 1.08, dark)
    lamp(x, h+2.1, z, 0.062, 0xff5961)
  }

  if (pier || night) {
    b.slab(0, -0.94, -2.65, 57, 23, dark, pier ? 0x769fa8 : city)
    for (let i = 0; i < 500; i++) {
      const z = -3.5 - roll() * 16
      const x = (roll() - 0.5) * (9 - z * 1.6)
      const light = Math.abs(x - 0.8) < 2 && i % 2 === 0 ? horizon : pier ? 0xa6cfdb : 0x6660ac
      b.slab(x, -0.931, z, 0.08 + roll()*0.61, 0.032 + roll()*0.09, tint(light, 0.3 + roll()*0.6))
    }
  }

  // The lane is textured in geometry. Each board and slab has its own lip,
  // grain, long shadow at the wall and a streak of reflected sky light.
  const floor = [0x927378, 0x99664f, 0x665467, 0x484358][index]
  const depth = pier ? 0.37 : night ? 0.61 : 1.18
  const tile = pier ? 3.4 : night ? 1.3 : 1.9
  b.slab(0, -0.009, 5, 22, 8.5, tint(floor, 0.42))
  for (let j = 0; j < 8.4 / depth; j++) {
    const z = 5 - depth*j
    for (let k = Math.floor(-9/tile); k <= Math.ceil(9/tile); k++) {
      const x = (k + (j%2)*0.5) * tile
      const lit = 0.71 + roll()*0.28 + Math.exp(-Math.abs(x - 0.8))*0.38
      const value = tint(floor, lit * (z < -1.9 ? 0.64 : 1))
      b.slab(x, 0, z, tile - 0.012, depth-0.009, value, tint(value, 0.88))
      b.slab(x, 0.0003, z, tile - 0.025, 0.014, tint(value, 1.29))
      for (let i = 0; i < 10; i++) {
        const px = x + (roll()-0.5)*tile*0.8
        b.slab(px, 0.0007, z-depth*roll(), roll()*(pier ? 0.65 : 0.19), 0.004+0.014*roll(), tint(value, 0.61 + 0.84*roll()))
      }
      if (pier) for (const side of [-1,1]) b.slab(x + side*1.61, 0.001, z-0.17, 0.034, 0.034, dark)
    }
  }
  const rim = [0xe6b274, 0xd8e0c3, 0xd49b65, 0xb09b84][index]
  for (const side of [-1,1]) {
    for (let i = -17; i < 17; i++) {
      b.slab(i*0.26, 0.0014, 1.51*side, 0.252, 0.053, tint(rim, roll()*0.4 + 0.55))
    }
    for (const x of [3.54, 3.65]) b.slab(x*side, 0.0015, 1.51, 0.05, 3.07, rim)
  }
  function ring(angle: number, r: number): Point {
    return [Math.sin(angle)*r, 0.0018, Math.cos(angle)*r]
  }
  for (let i=0; i<76; i++) {
    if (i % 19 === 0) continue
    const a = Math.PI*i/38
    const end = a + Math.PI/38
    b.quad(ring(a,0.84), ring(end,0.84), ring(end,0.88), ring(a,0.88), tint(rim, 0.45+roll()*0.39))
  }
  for (let i = -2; i <= 2; i++) b.slab(0.12*i, 0.0019, 0.38 - 0.1*Math.abs(i), 0.053, 0.76-0.2*Math.abs(i), tint(rim, 0.67))

  function rowhouses(z: number, roof: number, count: number) {
    for (let j = -count; j <= count; j++) {
      const x = j*3.35
      const top = roof + (j%2 ? 0.48 : 0)
      const brick = tint([0x8d504a, 0x935b52, 0x6b3750, 0x452d42][index], 0.77 + 0.45*roll())
      b.block(x, -4, z, 3.34, 4+top, 2, brick)
      b.block(x, top-0.1, z+0.15, 3.39, 0.19, 0.41, dark)
      b.face(x, top-0.22, z+0.04, 3.34, 0.052, tint(brick, 1.42))
      b.block(x+0.8, top, z-0.5, 0.59, 0.51, 0.37, dark)
      for (let y=top-1.46; y>-1.6; y-=1.6) {
        for (const dx of [-1,0,1]) {
          b.block(x+dx, y, z+0.02, 0.64, 1.02, 0.07, dark)
          b.face(x+dx, y+0.09, z+0.03, 0.47, 0.81, dark, roll() > 0.66 ? 0xffbc67 : city)
          b.face(x+dx, y+0.5, z+0.04, 0.55, 0.04, dark)
          b.block(x+dx, y-0.01, z+0.1, 0.79, 0.08, 0.2, tint(brick, 1.41))
        }
        if (j%2) {
          b.block(x-0.46, y, z+0.67, 2, 0.07, 0.68, dark)
          b.bar(x-1.35,y,x+0.15,y+1.6,z+0.55,0.065,dark)
          for (let i=0; i<10; i++) b.face(x-1.37+i*0.2, y, z+0.68, 0.026, 0.57, dark)
          b.face(x-0.46, y+0.56, z+0.69, 2, 0.045, dark)
        }
      }
    }
  }

  if (sunset) {
    rowhouses(-8.2, 1.53, 4)
    // Wooden water tank on a cross-braced steel cradle.
    const x = -4.3
    const z = -7
    for (const dir of [-1,1]) {
      b.bar(x + dir*0.92,1.48,x + dir*0.7,2.93,z,0.105,dark)
      b.bar(x + dir*0.82,1.5,x - dir*0.73,2.88,z,0.044,dark)
    }
    for (let i=0; i<18; i++) {
      const a = i*Math.PI/18
      const end = (i+1)*Math.PI/18
      const wood = tint(0x894d42, 0.52 + i/18 + roll()*0.1)
      const p = (angle: number, height: number, r=1): Point => [x + r*Math.cos(angle), height, z+r*Math.sin(angle)]
      b.quad(p(a,2.84),p(end,2.84),p(end,4.65),p(a,4.65), wood, tint(wood,1.18))
      for (const y of [2.86,3.18,3.81,4.46]) b.quad(p(a,y,1.01),p(end,y,1.01),p(end,y+0.045,1.01),p(a,y+0.045,1.01), dark)
      b.quad(p(a,4.65,1.16),p(end,4.65,1.16),p(end,5.14,0.04),p(a,5.14,0.04), tint(dark, 0.68+i/16))
    }
    b.block(0,0,-2.86,19,0.47,0.26,0x8d4c42)
    for (let j=0; j<5; j++) {
      for (let i=-28; i<=28; i++) b.face(i*0.29+j%2*0.145, j*0.093, -2.852,0.28,0.085,tint(0x9a5047,0.65+roll()*0.55))
    }
    b.block(0,0.47,-2.8,19,0.09,0.42,0xae8273)
    for (let i=-2; i<=2; i++) {
      const x = i*10 + 5
      b.block(x,0.5,-2.92,0.075,3.05,0.075,dark)
      for (let j=0; j<30; j++) {
        const height = (k:number) => 3.52 - 0.91*Math.sin(k*Math.PI/30)
        b.bar(x+j/3,height(j),x+(j+1)/3,height(j+1),-2.91,0.017,dark)
        if (j%2===1) {
          b.face(x+j/3,height(j)-0.09,-2.9,0.035,0.09,dark)
          lamp(x+j/3,height(j)-0.12,-2.89,0.047)
        }
      }
    }
  }

  if (pier) {
    // Gantry cranes flank the water gap above a low cargo deck.
    for (const side of [-1,1]) {
      const x = side * 6.2
      const z = -11.9
      const rust = 0xb64f37
      b.block(x + side*1.2,-1.1,z+0.45,9,1.3,2,dark)
      for (const dir of [-1,1]) {
        b.bar(x+dir*1.7,0.15,x+dir*0.59,4.12,z,0.32,rust)
        b.bar(x+dir*1.45,0.76,x-dir*0.73,3.64,z+0.02,0.1,rust)
      }
      b.block(x,3.79,z+0.18,2.19,0.66,1.08,rust)
      b.bar(x-4.7,4.47,x+4.7,4.47,z,0.29,rust)
      b.bar(x-4.7,4.29,x+4.7,4.29,z,0.09,dark)
      b.bar(x,4.5,x,5.86,z,0.14,rust)
      for (const dir of [-1,1]) b.bar(x+dir*4.67,4.54,x,5.85,z,0.052,dark)
      const lineX = x-side*(side === 1 ? 3.7 : 2.8)
      for (const dx of [-0.12,0.12]) b.face(lineX+dx,2.8,z,0.023,1.54,dark)
      b.block(lineX,2.64,z,0.61,0.24,0.24,0xf39d46)
      b.block(x-side*1.5,3.55,z+0.14,0.76,0.74,0.71,rust)
      b.face(x-side*1.5,3.83,z+0.16,0.65,0.37,dark,city)
      lamp(x,5.92,z,0.07,0xff6237)
      for (let k=0; k<5; k++) {
        const color = [0x40767c,0xc06936,0x9b3c32,0x425981,0xdc8c43][k]
        const px = (5.5+k%3*2.4)*side
        const h = 0.21 + Math.floor(k/3)*0.98
        b.block(px,h,z+0.4,2.36,0.94,0.96,color)
        for (let i=-6; i<=6; i++) b.face(px+i*0.17,h+0.08,z+0.41,0.067,0.81,tint(color, 0.66))
      }
    }
    for (let i=-3; i<=3; i++) {
      const x = i*2.8+1.4
      b.block(x, -0.3,-2.74,0.22,1.08,0.29,0x5c3c36)
      b.block(x,0.73,-2.72,0.27,0.09,0.31,dark)
      for (let j=0; j<10; j++) {
        const h = (k:number) => 0.63 - 0.27*Math.sin(k*Math.PI/10)
        b.bar(x+j*0.28,h(j),x+(j+1)*0.28,h(j+1),-2.69,0.044,0xd8b079)
      }
      if (i%2) {
        for (const [r,color] of [[0.275,0xff663c],[0.155,0x4a3434]]) b.glow(x,0.37,-2.65-r*0.02,r,r,color)
        b.face(x,0.52,-2.63,0.077,0.12,0xfff6e4)
        b.face(x,0.097,-2.63,0.077,0.12,0xfff6e4)
      }
    }
  }

  if (fulton) {
    rowhouses(-12.3, 2.23, 5)
    const steel = 0x293343
    // A local train on riveted trestles, its windows warm above the street.
    for (let i=-2; i<=2; i++) {
      const x = i*7.56
      b.block(x,3.25,-7.52,7.47,1.53,1.7,0xb08588)
      b.block(x,4.78,-7.59,7.16,0.15,1.57,0x945d69)
      b.face(x,3.44,-7.5,7.42,0.12,0xb53952)
      b.face(x,3.36,-7.5,7.42,0.027,0xffd0a1)
      for (let j=-4; j<=4; j++) {
        const px = x+j*0.8
        if (Math.abs(j)===2) {
          b.face(px,3.27,-7.47,0.77,1.4,0x714a5a)
          b.face(px,3.27,-7.44,0.025,1.34,steel)
        }
        b.face(px,3.77,-7.42,0.68,0.69,steel)
        b.face(px,3.85,-7.4,0.57,0.52,0xcf785a,0xffdd94)
        if (j%3) {
          const h = 3.92+roll()*0.13
          b.glow(px+0.1,h,-7.39,0.1,0.11,steel)
          b.face(px+0.1,3.85,-7.38,0.26,h-3.88,steel)
        }
      }
      b.face(x,4.48,-7.47,0.76,0.22,steel)
      b.face(x,4.56,-7.44,0.53,0.05,0xffb657)
    }
    b.block(0,2.91,-6.8,38,0.39,2.7,steel)
    b.slab(0,2.91,-6.8,38,2.7,dark)
    for (const y of [2.9,3.22]) b.block(0,y,-6.72,38,0.064,0.21,0x585069)
    for (let i=-3; i<=3; i++) {
      const x = 7.6*i+3.8
      for (const dir of [-1,1]) {
        b.bar(x,1.56,x+dir*1.97,2.94,-6.78,0.23,steel)
        b.face(x+dir*0.17,-0.6,-6.67,0.068,3.53,0x53475d)
      }
      b.block(x,-0.6,-6.7,0.34,3.54,0.53,steel)
      for (let j=0; j<12; j++) {
        b.glow(x,0.12+j*0.22,-6.68,0.037,0.037,0x947677,1,6)
      }
      b.face(x,1.7,-6.6,0.69,0.68,steel)
      b.glow(x,2.04,-6.58,0.29,0.29,0xff9835)
      b.face(x-0.056,1.87,-6.56,0.076,0.34,dark)
      b.face(x+0.02,2.14,-6.56,0.19,0.071,dark)
      b.face(x,2.01,-6.56,0.12,0.067,dark)
      b.face(x+3.8,2.78,-6.71,1.44,0.09,0xffe2aa)
      soft.glow(x+3.8,2.73,-6.69,1.4,0.47,0xffbd6a,0.34)
    }
    for (let i=-6; i<=6; i++) {
      b.block(i*1.43,0,-3.13,0.062,0.83,0.066,steel)
      b.block(i*1.43,0.72,-3.11,0.088,0.071,0.11,0xf3a452)
    }
    b.block(0,0.31,-3.14,19,0.04,0.07,steel)
    b.block(0,0.84,-3.09,19,0.06,0.1,steel)
  }

  if (night) {
    // Twin stone towers with open Gothic arches and illuminated main cables.
    const stone = 0x634b67
    const z = -12.8
    b.block(0,1.04,z-0.38,39,0.27,1.4,dark)
    b.face(0,1.32,z-0.36,39,0.048,0xf49867)
    for (const x of [-6.2,6.2]) {
      for (const dx of [-1,0,1]) {
        b.block(x+dx,-1.3,z,0.34,6.16,1.6,stone)
        b.face(x+dx-0.12,-0.41,z+0.008,0.053,5.13,0xcd8e7f)
      }
      b.block(x,3.79,z,2.38,0.89,1.6,stone)
      b.block(x,4.67,z+0.03,2.49,0.11,1.68,0xb88b82)
      b.block(x,0.42,z,2.42,0.58,1.68,stone)
      for (const side of [-1,1]) {
        const arch = x + side*0.5
        for (const dir of [-1,1]) {
          b.bar(arch+dir*0.34,3.16,arch,3.82,z+0.025,0.14,stone)
          b.bar(arch+dir*0.34,3.12,arch,3.76,z+0.04,0.033,0xda977f)
        }
        const cable = (j:number) => 1.86 + 2.82*(1-j/20)**2
        for (let j=0; j<20; j++) {
          const xx = x+j*side*0.31
          b.bar(xx,cable(j),xx+side*0.31,cable(j+1),z-0.16,0.045,0xc3968e)
          b.face(xx,1.31,z-0.18,0.017,cable(j)-1.31,stone)
          if (!(j%2)) lamp(xx,cable(j),z-0.09,0.045)
        }
        lamp(x+side,4.89,z,0.057)
      }
    }
    b.block(0,0,-2.89,19,0.2,0.34,0x423749)
    b.block(0,0.8,-2.9,19,0.067,0.075,0x493c54)
    for (let i=-40; i<=40; i++) b.face(i*0.236,0.18,-2.93,0.028,0.63,dark)
    for (const x of [-7.5,-3.45,3.45,7.5]) {
      b.block(x,0,-2.71,0.39,0.93,0.48,0x604153)
      b.block(x,0.91,-2.68,0.46,0.096,0.56,0xaa7464)
      b.block(x,1,-2.86,0.067,1.52,0.077,dark)
      b.block(x,2.47,-2.73,0.26,0.058,0.34,0xab6751)
      lamp(x,2.68,-2.79,0.157,0xffd98c)
      b.block(x,2.83,-2.69,0.35,0.056,0.44,dark)
    }
  }

  yard.add(b.mesh("Stoop • scenery", false), soft.mesh("Stoop • light spill", true))
  return yard
}
