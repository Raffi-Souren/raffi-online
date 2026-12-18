import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { bake } from "../app/components/room/kit"
import { marni } from "../app/components/room/marni"

test("Zoom Out starts with valid baked geometry and material maps for Marni", () => {
  const root = new THREE.Group()
  const cat = marni(root)
  bake(root, ["marni"])
  cat.pose(0, false)
  root.updateMatrixWorld(true)
  let pickable = false
  let triangles = 0, groom = 0
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    if (node.material.userData.fur) {
      groom++
      assert.equal(node.castShadow, false)
    } else if (node.name === "marni") pickable = true
    assert.ok(node.matrixWorld.elements.every(Number.isFinite))
    const geometry: THREE.BufferGeometry = node.geometry
    const vertices = geometry.attributes.position.count
    triangles += (geometry.index?.count ?? vertices) / 3
    assert.ok(vertices > 0)
    if (geometry.index) assert.ok(geometry.index.array.every((i) => i < vertices))
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      assert.equal(attribute.count, vertices, name)
      assert.ok(attribute.array.every(Number.isFinite), name)
    }
    // A callback passed as a texture used to throw inside Three's map transform.
    const material: THREE.Material = node.material
    assert.ok(material.isMaterial)
    for (const [name, value] of Object.entries(material)) {
      if (value != null && (name === "map" || name.endsWith("Map"))) {
        assert.ok(value instanceof THREE.Texture, `${material.type}.${name} must be a texture`)
      }
    }
  })
  assert.ok(pickable, "the model must still respond to petting after batching")
  assert.ok(groom > 0)
  assert.ok(triangles <= 150000, `Marni has ${triangles} triangles`)
})

test("Marni follows a stroke across both cheeks, settles on release and stays still with reduced motion", () => {
  const cat = marni(new THREE.Group())
  const head = cat.head
  cat.pose(1000, true)
  const rest = head.position.clone(), facing = head.quaternion.clone()
  cat.touch(-1)
  cat.pose(1250, false)
  assert.ok(head.position.x < rest.x)
  cat.touch(1)
  cat.pose(1500, false)
  assert.ok(head.position.x > rest.x)
  cat.touch(null)
  cat.pose(2500, false)
  assert.ok(Math.abs(head.position.x - rest.x) < 0.00001)
  cat.pet({ at: 2500, until: 5500, mood: "purr", strokes: 1 })
  cat.pose(3000, false)
  assert.ok(head.rotation.z > 0.3)
  cat.touch(1)
  cat.pose(3100, true)
  assert.deepEqual(head.position, rest)
  assert.ok(head.quaternion.angleTo(facing) < 1e-6)
})
