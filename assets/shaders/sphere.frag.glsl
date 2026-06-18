/*
 * Signal Sphere Fragment Shader
 *
 * This shader shades the displaced sphere with color fields that echo the
 * vertex displacement. It measures distance from the center to build a radial
 * gradient, then samples simplex fbm again to find the same kind of high areas
 * that were pushed out by the vertex shader.
 *
 * Peak color comes from remapping the displacement-like value into 0..1 and
 * using smoothstep to isolate stronger ridges. Orange is mixed into those
 * peaks, while lower areas keep a blue and warm-center gradient. Extra fbm
 * fields add purple and green variation so the surface does not look uniformly
 * airbrushed.
 *
 * Lighting is a hand-built metallic look. Fresnel comes from 1 - dot(viewDir,
 * normal), which grows toward the silhouette. Two reflected light directions
 * create specular terms with pow(), and broader fbm masks add environmental
 * shimmer.
 *
 * The result is not physically correct metal, but it uses the same core
 * pieces: view angle, reflected light, surface normal, and procedural
 * roughness. That makes the sculpture feel glossy and animated while staying
 * cheap enough for the gallery.
 */
precision highp float;

uniform float u_time;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec2 vUv;

vec3 mod289(vec3 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec4 mod289(vec4 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec4 permute(vec4 x) {
  return mod289(((x*34.0)+1.0)*x);
}

vec4 taylorInvSqrt(vec4 r) {
  return 1.79284291400159 - 0.85373472095314 * r;
}

float snoise(vec3 v) {
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

float fbm(vec3 p) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;
  for (int i = 0; i < 4; i++) {
    value += amplitude * snoise(p * frequency);
    frequency *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  float distFromCenter = length(vPosition);
  float normalizedDist = clamp(distFromCenter / 0.5, 0.0, 1.0);

  vec3 centerColor = vec3(0.8, 0.6, 0.4);    // Warm inner color
  vec3 midColor = vec3(0.4, 0.6, 0.85);      // Blue middle band
  vec3 edgeColor = vec3(0.3, 0.5, 0.9);      // Brighter blue outer edge

  float peakNoise1 = fbm(vPosition * 0.6 + u_time * 0.15);
  float peakNoise2 = fbm(vPosition * 0.9 - u_time * 0.1);
  float peakNoise3 = fbm(vPosition * 0.5 + vec3(u_time * 0.2, u_time * 0.15, u_time * 0.175));

  float peakValue = peakNoise1 * 0.15 + peakNoise2 * 0.1 + peakNoise3 * 0.08;
  float pulse = sin(u_time * 0.4) * 0.06;
  peakValue += pulse;

  peakValue = (peakValue + 0.3) / 0.6; // Remap the displacement range to 0..1
  peakValue = clamp(peakValue, 0.0, 1.0);

  vec3 color;
  if (normalizedDist < 0.5) {
    color = mix(centerColor, midColor, normalizedDist * 2.0);
  } else {
    color = mix(midColor, edgeColor, (normalizedDist - 0.5) * 2.0);
  }

  vec3 peakColor = vec3(1.0, 0.65, 0.2); // Orange on raised noise peaks
  float peakStrength = smoothstep(0.3, 0.85, peakValue);
  color = mix(color, peakColor, peakStrength * 0.8);

  float noise1 = fbm(vPosition * 1.5 + u_time * 0.1);
  float noise2 = fbm(vPosition * 2.5 - u_time * 0.075);

  vec3 noiseTint1 = vec3(0.75, 0.4, 0.85); // Purple variation
  vec3 noiseTint2 = vec3(0.4, 0.8, 0.6);   // Green variation

  float noiseBlend = 1.0 - peakStrength * 0.5;
  color = mix(color, noiseTint1, noise1 * 0.18 * noiseBlend);
  color = mix(color, noiseTint2, noise2 * 0.12 * noiseBlend);

  float brightness = 1.0 + 0.15 * (1.0 - normalizedDist) + peakStrength * 0.2;
  color *= brightness;

  float gray = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(gray), color, 1.3);

  float metallic = fbm(vPosition * 2.0 + u_time * 0.1);
  metallic = metallic * 0.1 + 0.92;
  color *= metallic;

  float hueShift = sin(normalizedDist * 6.28 + u_time * 0.125) * 0.03;
  color.r += hueShift;
  color.b -= hueShift * 0.5;

  vec3 viewDir = normalize(cameraPosition - vPosition);

  vec3 smoothNormal = normalize(vNormal);

  float fresnel = 1.0 - max(dot(viewDir, smoothNormal), 0.0);
  fresnel = smoothstep(0.0, 1.0, fresnel); // Soften the rim before sharpening it
  fresnel = pow(fresnel, 1.8);

  vec3 reflectionColor = vec3(0.5, 0.55, 0.6);
  color += reflectionColor * fresnel * 0.35;

  vec3 lightDir = normalize(vec3(1.0, 1.0, 1.0));
  float specular = dot(reflect(-lightDir, smoothNormal), viewDir);
  specular = max(specular, 0.0);
  specular = pow(specular, 32.0); // Main highlight
  specular = smoothstep(0.0, 1.0, specular); // Keep the highlight from clipping
  color += specular * vec3(0.7, 0.75, 0.8) * 0.4;

  vec3 lightDir2 = normalize(vec3(-1.0, 0.5, 0.5));
  float specular2 = dot(reflect(-lightDir2, smoothNormal), viewDir);
  specular2 = max(specular2, 0.0);
  specular2 = pow(specular2, 24.0); // Wider secondary highlight
  specular2 = smoothstep(0.0, 1.0, specular2);
  color += specular2 * vec3(0.6, 0.65, 0.7) * 0.25;

  float envReflection = fbm(vPosition * 2.5 + u_time * 0.15);
  envReflection = smoothstep(0.3, 0.95, envReflection); // Broad reflection mask
  vec3 envColor = vec3(0.4, 0.45, 0.5);
  color += envReflection * envColor * 0.2; // Low strength so it stays behind the specular

  float highlight = fbm(vPosition * 4.0 + u_time * 0.25);
  highlight = smoothstep(0.7, 1.0, highlight);
  vec3 highlightColor = vec3(0.6, 0.5, 0.7);
  color += highlight * highlightColor * 0.2;

  gl_FragColor = vec4(color, 1.0);
}
