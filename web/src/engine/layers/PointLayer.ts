/**
 * PointLayer - Point Cloud Renderer
 *
 * This class renders simple point clouds uniformly distributed on a sphere.
 * Points support size and color variation based on distance, and optional noise masking.
 *
 * Based on the Spacescape C++ implementation (SpacescapeLayerPoints.cpp).
 */

import * as THREE from 'three';
import { generateUniformSpherePoints } from '../../utils/geometry';

/**
 * Configuration options for PointLayer
 */
export interface PointLayerConfig {
  // Number of points to generate
  numPoints?: number;

  // Point size in pixels
  pointSize?: number;

  // Random seed for reproducible generation
  seed?: number;

  // Color range (near to far)
  nearColor?: THREE.Color | [number, number, number];
  farColor?: THREE.Color | [number, number, number];

  // HDR settings
  hdrPower?: number;
  hdrMultiplier?: number;

  // Sphere radius (default: 100 to avoid z-fighting)
  radius?: number;

  // Blending modes
  sourceBlendFactor?: THREE.BlendingSrcFactor;
  destBlendFactor?: THREE.BlendingDstFactor;

  // Visibility
  enabled?: boolean;

  // TODO: Add noise masking support in future
  // maskEnabled?: boolean;
}

/**
 * Default configuration values
 */
const DEFAULT_CONFIG: Required<PointLayerConfig> = {
  numPoints: 5000,
  pointSize: 1.0,
  seed: 0,
  nearColor: [1.0, 1.0, 1.0],
  farColor: [1.0, 1.0, 1.0],
  hdrPower: 1.0,
  hdrMultiplier: 1.0,
  radius: 100.0,
  sourceBlendFactor: THREE.OneFactor,
  destBlendFactor: THREE.OneFactor,
  enabled: true,
};

/**
 * Simple vertex shader for point rendering
 */
const pointVertexShader = `
uniform float size;
attribute vec3 color;
varying vec3 vColor;

void main() {
  vColor = color;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = size;
}
`;

/**
 * Simple fragment shader for point rendering
 */
const pointFragmentShader = `
varying vec3 vColor;

void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

/**
 * PointLayer Class
 *
 * Renders simple point clouds distributed on a sphere surface.
 * Ideal for dense particle clouds and background stars.
 */
export class PointLayer {
  private config: Required<PointLayerConfig>;
  private material: THREE.ShaderMaterial | null = null;
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;

  /**
   * Create a new PointLayer
   *
   * @param config Configuration options for the point layer
   */
  constructor(config: PointLayerConfig = {}) {
    // Merge provided config with defaults
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
    };
  }

  /**
   * Normalize color to [r, g, b] array format
   */
  private normalizeColor(
    color: THREE.Color | [number, number, number]
  ): [number, number, number] {
    if (color instanceof THREE.Color) {
      return color.toArray() as [number, number, number];
    }
    return color;
  }

  /**
   * Build the point geometry and material
   * This creates the actual renderable object
   *
   * @returns THREE.Points object ready to be added to a scene
   */
  public build(): THREE.Points {
    if (this.points) {
      return this.points;
    }

    // Generate uniform random points on sphere
    const positions = generateUniformSpherePoints(
      this.config.numPoints,
      this.config.radius,
      this.config.seed
    );

    // Create buffer geometry
    this.geometry = new THREE.BufferGeometry();

    // Position attribute
    const positionArray = new Float32Array(positions.length * 3);
    positions.forEach((pos, i) => {
      positionArray[i * 3] = pos.x;
      positionArray[i * 3 + 1] = pos.y;
      positionArray[i * 3 + 2] = pos.z;
    });
    this.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positionArray, 3)
    );

    // Color attribute based on distance
    const colors = new Float32Array(positions.length * 3);

    const nearColor = this.normalizeColor(this.config.nearColor);
    const farColor = this.normalizeColor(this.config.farColor);

    // Seeded random for reproducible color distribution
    let randomState = this.config.seed;
    const random = (): number => {
      randomState = (randomState + 0x6d2b79f5) | 0;
      let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < positions.length; i++) {
      // Random distance determines color
      let dist = random();

      // Apply HDR power to distance
      dist = Math.pow(dist, this.config.hdrPower);

      // Color interpolation from near to far
      const r = nearColor[0] + dist * (farColor[0] - nearColor[0]);
      const g = nearColor[1] + dist * (farColor[1] - nearColor[1]);
      const b = nearColor[2] + dist * (farColor[2] - nearColor[2]);

      // Apply HDR multiplier
      colors[i * 3] = r * this.config.hdrMultiplier;
      colors[i * 3 + 1] = g * this.config.hdrMultiplier;
      colors[i * 3 + 2] = b * this.config.hdrMultiplier;
    }

    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Create shader material
    this.material = new THREE.ShaderMaterial({
      vertexShader: pointVertexShader,
      fragmentShader: pointFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: this.config.sourceBlendFactor,
      blendDst: this.config.destBlendFactor,
    });

    // Apply point size
    this.material.uniforms.size = { value: this.config.pointSize };

    // Create Points object
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.visible = this.config.enabled;

    return this.points;
  }

  /**
   * Update configuration parameters
   *
   * @param config Partial configuration to update
   */
  public update(config: Partial<PointLayerConfig>): void {
    // Update the stored config
    Object.assign(this.config, config);

    // If significant changes (numPoints, seed, size, color, etc.), rebuild
    if (
      config.numPoints !== undefined ||
      config.seed !== undefined ||
      config.nearColor !== undefined ||
      config.farColor !== undefined ||
      config.hdrPower !== undefined ||
      config.hdrMultiplier !== undefined ||
      config.radius !== undefined
    ) {
      // Need to rebuild geometry
      this.dispose();
      this.build();
    }

    // Update point size if changed
    if (config.pointSize !== undefined && this.material) {
      this.material.uniforms.size = { value: this.config.pointSize };
    }

    // Update blending if changed
    if (
      (config.sourceBlendFactor !== undefined ||
        config.destBlendFactor !== undefined) &&
      this.material
    ) {
      this.material.blendSrc = this.config.sourceBlendFactor;
      this.material.blendDst = this.config.destBlendFactor;
      this.material.needsUpdate = true;
    }

    // Update visibility
    if (config.enabled !== undefined && this.points) {
      this.points.visible = this.config.enabled;
    }
  }

  /**
   * Get the current configuration
   */
  public getConfig(): Required<PointLayerConfig> {
    return { ...this.config };
  }

  /**
   * Get the Points object
   */
  public getMesh(): THREE.Points {
    if (!this.points) {
      this.build();
    }
    return this.points!;
  }

  /**
   * Set layer visibility
   */
  public setEnabled(enabled: boolean): void {
    this.config.enabled = enabled;
    if (this.points) {
      this.points.visible = enabled;
    }
  }

  /**
   * Dispose of all resources
   */
  public dispose(): void {
    if (this.geometry) {
      this.geometry.dispose();
      this.geometry = null;
    }

    if (this.material) {
      this.material.dispose();
      this.material = null;
    }

    this.points = null;
  }
}

export default PointLayer;
