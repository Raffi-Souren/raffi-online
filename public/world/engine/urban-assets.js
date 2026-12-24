/** Small local CC0 surface palette; provenance lives beside the runtime assets. */
import * as THREE from 'three'
import { data } from './state.js'
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js'

const SURFACE_ROOT = new URL('../assets/materials/urban/', import.meta.url)

// Each photographic material needs independent repeat/mip borders. Keeping
// four tiles in a2D sheet let pavement bleed into asphalt at distant mip levels.
function surfaceArray(packed) {
  const size = packed.image.width / 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const pixels = new Uint8Array(size * size * 4 * 4)
  for (let layer = 0; layer < 4; layer++) {
    context.drawImage(packed.image, (layer % 2) * size, Math.floor(layer / 2) * size, size, size, 0, 0, size, size)
    const source = context.getImageData(0, 0, size, size).data
    for (let y = 0; y < size; y++) pixels.set(source.subarray((size-y-1)*size*4,(size-y)*size*4), (layer*size*size+y*size)*4)
  }
  const texture = new THREE.DataArrayTexture(pixels, size, size, 4)
  texture.colorSpace = packed.colorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  packed.dispose()
  return texture
}

// Keep a valid texel for every material layer while a quality upgrade loads.
// Shared uniforms update already compiled shaders, including shadow variants.
function detailMap(loader, file, pixel) {
  const fallback = new THREE.DataArrayTexture(new Uint8Array([...pixel, ...pixel, ...pixel, ...pixel]), 1, 1, 4)
  fallback.needsUpdate = true
  const uniform = { value: fallback }
  let request
  function load() {
    request ??= loader.loadAsync(new URL(file, SURFACE_ROOT).href).then(packed => {
      packed.colorSpace = THREE.NoColorSpace
      uniform.value = surfaceArray(packed)
      fallback.dispose()
    }).catch(error => {
      request = null // A later tier change can retry just this map.
      throw error
    })
    return request
  }
  return { uniform, load }
}

/** Load the shared photographic sheets, then annotate existing atlas UV cells.
 * Geometry continues to use the same atlas and the same merged city meshes. */
export async function prepareUrbanSurfaces(atlas, tier) {
  urbanSignSources.length = 0
  atlas.signSources = urbanSignSources
  const loader = new THREE.TextureLoader()
  const normal = detailMap(loader, 'normal.webp', [128, 128, 255, 255])
  const roughness = detailMap(loader, 'roughness.webp', [192, 192, 192, 255])
  const white = atlas.uv('white')
  const [config, albedo, paint] = await Promise.all([
    fetch(new URL('surfaces.json', SURFACE_ROOT)).then((response) => {
      if (!response.ok) throw new Error('Urban material palette unavailable')
      return response.json()
    }),
    loader.loadAsync(new URL('albedo.webp', SURFACE_ROOT).href),
    atlas.uv('crosswalk') === white ? null : loader.loadAsync(new URL('crosswalk.webp', SURFACE_ROOT).href).catch(() => null),
    ...(tier === 'performance' ? [] : [normal.load(), roughness.load()]),
  ])
  albedo.colorSpace = THREE.SRGBColorSpace
  const maskSize = atlas.canvas.width
  const maskData = new Uint8Array(maskSize * maskSize * 4)
  const atlasContext = atlas.canvas.getContext('2d')
  const cellSize = 256
  const tint = new THREE.Color()
  const entries = []
  for (const [name, definition] of Object.entries(data.blocks.facades)) {
    if (definition.pattern !== 'brick') continue
    tint.set(definition.base)
    const max = Math.max(tint.r, tint.g, tint.b, 0.001)
    const rgb = [tint.r, tint.g, tint.b].map((value) => Math.sqrt(value / max))
    entries.push({ names: ['wall/' + name, 'flat/' + name], slot: 0, tint: rgb })
  }
  entries.push({ names: ['road', 'roof-tar'], slot: 1, tint: [1, 1, 1] })
  // Asphalt normally has a white tint. Reserve a zero blue channel to
  // read coverage from the existing atlas instead, in both city shaders.
  entries.push({ names: ['crosswalk'], slot: 1, tint: [1, 1, 0] })
  entries.push({ names: ['sidewalk'], slot: 2, tint: [1, 1, 1] })
  // Same aggregate and normal as the walk. A zero blue tint flags the
  // lighter cut edge, just as it flags lane paint on the asphalt layer.
  entries.push({ names: ['curb'], slot: 2, tint: [1, 1, 0] })
  entries.push({ names: ['cobble'], slot: 3, tint: [1, 1, 1] })
  for (const entry of entries) for (const name of entry.names) {
    const rect = atlas.uv(name)
    if (rect === white) continue
    for (let py = 0; py < cellSize; py++) for (let px = 0; px < cellSize; px++) {
      const p = ((maskSize - 1 - rect.py - py) * maskSize + rect.px + px) * 4
      maskData[p] = Math.round((entry.slot + 1) / 4 * 255)
      maskData[p + 1] = Math.round(entry.tint[0] * 255)
      maskData[p + 2] = Math.round(entry.tint[1] * 255)
      maskData[p + 3] = Math.round(entry.tint[2] * 255)
    }
    if (name === 'crosswalk') {
      const { px, py } = rect
      atlasContext.save()
      atlasContext.fillStyle = '#000'
      atlasContext.fillRect(px, py, cellSize, cellSize)
      // Four-pixel black gutters keep adjacent signs out of the mips.
      if (paint) {
        atlasContext.drawImage(paint.image, px + 4, py + 4, 248, 248)
        paint.dispose()
      } else {
        atlasContext.fillStyle = '#ddd'
        const step = 248 / 12
        for (let i = 0; i < 12; i++) atlasContext.fillRect(px + 4 + (i + .25) * step, py + 19, step / 2, 218)
      }
      atlasContext.restore()
      continue
    }
    // Low tier gets the same authored surface identities in its existing atlas.
    const x = (entry.slot % 2) * 1024
    const y = Math.floor(entry.slot / 2) * 1024
    atlasContext.drawImage(albedo.image, x, y, 1024, 1024, rect.px, rect.py, cellSize, cellSize)
  }
  const mask = new THREE.DataTexture(maskData, maskSize, maskSize, THREE.RGBAFormat)
  mask.flipY = false
  mask.colorSpace = THREE.NoColorSpace
  mask.minFilter = mask.magFilter = THREE.NearestFilter
  mask.generateMipmaps = false
  // Alpha stores a material tint channel; do not premultiply it into the mask.
  mask.premultiplyAlpha = false
  mask.needsUpdate = true
  atlas.texture.needsUpdate = true
  atlas.urbanSurfaces = {
    albedo: surfaceArray(albedo), normal: normal.uniform, roughness: roughness.uniform, mask,
    // A failed mid-game upgrade leaves its usable flat fallback in place.
    ensureDetail: () => Promise.allSettled([normal.load(), roughness.load()]),
    scales: new THREE.Vector4(...config.materials.map((material) => material.metersPerRepeat)),
  }
  return atlas.urbanSurfaces
}

/** Compose the selected texture set into the existing physical city shader. */
export function applyUrbanSurfaceShader(shader, surfaces) {
  if (!surfaces) return
  Object.assign(shader.uniforms, {
    uSurfaceAlbedo: { value: surfaces.albedo }, uSurfaceNormal: surfaces.normal,
    uSurfaceRoughness: surfaces.roughness, uSurfaceMask: { value: surfaces.mask },
    uSurfaceScales: { value: surfaces.scales },
  })
  shader.vertexShader = 'varying vec3 vUrbanNormal;\n' + shader.vertexShader
  shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', `
    #include <worldpos_vertex>
    vUrbanNormal = normalize(mat3(modelMatrix) * normal);
  `)
  shader.fragmentShader = /* glsl */ `
    uniform highp sampler2DArray uSurfaceAlbedo, uSurfaceNormal, uSurfaceRoughness;
    uniform sampler2D uSurfaceMask;
    uniform vec4 uSurfaceScales;
    varying vec3 vUrbanNormal;
    vec2 urbanUV;
    float urbanSlot;
    vec4 urbanMaterial;
    vec3 urbanTangent;
    vec3 urbanBitangent;
    float stoneSeed(vec2 cell) {
      vec3 p = fract(cell.xyx * vec3(.1031, .11369, .13787));
      p += dot(p, p.yzx + 19.19);
      return fract((p.x + p.y) * p.z);
    }
    // The source tile is six bricks wide by sixteen courses. Key the
    // firing colour to individual bricks, with brighter lime on the base
    // courses where moisture evaporates. Preserve the photographed mortar.
    vec3 weatherBrick(vec3 rgb, vec2 uv, float height, float detail) {
      vec2 bond = uv * vec2(6.0, 16.0);
      float row = floor(bond.y);
      float fired = stoneSeed(vec2(floor(bond.x + .5 * mod(row, 2.0)), row)) - .5;
      float dust = 1.0 - smoothstep(.12, 1.3 + .29 * sin(uv.x * 3.1), height);
      float salt = smoothstep(.10, .34, rgb.g) * dust;
      vec3 stain = vec3(1.0) + fired * vec3(.29, .23, .19) - vec3(.19, .13, .10) * dust;
      return rgb * mix(vec3(1.0), stain, detail) + vec3(.060, .053, .044) * (detail * salt);
    }
    // Expansion joints align with every sixth small paving stone in the
    // scan. Fade their contrast before the line falls below a screen pixel.
    vec3 streetStone(vec3 rgb, vec2 uv, bool curb, float height, float detail, float footprint) {
      vec2 slab = uv * (curb ? .6 : 1.0);
      vec2 edge = abs(fract(slab + .5) - .5);
      float gap = min(edge.x, edge.y);
      float grain = stoneSeed(floor(slab));
      float wear = clamp((rgb.g - .18) * 4.6, -.5, .5);
      float joint = 1.0 - smoothstep(.002, .011 + footprint * .45, gap);
      joint *= 1.0 - smoothstep(.006, .045, footprint);
      float repair = .94 + .14 * grain;
      if (curb) {
        // Winter grit stains the gutter. Scuffs break up the polished lip.
        float lip = smoothstep(.155, .218, height);
        float chips = stoneSeed(floor(uv * 15.0));
        repair *= mix(.63, 1.33, lip) + .31 * wear + .26 * (chips - .5);
        rgb *= vec3(1.06, 1.04, 1.0);
      } else {
        repair += .17 * wear;
      }
      return rgb * (1.0 + (repair - 1.0 - .43 * joint) * detail);
    }
    vec4 urbanSample(highp sampler2DArray channel) {
      return texture(channel, vec3(urbanUV, urbanSlot));
    }
  ` + shader.fragmentShader
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
    #include <map_fragment>
    urbanMaterial = texture2D(uSurfaceMask, vMapUv);
    urbanSlot = clamp(floor(urbanMaterial.r * 4.0 - 0.01), 0.0, 3.0);
    float urbanScale = urbanSlot < 0.5 ? uSurfaceScales.x : urbanSlot < 1.5 ? uSurfaceScales.y : urbanSlot < 2.5 ? uSurfaceScales.z : uSurfaceScales.w;
    vec3 axis = abs(vUrbanNormal);
    if (axis.y > max(axis.x, axis.z)) {
      urbanTangent = vec3(1.0, 0.0, 0.0);
      urbanBitangent = vec3(0.0, 0.0, -sign(vUrbanNormal.y));
    } else if (axis.x > axis.z) {
      urbanTangent = vec3(0.0, 0.0, -sign(vUrbanNormal.x));
      urbanBitangent = vec3(0.0, 1.0, 0.0);
    } else {
      urbanTangent = vec3(sign(vUrbanNormal.z), 0.0, 0.0);
      urbanBitangent = vec3(0.0, 1.0, 0.0);
    }
    urbanUV = vec2(dot(vSurfaceWorld, urbanTangent), dot(vSurfaceWorld, urbanBitangent)) / urbanScale;
    vec2 texel = fwidth(urbanUV);
    if (urbanMaterial.r > 0.1) {
      vec3 albedo = diffuse * urbanSample(uSurfaceAlbedo).rgb;
      float footprint = max(texel.x, texel.y);
      float detail = 1.0 - smoothstep(.035, .15, footprint);
      if (urbanSlot == 2.0) {
        diffuseColor.rgb = streetStone(albedo, urbanUV, urbanMaterial.a == 0.0, vSurfaceWorld.y, detail, footprint);
      } else if (urbanSlot == 0.0) {
        diffuseColor.rgb = weatherBrick(albedo, urbanUV, vSurfaceWorld.y, detail) * urbanMaterial.gba;
      } else if (urbanSlot == 1.0 && urbanMaterial.a == 0.0) {
        // The city map already contains the baked mask here. Keep the road's
        // world-space aggregate, wetness and normals underneath the paint.
        diffuseColor.rgb = mix(albedo, vec3(.74, .72, .65), diffuseColor.r);
      } else {
        diffuseColor.rgb = albedo * urbanMaterial.gba;
      }
    }
  `)
  shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', /* glsl */ `
    #include <roughnessmap_fragment>
    if (urbanMaterial.r > 0.1) roughnessFactor = urbanSample(uSurfaceRoughness).g;
  `)
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `
    #include <normal_fragment_maps>
    if (urbanMaterial.r > 0.1) {
      vec3 surfaceNormal = urbanSample(uSurfaceNormal).xyz * 2.0 - 1.0;
      surfaceNormal.xy *= 0.7;
      vec3 worldNormal = normalize(urbanTangent * surfaceNormal.x + urbanBitangent * surfaceNormal.y + normalize(vUrbanNormal) * surfaceNormal.z);
      normal = normalize(mat3(viewMatrix) * worldNormal);
    }
  `)
}

// Match the authored silhouette and collider while the two optional LODs
// stream in. Share one closed, rolled-rim profile across all placements.
function binStandIn() {
  const profile = [[0, 0], [.28, 0], [.32, .87], [.36, .88], [.36, .93],
    [.31, .96], [.09, .99], [.08, 1.04], [0, 1.04]]
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 12)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x818785, roughness: .62, metalness: .45 }))
  mesh.castShadow = mesh.receiveShadow = true
  mesh.userData.urbanProp = true
  return mesh
}

/** Register every collider synchronously in the original order. The returned
 * loader upgrades the visuals only, so a late or missing bin can't change a run. */
export function addUrbanProps(scene, collision, loader = new GLTFLoader()) {
  addUrbanSigns(scene)
  const placements = (data.world.heroProps || []).filter((prop) => prop.asset === 'metal-trash-can')
  if (!placements.length) return async () => {}
  const standIn = binStandIn()
  const bins = placements.map(placement => {
    const object = new THREE.LOD()
    object.name = `urban-prop:${placement.id}`
    for (const distance of [0, 16]) object.addLevel(new THREE.Group().add(standIn.clone()), distance, 0.12)
    object.position.set(placement.x, placement.y || 0, placement.z)
    object.rotation.y = placement.yaw || 0
    scene.add(object)
    collision?.add({ type: 'circle', x: placement.x, z: placement.z, r: 0.36, height: 1.04, tag: placement.id })
    return object
  })

  return async () => {
    const loaded = await Promise.all([0, 1].map(async lod => {
      const url = new URL(`../assets/props/metal-trash-can-lod${lod}.glb`, import.meta.url)
      const gltf = await loader.loadAsync(url.href).catch(() => null)
      if (!gltf) return false // Keep the stand-in at this distance.
      gltf.scene.traverse(child => {
        if (!child.isMesh) return
        child.castShadow = child.receiveShadow = true
        child.userData.urbanProp = true
        for (const map of [child.material.map, child.material.normalMap, child.material.roughnessMap]) if (map) map.anisotropy = 4
      })
      for (const bin of bins) bin.levels[lod].object.clear().add(gltf.scene.clone(true))
      return true
    }))
    if (loaded.every(Boolean)) {
      standIn.geometry.dispose()
      standIn.material.dispose()
    }
  }
}

/** Text is rasterized at the actual sign aspect, so letters have the same
 * proportions on a narrow awning as they do on the main record-store fascia. */
function addUrbanSigns(scene) {
  const sources = urbanSignSources
  const cache = new Map()
  for (const source of sources) {
    const key = [source.text,source.w,source.h,source.color].join(':')
    let material = cache.get(key)
    if (!material) {
      const canvas = document.createElement('canvas')
      canvas.width = 1024; canvas.height = Math.max(40, Math.round(1024 * source.h / source.w))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = source.color; ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#e8dbb8'
      ctx.font = `600 ${Math.round(canvas.height*0.72)}px Arial, sans-serif`
      ctx.fillText(source.text,canvas.width/2,canvas.height*0.54,canvas.width*0.9)
      const map = new THREE.CanvasTexture(canvas)
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
      material = new THREE.MeshStandardMaterial({map,roughness:0.84,name:'Painted shop sign: '+source.text})
      cache.set(key,material)
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(source.w,source.h),material)
    mesh.name = 'shop-sign:'+source.text; mesh.position.set(source.x,source.y,source.z)
    mesh.rotation.y = source.yaw; mesh.receiveShadow = true
    scene.add(mesh)
  }
}

// Geometry records only small placements; all sign instances are added after
// the city has been assembled and before the first interactive frame.
export const urbanSignSources = []
