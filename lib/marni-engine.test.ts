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
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    if (node.name === "marni") pickable = true
    assert.ok(node.matrixWorld.elements.every(Number.isFinite))
    const geometry: THREE.BufferGeometry = node.geometry
    const vertices = geometry.attributes.position.count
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
})
