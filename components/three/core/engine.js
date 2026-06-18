/*
 * Main gallery engine.
 *
 * This file wires the whole Three.js world together: renderer, scene, camera,
 * rooms, paintings, sculptures, player movement, collisions, lights, resizing,
 * warmup, frame pacing, and teardown. The smaller modules create focused pieces;
 * the engine decides how those pieces live together in one interactive space.
 *
 * The gallery is built as a first-person scene rather than a set of Vue Three
 * components because the loop, collision buckets, shader interactions, dynamic
 * resolution, and pointer lock all need to share timing and state. Centralizing
 * that orchestration keeps frame behavior predictable.
 *
 * Resource ownership still stays local where possible. The engine disposes the
 * things it creates or coordinates, while rooms, paintings, nameplates, and
 * shared caches expose their own cleanup hooks. That matters because WebGL memory
 * survives longer than normal JavaScript objects if buffers and textures are not
 * released explicitly.
 */
import {
  Box3,
  BoxGeometry,
  EquirectangularReflectionMapping,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  PointLight,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3
} from 'three'
import { createCamera, updateCameraAspect } from './camera'
import { createFloor, disposeSharedFloorResources } from './floor'
import { createKeyboardInput } from './input'
import { createLoop } from './loop'
import { createMouseLook } from './mouse'
import { createNameplate, disposeSharedNameplateResources } from './nameplate'
import { createPaintings } from './paintings'
import { computePlayerBox, createPlayer } from './player'
import { createRenderer } from './renderer'
import { createRoomChain } from './room'
import { createScene } from './scene'
import { ENGINE_CONFIG } from './config'
import { GALLERY_IMAGE_URL } from './assets'
import { SCULPTURE_DEFINITIONS } from './sculpture-config'

export const createEngine = (container) => {
  const {
    ROOM_SIZE,
    WALL_THICKNESS,
    ROOM_HEIGHT,
    MAX_PAINTINGS_PER_ROOM,
    MAX_SCULPTURES_PER_ROOM,
    LIGHT_FIXTURE_Y_OFFSET,
    SHOW_LIGHT_DEBUG,
    MAX_SHADOWED_LIGHTS,
    PAINTING_Y,
    NAMEPLATE_GAP,
    DOOR_WIDTH
  } = ENGINE_CONFIG

  const { renderer, resize: resizeRenderer, dispose: disposeRenderer } =
    createRenderer(container)
  const scene = createScene()
  const camera = createCamera(container)
  let disposed = false
  const freezeTransform = (object) => {
    object.updateMatrix()
    object.updateMatrixWorld(true)
    object.matrixAutoUpdate = false
  }

  // Environment map for pedestal reflections.
  let envRenderTarget = null
  let pedestalEnvMap = null
  let pedestalMat = null
  const envLoader = new TextureLoader()
  envLoader.load(
    GALLERY_IMAGE_URL,
    (texture) => {
      if (disposed) {
        texture.dispose()
        return
      }
      texture.mapping = EquirectangularReflectionMapping
      texture.colorSpace = SRGBColorSpace
      const pmrem = new PMREMGenerator(renderer)
      envRenderTarget = pmrem.fromEquirectangular(texture)
      pedestalEnvMap = envRenderTarget.texture
      if (pedestalMat) {
        pedestalMat.envMap = pedestalEnvMap
        pedestalMat.needsUpdate = true
      }
      pmrem.dispose()
      texture.dispose()
    },
    undefined,
    () => {
      // Reflections are optional; the pedestal material still works without them.
    }
  )

  // Build paintings first so room count can be derived safely.
  const paintings = createPaintings({
    scene,
    renderer,
    roomSize: ROOM_SIZE,
    wallThickness: WALL_THICKNESS
  })
  const paintingMeshes = paintings.meshes
  const paintingLabels = paintings.labels
  const TOTAL_PAINTINGS = paintingMeshes.length
  const TOTAL_SCULPTURES = SCULPTURE_DEFINITIONS.length
  const paintingRoomCount = Math.ceil(TOTAL_PAINTINGS / MAX_PAINTINGS_PER_ROOM)
  const sculptureRoomCount = Math.ceil(TOTAL_SCULPTURES / MAX_SCULPTURES_PER_ROOM)
  const roomCount = Math.max(1, paintingRoomCount, sculptureRoomCount)

  // Floor and rooms.
  const floorWidth = roomCount * ROOM_SIZE + 2
  const floorDepth = ROOM_SIZE + 2
  const floor = createFloor(floorWidth, floorDepth)
  const floorCenterX = ((roomCount - 1) * ROOM_SIZE) / 2
  floor.position.x = floorCenterX
  scene.add(floor)

  const room = createRoomChain({
    roomCount,
    roomSize: ROOM_SIZE,
    wallThickness: WALL_THICKNESS,
    height: ROOM_HEIGHT,
    doorWidth: DOOR_WIDTH
  })
  room.walls.forEach((wall) => scene.add(wall))
  room.ceilings.forEach((ceiling) => scene.add(ceiling))
  room.panels.forEach((panel) => {
    panel.visible = false
  })
  const colliders = room.colliders

  // Room lights, anchored to ceiling panels.
  const debugLightMarkers = []
  const debugMarkerGeo = SHOW_LIGHT_DEBUG ? new SphereGeometry(0.06, 16, 12) : null
  const debugMarkerMat = SHOW_LIGHT_DEBUG
    ? new MeshBasicMaterial({ color: '#ff1a1a', depthTest: false, depthWrite: false })
    : null

  const panelLights = room.panels.map((panel, index) => {
    const light = new PointLight('#f8fbff', 2.1, 16, 1.25)
    light.position.copy(panel.position).setY(panel.position.y + 0.4 + LIGHT_FIXTURE_Y_OFFSET)

    light.castShadow = index < MAX_SHADOWED_LIGHTS
    if (light.castShadow) {
      const shadowSize = window.devicePixelRatio > 1.5 ? 512 : 768
      light.shadow.mapSize.set(shadowSize, shadowSize)
      light.shadow.camera.near = 0.2
      light.shadow.camera.far = 16
      light.shadow.bias = -0.00005
      light.shadow.normalBias = 0.005
    }

    scene.add(light)

    if (SHOW_LIGHT_DEBUG) {
      const marker = new Mesh(debugMarkerGeo, debugMarkerMat)
      marker.position.copy(light.position)
      marker.renderOrder = 9999
      scene.add(marker)
      debugLightMarkers.push(marker)
    }

    return light
  })

  // Simple white light rectangles, no fixture models.
  const lightRectangleMaterial = new MeshStandardMaterial({
    color: '#dbe2ea',
    emissive: '#c9d3de',
    emissiveIntensity: 1.2,
    metalness: 0.0,
    roughness: 0.45
  })
  const lightRectangles = room.panels.map((panel, index) => {
    const rect = panel.clone()
    rect.visible = true
    rect.scale.set(0.75, 1.0, 0.75)
    rect.material = lightRectangleMaterial
    scene.add(rect)

    // Keep lights and optional debug markers locked to their visible panels.
    const light = panelLights[index]
    const marker = debugLightMarkers[index]
    if (light) {
      light.position.copy(rect.position).setY(rect.position.y + 0.4 + LIGHT_FIXTURE_Y_OFFSET)
    }
    if (marker) {
      marker.position.copy(light.position)
    }

    return rect
  })
  // Sculptures on pedestals, auto-laid out by room count.
  const pedestalOffset = 0.02
  const getPedestalLayout = (roomIndex, slotIndex = 0) => {
    const centerX = room.roomCentersX[roomIndex] ?? 0
    const offsets =
      MAX_SCULPTURES_PER_ROOM <= 1
        ? [0]
        : Array.from(
            { length: MAX_SCULPTURES_PER_ROOM },
            (_, index) => (index - (MAX_SCULPTURES_PER_ROOM - 1) / 2) * 2.4
          )

    return {
      x: centerX + (offsets[slotIndex] ?? 0),
      z: 0
    }
  }

  const pedestalGeometryCache = new Map()
  const getPedestalGeometry = ({ width, height, depth }) => {
    const key = `${width}:${height}:${depth}`
    if (!pedestalGeometryCache.has(key)) {
      pedestalGeometryCache.set(key, new BoxGeometry(width, height, depth))
    }
    return pedestalGeometryCache.get(key)
  }

  // Reflective glass without transmission. Clearcoat/IOR give a glass read
  // while avoiding Three's expensive scene-wide transmission render pass.
  pedestalMat = new MeshPhysicalMaterial({
    color: '#86a9bd',
    transparent: true,
    opacity: 0.11,
    metalness: 0.0,
    roughness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.0,
    ior: 1.45,
    reflectivity: 1.0,
    specularIntensity: 1.0,
    specularColor: '#ffffff',
    envMapIntensity: 5.2,
    depthWrite: false
  })
  if (pedestalEnvMap) {
    pedestalMat.envMap = pedestalEnvMap
    pedestalMat.needsUpdate = true
  }
  const sculptureEntries = SCULPTURE_DEFINITIONS.map((definition, index) => {
    const pedestalSpec = definition.pedestal || {
      width: 1.2,
      height: 0.8,
      depth: 1.2
    }
    const roomIndex = Math.floor(index / MAX_SCULPTURES_PER_ROOM)
    const slotIndex = index % MAX_SCULPTURES_PER_ROOM
    const pedestalLayout = getPedestalLayout(roomIndex, slotIndex)
    const pedestal = new Mesh(getPedestalGeometry(pedestalSpec), pedestalMat)
    pedestal.position.set(
      pedestalLayout.x,
      pedestalSpec.height / 2 + pedestalOffset,
      pedestalLayout.z
    )
    pedestal.castShadow = true
    pedestal.receiveShadow = true
    scene.add(pedestal)

    const pedestalCollider = new Box3().setFromObject(pedestal)
    colliders.push(pedestalCollider)

    let sculptureMesh = null
    let sculptureGeometry = null
    let sculptureMaterial = null
    let animationUniforms = null
    let focusY = pedestalSpec.height + pedestalOffset

    if (definition.type === 'sphere') {
      const sphereRadius = definition.sculpture?.radius ?? 0.5
      const yOffset = definition.sculpture?.yOffset ?? 0.15
      // 32x24 keeps a smooth silhouette at typical viewing distance while
      // dropping ~33% of the triangles vs the previous 40x30.
      sculptureGeometry = new SphereGeometry(sphereRadius, 32, 24)
      animationUniforms = {
        u_time: { value: 0 }
      }
      sculptureMaterial = new ShaderMaterial({
        uniforms: animationUniforms,
        vertexShader: definition.shaders.vertex,
        fragmentShader: definition.shaders.fragment
      })
      sculptureMesh = new Mesh(sculptureGeometry, sculptureMaterial)
      sculptureMesh.position.set(
        pedestalLayout.x,
        pedestalSpec.height + pedestalOffset + sphereRadius + yOffset,
        pedestalLayout.z
      )
      sculptureMesh.castShadow = false
      sculptureMesh.receiveShadow = true
      focusY = sculptureMesh.position.y
    } else if (definition.type === 'alienCore') {
      const radius = definition.sculpture?.radius ?? 0.62
      const widthSegments = definition.sculpture?.widthSegments ?? 96
      const heightSegments = definition.sculpture?.heightSegments ?? 64
      const height = definition.sculpture?.height ?? 1.65
      const yOffset = definition.sculpture?.yOffset ?? 0.18
      sculptureGeometry = new SphereGeometry(radius, widthSegments, heightSegments)
      animationUniforms = {
        u_time: { value: 0 },
        u_height: { value: height },
        u_pulse: { value: definition.sculpture?.pulse ?? 1.0 }
      }
      sculptureMaterial = new ShaderMaterial({
        uniforms: animationUniforms,
        vertexShader: definition.shaders.vertex,
        fragmentShader: definition.shaders.fragment
      })
      sculptureMesh = new Mesh(sculptureGeometry, sculptureMaterial)
      sculptureMesh.position.set(
        pedestalLayout.x,
        pedestalSpec.height + pedestalOffset + radius * height + yOffset,
        pedestalLayout.z
      )
      sculptureMesh.castShadow = false
      sculptureMesh.receiveShadow = true
      focusY = sculptureMesh.position.y
    } else if (definition.type === 'twistCube') {
      const cubeSize = definition.sculpture?.size ?? 0.75
      const cubeHeight = definition.sculpture?.height ?? 1.6
      const yOffset = definition.sculpture?.yOffset ?? 0.15
      // 14 segments per axis is enough resolution for the twist shader's
      // smooth vertex displacement; 18^3 was producing ~3x the triangles
      // needed for the displacement.
      sculptureGeometry = new BoxGeometry(cubeSize, cubeSize, cubeSize, 14, 14, 14)
      animationUniforms = {
        u_time: { value: 0 },
        u_twist: { value: definition.sculpture?.twist ?? 1.4 },
        u_height: { value: cubeHeight }
      }
      sculptureMaterial = new ShaderMaterial({
        uniforms: animationUniforms,
        vertexShader: definition.shaders.vertex,
        fragmentShader: definition.shaders.fragment
      })
      sculptureMesh = new Mesh(sculptureGeometry, sculptureMaterial)
      sculptureMesh.position.set(
        pedestalLayout.x,
        pedestalSpec.height + pedestalOffset + cubeHeight / 2 + yOffset,
        pedestalLayout.z
      )
      sculptureMesh.castShadow = false
      sculptureMesh.receiveShadow = true
      focusY = sculptureMesh.position.y
    }

    if (sculptureMesh) {
      scene.add(sculptureMesh)
    }

    return {
      definition,
      pedestal,
      pedestalCollider,
      sculptureMesh,
      sculptureGeometry,
      sculptureMaterial,
      animationUniforms,
      focusTarget: new Vector3(pedestalLayout.x, focusY, pedestalLayout.z)
    }
  })

  // Player and movement.
  const wallOffset = WALL_THICKNESS * 0.5 + 0.08
  const spawnX = 0
  const spawnZ = (ROOM_SIZE / 2 - wallOffset) - 2.0
  const spawnY = 1.6
  camera.position.set(spawnX, spawnY, spawnZ)
  const player = createPlayer(camera.position)
  const keyboard = createKeyboardInput()
  let controlsActive = false

  // Face player towards the first sculpture at eye level.
  const lookAtTarget = sculptureEntries[0]?.focusTarget?.clone?.() || new Vector3(0, spawnY, 0)
  const directionToFocus = new Vector3()
  directionToFocus.subVectors(lookAtTarget, camera.position).normalize()
  camera.lookAt(lookAtTarget)

  const upVector = new Vector3(0, 1, 0)
  const defaultViewDir = directionToFocus.clone()

  const look = createMouseLook(container, defaultViewDir)

  const tempDirection = new Vector3()
  const rightDirection = new Vector3()
  const moveDirection = new Vector3()
  const nextPosition = new Vector3()
  const tryPosition = new Vector3()
  const lookAtTargetStep = new Vector3()
  const collisionBox = new Box3()

  const worldMinX = -ROOM_SIZE / 2 + player.radius
  const worldMaxX = (roomCount - 1) * ROOM_SIZE + ROOM_SIZE / 2 - player.radius
  const worldMinZ = -ROOM_SIZE / 2 + player.radius
  const worldMaxZ = ROOM_SIZE / 2 - player.radius
  const clamp = (v, min, max) => Math.min(Math.max(v, min), max)
  const getRoomIndexForX = (x) =>
    Math.min(
      roomCount - 1,
      Math.max(0, Math.floor((x + ROOM_SIZE * 0.5) / ROOM_SIZE))
    )
  const colliderBuckets = Array.from({ length: roomCount }, () => [])
  const assignColliderToRooms = (collider) => {
    const minRoom = getRoomIndexForX(collider.min.x)
    const maxRoom = getRoomIndexForX(collider.max.x)
    for (let roomIndex = minRoom; roomIndex <= maxRoom; roomIndex++) {
      colliderBuckets[roomIndex].push(collider)
    }
  }
  colliders.forEach(assignColliderToRooms)

  const collidesAt = (pos) => {
    const candidateBox = computePlayerBox(pos, player.radius, player.height, collisionBox)
    const bucket = colliderBuckets[getRoomIndexForX(pos.x)] || colliders
    for (let i = 0; i < bucket.length; i++) {
      if (candidateBox.intersectsBox(bucket[i])) return true
    }
    return false
  }

  // Painting placement (max 6 per room, opposing walls).
  const backWallZ = -ROOM_SIZE / 2 + wallOffset
  const frontWallZ = ROOM_SIZE / 2 - wallOffset

  const getXOffsets = (count) => {
    if (count <= 1) return [0]
    const margin = 2.2
    const available = Math.max(0.5, ROOM_SIZE - margin * 2)
    const step = available / (count - 1)
    return Array.from({ length: count }, (_, i) => -available / 2 + i * step)
  }

  const placePainting = (mesh, roomIndex, wall, slotIndex, slotsOnWall) => {
    const cx = room.roomCentersX[roomIndex] ?? 0
    const xOffsets = getXOffsets(slotsOnWall)
    const x = cx + (xOffsets[slotIndex] ?? 0)
    const z = wall === 'front' ? frontWallZ : backWallZ
    mesh.position.set(x, PAINTING_Y, z)
    mesh.rotation.y = wall === 'front' ? Math.PI : 0
    return { x, z }
  }

  // Nameplates are isolated in ./nameplate.js so this file stays focused on engine wiring.
  const nameplates = []
  const nameplateDisposers = []
  paintingLabels.forEach((plateInfo) => {
    const label = typeof plateInfo === 'string' ? plateInfo : plateInfo?.label
    const interactive =
      typeof plateInfo === 'string' ? false : Boolean(plateInfo?.interactive)
    const clickRequired =
      typeof plateInfo === 'string' ? false : Boolean(plateInfo?.clickRequired)
    const { mesh, dispose } = createNameplate(label, { interactive, clickRequired })
    scene.add(mesh)
    nameplates.push(mesh)
    nameplateDisposers.push(dispose)
  })

  const placeNameplate = (plate, wall, x, z) => {
    const normalZ = wall === 'front' ? -1 : 1
    const plateZ = z + normalZ * 0.035
    const plateY = PAINTING_Y - 1.2 - NAMEPLATE_GAP
    plate.position.set(x, plateY, plateZ)
    plate.rotation.y = wall === 'front' ? Math.PI : 0
  }

  for (let r = 0; r < roomCount; r++) {
    const start = r * MAX_PAINTINGS_PER_ROOM
    const slice = paintingMeshes.slice(start, start + MAX_PAINTINGS_PER_ROOM)
    const plateSlice = nameplates.slice(start, start + MAX_PAINTINGS_PER_ROOM)

    // Fill back wall first (up to 3), then front wall.
    // Keeps one full 3-slot wall available when the room is not full.
    const backCount = Math.min(3, slice.length)
    const backItems = slice.slice(0, backCount)
    const frontItems = slice.slice(backCount, backCount + 3)

    const backPlates = plateSlice.slice(0, backCount)
    const frontPlates = plateSlice.slice(backCount)

    backItems.forEach((mesh, i) => {
      const placed = placePainting(mesh, r, 'back', i, backItems.length)
      const plate = backPlates[i]
      if (plate) placeNameplate(plate, 'back', placed.x, placed.z)
    })

    frontItems.forEach((mesh, i) => {
      const placed = placePainting(mesh, r, 'front', i, frontItems.length)
      const plate = frontPlates[i]
      if (plate) placeNameplate(plate, 'front', placed.x, placed.z)
    })
  }

  // Paintings are static transforms; freezing matrix updates removes per-frame CPU overhead.
  paintingMeshes.forEach((mesh) => {
    mesh.updateMatrix()
    mesh.updateMatrixWorld(true)
    mesh.matrixAutoUpdate = false
  })
  nameplates.forEach(freezeTransform)
  room.walls.forEach(freezeTransform)
  room.ceilings.forEach(freezeTransform)
  room.panels.forEach(freezeTransform)
  panelLights.forEach(freezeTransform)
  lightRectangles.forEach(freezeTransform)
  debugLightMarkers.forEach(freezeTransform)
  freezeTransform(floor)
  sculptureEntries.forEach(({ pedestal, sculptureMesh }) => {
    freezeTransform(pedestal)
    if (sculptureMesh) freezeTransform(sculptureMesh)
  })

  const renderSize = {
    width: container.clientWidth,
    height: container.clientHeight
  }
  const dynamicResolution = {
    minPixelRatio: 0.78,
    maxPixelRatio: renderer.getPixelRatio(),
    currentPixelRatio: renderer.getPixelRatio(),
    sampleFrames: 0,
    sampleDeltaSum: 0,
    sampleDeltaMax: 0
  }

  const handleResize = () => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (width === renderSize.width && height === renderSize.height) return
    renderSize.width = width
    renderSize.height = height
    updateCameraAspect(camera, width, height)
    resizeRenderer(width, height)
  }

  handleResize()

  let resizeObserver = null
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => handleResize())
    resizeObserver.observe(container)
  } else {
    window.addEventListener('resize', handleResize)
  }

  const loop = createLoop((delta) => {
    step(delta)
    renderer.render(scene, camera)
  })
  let currentTargetFps = 60

  const updateFramePacing = (pointerLocked = controlsActive && look.isLocked()) => {
    const targetFps = document.hidden
      ? 20
      : controlsActive
        ? pointerLocked
          ? 60
          : 45
        : 30

    if (targetFps !== currentTargetFps) {
      currentTargetFps = targetFps
      loop.setTargetFps(targetFps)
    }
  }

  const onPointerLockChange = () => {
    const pointerLocked = controlsActive && look.isLocked()
    if (!pointerLocked) {
      isPaintButtonDown = false
      paintToggleQueued = false
    }
    if (pointerLocked) {
      warmUpInteractions()
    }
    updateFramePacing(pointerLocked)
  }
  const onVisibilityChange = () => updateFramePacing()

  let isPaintButtonDown = false
  let paintToggleQueued = false
  const onMouseDown = (event) => {
    if (event.button === 0) {
      isPaintButtonDown = true
      if (controlsActive && look.isLocked()) {
        paintToggleQueued = true
      }
    }
  }
  const onMouseUp = (event) => {
    if (event.button === 0) {
      isPaintButtonDown = false
    }
  }
  const onWindowBlur = () => {
    isPaintButtonDown = false
    paintToggleQueued = false
  }

  document.addEventListener('pointerlockchange', onPointerLockChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('mousedown', onMouseDown)
  window.addEventListener('mouseup', onMouseUp)
  window.addEventListener('blur', onWindowBlur)

  let warmedUp = false
  let interactionWarmDone = false
  const warmUpRenderer = () => {
    if (warmedUp) return
    warmedUp = true
    handleResize()
    renderer.compile(scene, camera)
    paintings.warmUpRenderer(camera)
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    renderer.shadowMap.autoUpdate = false
  }

  const warmUpInteractions = () => {
    if (interactionWarmDone) return
    interactionWarmDone = true
    handleResize()
    // Keep interaction warmup lightweight; shader compilation is already handled in warmUpRenderer.
    paintings.warmUpInteractions(camera)
  }

  const step = (delta) => {
    const pointerLocked = controlsActive && look.isLocked()
    updateFramePacing(pointerLocked)
    const currentTime = performance.now() * 0.001
    const containerWidth = renderSize.width || 1
    const containerHeight = renderSize.height || 1
    const renderWidth = Math.max(
      1,
      Math.floor(containerWidth * dynamicResolution.currentPixelRatio)
    )
    const renderHeight = Math.max(
      1,
      Math.floor(containerHeight * dynamicResolution.currentPixelRatio)
    )

    const viewDir = controlsActive ? look.getDirection(delta) : defaultViewDir
    tempDirection.copy(viewDir).setY(0)
    if (tempDirection.lengthSq() > 0) tempDirection.normalize()

    rightDirection.crossVectors(tempDirection, upVector)
    if (rightDirection.lengthSq() > 0) rightDirection.normalize()

    moveDirection.set(0, 0, 0)

    if (controlsActive) {
      const { forward, backward, left, right, jump } = keyboard.state

      if (forward) moveDirection.add(tempDirection)
      if (backward) moveDirection.sub(tempDirection)
      if (left) moveDirection.sub(rightDirection)
      if (right) moveDirection.add(rightDirection)

      if (moveDirection.lengthSq() > 0) {
        moveDirection.normalize().multiplyScalar(player.speed * delta)
      }

      if (jump && player.isOnGround) {
        player.velocityY = player.jumpPower
        player.isOnGround = false
      }
    }

    // Gravity and jump.
    player.velocityY += player.gravity * delta
    const minY = player.height * 0.5

    if (player.position.y + player.velocityY * delta <= minY) {
      player.position.y = minY
      player.velocityY = 0.0
      player.isOnGround = true
    } else {
      player.position.y += player.velocityY * delta
      player.isOnGround = false
    }

    // Wall sliding collision on the XZ plane.
    const dx = moveDirection.x
    const dz = moveDirection.z

    nextPosition.copy(player.position)
    nextPosition.x = clamp(nextPosition.x + dx, worldMinX, worldMaxX)
    nextPosition.z = clamp(nextPosition.z + dz, worldMinZ, worldMaxZ)

    if (!collidesAt(nextPosition) && nextPosition.y >= 0) {
      player.position.copy(nextPosition)
    } else {
      const tryXFirst = Math.abs(dx) >= Math.abs(dz)
      if (tryXFirst) {
        tryPosition.copy(player.position)
        tryPosition.x = clamp(tryPosition.x + dx, worldMinX, worldMaxX)
        if (!collidesAt(tryPosition) && tryPosition.y >= 0) {
          player.position.copy(tryPosition)
        }
        tryPosition.copy(player.position)
        tryPosition.z = clamp(tryPosition.z + dz, worldMinZ, worldMaxZ)
        if (!collidesAt(tryPosition) && tryPosition.y >= 0) {
          player.position.copy(tryPosition)
        }
      } else {
        tryPosition.copy(player.position)
        tryPosition.z = clamp(tryPosition.z + dz, worldMinZ, worldMaxZ)
        if (!collidesAt(tryPosition) && tryPosition.y >= 0) {
          player.position.copy(tryPosition)
        }
        tryPosition.copy(player.position)
        tryPosition.x = clamp(tryPosition.x + dx, worldMinX, worldMaxX)
        if (!collidesAt(tryPosition) && tryPosition.y >= 0) {
          player.position.copy(tryPosition)
        }
      }
    }

    camera.position.copy(player.position)
    lookAtTargetStep.copy(player.position).add(viewDir)
    camera.lookAt(lookAtTargetStep)

    sculptureEntries.forEach(({ animationUniforms }) => {
      if (animationUniforms?.u_time) {
        animationUniforms.u_time.value = currentTime
      }
    })

    paintings.update({
      delta,
      time: currentTime,
      camera,
      viewDirection: viewDir,
      containerWidth,
      containerHeight,
      renderWidth,
      renderHeight,
      interactive: pointerLocked,
      paintActive: pointerLocked && isPaintButtonDown,
      paintToggle: pointerLocked && paintToggleQueued
    })
    paintToggleQueued = false

    // Adaptive resolution only while playing. Webcam preview on the splash
    // screen can spike GPU load; skipping downscales here prevents the canvas
    // from resizing behind the frosted overlay during camera startup.
    if (controlsActive) {
      dynamicResolution.sampleFrames += 1
      dynamicResolution.sampleDeltaSum += delta
      dynamicResolution.sampleDeltaMax = Math.max(dynamicResolution.sampleDeltaMax, delta)
      if (dynamicResolution.sampleFrames >= 24) {
        const avgDelta = dynamicResolution.sampleDeltaSum / dynamicResolution.sampleFrames
        const avgFps = 1 / Math.max(avgDelta, 1e-6)
        let nextPixelRatio = dynamicResolution.currentPixelRatio

        // Emergency drop for hard stutter frames.
        if (dynamicResolution.sampleDeltaMax > 1 / 20) {
          nextPixelRatio = Math.max(
            dynamicResolution.minPixelRatio,
            dynamicResolution.currentPixelRatio - 0.055
          )
        } else if (avgFps < 50) {
          nextPixelRatio = Math.max(
            dynamicResolution.minPixelRatio,
            dynamicResolution.currentPixelRatio - 0.03
          )
        } else if (avgFps > 58) {
          nextPixelRatio = Math.min(
            dynamicResolution.maxPixelRatio,
            dynamicResolution.currentPixelRatio + 0.035
          )
        }

        if (Math.abs(nextPixelRatio - dynamicResolution.currentPixelRatio) > 0.01) {
          dynamicResolution.currentPixelRatio = nextPixelRatio
          renderer.setPixelRatio(nextPixelRatio)
          renderer.setSize(renderSize.width, renderSize.height, false)
        }

        dynamicResolution.sampleFrames = 0
        dynamicResolution.sampleDeltaSum = 0
        dynamicResolution.sampleDeltaMax = 0
      }
    }
  }

  const renderStill = () => {
    if (disposed) return
    handleResize()
    renderer.render(scene, camera)
  }

  const start = () => {
    if (disposed) return
    warmUpRenderer()
    warmUpInteractions()
    updateFramePacing()
    loop.start()
  }
  const stop = () => loop.stop()
  const setActive = (active) => {
    if (disposed) return
    controlsActive = active
    updateFramePacing()
    if (active) warmUpInteractions()
  }

  const disposeMaterial = (material) => {
    if (Array.isArray(material)) {
      material.forEach((m) => m?.dispose && m.dispose())
    } else {
      material?.dispose && material.dispose()
    }
  }

  const dispose = () => {
    if (disposed) return
    disposed = true
    stop()
    document.removeEventListener('pointerlockchange', onPointerLockChange)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('mousedown', onMouseDown)
    window.removeEventListener('mouseup', onMouseUp)
    window.removeEventListener('blur', onWindowBlur)
    keyboard.dispose()
    look.dispose()
    if (resizeObserver) {
      resizeObserver.disconnect()
    } else {
      window.removeEventListener('resize', handleResize)
    }

    // Scene objects.
    scene.remove(floor)
    floor.geometry.dispose()
    disposeMaterial(floor.material)
    disposeSharedFloorResources()

    room.walls.forEach((wall) => scene.remove(wall))
    room.ceilings.forEach((ceiling) => scene.remove(ceiling))
    room.panels.forEach((panel) => scene.remove(panel))
    room.dispose()
    paintings.dispose()

    panelLights.forEach((light) => scene.remove(light))

    debugLightMarkers.forEach((m) => scene.remove(m))
    lightRectangles.forEach((rect) => {
      scene.remove(rect)
    })
    lightRectangleMaterial.dispose()
    debugMarkerGeo?.dispose?.()
    debugMarkerMat?.dispose?.()

    nameplates.forEach((p) => scene.remove(p))
    nameplateDisposers.forEach((d) => d?.())
    disposeSharedNameplateResources()

    sculptureEntries.forEach(({ pedestal, sculptureMesh, sculptureGeometry, sculptureMaterial }) => {
      scene.remove(pedestal)
      if (sculptureMesh) {
        scene.remove(sculptureMesh)
      }
      sculptureGeometry?.dispose?.()
      sculptureMaterial?.dispose?.()
    })
    pedestalGeometryCache.forEach((geometry) => geometry.dispose())
    pedestalMat.dispose()
    envRenderTarget?.dispose?.()
    disposeRenderer()
  }

  const setPortraitVideoSource = (source) => {
    paintings.setPortraitVideoSource(source)
  }

  return { start, stop, dispose, renderStill, setActive, setPortraitVideoSource }
}
