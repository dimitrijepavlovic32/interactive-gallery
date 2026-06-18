/*
 * Thermal Vision Video Shader
 *
 * The shader treats video luminance as heat. Each fragment samples the
 * portrait, converts RGB to luma with the standard 0.299/0.587/0.114 weights,
 * then compares that value with four neighboring samples. The neighbor
 * differences form a local contrast term, so hard edges read hotter.
 *
 * Heat is luma plus boosted contrast, remapped through smoothstep. A small
 * sine wave over vertical UV adds scanning variation, making the heat field
 * feel like a sensor rather than a static color grade.
 *
 * thermalPalette maps the heat value through several color ramps: cold blue,
 * purple, red, yellow, and white. Each ramp uses smoothstep so the colors roll
 * into each other without harsh posterization.
 *
 * A scanline multiplier and vignette finish the effect. u_effectEnabled blends
 * between raw video and thermal output, keeping the toggle as a simple final
 * mix.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_effectEnabled;
uniform sampler2D u_texture;
varying vec2 vUv;

float lumaAt(vec2 uv) {
  vec3 c = texture2D(u_texture, uv).rgb;
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 thermalPalette(float t) {
  vec3 cold = vec3(0.02, 0.05, 0.22);
  vec3 blue = vec3(0.00, 0.30, 0.85);
  vec3 purple = vec3(0.55, 0.08, 0.80);
  vec3 red = vec3(0.95, 0.10, 0.05);
  vec3 yellow = vec3(1.00, 0.82, 0.12);
  vec3 white = vec3(1.00, 0.96, 0.72);

  vec3 col = mix(cold, blue, smoothstep(0.00, 0.22, t));
  col = mix(col, purple, smoothstep(0.18, 0.42, t));
  col = mix(col, red, smoothstep(0.38, 0.66, t));
  col = mix(col, yellow, smoothstep(0.58, 0.84, t));
  col = mix(col, white, smoothstep(0.82, 1.00, t));
  return col;
}

void main() {
  vec2 texUv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 base = texture2D(u_texture, texUv).rgb;

  vec2 px = 1.0 / max(u_resolution, vec2(1.0));
  float luma = lumaAt(texUv);
  float contrast = 0.0;
  contrast += abs(luma - lumaAt(texUv + vec2(px.x * 2.0, 0.0)));
  contrast += abs(luma - lumaAt(texUv - vec2(px.x * 2.0, 0.0)));
  contrast += abs(luma - lumaAt(texUv + vec2(0.0, px.y * 2.0)));
  contrast += abs(luma - lumaAt(texUv - vec2(0.0, px.y * 2.0)));

  float heat = smoothstep(0.06, 0.92, luma + contrast * 0.85);
  heat += sin(vUv.y * 220.0 + u_time * 0.8) * 0.018;
  heat = clamp(heat, 0.0, 1.0);

  vec3 thermal = thermalPalette(heat);
  float scanline = 0.94 + 0.06 * sin(vUv.y * u_resolution.y * 1.7);
  thermal *= scanline;
  thermal *= 1.0 - 0.18 * length(vUv - 0.5);

  vec3 col = mix(base, thermal, clamp(u_effectEnabled, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
