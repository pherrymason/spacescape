/**
 * Billboard Fragment Shader
 *
 * Applies texture with color tinting for billboard sprites.
 * Uses gl_PointCoord for automatic texture coordinates on point sprites.
 * Multiplies texture color by vertex color for HDR and distance-based coloring.
 */

uniform sampler2D uTexture;
varying vec3 vColor;

void main() {
  // Use gl_PointCoord for automatic UV mapping on point sprites
  vec4 texColor = texture2D(uTexture, gl_PointCoord);

  // Multiply texture color by vertex color (for distance-based tinting and HDR)
  vec3 finalColor = texColor.rgb * vColor;

  gl_FragColor = vec4(finalColor, texColor.a);
}
