/*
 * First-person camera setup for the gallery.
 *
 * The camera uses a moderate field of view so walking through the rooms feels
 * natural and does not distort the paintings too heavily. Near and far planes
 * stay tight because the gallery is small; that gives the depth buffer more
 * precision and reduces surface flicker.
 *
 * Aspect updates are isolated here so resize handling in the engine only needs
 * to pass width and height. Projection changes stay with the camera instead of
 * being repeated in the main loop.
 */
import { PerspectiveCamera } from 'three'

const FOV_DEGREES = 60
const NEAR_PLANE = 0.3
const FAR_PLANE = 80

const aspectFor = (width, height) => (width && height ? width / height : 1)

export const createCamera = (container) => {
  const camera = new PerspectiveCamera(
    FOV_DEGREES,
    aspectFor(container.clientWidth, container.clientHeight),
    NEAR_PLANE,
    FAR_PLANE
  )
  camera.position.set(0, 1.6, 6)
  return camera
}

export const updateCameraAspect = (camera, width, height) => {
  camera.aspect = aspectFor(width, height)
  camera.updateProjectionMatrix()
}
