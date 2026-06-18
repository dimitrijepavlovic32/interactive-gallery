/*
 * Nameplate meshes for painting labels.
 *
 * Each painting gets a small plaque made from shared geometry and a per-label
 * canvas texture. The shared plate and text plane keep the number of geometries
 * low, while the unique canvas texture lets every label render crisp text without
 * bringing HTML into the 3D scene.
 *
 * Interactive labels can use a different plate material and a red dot marker.
 * The engine places the finished group near the painting; this file only handles
 * building and disposing the plaque resources.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace
} from 'three'

const PLATE_W = 0.7
const PLATE_H = 0.15
const PLATE_D = 0.008
const TEXT_RELATIVE_W = 0.9
const TEXT_RELATIVE_H = 0.62

const CANVAS_W = 512
const CANVAS_H = 128
const TEXT_FONT = '700 42px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'

// Shared GPU resources
//
// The plate geometry, plate material, and (flat) text geometry never change
// per-instance, so a single allocation is reused across every nameplate. Only
// the text canvas/texture/material is unique per label.

let sharedPlateGeometry = null
let sharedPlateMaterialDefault = null
let sharedPlateMaterialInteractive = null
let sharedTextGeometry = null

const getPlateGeometry = () => {
  if (!sharedPlateGeometry) {
    sharedPlateGeometry = new BoxGeometry(PLATE_W, PLATE_H, PLATE_D)
  }
  return sharedPlateGeometry
}

const getPlateMaterial = (interactive = false) => {
  if (interactive) {
    if (!sharedPlateMaterialInteractive) {
      sharedPlateMaterialInteractive = new MeshStandardMaterial({
        color: '#050505',
        metalness: 0.0,
        roughness: 0.92
      })
    }
    return sharedPlateMaterialInteractive
  }

  if (!sharedPlateMaterialDefault) {
    sharedPlateMaterialDefault = new MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.0,
      roughness: 0.9
    })
  }
  return sharedPlateMaterialDefault
}

const getTextGeometry = () => {
  if (!sharedTextGeometry) {
    sharedTextGeometry = new PlaneGeometry(
      PLATE_W * TEXT_RELATIVE_W,
      PLATE_H * TEXT_RELATIVE_H,
      1,
      1
    )
  }
  return sharedTextGeometry
}

const renderTextTexture = (label, { interactive = false, clickRequired = false } = {}) => {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_W
  canvas.height = CANVAS_H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = interactive ? '#f8fafc' : '#000000'
    ctx.font = TEXT_FONT
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const textOffsetX = clickRequired ? -24 : 0
    ctx.fillText(
      String(label || ''),
      canvas.width / 2 + textOffsetX,
      canvas.height / 2
    )

    if (clickRequired) {
      ctx.fillStyle = '#ef4444'
      ctx.beginPath()
      ctx.arc(canvas.width - 40, canvas.height / 2, 11, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.minFilter = LinearFilter
  tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

export const createNameplate = (label, options = {}) => {
  const { interactive = false, clickRequired = false } = options
  const plateMesh = new Mesh(getPlateGeometry(), getPlateMaterial(interactive))
  plateMesh.castShadow = false
  plateMesh.receiveShadow = false

  const textTexture = renderTextTexture(label, { interactive, clickRequired })
  const textMaterial = new MeshBasicMaterial({
    map: textTexture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    alphaTest: 0.2
  })
  const textMesh = new Mesh(getTextGeometry(), textMaterial)
  // Sit just in front of the plate to avoid z-fighting with its front face.
  textMesh.position.z = PLATE_D * 0.5 + 0.001
  textMesh.renderOrder = 60
  textMesh.castShadow = false
  textMesh.receiveShadow = false

  const group = new Group()
  group.add(plateMesh, textMesh)

  const dispose = () => {
    textMaterial.dispose()
    textTexture.dispose()
  }

  return { mesh: group, dispose }
}

export const disposeSharedNameplateResources = () => {
  sharedPlateGeometry?.dispose()
  sharedPlateGeometry = null
  sharedPlateMaterialDefault?.dispose()
  sharedPlateMaterialDefault = null
  sharedPlateMaterialInteractive?.dispose()
  sharedPlateMaterialInteractive = null
  sharedTextGeometry?.dispose()
  sharedTextGeometry = null
}
