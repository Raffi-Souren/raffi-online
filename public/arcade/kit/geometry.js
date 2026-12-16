// Keep the light atlas and object placement independent of tessellation.
// Only the room's drawing tools see these constructors. Three.js itself,
// the city, the games and the post-processing quads stay untouched.
globalThis.arcadeGeometry = function (T, quality) {
  const detail = quality.details
  const bevel = [0.024, 0.016, 0.012, 0.011][detail]
  const sides = [6, 8, 8, 9][detail]
  const sphere = [8, 10, 12, 12][detail]
  const ring = [12, 14, 16, 20][detail]
  const grid = [12, 14, 16, 20][detail]

  return {
    ...T,
    // BoxGeometry has the same six face groups in the same order as
    // RoundedBoxGeometry, so the baked patch on each face stays in place.
    RoundedBoxGeometry: function (w, h, d, segments, radius) {
      return radius < bevel
        ? new T.BoxGeometry(w, h, d)
        : new T.RoundedBoxGeometry(w, h, d, segments, radius)
    },
    // The plan uses 32+ sides for full-size stools and dials, 20 for
    // buttons and bottles, and 10 or fewer for screws and slender bars.
    CylinderGeometry: function (top, bottom, height, n) {
      const count = n >= 32 ? sides * 3 : n > 10 ? sides + 2 : sides
      return new T.CylinderGeometry(top, bottom, height, Math.min(n, count))
    },
    SphereGeometry: function (r) {
      return new T.SphereGeometry(r, sphere, sphere / 2 + 1)
    },
    TorusGeometry: function (r, tube) {
      return new T.TorusGeometry(r, tube, detail < 2 ? 4 : 5, ring)
    },
    TubeGeometry: function (path, n, r, radial, closed) {
      return new T.TubeGeometry(path, Math.min(grid, n), r, Math.min(radial, 4), closed)
    },
    // Curved CRT glass and draped fabric are grids. Flat labels remain
    // exactly two triangles, including single-pixel text and trim.
    PlaneGeometry: function (w, h, columns = 1, rows = 1) {
      return new T.PlaneGeometry(w, h, Math.min(columns, grid), Math.min(rows, grid))
    },
  }
}
