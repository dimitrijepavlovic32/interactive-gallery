/*
 * ASCII Video Shader
 *
 * The video is split into a fixed grid of character cells. Each cell samples
 * the source at its center, converts that color to luminance, and maps darker
 * values to denser ASCII characters. A small per-cell hash swaps between
 * similar characters so the result does not look like the same symbol stamped
 * everywhere.
 *
 * The glyphs come from u_glyphTexture, a canvas atlas made in JavaScript. The
 * shader turns an ASCII code into an atlas column and row, then samples the
 * current tile position. smoothstep thickens the glyph mask just enough that
 * the letters survive once they are drawn on the painting.
 *
 * The glyph ink is grayscale and comes from each cell's luminance. Empty cell
 * space stays black, and a light scanline multiplier gives the characters a
 * little video shimmer.
 *
 * u_effectEnabled blends the ASCII plate back to the raw video.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_effectEnabled;
uniform sampler2D u_texture;
uniform sampler2D u_glyphTexture;
varying vec2 vUv;

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float chooseAsciiCode(float brightness, vec2 tileId) {
  float density = 1.0 - brightness;
  float r = hash(tileId);
  float code = 32.0;

  if (density > 0.04) code = r < 0.5 ? 46.0 : 39.0; // . '
  if (density > 0.12) code = r < 0.5 ? 58.0 : 44.0; // : ,
  if (density > 0.22) code = r < 0.5 ? 45.0 : 96.0; // - `
  if (density > 0.32) code = r < 0.5 ? 59.0 : 33.0; // ; !
  if (density > 0.42) code = r < 0.5 ? 43.0 : 47.0; // + /
  if (density > 0.52) code = r < 0.5 ? 42.0 : 63.0; // * ?
  if (density > 0.62) code = r < 0.5 ? 120.0 : 110.0; // x n
  if (density > 0.72) code = r < 0.5 ? 35.0 : 38.0; // # &
  if (density > 0.82) code = r < 0.5 ? 64.0 : 87.0; // @ W

  return code;
}

float glyphMask(vec2 local, float asciiCode) {
  float index = asciiCode - 32.0;
  float atlasCol = mod(index, 16.0);
  float atlasRow = floor(index / 16.0);
  vec2 atlasUv = (vec2(atlasCol, atlasRow) + clamp(local, 0.01, 0.99)) / vec2(16.0, 6.0);
  float glyph = texture2D(u_glyphTexture, atlasUv).r;
  glyph = smoothstep(0.18, 0.34, glyph);
  return glyph;
}

void main() {
  vec2 texUv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 base = texture2D(u_texture, texUv).rgb;

  vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
  vec2 tileCount = vec2(42.0, 64.0);
  vec2 tileUv = vUv * tileCount;
  vec2 tileId = floor(tileUv);
  vec2 local = fract(tileUv);

  vec2 sampleUv = (tileId + 0.5) / tileCount;
  sampleUv.y = 1.0 - sampleUv.y;
  vec3 sampleColor = texture2D(u_texture, sampleUv).rgb;
  float rawLuma = luma(sampleColor);
  float brightness = smoothstep(0.04, 0.72, rawLuma);

  float asciiCode = chooseAsciiCode(brightness, tileId);
  float glyph = glyphMask(local, asciiCode);

  float scan = 0.92 + 0.08 * sin(vUv.y * u_resolution.y * 1.7);
  float ink = rawLuma * (0.85 + brightness * 0.25);
  vec3 ascii = mix(vec3(0.0), vec3(ink) * scan, glyph);

  ascii *= 1.0 - 0.18 * length(vUv - 0.5);

  vec3 col = mix(base, ascii, clamp(u_effectEnabled, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
