/*
 * Twist Cube Fragment Shader
 *
 * This shader colors the deformed cube using the values produced by the vertex
 * pass. The normal is compared with a fixed light direction through a dot
 * product, giving a simple diffuse term. That keeps faces brighter when they
 * turn toward the light and darker when they turn away.
 *
 * Fresnel is estimated from the normal and a forward view axis. When the
 * surface turns edge-on, the dot product drops, and pow() sharpens that into a
 * rim mask. The rim blends in gold so the cube catches highlights around its
 * silhouette.
 *
 * vBand and vIridescence drive the internal color movement. They are sine
 * masks based on position and time, so the aurora, magenta, and shimmer follow
 * the twisted geometry instead of sticking to screen space.
 *
 * Final sparkle is just a stronger power curve of the shimmer plus a high-
 * power diffuse highlight. It is not physically based, but it gives the
 * sculpture the faceted, synthetic shine that works better for this object.
 */
precision highp float;

uniform float u_time;
varying vec3 vNormal;
varying vec3 vPos;
varying float vBand;
varying float vIridescence;

void main() {
  vec3 n = normalize(vNormal);
  vec3 lightDir = normalize(vec3(0.4, 0.9, 0.2));
  float diff = max(dot(n, lightDir), 0.0);

  float fresnel = pow(1.0 - abs(dot(n, vec3(0.0, 0.0, 1.0))), 2.0);
  float shimmer = 0.5 + 0.5 * sin(u_time * 1.6 + vPos.y * 1.6 + vIridescence * 3.5);

  vec3 deep = vec3(0.18, 0.1, 0.26);
  vec3 aurora = vec3(0.1, 0.9, 0.95);
  vec3 magenta = vec3(0.9, 0.2, 0.7);
  vec3 gold = vec3(1.0, 0.7, 0.2);

  vec3 bandColor = mix(aurora, magenta, vBand);
  vec3 color = mix(deep, bandColor, 0.5 + 0.35 * shimmer);
  color = mix(color, gold, fresnel * 0.6);
  color *= 0.4 + 0.6 * diff;

  float sparkle = pow(shimmer, 3.0) * 0.35;
  color += sparkle * gold;
  color += pow(diff, 20.0) * vec3(1.0, 0.9, 0.8) * 0.35;

  gl_FragColor = vec4(color, 1.0);
}
