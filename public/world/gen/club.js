/** A long converted hall. Keep the open sightline from the door to the
 * decks, with a listening bar to the left and booths to the right. */
export function furnishClub(set, atlas, colliders) {
  const white = atlas.uv('white')
  const box = (x, y, z, w, h, d, color, lit = false, faces) => {
    const builder = lit ? set.emissive : set.opaque
    builder.box({ x, y, z, w, h, d, color, rect: white, faces, emissive: lit })
  }
  const solid = (x, z, w, d, height, tag) => colliders.push({ type: 'box', x, z, hx: w / 2, hz: d / 2, height, tag })
  const pool = (x, z, w, d, color) => set.alpha.plane({
    x, y: .061, z, w, d, rect: atlas.uv('warm-pool'), color, emissive: true,
  })
  const dark = '#211a29', coral = '#fc606c', ice = '#5ee5e0', honey = '#ffb760'
  // The underside vanishes in overhead views. A row of steel ribs carries
  // neon horseshoes over the dancers.
  box(0, 8.2, 5, 30, .2, 70, dark, false, ['down'])
  for (const x of [-14.6, 14.6]) {
    box(x, 4, 5, .8, 8, 68, '#583143')
    solid(x, 5, .8, 68, 8, 'interior-wall')
  }
  for (const z of [-28, 38]) {
    box(0, 4, z, 30, 8, .8, '#342735')
    solid(0, z, 30, .8, 8, 'interior-wall')
  }
  for (let n = 0; n < 9; n++) {
    const z = 32 - 7 * n
    const color = n % 3 ? '#cf3055' : '#258a96'
    box(0, 7.6, z, 28.4, .54, .5, dark)
    box(0, 7.28, z, 24, .08, .12, color, true)
    for (const s of [-1, 1]) {
      box(s * 14, 4, z, .4, 8, .7, dark)
      box(s * 13.76, 4, z, .05, 6.5, .1, color, true)
      box(s * 7.6, .044, z - 2, .07, .014, 4, color, true)
      pool(s * 5, z, 8, 9, color)
    }
  }
  // Broken parquet and warm floor inlays lead back to the door.
  for (let i = 0; i < 22; i++) {
    set.opaque.plane({ x: 0, y: .031, z: 15.5 + i, w: 4.1, d: .98, rect: white,
      color: i % 2 ? '#563442' : '#5d3945' })
  }
  for (let i = 0; i < 30; i++) {
    set.opaque.plane({ x: 0, y: .04, z: -14.5 + i, w: 14.7, d: .974, rect: white,
      color: i % 2 ? '#452939' : '#402438' })
  }
  for (const s of [-1, 1]) {
    box(s * 1.6, 1.8, 37.5, .12, 3.6, .12, ice, true)
    box(s * .78, 1.75, 37.51, 1.5, 3.5, .1, '#426675')
    box(s * .78, 1.72, 37.4, 1.12, .07, .15, honey, true)
    for (let i = 0; i < 7; i++) box(s * 1.5, .05, 18 + i * 2.8, .16, .012, .75, honey, true)
  }
  box(0, 3.6, 37.5, 3.32, .1, .12, ice, true)
  pool(0, 35, 7, 5, '#3aafac')
  // An upstairs listening gallery over the entrance. Rail posts catch
  // the warm strip below the lip when looking out from behind the decks.
  box(0, 4.36, 32, 28, .42, 10.8, '#341d33')
  box(0, 4.22, 26.56, 28, .07, .06, honey, true)
  box(0, 5.64, 26.72, 28, .085, .12, coral, true)
  for (let i = -13; i <= 13; i++) {
    box(i, 5.05, 26.72, .055, 1.16, .06, '#a77160')
    box(i, 6.28, 37.46, .22, 2.9, .1, i % 3 ? '#61234f' : '#18747c', true)
    if (i % 2) box(i, 3.96, 29, .38, .08, .38, honey, true)
  }
  // Upholstered banquettes, low tables and a lamp for each booth.
  for (const z of [-11, -4, 3, 10, 17, 24]) {
    pool(10.3, z, 5, 5, '#e69556')
    box(12.26, .22, z, 1.1, .44, 5.81, '#542136')
    box(13, .46, z, 2, .92, 5.8, '#b33653')
    box(13.8, 1.1, z, .6, 1.7, 5.8, '#852039')
    box(13.42, 1.96, z, .1, .08, 5.8, coral, true)
    solid(13, z, 2, 5.8, 2, 'banquette')
    set.opaque.cylinder({ x: 10.5, y: .48, z, r: .2, h: .96, seg: 8, color: dark })
    set.opaque.cylinder({ x: 10.5, y: 1, z, r: .85, h: .1, seg: 12, color: '#ac6953' })
    box(10.5, 1.22, z, .08, .34, .08, '#f2b575')
    set.emissive.cylinder({ x: 10.5, y: 1.42, z, r: .2, h: .23, seg: 8, color: honey, emissive: true })
    colliders.push({ type: 'circle', x: 10.5, z, r: .85, height: 1, tag: 'table' })
  }
  box(-10, .56, 6, 1.4, 1.12, 24, '#68333b')
  box(-10, 1.17, 6, 1.6, .12, 24, '#d78c63')
  box(-9.28, .98, 6, .06, .06, 24, honey, true)
  solid(-10, 6, 1.6, 24, 1.23, 'bar')
  for (const y of [1.4, 2.26, 3.12]) {
    box(-13.5, y, 6, .96, .1, 22, '#d07b46')
    box(-13.48, y + .06, 6, .7, .04, 22, honey, true)
    for (let i = 0; i < 48; i++) {
      const z = -4.5 + i * .44
      const h = .31 + .12 * (i % 3)
      const glass = ['#319895', '#c27933', '#7b344c', '#47956c'][i % 4]
      box(-13.34, y + .1 + h / 2, z, .22, h, .2, glass)
      box(-13.34, y + h + .17, z, .09, .16, .09, glass)
    }
  }
  // Three stepped strips, two platters, tonearms, faders and level meters.
  box(0, .6, -22, 8, 1.2, 2.4, '#3d2947')
  solid(0, -22, 8, 2.4, 1.2, 'dj-table')
  for (let i = 0; i < 3; i++) box(0, .3 + i * .33, -20.78, 7.7 - i, .045, .05, i === 1 ? ice : coral, true)
  box(0, 1.24, -22, 7.98, .08, 2.4, '#a2abb2')
  for (const s of [-1, 1]) {
    const x = s * 1.27
    box(x, 1.34, -22.4, 1.55, .12, 1.32, '#373443')
    for (const [y, r, color] of [[1.425, .59, '#c6b8a8'], [1.46, .53, '#181722'], [1.49, .18, coral]]) {
      set.opaque.cylinder({ x, y, z: -22.4, r, h: .04, seg: 20, color })
    }
    box(x + .44 * s, 1.54, -22.6, .055, .05, .73, honey, true)
    for (let i = 0; i < 6; i++) {
      box(s * .17, 1.32, -22.8 + i * .14, .19, .04, .07, i > 3 ? coral : ice, true)
    }
    for (const x of [5.9, 8.1]) {
      box(x * s, 2.4, -22, 2, 4.8, 2, '#2d2736')
      solid(x * s, -22, 2, 2, 4.8, 'speaker')
      for (const y of [1.2, 3.5]) {
        for (const [r, tint, depth] of [[.86, '#9b777a', 0], [.78, '#141423', .015], [.32, '#52455d', .03]]) {
          for (let i = 0; i < 12; i++) {
            const point = (k, radius) => ({ x: s * x + Math.cos(k * Math.PI / 6) * radius, y: y + Math.sin(k * Math.PI / 6) * radius, z: -20.97 + depth })
            set.opaque.quad([point(i, .01), point(i, r), point(i + 1, r), point(i + 1, .01)], tint, white)
          }
        }
      }
    }
  }
  pool(0, -18.5, 17, 9, '#377e93')
  // A stacked graphic equaliser across the stage, with a gap for the booth.
  for (let i = -22; i <= 22; i++) {
    const h = 1 + 3 * Math.abs(Math.sin(i * .44)) + Math.cos(i * 1.9)
    box(i * .57, 1.6 + h / 2, -27.48, .26, h, .08, Math.abs(i) % 4 ? '#b52d5b' : '#258e98', true)
  }
  box(0, 6.55, -27.4, 26, .08, .07, honey, true)
}
