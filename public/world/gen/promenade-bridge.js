// Match the paired pointed arches in the room window. Everything joins
// the Heights opaque mesh, including the cables and their hangers.
export function buildPromenadeBridge(b, atlas, bridge) {
  const { at: { x }, deckY, keepout } = bridge
  const end = keepout.minZ, span = keepout.maxZ - end
  const towers = [keepout.maxZ - span * 0.25, keepout.maxZ - span * 0.7]
  // The promenade passes the approach at z = -440. Keep the abutment on
  // the water side of its rail so this landmark needs no street collider.
  const start = keepout.maxZ - 12, length = start - end
  const stone = '#b58a6b', cap = '#d5b693', iron = '#465564'
  const deck = (y, w, h, color, rect) => b.box({ x, y, z: (start + end) / 2, w, h, d: length, color, rect })
  deck(deckY, 23, 1.6, iron)
  deck(deckY + 0.96, 22, 0.32, '#f6e8d8', atlas.uv('road'))
  deck(deckY - 1, 23.4, 0.42, '#8e9da0')

  for (const z of [start - 6, end + 6]) {
    const landing = (y, h, w, d, color) => b.box({
      x, z, y, w, d, h, color, faces: ['east', 'west', 'north', 'south', 'up'],
    })
    landing(deckY / 2 - 2, deckY + 4, 24, 11.8, '#966f56')
    landing(deckY - 2, 2, 26, 12.5, cap)
    landing(deckY + 2.3, 4.6, 25, 12.2, stone)
    landing(deckY + 4.8, 0.6, 26, 12.6, cap)
  }

  for (const z of towers) {
    const block = (dx, y, w, h, d, color) => b.box({
      x: x + dx, y, z, w, h, d, color,
      faces: ['east', 'west', 'north', 'south', 'up'],
    })
    block(0, deckY / 2 - 2, 27, deckY + 4, 10, '#947660')
    block(0, deckY - 2, 28, 2, 11, cap)
    for (const dx of [-11, 0, 11]) {
      block(dx, deckY + 20, 3.6, 40, 7.2, stone)
      block(dx, deckY + 4, 4.6, 7, 8, '#a27d63')
      block(dx, deckY + 8, 4.8, 1, 8.2, cap)
      block(dx, deckY + 42.8, 4.2, 3, 7.8, stone)
      block(dx, deckY + 44.5, 4.7, 0.6, 8.1, cap)
    }
    block(0, deckY + 39, 25.6, 4, 7.2, stone)
    block(0, deckY + 41.2, 27, 0.9, 8, cap)
    // Extrude a lancet opening on each side of the middle pier.
    for (const offset of [-5.5, 5.5]) for (const side of [-1, 1]) {
      const point = (u, v, dz) => ({ x: x + offset + side * u, y: deckY + v, z: z + dz })
      const profile = [[0, 36.9], [2.1, 33], [3.25, 29], [3.7, 24]]
      for (let i = 1; i < profile.length; i++) {
        const [u, v] = profile[i - 1], [s, t] = profile[i]
        for (const dz of [-3.6, 3.6]) {
          const face = [point(u, v, dz), point(s, t, dz), point(s, 37, dz), point(u, 37, dz)]
          b.quad(side * dz > 0 ? face : face.reverse(), stone)
        }
        const soffit = [point(u, v, -3.6), point(s, t, -3.6), point(s, t, 3.6), point(u, v, 3.6)]
        b.quad(side > 0 ? soffit : soffit.reverse(), '#8b6952')
      }
    }
  }

  // Flat ribbons are visible from either shore. Continuous slopes avoid
  // stepping the cables with tall boxes and keep the span cheap at distance.
  for (const side of [-1, 1]) {
    const edge = (y, z) => ({ x: x + side * 11, y, z })
    const cable = (a, b0, c, d) => {
      b.quad([a, b0, c, d], iron)
      b.quad([d, c, b0, a], iron)
    }
    const anchors = [start, ...towers, end]
    for (let span = 0; span < 3; span++) {
      const count = span === 1 ? 18 : 9
      const height = t => deckY + (span === 1 ? 41 - 100 * t * (1 - t) : 4 + 37 * (span === 0 ? t : 1 - t) ** 2)
      const at = i => anchors[span] + (anchors[span + 1] - anchors[span]) * i / count
      for (let i = 0; i < count; i++) {
        const z = at(i), next = at(i + 1)
        const y = height(i / count), top = height((i + 1) / count)
        cable(edge(y, z), edge(top, next), edge(top + 0.64, next), edge(y + 0.64, z))
        if (i) cable(edge(deckY, z), edge(deckY, z - 0.36), edge(y + 0.2, z - 0.36), edge(y + 0.2, z))
      }
    }
  }
}
