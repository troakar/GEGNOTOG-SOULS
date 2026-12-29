/**
 * Player, Machine Gun, and Boss stats, timings, and movement parameters.
 * Tuned for a fun, chill ("на лайте") Soulslike feel with generous dodge i-frames.
 */
export const PLAYER_CONFIG = {
  startPos: { x: 0, z: -7.5 },
  maxHp: 150,
  maxStamina: 100,
  staminaRegen: 45,
  staminaRegenDelay: 0.38,

  moveSpeed: 7.8,
  radius: 0.72,

  rollSpeed: 16.4,
  rollDuration: 0.38,
  rollIFrameStart: 0.0,
  rollIFrameEnd: 0.38,
  rollGrace: 0.06,
  rollCooldown: 0.14,
  rollStaminaCost: 16,

  attackDamage: 25,
  attackHeavyBonus: 16,
  attackRange: 3.65,
  attackWindup: 0.09,
  attackActive: 0.13,
  attackRecovery: 0.18,
  attackLungeSpeed: 6.4,
  attackStaminaCost: 16,
  attackHitstop: 0.04,

  healAmount: 70,
  healCharges: 4,
  healDuration: 0.5,
  healMoveFactor: 0.45,

  hurtInvulnDuration: 0.62,
  knockbackSpeed: 7.4,
} as const;

export const MACHINE_GUN_CONFIG = {
  fireInterval: 0.18,
  bulletSpeed: 38.0,
  damage: 7,
  spreadRad: 0.068,
  staminaCost: 7.5,
  moveSpeedFactor: 0.68,
  range: 24.0,
  magSize: 12,
  reloadDuration: 2.3,
} as const;

export const BOSS_CONFIG = {
  name: 'GOGNITOG, THE LAST OLIVIER',
  phase2Name: 'GOGNITOG, ASCENDED HEAD',
  startPos: { x: 0, z: 6.2 },

  maxHp: 420,
  phase2Threshold: 0.5,

  radius: 1.55,
  preferredRange: 6.4,
  moveSpeedPhase1: 3.1,
  moveSpeedPhase2: 4.3,
  phase2HoverHeight: 1.65,
  phaseTransitionDuration: 1.45,

  contactDamage: 12,
  contactCooldown: 1.0,

  attackCooldownPhase1: 1.18,
  attackCooldownPhase2: 0.78,
} as const;
