// World-space depressions shared by the asphalt material and its reflection.
// The large basins and finer broken edges stay put as the camera moves.
export const PUDDLES = /* glsl */ `
float basinLevel(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(0.1031, 0.11369, 0.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
float basinNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(basinLevel(cell), basinLevel(cell + vec2(1.0, 0.0)), f.x),
             mix(basinLevel(cell + vec2(0.0, 1.0)), basinLevel(cell + 1.0), f.x), f.y);
}
float puddleMask(vec2 worldXZ) {
  vec2 p = worldXZ + vec2(137.4, 57.2);
  float basin = basinNoise(p * vec2(0.51, 0.79));
  float grit = basinNoise(mat2(2.13, -1.46, 1.46, 2.13) * p);
  return smoothstep(0.42, 0.64, basin * 0.76 + grit * 0.24);
}
`
