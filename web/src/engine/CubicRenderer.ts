/**
 * CubicRenderer - Renders scene to 6 cube faces for skybox export
 *
 * This class handles rendering the scene from 6 different camera angles
 * to create a complete cubemap that can be exported as images.
 */

import * as THREE from 'three';
import JSZip from 'jszip';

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
    // Images are flipped horizontally in renderCubic for inside-out viewing
    const faces = [
      { name: 'px', rotation: new THREE.Euler(0, Math.PI / 2, 0) },   // +X (right)
      { name: 'nx', rotation: new THREE.Euler(0, -Math.PI / 2, 0) },  // -X (left)
      { name: 'py', rotation: new THREE.Euler(-Math.PI / 2, 0, 0) },  // +Y (up)
      { name: 'ny', rotation: new THREE.Euler(Math.PI / 2, 0, 0) },   // -Y (down)
      { name: 'pz', rotation: new THREE.Euler(0, 0, 0) },             // +Z (front)
      { name: 'nz', rotation: new THREE.Euler(0, Math.PI, 0) },       // -Z (back)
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

      // Flip image based on face type
      // - Lateral faces (px, nx, pz, nz): flip vertically and horizontally
      // - Top/bottom faces (py, ny): flip only horizontally (180° rotation effect)
      const flippedBuffer = new Uint8ClampedArray(size * size * 4);
      const isTopBottom = face.name === 'py' || face.name === 'ny';

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const srcIdx = (y * size + x) * 4;
          let dstX: number, dstY: number;

          if (isTopBottom) {
            // For top/bottom: flip only horizontally
            dstX = size - 1 - x;
            dstY = y;
          } else {
            // For lateral faces: flip vertically and horizontally
            dstX = size - 1 - x;
            dstY = size - 1 - y;
          }

          const dstIdx = (dstY * size + dstX) * 4;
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
   * Export cube faces as PNG files in a ZIP archive
   */
  async exportAsZip(
    scene: THREE.Scene,
    options: CubicRenderOptions,
    filenamePrefix: string = 'skybox'
  ): Promise<void> {
    const faces = await this.renderCubic(scene, options);

    // Create a ZIP file
    const zip = new JSZip();

    // Add each face to the ZIP
    for (const face of faces) {
      const blob = await new Promise<Blob>((resolve) => {
        face.canvas.toBlob((blob) => {
          resolve(blob!);
        }, 'image/png');
      });

      // Add the blob to the ZIP with the filename
      zip.file(`${filenamePrefix}_${face.name}.png`, blob);
    }

    // Generate the ZIP file
    const zipBlob = await zip.generateAsync({ type: 'blob' });

    // Download the ZIP file
    const url = URL.createObjectURL(zipBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenamePrefix}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Export cube faces as a single cross-layout PNG
   * Layout (4x3 grid):
   *        [py]
   *   [nx] [pz] [px] [nz]
   *        [ny]
   */
  async exportAsCross(
    scene: THREE.Scene,
    options: CubicRenderOptions,
    filenamePrefix: string = 'skybox'
  ): Promise<void> {
    const faces = await this.renderCubic(scene, options);
    const faceSize = options.size;

    // Create a canvas for the cross layout (4 faces wide, 3 faces tall)
    const crossCanvas = document.createElement('canvas');
    crossCanvas.width = faceSize * 4;
    crossCanvas.height = faceSize * 3;
    const ctx = crossCanvas.getContext('2d');

    if (!ctx) {
      throw new Error('Failed to get 2D context for cross layout canvas');
    }

    // Map face names to their positions in the cross layout
    // Cross layout positions (x, y) in face units:
    // Note: py and ny are swapped for correct cubemap orientation
    const layout: Record<string, { x: number; y: number }> = {
      ny: { x: 1, y: 0 }, // top (was py)
      nx: { x: 0, y: 1 }, // left
      pz: { x: 1, y: 1 }, // front (center)
      px: { x: 2, y: 1 }, // right
      nz: { x: 3, y: 1 }, // back
      py: { x: 1, y: 2 }, // bottom (was ny)
    };

    // Draw each face onto the cross canvas
    for (const face of faces) {
      const pos = layout[face.name];
      if (pos) {
        const isTopBottom = face.name === 'py' || face.name === 'ny';

        if (isTopBottom) {
          // Top/bottom: rotate 180° then flip horizontally
          ctx.save();
          ctx.translate(pos.x * faceSize + faceSize / 2, pos.y * faceSize + faceSize / 2);
          ctx.rotate(Math.PI); // 180° rotation
          ctx.scale(-1, 1);    // flip horizontal
          ctx.drawImage(face.canvas, -faceSize / 2, -faceSize / 2, faceSize, faceSize);
          ctx.restore();
          continue;
        }

        ctx.drawImage(
          face.canvas,
          pos.x * faceSize,
          pos.y * faceSize,
          faceSize,
          faceSize
        );
      }
    }

    // Convert to blob and download
    const blob = await new Promise<Blob>((resolve) => {
      crossCanvas.toBlob((blob) => {
        resolve(blob!);
      }, 'image/png');
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenamePrefix}_cross.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
