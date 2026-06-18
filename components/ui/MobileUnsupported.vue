<!--
  Full-screen message for phones and tablets.

  Shown instead of the loader and gallery when detectMobileDevice() returns
  true. The WebGL scene is not mounted in that case, so we do not pay for shader
  preload or a canvas the user cannot really use.

  Side gutters use clamp() so the card inset tracks viewport resize. app.vue
  re-runs detectMobileDevice on resize for the desktop-or-mobile switch.
-->
<template>
  <div class="mobile-unsupported" role="alert">
    <div class="mobile-unsupported__backdrop" aria-hidden="true" />
    <div class="mobile-unsupported__content">
      <div class="mobile-unsupported__card">
        <p class="mobile-unsupported__eyebrow">Interactive Gallery</p>
        <h1 class="mobile-unsupported__title">Desktop only</h1>
        <p class="mobile-unsupported__body">
          This experience is not supported on mobile devices. It needs a keyboard,
          mouse, and pointer lock to walk through the gallery and interact with
          the shaders.
        </p>
        <p class="mobile-unsupported__body">
          Please open it on a laptop or desktop computer instead.
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mobile-unsupported {
  position: absolute;
  inset: 0;
  z-index: 30;
}

.mobile-unsupported__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(6, 10, 16, 0.72);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.mobile-unsupported__content {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  --mobile-gutter: clamp(20px, 5vw, 40px);
  padding:
    max(var(--mobile-gutter), env(safe-area-inset-top))
    max(var(--mobile-gutter), env(safe-area-inset-right))
    max(var(--mobile-gutter), env(safe-area-inset-bottom))
    max(var(--mobile-gutter), env(safe-area-inset-left));
}

.mobile-unsupported__card {
  width: 100%;
  max-width: 480px;
  border-radius: 18px;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.06), rgba(10, 20, 35, 0.55));
  border: 1px solid rgba(255, 255, 255, 0.09);
  box-shadow: 0 20px 70px rgba(0, 0, 0, 0.35);
  padding: 28px;
}

.mobile-unsupported__eyebrow {
  margin: 0;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  font-size: 12px;
  color: #8ab6ff;
}

.mobile-unsupported__title {
  margin: 10px 0 0;
  font-size: clamp(26px, 5vw, 34px);
  color: #e5e7eb;
}

.mobile-unsupported__body {
  margin: 14px 0 0;
  color: #cbd5e1;
  line-height: 1.55;
}

.mobile-unsupported__body + .mobile-unsupported__body {
  margin-top: 10px;
}
</style>
