/*
 * Room geometry builder.
 *
 * This module creates the chain of gallery rooms: walls, ceilings, light panels,
 * doorway openings, and collider boxes. The engine decides how many rooms are
 * needed, then this file builds the static architecture around that count.
 *
 * Wall and ceiling textures share module-level materials and textures. Per-wall
 * UV tiling is baked into geometry instead of cloning textures, which keeps the
 * brick pattern aligned while reducing GPU allocations.
 *
 * Colliders come from the wall meshes after placement. That keeps collision
 * bounds tied to the same dimensions as the visible geometry, so changing room
 * dimensions does not require a second hand-maintained collision layout.
 */
import {
  Box3,
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3
} from 'three'
import { STUCCO_TEXTURE_URLS } from './assets'

// Tiling density in texture repeats per world unit (lower = bigger bricks).
const BRICK_REPEAT_PER_UNIT_X = 7 / 24
const BRICK_REPEAT_PER_UNIT_Y = 1.2 / 3.4

// Walls extend slightly under the floor to hide the seam at the floor/wall
// junction caused by floating-point rounding.
const WALL_SINK = 0.12
const CEILING_THICKNESS = 0.4

const PANEL_THICKNESS = 0.025
const PANEL_RELATIVE_SIZE = 0.18
const PANEL_DROP = 0.05

// BoxGeometry's default 1x1x1 UV layout is 6 faces * 4 verts * 2 UV components.
// Face order: 0 +X, 1 -X, 2 +Y, 3 -Y, 4 +Z (front), 5 -Z (back)
const UVS_PER_FACE = 8

const wrap01 = (value) => ((value % 1) + 1) % 1

// Shared resources (textures + materials)
//
// Walls all use the same brick material; per-wall tiling is baked directly into
// each geometry's UV attribute. This collapses what was previously
// "5 cloned textures + 1 cloned material per wall" into "5 textures + 1
// material" for the entire scene.

const loader = new TextureLoader()
let cachedBrickTextures = null
let cachedBrickMaterial = null
let cachedPanelMaterial = null

const loadTexture = (url, { color = false } = {}) => {
  const tex = loader.load(url)
  tex.wrapS = tex.wrapT = RepeatWrapping
  if (color) tex.colorSpace = SRGBColorSpace
  return tex
}

const loadBrickTextures = () => {
  if (cachedBrickTextures) return cachedBrickTextures

  const map = loadTexture(STUCCO_TEXTURE_URLS.base, { color: true })
  const normalMap = loadTexture(STUCCO_TEXTURE_URLS.normal)
  const roughnessMap = loadTexture(STUCCO_TEXTURE_URLS.roughness)
  const aoMap = loadTexture(STUCCO_TEXTURE_URLS.ao)
  // Three r152+ defaults aoMap.channel to 1 (i.e. attribute `uv1`). We bake
  // tiling into the standard `uv` channel and don't author `uv1`, so route the
  // AO sampler back to channel 0. Without this, AO samples (0,0) constantly.
  aoMap.channel = 0

  cachedBrickTextures = { map, normalMap, roughnessMap, aoMap }
  return cachedBrickTextures
}

const getBrickMaterial = () => {
  if (cachedBrickMaterial) return cachedBrickMaterial
  const tex = loadBrickTextures()
  cachedBrickMaterial = new MeshStandardMaterial({
    color: '#fafcff',
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new Vector2(0.5, 0.5),
    roughnessMap: tex.roughnessMap,
    aoMap: tex.aoMap,
    metalness: 0.02,
    roughness: 0.82,
    emissive: '#ffffff',
    emissiveIntensity: 0.25
  })
  return cachedBrickMaterial
}

const getPanelMaterial = () => {
  if (cachedPanelMaterial) return cachedPanelMaterial
  cachedPanelMaterial = new MeshStandardMaterial({
    color: '#e2e8f0',
    emissive: '#c2e7ff',
    emissiveIntensity: 4.2,
    metalness: 0.05,
    roughness: 0.35
  })
  return cachedPanelMaterial
}

const disposeSharedResources = () => {
  if (cachedBrickTextures) {
    Object.values(cachedBrickTextures).forEach((t) => t.dispose())
    cachedBrickTextures = null
  }
  cachedBrickMaterial?.dispose()
  cachedBrickMaterial = null
  cachedPanelMaterial?.dispose()
  cachedPanelMaterial = null
}

// UV baking helpers

const applyTilingToFace = (uv, faceIndex, { repeatX, repeatY, offsetX, offsetY }) => {
  const start = faceIndex * UVS_PER_FACE
  for (let i = 0; i < UVS_PER_FACE; i += 2) {
    uv[start + i] = uv[start + i] * repeatX + offsetX
    uv[start + i + 1] = uv[start + i + 1] * repeatY + offsetY
  }
}

const bakeBoxUVs = (geometry, mainTiling, trimFace = null, overrideTiling = null) => {
  const uv = geometry.attributes.uv
  const arr = uv.array
  const overrideIndex = trimFace === 'front' ? 4 : trimFace === 'back' ? 5 : -1
  for (let face = 0; face < 6; face++) {
    applyTilingToFace(arr, face, face === overrideIndex ? overrideTiling : mainTiling)
  }
  uv.needsUpdate = true
}

// Wall + panel construction

const computeMainTiling = (width, height, depth, position) => {
  const horizontal = Math.max(width, depth)
  const horizontalOrigin = width >= depth
    ? position.x - width / 2
    : position.z - depth / 2

  return {
    repeatX: Math.max(1, horizontal * BRICK_REPEAT_PER_UNIT_X),
    repeatY: Math.max(1, height * BRICK_REPEAT_PER_UNIT_Y),
    offsetX: wrap01(horizontalOrigin * BRICK_REPEAT_PER_UNIT_X),
    offsetY: 0
  }
}

const computeTrimTiling = (width, height, depth, position, trimFace) => {
  const repeatY = Math.max(1, height * BRICK_REPEAT_PER_UNIT_Y)
  const zEdge = trimFace === 'front'
    ? position.z + depth / 2
    : position.z - depth / 2
  return {
    repeatX: Math.max(0.0001, width * BRICK_REPEAT_PER_UNIT_X),
    repeatY,
    offsetX: wrap01(zEdge * BRICK_REPEAT_PER_UNIT_X),
    offsetY: 0
  }
}

const makeWall = (width, height, depth, position, { trimFace } = {}) => {
  const geometry = new BoxGeometry(width, height, depth)
  const mainTiling = computeMainTiling(width, height, depth, position)
  const trimTiling = trimFace
    ? computeTrimTiling(width, height, depth, position, trimFace)
    : null

  bakeBoxUVs(geometry, mainTiling, trimFace, trimTiling)

  const wall = new Mesh(geometry, getBrickMaterial())
  wall.position.copy(position)
  // Walls cast shadows so room point lights are blocked at doorways
  // (prevents light leaking between adjacent rooms).
  wall.castShadow = true
  wall.receiveShadow = true
  return wall
}

const createLightPanel = (geometry, material, position) => {
  const panel = new Mesh(geometry, material)
  panel.position.copy(position)
  panel.castShadow = false
  panel.receiveShadow = false
  return panel
}

// Public API

export const createRoomChain = ({
  roomCount,
  roomSize,
  wallThickness = 0.4,
  height = 3.4,
  doorWidth = 2.3
}) => {
  const half = roomSize / 2
  const wallHeight = height + WALL_SINK
  const wallY = height / 2 - WALL_SINK / 2

  const walls = []
  const ceilings = []
  const panels = []

  // Shared geometry for ceilings (one per room, all identical). Tiling is
  // baked once into the UVs since every ceiling shares this geometry; using
  // 12x12 here preserves the visual density the previous renderer produced
  // by setting `texture.repeat.set(12, 12)` directly on the brick texture.
  const sharedCeilingGeometry = new BoxGeometry(roomSize, CEILING_THICKNESS, roomSize)
  bakeBoxUVs(sharedCeilingGeometry, {
    repeatX: 12,
    repeatY: 12,
    offsetX: 0,
    offsetY: 0
  })

  // Shared geometry for ceiling light panels.
  const panelW = roomSize * PANEL_RELATIVE_SIZE
  const panelD = roomSize * PANEL_RELATIVE_SIZE
  const sharedPanelGeometry = new BoxGeometry(panelW, PANEL_THICKNESS, panelD)
  const panelMaterial = getPanelMaterial()
  const ceilingMaterial = getBrickMaterial()

  const roomCentersX = Array.from({ length: roomCount }, (_, i) => i * roomSize)

  // Shared X/Z offsets for the 6 panels per room.
  const panelXOffsets = [-roomSize * 0.24, 0, roomSize * 0.24]
  const panelZOffsets = [-roomSize * 0.2, roomSize * 0.2]

  // Build shared (between rooms) doorway walls. Each doorway is two short
  // segments flanking the opening; their inner-doorframe face is rebricked.
  const makeDoorWallAlongZ = (x) => {
    const safeDoorWidth = Math.min(Math.max(doorWidth, 0.8), roomSize - 1.0)
    const sideDepth = (roomSize - safeDoorWidth) / 2
    const sideZ = safeDoorWidth * 0.5 + sideDepth * 0.5

    walls.push(
      makeWall(
        wallThickness,
        wallHeight,
        sideDepth,
        new Vector3(x, wallY, -sideZ),
        { trimFace: 'front' }
      ),
      makeWall(
        wallThickness,
        wallHeight,
        sideDepth,
        new Vector3(x, wallY, sideZ),
        { trimFace: 'back' }
      )
    )
  }

  for (let i = 0; i < roomCount; i++) {
    const cx = roomCentersX[i]

    // Back + front walls per room.
    walls.push(
      makeWall(roomSize, wallHeight, wallThickness, new Vector3(cx, wallY, -half)),
      makeWall(roomSize, wallHeight, wallThickness, new Vector3(cx, wallY, half))
    )

    // Ceiling per room.
    const ceiling = new Mesh(sharedCeilingGeometry, ceilingMaterial)
    ceiling.position.set(cx, height + CEILING_THICKNESS / 2, 0)
    ceiling.receiveShadow = true
    ceilings.push(ceiling)

    // 6 panels per room. The engine attaches lights to each panel.
    for (const xOffset of panelXOffsets) {
      for (const zOffset of panelZOffsets) {
        panels.push(
          createLightPanel(
            sharedPanelGeometry,
            panelMaterial,
            new Vector3(cx + xOffset, height - PANEL_DROP, zOffset)
          )
        )
      }
    }
  }

  // Outer left/right boundary walls (solid, no door).
  walls.push(makeWall(wallThickness, wallHeight, roomSize, new Vector3(-half, wallY, 0)))
  walls.push(
    makeWall(
      wallThickness,
      wallHeight,
      roomSize,
      new Vector3(roomCentersX[roomCount - 1] + half, wallY, 0)
    )
  )

  // Walls between rooms: solid wall with a doorway opening.
  for (let i = 0; i < roomCount - 1; i++) {
    makeDoorWallAlongZ(roomCentersX[i] + half)
  }

  const colliders = walls.map((wall) => new Box3().setFromObject(wall))

  const dispose = () => {
    walls.forEach((wall) => wall.geometry.dispose())
    sharedCeilingGeometry.dispose()
    sharedPanelGeometry.dispose()
    disposeSharedResources()
  }

  return { walls, colliders, ceilings, panels, roomCentersX, dispose }
}
