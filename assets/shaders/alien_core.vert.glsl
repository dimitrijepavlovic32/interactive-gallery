/*
 * Alien Core Vertex Shader
 *
 * The base sphere is reshaped from normalized local position. Vertical
 * position separates shell, equator, and pole behavior, while atan(z, x) gives
 * an angular coordinate around the body. Repeating cosine waves over that
 * angle create three main seam axes.
 *
 * Several sine waves drive the motion: a slow breath, side swell, deeper
 * pulse, and fine current. Each one is weighted by shell or membrane masks so
 * the poles, seams, and softer middle areas move differently. The xz radius is
 * scaled to form a taller organic core before radial displacement is added.
 *
 * The top and bottom caps are pulled inward with smoothstep, then flexed with
 * time. A counter-twist rotates xz around the y axis, giving the sculpture a
 * slow internal torque. Small x and z offsets keep the membrane from being
 * perfectly symmetrical.
 *
 * The shader passes world position, world normal, local position, seam
 * strength, shell mask, signal pulse, and membrane mask to the fragment
 * shader. Those varyings let the color pass line up its glow with the same
 * geometry math that shaped the object.
 */
precision highp float;

uniform float u_time;
uniform float u_height;
uniform float u_pulse;

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying vec3 vLocalPosition;
varying float vSeam;
varying float vShell;
varying float vSignal;
varying float vMembrane;

void main() {
  vec3 unitPos = normalize(position);
  vec3 pos = position;

  float time = u_time * 0.62;
  float angle = atan(unitPos.z, unitPos.x);
  float vertical = abs(unitPos.y);
  float equator = 1.0 - vertical;
  float polarFade = smoothstep(0.08, 0.3, equator);

  float triAxis = 0.5 + 0.5 * cos(angle * 3.0);
  float seam = smoothstep(0.7, 0.98, triAxis) * equator * polarFade;
  float shell = smoothstep(0.18, 0.82, vertical);
  float membrane = (1.0 - shell) * (1.0 - seam * 0.45);
  float slowBreath = sin(time * 2.0 + vertical * 4.0) * 0.055 * u_pulse;
  float sideSwell = sin(angle * 5.0 - time * 2.1 + unitPos.y * 5.4) * 0.038 * polarFade;
  float deepPulse = sin(time * 3.2 - vertical * 7.0 + triAxis * 2.0 * polarFade) * 0.03;
  float fineCurrent = sin(angle * 11.0 - time * 4.6 + unitPos.y * 9.0) * 0.018 * polarFade;

  pos.y *= u_height;
  pos.xz *= 0.68 + shell * 0.2 + membrane * (0.08 + slowBreath);
  pos += unitPos * (
    seam * 0.13 +
    slowBreath * membrane +
    sideSwell * membrane +
    deepPulse +
    fineCurrent * (1.0 - shell)
  );

  float capPull = smoothstep(0.72, 1.0, vertical);
  float capFlex = sin(time * 2.4 + vertical * 5.0) * 0.04 * capPull;
  pos.xz *= 1.0 - capPull * (0.32 + capFlex);
  pos.y += sign(pos.y) * capPull * (0.16 + 0.05 * sin(time * 2.8));

  float counterTwist = sin(unitPos.y * 3.14159) * (0.34 + 0.12 * sin(time * 1.7)) +
    time * 0.14;
  float c = cos(counterTwist);
  float s = sin(counterTwist);
  pos.xz = mat2(c, -s, s, c) * pos.xz;

  pos.x += sin(time * 1.3 + unitPos.y * 4.0) * 0.025 * membrane;
  pos.z += cos(time * 1.1 + angle * 2.0) * 0.025 * membrane * polarFade;

  vec4 world = modelMatrix * vec4(pos, 1.0);
  vWorldPosition = world.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vLocalPosition = pos;
  vSeam = seam;
  vShell = shell;
  vSignal = 0.5 + 0.5 * sin(
    angle * 7.0 * polarFade +
    pos.y * 4.0 -
    time * 3.8 +
    sideSwell * 8.0
  );
  vMembrane = membrane;

  gl_Position = projectionMatrix * viewMatrix * world;
}
