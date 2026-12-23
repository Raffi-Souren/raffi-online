/**
 * Measure live browser draws in a named part of a smoke, without altering
 * gameplay or waiting for a second page. No screenshots inside a probe.
 * SwiftShader/Mesa timing is diagnostic only. Track work added at the
 * longest gap to separate newly compiled programs from scene changes.
 */
export async function frameProbe(page) {
  const handle = await page.evaluateHandle(async () => {
    const { gfx, getQuality } = await import('/world/engine/render.js')
    const { state, bus } = await import('/world/engine/state.js')
    const { info } = gfx.renderer
    const resources = () => ({
      programs: info.programs.length,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      heapBytes: performance.memory?.usedJSHeapSize,
      tier: gfx.quality.tier, district: state.district,
      room: state.interior?.id,
      heat: state.compliance.tier,
      x: Math.round(state.player.x), z: Math.round(state.player.z),
    })
    const start = resources(), startMs = performance.now(), startTime = state.time
    let previous = info.render.frame, worst = null, draws = 0, triangles = 0
    let district = state.district
    const gaps = [], districtChanges = [], saveUpdatesMs = []
    const offSaves = bus.on('saves-changed', () => saveUpdatesMs.push(performance.now() - startMs))
    const tasks = { over50: 0, worstMs: 0, loads: 0 }
    function measure(entries) {
      for (const entry of entries) {
        if (entry.entryType === 'resource') tasks.loads++
        if (entry.entryType === 'longtask') {
          tasks.over50++
          tasks.worstMs = Math.max(tasks.worstMs, entry.duration)
        }
      }
    }
    const observer = new PerformanceObserver(list => measure(list.getEntries()))
    observer.observe({ entryTypes: ['resource', 'longtask'] })
    function frame() {
      // A paused game and menu-only ticks are not samples of the 3D scene.
      if (info.render.frame !== previous && !state.paused) {
        const ms = state.stats.frameMs
        if (ms > 0) {
          gaps.push(ms)
          if (district !== state.district) {
            district = state.district
            districtChanges.push({ ms, ...resources() })
          }
          if (!worst || worst.ms < ms) worst = { ms, elapsedMs: performance.now() - startMs, ...resources() }
          draws = Math.max(draws, state.stats.drawCalls)
          triangles = Math.max(triangles, state.stats.triangles)
        }
      }
      previous = info.render.frame
      ticket = requestAnimationFrame(frame)
    }
    let ticket = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(ticket)
      measure(observer.takeRecords())
      observer.disconnect()
      offSaves()
      return {
        gpu: getQuality().gpuRenderer, start, end: resources(), worst, draws, triangles, gaps,
        tasks, districtChanges, saveUpdatesMs, wallMs: performance.now() - startMs, gameSeconds: state.time - startTime,
      }
    }
  })
  return async () => {
    try {
      const { gaps, ...stats } = await handle.evaluate(stop => stop())
      const count = gaps.length
      const sorted = gaps.sort((a, b) => a - b)
      const fps = values => values.length * 1000 / values.reduce((sum, ms) => sum + ms, 0)
      return {
        ...stats, count, over50: gaps.filter(ms => ms > 50).length,
        averageFps: count ? fps(sorted) : null,
        // Reciprocal of the mean frame time in the slowest one percent.
        onePercentLowFps: count >= 100 ? fps(sorted.slice(-Math.ceil(count / 100))) : null,
        medianMs: count ? sorted[Math.floor(count / 2)] : null,
        p99Ms: count >= 100 ? sorted[Math.ceil(.99 * count) - 1] : null,
      }
    } finally {
      await handle.dispose()
    }
  }
}
