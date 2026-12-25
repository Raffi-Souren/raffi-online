/** Shared by the authored coupe and the instanced fleet. Keep the existing
 * environment, lighting and damage pipeline. The pigment under a clear coat
 * returns more diffuse light than bare metal, especially on dark paints. */
export const PAINT_FINISH = `
  metalnessFactor = mix(.36, .13, vCrumple.w);
  roughnessFactor = mix(.17, .72, vCrumple.w);
`

// View-space normal and eye direction are available after normal_fragment_maps.
// Only the graded panes have alpha. Opaque quarter lights retain their backing.
export const GLASS_FINISH = `
  float rim = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  diffuseColor.a = mix(diffuseColor.a, 1., rim * rim * rim * .88);
  metalnessFactor = .055;
  roughnessFactor = .095;
`

// The unused shade of an unpainted pane is negative. No extra vertex buffer.
const finish = 'actorRegion.y < 0. ? -1. : (actorRegion.x >= 0. && actorRegion.x < 1.5 ? 1. : 0.)'

export function applyFleetFinish(shader) {
  if (!shader.fragmentShader) return
  if (shader.uniforms.uLowFill) {
    // Performance has no environment map on the fleet. Reflect the existing
    // sky, horizon and sun per vertex after the body has rolled and pitched.
    const varying = 'varying vec3 vCarReflection;\n'
    shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      float finish = ${finish};
      vCarReflection = vec3(0.);
      if (finish != 0.) {
        vec3 eyeRay = inverseTransformDirection(mvPosition.xyz, viewMatrix);
        vec3 reflected = reflect(eyeRay, lowNormal);
        float rim = 1. - clamp(dot(-eyeRay, lowNormal), 0., 1.);
        float sky = smoothstep(-.1, .13, reflected.y);
        float sun = pow(max(dot(reflected, uLowSun), 0.), 48.);
        float coat = finish < 0. ? .19 : .064;
        vCarReflection = coat * (uLowFill * (.15 + .85 * sky + 1.35 * rim * rim * rim) + uLowKey * sun);
      }
    `)
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += vCarReflection * (1. - vCrumple.w);
      #include <opaque_fragment>
    `)
  } else {
    const varying = 'varying float vCarFinish;\n'
    shader.vertexShader = varying + shader.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\nvCarFinish = ' + finish + ';')
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      if (vCarFinish > .5) { ${PAINT_FINISH} }
      if (vCarFinish < -.5) { ${GLASS_FINISH} }
    `)
  }
}
