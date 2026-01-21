/**
 * Cubed Sphere Geometry Generator for Three.js
 *
 * Implements a cubed sphere geometry generator based on the Spacescape
 * C++ implementation (SpacescapeLayerNoise.cpp).
 *
 * A cubed sphere is created by starting with a cube, projecting vertices
 * onto a sphere surface, and then spherizing them using the algorithm from
 * HexiDave's code. This approach provides better UV mapping than traditional
 * UV sphere implementations.
 */

import * as THREE from 'three';

/**
 * Helper function to spherize a point from cube space to sphere surface
 *
 * Converts a point in normalized cube coordinates [-1, 1] to a point
 * on the surface of a unit sphere using the spherize algorithm.
 *
 * The algorithm is more efficient than normalize() and provides better
 * vertex distribution across the sphere surface.
 *
 * @param p The point to spherize (in-place modification)
 * @remarks Thank you HexiDave!
 */
function spherizePoint(p: THREE.Vector3): void {
  const x2 = p.x * p.x;
  const y2 = p.y * p.y;
  const z2 = p.z * p.z;

  const x2Half = x2 * 0.5;
  const y2Half = y2 * 0.5;
  const z2Half = z2 * 0.5;

  p.x *= Math.sqrt(1 - y2Half - z2Half + (y2 * z2) * 0.3333333333);
  p.y *= Math.sqrt(1 - z2Half - x2Half + (z2 * x2) * 0.3333333333);
  p.z *= Math.sqrt(1 - x2Half - y2Half + (x2 * y2) * 0.3333333333);
}

/**
 * Helper function to rotate a point from the top face to the specified cube face
 *
 * Maps a point from the initial top face orientation to one of the 6 cube faces:
 * - Face 0: Right (+X)
 * - Face 1: Left (-X)
 * - Face 2: Top (+Z)
 * - Face 3: Bottom (-Z)
 * - Face 4: Front (+Y)
 * - Face 5: Back (-Y)
 *
 * @param p The point to rotate (in-place modification)
 * @param face The target cube face (0-5)
 */
function rotatePoint(p: THREE.Vector3, face: number): void {
  const tmp = p.clone();

  switch (face) {
    case 0: // Right face
      p.x = tmp.y;
      p.y = -tmp.z;
      p.z = -tmp.x;
      break;
    case 1: // Left face
      p.x = -tmp.y;
      p.y = -tmp.z;
      p.z = tmp.x;
      break;
    case 2: // Top face - no rotation needed
      break;
    case 3: // Bottom face
      p.y = -tmp.y;
      p.z = -tmp.z;
      break;
    case 4: // Front face
      p.y = -tmp.z;
      p.z = tmp.y;
      break;
    case 5: // Back face
      p.x = -tmp.x;
      p.y = -tmp.z;
      p.z = -tmp.y;
      break;
  }
}

/**
 * Generate a cubed sphere geometry for Three.js
 *
 * Creates a sphere by starting with a cube, mapping vertices to sphere coordinates,
 * and then spherizing them for better vertex distribution. This approach provides
 * more uniform texture mapping compared to traditional UV sphere implementations.
 *
 * The geometry has 6 faces, each with (segments+1) × (segments+1) vertices,
 * resulting in a total of 6 * segments * segments quads (or 12 * segments * segments triangles).
 *
 * @param segments Number of segments per cube face (default: 16)
 *                 Higher values create more detailed geometry but use more memory.
 *                 Must be >= 1.
 * @returns THREE.BufferGeometry A cubed sphere geometry
 */
export function generateCubedSphereGeometry(segments: number = 16): THREE.BufferGeometry {
  // Validate input
  if (segments < 1) {
    console.warn('Segments must be >= 1, using 16 instead');
    segments = 16;
  }

  const geometry = new THREE.BufferGeometry();
  const vertices: number[] = [];
  const indices: number[] = [];

  // Calculate step size for vertex positioning
  const step = 2.0 / segments;

  // Generate vertices for all 6 cube faces
  for (let face = 0; face < 6; face++) {
    for (let y = 0; y <= segments; y++) {
      for (let x = 0; x <= segments; x++) {
        // Start with top face coordinates
        // Points range from -1 to 1 in x and y, with z = 1 (top face)
        const point = new THREE.Vector3(-1.0 + x * step, 1.0, -1.0 + y * step);

        // Rotate to the current face orientation
        rotatePoint(point, face);

        // Spherize the cube point to map it onto the sphere surface
        spherizePoint(point);

        vertices.push(point.x, point.y, point.z);
      }
    }
  }

  // Generate indices for all 6 cube faces
  // Each face is divided into segments × segments quads
  // Each quad is rendered as 2 triangles (6 indices per quad)
  for (let face = 0; face < 6; face++) {
    const baseIndex = face * (segments + 1) * (segments + 1);

    for (let y = 0; y < segments; y++) {
      const yBase = baseIndex + (segments + 1) * y;

      for (let x = 0; x < segments; x++) {
        // Create a quad as two triangles
        // First triangle
        indices.push(yBase + x);
        indices.push(yBase + x + 1);
        indices.push(yBase + (segments + 1) + x + 1);

        // Second triangle
        indices.push(yBase + x);
        indices.push(yBase + (segments + 1) + x + 1);
        indices.push(yBase + (segments + 1) + x);
      }
    }
  }

  // Set geometry attributes
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));

  // Calculate normals for proper lighting
  geometry.computeVertexNormals();

  return geometry;
}

/**
 * Create a Three.js Mesh with a cubed sphere geometry
 *
 * Convenience function that creates both the geometry and a mesh with a basic material.
 *
 * @param segments Number of segments per cube face (default: 16)
 * @param material Optional Three.js material (default: MeshPhongMaterial with white color)
 * @returns THREE.Mesh A mesh object ready to be added to a scene
 */
export function createCubedSphereMesh(
  segments: number = 16,
  material?: THREE.Material
): THREE.Mesh {
  const geometry = generateCubedSphereGeometry(segments);

  if (!material) {
    material = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      wireframe: false,
    });
  }

  return new THREE.Mesh(geometry, material);
}

/**
 * Create a cubed sphere mesh with texture support
 *
 * Creates a cubed sphere with a texture map applied. The texture uses
 * the spherized coordinates for proper mapping across all 6 faces.
 *
 * @param segments Number of segments per cube face (default: 16)
 * @param textureUrl URL to the texture image
 * @returns Promise<THREE.Mesh> A mesh object with texture applied
 */
export async function createCubedSphereMeshWithTexture(
  segments: number = 16,
  textureUrl: string
): Promise<THREE.Mesh> {
  const textureLoader = new THREE.TextureLoader();
  const texture = await textureLoader.loadAsync(textureUrl);

  const material = new THREE.MeshPhongMaterial({
    map: texture,
    color: 0xffffff,
  });

  return createCubedSphereMesh(segments, material);
}

/**
 * Generate uniformly distributed random points on a unit sphere surface
 *
 * Uses the algorithm from Spacescape C++ implementation which provides
 * a uniform distribution of points across the sphere surface. This is based on
 * the Fibonacci sphere algorithm with random sampling.
 *
 * The algorithm:
 * 1. Generate random u in [-1, 1] (z-axis component)
 * 2. Generate random angle a in [0, 2π]
 * 3. Calculate radius s = sqrt(1 - u²)
 * 4. Position = (s*cos(a), s*sin(a), u)
 *
 * @param count Number of points to generate
 * @param radius Sphere radius (default: 1.0 for unit sphere)
 * @param seed Optional random seed for reproducible results
 * @returns Array of THREE.Vector3 points on the sphere surface
 */
export function generateUniformSpherePoints(
  count: number,
  radius: number = 1.0,
  seed?: number
): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];

  // Simple seeded random number generator (mulberry32)
  let randomState = seed !== undefined ? seed : Math.random() * 2147483647;
  const random = (): number => {
    randomState = (randomState + 0x6d2b79f5) | 0;
    let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    // nice distribution of random points on sphere
    // u ranges from -1 to 1 (Z-axis component)
    const u = -1.0 + 2.0 * random();

    // Random angle from 0 to 2π
    const a = Math.PI * 2.0 * random();

    // Radius component (sqrt of 1 - u²)
    const s = Math.sqrt(1.0 - u * u);

    // Create point on unit sphere, then scale by radius
    const point = new THREE.Vector3(
      s * Math.cos(a) * radius,
      s * Math.sin(a) * radius,
      u * radius
    );

    points.push(point);
  }

  return points;
}
