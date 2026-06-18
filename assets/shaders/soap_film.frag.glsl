/*
 * Soap Film Shader
 *
 * This one is trying to look more like the thin rainbow skin on soap bubbles
 * or oil. The main value is a fake film thickness field. When that value moves
 * through sine waves it gives the changing cyan, magenta, gold, and green
 * bands without needing any texture.
 *
 * The thickness is built from a stretched noise field, a slow warp, and some
 * contour bands. I keep some parts almost black so it feels like very thin
 * film, then let the color collect around the moving bands and edges.
 *
 * Motion is all from u_time. The bands drift slowly, so the painting stays
 * alive without needing mouse input.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
varying vec2 vUv;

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
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(9.1, 4.7);
    a *= 0.5;
  }
  return v;
}

mat2 rotate2d(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

vec3 iridescence(float phase) {
  float p = phase * 6.28318;
  vec3 c = vec3(
    sin(p) * 0.5 + 0.5,
    sin(p + 2.094) * 0.5 + 0.5,
    sin(p + 4.188) * 0.5 + 0.5
  );
  return pow(c, vec3(1.35));
}

void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (vUv - 0.5) * aspect;
  float time = u_time * 0.18;

  vec2 warp = vec2(
    fbm(uv * 1.7 + vec2(time * 0.45, -time * 0.25)),
    fbm(uv * 1.7 + vec2(4.3 - time * 0.30, 2.1 + time * 0.36))
  ) - 0.5;

  vec2 pulled = rotate2d(0.38 + sin(time * 0.35) * 0.12) * (uv + warp * 0.55);
  vec2 streakUv = pulled * vec2(2.4, 7.8) + vec2(time * 0.18, -time * 0.52);
  float streaks = fbm(streakUv);

  vec2 softUv = uv * 2.0 + warp * 1.25 + vec2(-time * 0.10, time * 0.06);
  float pools = fbm(softUv) * 0.62 + fbm(softUv * 2.1 + 6.4) * 0.28;
  float radialPull = length(uv + warp * 0.22) * 0.42;
  float thickness = pools * 0.70 + streaks * 0.55 - radialPull;

  float phase = thickness * 8.8 + sin(pulled.y * 9.0 + time * 1.4) * 0.28 + time * 0.32;
  vec3 bandA = iridescence(phase);
  vec3 bandB = iridescence(phase + 0.18 + streaks * 0.12);
  vec3 rainbow = mix(bandA, bandB, smoothstep(0.25, 0.85, pools));

  float filmMask = smoothstep(0.18, 0.62, thickness);
  float thinFilm = 1.0 - smoothstep(0.18, 0.36, thickness);
  float contour = 1.0 - smoothstep(0.018, 0.055, abs(fract(phase * 0.72) - 0.5));
  float pearl = smoothstep(0.56, 0.86, pools) * smoothstep(0.18, 0.0, abs(streaks - 0.52));

  vec3 voidColor = vec3(0.008, 0.010, 0.018);
  vec3 baseFilm = vec3(0.025, 0.034, 0.045);
  vec3 color = mix(voidColor, baseFilm, filmMask * 0.55);
  color = mix(color, rainbow * (0.78 + pools * 0.55), filmMask);
  color = mix(color, vec3(0.01, 0.014, 0.024), thinFilm * 0.58);

  color += rainbow * contour * filmMask * 0.26;
  color += vec3(0.88, 0.95, 1.0) * pearl * filmMask * 0.22;
  color += vec3(0.32, 0.50, 0.72) * smoothstep(0.72, 0.95, streaks) * 0.10;

  float vignette = 1.0 - 0.34 * length(vUv - 0.5);
  color *= vignette;

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  #include <colorspace_fragment>
}
