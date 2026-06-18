/*
 * Organic Rust Shader
 *
 * Rust growth is built from animated, domain-warped noise. cloudNoise stacks
 * several octaves, each with its own speed and rotation, while warpedCloud
 * uses one noise field to bend the coordinates of another. That keeps the
 * corrosion from looking like a tiled texture.
 *
 * Four scale layers are mixed into a rust base: broad stains, middle patches,
 * fine corrosion, and granular pitting. Sine and noise terms add cracks,
 * detail, and growth phase changes. The threshold itself moves with the growth
 * phase, so the boundary creeps rather than staying fixed.
 *
 * Color follows the rust base. Low values stay dark brown and corrupted
 * purple; higher values move through green patina, dark rust, and bright
 * orange. Extra vein, pulse, glitch, and granular terms are added only where
 * the rust field is strong, so detail belongs to the corroded areas.
 *
 * The final mask blends the corrosion over a dark background. A small
 * chromatic push boosts red and reduces blue in the most active zones, giving
 * the piece an unstable infected-metal finish.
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

  vec2 p1 = uv * 2.0;
  vec2 p2 = uv * 4.5;
  vec2 p3 = uv * 8.0;
  vec2 p4 = uv * 16.0;

  float layer1 = warpedCloud(p1, u_time * 0.15);
  float layer2 = warpedCloud(p2, u_time * 0.2 + 5.0);
  float layer3 = warpedCloud(p3, u_time * 0.12 + 12.0);
  float layer4 = warpedCloud(p4, u_time * 0.18 + 18.0);

  float rustBase = layer1 * 0.5 + layer2 * 0.3 + layer3 * 0.15 + layer4 * 0.05;

  float cracks1 = abs(sin(uv.x * 25.0 + u_time * 0.05)) * 0.1;
  float cracks2 = abs(cos(uv.y * 20.0 + u_time * 0.04)) * 0.08;
  float cracks3 = noise(uv * 30.0 + u_time * 0.03) * 0.12;
  float cracks = (cracks1 + cracks2 + cracks3) * smoothstep(0.3, 0.6, rustBase);
  rustBase += cracks;

  float rustDetail1 = noise(uv * 12.0 + u_time * 0.06) * 0.15;
  float rustDetail2 = noise(uv * 25.0 + u_time * 0.04) * 0.1;
  float rustDetail3 = noise(uv * 50.0 + u_time * 0.02) * 0.08;
  rustBase += rustDetail1 + rustDetail2 + rustDetail3;

  float growPhase1 = sin(u_time * 0.8 + uv.x * 2.0 + uv.y * 1.5) * 0.15;
  float growPhase2 = sin(u_time * 1.2 + uv.x * 1.5 - uv.y * 2.0) * 0.12;
  float growPhase3 = sin(u_time * 0.6 + uv.x * 3.0) * 0.1;
  float growPhase = (growPhase1 + growPhase2 + growPhase3) * 0.33;

  rustBase += growPhase;

  float thresholdLow = 0.3 + growPhase * 0.2;
  float thresholdHigh = 0.75 + growPhase * 0.15;
  float shape = smoothstep(thresholdLow, thresholdHigh, rustBase);

  float patchiness = noise(uv * 3.0) * 0.2;
  shape = mix(shape, pow(shape, 0.3), patchiness);

  shape = pow(shape, 0.7);

  float edgeGrow = sin(u_time * 1.0 + length(uv - 0.5) * 5.0) * 0.1;
  shape = clamp(shape + edgeGrow, 0.0, 1.0);

  vec3 brightRust = vec3(0.7, 0.3, 0.15);
  vec3 sickGreen = vec3(0.3, 0.5, 0.25);
  vec3 darkRust = vec3(0.45, 0.2, 0.1);
  vec3 corruption = vec3(0.4, 0.15, 0.3);
  vec3 deepCorruption = vec3(0.25, 0.1, 0.2);
  vec3 darkBrown = vec3(0.15, 0.08, 0.05);

  vec3 color = mix(darkBrown, deepCorruption, smoothstep(0.35, 0.45, rustBase));
  color = mix(color, corruption, smoothstep(0.45, 0.55, rustBase));

  float greenCorruption = noise(uv * 4.0 + u_time * 0.1) * 0.3;
  greenCorruption *= smoothstep(0.4, 0.7, rustBase);
  color = mix(color, sickGreen, greenCorruption * 0.4);

  color = mix(color, darkRust, smoothstep(0.55, 0.7, rustBase));
  color = mix(color, brightRust, smoothstep(0.7, 0.85, rustBase));

  float pulse1 = sin(u_time * 1.8 + uv.x * 3.0) * 0.08;
  float pulse2 = sin(u_time * 2.3 + uv.y * 4.0) * 0.06;
  float pulse3 = sin(u_time * 0.9) * 0.05;
  float unnaturalPulse = (pulse1 + pulse2 + pulse3) * shape;
  color += vec3(unnaturalPulse * 0.2, unnaturalPulse * 0.15, unnaturalPulse * 0.1);

  float crackLines = cracks * 0.4;
  color -= vec3(crackLines * 0.25, crackLines * 0.2, crackLines * 0.15);

  float corruptionVeins = abs(sin(uv.x * 35.0 + u_time * 0.12)) * 0.15;
  corruptionVeins += abs(cos(uv.y * 28.0 + u_time * 0.1)) * 0.12;
  corruptionVeins *= smoothstep(0.4, 0.7, rustBase);
  color += vec3(corruptionVeins * 0.1, corruptionVeins * 0.3, corruptionVeins * 0.2);

  float glitch = noise(uv * 20.0 + u_time * 0.5) * 0.15;
  glitch *= smoothstep(0.5, 0.8, rustBase);
  color.r += glitch * 0.2;
  color.g += glitch * 0.15;
  color.b += glitch * 0.1;

  float granular = noise(uv * 60.0) * 0.1;
  color += vec3(granular * 0.12, granular * 0.08, granular * 0.05);

  float highlight = smoothstep(0.65, 0.9, rustBase) * 0.15;
  highlight *= (1.0 + sin(uv.x * 7.0 + u_time * 0.25) * 0.4);
  highlight *= (1.0 + sin(uv.y * 5.0 + u_time * 0.3) * 0.3);
  color += vec3(highlight * 0.25, highlight * 0.15, highlight * 0.2);

  vec3 background = vec3(0.1, 0.05, 0.08);

  vec3 finalColor = mix(background, color, shape);

  float chroma = smoothstep(0.5, 0.85, rustBase) * 0.1;
  finalColor.r *= (1.0 + chroma);
  finalColor.b *= (1.0 - chroma * 0.5);

  gl_FragColor = vec4(finalColor, 1.0);
}
