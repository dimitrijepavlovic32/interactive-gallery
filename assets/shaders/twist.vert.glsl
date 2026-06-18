/*
 * Twist Cube Vertex Shader
 *
 * The cube is deformed in object space before projection. Each vertex is
 * measured by height and radial distance from the y axis. Height controls how
 * much of the body participates in the twist, while radius keeps the
 * deformation from collapsing vertices into the center.
 *
 * The main twist angle is a sine wave multiplied by position.y, so upper and
 * lower parts rotate differently. Extra sine terms add wave and organic wobble
 * based on x, z, y, radius, and time. Together they make the shape feel like
 * it is corkscrewing and breathing instead of spinning as one rigid block.
 *
 * After rotation, the xz radius is rebuilt from the original radial direction
 * and a target radius. That target is clamped, which prevents the cube from
 * folding inward or exploding too far outward. A small y displacement adds
 * vertical shimmer to the moving surface.
 *
 * The shader passes a transformed normal plus a few procedural values to the
 * fragment shader. vBand and vIridescence are sine-based masks that let the
 * color shader follow the same motion language as the geometry.
 */
precision highp float;

uniform float u_time;
uniform float u_twist;
uniform float u_height;
varying vec3 vNormal;
varying vec3 vPos;
varying float vBand;
varying float vIridescence;

void main() {
  float time = u_time * 0.8;
  float heightNorm = clamp(position.y / max(0.0001, u_height * 0.5), -1.0, 1.0);
  float centerWeight = 1.0 - abs(heightNorm);

  vec3 pos = position;
  float radial = length(pos.xz) + 0.0001;
  vec2 dir = pos.xz / radial;
  float baseR = radial;

  float twist = u_twist * sin(time * 1.4 + radial * 1.8) * pos.y;
  float bloom = 0.18 * sin(time * 1.9 + pos.y * 3.2);
  float wave = 0.12 * sin(time * 2.8 + radial * 5.0 + pos.y * 2.4);
  float organic = 0.12 * sin(pos.y * 1.9 + time * 1.6)
    + 0.1 * sin((pos.x + pos.z) * 2.6 + time * 1.2)
    + 0.08 * sin((pos.x - pos.z) * 3.1 + time * 1.8);

  float angle = twist + wave + organic * 0.6;
  float c = cos(angle);
  float s = sin(angle);
  pos.x = c * position.x - s * position.z;
  pos.z = s * position.x + c * position.z;

  float targetR = baseR * (1.0 + bloom * (0.3 + 0.7 * centerWeight) + organic * (0.6 + 0.4 * centerWeight));
  float maxR = baseR * 1.2;
  targetR = clamp(targetR, baseR * 0.85, maxR);
  pos.xz = dir * targetR;

  pos.y += sin(time * 1.6 + pos.x * 3.6 + pos.z * 2.4) * 0.09;

  vNormal = normalize(normalMatrix * normal);
  vPos = pos;
  vBand = 0.5 + 0.5 * sin(pos.y * 2.4 + time * 1.1 + radial * 2.0);
  vIridescence = 0.5 + 0.5 * sin(time * 1.7 + pos.x * 1.8 + pos.z * 1.2);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
