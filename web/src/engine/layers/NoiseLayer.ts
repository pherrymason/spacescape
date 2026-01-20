/**
 * NoiseLayer - Procedural Noise Layer Renderer
 *
 * This class renders procedural noise on a cubed sphere geometry using Perlin noise
 * and FBM (Fractal Brownian Motion) or Ridged FBM techniques. It uses Three.js
 * ShaderMaterial to render the noise in real-time with customizable parameters.
 *
 * Based on the Spacescape C++ implementation by Alex Peterson.
 * For the latest info, see http://alexcpeterson.com/spacescape
 */

import * as THREE from 'three';
import { generateCubedSphereGeometry } from '../../utils/geometry';
import { generateNoiseTextures } from '../noise/textureGenerators';
import fbmFragmentShader from '../shaders/fbm.frag.glsl?raw';
import ridgedFragmentShader from '../shaders/ridged.frag.glsl?raw';
import vertexShader from '../shaders/noise.vert.glsl?raw';

/**
 * Configuration options for NoiseLayer
 * All parameters are optional and have sensible defaults
 */
export interface NoiseLayerConfig {
  // Noise type: 'fbm' for Fractal Brownian Motion, 'ridged' for Ridged FBM
  noiseType?: 'fbm' | 'ridged';

  // Seed for procedural generation (determines the permutation table)
  seed?: number;

  // Geometry segments per cube face (higher = more detail but more geometry)
  segments?: number;

  // Number of noise octaves (iterations of the noise function)
  octaves?: number;

  // Frequency multiplier between octaves
  lacunarity?: number;

  // Amplitude multiplier between octaves (controls persistence)
  gain?: number;

  // Initial noise scale/frequency
  noiseScale?: number;

  // Inner color (RGB, 0-1 range)
  innerColor?: THREE.Color | [number, number, number];

  // Outer color (RGB, 0-1 range)
  outerColor?: THREE.Color | [number, number, number];

  // Dithering amount (reduces banding artifacts)
  ditherAmt?: number;

  // Shelf cutoff (removes noise below this threshold)
  shelfAmt?: number;

  // Power function exponent (adjusts contrast)
  powerAmt?: number;

  // HDR power exponent
  hdrPowerAmt?: number;

  // HDR multiplier for brightness
  hdrMultiplier?: number;

  // Offset for ridged noise (controls the ridge pattern)
  offset?: number;

  // Sphere radius (for scaling the geometry)
  radius?: number;
}

/**
 * Default configuration values for NoiseLayer
 */
const DEFAULT_CONFIG: Required<NoiseLayerConfig> = {
  noiseType: 'fbm',
  seed: 0,
  segments: 16,
  octaves: 4,
  lacunarity: 2.0,
  gain: 0.5,
  noiseScale: 1.0,
  innerColor: [1.0, 1.0, 1.0],
  outerColor: [0.0, 0.0, 0.0],
  ditherAmt: 0.01,
  shelfAmt: 0.0,
  powerAmt: 1.0,
  hdrPowerAmt: 1.0,
  hdrMultiplier: 1.0,
  offset: 0.7,
  radius: 50.0, // Smaller than billboards/points to layer properly
};

/**
 * NoiseLayer Class
 *
 * Renders procedural noise on a sphere using WebGL shaders.
 * Manages the creation, configuration, and rendering of noise layers.
 */
export class NoiseLayer {
  private config: Required<NoiseLayerConfig>;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private mesh: THREE.Mesh | null = null;

  private permutationTexture: THREE.DataTexture;
  private gradientTexture: THREE.DataTexture;

  /**
   * Create a new NoiseLayer
   *
   * @param config Configuration options for the noise layer
   */
  constructor(config: NoiseLayerConfig = {}) {
    // Merge provided config with defaults
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
    };

    // Normalize colors to [r, g, b] format
    const normalizedConfig = this.normalizeColors(this.config);

    // Generate the cubed sphere geometry
    this.geometry = generateCubedSphereGeometry(normalizedConfig.segments);

    // Generate noise textures from seed
    const textures = generateNoiseTextures(normalizedConfig.seed);
    this.permutationTexture = textures.permutationTexture;
    this.gradientTexture = textures.gradientTexture;

    // Create the shader material
    this.material = this.createShaderMaterial(normalizedConfig);
  }

  /**
   * Normalize color values to [r, g, b] format
   * Converts THREE.Color or array format to array format
   */
  private normalizeColors(config: Required<NoiseLayerConfig>): Required<NoiseLayerConfig> {
    const normalized = { ...config };

    // Handle innerColor
    if (config.innerColor instanceof THREE.Color) {
      const rgb = config.innerColor.toArray();
      normalized.innerColor = [rgb[0], rgb[1], rgb[2]] as any;
    }

    // Handle outerColor
    if (config.outerColor instanceof THREE.Color) {
      const rgb = config.outerColor.toArray();
      normalized.outerColor = [rgb[0], rgb[1], rgb[2]] as any;
    }

    return normalized;
  }

  /**
   * Create the THREE.ShaderMaterial with all uniforms
   */
  private createShaderMaterial(
    config: Required<NoiseLayerConfig>
  ): THREE.ShaderMaterial {
    // Select fragment shader based on noise type
    const fragmentShader =
      config.noiseType === 'ridged' ? ridgedFragmentShader : fbmFragmentShader;

    // Create uniforms object
    const uniforms = {
      permTexture: { value: this.permutationTexture },
      gradTexture: { value: this.gradientTexture },
      octaves: { value: config.octaves },
      lacunarity: { value: config.lacunarity },
      gain: { value: config.gain },
      noiseScale: { value: config.noiseScale },
      innerColor: { value: new THREE.Vector3(...(config.innerColor as [number, number, number])) },
      outerColor: { value: new THREE.Vector3(...(config.outerColor as [number, number, number])) },
      ditherAmt: { value: config.ditherAmt },
      shelfAmt: { value: config.shelfAmt },
      powerAmt: { value: config.powerAmt },
      hdrPowerAmt: { value: config.hdrPowerAmt },
      hdrMultiplier: { value: config.hdrMultiplier },
    };

    // Add offset uniform for ridged noise
    if (config.noiseType === 'ridged') {
      (uniforms as any).offset = { value: config.offset };
    }

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide, // Render both sides to ensure visibility
      transparent: true,
      depthWrite: false,
    });
  }

  /**
   * Build the mesh and return it
   * This creates the actual THREE.Mesh that can be added to a scene
   *
   * @returns THREE.Mesh ready to be added to a Three.js scene
   */
  public build(): THREE.Mesh {
    if (!this.mesh) {
      this.mesh = new THREE.Mesh(this.geometry, this.material);
      this.mesh.castShadow = false;
      this.mesh.receiveShadow = false;

      // Scale the mesh to the desired radius
      // The cubed sphere geometry is generated as a unit sphere (radius ~1)
      this.mesh.scale.setScalar(this.config.radius);
    }
    return this.mesh;
  }

  /**
   * Update configuration parameters
   *
   * Updates the shader uniforms and configuration. Partial updates are supported,
   * with unchanged values retaining their current state.
   *
   * @param config Partial configuration to update
   */
  public update(config: Partial<NoiseLayerConfig>): void {
    // Update the stored config
    this.config = {
      ...this.config,
      ...config,
    };

    const normalizedConfig = this.normalizeColors(this.config);

    // Update uniforms
    const uniforms = this.material.uniforms;

    if (config.octaves !== undefined) {
      uniforms.octaves.value = normalizedConfig.octaves;
    }

    if (config.lacunarity !== undefined) {
      uniforms.lacunarity.value = normalizedConfig.lacunarity;
    }

    if (config.gain !== undefined) {
      uniforms.gain.value = normalizedConfig.gain;
    }

    if (config.noiseScale !== undefined) {
      uniforms.noiseScale.value = normalizedConfig.noiseScale;
    }

    if (config.ditherAmt !== undefined) {
      uniforms.ditherAmt.value = normalizedConfig.ditherAmt;
    }

    if (config.shelfAmt !== undefined) {
      uniforms.shelfAmt.value = normalizedConfig.shelfAmt;
    }

    if (config.powerAmt !== undefined) {
      uniforms.powerAmt.value = normalizedConfig.powerAmt;
    }

    if (config.hdrPowerAmt !== undefined) {
      uniforms.hdrPowerAmt.value = normalizedConfig.hdrPowerAmt;
    }

    if (config.hdrMultiplier !== undefined) {
      uniforms.hdrMultiplier.value = normalizedConfig.hdrMultiplier;
    }

    if (config.innerColor !== undefined) {
      const innerColor = config.innerColor instanceof THREE.Color
        ? config.innerColor.toArray()
        : config.innerColor;
      uniforms.innerColor.value.set(...(innerColor as [number, number, number]));
    }

    if (config.outerColor !== undefined) {
      const outerColor = config.outerColor instanceof THREE.Color
        ? config.outerColor.toArray()
        : config.outerColor;
      uniforms.outerColor.value.set(...(outerColor as [number, number, number]));
    }

    // If noise type changed, we need to recreate the material
    if (config.noiseType !== undefined && config.noiseType !== this.config.noiseType) {
      this.config.noiseType = config.noiseType;
      const newMaterial = this.createShaderMaterial(this.config);
      this.material.dispose();
      this.material = newMaterial;

      if (this.mesh) {
        this.mesh.material = this.material;
      }
    }

    // Update offset if it exists (only for ridged noise)
    if (config.offset !== undefined && this.config.noiseType === 'ridged' && (uniforms as any).offset) {
      (uniforms as any).offset.value = normalizedConfig.offset;
    }

    // Update radius/scale if changed
    if (config.radius !== undefined && this.mesh) {
      this.mesh.scale.setScalar(normalizedConfig.radius);
    }
  }

  /**
   * Get the current configuration
   *
   * @returns Current configuration state
   */
  public getConfig(): Required<NoiseLayerConfig> {
    return { ...this.config };
  }

  /**
   * Get the shader material
   *
   * @returns The THREE.ShaderMaterial used by this layer
   */
  public getMaterial(): THREE.ShaderMaterial {
    return this.material;
  }

  /**
   * Get the mesh
   *
   * @returns The THREE.Mesh (creates it if it doesn't exist yet)
   */
  public getMesh(): THREE.Mesh {
    return this.build();
  }

  /**
   * Dispose of all resources
   *
   * Frees up GPU memory by disposing of textures, geometries, and materials.
   * Call this when the layer is no longer needed.
   */
  public dispose(): void {
    if (this.mesh) {
      this.mesh.geometry.dispose();
    }

    this.geometry.dispose();
    this.material.dispose();
    this.permutationTexture.dispose();
    this.gradientTexture.dispose();

    this.mesh = null;
  }
}

export default NoiseLayer;
