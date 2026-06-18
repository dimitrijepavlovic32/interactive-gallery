/*
 * Mandelbrot Shader
 *
 * This is the standard Mandelbrot iteration, z = z^2 + c, starting with z at
 * zero for every pixel. UV coordinates are remapped into the complex plane,
 * with the screen aspect folded into x so the image does not stretch. Each
 * fragment keeps iterating until |z|^2 passes 4, the escape radius for this set.
 *
 * The smooth iteration value uses log2(log2(|z|^2)) after escape. That removes
 * the hard color bands that show up if only the raw loop count is used. Points
 * that never escape within MAX_ITER are treated as inside the set and left
 * black.
 *
 * The zoom is a slow breathing curve between a wide view of the main bulb and
 * a tighter period-3 region. A cosine ramp eases into the zoom, holds briefly
 * at the peak, then eases back out so the motion loops without a sharp reset.
 *
 * Color comes from a cosine palette driven by normalized escape time. The dark
 * background is mixed in for low-detail areas, leaving color concentrated
 * around the boundary where the fractal structure changes.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
varying vec2 vUv;

const float ZOOM_RATE = 0.15;
const float HOLD_AT_PEAK = 1.2;
const float ZOOM_HALF = 3.14159265 / ZOOM_RATE;
const float CYCLE = ZOOM_HALF + HOLD_AT_PEAK + ZOOM_HALF;

float zoomBreathe(float time) {
  float t = mod(time, CYCLE);
  if (t < ZOOM_HALF) {
    return 0.5 - 0.5 * cos(t * ZOOM_RATE);
  }
  if (t < ZOOM_HALF + HOLD_AT_PEAK) {
    return 1.0;
  }
  float tOut = t - ZOOM_HALF - HOLD_AT_PEAK;
  return 0.5 + 0.5 * cos(tOut * ZOOM_RATE);
}

const int MAX_ITER = 640;

vec2 screenToC(vec2 uv, vec2 focus, float halfHeight) {
  vec2 p = uv * 2.0 - 1.0;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  p.x *= aspect;
  return focus + p * halfHeight;
}

float mandelbrot(vec2 c) {
  vec2 z = vec2(0.0);
  for (int i = 0; i < MAX_ITER; i++) {
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    float m2 = dot(z, z);
    if (m2 > 4.0) {
      return float(i) + 1.0 - log2(log2(m2));
    }
  }
  return float(MAX_ITER);
}

vec3 colorize(float iter) {
  if (iter >= float(MAX_ITER) - 0.5) {
    return vec3(0.0);
  }

  float t = iter / float(MAX_ITER);
  vec3 col = 0.5 + 0.5 * cos(6.2831853 * (4.0 * t + vec3(0.0, 0.33, 0.67)));

  vec3 bg = vec3(0.01, 0.012, 0.024);
  float detail = smoothstep(8.0, 50.0, iter);
  return mix(bg, col, detail);
}

void main() {
  float breathe = zoomBreathe(u_time);

  float zoom = pow(breathe, 0.75);

  vec2 focusWide = vec2(-0.75, 0.0);
  vec2 focusDeep = vec2(-0.158687, 0.651344);
  float halfHeightWide = 1.35;
  float halfHeightDeep = 0.015;

  vec2 focus = mix(focusWide, focusDeep, zoom);
  float halfHeight = mix(halfHeightWide, halfHeightDeep, zoom);

  vec2 c = screenToC(vUv, focus, halfHeight);
  float iter = mandelbrot(c);
  vec3 col = colorize(iter);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
