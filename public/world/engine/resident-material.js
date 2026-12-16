/** Near-rig detail, applied on cloned materials only. No rebake or additional texture download. */
import * as THREE from 'three'

export function detailResident(mesh, dye = [1, 1, 1]) {
  const { material, skeleton } = mesh
  if (!mesh.isSkinnedMesh || !material.isMeshStandardMaterial || !material.map) return
  if (material.alphaTest > 0) {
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
  material.customProgramCacheKey = () => 'world-resident-fabric-1'
  material.onBeforeCompile = shader => {
    shader.uniforms.coatDye = { value: new THREE.Vector3(...dye) }
    shader.uniforms.bodyJoints = { value: new THREE.Vector4(...joints) }
    // Use existing skinning weights to keep the colour wash off hands and faces.
    shader.vertexShader = 'uniform vec4 bodyJoints; varying vec2 vFabricFace;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec4 torso = vec4(equal(skinIndex, bodyJoints.xxxx))
                 + vec4(equal(skinIndex, bodyJoints.yyyy))
                 + vec4(equal(skinIndex, bodyJoints.zzzz));
      vFabricFace = vec2(dot(skinWeight, torso), dot(skinWeight, vec4(equal(skinIndex, bodyJoints.wwww))));
    `)
    // A bounded difference against the next mip brings back garment stitching,
    // eyes and lips without drawing light halos along dark edges.
    shader.fragmentShader = 'uniform vec3 coatDye; varying vec2 vFabricFace;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 fabric = texture2D(map, vMapUv, -0.32);
        vec3 softColour = texture2D(map, vMapUv, 1.15).rgb;
        vec3 limit = fabric.rgb * 0.35;
        fabric.rgb += 0.26 * clamp(fabric.rgb - softColour, -limit, limit);
        fabric.rgb *= mix(vec3(1.), coatDye, smoothstep(.32, .92, vFabricFace.x));
        diffuseColor *= fabric;
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor -= 0.17 * vFabricFace.y;
      `)
  }
}
