/*
 * Painting system for every wall piece in the gallery.
 *
 * This file turns the painting catalogue into meshes, shader materials, video
 * textures, feedback render targets, nameplate data, raycast interaction, warmup
 * passes, visibility culling, and per-frame updates. It is the largest painting
 * module because the gallery pieces all share placement and interaction rules,
 * but their effects need different GPU resources.
 *
 * The main engine should not need to know whether a painting is a static shader,
 * a video toggle, a trail buffer, a pond ripple, or a CRT screen. Each entry here
 * exposes the same shape: mesh, optional resolution update, optional warmup, frame
 * update, and dispose.
 *
 * Interaction is kept cheap by raycasting only visible interactive paintings and
 * by skipping hit updates when controls are inactive. Feedback effects use small
 * render targets so brush trails and chromatic trails can persist over time
 * without rendering a full extra scene at display resolution.
 */
import {
  CanvasTexture,
  Frustum,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  VideoTexture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget
} from 'three'
import { createPainting } from './painting'
import {
  PAINTING_DEFINITIONS,
  PAINTING_VERTEX_SHADER
} from './painting-config'
import {
  applyPortraitVideoSource,
  getHiddenVideoRoot,
  PORTRAIT_VIDEO_URL,
  styleHiddenVideoElement
} from './video-source'

// Builds every gallery painting: materials, interaction, visibility culling,
// and per-type setup (CRT, feedback trails, video textures, etc.).

const FULLSCREEN_VERTEX_SHADER = /* glsl */ `
  /*
   * Fullscreen Pass Vertex Shader
   *
   * This shader draws a full-screen quad for offscreen feedback passes. The
   * input geometry is already in clip-space shape, so gl_Position can be built
   * directly from position instead of using the scene camera matrices.
   *
   * UVs are passed through unchanged. The fragment pass uses those UVs as a 0..1
   * canvas for reading and writing render targets, which keeps ping-pong buffers
   * aligned from one frame to the next.
   *
   * Keeping this pass this small matters because it runs as plumbing for heavier
   * effects. All interesting math belongs in the feedback fragment shader; this
   * stage only makes sure each pixel of the render target receives one fragment.
   */
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`

// Sumi ink — feedback pass that accumulates ink density in a ping-pong target.
const createFeedbackFragmentShader = (resolution) => /* glsl */ `
  /*
   * Sumi Ink Feedback Shader
   *
   * This pass treats the render target as a density field. The previous frame is
   * sampled from bufferTexture, pulled slightly along a flow vector, blurred
   * with neighbor samples, then multiplied by decay so old ink dries away over
   * time.
   *
   * Pointer motion is projected into a local brush frame. dir follows the
   * stroke, side is its perpendicular, along measures distance down the stroke,
   * and across measures distance across the brush. Those coordinates make the
   * brush head, bristles, angled hairs, ragged edge, and bleed easy to shape
   * with exp(), smoothstep(), and fbm noise.
   *
   * Speed changes brush width and strength. Slow motion leaves a tighter mark,
   * while faster motion widens the stroke and makes dry-brush breakup more
   * visible. Curl noise bends the old buffer as it feeds forward, so ink keeps
   * drifting slightly instead of freezing into a perfect stamp.
   *
   * The output is a single grayscale density value. The display pass turns that
   * density into paper and ink color, but this pass owns the temporal behavior.
   */
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D bufferTexture;
  uniform vec2 u_hit;
  uniform vec2 u_dir;
  uniform float u_strength;
  uniform float u_decay;
  uniform float u_speed;
  uniform float u_time;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;

    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }

    return value;
  }

  float inkFromColor(vec3 color) {
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    return clamp((0.72 - luma) / 0.68, 0.0, 1.0);
  }

  void main() {
    vec2 px = vec2(1.0) / vec2(${resolution.toFixed(1)});
    vec2 toHit = vUv - u_hit;
    vec2 dir = length(u_dir) > 0.001 ? normalize(u_dir) : vec2(0.0, 1.0);
    vec2 side = vec2(-dir.y, dir.x);
    float speed = clamp(u_speed, 0.0, 1.0);
    float paperGrain = fbm(vUv * vec2(85.0, 115.0));
    float curl = fbm(vUv * 9.0 + vec2(u_time * 0.04, -u_time * 0.03)) - 0.5;
    vec2 flow = (-dir * (0.08 + speed * 0.18) + side * curl * 0.35) * px;

    vec2 pxX = vec2(px.x, 0.0);
    vec2 pxY = vec2(0.0, px.y);
    float ink = texture2D(bufferTexture, vUv + flow).r * 0.52;
    ink += texture2D(bufferTexture, vUv + pxX).r * 0.12;
    ink += texture2D(bufferTexture, vUv - pxX).r * 0.12;
    ink += texture2D(bufferTexture, vUv + pxY).r * 0.12;
    ink += texture2D(bufferTexture, vUv - pxY).r * 0.12;
    float dryNoise = fbm(vUv * vec2(42.0, 57.0) + u_time * 0.08);
    ink = max(ink * u_decay - mix(0.0005, 0.0016, dryNoise), 0.0);

    float along = dot(toHit, dir);
    float across = dot(toHit, side);
    float d = length(toHit);
    float bristleNoise = fbm(vec2(across * 85.0, along * 18.0) + u_time * 0.04);
    float width = mix(0.018, 0.068, speed);
    float angleNoise = fbm(u_hit * 23.0 + vec2(u_time * 0.12, -u_time * 0.07)) - 0.5;
    vec2 dirA = normalize(dir + side * (0.38 + angleNoise * 0.35));
    vec2 dirB = normalize(dir - side * (0.42 - angleNoise * 0.25));
    vec2 sideA = vec2(-dirA.y, dirA.x);
    vec2 sideB = vec2(-dirB.y, dirB.x);
    float alongA = dot(toHit, dirA);
    float acrossA = dot(toHit, sideA);
    float alongB = dot(toHit, dirB);
    float acrossB = dot(toHit, sideB);
    float bristleA = smoothstep(0.18, 0.82, fbm(vec2(across * 120.0, along * 26.0)));
    float bristleB = smoothstep(0.25, 0.9, fbm(vec2(across * 210.0 + 9.0, along * 18.0 - 3.0)));
    float headShape = exp(-pow(abs(across) / (width * (0.75 + bristleA * 0.55)), 1.7)) *
      exp(-pow(max(abs(along) - width * 0.55, 0.0) / (width * 0.75), 1.25));
    float head = headShape * (0.75 + 0.25 * bristleB);
    float body = exp(-pow(abs(across) / width, 1.25)) *
      smoothstep(0.075, -0.012, along) *
      smoothstep(-0.22, -0.015, along);
    float angledA = exp(-pow(abs(acrossA) / (width * 0.52), 1.1)) *
      smoothstep(0.055, -0.01, alongA) *
      smoothstep(-0.16, -0.012, alongA);
    float angledB = exp(-pow(abs(acrossB) / (width * 0.42), 1.1)) *
      smoothstep(0.045, -0.01, alongB) *
      smoothstep(-0.13, -0.012, alongB);
    float dryBrush = smoothstep(0.16, 0.78, bristleNoise + speed * 0.18);
    float raggedEdge = smoothstep(width * (1.35 + bristleNoise * 0.55), width * 0.42, abs(across));
    float bleed = exp(-abs(d - width * 1.25) / (width * 0.28)) * (0.3 + 0.55 * paperGrain);

    float bristles = max(angledA * 0.52, angledB * 0.4);
    float freshInk = (head * 0.56 + body * raggedEdge * dryBrush * 0.45 + bristles + bleed * 0.1) * u_strength;
    ink = clamp(max(ink, freshInk), 0.0, 1.0);

    gl_FragColor = vec4(vec3(ink), 1.0);
  }
`

// Sumi ink — display pass that renders density as brush strokes on paper.
const INK_DISPLAY_FRAGMENT_SHADER = /* glsl */ `
  /*
   * Sumi Ink Display Shader
   *
   * This pass reads the density produced by the feedback shader and translates
   * it into visible paper and ink. The buffer red channel is treated as
   * coverage: near zero means clean paper, and values near one mean wet dark
   * ink.
   *
   * Paper texture is procedural. Two fbm fields make grain and long fibers, then
   * those fields tint and darken the base paper color. This gives the background
   * a material feel even where there is no stroke density.
   *
   * Ink color moves through bleed, dry ink, and wet ink using smoothstep bands.
   * Low coverage is gray and soft, mid coverage becomes dry black, and high
   * coverage turns almost blue-black. The final mix uses coverage as the alpha
   * between paper and ink rather than drawing a separate transparent layer.
   *
   * A light vignette darkens the edges after the paper/ink mix. That keeps the
   * brush piece focused in the center of the painting and matches the other
   * gallery shader treatments.
   */
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D bufferTexture;
  uniform float u_time;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;

    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }

    return value;
  }

  void main() {
    float ink = texture2D(bufferTexture, vUv).r;
    float grain = fbm(vUv * vec2(70.0, 110.0));
    float fibers = fbm(vec2(vUv.x * 18.0, vUv.y * 220.0));

    vec3 paper = vec3(0.955, 0.94, 0.905);
    paper *= 0.965 + grain * 0.055;
    paper -= fibers * vec3(0.025, 0.022, 0.018);

    vec3 dryInk = vec3(0.025, 0.026, 0.032);
    vec3 wetInk = vec3(0.004, 0.006, 0.012);
    vec3 bleed = vec3(0.36, 0.37, 0.38);
    vec3 inkColor = mix(bleed, dryInk, smoothstep(0.08, 0.42, ink));
    inkColor = mix(inkColor, wetInk, smoothstep(0.62, 1.0, ink));

    float coverage = smoothstep(0.012, 0.9, ink);
    vec3 color = mix(paper, inkColor, coverage);
    color *= 1.0 - length(vUv - 0.5) * 0.18;

    gl_FragColor = vec4(color, 1.0);
  }
`

const SIDE_DOUBLE = 2

export const createPaintings = ({ scene, renderer, roomSize, wallThickness }) => {
  const initTexture = (tex) => renderer.initTexture?.(tex)
  const loader = new TextureLoader()
  const fallbackUv = new Vector2(0.5, 0.5)
  const tempUv = new Vector2()
  const paintingGeometry = new PlaneGeometry(1.6, 2.4, 1, 1)
  paintingGeometry.computeBoundingSphere()
  paintingGeometry.computeBoundingBox()
  const fullscreenQuadGeometry = new PlaneGeometry(2, 2)
  const baseInteractionRes = Math.round(288 * Math.min(1.08, renderer.getPixelRatio() + 0.08))
  const interactionRtRes = Math.max(288, Math.min(320, baseInteractionRes))
  const videoTextureCache = new Map()
  let asciiGlyphAtlas = null
  let disposed = false

  const loadTexture = (textureConfig) => {
    if (!textureConfig?.url) return null
    return loader.load(textureConfig.url, (tex) => {
      if (disposed) {
        tex.dispose()
        return
      }
      tex.colorSpace = SRGBColorSpace
      tex.flipY = false
      initTexture(tex)
    })
  }

  // One hidden <video> per URL, shared across every painting that needs it.
  const createHiddenVideoTexture = (textureConfig) => {
    if (!textureConfig?.url || typeof document === 'undefined') return null
    const cached = videoTextureCache.get(textureConfig.url)
    if (cached) {
      cached.refs += 1
      return {
        texture: cached.texture,
        dispose: () => {
          cached.refs -= 1
          if (cached.refs > 0) return
          cached.video.pause()
          if (cached.video.srcObject) {
            cached.video.srcObject = null
          } else {
            cached.video.removeAttribute('src')
            cached.video.load()
          }
          cached.video.remove()
          cached.texture.dispose()
          videoTextureCache.delete(textureConfig.url)
        }
      }
    }

    const video = document.createElement('video')
    styleHiddenVideoElement(video)
    ;(getHiddenVideoRoot() || document.body).appendChild(video)

    if (textureConfig.url === PORTRAIT_VIDEO_URL) {
      applyPortraitVideoSource(video, { useWebcam: false })
    } else {
      video.src = textureConfig.url
      video.crossOrigin = 'anonymous'
      video.loop = true
      video.load()
      const playPromise = video.play()
      if (playPromise?.catch) playPromise.catch(() => {})
    }

    const texture = new VideoTexture(video)
    texture.colorSpace = SRGBColorSpace
    texture.flipY = false
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter
    initTexture(texture)

    videoTextureCache.set(textureConfig.url, {
      video,
      texture,
      refs: 1
    })

    return {
      texture,
      dispose: () => {
        const entry = videoTextureCache.get(textureConfig.url)
        if (!entry) return
        entry.refs -= 1
        if (entry.refs > 0) return
        entry.video.pause()
        if (entry.video.srcObject) {
          entry.video.srcObject = null
        } else {
          entry.video.removeAttribute('src')
          entry.video.load()
        }
        entry.video.remove()
        entry.texture.dispose()
        videoTextureCache.delete(textureConfig.url)
      }
    }
  }

  const setPortraitVideoSource = ({ useWebcam = false, stream = null } = {}) => {
    // Shared by all six Room 3 pieces. The play overlay defers webcam until
    // the user clicks Play; until then this keeps reading the bundled clip.
    const entry = videoTextureCache.get(PORTRAIT_VIDEO_URL)
    if (!entry) return

    const video = entry.video
    const wantsWebcam = Boolean(useWebcam && stream)
    const unchanged = wantsWebcam
      ? video.srcObject === stream && !video.hasAttribute('src')
      : !video.srcObject && video.src === PORTRAIT_VIDEO_URL

    if (unchanged) return

    applyPortraitVideoSource(video, { useWebcam, stream }).then(() => {
      entry.texture.needsUpdate = true
    })
  }

  const getAsciiGlyphAtlas = () => {
    if (asciiGlyphAtlas || typeof document === 'undefined') return asciiGlyphAtlas

    const cols = 16
    const rows = 6
    const cell = 32
    const canvas = document.createElement('canvas')
    canvas.width = cols * cell
    canvas.height = rows * cell
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 30px "Courier New", monospace'

    // Printable ASCII characters from space (32) through DEL-adjacent range.
    for (let code = 32; code < 128; code++) {
      const index = code - 32
      const x = (index % cols) * cell + cell * 0.5
      const y = Math.floor(index / cols) * cell + cell * 0.54
      ctx.fillText(String.fromCharCode(code), x, y)
    }

    asciiGlyphAtlas = new CanvasTexture(canvas)
    asciiGlyphAtlas.colorSpace = SRGBColorSpace
    asciiGlyphAtlas.minFilter = LinearFilter
    asciiGlyphAtlas.magFilter = LinearFilter
    asciiGlyphAtlas.needsUpdate = true
    initTexture(asciiGlyphAtlas)
    return asciiGlyphAtlas
  }

  const createShaderEntry = (definition) => {
    const uniforms = {}
    if (definition.updateMode) {
      uniforms.u_time = { value: 0 }
    }
    if (definition.usesHit) {
      uniforms.u_hit = { value: new Vector2(0.5, 0.5) }
    }
    if (definition.usesSpeed) {
      uniforms.u_speed = { value: 0.0 }
    }
    if (definition.usesResolution) {
      uniforms.u_resolution = { value: new Vector2(1, 1) }
    }

    const texture = loadTexture(definition.texture)
    if (texture && definition.texture?.uniform) {
      uniforms[definition.texture.uniform] = { value: texture }
    }

    const material = new ShaderMaterial({
      uniforms,
      vertexShader: PAINTING_VERTEX_SHADER,
      fragmentShader: definition.fragmentShader,
      transparent: definition.transparent ?? false,
      depthTest: true,
      depthWrite: definition.depthWrite ?? true,
      side: SIDE_DOUBLE
    })
    const mesh = new Mesh(paintingGeometry, material)
    mesh.renderOrder = definition.renderOrder ?? 20
    scene.add(mesh)

    const interactionUv = new Vector2(0.5, 0.5)
    const lastInteractionUv = new Vector2(0.5, 0.5)
    let interactionForce = 0

    return {
      key: definition.key,
      label: definition.label,
      plaqueInteractive: Boolean(definition.plaqueInteractive),
      mesh,
      requiresHit: Boolean(definition.usesHit || definition.updateMode === 'hover'),
      currentHit: null,
      setResolution:
        definition.usesResolution
          ? (width, height) => uniforms.u_resolution.value.set(width, height)
          : null,
      updateFrame: ({ delta, time, hit }) => {
        if (definition.updateMode === 'basic') {
          if (hit?.uv) {
            interactionUv.copy(hit.uv)
            tempUv.copy(interactionUv).sub(lastInteractionUv)
            const speed = delta > 0 ? tempUv.length() / delta : 0
            lastInteractionUv.copy(interactionUv)
            const target = Math.min(speed * 2.0, 1.5)
            interactionForce += (target - interactionForce) * Math.min(delta * 5.0, 1.0)
            uniforms.u_hit.value.copy(interactionUv)
            uniforms.u_speed.value = interactionForce
          } else {
            interactionForce *= 0.92
            uniforms.u_speed.value = interactionForce
          }
        } else if (definition.updateMode === 'hover') {
          interactionUv.copy(hit?.uv || fallbackUv)
          if (uniforms.u_hit) {
            uniforms.u_hit.value.copy(interactionUv)
          }
        }

        if (uniforms.u_time) {
          uniforms.u_time.value = time
        }
      },
      dispose: () => {
        material.dispose()
        texture?.dispose?.()
        scene.remove(mesh)
      }
    }
  }

  const createTrailEntry = (definition) => {
    const trailScene = new Scene()
    const trailCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const rtA = new WebGLRenderTarget(interactionRtRes, interactionRtRes, {
      magFilter: LinearFilter,
      minFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false
    })
    const rtB = rtA.clone()
    let ping = rtA
    let pong = rtB

    const trailUniforms = {
      bufferTexture: { value: rtA.texture },
      u_hit: { value: new Vector2(0.5, 0.5) },
      u_dir: { value: new Vector2(0.0, 1.0) },
      u_strength: { value: 0.0 },
      u_decay: { value: 0.992 },
      u_speed: { value: 0.0 },
      u_time: { value: 0.0 }
    }

    const trailMat = new ShaderMaterial({
      uniforms: trailUniforms,
      vertexShader: FULLSCREEN_VERTEX_SHADER,
      fragmentShader: createFeedbackFragmentShader(interactionRtRes)
    })
    trailScene.add(new Mesh(fullscreenQuadGeometry, trailMat))

    const displayUniforms = {
      bufferTexture: { value: ping.texture },
      u_time: { value: 0.0 }
    }
    const material = new ShaderMaterial({
      uniforms: displayUniforms,
      vertexShader: PAINTING_VERTEX_SHADER,
      fragmentShader: INK_DISPLAY_FRAGMENT_SHADER,
      side: SIDE_DOUBLE,
      depthTest: true,
      depthWrite: true
    })
    const mesh = new Mesh(paintingGeometry, material)
    mesh.renderOrder = definition.renderOrder ?? 20
    scene.add(mesh)

    const hoverUv = new Vector2(0.5, 0.5)
    const lastHoverUv = new Vector2(0.5, 0.5)

    const warmUp = () => {
      renderer.setRenderTarget(ping)
      renderer.render(trailScene, trailCam)
      renderer.setRenderTarget(pong)
      renderer.render(trailScene, trailCam)
      renderer.setRenderTarget(null)
    }

    return {
      key: definition.key,
      label: definition.label,
      plaqueInteractive: Boolean(definition.plaqueInteractive),
      mesh,
      requiresHit: true,
      clickRequired: Boolean(definition.clickRequired),
      skipSyntheticWarmUp: true,
      currentHit: null,
      warmUp,
      updateFrame: ({ delta, time, hit, frameCounter, trailUpdateInterval }) => {
        let speed = 0
        if (hit?.uv) {
          hoverUv.copy(hit.uv)
          tempUv.copy(hoverUv).sub(lastHoverUv)
          speed = delta > 0 ? tempUv.length() / delta : 0
          if (tempUv.lengthSq() > 1e-8) {
            trailUniforms.u_dir.value.copy(tempUv).normalize()
          }
          lastHoverUv.copy(hoverUv)
        }

        const strength = hit?.uv ? Math.min(speed * 1.0 + 0.42, 0.88) : 0.0

        trailUniforms.u_hit.value.copy(hoverUv)
        trailUniforms.u_strength.value = strength
        trailUniforms.u_speed.value = Math.min(speed * 2.0, 1.0)
        trailUniforms.u_time.value = time
        displayUniforms.u_time.value = time

        const updateInterval = hit?.uv ? trailUpdateInterval : trailUpdateInterval * 3
        if (frameCounter % updateInterval === 0) {
          renderer.setRenderTarget(pong)
          renderer.render(trailScene, trailCam)
          renderer.setRenderTarget(null)

          const nextTarget = ping
          ping = pong
          pong = nextTarget
          displayUniforms.bufferTexture.value = ping.texture
          trailUniforms.bufferTexture.value = ping.texture
        }
      },
      dispose: () => {
        material.dispose()
        trailMat.dispose()
        rtA.dispose()
        rtB.dispose()
        scene.remove(mesh)
      }
    }
  }

  const createPondEntry = (definition) => {
    const texture = loadTexture(definition.texture)
    const eventCount = definition.eventCount ?? 8
    const uniforms = {
      u_time: { value: 0 },
      u_hit: { value: new Vector2(0.5, 0.5) },
      u_dir: { value: new Vector2(0.0, 0.0) },
      u_speed: { value: 0.0 },
      u_hover: { value: 0.0 },
      u_resolution: { value: new Vector2(1, 1) },
      [definition.texture.uniform]: { value: texture },
      u_events: {
        value: Array.from({ length: eventCount }, () => new Vector4(0, 0, 0, 0))
      },
      u_eventDirs: {
        value: Array.from({ length: eventCount }, () => new Vector2(0, 0))
      },
      u_eventRotations: {
        value: Array.from({ length: eventCount }, () => 0)
      }
    }
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: PAINTING_VERTEX_SHADER,
      fragmentShader: definition.fragmentShader,
      depthTest: true,
      depthWrite: true,
      side: SIDE_DOUBLE
    })
    const mesh = new Mesh(paintingGeometry, material)
    mesh.renderOrder = definition.renderOrder ?? 20
    scene.add(mesh)

    const pondUv = new Vector2(0.5, 0.5)
    const lastPondUv = new Vector2(0.5, 0.5)
    const prevPondUv = new Vector2(0.5, 0.5)
    const lastPondEmitUv = new Vector2(0.5, 0.5)
    const pondDir = new Vector2(0, 0)
    let pondForce = 0
    let lastPondEmit = -999

    return {
      key: definition.key,
      label: definition.label,
      plaqueInteractive: Boolean(definition.plaqueInteractive),
      mesh,
      requiresHit: true,
      currentHit: null,
      setResolution: (width, height) => uniforms.u_resolution.value.set(width, height),
      updateFrame: ({ delta, time, hit }) => {
        prevPondUv.copy(pondUv)

        if (hit?.uv) {
          pondUv.copy(hit.uv)
          tempUv.copy(pondUv).sub(lastPondUv)
          const speed = delta > 0 ? tempUv.length() / delta : 0
          lastPondUv.copy(pondUv)
          const target = Math.min(speed * 2.0, 1.5)
          pondForce += (target - pondForce) * Math.min(delta * 5.0, 1.0)
          uniforms.u_hit.value.copy(pondUv)
          uniforms.u_speed.value = pondForce
        } else {
          pondForce *= 0.92
          uniforms.u_speed.value = pondForce
        }

        uniforms.u_time.value = time
        const pondHover = hit?.uv ? 1.0 : 0.0
        uniforms.u_hover.value = pondHover

        if (pondHover > 0.5 && pondForce > 0.02) {
          const distSince = lastPondEmitUv.distanceTo(pondUv)
          if (distSince > 0.012 || time - lastPondEmit > 0.06) {
            pondDir.copy(pondUv).sub(lastPondEmitUv)
            if (pondDir.lengthSq() > 1e-8) {
              pondDir.normalize()
            } else {
              pondDir.copy(pondUv).sub(prevPondUv)
              if (pondDir.lengthSq() > 1e-8) {
                pondDir.normalize()
              } else {
                pondDir.set(0.0, 0.0)
              }
            }
            uniforms.u_dir.value.copy(pondDir)

            const events = uniforms.u_events.value
            const dirs = uniforms.u_eventDirs.value
            const rotations = uniforms.u_eventRotations.value
            for (let i = events.length - 1; i > 0; i--) {
              events[i].copy(events[i - 1])
              dirs[i].copy(dirs[i - 1])
              rotations[i] = rotations[i - 1]
            }

            const amp = 0.08 + 0.14 * Math.min(pondForce / 1.5, 1.0)
            events[0].set(pondUv.x, pondUv.y, time, amp)
            dirs[0].copy(pondDir)
            rotations[0] = Math.random() * Math.PI * 2.0
            lastPondEmit = time
            lastPondEmitUv.copy(pondUv)
          } else {
            pondDir.copy(pondUv).sub(prevPondUv)
            if (pondDir.lengthSq() > 1e-8) pondDir.normalize()
            else pondDir.set(0.0, 0.0)
            uniforms.u_dir.value.copy(pondDir)
          }
        } else {
          pondDir.set(0.0, 0.0)
          uniforms.u_dir.value.copy(pondDir)
        }
      },
      dispose: () => {
        material.dispose()
        texture?.dispose?.()
        scene.remove(mesh)
      }
    }
  }

  const createChromaticEntry = (definition) => {
    const trailScene = new Scene()
    const trailCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const rtA = new WebGLRenderTarget(interactionRtRes, interactionRtRes, {
      magFilter: LinearFilter,
      minFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false
    })
    const rtB = rtA.clone()
    let ping = rtA
    let pong = rtB

    const trailUniforms = {
      bufferTexture: { value: rtA.texture },
      u_hit: { value: new Vector2(0.5, 0.5) },
      u_strength: { value: 0.0 },
      u_decay: { value: 0.96 },
      u_speed: { value: 0.0 }
    }
    const trailMat = new ShaderMaterial({
      uniforms: trailUniforms,
      vertexShader: FULLSCREEN_VERTEX_SHADER,
      fragmentShader: createFeedbackFragmentShader(interactionRtRes)
    })
    trailScene.add(new Mesh(fullscreenQuadGeometry, trailMat))

    const baseTexture = loadTexture(definition.texture)
    const uniforms = {
      u_time: { value: 0 },
      u_hit: { value: new Vector2(0.5, 0.5) },
      u_speed: { value: 0.0 },
      u_strength: { value: 0.0 },
      u_resolution: { value: new Vector2(1, 1) },
      u_trailTexture: { value: ping.texture },
      [definition.texture.uniform]: { value: baseTexture }
    }
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: PAINTING_VERTEX_SHADER,
      fragmentShader: definition.fragmentShader,
      depthTest: true,
      depthWrite: true,
      side: SIDE_DOUBLE
    })
    const mesh = new Mesh(paintingGeometry, material)
    mesh.renderOrder = definition.renderOrder ?? 20
    scene.add(mesh)

    const hoverUv = new Vector2(0.5, 0.5)
    const lastHoverUv = new Vector2(0.5, 0.5)
    let chromaticStrength = 0.12

    const warmUp = () => {
      renderer.setRenderTarget(pong)
      renderer.render(trailScene, trailCam)
      renderer.setRenderTarget(null)
    }

    return {
      key: definition.key,
      label: definition.label,
      plaqueInteractive: Boolean(definition.plaqueInteractive),
      mesh,
      requiresHit: true,
      currentHit: null,
      setResolution: (width, height) => uniforms.u_resolution.value.set(width, height),
      warmUp,
      updateFrame: ({ delta, time, hit, frameCounter, trailUpdateInterval }) => {
        hoverUv.copy(hit?.uv || fallbackUv)
        tempUv.copy(hoverUv).sub(lastHoverUv)
        const speed = delta > 0 ? tempUv.length() / delta : 0
        lastHoverUv.copy(hoverUv)

        const targetStrength = hit?.uv
          ? Math.min(speed * 3.4 + 0.2, 1.0)
          : 0.12
        chromaticStrength += (targetStrength - chromaticStrength) * Math.min(delta * 10.0, 1.0)

        trailUniforms.u_hit.value.copy(hoverUv)
        trailUniforms.u_strength.value = chromaticStrength
        trailUniforms.u_speed.value = Math.min(speed * 2.0, 1.0)

        const trailSettled = !hit?.uv && chromaticStrength <= 0.16
        const updateInterval = trailSettled ? trailUpdateInterval * 3 : trailUpdateInterval
        if (frameCounter % updateInterval === 0) {
          renderer.setRenderTarget(pong)
          renderer.render(trailScene, trailCam)
          renderer.setRenderTarget(null)

          const nextTarget = ping
          ping = pong
          pong = nextTarget
          uniforms.u_trailTexture.value = ping.texture
          trailUniforms.bufferTexture.value = ping.texture
        }

        uniforms.u_time.value = time
        uniforms.u_hit.value.copy(hoverUv)
        uniforms.u_speed.value = Math.min(speed * 2.0, 1.0)
        uniforms.u_strength.value = chromaticStrength
      },
      dispose: () => {
        material.dispose()
        baseTexture?.dispose?.()
        trailMat.dispose()
        rtA.dispose()
        rtB.dispose()
        scene.remove(mesh)
      }
    }
  }

  const createCrtEntry = (definition) => {
    const painting = createPainting(roomSize, wallThickness, {
      onTextureReady: initTexture,
      geometry: paintingGeometry
    })
    scene.add(painting.mesh)

    return {
      key: definition.key,
      label: definition.label,
      plaqueInteractive: Boolean(definition.plaqueInteractive),
      mesh: painting.mesh,
      requiresHit: true,
      currentHit: null,
      updateFrame: ({ time, hit, containerWidth, containerHeight }) => {
        const hitUv = hit?.uv || fallbackUv
        painting.update(hitUv, time, containerWidth, containerHeight)
      },
      dispose: () => {
        scene.remove(painting.mesh)
        painting.dispose()
      }
    }
  }

  const createVideoDitherEntry = (definition) => {
    const uniforms = {
      u_time: { value: 0.0 },
      u_resolution: { value: new Vector2(1, 1) },
      u_effectEnabled: { value: 1.0 },
      [definition.texture.uniform]: { value: null }
    }
    if (definition.usesAsciiGlyphAtlas) {
      uniforms.u_glyphTexture = { value: getAsciiGlyphAtlas() }
    }
    const videoResource = createHiddenVideoTexture(definition.texture)
    if (videoResource) {
      uniforms[definition.texture.uniform].value = videoResource.texture
    }

    const material = new ShaderMaterial({
      uniforms,
      vertexShader: PAINTING_VERTEX_SHADER,
      fragmentShader: definition.fragmentShader,
      depthTest: true,
      depthWrite: true,
      side: SIDE_DOUBLE
    })
    const mesh = new Mesh(paintingGeometry, material)
    mesh.renderOrder = definition.renderOrder ?? 20
    scene.add(mesh)

    let effectEnabled = true

    return {
      key: definition.key,
      label: definition.label,
      plaqueInteractive: Boolean(definition.plaqueInteractive),
      clickRequired: Boolean(definition.clickRequired),
      mesh,
      requiresHit: true,
      currentHit: null,
      setResolution: (width, height) => uniforms.u_resolution.value.set(width, height),
      updateFrame: ({ time, hit, clickTriggered }) => {
        uniforms.u_time.value = time
        if (clickTriggered && hit?.uv) {
          effectEnabled = !effectEnabled
          uniforms.u_effectEnabled.value = effectEnabled ? 1.0 : 0.0
        }
      },
      dispose: () => {
        material.dispose()
        videoResource?.dispose?.()
        scene.remove(mesh)
      }
    }
  }

  const createEntry = (definition) => {
    switch (definition.type) {
      case 'crt':
        return createCrtEntry(definition)
      case 'videoDither':
        return createVideoDitherEntry(definition)
      case 'trail':
        return createTrailEntry(definition)
      case 'pond':
        return createPondEntry(definition)
      case 'chromatic':
        return createChromaticEntry(definition)
      case 'shader':
      default:
        return createShaderEntry(definition)
    }
  }

  const paintingEntries = PAINTING_DEFINITIONS.map(createEntry)
  paintingEntries.forEach((entry) => {
    entry.mesh.userData.paintingEntry = entry
  })
  const paintingMeshes = paintingEntries.map((entry) => entry.mesh)
  const interactivePaintingEntries = paintingEntries.filter((entry) => entry.requiresHit)
  const interactivePaintingMeshes = interactivePaintingEntries.map((entry) => entry.mesh)
  const paintingLabels = paintingEntries.map((entry) => ({
    label: entry.label,
    interactive: Boolean(entry.plaqueInteractive),
    clickRequired: Boolean(entry.clickRequired)
  }))
  const resizableEntries = paintingEntries.filter((entry) => typeof entry.setResolution === 'function')

  const raycaster = new Raycaster()
  const rayDir = new Vector3()
  const hitResults = []
  const frustum = new Frustum()
  const projScreenMatrix = new Matrix4()
  const visibleEntries = []
  const interactiveVisibleEntries = []
  const interactiveVisibleMeshes = []
  const lastCameraPosition = new Vector3()
  const lastViewDirection = new Vector3()
  let hasCameraState = false
  let frameCounter = 0
  let shouldUpdateHits = true
  let warmedUp = false
  let interactionWarmDone = false
  let lastResolutionWidth = -1
  let lastResolutionHeight = -1

  const updateVisibleMeshes = (camera) => {
    camera.updateMatrixWorld()
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projScreenMatrix)
    visibleEntries.length = 0
    interactiveVisibleEntries.length = 0
    interactiveVisibleMeshes.length = 0
    for (let i = 0; i < paintingEntries.length; i++) {
      const entry = paintingEntries[i]
      if (frustum.intersectsObject(entry.mesh)) {
        visibleEntries.push(entry)
        if (entry.requiresHit) {
          interactiveVisibleEntries.push(entry)
          interactiveVisibleMeshes.push(entry.mesh)
        }
      }
    }
  }

  const didCameraStateChange = (camera, viewDirection) => {
    if (!hasCameraState) {
      hasCameraState = true
      lastCameraPosition.copy(camera.position)
      lastViewDirection.copy(viewDirection)
      return true
    }

    const positionChanged = lastCameraPosition.distanceToSquared(camera.position) > 1e-6
    const directionChanged = lastViewDirection.distanceToSquared(viewDirection) > 1e-6

    if (positionChanged) lastCameraPosition.copy(camera.position)
    if (directionChanged) lastViewDirection.copy(viewDirection)

    return positionChanged || directionChanged
  }

  const updateResolutionUniforms = (width, height) => {
    if (width === lastResolutionWidth && height === lastResolutionHeight) return
    lastResolutionWidth = width
    lastResolutionHeight = height
    for (let i = 0; i < resizableEntries.length; i++) {
      resizableEntries[i].setResolution(width, height)
    }
  }

  const clearInteractiveHits = () => {
    for (let i = 0; i < interactivePaintingEntries.length; i++) {
      interactivePaintingEntries[i].currentHit = null
    }
  }

  const warmUpHitDrivenUpdates = (camera) => {
    const time = performance.now() * 0.001
    const pixelRatio = renderer.getPixelRatio()
    const canvas = renderer.domElement
    const containerWidth = Math.max(1, canvas.clientWidth || canvas.width / pixelRatio)
    const containerHeight = Math.max(1, canvas.clientHeight || canvas.height / pixelRatio)
    const renderWidth = Math.max(1, Math.floor(containerWidth * pixelRatio))
    const renderHeight = Math.max(1, Math.floor(containerHeight * pixelRatio))
    const fakeHit = { uv: fallbackUv }

    updateResolutionUniforms(renderWidth, renderHeight)
    updateVisibleMeshes(camera)

    // Warm every painting, not just the current frustum. First contact can land
    // on another wall, so hit-driven shaders need their first pass ready.
    for (let i = 0; i < paintingEntries.length; i++) {
      const entry = paintingEntries[i]
      entry.updateFrame({
        delta: 1 / 60,
        time,
        hit: entry.requiresHit && !entry.skipSyntheticWarmUp ? fakeHit : null,
        frameCounter: 1,
        trailUpdateInterval: 1,
        containerWidth,
        containerHeight
      })
    }

    // Keep runtime state clean after the synthetic hover.
    clearInteractiveHits()
  }

  const warmUpSharedInteractions = (camera) => {
    hitResults.length = 0
    raycaster.set(camera.position, camera.getWorldDirection(rayDir))
    raycaster.intersectObjects(interactivePaintingMeshes, false, hitResults)
    for (let i = 0; i < paintingEntries.length; i++) {
      paintingEntries[i].warmUp?.()
    }
    warmUpHitDrivenUpdates(camera)
  }

  const warmUpRenderer = (camera) => {
    if (warmedUp) return
    warmedUp = true
    interactionWarmDone = true
    warmUpSharedInteractions(camera)
  }

  const warmUpInteractions = (camera) => {
    if (interactionWarmDone) return
    interactionWarmDone = true
    warmUpSharedInteractions(camera)
  }

  const update = ({
    delta,
    time,
    camera,
    viewDirection,
    containerWidth,
    containerHeight,
    renderWidth,
    renderHeight,
    interactive,
    paintActive,
    paintToggle
  }) => {
    const interactionActive = interactive
    const allowClickRequired = paintActive || Boolean(paintToggle)
    const resolutionChanged =
      renderWidth !== lastResolutionWidth || renderHeight !== lastResolutionHeight
    updateResolutionUniforms(renderWidth, renderHeight)

    frameCounter += 1
    const gpuPressure = renderWidth * renderHeight > 2300000 || delta > 1 / 48
    const hitUpdateInterval = !interactionActive ? 8 : 1
    const trailUpdateInterval = !interactionActive ? 3 : 1
    const cameraStateChanged = didCameraStateChange(camera, viewDirection)
    const sampleInteractionFrame = frameCounter === 1 || frameCounter % hitUpdateInterval === 0

    if (cameraStateChanged) {
      shouldUpdateHits = interactionActive
    }
    if (paintToggle) {
      // Click-triggered paintings need a guaranteed fresh hit sample on click frame.
      shouldUpdateHits = interactionActive
    }

    if (sampleInteractionFrame && (frameCounter === 1 || resolutionChanged || cameraStateChanged)) {
      updateVisibleMeshes(camera)
    }

    if (!interactionActive) {
      clearInteractiveHits()
    }

    if (sampleInteractionFrame && shouldUpdateHits) {
      rayDir.copy(viewDirection)
      raycaster.set(camera.position, rayDir)
      hitResults.length = 0
      raycaster.intersectObjects(interactiveVisibleMeshes, false, hitResults)
      for (let i = 0; i < interactiveVisibleEntries.length; i++) {
        interactiveVisibleEntries[i].currentHit = null
      }

      for (let i = 0; i < hitResults.length; i++) {
        const hit = hitResults[i]
        const entry = hit.object.userData.paintingEntry
        if (entry && (!entry.clickRequired || allowClickRequired)) {
          entry.currentHit = hit
        }
      }

      shouldUpdateHits = false
    }

    for (let i = 0; i < visibleEntries.length; i++) {
      const entry = visibleEntries[i]
      entry.updateFrame({
        delta,
        time,
        hit: entry.currentHit,
        clickTriggered: Boolean(paintToggle),
        frameCounter,
        trailUpdateInterval,
        containerWidth,
        containerHeight
      })
    }
  }

  const dispose = () => {
    if (disposed) return
    disposed = true
    paintingEntries.forEach((entry) => entry.dispose())
    asciiGlyphAtlas?.dispose()
    asciiGlyphAtlas = null
    paintingGeometry.dispose()
    fullscreenQuadGeometry.dispose()
  }

  return {
    meshes: paintingMeshes,
    labels: paintingLabels,
    update,
    warmUpRenderer,
    warmUpInteractions,
    setPortraitVideoSource,
    dispose
  }
}
