/*
 * Pond Shader
 *
 * The water surface is represented as a height field in UV space. Each click
 * event stores position, time, amplitude, direction, and a rotation. For every
 * fragment the shader sums the active events, producing radial ripples with
 * sin(distance - time * speed) and exponential decay over both time and
 * distance.
 *
 * Drag motion adds a wake behind the cursor. The fragment position is
 * projected onto the drag direction and its perpendicular, creating an
 * along/across coordinate frame. A Gaussian-like lane keeps the wake narrow,
 * while a sine wave runs down the lane behind the motion.
 *
 * The height field becomes a normal by finite differences. The shader samples
 * height slightly left/right and up/down, subtracts those values into a
 * gradient, and uses that gradient to warp the texture UV. This is the
 * refraction step: the still image bends as if viewed through moving water.
 *
 * Lighting uses the same gradient normal. A reflected light vector gives a
 * sharp specular glint, and a Fresnel term adds a soft edge sheen when the
 * fake normal tilts away from the viewer. Cool color correction and vignette
 * finish the pond surface.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_hit;
uniform float u_speed;
uniform float u_hover;
uniform vec2 u_dir;
uniform vec4 u_events[8];
uniform vec2 u_eventDirs[8];
uniform float u_eventRotations[8];
uniform sampler2D u_texture;
uniform vec2 u_resolution;
varying vec2 vUv;

float radialRipple(vec2 uv, vec2 p, float cosR, float sinR, float dt, float amp) {
  vec2 rel = uv - p;
  rel = vec2(rel.x * cosR - rel.y * sinR, rel.x * sinR + rel.y * cosR);
  float d = length(rel);
  float waveSpeed = 0.55;
  float freq = 62.0;
  float decayT = 1.4;
  float decayD = 6.0;
  float phase = (d - dt * waveSpeed) * freq;
  return sin(phase) * exp(-dt * decayT) * exp(-d * decayD) * amp;
}

float dragWake(vec2 uv, vec2 p, vec2 dir, float cosR, float sinR, float dt, float amp) {
  if (dir.x == 0.0 && dir.y == 0.0) return 0.0;

  vec2 rel = uv - p;
  rel = vec2(rel.x * cosR - rel.y * sinR, rel.x * sinR + rel.y * cosR);

  dir = vec2(dir.x * cosR - dir.y * sinR, dir.x * sinR + dir.y * cosR);
  vec2 perp = vec2(-dir.y, dir.x);
  float along = dot(rel, dir);
  float across = dot(rel, perp);

  float behind = smoothstep(0.0, -0.035, along);

  float width = 0.020 + (-along) * 0.12;
  float lane = exp(-(across * across) / max(0.00012, width * width));

  float waveSpeed = 0.42;
  float freq = 78.0;
  float decayT = 1.1;
  float decayAlong = 5.0;

  float phase = ((-along) - dt * waveSpeed) * freq;
  float wave = sin(phase) * exp(-dt * decayT) * exp(along * decayAlong);

  return wave * lane * behind * amp * 0.85;
}

float heightField(vec2 uv) {
  float h = 0.0;

  for (int i = 0; i < 8; i++) {
    vec4 e = u_events[i];
    vec2 d = u_eventDirs[i];
    float rot = u_eventRotations[i];
    float cosR = cos(rot);
    float sinR = sin(rot);
    float dt = u_time - e.z;
    if (dt < 0.0 || dt > 3.2) continue;

    h += radialRipple(uv, e.xy, cosR, sinR, dt, e.w) * 0.25;
    h += dragWake(uv, e.xy, d, cosR, sinR, dt, e.w);
  }

  float s = clamp(u_speed, 0.0, 1.5);
  float activity = smoothstep(0.02, 0.12, s);
  float d = distance(uv, u_hit);

  vec2 dir = (u_dir.x == 0.0 && u_dir.y == 0.0) ? vec2(1.0, 0.0) : normalize(u_dir);
  vec2 perp = vec2(-dir.y, dir.x);
  vec2 rel = uv - u_hit;
  float along = dot(rel, dir);
  float across = dot(rel, perp);
  float finger = -exp(-(across * across) / 0.00045) * exp(-(along * along) / 0.0012);
  finger *= (0.04 + 0.05 * s);

  h += finger * u_hover * activity;
  return h;
}

void main() {
  vec2 uv = vUv;
  vec2 texUv = vec2(uv.x, 1.0 - uv.y);

  float s = clamp(u_speed, 0.0, 1.5);

  vec2 e = vec2(0.003, 0.003);
  float hC = heightField(uv);
  float hX1 = heightField(uv + vec2(e.x, 0.0));
  float hX0 = heightField(uv - vec2(e.x, 0.0));
  float hY1 = heightField(uv + vec2(0.0, e.y));
  float hY0 = heightField(uv - vec2(0.0, e.y));

  vec2 grad = vec2(hX1 - hX0, hY1 - hY0);
  vec2 warp = grad * (0.24 + 0.22 * s);

  vec3 col = texture2D(u_texture, texUv + warp + hC * 0.06).rgb;

  vec3 n = normalize(vec3(-grad.x * 6.0, -grad.y * 6.0, 1.0));
  vec3 lightDir = normalize(vec3(-0.25, 0.65, 1.0));
  float spec = pow(max(dot(reflect(-lightDir, n), vec3(0.0, 0.0, 1.0)), 0.0), 64.0);
  float fres = pow(1.0 - n.z, 3.0);
  col += spec * 0.25 + fres * 0.06;

  col *= vec3(0.96, 0.99, 1.03);
  float vig = 1.0 - 0.45 * length(uv - 0.5);
  col *= vig;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
