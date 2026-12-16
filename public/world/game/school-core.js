/** Original field lessons. Each wall has its own sketch, assignment and
 * edition. Only points and paint choices persist, never pictures or HTML. */
export const INKS = ['#ff673d', '#ffe673', '#78e5cf', '#5487ff', '#f5efe1', '#171623']
export const CAPS = [9, 29, 62]
export const LESSONS = [
  {
    title: 'Five steps up', label: 'Stoop', names: ['5 UP', 'LANDING', 'STOOP'],
    lesson: 'Start with a place you know. Follow the edge of a Brooklyn stoop with your eye. Can you hear a bass line in those steps?',
    flip: 'Play the steps', study: 'Give each step a pitch. Now the treads tell you how long to hold each note. What would you call this record?',
    task: 'Join the stair corners. Pick a name for your piece.',
    path: [[102,350],[250,350],[250,241],[466,241],[466,132],[708,132],[708,84],[853,84]],
  },
  {
    title: 'The second pass', label: 'Rail', names: ['B-SIDE', 'SLIDE', 'FIFTY'],
    lesson: 'A skater and a printer both repeat a line. Mae lines up the second ink exactly over the first. What happens if you move it by a finger?',
    flip: 'Shift the ink', study: 'The orange edge gives the rail depth. Printers call the alignment registration. Try shifting only half your line to make the rail twist.',
    task: 'Hit the rail marks in two inks. Leave some of the first pass visible.',
    path: [[115,290],[246,175],[464,175],[682,175],[835,282]],
  },
  {
    title: 'Last stop, first issue', label: 'Turn', names: ['LOOP', 'HICKS', 'RETURN'],
    lesson: 'Design for two speeds. From a car, the end of Hicks reads as one big loop. What would make someone on foot stop for a closer look?',
    flip: 'Walk closer', study: 'The curve holds a row of tiny waves. Use a wide cap for the driver and hide a detail inside for the walker. This is the cover of your three-print set.',
    task: 'Use two cap sizes around the turn. Print your field sheet when you finish.',
    path: [[251,313],[291,167],[480,102],[669,167],[709,313]],
  },
]

export const MAX_POINTS = 3200
export function readEdition(raw) {
  try {
    const item = JSON.parse(raw)
    if (!item || !Number.isSafeInteger(item.issue) || item.issue < 1 || item.issue > 999999 ||
        ![0, 1, 2].includes(item.name) || !Array.isArray(item.strokes) || !item.strokes.length || item.strokes.length > 240) return null
    let count = 0
    for (const { ink, cap, points } of item.strokes) {
      if (!INKS[ink] || !CAPS[cap] || !Number.isInteger(ink) || !Number.isInteger(cap) ||
          !Array.isArray(points) || !points.length || points.length % 2) return null
      if ((count += points.length / 2) > MAX_POINTS ||
          points.some((n,i) => !Number.isInteger(n) || n < 0 || n > (i % 2 ? 480 : 960))) return null
    }
    return item
  } catch { return null }
}

// Undo and painting must never change the signed print before the next signature.
export function wallDraft(piece, { revise = false } = {}) {
  return {
    name: revise && piece ? piece.name : 0,
    issue: Math.min(999999, (piece?.issue || 0) + 1),
    strokes: revise && piece ? structuredClone(piece.strokes) : [],
  }
}

export function lessonProgress(index, strokes) {
  const marks = LESSONS[index].path.map(() => false)
  const inks = new Set(), caps = new Set()
  let count = 0
  for (const { ink, cap, points } of strokes) {
    inks.add(ink)
    caps.add(cap)
    count += points.length / 2
    for (let i = 0; i < points.length; i += 2) {
      LESSONS[index].path.forEach(([x,z], j) => {
        if ((points[i] - x) ** 2 + (points[i + 1] - z) ** 2 <= (22 + CAPS[cap] * .25) ** 2) marks[j] = true
      })
    }
  }
  const technique = index === 1 ? inks.size >= 2 : index === 2 ? caps.size >= 2 : true
  return { marks, count, passed: technique && marks.every(Boolean), technique }
}

export function lessonHint(index, { marks, technique }) {
  const left = marks.filter(mark => !mark).length
  if (left) return left + (left === 1 ? ' mark left' : ' marks left') + ' · ' + LESSONS[index].task
  if (technique) return ''
  return index === 1 ? 'Add another ink for credit.' : 'Try a second cap size for credit.'
}

export function wallSites(world) {
  return world.activityPlaces.filter(place => place.kind === 'mural')
}

export function muralContext(state, walls) {
  if (state.mode !== 'foot' || state.interior || state.mission.active) return null
  for (const site of walls) {
    const { x, z } = site.at
    const dx = state.player.x - x, dz = state.player.z - z
    if (dx * dx + dz * dz > 3.15 ** 2 || dx * Math.sin(site.yaw) + dz * Math.cos(site.yaw) < -1.9) continue
    return { x, z, radius: 3.15, kind: 'mural', key: 'E', label: 'PAINT', prompt: site.name.toUpperCase() + ' · SPRAY PAINT', target: site }
  }
  return null
}
