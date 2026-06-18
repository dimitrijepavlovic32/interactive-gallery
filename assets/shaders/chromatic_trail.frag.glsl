/*
 * Chromatic Trail Shader
 *
 * This shader reads a feedback texture that stores recent pointer activity.
 * Bright areas in u_trailTexture mark where the interaction pass left energy
 * behind. The length of that RGB value becomes an intensity field, which
 * controls how much the image bends and splits.
 *
 * The UV warp is radial around u_hit. Each fragment forms a vector from the
 * pointer to itself, then expands that vector by a bulge factor based on trail
 * intensity and u_strength. The exponential falloff keeps the distortion
 * strongest close to the interaction point.
 *
 * Chromatic aberration comes from sampling red, green, and blue at slightly
 * different UV offsets. The offset direction follows the distortion vector, so
 * the color separation pushes outward from the active trail instead of sliding
 * evenly across the whole painting.
 *
 * The base sample is mixed with the split RGB sample according to trail
 * intensity. A light vignette finishes the frame and keeps the strongest color
 * near the center of the painting.
 */
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_hit;
uniform float u_speed;
uniform float u_strength;
uniform sampler2D u_trailTexture;
uniform sampler2D u_baseTexture;
varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  vec2 texUv = vec2(uv.x, 1.0 - uv.y);

  vec3 trail = texture2D(u_trailTexture, uv).rgb;
  float intensity = smoothstep(0.0, 1.0, length(trail));

  vec2 toCenter = uv - u_hit;
  float distance = length(toCenter);
  float strengthFactor = 0.35 + 1.25 * u_strength;
  float bulgeAmount = intensity * 0.26 * strengthFactor;
  float bulge = 1.0 + bulgeAmount * exp(-distance * 6.0);

  vec2 warpedUv = u_hit + toCenter * bulge;
  vec2 warpedTexUv = vec2(warpedUv.x, 1.0 - warpedUv.y);

  vec2 dir = normalize(toCenter + vec2(0.001));
  float aberrationAmount = intensity * 0.022 * strengthFactor;

  vec2 offsetR = dir * aberrationAmount * 2.8;
  vec2 offsetB = dir * aberrationAmount * -2.8;

  vec2 texUvR = warpedTexUv + offsetR;
  vec2 texUvG = warpedTexUv;
  vec2 texUvB = warpedTexUv + offsetB;

  float r = texture2D(u_baseTexture, texUvR).r;
  float g = texture2D(u_baseTexture, texUvG).g;
  float b = texture2D(u_baseTexture, texUvB).b;
  vec3 base = texture2D(u_baseTexture, warpedTexUv).rgb;

  vec3 col = mix(base, vec3(r, g, b), smoothstep(0.06, 0.78, intensity));

  float vig = 1.0 - 0.45 * length(uv - 0.5);
  col *= vig;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
