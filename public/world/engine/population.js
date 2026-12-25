/** Stable visual identities, independent of gameplay role and relationship state. */
import { Uint8BufferAttribute } from 'three'

let catalogPromise = null
const assignments = new Map()
const templates = new Map()
const sharedTextures = new Map()

/**
 * Separate the outer garment once in its normalized T-pose, before caching. Both
 * LODs combine skin, trousers and shirt in one indexed mesh. Follow joined
 * faces across UV seams to keep the sleeves separate from the arms inside.
 */
export function garmentSections(geometry) {
  const { attributes: { position }, index } = geometry
  const parts = new Int32Array(position.count)
  const seams = new Map()
  const root = i => {
    while (parts[i] !== i) { parts[i] = parts[parts[i]]; i = parts[i] }
    return i
  }
  for (let i = 0; i < parts.length; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].join(',')
    parts[i] = seams.get(key) ?? i
    seams.set(key, parts[i])
  }
  for (let t = 0; t < index.count; t += 3) {
    const a = root(index.getX(t))
    parts[root(index.getX(t + 1))] = a
    parts[root(index.getX(t + 2))] = a
  }
  // Find the sleeves in the outstretched arms of the bind pose.
  const section = new Map()
  for (let i = 0; i < parts.length; i++) {
    const y = position.getY(i)
    if (y > .52 && Math.abs(position.getX(i)) > .26) section.set(root(i), 'shirt')
  }
  // An overall bib or a long neckline may occupy the torso too. Exclude
  // the full connected piece whenever it runs to the legs, hands or crown.
  for (let i = 0; i < parts.length; i++) {
    const y = position.getY(i)
    if (y > .86) section.set(root(i), 'head')
    if (Math.abs(position.getX(i)) > .84) section.set(root(i), 'arm')
    if (y < -.15) section.set(root(i), 'legs')
  }
  const mask = new Uint8Array(position.count)
  for (let i = 0; i < parts.length; i++) {
    if (section.get(root(i)) === 'shirt') mask[i] = 1
  }
  return { mask, pieceAt: i => section.get(root(i)) }
}

// Broad ridges survive the low-detail mesh. Place a softer shadow in the
// valley below each fold instead of darkening a stripe around the waist.
const unit = value => Math.max(0, Math.min(1, value))
const ridge = d => unit(1 - d * d) ** 2

/** Shape the outer cloth once, in normalized bind coordinates. Vertices
 * duplicated at UV seams receive the same offset and the same shading. */
export function drapeTop(geometry, mask, top) {
  const { position, color } = geometry.attributes
  const shade = color ? color.clone() : new Uint8BufferAttribute(new Uint8Array(position.count * 3).fill(255), 3, true)
  // The tailored coat already has its own extra width above the waist.
  const coat = top?.longSleeves && top.id !== 'bedford-check'
  for (let i = 0; i < position.count; i++) {
    if (!mask[i]) continue
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const w = Math.abs(x)
    const body = unit((.26 - w) / .07) * unit((.63 - y) / .11)
    if (!body) continue
    // Tension runs diagonally from the armpit, then gathers on one hip.
    // Offset the front and back so the creases don't mirror each other.
    const side = z < 0 ? x : -x
    const pull = y - .35 - w * .83
    const gather = y - .146 + .37 * side - 1.3 * x * x
    const bias = unit(.6 + side * 2)
    const lip = ridge(pull / .067) + bias * ridge(gather / .05)
    const trough = ridge((pull + .064) / .053) + bias * ridge((gather + .05) / .046)
    const seam = ridge((w - .179) / .046)
    const ease = body * ((coat ? .082 : .025) + .044 * lip + .022 * ridge((y - .07) / .1))
    // The fronts of an open coat sit proud of the inset tee.
    const lining = top?.open && z > .025 ? unit((.087 - w) / .04) : 0
    const edge = lining * (1 - lining) * 4
    position.setXYZ(i, x * (1 + ease), y, z * (1 + ease * (1 - lining)) + .006 * body * edge)
    const light = 1 - body * (.225 * trough + .107 * seam + .12 * lining + .1 * edge)
    shade.setXYZ(i, shade.getX(i) * light, shade.getY(i) * light, shade.getZ(i) * light)
  }
  geometry.setAttribute('color', shade)
}

export function prepareClothing({ geometry, name, material }) {
  if (geometry.hasAttribute('residentTop')) return
  const { position } = geometry.attributes
  const { mask, pieceAt } = garmentSections(geometry)
  geometry.setAttribute('residentTop', new Uint8BufferAttribute(mask, 1))
  if (mask.includes(1)) {
    drapeTop(geometry, mask)
    material.vertexColors = true
  }

  if (name === 'ari_body_clothing' || name === 'inez_body_clothing') {
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i)
      if (name === 'ari_body_clothing') {
        // Ease both cuffs out over the coat, keep the palms inside the
        // hand grip and taper the hem instead of hiding the fingers.
        if (mask[i] || pieceAt(i) === 'arm') {
          const reach = Math.min(1, Math.max(0, (Math.abs(x) - .31) / .38))
          const tuck = Math.min(1, Math.max(0, (.38 - y) / .2))
          const cuff = mask[i] ? Math.sign(x) * Math.max(0, Math.abs(x) - .49) * .22 : 0
          position.setXY(i, x * (1 - tuck * .14) - cuff, y + .047 * reach)
        }
      } else if (mask[i] && y < .23) {
        // The skirt can poke through the blouse in the lower detail mesh.
        const widen = 1 + Math.min(.12, .85 * (.23 - y))
        position.setXYZ(i, x * widen, y, position.getZ(i) * widen)
      }
    }
  }
  if (name !== 'malik_body_clothing') return
  const fade = x => Math.max(0, Math.min(1, x))
  for (let i = 0; i < position.count; i++) {
    const piece = pieceAt(i)
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    if (piece === 'arm' && Math.abs(x) < .43) {
      // Taper under the sleeve. Fade by the cuff, well before the elbow.
      const f = fade((.43 - Math.abs(x)) / .155)
      position.setXYZ(i, x, y - (.02 + (y - .643) * .38) * f, z - (z + .014) * .48 * f)
    } else if (piece === 'head' && y < .71) {
      const f = fade((.71 - y) / .063 + (Math.abs(x) - .07) / .085)
      position.setXYZ(i, x * (1 - .54 * f), y - .036 * f, z * (1 - .25 * f))
    } else if (piece === 'shirt' && y > .5 && Math.abs(x) > .16) {
      const f = fade((.44 - Math.abs(x)) / .08)
      position.setXYZ(i, x, y + .014 * f * fade((y - .57) / .12), z + (z + .046) * .16 * f)
    } else if (piece === 'shirt' && y < .22) {
      // Keep the hem over the trousers through the stride.
      position.setZ(i, z * (1 + .15 * fade((.22 - y) / .1)))
    }
  }
}

/** Immutable cache entry: callers clone skeletons and own mutable materials/mixers. */
export async function loadPopulationTemplate(identityId, lod = 'near') {
  const catalog = await loadPopulation()
  if (!catalog.identities.some(identity => identity.id === identityId) && catalog.player?.id !== identityId) throw new Error(`Unknown population identity: ${identityId}`)
  if (!['near', 'far'].includes(lod)) throw new Error(`Unknown population detail: ${lod}`)
  const url = new URL(`../assets/population/${identityId}-${lod}.glb`, import.meta.url).href
  if (!templates.has(url)) {
    templates.set(url, Promise.all([
      import('../vendor/loaders/GLTFLoader.js'), import('../vendor/utils/meshopt_decoder.module.js'),
    ]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url))
      .then(template => {
        template.scene.traverse(object => {
          if (!object.isMesh) return
          if (identityId !== 'player' && object.name === identityId + '_body_clothing') prepareClothing(object)
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            const texture = material.map
            if (!texture?.name?.startsWith('population-tex-')) continue
            const existing = sharedTextures.get(texture.name)
            if (existing && existing !== texture) { material.map = existing; texture.dispose() }
            else sharedTextures.set(texture.name, texture)
          }
        })
        return template
      })
      .catch(error => { templates.delete(url); throw error }))
  }
  return templates.get(url)
}

export function loadPopulation() {
  if (!catalogPromise) catalogPromise = fetch(new URL('../data/population.json', import.meta.url)).then(response => {
    if (!response.ok) throw new Error('Could not load the curated population')
    return response.json()
  }).catch(error => { catalogPromise = null; throw error })
  return catalogPromise
}

function hash(text) {
  let value = 2166136261
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619)
  return value >>> 0
}

export function getPopulationIdentity(worldSeed, npcId, catalog) {
  if (!catalog?.identities?.length) throw new Error('A curated population catalog is required')
  const explicit = catalog.namedAssignments?.[npcId]
  if (explicit) return catalog.identities.find(identity => identity.id === explicit)
  const key = `${worldSeed}:${catalog.identities.map(identity => identity.id).join(',')}`
  if (!assignments.has(key)) {
    const order = [...catalog.identities]
    let random = hash(String(worldSeed) + ':population') || 1
    for (let i = order.length - 1; i > 0; i--) {
      random ^= random << 13; random ^= random >>> 17; random ^= random << 5
      const j = (random >>> 0) % (i + 1)
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    assignments.set(key, order)
  }
  const order = assignments.get(key), numeric = /^npc-(\d+)$/.exec(npcId || '')
  const index = numeric ? Number(numeric[1]) : hash(String(npcId || 'unassigned'))
  return order[index % order.length]
}

export function appearanceForActor(source, worldSeed, catalog) {
  const explicit = source.userData.appearanceId
  if (explicit) {
    const identity = catalog.identities.find(identity => identity.id === explicit)
    if (identity) return identity
  }
  const id = source.userData.npcId || source.userData.appearanceSeed || source.name
  // Important recurring hosts keep their faces throughout the neighborhood.
  const reserved = new Set(catalog.reservedConversationIdentities || [])
  const pool = /^npc-\d+$/.test(id || '') && reserved.size
    ? { ...catalog, identities: catalog.identities.filter(identity => !reserved.has(identity.id)) } : catalog
  return getPopulationIdentity(worldSeed, id, pool)
}
