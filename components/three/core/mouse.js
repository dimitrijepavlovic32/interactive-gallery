/*
 * Pointer-lock mouse look for the first-person camera.
 *
 * The module converts raw mouse movement into yaw and pitch, clamps vertical
 * rotation, and smooths toward the target direction each frame. It returns a
 * direction vector instead of touching the camera directly, so the engine can use
 * the same direction for movement, raycasting, and camera look-at.
 *
 * Pointer lock is requested from the canvas container and released on dispose.
 * Pending movement is cleared whenever lock state changes so stale deltas do not
 * snap the camera after focus changes.
 */
import { Vector3 } from 'three'

export const createMouseLook = (element, initialDirection = null) => {
  const direction = new Vector3(0, 0, -1)
  let yaw = 0
  let pitch = 0
  let targetYaw = 0
  let targetPitch = 0
  let locked = document.pointerLockElement === element
  let pendingMovementX = 0
  let pendingMovementY = 0
  const sensitivity = 0.002
  const smoothingStrength = 28.0
  const maxMovementPerEvent = 180

  const clampPitch = () => {
    const max = Math.PI / 2 - 0.05
    pitch = Math.max(-max, Math.min(max, pitch))
  }

  const clampTargetPitch = () => {
    const max = Math.PI / 2 - 0.05
    targetPitch = Math.max(-max, Math.min(max, targetPitch))
  }
  if (initialDirection) {
    const dir = initialDirection.clone().normalize()
    yaw = Math.atan2(dir.x, -dir.z)
    pitch = Math.asin(dir.y)
    clampPitch()
    targetYaw = yaw
    targetPitch = pitch
  }

  const updateDirection = (delta = 1 / 60) => {
    if (pendingMovementX !== 0 || pendingMovementY !== 0) {
      targetYaw += pendingMovementX * sensitivity
      targetPitch -= pendingMovementY * sensitivity
      clampTargetPitch()
      pendingMovementX = 0
      pendingMovementY = 0
    }

    const dt = Math.max(0.0, Math.min(0.05, delta))
    const alpha = 1.0 - Math.exp(-smoothingStrength * dt)
    yaw += (targetYaw - yaw) * alpha
    pitch += (targetPitch - pitch) * alpha
    clampPitch()
    direction.set(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    )
    return direction
  }

  const onMove = (event) => {
    if (!locked) return
    pendingMovementX += Math.max(
      -maxMovementPerEvent,
      Math.min(maxMovementPerEvent, event.movementX || 0)
    )
    pendingMovementY += Math.max(
      -maxMovementPerEvent,
      Math.min(maxMovementPerEvent, event.movementY || 0)
    )
  }

  const requestLock = () => {
    if (locked) return
    element.requestPointerLock?.()
  }

  const syncPointerLock = () => {
    const nextLocked = document.pointerLockElement === element
    if (nextLocked === locked) return
    locked = nextLocked
    pendingMovementX = 0
    pendingMovementY = 0
    if (locked) {
      window.addEventListener('mousemove', onMove)
    } else {
      window.removeEventListener('mousemove', onMove)
    }
  }

  document.addEventListener('pointerlockchange', syncPointerLock)
  if (locked) {
    window.addEventListener('mousemove', onMove)
  }
  element.addEventListener('click', requestLock)

  const dispose = () => {
    document.removeEventListener('pointerlockchange', syncPointerLock)
    window.removeEventListener('mousemove', onMove)
    element.removeEventListener('click', requestLock)
    pendingMovementX = 0
    pendingMovementY = 0
    if (document.pointerLockElement === element) {
      document.exitPointerLock?.()
    }
    locked = false
  }

  return {
    getDirection: (delta) => updateDirection(delta),
    dispose,
    isLocked: () => locked
  }
}

