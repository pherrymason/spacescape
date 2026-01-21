/**
 * Layer - Base Interface for All Spacescape Layers
 *
 * This interface defines the common contract that all layer types must implement.
 * All layers (Noise, Billboard, Point) follow this pattern for consistency.
 */

import * as THREE from 'three';

/**
 * Layer types supported by Spacescape
 */
export type LayerType = 'noise' | 'billboard' | 'point';

/**
 * Base configuration for all layers
 */
export interface LayerConfig {
  /** Layer name (for UI display) */
  name: string;

  /** Whether the layer is visible */
  enabled: boolean;

  /** Random seed for procedural generation */
  seed: number;

  /** Layer-specific configuration (varies by type) */
  [key: string]: any;
}

/**
 * Layer Interface
 *
 * All layer implementations must implement this interface.
 * This ensures consistent behavior across different layer types.
 */
export interface ILayer {
  /**
   * Build and return the THREE.Mesh for this layer
   * This creates the actual renderable object
   */
  build(): THREE.Mesh | THREE.Object3D;

  /**
   * Update layer configuration
   * Partial updates are supported
   */
  update(config: Partial<LayerConfig>): void;

  /**
   * Dispose of all resources
   * Must free GPU memory (textures, geometries, materials)
   */
  dispose(): void;

  /**
   * Get the current configuration
   */
  getConfig(): LayerConfig;

  /**
   * Get the renderable mesh/object
   */
  getMesh(): THREE.Mesh | THREE.Object3D;

  /**
   * Set layer visibility
   */
  setEnabled(enabled: boolean): void;
}

/**
 * Abstract base class for layers
 * Provides common functionality shared by all layer types
 */
export abstract class Layer implements ILayer {
  protected mesh: THREE.Mesh | THREE.Object3D | null = null;
  protected config: LayerConfig;

  constructor(config: Partial<LayerConfig> = {}) {
    this.config = {
      name: config.name || 'Untitled Layer',
      enabled: config.enabled !== undefined ? config.enabled : true,
      seed: config.seed !== undefined ? config.seed : 0,
      ...config,
    };
  }

  abstract build(): THREE.Mesh | THREE.Object3D;
  abstract update(config: Partial<LayerConfig>): void;
  abstract dispose(): void;

  public getConfig(): LayerConfig {
    return { ...this.config };
  }

  public getMesh(): THREE.Mesh | THREE.Object3D {
    if (!this.mesh) {
      this.mesh = this.build();
    }
    return this.mesh;
  }

  public setEnabled(enabled: boolean): void {
    this.config.enabled = enabled;
    if (this.mesh) {
      this.mesh.visible = enabled;
    }
  }
}

export default Layer;
