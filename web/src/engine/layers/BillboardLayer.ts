/**
 * BillboardLayer - Star Field Billboard Renderer
 *
 * This class renders true billboard sprites (camera-facing quads) uniformly distributed on a sphere.
 * Unlike PointLayer which renders pixel points, billboards are textured quads with physical size
 * in 3D space that always face the camera.
 *
 * Based on the Spacescape C++ implementation (SpacescapeLayerBillboards.cpp).
 * Uses instanced geometry with explicit UVs, matching the original Ogre BillboardSet behavior.
 */

import * as THREE from 'three';
import { generateUniformSpherePoints } from '../../utils/geometry';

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

const DEFAULT_CONFIG: Required<Omit<BillboardLayerConfig, 'texture'>> & { texture: string } = {
  numBillboards: 1000,
  minSize: 2.0,
  maxSize: 5.0,
  seed: 0,
  texture: '/textures/default-billboard.png',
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
 * Vertex shader for instanced billboard quads
 * Generates camera-facing quads using view matrix vectors
 */
const billboardVertexShader = `
attribute vec3 instancePosition;
attribute float instanceSize;
attribute vec3 instanceColor;

varying vec3 vColor;
varying vec2 vUv;

void main() {
  vColor = instanceColor;
  vUv = uv;

  // Get camera right and up vectors from view matrix
  vec3 cameraRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 cameraUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

  // position.xy contains quad corner offsets (-0.5 to 0.5)
  vec3 worldPosition = instancePosition
    + cameraRight * position.x * instanceSize
    + cameraUp * position.y * instanceSize;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPosition, 1.0);
}
`;

/**
 * Fragment shader for billboards - uses explicit UVs like the original
 */
const billboardFragmentShader = `
uniform sampler2D uTexture;
varying vec3 vColor;
varying vec2 vUv;

void main() {
  vec4 texColor = texture2D(uTexture, vUv);
  gl_FragColor = vec4(texColor.rgb * vColor, texColor.a);
}
`;

export class BillboardLayer {
  private config: Required<Omit<BillboardLayerConfig, 'texture'>> & { texture: string | THREE.Texture };
  private material: THREE.ShaderMaterial | null = null;
  private mesh: THREE.Mesh | null = null;
  private geometry: THREE.InstancedBufferGeometry | null = null;
  private textureObject: THREE.Texture | null = null;

  constructor(config: BillboardLayerConfig = {}) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
      texture: config.texture || DEFAULT_CONFIG.texture,
    };
  }

  private createDefaultTexture(): THREE.Texture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const center = size / 2;

    // Create a soft glow texture like the original Spacescape
    // Multiple layers for a more realistic star glow
    const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);

    // Bright core that falls off quickly, then a soft halo
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.1, 'rgba(255, 255, 255, 0.8)');
    gradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.5)');
    gradient.addColorStop(0.4, 'rgba(255, 255, 255, 0.2)');
    gradient.addColorStop(0.6, 'rgba(255, 255, 255, 0.08)');
    gradient.addColorStop(0.8, 'rgba(255, 255, 255, 0.02)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  private async loadTexture(): Promise<THREE.Texture> {
    if (typeof this.config.texture === 'string') {
      if (this.config.texture === '') {
        // Use default billboard texture
        try {
          return await new THREE.TextureLoader().loadAsync('/textures/default-billboard.png');
        } catch {
          // Fallback to generated texture if file not found
          return this.createDefaultTexture();
        }
      }
      return await new THREE.TextureLoader().loadAsync(this.config.texture);
    }
    return this.config.texture;
  }

  private normalizeColor(color: THREE.Color | [number, number, number]): [number, number, number] {
    return color instanceof THREE.Color ? color.toArray() as [number, number, number] : color;
  }

  public async build(): Promise<THREE.Mesh> {
    if (this.mesh) return this.mesh;

    const positions = generateUniformSpherePoints(
      this.config.numBillboards,
      this.config.radius,
      this.config.seed
    );

    // Create base quad geometry (1x1 centered at origin)
    const baseGeometry = new THREE.PlaneGeometry(1, 1);
    this.geometry = new THREE.InstancedBufferGeometry();
    // Clone attributes to avoid sharing references between instances
    this.geometry.index = baseGeometry.index ? baseGeometry.index.clone() : null;
    this.geometry.setAttribute('position', baseGeometry.attributes.position.clone());
    this.geometry.setAttribute('uv', baseGeometry.attributes.uv.clone());
    baseGeometry.dispose();

    // Instance attributes
    const instancePositions = new Float32Array(this.config.numBillboards * 3);
    const instanceSizes = new Float32Array(this.config.numBillboards);
    const instanceColors = new Float32Array(this.config.numBillboards * 3);

    const nearColor = this.normalizeColor(this.config.nearColor);
    const farColor = this.normalizeColor(this.config.farColor);

    // Seeded random
    let randomState = this.config.seed;
    const random = (): number => {
      randomState = (randomState + 0x6d2b79f5) | 0;
      let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < this.config.numBillboards; i++) {
      const pos = positions[i];
      instancePositions[i * 3] = pos.x;
      instancePositions[i * 3 + 1] = pos.y;
      instancePositions[i * 3 + 2] = pos.z;

      let dist = random();
      dist = Math.pow(dist, this.config.hdrPower);

      instanceSizes[i] = this.config.minSize + (this.config.maxSize - this.config.minSize) * (1.0 - dist);

      const r = nearColor[0] + dist * (farColor[0] - nearColor[0]);
      const g = nearColor[1] + dist * (farColor[1] - nearColor[1]);
      const b = nearColor[2] + dist * (farColor[2] - nearColor[2]);

      instanceColors[i * 3] = r * this.config.hdrMultiplier;
      instanceColors[i * 3 + 1] = g * this.config.hdrMultiplier;
      instanceColors[i * 3 + 2] = b * this.config.hdrMultiplier;
    }

    this.geometry.setAttribute('instancePosition', new THREE.InstancedBufferAttribute(instancePositions, 3));
    this.geometry.setAttribute('instanceSize', new THREE.InstancedBufferAttribute(instanceSizes, 1));
    this.geometry.setAttribute('instanceColor', new THREE.InstancedBufferAttribute(instanceColors, 3));

    this.textureObject = await this.loadTexture();

    this.material = new THREE.ShaderMaterial({
      uniforms: { uTexture: { value: this.textureObject } },
      vertexShader: billboardVertexShader,
      fragmentShader: billboardFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: this.config.sourceBlendFactor,
      blendDst: this.config.destBlendFactor,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = this.config.enabled;

    return this.mesh;
  }

  public async update(config: Partial<BillboardLayerConfig>): Promise<void> {
    Object.assign(this.config, config);

    const needsRebuild = config.numBillboards !== undefined ||
      config.seed !== undefined ||
      config.minSize !== undefined ||
      config.maxSize !== undefined ||
      config.nearColor !== undefined ||
      config.farColor !== undefined ||
      config.hdrPower !== undefined ||
      config.hdrMultiplier !== undefined ||
      config.radius !== undefined;

    if (needsRebuild) {
      this.dispose();
      await this.build();
    }

    if (config.texture !== undefined && this.material) {
      this.textureObject = await this.loadTexture();
      this.material.uniforms.uTexture.value = this.textureObject;
    }

    if ((config.sourceBlendFactor !== undefined || config.destBlendFactor !== undefined) && this.material) {
      this.material.blendSrc = this.config.sourceBlendFactor;
      this.material.blendDst = this.config.destBlendFactor;
      this.material.needsUpdate = true;
    }

    if (config.enabled !== undefined && this.mesh) {
      this.mesh.visible = this.config.enabled;
    }
  }

  public getConfig(): typeof this.config {
    return { ...this.config };
  }

  public async getMesh(): Promise<THREE.Mesh> {
    if (!this.mesh) await this.build();
    return this.mesh!;
  }

  public setEnabled(enabled: boolean): void {
    this.config.enabled = enabled;
    if (this.mesh) this.mesh.visible = enabled;
  }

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
    this.mesh = null;
  }
}

export default BillboardLayer;
