/*
 * Silent Hill Shader
 *
 * This shader uses the same cloud math as the smoke shader but pushes it into
 * a red, fleshy fog. Hash noise is interpolated into smooth value noise, then
 * multiple octaves are animated with different offsets and rotations. The
 * result is a drifting density field.
 *
 * warpedCloud feeds one noise field into another as a coordinate offset. That
 * domain warp creates stretched, rolling shapes instead of plain cloudy blobs.
 * Three scales are mixed together so the image has both large fog masses and
 * smaller detail.
 *
 * A smoothstep threshold turns density into a shape mask, then a sine pulse
 * makes that mask breathe. Extra detail noise and vein noise sit on top,
 * giving the fog a sick organic surface rather than clean mist.
 *
 * The palette moves from dark flesh tones into blood red as density increases.
 * Glow is added where the field is thickest, and the final mask blends the
 * colored fog over a dark red background.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_hit;
uniform float u_speed;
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

  return mix(a, b, f.x) + (c - a) * f.y * (1.0 - f.x) + (d - b) * f.x * f.y;
}

float cloudNoise(vec2 p, float time) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float baseSpeedX = 0.06 + fi * 0.03;
    float baseSpeedY = 0.05 + fi * 0.02;
    vec2 offset = vec2(
      time * baseSpeedX + sin(time * 0.18 + fi) * 0.3,
      time * baseSpeedY + cos(time * 0.24 + fi) * 0.3
    );

    float angle = time * 0.06 + fi * 0.5;
    float cosA = cos(angle);
    float sinA = sin(angle);
    vec2 rotatedP = vec2(
      p.x * cosA - p.y * sinA,
      p.x * sinA + p.y * cosA
    );

    value += amplitude * noise(rotatedP * frequency + offset);
    frequency *= 2.1;
    amplitude *= 0.45;
  }

  return value;
}

float warpedCloud(vec2 p, float time) {
  vec2 q = vec2(
    cloudNoise(p * 0.5 + vec2(time * 0.12, time * 0.09), time),
    cloudNoise(p * 0.5 + vec2(time * 0.11, time * 0.13), time + 1.0)
  );

  vec2 r = vec2(
    cloudNoise((p + q * 2.0) * 0.8, time * 0.42),
    cloudNoise((p + q * 2.0) * 0.8 + vec2(5.2, 3.7), time * 0.42 + 2.0)
  );

  return cloudNoise(p + r * 1.5, time * 0.72);
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);

  vec2 p1 = uv * 2.5;
  vec2 p2 = uv * 4.0;
  vec2 p3 = uv * 1.5;

  float cloud1 = warpedCloud(p1, u_time * 0.24);
  float cloud2 = warpedCloud(p2, u_time * 0.36 + 10.0);
  float cloud3 = warpedCloud(p3, u_time * 0.18 + 20.0);

  float organic = (cloud1 * 0.5 + cloud2 * 0.3 + cloud3 * 0.2);

  float detail = noise(uv * 15.0 + u_time * 0.1) * 0.1;
  organic += detail;

  float shape = smoothstep(0.3, 0.65, organic);
  shape = pow(shape, 0.6);

  float pulse = sin(u_time * 1.5) * 0.05 + 1.0;
  shape *= pulse;

  vec3 brightRed = vec3(0.95, 0.2, 0.2);
  vec3 bloodRed = vec3(0.7, 0.1, 0.1);
  vec3 darkFlesh = vec3(0.5, 0.05, 0.05);
  vec3 purpleFlesh = vec3(0.4, 0.05, 0.1);

  vec3 color = mix(purpleFlesh, darkFlesh, smoothstep(0.3, 0.45, organic));
  color = mix(color, bloodRed, smoothstep(0.45, 0.6, organic));
  color = mix(color, brightRed, smoothstep(0.6, 0.75, organic));

  float veins = noise(uv * 25.0 + u_time * 0.05) * 0.15;
  color += vec3(veins * 0.3, veins * 0.1, veins * 0.1);

  float glow = smoothstep(0.5, 0.75, organic) * 0.3;
  color += vec3(glow * 0.4, glow * 0.1, glow * 0.1);

  vec3 background = vec3(0.15, 0.03, 0.03);

  vec3 finalColor = mix(background, color, shape);

  gl_FragColor = vec4(finalColor, 1.0);
}
