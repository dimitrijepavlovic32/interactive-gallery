/*
 * Floor mesh and shared wood texture setup.
 *
 * The gallery floor is a simple horizontal plane with color, normal, and
 * roughness maps. The texture set is cached at module level because every floor
 * instance can share the same GPU uploads instead of loading identical maps over
 * and over.
 *
 * The floor module also owns disposal for those shared textures. That keeps the
 * engine from needing to know which maps are cached internally and prevents stale
 * GPU resources from surviving a remount.
 */
import {
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector2
} from 'three'
import { FLOOR_TEXTURE_URLS } from './assets'

export const FLOOR_SIZE = 26

const TEXTURE_REPEAT = new Vector2(12, 12)
const NORMAL_SCALE = new Vector2(0.5, 0.5)

const loader = new TextureLoader()
let cachedTextures = null

const loadWoodTextures = () => {
  if (cachedTextures) return cachedTextures

  const map = loader.load(FLOOR_TEXTURE_URLS.base)
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.copy(TEXTURE_REPEAT)
  map.colorSpace = SRGBColorSpace

  const normalMap = loader.load(FLOOR_TEXTURE_URLS.normal)
  normalMap.wrapS = normalMap.wrapT = RepeatWrapping
  normalMap.repeat.copy(TEXTURE_REPEAT)

  const roughnessMap = loader.load(FLOOR_TEXTURE_URLS.roughness)
  roughnessMap.wrapS = roughnessMap.wrapT = RepeatWrapping
  roughnessMap.repeat.copy(TEXTURE_REPEAT)

  cachedTextures = { map, normalMap, roughnessMap }
  return cachedTextures
}

export const disposeSharedFloorResources = () => {
  if (!cachedTextures) return
  Object.values(cachedTextures).forEach((texture) => texture.dispose())
  cachedTextures = null
}

export const createFloor = (width = FLOOR_SIZE, depth = FLOOR_SIZE) => {
  const { map, normalMap, roughnessMap } = loadWoodTextures()

  const material = new MeshStandardMaterial({
    color: '#bbbbbb',
    map,
    normalMap,
    normalScale: NORMAL_SCALE,
    roughnessMap,
    metalness: 0.03,
    roughness: 0.8
  })

  const floor = new Mesh(new PlaneGeometry(width, depth), material)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  return floor
}
