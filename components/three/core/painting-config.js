/*
 * Painting catalogue for the gallery.
 *
 * This file connects each wall piece to its shader, texture source, label,
 * interaction mode, and render settings. The paintings module reads these
 * definitions and builds the right material path for shader paintings, feedback
 * paintings, video effects, and the CRT piece.
 *
 * Keeping the catalogue separate from construction code makes the gallery order
 * and labels easy to change without touching the render loop. It also makes the
 * required uniforms explicit through flags like usesHit, usesSpeed, and
 * usesResolution.
 */
// Gallery piece definitions: shader source, textures, interaction flags, and labels.

import {
  PORTRAIT_VIDEO_URL,
  POND_IMAGE_URL,
  URBAN_SHOT_ALT_IMAGE_URL,
  URBAN_SHOT_IMAGE_URL
} from './assets'

import paintingVert from '../../../assets/shaders/painting.vert.glsl?raw'
import silentHillFrag from '../../../assets/shaders/silent_hill.frag.glsl?raw'
import smokeFrag from '../../../assets/shaders/smoke.frag.glsl?raw'
import organicRustFrag from '../../../assets/shaders/organic_rust.frag.glsl?raw'
import soapFilmFrag from '../../../assets/shaders/soap_film.frag.glsl?raw'
import mandelbrotFrag from '../../../assets/shaders/mandelbrot.frag.glsl?raw'
import lichenFrag from '../../../assets/shaders/lichen.frag.glsl?raw'
import rainWindowFrag from '../../../assets/shaders/rain_window.frag.glsl?raw'
import cellsFrag from '../../../assets/shaders/cells.frag.glsl?raw'
import hologramVideoFrag from '../../../assets/shaders/hologram_video.frag.glsl?raw'
import doubleExposureVideoFrag from '../../../assets/shaders/double_exposure_video.frag.glsl?raw'
import stainedGlassVideoFrag from '../../../assets/shaders/stained_glass_video.frag.glsl?raw'
import posterPrintVideoFrag from '../../../assets/shaders/poster_print_video.frag.glsl?raw'
import thermalVisionVideoFrag from '../../../assets/shaders/thermal_vision_video.frag.glsl?raw'
import asciiVideoFrag from '../../../assets/shaders/ascii_video.frag.glsl?raw'
import pondFrag from '../../../assets/shaders/pond.frag.glsl?raw'
import chromaticTrailFrag from '../../../assets/shaders/chromatic_trail.frag.glsl?raw'

export const PAINTING_VERTEX_SHADER = paintingVert

export const PAINTING_DEFINITIONS = [
  {
    key: 'crt',
    label: 'CRT Monitor',
    type: 'crt',
    renderOrder: 10
  },
  {
    key: 'sumi-ink',
    label: 'Sumi Ink',
    type: 'trail',
    plaqueInteractive: true,
    clickRequired: true,
    renderOrder: 20
  },
  {
    key: 'cells',
    label: 'Cells',
    type: 'shader',
    fragmentShader: cellsFrag,
    updateMode: 'basic',
    usesHit: true,
    usesSpeed: true,
    usesResolution: true,
    plaqueInteractive: true,
    renderOrder: 20
  },
  {
    key: 'silent',
    label: 'Silent Hill',
    type: 'shader',
    fragmentShader: silentHillFrag,
    updateMode: 'basic',
    usesHit: true,
    usesSpeed: true,
    transparent: true,
    depthWrite: false,
    renderOrder: 20
  },
  {
    key: 'smoke',
    label: 'Smoke',
    type: 'shader',
    fragmentShader: smokeFrag,
    updateMode: 'basic',
    usesHit: true,
    usesSpeed: true,
    transparent: true,
    depthWrite: false,
    renderOrder: 20
  },
  {
    key: 'rust',
    label: 'Organic Rust',
    type: 'shader',
    fragmentShader: organicRustFrag,
    updateMode: 'basic',
    usesHit: true,
    usesSpeed: true,
    usesResolution: true,
    renderOrder: 20
  },
  {
    key: 'soap-film',
    label: 'Soap Film',
    type: 'shader',
    fragmentShader: soapFilmFrag,
    updateMode: 'time',
    usesResolution: true,
    renderOrder: 20
  },
  {
    key: 'mandelbrot',
    label: 'Mandelbrot',
    type: 'shader',
    fragmentShader: mandelbrotFrag,
    updateMode: 'time',
    usesResolution: true,
    renderOrder: 20
  },
  {
    key: 'lichen',
    label: 'Lichen',
    type: 'shader',
    fragmentShader: lichenFrag,
    updateMode: 'time',
    usesResolution: true,
    renderOrder: 20
  },
  {
    key: 'rain',
    label: 'Rainy Window',
    type: 'shader',
    fragmentShader: rainWindowFrag,
    updateMode: 'hover',
    usesHit: true,
    usesSpeed: true,
    usesResolution: true,
    texture: {
      uniform: 'u_texture',
      url: URBAN_SHOT_IMAGE_URL
    },
    renderOrder: 20
  },
  {
    key: 'pond',
    label: 'Pond',
    type: 'pond',
    fragmentShader: pondFrag,
    usesResolution: true,
    texture: {
      uniform: 'u_texture',
      url: POND_IMAGE_URL
    },
    eventCount: 8,
    plaqueInteractive: true,
    renderOrder: 20
  },
  {
    key: 'chromatic',
    label: 'Chromatic Trail',
    type: 'chromatic',
    fragmentShader: chromaticTrailFrag,
    usesResolution: true,
    texture: {
      uniform: 'u_baseTexture',
      url: URBAN_SHOT_ALT_IMAGE_URL
    },
    plaqueInteractive: true,
    renderOrder: 20
  },
  {
    key: 'hologram',
    label: 'Hologram',
    type: 'videoDither',
    fragmentShader: hologramVideoFrag,
    usesResolution: true,
    plaqueInteractive: false,
    clickRequired: true,
    texture: {
      uniform: 'u_texture',
      url: PORTRAIT_VIDEO_URL
    },
    renderOrder: 20
  },
  {
    key: 'doubleExposure',
    label: 'Double Exposure',
    type: 'videoDither',
    fragmentShader: doubleExposureVideoFrag,
    usesResolution: true,
    plaqueInteractive: false,
    clickRequired: true,
    texture: {
      uniform: 'u_texture',
      url: PORTRAIT_VIDEO_URL
    },
    renderOrder: 20
  },
  {
    key: 'stainedGlass',
    label: 'Stained Glass',
    type: 'videoDither',
    fragmentShader: stainedGlassVideoFrag,
    usesResolution: true,
    plaqueInteractive: false,
    clickRequired: true,
    texture: {
      uniform: 'u_texture',
      url: PORTRAIT_VIDEO_URL
    },
    renderOrder: 20
  },
  {
    key: 'posterPrint',
    label: 'Poster Print',
    type: 'videoDither',
    fragmentShader: posterPrintVideoFrag,
    usesResolution: true,
    plaqueInteractive: false,
    clickRequired: true,
    texture: {
      uniform: 'u_texture',
      url: PORTRAIT_VIDEO_URL
    },
    renderOrder: 20
  },
  {
    key: 'thermalVision',
    label: 'Thermal Vision',
    type: 'videoDither',
    fragmentShader: thermalVisionVideoFrag,
    usesResolution: true,
    plaqueInteractive: false,
    clickRequired: true,
    texture: {
      uniform: 'u_texture',
      url: PORTRAIT_VIDEO_URL
    },
    renderOrder: 20
  },
  {
    key: 'asciiArt',
    label: 'ASCII Art',
    type: 'videoDither',
    fragmentShader: asciiVideoFrag,
    usesResolution: true,
    usesAsciiGlyphAtlas: true,
    plaqueInteractive: false,
    clickRequired: true,
    texture: {
      uniform: 'u_texture',
      url: PORTRAIT_VIDEO_URL
    },
    renderOrder: 20
  }
]
