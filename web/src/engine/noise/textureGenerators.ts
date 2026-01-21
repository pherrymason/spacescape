import * as THREE from 'three';

/**
 * Gradient vectors for improved Perlin noise (Ken Perlin's 3D gradients)
 * These are the 16 gradient vectors used in Perlin's improved noise algorithm
 */
const GRAD3: Array<[number, number, number]> = [
  [1, 1, 0],
  [-1, 1, 0],
  [1, -1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [-1, 0, 1],
  [1, 0, -1],
  [-1, 0, -1],
  [0, 1, 1],
  [0, -1, 1],
  [0, 1, -1],
  [0, -1, -1],
  [1, 1, 0],
  [0, -1, 1],
  [-1, 1, 0],
  [0, -1, -1],
];

/**
 * Initialize a permutation table with the given seed
 * Uses Fisher-Yates shuffle algorithm for randomization
 *
 * IMPORTANT: Returns 512 elements (256 original + 256 duplicated) to allow
 * indices up to 510 when computing A+Y or B+Y in texture generation.
 * This matches the original C++ implementation.
 *
 * @param seed - Random seed for reproducible results
 * @returns Array of 512 permutation values (256 values duplicated)
 */
export function initPermutationTable(seed: number): number[] {
  // Initialize permutation array with values 0-255
  const permutations: number[] = [];
  for (let i = 0; i < 256; i++) {
    permutations[i] = i;
  }

  // Seed the random number generator
  // Using a simple seeded RNG for reproducibility
  let rng = seed;
  const seededRandom = (): number => {
    rng = (rng * 9301 + 49297) % 233280;
    return rng / 233280;
  };

  // Fisher-Yates shuffle
  for (let i = 0; i < 256; i++) {
    const swapIndex = Math.floor(seededRandom() * 256);
    const temp = permutations[i];
    permutations[i] = permutations[swapIndex];
    permutations[swapIndex] = temp;
  }

  // Duplicate the permutation table to allow indices up to 510
  // This is required for computing A+Y and B+Y where A,B,Y can each be 0-255
  for (let i = 0; i < 256; i++) {
    permutations[i + 256] = permutations[i];
  }

  return permutations;
}

/**
 * Create a 256x256 RGBA permutation texture for Perlin noise
 * This texture stores pre-computed permutation lookups for efficient shader computation
 *
 * The texture stores 4 permutation values per pixel:
 * - R: perm[A]     (where A = perm[X])
 * - G: perm[A+1]
 * - B: perm[B]     (where B = perm[X+1])
 * - A: perm[B+1]
 *
 * This allows the shader to compute 2D permutation lookups with the Z component added in the shader
 *
 * @param permutations - Array of 256 permutation values
 * @returns THREE.DataTexture containing the permutation lookup table
 */
export function createPermutationTexture(permutations: number[]): THREE.DataTexture {
  const width = 256;
  const height = 256;
  const data = new Uint8Array(width * height * 4);

  // Fill the texture with permutation lookups
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;

      // A = permutations[X]
      const a = permutations[x];

      // Store the four permutation values needed for 2D lookups
      // The shader will add Z component during computation
      data[offset + 0] = permutations[a + y]; // AA = perm[A + Y] (will add Z in shader)
      data[offset + 1] = permutations[a + y + 1]; // AB = perm[A + 1 + Y]
      data[offset + 2] = permutations[permutations[x + 1] + y]; // BA = perm[B + Y] (will add Z in shader)
      data[offset + 3] = permutations[permutations[x + 1] + y + 1]; // BB = perm[B + 1 + Y]
    }
  }

  // Create the texture
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;

  return texture;
}

/**
 * Create a 256x1 RGBA gradient texture for Perlin noise
 * This texture stores normalized gradient vectors that correspond to permutation indices
 *
 * Each pixel contains an RGBA gradient vector, normalized and encoded as:
 * - Value is scaled from [-1, 1] to [0, 1]
 * - Stored as 8-bit unsigned integer (0-255)
 * - Alpha channel is set to 255 (unused but required for RGBA format)
 *
 * The gradient index is determined by: mPermutations[i] & 15 (lower 4 bits)
 * which selects from 16 possible gradients
 *
 * Note: Uses RGBA format instead of RGB for compatibility with Three.js r137+
 * where RGBFormat was removed.
 *
 * @param permutations - Array of 256 permutation values
 * @returns THREE.DataTexture containing the gradient lookup table
 */
export function createGradientTexture(permutations: number[]): THREE.DataTexture {
  const width = 256;
  const height = 1;
  const data = new Uint8Array(width * height * 4); // RGBA = 4 channels

  // Fill the texture with gradient vectors
  for (let i = 0; i < 256; i++) {
    const offset = i * 4; // 4 bytes per pixel (RGBA)
    const gradientIndex = permutations[i] & 15; // Use lower 4 bits to index gradient
    const gradient = GRAD3[gradientIndex];

    // Normalize the gradient vector
    const length = Math.sqrt(
      gradient[0] * gradient[0] +
      gradient[1] * gradient[1] +
      gradient[2] * gradient[2]
    );

    const normalized = [
      gradient[0] / length,
      gradient[1] / length,
      gradient[2] / length,
    ];

    // Scale from [-1, 1] to [0, 1] for 8-bit storage
    // value * 0.5 + 0.5 maps [-1, 1] to [0, 1]
    data[offset + 0] = Math.floor((normalized[0] * 0.5 + 0.5) * 255);
    data[offset + 1] = Math.floor((normalized[1] * 0.5 + 0.5) * 255);
    data[offset + 2] = Math.floor((normalized[2] * 0.5 + 0.5) * 255);
    data[offset + 3] = 255; // Alpha channel (unused)
  }

  // Create the texture with RGBA format (RGB format was removed in Three.js r137)
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;

  return texture;
}

/**
 * Complete utility function to generate both permutation and gradient textures
 * This is a convenience function that combines the initialization and texture creation
 *
 * @param seed - Random seed for reproducible results
 * @returns Object containing both permutation and gradient textures
 */
export function generateNoiseTextures(seed: number = 0): {
  permutationTexture: THREE.DataTexture;
  gradientTexture: THREE.DataTexture;
} {
  const permutations = initPermutationTable(seed);
  const permutationTexture = createPermutationTexture(permutations);
  const gradientTexture = createGradientTexture(permutations);

  return {
    permutationTexture,
    gradientTexture,
  };
}
