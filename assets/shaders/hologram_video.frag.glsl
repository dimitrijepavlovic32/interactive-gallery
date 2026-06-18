/*
 * Hologram Video Shader
 *
 * The shader starts by sampling the video with small per-channel offsets. Red,
 * green, and blue come from nearby pixels, which gives the projection a loose
 * optical alignment instead of a clean digital image. Luminance is measured
 * from that sample and used as the main presence mask.
 *
 * Edge energy is estimated by comparing luminance with four neighboring
 * samples. Bright areas and hard image edges both increase presence, so faces
 * and silhouettes catch more hologram color. The palette is a cosine rainbow,
 * which maps a single band value into smoothly cycling RGB interference.
 *
 * The horizontal bands are sine waves over UV height, time, brightness, and x
 * position. This makes the color look like light interference passing through
 * the projection. Scanlines multiply the result, while a rolling refresh bar
 * adds a moving highlight.
 *
 * Flicker and grain are small hash/sine terms layered at the end.
 * u_effectEnabled blends this projected version back to the raw video so the
 * interaction can toggle the hologram without rebuilding the material.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_effectEnabled;
uniform sampler2D u_texture;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 hologramPalette(float t) {
  return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
}

void main() {
  vec2 texUv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 base = texture2D(u_texture, texUv).rgb;

  vec2 px = 1.0 / max(u_resolution, vec2(1.0));
  float time = u_time * 0.85;

  vec3 sampleRgb = vec3(
    texture2D(u_texture, texUv + px * vec2(2.2, -0.4)).r,
    texture2D(u_texture, texUv).g,
    texture2D(u_texture, texUv + px * vec2(-1.8, 0.6)).b
  );

  float bright = luma(sampleRgb);
  float edge = 0.0;
  edge += abs(bright - luma(texture2D(u_texture, texUv + vec2(px.x * 2.0, 0.0)).rgb));
  edge += abs(bright - luma(texture2D(u_texture, texUv - vec2(px.x * 2.0, 0.0)).rgb));
  edge += abs(bright - luma(texture2D(u_texture, texUv + vec2(0.0, px.y * 2.0)).rgb));
  edge += abs(bright - luma(texture2D(u_texture, texUv - vec2(0.0, px.y * 2.0)).rgb));

  float presence = smoothstep(0.08, 0.72, bright + edge * 0.55);

  float bands = sin(vUv.y * 42.0 - time * 1.6 + bright * 8.0 + vUv.x * 6.0) * 0.5 + 0.5;
  vec3 rainbow = hologramPalette(bands * 0.55 + time * 0.04 + bright * 0.25);

  vec3 holo = mix(vec3(0.02, 0.06, 0.10), rainbow * sampleRgb * 1.35, presence);
  holo += rainbow * edge * 0.45;
  holo += vec3(0.08, 0.28, 0.32) * presence * 0.35;

  float scan = 0.88 + 0.12 * sin(vUv.y * u_resolution.y * 1.35 + time * 2.0);
  float refresh = smoothstep(0.08, 0.0, abs(fract(vUv.y * 0.55 - time * 0.12) - 0.5));
  holo *= scan;
  holo += rainbow * refresh * presence * 0.18;

  float flicker = 0.94 + 0.06 * sin(time * 11.0 + vUv.x * 18.0);
  float grain = hash(floor(vUv * u_resolution * 0.9) + floor(time * 24.0));
  holo *= flicker;
  holo += (grain - 0.5) * 0.04 * presence;

  float vignette = 1.0 - 0.22 * length(vUv - 0.5);
  holo *= vignette;

  vec3 col = mix(base, holo, clamp(u_effectEnabled, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
