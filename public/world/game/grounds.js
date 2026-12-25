/** Red Hook and the stadium, once the city is up: their paint, and the silos that listen to your radio. */
import { data } from '../engine/state.js'
import { buildGroundsPaint } from '../gen/grounds-paint.js'
import { initHarborMeter } from './harbor-meter.js'

export { harborMeterSnapshot, stepHarborMeter } from './harbor-meter.js'

export function initGrounds({ root, small, materials, reducedMotion }) {
  const paint = buildGroundsPaint(data.blocks.vertexLighting, { small })
  root.add(paint.group)
  const meter = initHarborMeter({ root, glow: materials.emissive, reducedMotion })
  return { paint: paint.group, meter }
}
