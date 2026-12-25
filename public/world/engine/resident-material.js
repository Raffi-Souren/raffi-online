/** Applied on cloned materials only. No rebake or additional texture download. */
import * as THREE from 'three'

// Print on the original garment in normalized bind space. A small, mipmapped
// swatch per design keeps fine borders stable at street distances.
const swatches = new Map()
const SOLIDS = { denim: 0x3c5978, rust: 0xa24431, forest: 0x285445, plum: 0x65405b }
function pigment(print, x, y) {
  if (print === 'vinyl' || print === 'patch') {
    const r = print === 'patch' ? 2.6 * Math.hypot(x - .133, y - .42) : Math.hypot(x, y - .424)
    if (r < .007) return 0x282334
    if (r < .036) return 0xe27946
    if (r < .106) return r > .097 || Math.abs(.068 - r) < .003 ? 0xc1ae88 : 0x1a1925
    return 0x455258
  }
  if (print === 'track') {
    const h = y - Math.min(Math.abs(x), .26) * .46
    return h > .42 ? 0x20435d : h > .398 ? 0xd7dfbc : h > .359 ? 0xd57443 : 0x175c65
  }
  if (print === 'courier' || print === 'work') {
    const band = Math.abs(y - .31)
    if (band < .014 || Math.abs(band - .039) < .005) return 0xe2d7ac
    return y < .31 ? 0x253646 : print === 'work' ? 0x496c76 : 0xca6530
  }
  if (print === 'rugby') return Math.abs(y - .429) < .059 ? 0xe2cdab : 0x713646
  if (print === 'tweed') return ((Math.floor(x * 48) + Math.floor(y * 48)) & 1) ? 0x414046 : 0x565355
  if (print === 'night') return y > .47 ? 0x3e3659 : 0x242230
  return SOLIDS[print]
}

function acquireSwatch(material, print) {
  if (!swatches.has(print)) {
    const n = SOLIDS[print] ? 1 : 128, pixels = new Uint8Array(n * n * 4)
    for (let i = 0; i < n * n; i++) {
      const color = pigment(print, (i % n + .5) / n - .5, (Math.floor(i / n) + .5) / n)
      pixels[i * 4] = color >> 16
      pixels[i * 4 + 1] = color >> 8
      pixels[i * 4 + 2] = color
      pixels[i * 4 + 3] = 255
    }
    const map = new THREE.DataTexture(pixels, n, n)
    map.name = print
    map.colorSpace = THREE.SRGBColorSpace
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    swatches.set(print, { map, refs: 0 })
  }
  const shared = swatches.get(print)
  shared.refs++
  material.addEventListener('dispose', function release() {
    material.removeEventListener('dispose', release)
    if (--shared.refs === 0) { shared.map.dispose(); swatches.delete(print) }
  })
  return shared.map
}

/** Brows lie on a face that already casts, so their own shadow never shows. */
export const castsShadow = ({ material }) => !/eyebrow/.test(material.name)

export function detailResident(mesh, dye = [1, 1, 1], print, near = true) {
  const { material, skeleton } = mesh
  if (!mesh.isSkinnedMesh || !material.isMeshStandardMaterial || !material.map) return
  if (!near && !print) return
  if (material.alphaTest > 0) {
    if (!near) return
    // Retain fine eyebrow and hair strands in the first few mip levels.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor *= texture2D(map, vMapUv, -0.25);')
    }
    material.customProgramCacheKey = () => 'world-resident-hair-1'
    return
  }
  if (!/baked skin and clothes/.test(material.name)) return
  const joints = ['spine_01', 'spine_02', 'spine_03', 'head'].map(name => skeleton.bones.findIndex(bone => bone.name === name))
  if (joints.includes(-1)) return
  // The open jacket has a separate lapel, so put a record patch to one
  // side instead of printing two halves across an open zip.
  const design = print === 'vinyl' && mesh.name === 'ari_body_clothing' ? 'patch' : print
  const swatch = design && mesh.geometry.hasAttribute('residentTop') && acquireSwatch(material, design)
  material.customProgramCacheKey = () => 'world-resident-fabric-2-' + near + '-' + !!swatch
  material.onBeforeCompile = shader => {
    if (swatch) shader.uniforms.streetPrint = { value: swatch }
    shader.uniforms.coatDye = { value: new THREE.Vector3(...dye) }
    shader.uniforms.bodyJoints = { value: new THREE.Vector4(...joints) }
    // Use existing skinning weights to keep the colour wash off hands and faces.
    const printVarying = swatch ? 'varying vec3 vStreetCloth;\n' : ''
    shader.vertexShader = (swatch ? 'attribute float residentTop; ' + printVarying : '') + 'uniform vec4 bodyJoints; varying vec2 vFabricFace;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      ${swatch ? 'vStreetCloth = vec3(position.x + .5, position.y, residentTop);' : ''}
      vec4 torso = vec4(equal(skinIndex, bodyJoints.xxxx))
                 + vec4(equal(skinIndex, bodyJoints.yyyy))
                 + vec4(equal(skinIndex, bodyJoints.zzzz));
      vFabricFace = vec2(dot(skinWeight, torso), dot(skinWeight, vec4(equal(skinIndex, bodyJoints.wwww))));
    `)
    // A bounded difference against the next mip brings back garment stitching,
    // eyes and lips without drawing light halos along dark edges.
    shader.fragmentShader = (swatch ? 'uniform sampler2D streetPrint; ' + printVarying : '') + 'uniform vec3 coatDye; varying vec2 vFabricFace;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        ${near ? `vec4 fabric = texture2D(map, vMapUv, -0.32);
        vec3 softColour = texture2D(map, vMapUv, 1.15).rgb;
        vec3 limit = fabric.rgb * 0.35;
        fabric.rgb += 0.26 * clamp(fabric.rgb - softColour, -limit, limit);
        ` : 'vec4 fabric = texture2D(map, vMapUv);'}
        ${swatch ? `
        vec3 ink = texture2D(streetPrint, vStreetCloth.xy).rgb;
        float value = dot(fabric.rgb, vec3(.2126, .7152, .0722));
        vec3 cloth = ink * coatDye * clamp(value * 6.2, .18, 1.65);
        fabric.rgb = mix(fabric.rgb, cloth, vStreetCloth.z);
        ` : 'fabric.rgb *= mix(vec3(1.), coatDye, smoothstep(.32, .92, vFabricFace.x));'}

        diffuseColor *= fabric;
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor -= 0.17 * vFabricFace.y;
      `)
  }
}
