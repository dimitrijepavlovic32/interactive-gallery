/*
 * Player collision body and movement constants.
 *
 * The player is represented as a simple vertical box derived from position,
 * radius, and height. The camera follows the player position, while this module
 * only defines the physical values and the helper for computing collision bounds.
 *
 * Keeping the collider simple makes room and pedestal collision predictable. The
 * engine can test the next position against Box3 colliders and slide on the XZ
 * plane without needing a full physics library.
 */
import { Box3, Vector3 } from 'three'

export const createPlayer = (start) => {
  return {
    position: start.clone(),
    radius: 0.45,
    height: 3.3,
    speed: 4.6,
    jumpPower: 5.0,
    gravity: -15.0,
    velocityY: 0.0,
    isOnGround: true,
    groundY: start.y
  }
}

export const computePlayerBox = (position, radius, height, targetBox = null) => {
  const halfHeight = height * 0.5
  const minX = position.x - radius
  const minY = position.y - halfHeight
  const minZ = position.z - radius
  const maxX = position.x + radius
  const maxY = position.y + halfHeight
  const maxZ = position.z + radius

  if (targetBox) {
    targetBox.min.set(minX, minY, minZ)
    targetBox.max.set(maxX, maxY, maxZ)
    return targetBox
  }

  return new Box3(
    new Vector3(minX, minY, minZ),
    new Vector3(maxX, maxY, maxZ)
  )
}

