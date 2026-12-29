/**
 * Arena geometry, camera framing, lighting, and atmosphere settings.
 */
export const ARENA_CONFIG = {
  radius: 15,
  wallHeight: 2.6,
  pillarCount: 8,
  pillarRadiusOffset: 0.9,

  // Fixed semi-3D elevated camera overlooking the arena
  camera: {
    offset: { x: 0, y: 17.5, z: -22.5 },
    targetBase: { x: 0, y: 1.0, z: 0.5 },
    fov: 1.02,
    zoom: 1.5,
    followFactor: 0.79,
    maxOffsetX: 14,
    maxOffsetZ: 14,
    shakeMaxPos: 0.55,
    shakeDecay: 2.4,
  },

  atmosphere: {
    clearColor: [0.045, 0.035, 0.032, 1.0] as const,
    fogColor: [0.06, 0.042, 0.036] as const,
    fogDensity: 0.018,
  },

  colors: {
    floorMain: [0.16, 0.145, 0.135] as const,
    floorAccent: [0.28, 0.22, 0.14] as const,
    pillar: [0.19, 0.17, 0.16] as const,
    brazierGlow: [1.0, 0.45, 0.12] as const,
    lockOnRing: [0.95, 0.76, 0.34] as const,
  },
} as const;
