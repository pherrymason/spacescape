/**
 * BillboardLayer - Star Field Billboard Renderer
 *
 * This class renders billboard sprites (stars) uniformly distributed on a sphere.
 * Billboards always face the camera and support size/color variation based on distance,
 * texture mapping, HDR rendering, and various blending modes.
 *
 * Based on the Spacescape C++ implementation (SpacescapeLayerBillboards.cpp).
 */

import * as THREE from 'three';
import { generateUniformSpherePoints } from '../../utils/geometry';
import vertexShader from '../shaders/billboard.vert.glsl?raw';
import fragmentShader from '../shaders/billboard.frag.glsl?raw';

/**
 * Configuration options for BillboardLayer
 */
export interface BillboardLayerConfig {
  // Number of billboards to generate
  numBillboards?: number;

  // Size range for billboards
  minSize?: number;
  maxSize?: number;

  // Random seed for reproducible generation
  seed?: number;

  // Texture for billboards (URL or THREE.Texture)
  texture?: string | THREE.Texture;

  // Blending modes
  sourceBlendFactor?: THREE.BlendingSrcFactor;
  destBlendFactor?: THREE.BlendingDstFactor;

  // Color range (near to far)
  nearColor?: THREE.Color | [number, number, number];
  farColor?: THREE.Color | [number, number, number];

  // HDR settings
  hdrPower?: number;
  hdrMultiplier?: number;

  // Sphere radius (default: 100 to avoid z-fighting with noise layer at radius 1)
  radius?: number;

  // Visibility
  enabled?: boolean;
}

/**
 * Default configuration values
 */
const DEFAULT_CONFIG: Required<Omit<BillboardLayerConfig, 'texture'>> & {
  texture: string;
} = {
  numBillboards: 1000,
  minSize: 0.2,
  maxSize: 0.5,
  seed: 0,
  texture: '', // Will be set to a default white circle texture
  sourceBlendFactor: THREE.OneFactor,
  destBlendFactor: THREE.OneFactor,
  nearColor: [1.0, 1.0, 1.0],
  farColor: [1.0, 1.0, 1.0],
  hdrPower: 1.0,
  hdrMultiplier: 1.0,
  radius: 100.0,
  enabled: true,
};

/**
 * BillboardLayer Class
 *
 * Renders camera-facing billboards (sprites) distributed on a sphere surface.
 * Ideal for star fields, particle clouds, and distant objects.
 */
export class BillboardLayer {
  private config: Required<Omit<BillboardLayerConfig, 'texture'>> & {
    texture: string | THREE.Texture;
  };
  private material: THREE.ShaderMaterial | null = null;
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private textureObject: THREE.Texture | null = null;

  /**
   * Create a new BillboardLayer
   *
   * @param config Configuration options for the billboard layer
   */
  constructor(config: BillboardLayerConfig = {}) {
    // Merge provided config with defaults
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
      texture: config.texture || DEFAULT_CONFIG.texture,
    };
  }

  /**
   * Create a default circular billboard texture
   * This creates a simple white circle with soft edges
   */
  private createDefaultTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Failed to create 2D context for default texture');
    }

    // Create radial gradient for soft circular billboard
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.5)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    return texture;
  }

  /**
   * Load or get the texture for billboards
   */
  private async loadTexture(): Promise<THREE.Texture> {
    if (typeof this.config.texture === 'string') {
      if (this.config.texture === '') {
        // Create default texture
        return this.createDefaultTexture();
      } else {
        // Load texture from URL
        const loader = new THREE.TextureLoader();
        return await loader.loadAsync(this.config.texture);
      }
    } else {
      // Use provided texture object
      return this.config.texture;
    }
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
   * Build the billboard geometry and material
   * This creates the actual renderable object
   *
   * @returns Promise<THREE.Points> Points object ready to be added to a scene
   */
  public async build(): Promise<THREE.Points> {
    if (this.points) {
      return this.points;
    }

    // Generate uniform random points on sphere
    const positions = generateUniformSpherePoints(
      this.config.numBillboards,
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

    // Size and color attributes based on distance
    const sizes = new Float32Array(positions.length);
    const colors = new Float32Array(positions.length * 3);

    const nearColor = this.normalizeColor(this.config.nearColor);
    const farColor = this.normalizeColor(this.config.farColor);

    // Seeded random for reproducible size/color distribution
    let randomState = this.config.seed;
    const random = (): number => {
      randomState = (randomState + 0x6d2b79f5) | 0;
      let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < positions.length; i++) {
      // Random distance determines both size and color
      let dist = random();

      // Apply HDR power to distance
      dist = Math.pow(dist, this.config.hdrPower);

      // Size is inversely proportional to distance (closer = larger)
      sizes[i] =
        this.config.minSize +
        (this.config.maxSize - this.config.minSize) * (1.0 - dist);

      // Color interpolation from near to far
      const r = nearColor[0] + dist * (farColor[0] - nearColor[0]);
      const g = nearColor[1] + dist * (farColor[1] - nearColor[1]);
      const b = nearColor[2] + dist * (farColor[2] - nearColor[2]);

      // Apply HDR multiplier
      colors[i * 3] = r * this.config.hdrMultiplier;
      colors[i * 3 + 1] = g * this.config.hdrMultiplier;
      colors[i * 3 + 2] = b * this.config.hdrMultiplier;
    }

    this.geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Load texture
    this.textureObject = await this.loadTexture();

    // Create shader material
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: this.textureObject },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: this.config.sourceBlendFactor,
      blendDst: this.config.destBlendFactor,
    });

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
  public async update(config: Partial<BillboardLayerConfig>): Promise<void> {
    // Update the stored config
    Object.assign(this.config, config);

    // If significant changes (numBillboards, seed, size, color, etc.), rebuild
    if (
      config.numBillboards !== undefined ||
      config.seed !== undefined ||
      config.minSize !== undefined ||
      config.maxSize !== undefined ||
      config.nearColor !== undefined ||
      config.farColor !== undefined ||
      config.hdrPower !== undefined ||
      config.hdrMultiplier !== undefined ||
      config.radius !== undefined
    ) {
      // Need to rebuild geometry
      this.dispose();
      await this.build();
    }

    // Update texture if changed
    if (config.texture !== undefined && this.material) {
      this.textureObject = await this.loadTexture();
      this.material.uniforms.uTexture.value = this.textureObject;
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
  public getConfig(): typeof this.config {
    return { ...this.config };
  }

  /**
   * Get the Points object
   */
  public async getMesh(): Promise<THREE.Points> {
    if (!this.points) {
      await this.build();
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

    if (this.textureObject) {
      this.textureObject.dispose();
      this.textureObject = null;
    }

    this.points = null;
  }
}

export default BillboardLayer;
