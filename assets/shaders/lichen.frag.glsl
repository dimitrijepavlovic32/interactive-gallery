/*
 * Lichen Shader
 *
 * The surface pattern is built from layered value noise. A hash creates
 * repeatable random corner values, smooth interpolation turns those values
 * into continuous noise, and fbm stacks several octaves at smaller scales.
 * This gives the shader both broad stains and fine grain.
 *
 * Before the main pattern is sampled, the UV space is warped by another pair
 * of fbm fields. That domain warp bends the coordinates, so spots do not look
 * like a regular texture grid. Time moves the warp slowly, which makes the
 * growth feel alive without obvious scrolling.
 *
 * The color mask behaves like a simple reaction-diffusion sketch: one fbm
 * field acts as an activator and another as an inhibitor. Subtracting part of
 * the inhibitor from the activator creates islands, edges, and thin veins.
 * smoothstep turns those fields into soft biological boundaries.
 *
 * The final color blends a dark base, teal stain, yellow growth, and darker
 * edge ink. Screen grain and vignette are added last to make the procedural
 * result sit on the painting instead of reading as flat noise.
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
  float value = 0.0;
  float amplitude = 0.5;

  for (int i = 0; i < 5; i++) {
    value += amplitude * noise(p);
    p = p * 2.02 + vec2(17.13, 9.27);
    amplitude *= 0.5;
  }

  return value;
}

void main() {
  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 uv = (vUv - 0.5) * aspect;
  float time = u_time * 0.16;

  vec2 warp = vec2(
    fbm(uv * 2.1 + vec2(time, -time * 0.7)),
    fbm(uv * 2.1 + vec2(8.4 - time * 0.6, 3.1 + time))
  ) - 0.5;

  vec2 p = uv * 5.2 + warp * 1.35;

  float activator = fbm(p * 0.92 + vec2(time * 0.55, -time * 0.25));
  float inhibitor = fbm(p * 2.55 + vec2(-time * 0.35, time * 0.42));
  float micro = fbm(p * 6.8 + vec2(time * 0.22, time * 0.18));

  float chemical = activator - inhibitor * 0.58 + (micro - 0.5) * 0.18;
  float bands = smoothstep(-0.10, 0.20, chemical);
  float veins = smoothstep(0.02, 0.12, abs(chemical - 0.08));
  veins = 1.0 - veins;

  vec3 base = vec3(0.025, 0.028, 0.034);
  vec3 stainA = vec3(0.16, 0.46, 0.42);
  vec3 stainB = vec3(0.80, 0.72, 0.38);
  vec3 edgeInk = vec3(0.04, 0.13, 0.12);

  vec3 color = mix(base, stainA, bands);
  color = mix(color, stainB, smoothstep(0.44, 0.78, activator) * bands * 0.55);
  color = mix(color, edgeInk, veins * 0.72);

  float grain = hash(floor(vUv * u_resolution * 0.75));
  color += (grain - 0.5) * 0.035;

  float vignette = 1.0 - 0.35 * length(vUv - 0.5);
  color *= vignette;

  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
