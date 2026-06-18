/*
 * CRT Monitor Shader
 *
 * This shader samples the source texture like an old display tube. Horizontal
 * scanlines come from fract(uv.y * scanlineCount), which repeats a thin
 * brightness profile down the screen. A random flicker term changes brightness
 * over time in stepped chunks.
 *
 * Interference is built per horizontal band with a hash. That value nudges
 * uv.x slightly, so rows wobble like an analog signal. Mouse distance
 * increases flicker and RGB offset, making the distortion stronger near
 * interaction.
 *
 * Chromatic separation is done by sampling red, green, and blue from slightly
 * different x positions. The offsets are tiny, but on high-contrast edges they
 * create the familiar color fringing of a misaligned display.
 *
 * Glitching is layered on top in bursts. Row bands can shear sideways, blocks
 * can corrupt with inverted color, sync loss shakes the whole image, and short
 * static bursts add snow. A rolling tear line moves down the screen so the
 * failure feels active instead of only random.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_mouse;
uniform sampler2D u_texture;
varying vec2 vUv;

float random(vec2 st) {
  return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
}

float noise(float t) {
  return random(vec2(t, t));
}

vec2 toTexUv(vec2 uv) {
  return vec2(uv.x, 1.0 - uv.y);
}

vec3 sampleRgb(vec2 texUv, float rgbOffset) {
  vec2 redOffset = vec2(rgbOffset, 0.0);
  vec2 blueOffset = vec2(-rgbOffset, 0.0);
  float r = texture2D(u_texture, texUv + redOffset).r;
  float g = texture2D(u_texture, texUv).g;
  float b = texture2D(u_texture, texUv + blueOffset).b;
  return vec3(r, g, b);
}

void main() {
  vec2 uv = vUv;
  float time = u_time;

  float scanlineCount = 240.0;
  float flickerSpeed = 5.0;
  float flickerIntensity = 0.05;
  float rgbOffsetAmount = 0.003;

  float mouseDistance = distance(uv, u_mouse);
  float mouseInfluence = smoothstep(0.32, 0.0, mouseDistance);
  rgbOffsetAmount += mouseInfluence * 0.004;
  flickerIntensity += mouseInfluence * 0.06;

  float scanlineY = fract(uv.y * scanlineCount);
  float scanline = smoothstep(0.0, 0.5, scanlineY) * smoothstep(1.0, 0.5, scanlineY);
  scanline = scanline * 0.85 + 0.15;

  float flicker = 1.0 - flickerIntensity * noise(floor(time * flickerSpeed));

  float interference = random(vec2(floor(uv.y * 20.0), floor(time * 5.0))) * 0.01;
  uv.x += interference * flicker;

  float glitchClock = floor(time * 3.5);
  float burstGate = step(0.72, random(vec2(glitchClock, 4.17)));
  float burstStrength = burstGate * (0.55 + mouseInfluence * 0.45);

  float syncLoss = step(0.88, random(vec2(glitchClock, 9.31))) * burstStrength;
  float syncShake = sin(time * 42.0) * 0.018 * syncLoss;
  uv.x += syncShake;

  float rowBand = floor(uv.y * 48.0);
  float rowSeed = random(vec2(rowBand, glitchClock));
  float rowShear = (rowSeed - 0.5) * 0.14 * burstStrength;
  float rowHit = step(0.78, rowSeed) * burstStrength;
  uv.x += rowShear * rowHit;

  float rollY = fract(time * 0.11);
  float rollDist = abs(uv.y - rollY);
  float rollBand = smoothstep(0.06, 0.0, rollDist) * (0.7 + 0.3 * sin(time * 18.0));
  uv.x += rollBand * 0.09 * (random(vec2(rowBand, rollY)) - 0.5);

  float blockGrid = 14.0;
  vec2 blockId = floor(uv * blockGrid);
  float blockRand = random(blockId + glitchClock);
  float blockGlitch = step(0.93, blockRand) * burstStrength;
  if (blockGlitch > 0.5) {
    uv.x += (random(blockId + 2.7) - 0.5) * 0.22;
    uv.y += (random(blockId + 5.1) - 0.5) * 0.04;
  }

  vec2 texUv = toTexUv(uv);
  rgbOffsetAmount += rollBand * 0.012 + blockGlitch * 0.018 + syncLoss * 0.01;

  vec3 crtColor = sampleRgb(texUv, rgbOffsetAmount);
  crtColor *= scanline * flicker;

  float invertBand = step(0.9, random(vec2(rowBand, glitchClock + 1.7))) * rowHit;
  crtColor = mix(crtColor, 1.0 - crtColor, invertBand * 0.55);

  float staticBurst = step(0.9, random(vec2(glitchClock, 1.9))) * burstStrength;
  float staticNoise = random(uv * vec2(640.0, 480.0) + time * 37.0);
  crtColor = mix(crtColor, vec3(staticNoise), staticBurst * 0.35);

  float dropout = step(0.94, random(vec2(floor(uv.y * 80.0), glitchClock))) * burstStrength;
  crtColor *= 1.0 - dropout * 0.85;

  float vignette = 1.0 - 0.3 * length(uv - 0.5);
  crtColor *= vignette;

  float phosphor = 0.92 + 0.08 * sin(uv.y * 900.0 + time * 6.0);
  crtColor *= phosphor;

  gl_FragColor = vec4(crtColor, 1.0);
  #include <colorspace_fragment>
}
