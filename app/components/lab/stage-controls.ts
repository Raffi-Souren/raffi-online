/** Keep the Lab scrollable while the pointer is over a Three.js canvas. */
export function allowStageScroll(canvas: HTMLCanvasElement) {
  canvas.style.touchAction = "pan-y"
  // OrbitControls cancels wheel events. Skip its listener on a regular scroll
  // but let trackpad pinches (reported as Ctrl+wheel) reach the camera.
  const scroll = (event: WheelEvent) => {
    if (!event.ctrlKey) event.stopImmediatePropagation()
  }
  canvas.addEventListener("wheel", scroll, { capture: true, passive: true })
  return () => canvas.removeEventListener("wheel", scroll, true)
}
