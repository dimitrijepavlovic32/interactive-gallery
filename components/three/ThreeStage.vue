<!--
  This component is the Vue boundary around the gallery engine. It owns the DOM
  container that receives the WebGL canvas and keeps the rest of the app from
  needing to know how the Three.js scene is started, paused, or destroyed.

  The engine is created only after the container exists, then the active state
  is forwarded from the play overlay. Keeping this wrapper thin makes the 3D
  code stay in plain JavaScript modules while Vue handles mounting, props, and
  cleanup.

  The crosshair lives here because it is interface, not 3D world geometry. It
  stays above the canvas, avoids raycasting cost, and can be styled with the
  rest of the page UI.

  Portrait video can come from the bundled clip or a webcam MediaStream passed
  from the play overlay. The source is only applied while isActive is true, so
  enabling the camera on the splash screen updates the preview without retargeting
  the gallery until the user enters the scene.
-->
<template>
  <div class="three-stage">
    <div ref="container" class="three-stage__canvas" />
    <div class="three-stage__crosshair">
      <span class="three-stage__line three-stage__line--h" />
      <span class="three-stage__line three-stage__line--v" />
    </div>
  </div>
</template>

<script setup>
import { createEngine } from './core/engine'

const props = defineProps({
  isActive: {
    type: Boolean,
    default: false
  },
  portraitVideoSource: {
    type: Object,
    default: () => ({ useWebcam: false, stream: null })
  }
})

const container = ref(null)
const engine = shallowRef(null)

const resolvedPortraitVideoSource = () =>
  props.isActive
    ? props.portraitVideoSource
    : { useWebcam: false, stream: null }

const applyPortraitVideoSource = () => {
  engine.value?.setPortraitVideoSource(resolvedPortraitVideoSource())
}

const startEngine = () => {
  if (engine.value || !container.value) return

  const instance = createEngine(container.value)
  instance.setActive(props.isActive)
  applyPortraitVideoSource()
  instance.start()
  engine.value = instance
}

const stopEngine = () => {
  if (!engine.value) return

  engine.value.stop()
  engine.value.dispose()
  engine.value = null
}

onMounted(startEngine)

watch(
  () => props.isActive,
  (active) => {
    engine.value?.setActive(active)
    applyPortraitVideoSource()
  }
)

watch(
  () => props.portraitVideoSource,
  () => {
    if (!props.isActive) return
    applyPortraitVideoSource()
  },
  { deep: true }
)

onBeforeUnmount(stopEngine)
</script>

<style scoped>
.three-stage {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 70% 20%, #1b2634, #0b0f17 55%);
  overflow: hidden;
}

.three-stage__canvas {
  position: absolute;
  inset: 0;
  isolation: isolate;
}

.three-stage__crosshair {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  mix-blend-mode: screen;
}

.three-stage__line {
  position: absolute;
  background: rgba(255, 255, 255, 0.5);
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.35);
}

.three-stage__line--h {
  width: 14px;
  height: 1px;
}

.three-stage__line--v {
  width: 1px;
  height: 14px;
}
</style>

