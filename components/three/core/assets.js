/*
 * Central asset URL list for the gallery.
 *
 * Three loaders need real resolved URLs, not relative strings, so every image,
 * video, and texture path is built through import.meta.url. Keeping the paths
 * here avoids scattering asset knowledge across the renderer, paintings, floor,
 * and preload code.
 *
 * The preload arrays are also defined here because they should match the same
 * source URLs used by the scene. If a texture is added to the room or floor,
 * adding it here makes the loader screen warm it before the gallery is shown.
 */
export const GALLERY_IMAGE_URL = new URL(
  '../../../assets/images/gallery.jpg',
  import.meta.url
).href

export const URBAN_SHOT_IMAGE_URL = new URL(
  '../../../assets/images/urban-shot.jpg',
  import.meta.url
).href

export const URBAN_SHOT_ALT_IMAGE_URL = new URL(
  '../../../assets/images/urban-shot-1.jpg',
  import.meta.url
).href

export const POND_IMAGE_URL = new URL(
  '../../../assets/images/pond.jpg',
  import.meta.url
).href

export const PORTRAIT_VIDEO_URL = new URL(
  '../../../assets/videos/portrait.mp4',
  import.meta.url
).href

export const STUCCO_TEXTURE_URLS = {
  base: new URL(
    '../../../assets/textures/new_celing/WhiteStuccoWall01_1K_BaseColor.png',
    import.meta.url
  ).href,
  normal: new URL(
    '../../../assets/textures/new_celing/WhiteStuccoWall01_1K_Normal.png',
    import.meta.url
  ).href,
  roughness: new URL(
    '../../../assets/textures/new_celing/WhiteStuccoWall01_1K_Roughness.png',
    import.meta.url
  ).href,
  ao: new URL(
    '../../../assets/textures/new_celing/WhiteStuccoWall01_1K_AO.png',
    import.meta.url
  ).href
}

export const FLOOR_TEXTURE_URLS = {
  base: new URL(
    '../../../assets/textures/wood_floor_light_2/ParquetFlooring06_1K_BaseColor.png',
    import.meta.url
  ).href,
  normal: new URL(
    '../../../assets/textures/wood_floor_light_2/ParquetFlooring06_1K_Normal.png',
    import.meta.url
  ).href,
  roughness: new URL(
    '../../../assets/textures/wood_floor_light_2/ParquetFlooring06_1K_Roughness.png',
    import.meta.url
  ).href
}

export const PRELOAD_IMAGE_URLS = [
  GALLERY_IMAGE_URL,
  URBAN_SHOT_IMAGE_URL,
  URBAN_SHOT_ALT_IMAGE_URL,
  POND_IMAGE_URL
]

export const PRELOAD_TEXTURE_URLS = [
  ...Object.values(STUCCO_TEXTURE_URLS),
  ...Object.values(FLOOR_TEXTURE_URLS)
]
