<!--
  App shell: loader, splash overlay, and Three.js stage stacked in one view.

  portraitVideoSource holds the webcam choice from the play overlay. ThreeStage
  applies it only after Play, when isActive becomes true and the gallery is ready
  to read from the shared portrait video cache.

  On mobile devices we show MobileUnsupported instead and skip gallery preload.
  Both the block screen and the card gutters react to viewport resize.
-->
<template>
  <div class="app-shell">
    <NuxtRouteAnnouncer />
    <MobileUnsupported v-if="mobileChecked && isMobile" />
    <template v-else-if="mobileChecked">
      <ThreeStage
        class="app-shell__stage"
        :class="{ 'app-shell__stage--hidden': !isReady }"
        :is-active="isPlaying"
        :portrait-video-source="portraitVideoSource"
      />
      <SiteLoader v-if="!isReady" :progress="loadingProgress" />
      <PlayOverlay
        v-else
        :started="isPlaying"
        @play="handlePlay"
        @webcam-change="handleWebcamChange"
      />
    </template>
  </div>
</template>

<script setup>
import ThreeStage from '../components/three/ThreeStage.vue'
import PlayOverlay from '../components/ui/PlayOverlay.vue'
import SiteLoader from '../components/ui/SiteLoader.vue'
import MobileUnsupported from '../components/ui/MobileUnsupported.vue'
import { detectMobileDevice, MOBILE_VIEWPORT_MEDIA } from '../components/ui/mobile-detect'
import { preloadGalleryAssets } from '../components/three/core/preload'

const isPlaying = ref(false)
const isReady = ref(false)
const isMobile = ref(false)
const mobileChecked = ref(false)
const loadingProgress = ref(0)
const portraitVideoSource = ref({ useWebcam: false, stream: null })

let galleryLoadPromise = null
let viewportMedia = null

const waitForFrames = (count = 1) =>
  new Promise((resolve) => {
    const step = () => {
      if (count <= 0) {
        resolve()
        return
      }

      count -= 1
      requestAnimationFrame(step)
    }

    requestAnimationFrame(step)
  })

const ensureGalleryLoaded = () => {
  if (galleryLoadPromise) return galleryLoadPromise

  galleryLoadPromise = (async () => {
    await preloadGalleryAssets((loaded, total) => {
      loadingProgress.value = total > 0 ? loaded / total : 1
    })
    loadingProgress.value = 1
    await waitForFrames(2)
    isReady.value = true
  })()

  return galleryLoadPromise
}

const syncMobileState = async () => {
  const wasMobile = isMobile.value
  isMobile.value = detectMobileDevice()
  mobileChecked.value = true

  if (!wasMobile && isMobile.value) {
    isPlaying.value = false
  }

  if (wasMobile && !isMobile.value) {
    await ensureGalleryLoaded()
  }
}

const handlePlay = () => {
  isPlaying.value = true
}

const handleWebcamChange = ({ useWebcam, stream }) => {
  portraitVideoSource.value = { useWebcam, stream }
}

onBeforeUnmount(() => {
  portraitVideoSource.value.stream?.getTracks().forEach((track) => track.stop())
  window.removeEventListener('resize', syncMobileState)
  viewportMedia?.removeEventListener('change', syncMobileState)
})

onMounted(async () => {
  await syncMobileState()

  if (!isMobile.value) {
    await ensureGalleryLoaded()
  }

  window.addEventListener('resize', syncMobileState, { passive: true })
  viewportMedia = window.matchMedia(MOBILE_VIEWPORT_MEDIA)
  viewportMedia.addEventListener('change', syncMobileState)
})
</script>

<style scoped>
.app-shell {
  position: relative;
  min-height: 100vh;
  background: radial-gradient(circle at 20% 20%, #1f2937, #0b0f17 55%);
  color: #e5e7eb;
  overflow: hidden;
}

.app-shell__stage {
  position: absolute;
  inset: 0;
  transition: opacity 180ms ease;
}

.app-shell__stage--hidden {
  opacity: 0;
  visibility: hidden;
}

:global(body) {
  margin: 0;
  font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI',
    sans-serif;
  background: #0b0f17;
  color: #e5e7eb;
}
</style>
