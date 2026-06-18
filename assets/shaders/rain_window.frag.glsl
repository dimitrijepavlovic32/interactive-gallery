/*
 * Rain Window Shader
 *
 * Rain is made from two procedural masks. One fbm field is stretched tall and
 * scrolled quickly to form streaks; another is less stretched and slower to
 * form drops. Both use smoothstep so only the stronger parts of the noise
 * become visible water.
 *
 * The combined rain mask controls distortion strength. A separate pair of fbm
 * samples creates a small 2D offset vector, which is added to the texture UV.
 * This acts like refraction: the city image is not changed, only where it is
 * sampled through the water.
 *
 * u_hit adds a focus area around the pointer. Near that point, distortion
 * becomes stronger, so the glass reacts where the viewer touches it. The rain
 * mask also controls a blur amount by averaging nearby samples around the
 * distorted UV.
 *
 * Cool color correction and vignette are applied at the end. The shader stays
 * believable because the rain affects sampling, blur, and brightness together
 * instead of drawing white streaks on top of the image.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_hit;
uniform sampler2D u_texture;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 texUv = vec2(uv.x, 1.0 - uv.y);

  float time = u_time;

  vec2 streakUv = uv * vec2(45.0, 80.0);
  streakUv.y += time * 8.5;
  float streakNoise = fbm(streakUv);
  float streaks = smoothstep(0.42, 0.88, streakNoise);

  vec2 dropUv = uv * vec2(24.0, 38.0);
  dropUv.y += time * 3.2;
  float drops = fbm(dropUv);
  drops = smoothstep(0.45, 0.82, drops);

  float rainMask = clamp(streaks * 1.2 + drops * 1.3, 0.0, 1.0);

  float distance = distance(uv, u_hit);
  float focus = 1.0 - smoothstep(0.0, 0.35, distance);

  vec2 n;
  n.x = fbm(uv * vec2(24.0, 12.0) + vec2(time * 0.25, time * 0.65)) - 0.5;
  n.y = fbm(uv * vec2(12.0, 24.0) + vec2(time * 0.4, -time * 0.5)) - 0.5;
  n *= 0.030 * (0.7 + 1.1 * rainMask) * (0.6 + 0.8 * focus);

  vec2 distortedTexUv = texUv + n;
  vec3 baseCol = texture2D(u_texture, distortedTexUv).rgb;

  float blurAmount = 0.015 + 0.12 * rainMask;
  vec2 pixelSize = vec2(1.0) / max(u_resolution, vec2(1.0));
  vec3 blurCol = vec3(0.0);
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(4.0, 0.0) * blurAmount).rgb;
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(-4.0, 0.0) * blurAmount).rgb;
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(0.0, 4.0) * blurAmount).rgb;
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(0.0, -4.0) * blurAmount).rgb;
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(2.8, 2.8) * blurAmount).rgb;
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(-2.8, 2.8) * blurAmount).rgb;
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(2.8, -2.8) * blurAmount).rgb;
  blurCol += texture2D(u_texture, distortedTexUv + pixelSize * vec2(-2.8, -2.8) * blurAmount).rgb;
  blurCol *= 0.125;

  vec3 col = mix(baseCol, blurCol, 0.95 * rainMask);

  col *= vec3(0.95, 0.98, 1.02);
  float vig = 1.0 - 0.45 * length(uv - 0.5);
  col *= vig;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
