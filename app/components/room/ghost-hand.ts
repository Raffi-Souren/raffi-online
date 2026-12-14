import * as THREE from "three"

// Millimetres, back of the right hand towards the viewer. Each section is
// [centre x, height, depth, half-width, half-thickness]. Rounded tips and
// wider knuckles give each finger a slightly different profile.
type Section = [number, number, number, number, number]
function handGeometry() {
  const positions: number[] = [], indices: number[] = []
  const sides = 24
  function sweep(sections: Section[]) {
    for (let row = 0; row < sections.length; row++) {
      const [x, y, z, width, thickness] = sections[row]
      const first = positions.length / 3
      for (let j = 0; j < sides; j++) {
        const a = 2 * Math.PI * j / sides
        positions.push(x + width * Math.cos(a), y, z + thickness * Math.sin(a))
        if (!row) continue
        const k = first + j, next = first + (j + 1) % sides
        indices.push(k - sides, k, next, k - sides, next, next - sides)
      }
    }
  }
  sweep([
    [3, -87, -4, 18, 10], [3, -78, -3, 26, 14], [3, -69, -2, 29, 15],
    [2, -54, 0, 35, 17], [1, -37, 1, 40, 16], [0, -17, 2, 41, 14],
    [-1, -7, 3, 39, 12], [-3, 0, 3, 33, 10], [-6, 6, 3, 23, 7], [-9, 9, 3, 0, 0],
  ])
  sweep([
    [-21, -60, -3, 7, 6], [-27, -49, -3, 14, 11], [-32, -38, -4, 16, 13],
    [-41, -25, -5, 14, 11], [-53, -10, -7, 13, 10], [-57, -4, -8, 12, 9],
    [-62, 6, -9, 10, 9], [-64, 12, -11, 8, 8], [-65, 16, -12, 5, 5], [-65, 18, -12, 0, 0],
  ])
  for (const [x, y, length, spread, radius] of [
    [-28, -3, 75, -11, 10], [-9, 2, 82, -3, 10.2], [10, -1, 75, 6, 9.5], [28, -9, 62, 12, 8.7],
  ]) {
    sweep([
      [-0.22, 0.4], [-0.12, 1.08], [0, 1.04], [0.32, 0.9], [0.43, 0.95],
      [0.56, 0.86], [0.72, 0.8], [0.86, 0.78], [0.93, 0.68], [0.98, 0.42], [1, 0],
    ].map(([t, r]) => [x + spread * t, y + length * t, 3 - 10 * t * t, radius * r, radius * r]))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Draw in screen space so the fingertips stay at the point of contact at
// every camera FOV. A depth-only pass keeps overlapping fingers translucent
// just once, including when the wrist turns during a shot.
export function ghostHand(scene: THREE.Scene, redraw: () => void, reduced: boolean) {
  const uniforms = {
    centre: { value: new THREE.Vector2() }, scaleXY: { value: new THREE.Vector2() },
    turn: { value: new THREE.Matrix3() }, grasp: { value: 0 }, alpha: { value: 0 },
  }
  const geometry = handGeometry()
  const vertexShader = `
    uniform vec2 centre, scaleXY;
    uniform mat3 turn;
    uniform float grasp;
    varying vec3 n;
    varying float wrist;
    void main() {
      vec3 p = position;
      float bend = grasp * max(0., p.y) / 84.;
      p.y -= bend * bend * 12.;
      p.z -= bend * max(0., p.y) * .44;
      p.x *= 1. + .12 * bend;
      n = turn * vec3(normal.x, normal.y + .88 * bend * normal.z, normal.z);
      wrist = smoothstep(-87., -55., position.y);
      p = turn * p;
      gl_Position = vec4(centre + p.xy * scaleXY, -.82 - .001 * p.z, 1.);
    }`
  const fragmentShader = `
    uniform float alpha;
    varying vec3 n;
    varying float wrist;
    void main() {
      vec3 N = normalize(n);
      float edge = pow(1. - clamp(N.z, 0., 1.), 2.);
      float light = .5 + .5 * dot(N, vec3(-.54, .77, .34));
      vec3 ivory = mix(vec3(.54,.34,.23), vec3(1.,.88,.68), light);
      gl_FragColor = vec4(mix(ivory, vec3(1.,.96,.8), edge), alpha * wrist * (.39 + .15 * light + .52 * edge));
      #include <colorspace_fragment>
    }`
  const passes = [false, true].map((colorWrite, i) => {
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms, colorWrite, depthWrite: !colorWrite, transparent: true,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = mesh.visible = false
    mesh.renderOrder = 1000 + i
    scene.add(mesh)
    return mesh
  })
  const rotation = new THREE.Matrix4(), euler = new THREE.Euler()
  const point = new THREE.Vector2(), cursor = new THREE.Vector2()
  let mode: "pet" | "ball" | undefined
  let last = 0, released = Infinity, tilt = 0, recoil = false, automatic = false
  function cancel() {
    if (!mode) return
    mode = undefined
    for (const mesh of passes) mesh.visible = false
    redraw()
  }
  function touch(next: "pet" | "ball", x: number, y: number, angle: number) {
    if (mode !== next || released !== Infinity) cursor.set(x, y)
    mode = next
    point.set(x, y)
    tilt = angle
    released = Infinity
    automatic = recoil = false
    redraw()
  }
  function release(now: number, stroke = false, scratch = false) {
    if (!mode) return
    released = now
    automatic = stroke
    recoil = scratch
    redraw()
  }
  function draw(now: number, width: number, height: number) {
    if (!mode) return false
    const ball = mode === "ball"
    const t = Math.max(0, (now - released) / (reduced ? 110 : ball || recoil ? 360 : automatic ? 760 : 420))
    if (t >= 1) {
      cancel()
      return false
    }
    const follow = reduced ? 0 : THREE.MathUtils.smoothstep(t, 0, .8)
    const scale = THREE.MathUtils.clamp(height * .00086, .36, Math.min(.97, width / 650))
    const dx = point.x - cursor.x
    cursor.lerp(point, reduced ? 1 : 1 - Math.exp(-Math.max(0, now - last) / 26))
    last = now
    const sway = reduced ? 0 : THREE.MathUtils.clamp(-dx * .003, -.22, .22)
    const angle = (ball ? .56 + tilt - follow * .32 : .39 + sway + follow * .18)
    const x = cursor.x + scale * (ball ? 33 - follow * 15 : 32 + follow * (recoil ? 81 : automatic ? -130 : -23))
    const y = cursor.y + scale * (ball ? 63 - follow * 120 : 51 + follow * (recoil ? 106 : automatic ? 8 : 36))
    uniforms.centre.value.set(2 * x / width - 1, 1 - 2 * y / height)
    uniforms.scaleXY.value.set(2 * scale / width, 2 * scale / height)
    rotation.makeRotationFromEuler(euler.set(ball ? .12 - follow * .75 : -.16, -.22 + sway, angle, "ZXY"))
    uniforms.turn.value.setFromMatrix4(rotation)
    uniforms.grasp.value = ball ? .84 - .72 * follow : .35 + .26 * Math.sin(follow * Math.PI)
    uniforms.alpha.value = reduced ? 1 : 1 - THREE.MathUtils.smoothstep(t, .36, 1)
    for (const mesh of passes) mesh.visible = true
    return released !== Infinity || cursor.distanceToSquared(point) > .1
  }
  return { touch, release, cancel, draw }
}
