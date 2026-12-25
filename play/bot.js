// In-page player. It presses real keys and real buttons, reads the game to decide
// what to press, and never writes to it. Everything runs in slices so the camera
// outside can take pictures along the way.
window.__bot = (() => {
  const { state, data, player, basis, missions, dialogue } = window.__M
  const W = window.RAFFI_WORLD, P = window.__pilot
  const down = new Set(), log = []
  const m = { drive: 0, walk: 0, presses: 0, clicks: 0, stuck: 0, heat: 0, busted: 0, hits: 0, lines: [], toasts: [] }
  const cost = { frames: 0, tris: [0], draws: [0] }
  let last = null, lastLine = '', lastToast = '', dents = 0, job = null
  const send = (code, type) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'KeyE' ? 'e' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code, bubbles: true, cancelable: true }))
  const set = (codes) => {
    for (const c of [...down]) if (!codes.includes(c)) { send(c, 'keyup'); down.delete(c) }
    for (const c of codes) if (!down.has(c)) { send(c, 'keydown'); down.add(c) }
  }
  const note = (t, extra = {}) => log.push({ t: +state.time.toFixed(1), what: t, ...extra })
  const text = (id) => document.getElementById(id)?.textContent?.trim() || ''
  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) {
      P.advance(1)
      const p = state.player, s = state.stats, tris = s.visibleTriangles ?? 0, draws = s.drawCalls ?? 0
      if (!state.interior) { cost.frames++; if (tris > cost.tris[0]) cost.tris = [tris, +p.x.toFixed(0), +p.z.toFixed(0)]; if (draws > cost.draws[0]) cost.draws = [draws, +p.x.toFixed(0), +p.z.toFixed(0)] }
      if (last) { const d = Math.hypot(p.x - last.x, p.z - last.z); if (d < 3) m[state.mode === 'vehicle' ? 'drive' : 'walk'] += d }
      last = { x: p.x, z: p.z }
      m.heat = Math.max(m.heat, state.compliance.tier)
      const hurt = player.vehicle?.damage || 0
      if (hurt > dents + 0.004) m.hits++
      dents = hurt
      const line = text('subtitle-text')
      if (line.length > lastLine.length || !line) lastLine = line
      else if (line !== lastLine) { if (lastLine.length > 8) m.lines.push(lastLine); lastLine = line }
      const t = document.querySelector('#toast.show, #toast:not(.hidden)')?.textContent?.trim() || ''
      if (t && t !== lastToast) m.toasts.push([+state.time.toFixed(0), t.slice(0, 120)])
      lastToast = t
    }
  }
  const tap = (code, n = 2) => { m.presses++; send(code, 'keydown'); frame(n); send(code, 'keyup'); frame(1) }
  const click = (sel) => { const el = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!el || el.disabled) return false; m.clicks++; el.click(); return true }
  const read = (max = 60) => { let n = 0; for (let i = 0; i < max && dialogue.isDialogueBlocking(); i++) { frame(30); tap('KeyE'); n++ } return n }
  const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const snap = () => W.missionSnapshot()
  const cars = () => { const me = player.vehicle; return [...W.trafficSnapshot().cars.filter((c) => c.active), ...W.pursuitSnapshot().active.filter((a) => a.kind === 'vehicle')].filter((c) => !me || dist(c, me) > 0.5) }
  // Named stopping conditions, so they can be asked for from outside the page.
  const when = {
    station: () => missions.stationOpen(),
    over: () => !snap().active,
    stop: (n) => (snap().completedPoints?.length || 0) > n,
    foot: () => !player.vehicle,
    talk: () => dialogue.isDialogueBlocking(),
    gig: () => !W.gig(),
    prompt: (re) => new RegExp(re, 'i').test(prompt()),
    wave: () => !!W.handoffsSnapshot?.()?.waving,
    air: () => { const h = W.handoffsSnapshot?.(); return !!h?.thrown && !h.landed },
    landed: () => { const h = W.handoffsSnapshot?.(); return !!h?.landed || !!h?.onTheGround },
    indoors: () => !!state.interior,
  }
  const met = (list) => !!list?.some(([name, arg]) => when[name](arg))
  const prompt = () => { const el = document.getElementById('interaction-prompt'); return el?.classList.contains('show') ? (text('interaction-label') || el.textContent.trim()) : '' }
  const DIRS = [[0, 1, ['KeyW']], [1, 1, ['KeyW', 'KeyD']], [1, 0, ['KeyD']], [1, -1, ['KeyD', 'KeyS']], [0, -1, ['KeyS']], [-1, -1, ['KeyS', 'KeyA']], [-1, 0, ['KeyA']], [-1, 1, ['KeyA', 'KeyW']]]
  function walkKeys(dx, dz) {
    const { fx, fz, rx, rz } = basis(), x = dx * rx + dz * rz, y = dx * fx + dz * fz, l = Math.hypot(x, y) || 1
    let best = DIRS[0], s = -9
    for (const d of DIRS) { const v = (d[0] * x + d[1] * y) / (Math.hypot(d[0], d[1]) * l); if (v > s) { s = v; best = d } }
    return best[2]
  }
  function densify(points) {
    const line = [points[0]]
    for (const p of points.slice(1)) { const a = line.at(-1), n = Math.max(1, Math.ceil(dist(a, p))); for (let i = 1; i <= n; i++) line.push({ x: a.x + (p.x - a.x) * i / n, z: a.z + (p.z - a.z) * i / n }) }
    return line
  }
  const points = (list) => list.map((p) => Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z })
  /** Walks through a list of points, or along the minimap's gold line to its pin. */
  function walk(path, { near = 1.2, run = true, until = null, max = 9000 } = {}) {
    let k = 0, from = { ...state.player }, still = 0, dodge = 0, side = 1, i = 0
    const list = path === 'pin' ? null : points(path)
    return () => {
      if (met(until)) return 'met'
      if (i++ > max) return 'timeout'
      const p = state.player, line = list || [...points(W.route().slice(1)), W.getWaypoint()].filter(Boolean)
      if (!line.length) return 'no pin'
      if (!list) { k = 0; while (k < line.length - 1 && (dist(line[k], p) < 2.2 || dist(line.at(-1), p) < 6)) k++ }
      const end = k >= line.length - 1, to = line[Math.min(k, line.length - 1)]
      const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz)
      if (d < (end ? near : Math.max(near, 1.6))) { if (end) return 'there'; k++; if (list) return }
      if (i % 30 === 29) { still = dist(p, from) < 0.5 ? still + 1 : 0; from = { x: p.x, z: p.z }; if (still >= 2) { dodge = 45; side = -side; m.stuck++; still = 0 } }
      let keys = dodge-- > 0 ? walkKeys(dz * side - dx * 0.4, -dx * side - dz * 0.4) : walkKeys(dx, dz)
      if (run && d > 1.8) keys = [...keys, 'ShiftLeft']
      if (dodge > 0 && dodge % 20 === 10) keys = [...keys, 'KeyK']
      set(keys)
    }
  }
  /** Drives a list of points, or the minimap's gold line, looking out for other cars. */
  function drive(path, { near = 6, limit = 21, until = null, stop = false, soft = 0, quiet = 0, max = 24000 } = {}) {
    const fixed = path !== 'pin', from0 = player.vehicle || state.player
    let route = fixed ? densify([{ x: from0.x, z: from0.z }, ...points(path)]) : null, to = fixed ? route.at(-1) : null
    let from = { ...state.player }, still = 0, back = 0, side = 1, d = 0, age = 0, shift = 0, brake = 99, i = 0, jams = 0, jam = null
    return () => {
      if (met(until)) return 'met'
      if (i++ > max) return 'timeout'
      const v = player.vehicle
      if (!v) return 'on foot'
      if (!fixed) { to = W.getWaypoint(); if (!to) return 'no pin' }
      if (dist(v, to) < near && (!stop || Math.abs(v.speed) < 1.5)) return 'there'
      if (!fixed && (age-- <= 0 || !route?.length)) { route = densify([{ x: v.x, z: v.z }, ...points(W.route().slice(1)), { x: to.x, z: to.z }]); d = 0; age = 90 }
      { let bk = d, bd = dist(route[d], v); for (let k = d + 1; k < Math.min(route.length, d + 46); k++) { const g = dist(route[k], v) - (k - d) * 0.22; if (g < bd) { bd = g; bk = k } } d = bk }
      const at = (k) => route[Math.min(route.length - 1, k)], ahead = at(d + Math.max(5, Math.round(v.speed * 0.45)))
      if (i % 6 === 1) {
        const see = 9 + v.speed * 1.5, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); shift = 0; brake = 99
        const seen = cars().map((c) => ({ f: (c.x - v.x) * fx + (c.z - v.z) * fz, s: (c.x - v.x) * fz - (c.z - v.z) * fx })).filter((c) => c.f > 1 && c.f < see && Math.abs(c.s) < 6)
        const inLane = seen.filter((c) => Math.abs(c.s) < 2.5).sort((a, b) => a.f - b.f)[0]
        if (inLane) { const clear = (s) => !seen.some((c) => Math.abs(c.s - (inLane.s + s * 3.6)) < 2.3), pick = (inLane.s > 0 ? [-1, 1] : [1, -1]).find(clear); if (pick) shift = inLane.s + pick * 3.7; else brake = Math.max(0, (inLane.f - 7) * 0.9) }
      }
      const aim = { x: ahead.x + shift * Math.cos(v.yaw), z: ahead.z - shift * Math.sin(v.yaw) }
      const steer = wrap(angleTo(v, aim) - v.yaw) * 3.4 - v.angularVel * 0.2
      let pace = limit
      for (let k = 2; k < 48; k += 2) { const a = at(d + k - 2), b = at(d + k + 4); if (a === b) break; const turn = Math.abs(Math.sin(angleTo(a, b) - v.yaw)); if (turn > 0.22) pace = Math.min(pace, Math.sqrt(28 / turn + Math.max(0, k - 6) * 13)) }
      pace = Math.min(pace, brake)
      if (stop) pace = Math.min(pace, Math.sqrt(Math.max(0, dist(v, to) - near * 0.6) * 9))
      if (quiet) pace = Math.min(pace, Math.sqrt(38 + Math.max(0, dist(v, to) - quiet) * 7))
      if (soft) pace = Math.min(pace, Math.sqrt(soft * soft + Math.max(0, dist(v, to) - near) * 9))
      // Stuck means two seconds of trying and going nowhere, not the first moments of a three-point turn.
      if (back > 0) { from = { x: v.x, z: v.z }; still = 0 }
      else if (i % 40 === 39) {
        still = dist(v, from) < 0.9 ? still + 1 : 0; from = { x: v.x, z: v.z }
        if (still >= (brake < 3 ? 9 : 4)) { jams = jam && dist(jam, v) < 12 ? jams + 1 : 0; jam = from; back = 70 + 45 * Math.min(4, jams); side = (steer > 0 ? 1 : -1) * (jams % 3 === 2 ? -1 : 1); m.stuck++; still = 0 }
      }
      const keys = []
      if (back-- > 0) keys.push('KeyS', side > 0 ? 'KeyD' : 'KeyA')
      else {
        if (steer > 0.28) keys.push('KeyA'); else if (steer < -0.28) keys.push('KeyD')
        if (v.speed < pace - 0.4) keys.push('KeyW'); else if (v.speed > pace + 1.2) keys.push('KeyS')
      }
      set(keys)
    }
  }
  const begin = (kind, path, opts) => { job = (kind === 'drive' ? drive : walk)(path, opts) }
  let each = null
  const go = (n) => { for (let i = 0; i < n; i++) { const r = job(); if (r) { set([]); frame(2); return r } each?.(); frame() } return 'going' }
  const board = () => { set([]); for (let i = 0; i < 4 && !player.vehicle; i++) { tap('KeyE', 3); frame(20) } return player.vehicle?.archetypeId || null }
  const leave = () => { for (let i = 0; i < 6 && player.vehicle; i++) { if (Math.abs(player.vehicle.speed) > 0.6) { set(['KeyS']); for (let k = 0; k < 120 && player.vehicle.speed > 0.5; k++) frame(); set([]) } tap('KeyE', 3); frame(20) } return !player.vehicle }
  const where = () => ({ x: +state.player.x.toFixed(1), z: +state.player.z.toFixed(1), t: +state.time.toFixed(1), room: state.interior?.id || null, ride: player.vehicle?.archetypeId || null, mph: player.vehicle ? Math.round(player.vehicle.speed * 2.237) : undefined, dents: player.vehicle ? +(player.vehicle.damage || 0).toFixed(2) : undefined, heat: state.compliance.tier, prompt: prompt(), job: snap().active, offered: snap().offered, say: text('subtitle-text').slice(0, 90), pin: W.getWaypoint()?.label })
  const stats = () => ({ time: +state.time.toFixed(1), ...m, cost, log })
  return { when, cost, set, tap, click, read, frame, begin, go, board, leave, snap, note, stats, where, dist, prompt, text, m, state, data, player, watch: (f) => { each = f } }
})()
