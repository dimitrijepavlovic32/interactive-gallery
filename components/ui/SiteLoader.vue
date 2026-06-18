<!--
  Loading screen shown while images and textures preload.

  Progress comes from app.vue via preloadGalleryAssets. The bar is cosmetic
  timing — the gallery shell stays hidden until preload finishes and a couple
  of frames pass so the first painted scene is stable.
-->
<template>
  <div class="site-loader" role="status" aria-live="polite" aria-label="Loading gallery">
    <div class="site-loader__card">
      <p class="site-loader__eyebrow">Interactive Gallery</p>
      <h1 class="site-loader__title">Loading experience</h1>
      <p class="site-loader__body">Preparing shaders, textures, and scene assets.</p>
      <div class="site-loader__track" aria-hidden="true">
        <span class="site-loader__fill" :style="{ transform: `scaleX(${clampedProgress})` }" />
      </div>
      <p class="site-loader__percent">{{ percentage }}%</p>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  progress: {
    type: Number,
    default: 0
  }
})

const clampedProgress = computed(() => Math.max(0, Math.min(1, props.progress)))
const percentage = computed(() => Math.round(clampedProgress.value * 100))
</script>

<style scoped>
.site-loader {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(4, 8, 14, 0.85);
  backdrop-filter: blur(10px);
  z-index: 20;
}

.site-loader__card {
  width: min(520px, 90vw);
  border-radius: 16px;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.06), rgba(10, 20, 35, 0.65));
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
  padding: 26px;
}

.site-loader__eyebrow {
  margin: 0;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  font-size: 12px;
  color: #8ab6ff;
}

.site-loader__title {
  margin: 10px 0 0;
  font-size: clamp(26px, 3vw, 34px);
  color: #e5e7eb;
}

.site-loader__body {
  margin: 10px 0 0;
  color: #cbd5e1;
  line-height: 1.5;
}

.site-loader__track {
  margin-top: 16px;
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.22);
  overflow: hidden;
}

.site-loader__fill {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: left center;
  background: linear-gradient(120deg, #3b82f6, #60a5fa);
  transition: transform 160ms ease-out;
}

.site-loader__percent {
  margin: 10px 0 0;
  color: #93c5fd;
  font-size: 13px;
}
</style>

