/**
 * Billboard Vertex Shader
 *
 * Renders billboard sprites (points) that always face the camera.
 * Passes color to the fragment shader and sets point size.
 */

varying vec3 vColor;

attribute vec3 color;
attribute float size;

void main() {
  vColor = color;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Set point size (billboards automatically face camera)
  gl_PointSize = size * 300.0 / -mvPosition.z;
}
