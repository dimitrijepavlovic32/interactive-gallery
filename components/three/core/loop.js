/*
 * requestAnimationFrame loop with simple frame pacing.
 *
 * The engine can ask for a target frame rate depending on interaction state.
 * This loop skips frames until enough time has passed, then sends a capped delta
 * to the simulation so movement stays time-based without huge jumps after tab
 * switches or debugger pauses.
 *
 * The loop does not know about Three.js objects. It only owns timing, start, stop,
 * and target FPS, which keeps the render logic inside the engine.
 */
export const createLoop = (tick) => {
  let frameId = null
  let last = performance.now()
  let targetFps = 60
  let minFrameMs = 1000 / targetFps

  const step = (now) => {
    const elapsed = now - last
    if (elapsed < minFrameMs) {
      frameId = requestAnimationFrame(step)
      return
    }

    const delta = Math.min(elapsed / 1000, 0.12)
    last = elapsed > minFrameMs * 2 ? now : now - (elapsed % minFrameMs)
    tick(delta)
    frameId = requestAnimationFrame(step)
  }

  const start = () => {
    if (frameId !== null) return
    last = performance.now()
    frameId = requestAnimationFrame(step)
  }

  const stop = () => {
    if (frameId === null) return
    cancelAnimationFrame(frameId)
    frameId = null
  }

  const setTargetFps = (fps) => {
    const next = Math.max(15, Math.min(120, fps || 60))
    targetFps = next
    minFrameMs = 1000 / targetFps
  }

  return { start, stop, setTargetFps }
}

