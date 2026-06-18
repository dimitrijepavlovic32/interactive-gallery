/*
 * WebGL renderer creation and sizing.
 *
 * The renderer is configured once here so the engine does not repeat canvas,
 * color, shadow, and pixel-ratio setup. Pixel ratio is capped against a fixed
 * pixel budget because high-DPR screens can multiply fragment cost with very
 * little visual benefit in this gallery.
 *
 * The canvas fills its parent through CSS while renderer.setSize updates the real
 * drawing buffer. Resize returns whether anything changed, which lets the engine
 * avoid extra camera and renderer work when the container size is stable.
 */
import {
  NoToneMapping,
  PCFSoftShadowMap,
  SRGBColorSpace,
  WebGLRenderer
} from 'three'

const TARGET_PIXEL_BUDGET = 2304 * 1296
const MAX_PIXEL_RATIO_CAP = 1.15
const MIN_PIXEL_RATIO = 0.9

const computeMaxPixelRatio = (container) => {
  const viewportPixels = Math.max(1, container.clientWidth * container.clientHeight)
  const budgetRatio = Math.sqrt(TARGET_PIXEL_BUDGET / viewportPixels)
  const dpr = window.devicePixelRatio || 1

  return Math.min(dpr, MAX_PIXEL_RATIO_CAP, Math.max(MIN_PIXEL_RATIO, budgetRatio))
}

export const createRenderer = (container) => {
  const maxPixelRatio = computeMaxPixelRatio(container)

  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'default',
    stencil: false,
    depth: true
  })

  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap

  renderer.setPixelRatio(maxPixelRatio)
  renderer.setClearAlpha(0)
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'

  let lastWidth = container.clientWidth
  let lastHeight = container.clientHeight
  renderer.setSize(Math.max(1, lastWidth), Math.max(1, lastHeight), false)

  container.appendChild(renderer.domElement)

  const resize = (width, height) => {
    const nextWidth = Math.max(1, width ?? container.clientWidth)
    const nextHeight = Math.max(1, height ?? container.clientHeight)
    if (nextWidth === lastWidth && nextHeight === lastHeight) return false
    lastWidth = nextWidth
    lastHeight = nextHeight
    renderer.setSize(nextWidth, nextHeight, false)
    return true
  }

  const dispose = () => {
    renderer.dispose()
    renderer.domElement.remove()
  }

  return { renderer, resize, dispose }
}
