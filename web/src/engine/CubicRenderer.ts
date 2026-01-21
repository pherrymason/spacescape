/**
 * CubicRenderer - Renders scene to 6 cube faces for skybox export
 *
 * This class handles rendering the scene from 6 different camera angles
 * to create a complete cubemap that can be exported as images.
 */

import * as THREE from 'three';

export type ExportOrientation = 'ogre' | 'unity' | 'unreal' | 'source';

export interface CubicRenderOptions {
  size: number;
  orientation: ExportOrientation;
  onProgress?: (face: number, faceName: string) => void;
}

export interface CubeFaceData {
  name: string;
  imageData: ImageData;
  canvas: HTMLCanvasElement;
}

/**
 * CubicRenderer class
 * Renders a Three.js scene to 6 cube faces for export
 */
export class CubicRenderer {
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private renderTarget: THREE.WebGLRenderTarget;

  constructor() {
    // Create offscreen renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      alpha: false,
    });
    this.renderer.setPixelRatio(1); // Force 1:1 pixel ratio for export

    // Configure tone mapping to match viewport settings
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Create perspective camera with 90° FOV for cubic rendering
    this.camera = new THREE.PerspectiveCamera(90, 1, 0.01, 1000);
    this.camera.position.set(0, 0, 0);

    // Create render target
    this.renderTarget = new THREE.WebGLRenderTarget(512, 512, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      colorSpace: THREE.SRGBColorSpace,
    });
  }

  /**
   * Get camera rotations for each cube face based on orientation
   */
  private getCameraRotations(_orientation: ExportOrientation): Array<{
    name: string;
    rotation: THREE.Euler;
  }> {
    // Standard orientation used by most engines
    // Each face looks outward from the center
    const faces = [
      { name: 'px', rotation: new THREE.Euler(0, Math.PI / 2, 0) },        // +X (right)
      { name: 'nx', rotation: new THREE.Euler(0, -Math.PI / 2, 0) },       // -X (left)
      { name: 'py', rotation: new THREE.Euler(-Math.PI / 2, 0, 0) },       // +Y (up)
      { name: 'ny', rotation: new THREE.Euler(Math.PI / 2, 0, 0) },        // -Y (down)
      { name: 'pz', rotation: new THREE.Euler(0, 0, 0) },                  // +Z (front)
      { name: 'nz', rotation: new THREE.Euler(0, Math.PI, 0) },            // -Z (back)
    ];

    // Different engines may have different conventions
    // For now, we'll use the standard orientation
    // TODO: Add orientation-specific transformations if needed

    return faces;
  }

  /**
   * Render scene to 6 cube faces
   */
  async renderCubic(
    scene: THREE.Scene,
    options: CubicRenderOptions
  ): Promise<CubeFaceData[]> {
    const { size, orientation, onProgress } = options;

    // Update render target size
    this.renderTarget.setSize(size, size);
    this.renderer.setSize(size, size, false);

    const faces = this.getCameraRotations(orientation);
    const results: CubeFaceData[] = [];

    // Render each face
    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];

      // Set camera rotation for this face
      this.camera.rotation.copy(face.rotation);
      this.camera.updateProjectionMatrix();

      // Render to target
      this.renderer.setRenderTarget(this.renderTarget);
      this.renderer.render(scene, this.camera);
      this.renderer.setRenderTarget(null);

      // Read pixels from render target
      const buffer = new Uint8Array(size * size * 4);
      this.renderer.readRenderTargetPixels(
        this.renderTarget,
        0,
        0,
        size,
        size,
        buffer
      );

      // Flip image vertically (WebGL renders upside down)
      const flippedBuffer = new Uint8ClampedArray(size * size * 4);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const srcIdx = (y * size + x) * 4;
          const dstIdx = ((size - 1 - y) * size + x) * 4;
          flippedBuffer[dstIdx] = buffer[srcIdx];
          flippedBuffer[dstIdx + 1] = buffer[srcIdx + 1];
          flippedBuffer[dstIdx + 2] = buffer[srcIdx + 2];
          flippedBuffer[dstIdx + 3] = buffer[srcIdx + 3];
        }
      }

      // Create ImageData
      const imageData = new ImageData(flippedBuffer, size, size);

      // Create canvas with the image data
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.putImageData(imageData, 0, 0);
      }

      results.push({
        name: face.name,
        imageData,
        canvas,
      });

      // Report progress
      onProgress?.(i + 1, face.name);

      // Small delay to prevent blocking the main thread
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    return results;
  }

  /**
   * Export cube faces as PNG files
   */
  async exportAsPNG(
    scene: THREE.Scene,
    options: CubicRenderOptions,
    filenamePrefix: string = 'skybox'
  ): Promise<void> {
    const faces = await this.renderCubic(scene, options);

    // Download each face as PNG
    for (const face of faces) {
      const blob = await new Promise<Blob>((resolve) => {
        face.canvas.toBlob((blob) => {
          resolve(blob!);
        }, 'image/png');
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${filenamePrefix}_${face.name}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Small delay between downloads
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  /**
   * Dispose of resources
   */
  dispose(): void {
    this.renderTarget.dispose();
    this.renderer.dispose();
  }
}

export default CubicRenderer;
