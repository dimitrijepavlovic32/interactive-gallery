<!--
  Splash screen shown after assets load and before the gallery accepts input.

  The overlay explains controls and offers an optional webcam toggle for the six
  Room 3 pieces. Preview decoding stays off-screen: getUserMedia feeds a
  hidden video element, and this component draws frames to a canvas so a live
  video tag never sits inside the frosted backdrop stack.

  The stream is not handed to the Three.js engine until Play is clicked. That
  keeps the blurred gallery stable on the splash screen and avoids shader video
  textures fighting the preview for the same MediaStream.
-->
<template>
  <div class="overlay" :class="{ 'overlay--hidden': started }">
    <div class="overlay__backdrop" aria-hidden="true" />
    <div class="overlay__glass">
      <div class="overlay__content">
        <p class="overlay__eyebrow">Shader Gallery</p>
        <h1 class="overlay__title">Step into the scene</h1>
        <p class="overlay__body">
          This project is a gallery of animated digital paintings. Each piece is
          its own visual scene, and the idea is to walk through the space and
          experience them like an exhibition.
        </p>
        <p class="overlay__body">
          Several pieces are interactive. A black plaque means the shader follows
          your mouse. A red dot means it also reacts to clicks.
        </p>
        <div class="overlay__controls" aria-label="Controls">
          <p class="overlay__controls-title">Controls</p>
          <p class="overlay__controls-list">
            Mouse to look around. <br>
            <strong>WASD</strong> to move.<br>
            <strong>Spacebar</strong> to jump (Because it's fun ).<br>
          </p>
        </div>
        <div class="overlay__webcam">
          <label class="overlay__webcam-toggle">
            <input
              v-model="webcamEnabled"
              class="overlay__webcam-input"
              type="checkbox"
              :disabled="webcamBusy"
              @change="handleWebcamToggle"
            >
            <span>Use webcam for video feed</span>
          </label>
          <p v-if="webcamEnabled" class="overlay__webcam-note">
            Hologram, ASCII Art, and the other Room 3 pieces will use your camera feed.
          </p>
          <p v-if="webcamError" class="overlay__webcam-error">{{ webcamError }}</p>
          <div v-show="webcamEnabled" class="overlay__webcam-preview-wrap">
            <p v-if="webcamBusy" class="overlay__webcam-placeholder">Starting camera…</p>
            <div class="overlay__webcam-preview-mirror">
              <canvas
                ref="previewCanvasRef"
                class="overlay__webcam-preview"
                aria-label="Webcam preview"
              />
            </div>
          </div>
        </div>
        <button class="overlay__cta" type="button" @click="handlePlay">
          Play
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { createOffscreenPreviewVideo } from '../three/core/video-source'

const props = defineProps({
  started: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['play', 'webcam-change'])

const PREVIEW_WIDTH = 640
const PREVIEW_HEIGHT = 400
const PREVIEW_FRAME_MS = 1000 / 20

const webcamEnabled = ref(false)
const webcamBusy = ref(false)
const webcamError = ref('')
const webcamStream = ref(null)
const previewCanvasRef = ref(null)

let previewVideo = null
let previewLoopId = null

const stopPreviewLoop = () => {
  if (previewLoopId !== null) {
    cancelAnimationFrame(previewLoopId)
    previewLoopId = null
  }
}

const ensurePreviewVideo = () => {
  if (!previewVideo && typeof document !== 'undefined') {
    previewVideo = createOffscreenPreviewVideo()
  }
  return previewVideo
}

const drawPreviewCover = () => {
  const canvas = previewCanvasRef.value
  const video = previewVideo
  if (!canvas || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return

  const vw = video.videoWidth
  const vh = video.videoHeight
  if (vw <= 0 || vh <= 0) return

  if (canvas.width !== PREVIEW_WIDTH || canvas.height !== PREVIEW_HEIGHT) {
    canvas.width = PREVIEW_WIDTH
    canvas.height = PREVIEW_HEIGHT
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const scale = Math.max(PREVIEW_WIDTH / vw, PREVIEW_HEIGHT / vh)
  const sw = PREVIEW_WIDTH / scale
  const sh = PREVIEW_HEIGHT / scale
  const sx = (vw - sw) * 0.5
  const sy = (vh - sh) * 0.5

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT)
}

const startPreviewLoop = () => {
  stopPreviewLoop()
  let lastDraw = 0

  const tick = (now) => {
    if (now - lastDraw >= PREVIEW_FRAME_MS) {
      drawPreviewCover()
      lastDraw = now
    }
    previewLoopId = requestAnimationFrame(tick)
  }

  previewLoopId = requestAnimationFrame(tick)
}

const waitForPreviewFrame = (video) =>
  new Promise((resolve) => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      resolve()
      return
    }
    video.addEventListener('loadeddata', () => resolve(), { once: true })
  })

const attachPreview = async () => {
  const stream = webcamStream.value
  if (!stream) return

  const video = ensurePreviewVideo()
  if (video.srcObject !== stream) {
    video.srcObject = stream
  }

  try {
    await video.play()
  } catch {
    // Autoplay policies can reject the first play attempt; the stream is still attached.
  }

  await waitForPreviewFrame(video)
  await nextTick()
  drawPreviewCover()
  startPreviewLoop()
}

const stopWebcam = () => {
  stopPreviewLoop()
  webcamStream.value?.getTracks().forEach((track) => track.stop())
  webcamStream.value = null
  if (previewVideo) {
    previewVideo.srcObject = null
  }
}

const handleWebcamToggle = async () => {
  webcamError.value = ''

  if (!webcamEnabled.value) {
    stopWebcam()
    return
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    webcamEnabled.value = false
    webcamError.value = 'Webcam is not supported in this browser.'
    return
  }

  webcamBusy.value = true
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    })
    webcamStream.value = stream
    await attachPreview()
  } catch {
    webcamEnabled.value = false
    stopWebcam()
    webcamError.value = 'Could not access your webcam. Check permissions and try again.'
  } finally {
    webcamBusy.value = false
  }
}

const handlePlay = () => {
  stopPreviewLoop()
  emit('play')
  emit('webcam-change', {
    useWebcam: Boolean(webcamEnabled.value && webcamStream.value),
    stream: webcamStream.value
  })
}

watch(
  () => props.started,
  (started) => {
    if (started) stopPreviewLoop()
  }
)

onBeforeUnmount(() => {
  stopWebcam()
})
</script>

<style scoped>
.overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  z-index: 10;
}

.overlay__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(6, 10, 16, 0.65);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.overlay--hidden {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.overlay,
.overlay--hidden {
  transition: opacity 300ms ease, visibility 300ms ease;
}

.overlay__glass {
  position: relative;
  z-index: 1;
  width: min(540px, 90vw);
  max-height: 90vh;
  overflow-y: auto;
  isolation: isolate;
  contain: paint;
  border-radius: 18px;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.06), rgba(10, 20, 35, 0.55));
  border: 1px solid rgba(255, 255, 255, 0.09);
  box-shadow: 0 20px 70px rgba(0, 0, 0, 0.35);
  padding: 28px;
}

.overlay__content {
  display: grid;
  gap: 14px;
}

.overlay__eyebrow {
  letter-spacing: 0.16em;
  text-transform: uppercase;
  font-size: 12px;
  color: #8ab6ff;
  margin: 0;
}

.overlay__title {
  margin: 0;
  font-size: clamp(28px, 3vw, 34px);
  color: #e5e7eb;
}

.overlay__body {
  margin: 0;
  color: #cbd5e1;
  line-height: 1.5;
}

.overlay__controls {
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.overlay__controls-title {
  margin: 0 0 6px;
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #93c5fd;
}

.overlay__controls-list {
  margin: 0;
  color: #dbe7f4;
  line-height: 1.5;
}

.overlay__webcam {
  display: grid;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.overlay__webcam-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #dbe7f4;
  cursor: pointer;
  user-select: none;
}

.overlay__webcam-input {
  width: 16px;
  height: 16px;
  accent-color: #60a5fa;
}

.overlay__webcam-note {
  margin: 0;
  color: #94a3b8;
  font-size: 13px;
  line-height: 1.45;
}

.overlay__webcam-error {
  margin: 0;
  color: #fca5a5;
  font-size: 13px;
  line-height: 1.45;
}

.overlay__webcam-preview-wrap {
  position: relative;
  overflow: hidden;
  min-height: 160px;
  border-radius: 10px;
  background: #0f172a;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.overlay__webcam-placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  color: #94a3b8;
  font-size: 13px;
  z-index: 1;
}

.overlay__webcam-preview-mirror {
  transform: scaleX(-1);
}

.overlay__webcam-preview {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: #0f172a;
}

.overlay__cta {
  margin-top: 10px;
  padding: 12px 18px;
  background: linear-gradient(120deg, #3b82f6, #60a5fa);
  border: none;
  color: white;
  font-size: 15px;
  font-weight: 600;
  border-radius: 10px;
  cursor: pointer;
  box-shadow: 0 10px 30px rgba(59, 130, 246, 0.35);
  transition: transform 120ms ease, box-shadow 120ms ease, filter 120ms ease;
}

.overlay__cta:hover {
  transform: translateY(-1px);
  box-shadow: 0 15px 40px rgba(59, 130, 246, 0.45);
  filter: brightness(1.05);
}

.overlay__cta:active {
  transform: translateY(0);
}
</style>
