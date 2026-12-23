/**
 * Bedford Street across from B-Side, at runtime (rules in odettes-core.js).
 * The walls, tables and stands are city; this owns what gets carried in and
 * out: umbrellas, chairs, flowers, crates and the delivery truck by day, tied
 * canvas, painted gates and bags at night. Never more than two meshes and a
 * truck, and none of it adds or moves a static solid.
 */
import * as THREE from 'three'
import { bus, currentHour, data, state } from '../engine/state.js'
import { MeshBuilder } from '../gen/builder.js'
import { buildSigns } from '../gen/odettes-paint.js'
import { dayThings, nightThings } from '../gen/odettes.js'
import { makeVehicle } from '../gen/vehicles.js'
import { blockAt, distanceTo, maySwap, sameBlock } from './odettes-core.js'

let deps, landmark, signs, bounds
let things = null, truck = null, shown = null
let fresh = true, steps = 0

/** `completed()` is the save's finished jobs. `root` holds the city, `scene` the cars and people in it. */
export function initOdettes(options) {
  deps = options
  landmark = data.world.landmarks.find(({ id }) => id === 'odettes')
  if (!landmark) return
  const { rows, works, yard } = landmark.frontage, [first] = rows
  bounds = { minX: first.x - first.bayWidth / 2, maxX: works.x + works.w / 2, minZ: works.z - works.d / 2, maxZ: yard.ground.z + yard.ground.d / 2 }
  const want = blockAt(currentHour(), deps.completed())
  signs = buildSigns(landmark, data.blocks.vertexLighting, { small: deps.small, repainted: want.repainted })
  deps.root.add(signs.mesh)
  dress(want)
  // Another save can be another chapter. Put it right before anybody looks.
  for (const event of ['start', 'save-loaded']) bus.on(event, () => { fresh = true })
}

function dress(want) {
  if (want.when !== shown?.when) {
    const { blocks, vehicles, world } = data
    things?.removeFromParent()
    things?.geometry.dispose()
    const builder = new MeshBuilder(blocks.vertexLighting, deps.atlas)
    ;(want.when === 'day' ? dayThings : nightThings)({ opaque: builder }, deps.atlas, landmark.frontage)
    things = new THREE.Mesh(builder.build(), deps.materials.opaque)
    things.name = 'bedford-' + want.when
    things.castShadow = things.receiveShadow = true
    deps.root.add(things)
    signs.show(want.when)
    truck?.removeFromParent()
    truck?.geometry.dispose()
    truck = null
    if (want.when === 'day') {
      const at = landmark.frontage.yard.truck
      truck = makeVehicle(vehicles, 'delivery-truck', 'early-bird', deps.materials.actor, deps.atlas, blocks.vertexLighting)
      truck.name = 'Early Bird'
      truck.position.set(at.x, 0.03, at.z)
      truck.rotation.y = at.yaw
      // A street actor, so cars and people go around it. Nobody has the keys.
      deps.scene.add(truck)
    }
  }
  signs.repaint(want.repainted)
  shown = want
}

/** On the fixed step. The clock is only read twice a second; nothing here needs better. */
export function stepOdettes() {
  if (!signs || (++steps % 30 && !fresh)) return
  const want = blockAt(currentHour(), deps.completed())
  if (!sameBlock(shown, want)) {
    if (!maySwap({ fresh, indoors: !!state.interior, distance: distanceTo(bounds, state.player) })) return
    dress(want)
  }
  fresh = false
}

/** Read-only, for smokes. */
export const odettesSnapshot = () => shown && { ...shown, truck: !!truck?.parent, meshes: [signs.mesh, things].filter(mesh => mesh?.parent).map(({ name }) => name) }
