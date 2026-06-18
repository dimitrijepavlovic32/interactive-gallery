/*
 * Browser-side preload for gallery assets.
 *
 * The loader screen waits for these image URLs before revealing the scene. The
 * Three.js loaders still create GPU textures later, but preloading asks the
 * browser to fetch and decode the source images early so the first visible frame
 * has fewer missing or popping textures.
 *
 * The promise is cached because the app may call preload more than once during a
 * session. Progress is reported as loaded and total counts so the UI can show a
 * simple loading percentage.
 */
import { PRELOAD_IMAGE_URLS, PRELOAD_TEXTURE_URLS } from './assets'

const TEXTURE_URLS = [...new Set([...PRELOAD_IMAGE_URLS, ...PRELOAD_TEXTURE_URLS])]

let preloadPromise = null

const preloadImage = (url) =>
  new Promise((resolve) => {
    const image = new Image()
    let settled = false

    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }

    image.decoding = 'async'
    image.loading = 'eager'
    image.onload = () => {
      if (typeof image.decode === 'function') {
        image.decode().catch(() => {}).finally(finish)
        return
      }
      finish()
    }
    image.onerror = finish
    image.src = url
  })

export const preloadGalleryAssets = async (onProgress) => {
  if (preloadPromise) return preloadPromise

  const total = TEXTURE_URLS.length
  let loaded = 0
  onProgress?.(loaded, total)

  preloadPromise = Promise.all(
    TEXTURE_URLS.map(async (url) => {
      await preloadImage(url)
      loaded += 1
      onProgress?.(loaded, total)
    })
  ).then(() => undefined)

  return preloadPromise
}

