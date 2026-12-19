/** Stable visual identities, independent of gameplay role and relationship state. */
let catalogPromise = null
const assignments = new Map()
const templates = new Map()
const sharedTextures = new Map()

/**
 * Fit the sports polo once in its normalized T-pose, before caching. Both
 * LODs combine skin, trousers and shirt in one indexed mesh. Follow joined
 * faces across UV seams to keep the sleeves separate from the arms inside.
 */
function fitSportsPolo({ attributes: { position }, index }) {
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
  // Each section has an unambiguous anchor at the crown, hands or ribs.
  const section = new Map()
  for (let i = 0; i < parts.length; i++) {
    const y = position.getY(i)
    if (y > .86) section.set(root(i), 'head')
    if (Math.abs(position.getX(i)) > .8) section.set(root(i), 'arm')
    if (y > .25 && y < .45) section.set(root(i), 'shirt')
  }
  const fade = x => Math.max(0, Math.min(1, x))
  for (let i = 0; i < parts.length; i++) {
    const piece = section.get(root(i))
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
          if (object.name === 'malik_body_clothing') fitSportsPolo(object.geometry)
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
