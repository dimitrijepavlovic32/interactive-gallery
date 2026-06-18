/*
 * Cells fragment shader (how it works):
 * - Builds an organic cellular structure from a Voronoi field (nearest random seed).
 * - Warps the Voronoi sampling domain with low-frequency noise so membranes are
 *   irregular and less synthetic.
 * - Animates seed positions with gentle time drift so cells "breathe" instead of
 *   appearing static or mechanical.
 * - Applies subtle mouse displacement in a local radius, so interaction feels like
 *   softly nudging tissue rather than violently pushing pixels.
 * - Shades background, membrane walls, body, and nucleus as separate layers.
 */
/*
 * Notes on the cell math:
 * - Voronoi distance picks the nearest seed, naturally partitioning space into
 *   cell-like regions without hand-drawn geometry.
 * - The edge metric (second-nearest minus nearest) isolates membrane boundaries:
 *   small values appear where two cells compete for ownership.
 * - Per-cell hash values create stable random variation (size, phase, tint) that
 *   sticks to each cell over time, preserving identity while animating.
 * - Domain warping bends sampling coordinates before Voronoi evaluation, which
 *   breaks perfect geometric regularity and reads as natural tissue distortion.
 * - Exponential/smoothstep falloffs keep interaction smooth and local, avoiding
 *   hard transitions or jittery artifacts.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_hit;
uniform float u_speed;
varying vec2 vUv;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float a = dot(hash2(i + vec2(0.0, 0.0)), vec2(0.5));
  float b = dot(hash2(i + vec2(1.0, 0.0)), vec2(0.5));
  float c = dot(hash2(i + vec2(0.0, 1.0)), vec2(0.5));
  float d = dot(hash2(i + vec2(1.0, 1.0)), vec2(0.5));

  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = p * 2.02 + vec2(13.17, 7.43);
    a *= 0.5;
  }
  return v;
}

void voronoiInfo(vec2 x, out vec2 cellId, out float centerDist, out float edgeDist, out vec2 localVec) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  vec2 nearestPoint = vec2(0.0);
  vec2 nearestOffset = vec2(0.0);
  float minDist2 = 10.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 b = vec2(float(i), float(j));
      vec2 seed = hash2(n + b);
      seed = clamp(seed, 0.04, 0.96);

      vec2 r = b + seed - f;
      float d2 = dot(r, r);
      if (d2 < minDist2) {
        minDist2 = d2;
        nearestOffset = r;
        nearestPoint = n + b;
      }
    }
  }

  // Distance to the winning seed center (used for body/core shaping).
  centerDist = sqrt(minDist2);
  cellId = nearestPoint;
  localVec = nearestOffset;

  // Distance to Voronoi borders using bisector distance (more stable at junctions).
  edgeDist = 10.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 b = vec2(float(i), float(j));
      vec2 seed = hash2(n + b);
      seed = clamp(seed, 0.04, 0.96);
      vec2 r = b + seed - f;

      vec2 diff = r - nearestOffset;
      float l = length(diff);
      if (l > 0.0001) {
        float border = dot(0.5 * (r + nearestOffset), diff / l);
        edgeDist = min(edgeDist, border);
      }
    }
  }
}

void main() {
  // Shader layout:
  // - Coordinate block: set aspect-correct UVs and mouse space.
  // - Interaction block: subtle local displacement from cursor movement.
  // - Domain+Voronoi block: irregularize and compute cell body/membranes.
  // - Life block: per-cell breathing and nucleus behavior.
  // - Color block: layered biological shading and gentle vignette.
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (vUv - 0.5) * aspect;
  vec2 mousePos = (u_hit - 0.5) * aspect;

  float speed = clamp(u_speed, 0.0, 1.0);
  float mouseDist = length(uv - mousePos);

  // Stronger repulsion with smooth falloff.
  float mouseRadius = 0.26;
  float mouseEffect = smoothstep(mouseRadius, 0.0, mouseDist) * (0.60 + 0.55 * speed);
  vec2 away = uv - mousePos;
  // Use a smooth vector field (no normalization singularity at cursor center).
  vec2 mouseDisplace = away * mouseEffect * 0.34;

  // Larger cells than before.
  float scale = 6.2;
  // For visual repel in sampling space, subtract the outward offset.
  vec2 cellUV = (uv - mouseDisplace) * scale;

  // Faster global drift so cells visibly move across the canvas.
  float drift = u_time * 0.28;
  cellUV += vec2(sin(drift * 0.92) * 0.30, cos(drift * 1.06) * 0.27);

  // Low-frequency warp adds natural irregularity while preserving coherent walls.
  vec2 warp = vec2(
    fbm(cellUV * 0.60 + vec2(0.0, u_time * 0.22)),
    fbm(cellUV * 0.60 + vec2(5.2, -u_time * 0.18))
  );
  // Stronger/faster warping drives visible morphing while seeds remain stable.
  cellUV += (warp - 0.5) * 0.17;

  vec2 cellId;
  float dist;
  float edge;
  vec2 localVec;
  voronoiInfo(cellUV, cellId, dist, edge, localVec);

  vec2 cellHash = hash2(cellId);
  float phase = u_time * (0.34 + 0.16 * cellHash.x) + cellHash.y * 6.28318;
  float pulse = 0.5 + 0.5 * sin(phase);

  float cellSize = 0.272 + 0.058 * pulse;
  float cellBody = smoothstep(cellSize + 0.040, cellSize - 0.040, dist);

  // Consistent membrane width with a tight transition band.
  float wallThickness = 0.0106;
  float cellWall = 1.0 - smoothstep(wallThickness, wallThickness + 0.0012, edge);

  // Smaller and subtler core to avoid harsh, synthetic-looking blobs.
  float nucleusCenter = 0.052 + 0.010 * (1.0 - pulse);
  float core = smoothstep(nucleusCenter + 0.0105, nucleusCenter - 0.0105, dist);
  float corePresence = smoothstep(0.10, 0.82, cellHash.x);
  core *= (0.62 + 0.36 * corePresence);
  float coreDot = smoothstep(nucleusCenter * 0.56 + 0.003, nucleusCenter * 0.56 - 0.003, dist);

  // Micro grain inside cells + full-frame film grain overlay.
  float grain = fract(sin(dot(cellUV * 0.35, vec2(12.9898, 78.233))) * 43758.5453);
  grain = (grain - 0.5) * 0.03;
  float filmGrain = fract(sin(dot(vUv * u_resolution + vec2(u_time * 0.42, -u_time * 0.28), vec2(91.13, 17.87))) * 43758.5453);
  filmGrain = (filmGrain - 0.5) * 0.085;
  float coarseGrain = fract(sin(dot(floor(vUv * u_resolution * 0.42 + vec2(u_time * 0.12, u_time * 0.08)), vec2(37.0, 71.0))) * 24634.6345);
  coarseGrain = (coarseGrain - 0.5) * 0.070;
  float chunkyGrain = fract(sin(dot(floor(vUv * u_resolution * 0.22 + vec2(-u_time * 0.06, u_time * 0.045)), vec2(19.0, 53.0))) * 13579.2468);
  chunkyGrain = (chunkyGrain - 0.5) * 0.095;

  // Reference-inspired palette: pale cyan cytoplasm, blue membranes, ruby nuclei.
  vec3 bgColor = vec3(0.80, 0.95, 0.97);
  vec3 cellColor = vec3(0.70, 0.92, 0.95);
  vec3 centerCytoplasmColor = vec3(0.86, 0.97, 0.98);
  vec3 edgeInnerColor = vec3(0.30, 0.70, 0.85);
  vec3 wallColor = vec3(0.16, 0.47, 0.74);
  vec3 coreColor = vec3(0.82, 0.16, 0.47);
  vec3 coreDotColor = vec3(0.98, 0.50, 0.74);

  cellColor *= 0.95 + 0.12 * cellHash.x;
  coreColor *= 0.90 + 0.15 * cellHash.y;

  vec3 col = bgColor;
  float centerNorm = clamp(dist / max(cellSize, 0.0001), 0.0, 1.15);
  // Strong visible gradient: pale center -> darker cyan near membranes.
  // It fades before the core so nucleus remains readable.
  float edgeToCenter = smoothstep(0.26, 1.00, centerNorm);
  float keepCoreClean = smoothstep(0.16, 0.34, centerNorm);
  float innerGradient = edgeToCenter * keepCoreClean;
  vec3 cytoplasmBase = mix(centerCytoplasmColor, cellColor, 0.35);
  vec3 cytoplasmColor = mix(cytoplasmBase, edgeInnerColor, innerGradient);

  // Stronger interior structure: oriented lamella bands per cell.
  vec2 localNorm = localVec / max(cellSize, 0.0001);
  float radial = length(localNorm);
  float angle = atan(localNorm.y, localNorm.x);
  float orient = cellHash.x * 6.28318;
  float lamella = 0.5 + 0.5 * sin(angle * 3.0 + radial * 18.0 - u_time * (0.9 + 0.6 * cellHash.y) + orient);
  float lamellaMask = smoothstep(0.96, 0.22, radial) * smoothstep(0.10, 0.34, radial) * cellBody;
  cytoplasmColor = mix(cytoplasmColor, cytoplasmColor * vec3(0.72, 0.93, 1.16), lamella * lamellaMask * 0.72);

  // Mid-ring accent gives each cell a richer "specimen" interior.
  float ring = smoothstep(0.74, 0.52, radial) * smoothstep(0.24, 0.34, radial) * cellBody;
  cytoplasmColor += vec3(0.06, 0.16, 0.22) * ring * (0.55 + 0.45 * cellHash.y);

  // Flowing intracellular striations: makes cytoplasm feel directional and alive.
  float flowPhase = angle * 2.3 + radial * 24.0 + u_time * (0.55 + 0.45 * cellHash.x);
  float striation = 0.5 + 0.5 * sin(flowPhase + fbm(localNorm * 2.2 + cellHash * 7.0) * 2.2);
  float striationMask = smoothstep(0.90, 0.18, radial) * smoothstep(0.14, 0.30, radial) * cellBody;
  cytoplasmColor = mix(
    cytoplasmColor * vec3(0.86, 0.95, 1.04),
    cytoplasmColor * vec3(1.03, 1.02, 0.98),
    striation * striationMask
  );

  // Soft vacuole pockets with subtle rim highlights for depth.
  float vacuoleField = fbm(localNorm * 3.6 + cellHash * 11.0 + vec2(u_time * 0.16, -u_time * 0.12));
  float vacuole = smoothstep(0.66, 0.83, vacuoleField) * smoothstep(0.84, 0.16, radial) * (1.0 - core * 0.9) * cellBody;
  float vacuoleRim = smoothstep(0.82, 0.90, vacuoleField) * smoothstep(0.84, 0.18, radial) * cellBody;
  cytoplasmColor = mix(cytoplasmColor, cytoplasmColor * vec3(0.86, 0.93, 1.05), vacuole * 0.55);
  cytoplasmColor += vec3(0.09, 0.18, 0.22) * vacuoleRim * 0.22;

  // Add living stain flow so interiors feel painterly and less flat.
  float stainA = fbm(cellUV * 1.25 + vec2(u_time * 0.16, -u_time * 0.12));
  float stainB = fbm(cellUV * 2.40 + vec2(-u_time * 0.10, u_time * 0.14));
  float stainMix = smoothstep(0.28, 0.82, stainA * 0.68 + stainB * 0.32);
  cytoplasmColor = mix(cytoplasmColor * vec3(0.90, 0.97, 1.01), cytoplasmColor * vec3(0.72, 0.98, 1.14), stainMix * 0.62);

  // Bold marbling ribbons: intentionally high-visibility interior structure.
  float ribbonNoise = fbm(localNorm * 5.4 + cellHash * 13.0 + vec2(u_time * 0.55, -u_time * 0.46));
  float ribbons = 0.5 + 0.5 * sin(
    localNorm.x * 21.0 - localNorm.y * 17.0 + ribbonNoise * 7.0 - u_time * (1.4 + cellHash.x)
  );
  float ribbonMask = smoothstep(0.95, 0.16, radial) * (1.0 - core * 0.85) * cellBody;
  vec3 ribbonCool = vec3(0.55, 0.90, 1.00);
  vec3 ribbonWarm = vec3(0.86, 0.98, 0.90);
  vec3 ribbonColor = mix(ribbonCool, ribbonWarm, ribbons);
  cytoplasmColor = mix(cytoplasmColor, ribbonColor, ribbonMask * 0.55);

  // Extra center mass contrast so interiors read with depth, not flat fill.
  float cytoCenterGlow = smoothstep(0.42, 0.0, radial) * (1.0 - core * 0.92) * cellBody;
  cytoplasmColor += vec3(0.10, 0.16, 0.14) * cytoCenterGlow * 0.45;

  col = mix(col, cytoplasmColor, cellBody);
  col = mix(col, wallColor, cellWall * 0.95);
  col = mix(col, coreColor, core * (0.60 + 0.28 * pulse));
  col = mix(col, coreDotColor, coreDot * core * 0.78);
  // Membrane glow in cool cyan to match the reference aesthetic.
  col += vec3(0.22, 0.55, 0.86) * smoothstep(0.028, 0.0, edge) * 0.19;
  // Subtle membrane shimmer adds life without changing wall thickness.
  float wallShimmer = 0.5 + 0.5 * sin(edge * 260.0 - u_time * 2.4 + cellHash.x * 6.28318);
  col += vec3(0.18, 0.62, 0.96) * cellWall * wallShimmer * 0.14;
  // Sparse internal speckles make cells feel richer/more artistic.
  float organelleField = fbm(cellUV * 4.6 + cellHash * 9.0 + vec2(u_time * 0.24, -u_time * 0.21));
  float organelles = smoothstep(0.73, 0.95, organelleField) * cellBody * (1.0 - core * 0.85);
  col += vec3(0.10, 0.26, 0.32) * organelles * 0.18;
  col += grain * cellBody;

  float interactionGlow = exp(-mouseDist * 7.0) * mouseEffect;
  col += vec3(0.08, 0.22, 0.33) * interactionGlow * 0.14;

  float vignette = 1.0 - length(vUv - 0.5) * 0.33;
  col *= vignette;

  // Final extreme grain pass (after vignette) so it is unmistakably visible.
  float finalGrain = filmGrain + coarseGrain + chunkyGrain;
  col += vec3(finalGrain);
  col *= 1.0 + finalGrain * 0.55;
  col = clamp(col, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
