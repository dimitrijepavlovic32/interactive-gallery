/*
 * Alien Core Fragment Shader
 *
 * The fragment shader shades the deformed core using the masks from the vertex
 * shader. Surface normal and view direction are normalized first, then two
 * light directions are used for diffuse and specular terms. Fresnel is
 * computed from 1 - dot(normal, viewDir), so glow increases along edges.
 *
 * Inner pulse comes from radius, height, and time. It is mixed with vSignal to
 * create organGlow, which lights the membrane areas. vSeam becomes seamGlow,
 * so the three angular seams from the vertex shader show up as cyan lines on
 * the surface.
 *
 * The palette starts near black obsidian and graphite, then moves into deep
 * green where membrane is strong. Bioluminescent green, cyan, and amniotic
 * highlights are added as emissive-looking terms rather than replacing the
 * base color.
 *
 * Specular highlights use reflect() and pow() with two different exponents,
 * giving one tight wet glint and one broader sheen. Fresnel glow is blended
 * between green and cyan, tying the silhouette to the same biological signal
 * that moves inside the core.
 */
precision highp float;

uniform float u_time;

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying vec3 vLocalPosition;
varying float vSeam;
varying float vShell;
varying float vSignal;
varying float vMembrane;

void main() {
  vec3 normal = normalize(vWorldNormal);
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec3 lightA = normalize(vec3(0.18, 0.95, 0.28));
  vec3 lightB = normalize(vec3(-0.62, 0.24, 0.72));

  float diffA = max(dot(normal, lightA), 0.0);
  float diffB = max(dot(normal, lightB), 0.0);
  float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);

  float radius = length(vLocalPosition.xz);
  float innerPulse = 0.5 + 0.5 * sin(
    radius * 9.0 +
    vLocalPosition.y * 3.2 -
    u_time * 2.8
  );
  float organGlow = smoothstep(0.25, 1.0, vSignal * 0.65 + innerPulse * 0.45);
  float seamGlow = smoothstep(0.18, 1.0, vSeam) * (0.45 + organGlow * 0.55);
  float wetSheen = smoothstep(0.25, 1.0, vMembrane) * (0.35 + innerPulse * 0.45);

  vec3 obsidian = vec3(0.018, 0.022, 0.026);
  vec3 graphite = vec3(0.09, 0.105, 0.1);
  vec3 deepGreen = vec3(0.015, 0.18, 0.12);
  vec3 bioGreen = vec3(0.25, 1.0, 0.46);
  vec3 cyan = vec3(0.08, 0.76, 1.0);
  vec3 amniotic = vec3(0.62, 1.0, 0.72);

  vec3 color = mix(obsidian, graphite, vShell * 0.55 + diffA * 0.22);
  color = mix(color, deepGreen, vMembrane * 0.52);
  color += bioGreen * organGlow * vMembrane * 0.42;
  color += cyan * seamGlow * 0.28;
  color += amniotic * wetSheen * 0.16;

  float specA = pow(max(dot(reflect(-lightA, normal), viewDir), 0.0), 72.0);
  float specB = pow(max(dot(reflect(-lightB, normal), viewDir), 0.0), 30.0);
  color *= 0.2 + diffA * 0.48 + diffB * 0.2;
  color += amniotic * specA * (0.2 + wetSheen * 0.2);
  color += cyan * specB * 0.12;
  color += mix(bioGreen, cyan, seamGlow) * fresnel * (0.35 + wetSheen * 0.4);

  gl_FragColor = vec4(color, 1.0);
}
