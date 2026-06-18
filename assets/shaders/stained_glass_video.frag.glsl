/*
 * Stained Glass Video Shader
 *
 * The pane layout is built from a Voronoi diagram. Each UV coordinate is placed
 * into a grid cell, nearby pseudo-random seeds are tested, and the closest seed
 * becomes the glass pane for that fragment. A second pass measures distance to
 * neighboring seed bisectors, which gives a stable edge distance for drawing
 * the lead strips between panes.
 *
 * Color comes from the source video, but it is sampled near each pane center
 * instead of per pixel. That makes every pane behave like one piece of tinted
 * glass. Luminance and a small per-cell hash push the pane warmer or cooler so
 * the effect keeps the portrait structure while breaking it into handmade
 * sections.
 *
 * The lead width is measured in pane space, not screen space. Derivatives only
 * soften the edge for antialiasing, so the metal strips keep the same apparent
 * thickness on the painting surface. Center glow, rim highlights, flecks, and
 * vignette are layered after that to give depth without real geometry.
 *
 * u_effectEnabled is the final blend control. At zero the shader returns the
 * original video; at one it returns the full stained-glass treatment, so the
 * click interaction can fade between both looks without changing the render
 * path.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_effectEnabled;
uniform sampler2D u_texture;
varying vec2 vUv;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

float hash1(vec2 p) {
  return hash2(p).x;
}

void voronoiGlass(vec2 x, out vec2 cellId, out vec2 seedPos, out float edgeDist) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float minDist1 = 10.0;
  vec2 nearestPoint = vec2(0.0);
  vec2 nearestSeed = vec2(0.0);
  vec2 nearestOffset = vec2(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 b = vec2(float(i), float(j));
      vec2 seed = hash2(n + b);
      seed = clamp(seed, 0.08, 0.92);
      vec2 r = b + seed - f;
      float d = dot(r, r);

      if (d < minDist1) {
        minDist1 = d;
        nearestPoint = n + b;
        nearestSeed = seed;
        nearestOffset = r;
      }
    }
  }

  cellId = nearestPoint;
  seedPos = nearestPoint + nearestSeed;

  edgeDist = 10.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 b = vec2(float(i), float(j));
      vec2 seed = hash2(n + b);
      seed = clamp(seed, 0.08, 0.92);
      vec2 r = b + seed - f;

      vec2 diff = r - nearestOffset;
      float len = length(diff);
      if (len > 0.0001) {
        float border = dot(0.5 * (r + nearestOffset), diff / len);
        edgeDist = min(edgeDist, border);
      }
    }
  }
}

vec3 toGlassColor(vec3 source, vec2 cellId, float edgeDist) {
  float luma = dot(source, vec3(0.299, 0.587, 0.114));

  vec3 glass = mix(vec3(luma), source, 1.85);
  glass = pow(clamp(glass, 0.0, 1.0), vec3(0.82));

  float tint = hash1(cellId * 1.73);
  vec3 warm = vec3(1.08, 0.94, 0.82);
  vec3 cool = vec3(0.86, 0.98, 1.12);
  glass *= mix(warm, cool, tint);

  glass *= 0.90 + 0.10 * smoothstep(0.10, 0.32, edgeDist);
  return clamp(glass, 0.0, 1.0);
}

void main() {
  vec2 texUv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 base = texture2D(u_texture, texUv).rgb;

  vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
  vec2 paneUv = (vUv - 0.5) * aspect;

  float paneScale = 10.8;
  vec2 cellCoord = paneUv * paneScale;

  vec2 cellId;
  vec2 seedPos;
  float edgeDist;
  voronoiGlass(cellCoord, cellId, seedPos, edgeDist);

  vec2 seedPaneUv = seedPos / paneScale;
  vec2 seedUv = seedPaneUv / aspect + 0.5;
  seedUv = clamp(seedUv, 0.002, 0.998);
  vec2 sampleUv = vec2(seedUv.x, 1.0 - seedUv.y);

  vec2 px = 1.0 / max(u_resolution, vec2(1.0));
  vec3 paneColor = texture2D(u_texture, sampleUv).rgb;
  paneColor += texture2D(u_texture, sampleUv + px * vec2(2.0, 0.0)).rgb;
  paneColor += texture2D(u_texture, sampleUv + px * vec2(-2.0, 0.0)).rgb;
  paneColor += texture2D(u_texture, sampleUv + px * vec2(0.0, 2.0)).rgb;
  paneColor += texture2D(u_texture, sampleUv + px * vec2(0.0, -2.0)).rgb;
  paneColor *= 0.2;

  vec3 glass = toGlassColor(paneColor, cellId, edgeDist);

  vec2 toCenter = paneUv * paneScale - seedPos;
  float centerGlow = exp(-dot(toCenter, toCenter) * 4.8);
  glass += glass * centerGlow * 0.28;
  glass += vec3(0.04, 0.03, 0.02) * centerGlow;

  const float LEAD_HALF = 0.040;
  const float RIM_OUT = 0.072;
  const float RIM_IN = 0.048;

  float aa = length(vec2(dFdx(edgeDist), dFdy(edgeDist))) * 0.65;
  float lead = 1.0 - smoothstep(LEAD_HALF - aa, LEAD_HALF + aa, edgeDist);
  float leadRim = smoothstep(RIM_IN - aa, RIM_OUT + aa, edgeDist) * (1.0 - lead);

  vec3 leadColor = vec3(0.025, 0.028, 0.034);
  vec3 solder = vec3(0.82, 0.84, 0.88);

  vec3 stained = mix(glass, leadColor, lead);
  stained = mix(stained, solder, leadRim * 0.45);

  float fleck = smoothstep(0.80, 1.0, hash1(cellId + vUv * 140.0));
  stained = mix(stained, stained * 0.86, fleck * 0.10);

  float vignette = 1.0 - 0.14 * length(vUv - 0.5);
  stained *= vignette;

  vec3 col = mix(base, stained, clamp(u_effectEnabled, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
