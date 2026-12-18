import assert from "node:assert/strict"
import { test } from "node:test"
import { PerspectiveCamera, Vector3 } from "three"
import { cheekSide, finishStroke } from "./marni-contact-engine"

test("petting follows the moving cheeks across phone and laptop camera angles", () => {
  for (const [width, height, fov] of [[390, 844, 85], [1280, 800, 34]]) {
    const camera = new PerspectiveCamera(fov, width / height, .012, 60)
    for (const [headX, depth] of [[.06, .62], [-.12, .98]]) {
      for (const [offset, expected] of [[-.2, -1], [-.05, -.5], [0, 0], [.05, .5], [.2, 1]]) {
        const point = new Vector3(headX + offset, .02, -depth).project(camera)
        const x = width * (point.x + 1) / 2
        const side = cheekSide(x, width, headX, depth, camera.projectionMatrix.elements[0])
        assert.ok(Math.abs(side - expected) < 1e-6)
      }
    }
  }
})

test("a small tap or a stroke ending on Marni counts, dragging off him does not", () => {
  assert.equal(finishStroke(3, -4, false), true)
  assert.equal(finishStroke(6, 0, false), false)
  assert.equal(finishStroke(-120, 88, false), false)
  assert.equal(finishStroke(-120, 88, true), true)
})
