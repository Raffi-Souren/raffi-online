/**
 * Bent bodywork on the GPU. Both kinds of car use it: the pooled fleet reads
 * each car's six places from a small texture, the authored near model from two
 * uniforms. Where and how far comes from game/crumple-core.js.
 *
 * ends = front left, front right, rear left, rear right.
 * rest = left flank, right flank, front bumper, rear bumper (0 on, 1 hanging, 2 gone).
 * half = half the car's width and length.
 */
export const CRUMPLE_VERTEX = `
float crumpleEnd(vec3 p, vec4 ends, vec2 half2) {
  float u = p.z / half2.y, left = smoothstep(-.55, .55, p.x / half2.x);
  return u > 0. ? mix(ends.y, ends.x, left) * smoothstep(.3, 1., u) : mix(ends.w, ends.z, left) * smoothstep(.3, 1., -u);
}
float crumpleFlank(vec3 p, vec4 rest, vec2 half2) {
  float s = p.x / half2.x;
  return (s > 0. ? rest.x : rest.y) * smoothstep(.3, .92, abs(s)) * (1. - smoothstep(.34, .8, abs(p.z / half2.y)));
}
// Sheet metal buckles; the roof and the glass above the belt barely move.
vec3 crumpleBody(vec3 p, vec4 ends, vec4 rest, vec2 half2) {
  float end = crumpleEnd(p, ends, half2), flank = crumpleFlank(p, rest, half2);
  if (end + flank < .004) return p;
  float low = 1. - .88 * smoothstep(1.05, 1.45, p.y);
  float fold = sin(p.x * 8.3 + p.y * 6.1 + 1.) * sin(p.z * 9.7 + p.x * 4.9);
  float way = p.z > 0. ? 1. : -1.;
  float u = abs(p.z / half2.y);
  vec3 q = p;
  q.z -= way * end * low * (.5 + .16 * fold);
  // The lid rides up in a ridge ahead of the glass, and the nose hangs.
  float lid = smoothstep(.58, .84, p.y) * low;
  q.y += end * lid * .24 * (1. - smoothstep(0., .22, abs(u - .74)));
  q.y -= end * (1. - lid) * .07 * smoothstep(.8, 1., u);
  q.x -= sign(p.x) * low * (flank * (.23 + .1 * fold) + end * .06 * smoothstep(.4, 1., abs(p.x / half2.x)));
  q += vec3(fold, fold * .7, fold * .5) * low * .05 * (end + flank);
  return q;
}
vec3 crumpleNormal(vec3 n, vec3 p, vec4 ends, vec4 rest, vec2 half2) {
  float bent = crumpleEnd(p, ends, half2) + crumpleFlank(p, rest, half2);
  if (bent < .004) return n;
  return normalize(n + bent * vec3(
    sin(p.z * 9.7 + p.y * 5.), .55 * sin(p.x * 8.3 + p.z * 7.1), sin(p.x * 7.7 - p.y * 8.4)) * .75);
}
// A bumper swings down off one end, then it is gone.
vec3 crumpleBumper(vec3 p, float state, float side, vec2 half2) {
  if (state < .5) return p;
  if (state > 1.5) return vec3(0., .3, sign(p.z) * half2.y * .5);
  float arm = p.x + side * half2.x * .8;
  return p - vec3(0., side * arm * .3, 0.) + vec3(0., 0., sign(p.z) * abs(arm) * .05);
}
`

/** Scraped paint: primer and bare metal in streaks, soot over the worst of it. */
export const CRUMPLE_FRAGMENT = `
if (vCrumple.w > .01) {
  vec2 cell = floor(vec2(vCrumple.z * 7. + vCrumple.x * 5., vCrumple.y * 34.));
  float grain = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  float fleck = fract(sin(dot(floor(vCrumple.xyz * 21.).xy + floor(vCrumple.z * 21.), vec2(39.346, 11.135))) * 24634.6345);
  float bare = smoothstep(1. - .5 * vCrumple.w, 1.02 - .3 * vCrumple.w, grain) * .75 + step(1. - .16 * vCrumple.w, fleck) * .5;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .335, .35), min(bare, .9));
  diffuseColor.rgb *= 1. - .42 * vCrumple.w;
}
`

export const bodyEnds = (body, out = [0, 0, 0, 0]) => {
  for (let i = 0; i < 4; i++) out[i] = body ? body.zones[i] : 0
  return out
}
