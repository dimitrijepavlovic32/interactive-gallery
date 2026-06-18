/*
 * Double Exposure Video Shader
 *
 * The base layer is the portrait video sampled normally. A second sample is
 * taken from a drifting UV position, so the same image becomes a delayed ghost
 * layer. The drift uses slow sine and cosine motion on each axis, which keeps
 * the offset from sliding in one straight line.
 *
 * The ghost sample is partly desaturated by mixing it with its luminance. That
 * makes it feel closer to a photographic exposure than a second full-color
 * video. A cool tint is applied before it is added back over the base layer.
 *
 * The blend uses both addition and a max-style mix. Addition gives the washed-
 * out exposure feel, while max keeps bright facial regions from becoming muddy.
 * Small hashed grain is added in screen-sized chunks so the result feels more
 * like film or print texture.
 *
 * u_effectEnabled blends between the untouched video and the exposed version.
 * The shader stays cheap because it only needs a few texture reads and simple
 * time-driven offsets.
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

vec2 toTexUv(vec2 uv) {
  return vec2(uv.x, 1.0 - uv.y);
}

vec3 sampleLayer(vec2 texUv) {
  return texture2D(u_texture, texUv).rgb;
}

void main() {
  vec2 texUv = toTexUv(vUv);
  vec3 base = sampleLayer(texUv);
  float time = u_time * 0.35;

  vec2 drift = vec2(sin(time * 0.9) * 0.06, cos(time * 0.7) * 0.05);
  vec2 ghostUv = toTexUv(vUv + drift + vec2(0.08, -0.04));
  ghostUv = clamp(ghostUv, 0.002, 0.998);

  vec3 ghost = sampleLayer(ghostUv);
  ghost = mix(ghost, vec3(dot(ghost, vec3(0.299, 0.587, 0.114))), 0.35);
  ghost *= vec3(0.92, 0.88, 1.08);

  vec3 primary = base * 0.92;
  vec3 exposed = primary + ghost * 0.58;
  exposed = mix(exposed, max(primary, ghost * 0.82), 0.42);

  float grain = hash(floor(vUv * u_resolution * 0.8) + floor(time * 18.0));
  exposed += (grain - 0.5) * 0.025;

  float vignette = 1.0 - 0.14 * length(vUv - 0.5);
  exposed *= vignette;

  vec3 col = mix(base, exposed, clamp(u_effectEnabled, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
