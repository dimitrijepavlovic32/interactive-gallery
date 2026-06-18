/*
 * Smoke Shader
 *
 * Smoke is modeled as layered value noise in UV space. A hash gives random
 * grid values, noise interpolates them smoothly, and cloudNoise stacks
 * multiple octaves while moving and rotating each octave at a different speed.
 * That creates billows that drift without a repeated texture.
 *
 * warpedCloud uses domain warping: one cloud field offsets the coordinates
 * used by another field. This bends the smoke into curling forms because the
 * density is sampled through a moving coordinate system rather than directly
 * from UV.
 *
 * Three warped layers at different scales are combined into one organic
 * density. smoothstep thresholds that density into visible smoke, and pow()
 * adjusts softness so edges are not too hard.
 *
 * Color is a simple dark-to-light gray ramp driven by density, with a small
 * glow added in denser areas. The background remains black and the density
 * mask blends smoke into it.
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
    float baseSpeedX = 0.08 + fi * 0.04;
    float baseSpeedY = 0.067 + fi * 0.027;
    vec2 offset = vec2(
      time * baseSpeedX + sin(time * 0.24 + fi) * 0.3,
      time * baseSpeedY + cos(time * 0.32 + fi) * 0.3
    );

    float angle = time * 0.08 + fi * 0.5;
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
    cloudNoise(p * 0.5 + vec2(time * 0.16, time * 0.12), time),
    cloudNoise(p * 0.5 + vec2(time * 0.147, time * 0.173), time + 1.0)
  );

  vec2 r = vec2(
    cloudNoise((p + q * 2.0) * 0.8, time * 0.56),
    cloudNoise((p + q * 2.0) * 0.8 + vec2(5.2, 3.7), time * 0.56 + 2.0)
  );

  return cloudNoise(p + r * 1.5, time * 0.96);
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);

  vec2 p1 = uv * 2.5;
  vec2 p2 = uv * 4.0;
  vec2 p3 = uv * 1.5;

  float cloud1 = warpedCloud(p1, u_time * 0.32);
  float cloud2 = warpedCloud(p2, u_time * 0.48 + 10.0);
  float cloud3 = warpedCloud(p3, u_time * 0.24 + 20.0);

  float organic = (cloud1 * 0.5 + cloud2 * 0.3 + cloud3 * 0.2);

  float shape = smoothstep(0.2, 0.6, organic);
  shape = pow(shape, 0.8);

  vec3 lightGray = vec3(0.7, 0.7, 0.7);
  vec3 midGray = vec3(0.5, 0.5, 0.5);
  vec3 darkGray = vec3(0.3, 0.3, 0.3);

  vec3 color = mix(darkGray, midGray, smoothstep(0.3, 0.5, organic));
  color = mix(color, lightGray, smoothstep(0.5, 0.7, organic));

  float glow = smoothstep(0.4, 0.7, organic) * 0.3;
  color += vec3(glow * 0.5);

  vec3 background = vec3(0.0);

  vec3 finalColor = mix(background, color, shape);

  gl_FragColor = vec4(finalColor, 1.0);
}
