/**
 * Tuning parameters for all four Boss attack patterns (Phase 1 & Phase 2).
 * `shockwave` is now a directional crescent wave (серповидная волна) that
 * can be cleanly sidestepped OR rolled through with i-frames.
 */
export const ATTACKS_CONFIG = {
  tangerineThrow: {
    telegraphPhase1: 0.85,
    telegraphPhase2: 0.7,
    recoveryPhase1: 0.65,
    recoveryPhase2: 0.5,
    countPhase1: 3,
    countPhase2: 5,
    spreadRadPhase1: 0.3,
    spreadRadPhase2: 0.24,
    speedPhase1: 9.0,
    speedPhase2: 11.0,
    damage: 6,
    radius: 0.58,
    lifetime: 3.0,
  },

  shockwave: {
    telegraphPhase1: 0.95,
    telegraphPhase2: 0.8,
    recoveryPhase1: 0.7,
    recoveryPhase2: 0.55,
    speedPhase1: 9.0,
    speedPhase2: 11.0,
    width: 3.6,
    thickness: 1.1,
    maxDistance: 18.0,
    damage: 9,
  },

  mayoProjectiles: {
    telegraphPhase1: 0.85,
    telegraphPhase2: 0.7,
    recoveryPhase1: 0.68,
    recoveryPhase2: 0.52,
    countPhase1: 3,
    countPhase2: 4,
    travelTimePhase1: 1.0,
    travelTimePhase2: 0.86,
    arcHeight: 5.8,
    impactRadius: 1.5,
    impactDamage: 7,
    puddleRadius: 1.85,
    puddleDuration: 3.5,
    puddleDps: 4,
  },

  energyBeam: {
    telegraphTrackDuration: 0.6,
    telegraphLockDuration: 0.65,
    activeDurationPhase1: 0.95,
    activeDurationPhase2: 1.15,
    recoveryPhase1: 0.85,
    recoveryPhase2: 0.65,
    length: 25.0,
    width: 1.35,
    sweepAnglePhase1: 0,
    sweepAnglePhase2: 0.62,
    tickInterval: 0.34,
    tickDamage: 5,
  },
} as const;

export type BossAttackKind =
  | 'tangerineThrow'
  | 'shockwave'
  | 'mayoProjectiles'
  | 'energyBeam';
