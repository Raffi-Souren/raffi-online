import * as THREE from "three"
import { canUnzip, readStoopFile, STOOP_FILES, unzip, type StoopFile } from "./stoop-fighter-file"
import { createStoopSkeleton, type StoopSkeleton } from "./stoop-rig"

/** Colour, surface normals, and shade/roughness/metal; the fourth glows. */
export type StoopSheets = (THREE.Texture | null)[]

const parsed = new Map<number, StoopFile>()
/** A few fighters stay unpacked so rounds and rematches start at once. */
export function keepStoopFile(id: number, file: StoopFile) {
  parsed.delete(id)
  parsed.set(id, file)
  if (parsed.size > 5) parsed.delete(parsed.keys().next().value as number)
}
export const stoopFile = (id: number) => parsed.get(id)

const coming = new Map<number, Promise<StoopFile>>()
export function fetchStoopFile(id: number): Promise<StoopFile> {
  const ready = parsed.get(id)
  if (ready) return Promise.resolve(ready)
  let load = coming.get(id)
  if (!load) {
    // A stalled response body must also let the illustrated fight take over.
    const controller = new AbortController()
    const deadline = setTimeout(() => controller.abort(), 15_000)
    load = (async () => {
      if (!canUnzip()) throw new Error("This browser keeps the illustrated fight")
      const reply = await fetch(`/arcade/stoop/${STOOP_FILES[id]}.bin`, { signal: controller.signal })
      if (!reply.ok || !reply.body) throw new Error(`Fighter ${id} did not arrive`)
      const file = readStoopFile(await unzip(reply.body))
      keepStoopFile(id, file)
      return file
    })().finally(() => {
      clearTimeout(deadline)
      coming.delete(id)
    })
    coming.set(id, load)
  }
  return load
}

export function disposeStoopSheets(sheets: StoopSheets) {
  for (const texture of sheets) {
    if (!texture) continue
    texture.dispose()
    if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close()
  }
}

export async function readStoopSheets(file: StoopFile): Promise<StoopSheets> {
  // Wait for every decoder so a bad sheet cannot strand a later bitmap.
  const results = await Promise.allSettled(file.images.map(async (bytes, i) => {
    if (!bytes.length) return null
    const image = await createImageBitmap(new Blob([bytes as BlobPart], { type: "image/webp" }), { colorSpaceConversion: "none", premultiplyAlpha: "none" })
    return sheet(image, i)
  }))
  const sheets = results.map(result => result.status === "fulfilled" ? result.value : null)
  const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected")
  if (failure) {
    disposeStoopSheets(sheets)
    throw failure.reason
  }
  return sheets
}

export function sheet(image: ImageBitmap | THREE.DataTexture["image"], slot: number) {
  const map = "data" in image ? new THREE.DataTexture(image.data as Uint8Array, image.width, image.height) : new THREE.Texture(image)
  map.flipY = false
  map.colorSpace = slot === 0 || slot === 3 ? THREE.SRGBColorSpace : THREE.NoColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = slot === 0 ? 6 : 3
  map.needsUpdate = true
  return map
}

// Skin, cloth, hair and glass share one physically based material; "surface"
// says how much of each a point is.
const varyings = `
  varying vec4 vSurface;
  varying float vShade;
  varying vec3 vRest;`
const surfaces = `
  uniform float uTime;
  uniform vec3 uLining;
  uniform float uChecks;
  vec3 stoopGrain = vec3( 0.0, 1.0, 0.0 );
  float stoopGloss( vec3 h, vec3 grain, float shift, float power ) {
    float along = dot( h, grain ) + shift;
    return pow( max( 1.0 - along * along, 0.0 ), power );
  }
  void RE_Direct_Stoop( const in IncidentLight light, const in vec3 at, const in vec3 normal, const in vec3 eye, const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight seen ) {
    PhysicalMaterial own = material;
    own.specularColor *= 1.0 - vSurface.z * 0.8;
    RE_Direct_Physical( light, at, normal, eye, coat, own, seen );
    float lit = dot( normal, light.direction );
    float front = saturate( lit );
    vec3 albedo = BRDF_Lambert( material.diffuseColor );
    // Light travels under skin: the edge of the shadow turns warm, thin parts glow.
    vec3 under = vec3( saturate( ( lit + 0.42 ) / 1.42 ), saturate( ( lit + 0.16 ) / 1.16 ), saturate( ( lit + 0.09 ) / 1.09 ) ) - front;
    seen.directDiffuse += light.color * albedo * max( under, 0.0 ) * vec3( 1.0, 0.62, 0.5 ) * vSurface.x;
    // Cloth catches light on its fuzz at a glancing angle.
    float edge = pow( 1.0 - saturate( dot( normal, eye ) ), 3.0 );
    seen.directDiffuse += light.color * ( albedo + 0.012 ) * edge * saturate( lit * 0.7 + 0.3 ) * vSurface.y * 0.9;
    // Hair shines across its strands: a clean band and a deeper, coloured one.
    vec3 h = normalize( light.direction + eye );
    float open = saturate( lit * 0.75 + 0.25 );
    seen.directSpecular += light.color * open * vSurface.z * ( 0.035 * stoopGloss( h, stoopGrain, 0.08, 90.0 ) + ( albedo * 0.9 + 0.004 ) * stoopGloss( h, stoopGrain, -0.12, 22.0 ) );
    seen.directDiffuse += light.color * albedo * ( open - front ) * vSurface.z * 0.7;
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Stoop`

export interface StoopLook {
  time: THREE.IUniform<number>
}

function dye(file: StoopFile, sheets: StoopSheets, look: StoopLook, lined: boolean, side: THREE.Side) {
  const [map = null, normalMap = null, orm = null, glow = null] = sheets
  const material = new THREE.MeshStandardMaterial({
    map, normalMap, aoMap: orm, roughnessMap: orm, metalnessMap: orm, emissiveMap: glow, side,
    roughness: orm ? 1 : .7, metalness: orm ? 1 : 0, emissive: glow ? 0xffffff : 0, emissiveIntensity: 2.1,
  })
  // The sheets follow glTF's convention, where green points up the picture.
  material.normalScale.set(1, -1)
  material.aoMapIntensity = .9
  const [color, checks] = file.header.lining
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: look.time, uLining: { value: new THREE.Color(color) }, uChecks: { value: checks } })
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
  attribute vec4 surface;
  attribute float shade;${varyings}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vSurface = surface;
  vShade = shade;
  vRest = position;`)
    // Cloth that hangs over a leg wins against it, so a stride never pokes through.
    if (lined) shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
  vec4 stoopOver = projectionMatrix * ( mvPosition + vec4( 0.0, 0.0, 0.022, 0.0 ) );
  gl_Position.z = stoopOver.z / stoopOver.w * gl_Position.w;`)
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${varyings}`)
      .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>${surfaces}`)
      .replace("#include <map_fragment>", `#include <map_fragment>${lined ? `
  if ( ! gl_FrontFacing ) {
    vec2 cell = step( 0.5, fract( vec2( vRest.x + vRest.z, vRest.y ) * uChecks ) );
    diffuseColor.rgb = uLining * ( uChecks > 0.0 ? 1.0 - 0.36 * ( cell.x + cell.y ) : 1.0 );
  }` : ""}
  diffuseColor.rgb *= mix( 0.45, 1.0, vShade );`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  #ifdef USE_NORMALMAP_TANGENTSPACE
    stoopGrain = normalize( tbn[ 1 ] + 1e-6 );
  #endif`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  totalEmissiveRadiance *= 0.86 + 0.14 * sin( uTime * 2.6 + vRest.y * 7.0 );`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= mix( 0.35, 1.0, vShade );
  reflectedLight.indirectSpecular *= vShade * vShade * ( 1.0 - vSurface.z * 0.75 );
  #ifdef USE_AOMAP
    reflectedLight.directDiffuse *= mix( 1.0, ambientOcclusion, 0.55 );
    reflectedLight.directSpecular *= mix( 1.0, ambientOcclusion, 0.8 );
  #endif`)
  }
  material.customProgramCacheKey = () => `stoop-${lined}`
  return material
}

export interface StoopModel {
  id: number
  file: StoopFile
  skeleton: StoopSkeleton
  mesh: THREE.SkinnedMesh
  look: StoopLook
  /** Height of the lowest point above the fighter's own ground. Hems and
   * tails count only when somebody is lying on them. */
  sole(everything: boolean): number
  dispose(): void
}

export function createStoopModel(id: number, file: StoopFile, sheets: StoopSheets = []): StoopModel {
  const { header } = file
  const skeleton = createStoopSkeleton(header)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.BufferAttribute(file.position, 3))
  geometry.setAttribute("normal", new THREE.BufferAttribute(file.normal, 3, true))
  geometry.setAttribute("uv", new THREE.BufferAttribute(file.uv, 2, true))
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(file.joints, 4))
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(file.weights, 4, true))
  geometry.setAttribute("surface", new THREE.BufferAttribute(file.kind, 4, true))
  geometry.setAttribute("shade", new THREE.BufferAttribute(file.shade, 1, true))
  geometry.setIndex(new THREE.BufferAttribute(file.index, 1))
  const look: StoopLook = { time: { value: 0 } }
  const materials: THREE.Material[] = []
  let start = 0
  header.runs.forEach((count, i) => {
    if (!count) return
    geometry.addGroup(start * 3, count * 3, materials.length)
    materials.push(dye(file, sheets, look, i === 2, i ? THREE.DoubleSide : THREE.FrontSide))
    start += count
  })
  const mesh = new THREE.SkinnedMesh(geometry, materials)
  mesh.name = header.name
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  skeleton.loose.add(mesh)
  mesh.bind(new THREE.Skeleton(skeleton.bones, skeleton.inverses), new THREE.Matrix4())

  const { hull, joints, weights, position } = file
  const rows = new Float32Array(skeleton.bones.length * 4)
  const m = new THREE.Matrix4()
  const body = hull.filter(i => joints[i * 4] < header.bones.length)
  function sole(everything: boolean) {
    // Only the height matters, so only the second row of each bone is needed.
    skeleton.root.updateMatrixWorld(true)
    const ground = skeleton.root.position.y
    skeleton.bones.forEach((bone, i) => {
      const e = m.multiplyMatrices(bone.matrixWorld, skeleton.inverses[i]).elements
      rows.set([e[1], e[5], e[9], e[13] - ground], i * 4)
    })
    const count = everything ? header.vertices : body.length
    let low = Infinity
    for (let h = 0; h < count; h++) {
      const i = everything ? h : body[h], x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2]
      let at = 0
      for (let k = 0; k < 4; k++) {
        const w = weights[i * 4 + k]
        if (!w) continue
        const r = joints[i * 4 + k] * 4
        at += w * (rows[r] * x + rows[r + 1] * y + rows[r + 2] * z + rows[r + 3])
      }
      if (at < low) low = at
    }
    return low / 255
  }
  return {
    id, file, skeleton, mesh, look, sole,
    dispose() {
      geometry.dispose()
      materials.forEach(x => x.dispose())
      disposeStoopSheets(sheets)
      mesh.skeleton.dispose()
    },
  }
}
