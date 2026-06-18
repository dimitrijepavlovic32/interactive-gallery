/*
 * Poster Print Video Shader
 *
 * This shader turns the video into a screenprint-style image by reducing
 * continuous tone into a few ink bands. The RGB channels are sampled with tiny
 * registration offsets first, so color edges misalign slightly like separate
 * print plates.
 *
 * Luminance is computed from the registered color and disturbed with low-
 * amplitude noise. The noisy luma is quantized with floor(), which creates
 * hard poster bands. Those bands are then mapped through a small palette of
 * shadow, blue, coral, and cream.
 *
 * Paper texture comes from another noise pass at a different scale. Dark ink
 * also gets a dropout mask, where noisy regions let the cream paper color show
 * through. This makes the print feel imperfect instead of digitally flat.
 *
 * u_effectEnabled is the final blend between the original video and the poster
 * treatment. The math is deliberately simple because the look depends on
 * controlled loss of detail, not expensive lighting.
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

vec3 posterPalette(float luma) {
  vec3 shadow = vec3(0.10, 0.12, 0.18);
  vec3 blue = vec3(0.12, 0.36, 0.62);
  vec3 coral = vec3(0.86, 0.27, 0.25);
  vec3 cream = vec3(0.96, 0.86, 0.62);

  vec3 col = shadow;
  col = mix(col, blue, smoothstep(0.18, 0.36, luma));
  col = mix(col, coral, smoothstep(0.38, 0.64, luma));
  col = mix(col, cream, smoothstep(0.62, 0.92, luma));
  return col;
}

void main() {
  vec2 texUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 px = 1.0 / max(u_resolution, vec2(1.0));

  vec3 rSample = texture2D(u_texture, texUv + px * vec2(1.5, -0.5)).rgb;
  vec3 gSample = texture2D(u_texture, texUv).rgb;
  vec3 bSample = texture2D(u_texture, texUv + px * vec2(-1.2, 0.8)).rgb;
  vec3 base = texture2D(u_texture, texUv).rgb;
  vec3 registered = vec3(rSample.r, gSample.g, bSample.b);

  float luma = dot(registered, vec3(0.299, 0.587, 0.114));
  float inkNoise = noise(vUv * u_resolution * 0.38);
  luma += (inkNoise - 0.5) * 0.08;

  float banded = floor(clamp(luma, 0.0, 1.0) * 5.0) / 5.0;
  vec3 poster = posterPalette(banded);

  float paper = noise(vUv * vec2(95.0, 130.0));
  poster *= 0.90 + paper * 0.16;

  float dropout = smoothstep(0.18, 0.82, noise(vUv * u_resolution * 0.72 + 13.0));
  float darkInk = 1.0 - smoothstep(0.35, 0.78, luma);
  poster = mix(vec3(0.96, 0.90, 0.72), poster, 1.0 - dropout * darkInk * 0.18);

  float vignette = 1.0 - 0.13 * length(vUv - 0.5);
  poster *= vignette;

  vec3 col = mix(base, poster, clamp(u_effectEnabled, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
