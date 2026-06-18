/*
 * CRT painting factory.
 *
 * Most paintings are built from the catalogue in paintings.js, but the CRT piece
 * has its own setup because it combines a loaded image texture with the monitor
 * shader and a fallback material. This factory returns the mesh, update hook,
 * and cleanup function needed by the gallery engine.
 *
 * Texture load callbacks are guarded so they do not update disposed materials.
 * That matters during remounts because image decoding can finish after the scene
 * has already been torn down.
 */
import {
  DataTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2
} from 'three'
import paintingVert from '../../../assets/shaders/painting.vert.glsl?raw'
import crtMonitorFrag from '../../../assets/shaders/crt_monitor.frag.glsl?raw'
import { URBAN_SHOT_IMAGE_URL } from './assets'

const loader = new TextureLoader()

export const createPainting = (roomSize, wallThickness = 0.4, options = {}) => {
  const { onTextureReady, geometry: sharedGeometry = null } = options
  const width = 1.6
  const height = 2.4
  let disposed = false

  // Magenta fallback makes texture-load failures obvious during development.
  const fallbackData = new Uint8Array([255, 0, 255, 255])
  const fallbackTexture = new DataTexture(fallbackData, 1, 1, RGBAFormat)
  fallbackTexture.colorSpace = SRGBColorSpace
  fallbackTexture.needsUpdate = true

  const fallbackMaterial = new MeshBasicMaterial({
    color: 0x111111,
    side: DoubleSide
  })

  const texture = loader.load(
    URBAN_SHOT_IMAGE_URL,
    (tex) => {
      if (disposed) {
        tex.dispose()
        return
      }
      tex.colorSpace = SRGBColorSpace
      tex.flipY = false
      onTextureReady?.(tex)
      if (mesh) {
        material.uniforms.u_texture.value = tex
        material.needsUpdate = true
      }
    },
    undefined,
    () => {
      if (disposed) return
      if (mesh) {
        mesh.material = fallbackMaterial
      }
    }
  )

  const uniforms = {
    u_time: { value: 0 },
    u_mouse: { value: new Vector2(0.5, 0.5) },
    u_texture: { value: fallbackTexture }
  }

  const material = new ShaderMaterial({
    uniforms,
    vertexShader: paintingVert,
    fragmentShader: crtMonitorFrag,
    side: DoubleSide,
    transparent: false
  })

  const geometry = sharedGeometry || new PlaneGeometry(width, height, 1, 1)
  const mesh = new Mesh(geometry, material)
  const half = roomSize / 2
  // Sit just off the wall to avoid z-fighting.
  const offset = wallThickness * 0.5 + 0.08
  mesh.position.set(0, 1.6, -half + offset)
  mesh.rotation.y = Math.PI
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.renderOrder = 10

  const update = (hitUv, time) => {
    uniforms.u_time.value = time
    uniforms.u_mouse.value.copy(hitUv)
  }

  const dispose = () => {
    if (disposed) return
    disposed = true
    if (!sharedGeometry) {
      geometry.dispose()
    }
    material.dispose()
    texture.dispose()
    fallbackMaterial.dispose()
    fallbackTexture.dispose()
  }

  return { mesh, update, dispose }
}

