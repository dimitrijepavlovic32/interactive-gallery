/*
 * Shared Painting Vertex Shader
 *
 * Most painting effects happen in fragment space, so this pass stays plain on
 * purpose. It keeps the original plane UV in vUv and lets Three.js do the usual
 * model-view-projection transform for the wall quad.
 *
 * The UVs stay unchanged because every painting shader treats the surface as a
 * stable 0..1 canvas. Texture shaders can flip Y when sampling, but the wall
 * geometry and pointer hits still use the same coordinates.
 *
 * Keeping this vertex pass simple also keeps raycasting predictable. The mesh
 * remains a flat rectangle in the room while fragment shaders fake glass,
 * water, print, cells, CRT distortion, and other surface effects.
 */
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
