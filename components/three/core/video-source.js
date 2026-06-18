/*
 * Shared portrait video source for the Room 3 shaders.
 *
 * Every videoDither piece reads from one hidden <video> cached by URL. This
 * module switches that element between the bundled portrait clip and a live
 * webcam MediaStream without rebuilding materials or textures.
 *
 * Hidden decode elements live in a zero-size root so they never paint on the
 * page. applyPortraitVideoSource returns early when the requested source is
 * already attached, which avoids redundant play and load calls during Vue prop
 * updates. For webcam swaps it waits until loadeddata so VideoTexture uploads
 * do not flash empty frames.
 *
 * createOffscreenPreviewVideo follows the same hiding rules for the splash
 * overlay preview. That decode path stays separate from the shared portrait
 * cache until the play overlay hands the stream to the engine on Play.
 */
import { PORTRAIT_VIDEO_URL } from './assets'

let hiddenVideoRoot = null

export const getHiddenVideoRoot = () => {
  if (hiddenVideoRoot || typeof document === 'undefined') return hiddenVideoRoot

  hiddenVideoRoot = document.createElement('div')
  hiddenVideoRoot.setAttribute('aria-hidden', 'true')
  Object.assign(hiddenVideoRoot.style, {
    position: 'fixed',
    width: '0',
    height: '0',
    overflow: 'hidden',
    opacity: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    left: '0',
    top: '0',
    zIndex: '-1'
  })
  document.body.appendChild(hiddenVideoRoot)
  return hiddenVideoRoot
}

export const styleHiddenVideoElement = (video) => {
  video.muted = true
  video.playsInline = true
  video.autoplay = true
  video.preload = 'auto'
  video.setAttribute('aria-hidden', 'true')
  video.setAttribute('tabindex', '-1')
  Object.assign(video.style, {
    position: 'absolute',
    width: '1px',
    height: '1px',
    opacity: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    left: '0',
    top: '0'
  })
}

const waitForVideoFrame = (video) =>
  new Promise((resolve) => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      resolve()
      return
    }

    const onReady = () => {
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('canplay', onReady)
      resolve()
    }

    video.addEventListener('loadeddata', onReady)
    video.addEventListener('canplay', onReady)
  })

export const applyPortraitVideoSource = async (video, { useWebcam = false, stream = null } = {}) => {
  if (!video) return

  const wantsWebcam = Boolean(useWebcam && stream)

  if (wantsWebcam) {
    if (video.srcObject === stream && !video.hasAttribute('src')) {
      return
    }

    if (video.srcObject !== stream) {
      video.srcObject = stream
      video.removeAttribute('src')
    }
    video.loop = false
  } else {
    if (!video.srcObject && video.src === PORTRAIT_VIDEO_URL) {
      return
    }

    if (video.srcObject) {
      video.srcObject = null
    }
    if (video.src !== PORTRAIT_VIDEO_URL) {
      video.crossOrigin = 'anonymous'
      video.src = PORTRAIT_VIDEO_URL
      video.loop = true
      video.load()
    }
  }

  const playPromise = video.play()
  if (playPromise?.catch) await playPromise.catch(() => {})
  if (wantsWebcam) await waitForVideoFrame(video)
}

export const createOffscreenPreviewVideo = () => {
  const video = document.createElement('video')
  styleHiddenVideoElement(video)
  getHiddenVideoRoot()?.appendChild(video)
  return video
}

export { PORTRAIT_VIDEO_URL }
