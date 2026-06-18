/*
 * Rough client-side check for phones and tablets.
 *
 * The gallery needs pointer lock, WASD, and a stable WebGL view — that combo
 * does not work well on touch-first devices. This is intentionally conservative:
 * coarse pointer, common mobile user agents, iPad-as-desktop, or a very narrow
 * viewport all count as unsupported.
 *
 * Callers should re-run detectMobileDevice on resize so a narrowed desktop
 * window and a widened one both land in the right mode.
 */
export const MOBILE_VIEWPORT_MEDIA = '(max-width: 640px)'

export const detectMobileDevice = () => {
  if (typeof window === 'undefined') return false

  if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
    return true
  }

  const ua = navigator.userAgent || ''
  if (/Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true
  }

  const iPad =
    navigator.maxTouchPoints > 1 &&
    /MacIntel|Macintosh/.test(navigator.platform || '')

  if (iPad) return true

  return window.matchMedia(MOBILE_VIEWPORT_MEDIA).matches
}
