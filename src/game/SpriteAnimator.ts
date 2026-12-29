import {
  Color3,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from '@babylonjs/core';

export type SpriteAnimState = 'idle' | 'move' | 'attack' | 'damage' | 'rage' | 'death';
export type WeirdPropStyle = 'none' | 'twitch' | 'nod' | 'spinHop' | 'stretch' | 'glitch' | 'peck';

export interface SpriteAnimProfile {
  /** Stepped visual framerate (8-12 FPS for stop-motion cutout feel). */
  fps: number;
  /** Sudden horizontal/vertical offset jitter in world units. */
  jitterX: number;
  jitterY: number;
  /** Probability [0..1] of jitter firing on a given stepped frame. */
  jitterChance: number;
  /** Random rotation jitter amplitude in degrees (typically 1-4). */
  rotJitterDeg: number;
  /** Subtle cyclic breathing scale amplitude. */
  breathAmp: number;
  breathSpeed: number;
  /** Rhythmic bounce height during movement. */
  hopAmp: number;
  hopSpeed: number;
  /** Alternating squash & stretch amplitude synchronized with movement hops. */
  moveSquash: number;
  /** Max forward tilt angle (degrees) in the movement direction. */
  tiltMaxDeg: number;
  /** Sharp pre-attack compression [sx, sy]. */
  attackWindupSquash: [number, number];
  /** Explosive strike stretch [sx, sy]. */
  attackStrikeStretch: [number, number];
  /** Backward recoil offset & tilt when damaged. */
  damageKickBack: number;
  /** Short intense vibration amplitude on hit/impact. */
  damageShake: number;
  /** Rage vibration & scale pulsation intensity. */
  rageIntensity: number;
  /** Smooth continuous levitation (e.g. Gognitog floating head). */
  levitateAmp?: number;
  levitateSpeed?: number;
  /** Chaotic head/face deformation amplitude & per-tick chance. */
  faceDeformAmp?: number;
  faceDeformChance?: number;
  /** Digital glitch snap chance & horizontal amplitude (1C mascot, cursed TV). */
  glitchChance?: number;
  glitchAmp?: number;
  /** Periodic autonomous unexplained movements for ambient props. */
  weirdIntervalMin?: number;
  weirdIntervalMax?: number;
  weirdStyle?: WeirdPropStyle;
  /** Afterimage burst settings (capped for mobile perf). */
  afterimageInterval?: number;
  afterimageLifetime?: number;
  afterimageMax?: number;
}

export interface SpriteAnimOutput {
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  rotationZ: number;
  headOffsetX: number;
  headOffsetY: number;
  headScaleX: number;
  headScaleY: number;
  headRotZ: number;
  flashMix: number;
  glitchFlip: boolean;
  shouldEmitAfterimage: boolean;
}

export interface AfterimageUvRect {
  uScale: number;
  vScale: number;
  uOffset: number;
  vOffset: number;
}

const DEG_TO_RAD = Math.PI / 180;
const MAX_GLOBAL_AFTERIMAGES = 10;
let globalActiveAfterimages = 0;

/**
 * Fast, allocation-free deterministic noise in [-1, 1] keyed by (seed, step, channel).
 */
export function discreteNoise(seed: number, step: number, channel: number): number {
  let h = (Math.imul(seed | 0, 374761393) + Math.imul(step | 0, 668265263) + Math.imul(channel | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  h = h ^ (h >>> 16);
  return ((h >>> 0) / 2147483647.5) - 1;
}

/**
 * Universal procedural animator for static PNG cutouts & billboard puppets.
 * Modifies only transforms (offset, scale, rotation) — never creates textures
 * and never alters gameplay hitboxes or physics coordinates.
 */
export class SpriteAnimator {
  private profile: SpriteAnimProfile;
  private readonly seed: number;
  private state: SpriteAnimState = 'idle';

  private rawTime = 0;
  private stepTime = 0;
  private lastStep = -1;

  private windupTimer = 0;
  private windupDuration = 0.25;
  private attackTimer = 0;
  private attackDuration = 0.28;
  private attackDirX = 1;

  private damageTimer = 0;
  private damageDuration = 0.26;
  private damageDirX = -1;

  private impactTimer = 0;
  private impactDuration = 0.16;
  private impactIntensity = 0;

  private squashTimer = 0;
  private squashDuration = 0.16;
  private squashX = 1;
  private squashY = 1;

  private deathTimer = 0;
  private deathFallDir = 1;

  private afterimageWindow = 0;
  private afterimageAccum = 0;

  private weirdCooldown = 0;
  private weirdTimer = 0;
  private weirdDuration = 0.45;
  private weirdActiveStyle: WeirdPropStyle = 'none';

  // Cached stepped outputs so frames between ticks stay crisp (8-12 FPS look)
  private cachedJitX = 0;
  private cachedJitY = 0;
  private cachedRotJit = 0;
  private cachedHeadOx = 0;
  private cachedHeadOy = 0;
  private cachedHeadSx = 1;
  private cachedHeadSy = 1;
  private cachedHeadRot = 0;
  private cachedGlitchFlash = 0;
  private cachedGlitchFlip = false;
  private cachedGlitchSx = 1;
  private cachedGlitchSy = 1;
  private cachedGlitchOx = 0;

  private readonly out: SpriteAnimOutput = {
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
    rotationZ: 0,
    headOffsetX: 0,
    headOffsetY: 0,
    headScaleX: 1,
    headScaleY: 1,
    headRotZ: 0,
    flashMix: 0,
    glitchFlip: false,
    shouldEmitAfterimage: false,
  };

  constructor(profile: SpriteAnimProfile, seed?: number) {
    this.profile = profile;
    this.seed = seed ?? ((Math.random() * 0x7fffffff) | 0);
    this.rawTime = ((this.seed & 1023) / 1023) * 6.28318;
    this.stepTime = this.rawTime;
    this.scheduleNextWeird();
  }

  setProfile(profile: SpriteAnimProfile): void {
    this.profile = profile;
    this.lastStep = -1;
    this.scheduleNextWeird();
  }

  getProfile(): SpriteAnimProfile {
    return this.profile;
  }

  setState(state: SpriteAnimState): void {
    if (this.state === 'death' && state !== 'death') return;
    this.state = state;
  }

  getState(): SpriteAnimState {
    return this.state;
  }

  reset(): void {
    this.state = 'idle';
    this.windupTimer = 0;
    this.attackTimer = 0;
    this.damageTimer = 0;
    this.impactTimer = 0;
    this.squashTimer = 0;
    this.deathTimer = 0;
    this.afterimageWindow = 0;
    this.afterimageAccum = 0;
    this.weirdTimer = 0;
    this.cachedJitX = 0;
    this.cachedJitY = 0;
    this.cachedRotJit = 0;
    this.cachedHeadOx = 0;
    this.cachedHeadOy = 0;
    this.cachedHeadSx = 1;
    this.cachedHeadSy = 1;
    this.cachedHeadRot = 0;
    this.cachedGlitchFlash = 0;
    this.cachedGlitchFlip = false;
    this.cachedGlitchSx = 1;
    this.cachedGlitchSy = 1;
    this.cachedGlitchOx = 0;
    this.lastStep = -1;
    this.scheduleNextWeird();
  }

  triggerWindup(duration = 0.25): void {
    if (this.state === 'death') return;
    this.windupDuration = Math.max(0.05, duration);
    this.windupTimer = this.windupDuration;
    this.state = 'attack';
  }

  triggerAttack(dirX = 1, duration = 0.28): void {
    if (this.state === 'death') return;
    this.windupTimer = 0;
    this.attackDirX = dirX >= 0 ? 1 : -1;
    this.attackDuration = Math.max(0.06, duration);
    this.attackTimer = this.attackDuration;
    this.state = 'attack';
    if ((this.profile.afterimageMax ?? 0) > 0) {
      this.enableAfterimages(Math.min(0.4, duration));
    }
  }

  triggerDamage(knockDirX = -1, duration = 0.26): void {
    if (this.state === 'death') return;
    this.damageDirX = knockDirX >= 0 ? 1 : -1;
    this.damageDuration = Math.max(0.08, duration);
    this.damageTimer = this.damageDuration;
    this.triggerImpactShake(this.profile.damageShake, Math.min(0.24, duration));
  }

  triggerImpactShake(intensity: number, duration = 0.16): void {
    this.impactIntensity = Math.max(this.impactIntensity, intensity);
    this.impactDuration = Math.max(0.04, duration);
    this.impactTimer = Math.max(this.impactTimer, this.impactDuration);
  }

  triggerSquash(sx: number, sy: number, duration = 0.16): void {
    this.squashX = sx;
    this.squashY = sy;
    this.squashDuration = Math.max(0.04, duration);
    this.squashTimer = this.squashDuration;
  }

  triggerDeath(fallDir = 1): void {
    if (this.state === 'death') return;
    this.state = 'death';
    this.deathTimer = 0;
    this.deathFallDir = fallDir >= 0 ? 1 : -1;
    this.afterimageWindow = 0;
    this.windupTimer = 0;
    this.attackTimer = 0;
    this.damageTimer = 0;
    this.impactTimer = 0;
  }

  enableAfterimages(duration: number): void {
    this.afterimageWindow = Math.max(this.afterimageWindow, duration);
  }

  private scheduleNextWeird(): void {
    const p = this.profile;
    if (!p.weirdStyle || p.weirdStyle === 'none') {
      this.weirdCooldown = Infinity;
      return;
    }
    const min = p.weirdIntervalMin ?? 4;
    const max = p.weirdIntervalMax ?? 11;
    const r = (discreteNoise(this.seed, this.lastStep + 19, 91) + 1) * 0.5;
    this.weirdCooldown = min + (max - min) * r;
  }

  update(dt: number, moveSpeedRatio: number, lateralVel: number, isRaging = false): SpriteAnimOutput {
    const p = this.profile;
    const out = this.out;
    out.shouldEmitAfterimage = false;
    out.glitchFlip = false;
    out.flashMix = 0;
    out.headOffsetX = 0;
    out.headOffsetY = 0;
    out.headScaleX = 1;
    out.headScaleY = 1;
    out.headRotZ = 0;

    // Death: abruptly halt locomotion and fall cleanly ON TOP of the arena floor (no clipping below y=0)
    if (this.state === 'death') {
      this.deathTimer += dt;
      const fallT = Math.min(1, this.deathTimer / 0.26);
      const ease = fallT * fallT;
      const bounce =
        fallT >= 1 ? Math.sin(Math.min(1, (this.deathTimer - 0.26) / 0.22) * Math.PI) * 0.22 : 0;
      const thud = fallT >= 1 ? Math.max(0, 1 - (this.deathTimer - 0.26) / 0.16) : 0;
      out.offsetX = this.deathFallDir * ease * 0.45;
      out.offsetY = ease * 1.15 + bounce;
      out.rotationZ = this.deathFallDir * ease * 1.43; // ~82 deg sideways on top of floor
      out.scaleX = 1 + thud * 0.14;
      out.scaleY = 1 - thud * 0.12;
      out.flashMix = this.deathTimer < 0.09 ? 0.65 : 0;
      return out;
    }

    this.rawTime += dt;
    this.stepTime += dt;

    const fps = p.fps > 0 ? p.fps : 10;
    const step = Math.floor(this.stepTime * fps);
    const qT = step / fps;
    const isNewStep = step !== this.lastStep;
    this.lastStep = step;

    // Decay action timers smoothly
    if (this.windupTimer > 0) this.windupTimer = Math.max(0, this.windupTimer - dt);
    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);
    if (this.damageTimer > 0) this.damageTimer = Math.max(0, this.damageTimer - dt);
    if (this.impactTimer > 0) {
      this.impactTimer = Math.max(0, this.impactTimer - dt);
      if (this.impactTimer <= 0) this.impactIntensity = 0;
    }
    if (this.squashTimer > 0) this.squashTimer = Math.max(0, this.squashTimer - dt);

    // Afterimage emission window
    if (this.afterimageWindow > 0 && (p.afterimageMax ?? 0) > 0) {
      this.afterimageWindow = Math.max(0, this.afterimageWindow - dt);
      this.afterimageAccum -= dt;
      if (this.afterimageAccum <= 0) {
        this.afterimageAccum = p.afterimageInterval ?? 0.07;
        out.shouldEmitAfterimage = true;
      }
    }

    // Periodic autonomous weird movements (ambient props)
    if (p.weirdStyle && p.weirdStyle !== 'none') {
      if (this.weirdTimer > 0) {
        this.weirdTimer = Math.max(0, this.weirdTimer - dt);
      } else {
        this.weirdCooldown -= dt;
        if (this.weirdCooldown <= 0) {
          this.weirdActiveStyle = p.weirdStyle;
          this.weirdDuration = p.weirdStyle === 'peck' ? 0.55 : p.weirdStyle === 'glitch' ? 0.24 : 0.48;
          this.weirdTimer = this.weirdDuration;
          this.scheduleNextWeird();
        }
      }
    }

    const raging = isRaging || this.state === 'rage';
    const moving = moveSpeedRatio > 0.08 && this.windupTimer <= 0 && this.attackTimer <= 0;
    const rageMult = raging ? (1 + p.rageIntensity * 0.75) : 1;

    // Update stepped discrete jitter / face deform / glitch values once per stepped tick
    if (isNewStep) {
      const jitRoll = (discreteNoise(this.seed, step, 1) + 1) * 0.5;
      const effChance = Math.min(1, p.jitterChance * (raging ? 1.85 : moving ? 1.2 : 1));
      if (jitRoll < effChance) {
        this.cachedJitX = discreteNoise(this.seed, step, 2) * p.jitterX * rageMult;
        this.cachedJitY = discreteNoise(this.seed, step, 3) * p.jitterY * rageMult;
        this.cachedRotJit = discreteNoise(this.seed, step, 4) * p.rotJitterDeg * DEG_TO_RAD * rageMult;
      } else {
        this.cachedJitX = 0;
        this.cachedJitY = 0;
        this.cachedRotJit = 0;
      }

      // Chaotic head / face deformation (Gognitog & creepy portraits)
      const faceAmp = p.faceDeformAmp ?? 0;
      if (faceAmp > 0) {
        const fRoll = (discreteNoise(this.seed, step, 11) + 1) * 0.5;
        const fChance = Math.min(1, (p.faceDeformChance ?? 0.22) * (raging ? 1.6 : 1));
        if (fRoll < fChance) {
          this.cachedHeadOx = discreteNoise(this.seed, step, 12) * faceAmp * 0.65;
          this.cachedHeadOy = discreteNoise(this.seed, step, 13) * faceAmp * 0.55;
          this.cachedHeadSx = 1 + discreteNoise(this.seed, step, 14) * faceAmp;
          this.cachedHeadSy = 1 + discreteNoise(this.seed, step, 15) * faceAmp;
          this.cachedHeadRot = discreteNoise(this.seed, step, 16) * faceAmp * 0.65;
        } else {
          this.cachedHeadOx = 0;
          this.cachedHeadOy = 0;
          this.cachedHeadSx = 1;
          this.cachedHeadSy = 1;
          this.cachedHeadRot = 0;
        }
      } else {
        this.cachedHeadOx = 0;
        this.cachedHeadOy = 0;
        this.cachedHeadSx = 1;
        this.cachedHeadSy = 1;
        this.cachedHeadRot = 0;
      }

      // Rare digital glitch snap (1C mascot, cursed TV)
      const gChance = p.glitchChance ?? 0;
      if (gChance > 0) {
        const gRoll = (discreteNoise(this.seed, step, 21) + 1) * 0.5;
        if (gRoll < gChance * (raging ? 1.5 : 1)) {
          const gAmp = p.glitchAmp ?? 0.28;
          this.cachedGlitchOx = discreteNoise(this.seed, step, 22) * gAmp;
          this.cachedGlitchSx = 1 + discreteNoise(this.seed, step, 23) * 0.28;
          this.cachedGlitchSy = 1 - discreteNoise(this.seed, step, 23) * 0.24;
          this.cachedGlitchFlash = 0.45;
          this.cachedGlitchFlip = discreteNoise(this.seed, step, 24) > 0.65;
        } else {
          this.cachedGlitchOx = 0;
          this.cachedGlitchSx = 1;
          this.cachedGlitchSy = 1;
          this.cachedGlitchFlash = 0;
          this.cachedGlitchFlip = false;
        }
      } else {
        this.cachedGlitchOx = 0;
        this.cachedGlitchSx = 1;
        this.cachedGlitchSy = 1;
        this.cachedGlitchFlash = 0;
        this.cachedGlitchFlip = false;
      }
    }

    let ox = this.cachedJitX + this.cachedGlitchOx;
    let oy = this.cachedJitY;
    let sx = this.cachedGlitchSx;
    let sy = this.cachedGlitchSy;
    let rot = this.cachedRotJit;

    // 1. Subtle breathing (stepped)
    const breath = Math.sin(qT * p.breathSpeed) * p.breathAmp;
    sy *= 1 + breath;
    sx *= 1 - breath * 0.45;

    // 2. Smooth levitation (continuous rawTime — e.g. Gognitog)
    if (p.levitateAmp) {
      oy += Math.sin(this.rawTime * (p.levitateSpeed ?? 3.4)) * p.levitateAmp;
      rot += Math.sin(this.rawTime * 2.1) * 0.06;
    }

    // 3. Movement state: rhythmic stepped hop + forward tilt + alternating squash/stretch
    if (moving) {
      const sp = Math.min(1.45, moveSpeedRatio);
      const phase = qT * p.hopSpeed;
      oy += Math.abs(Math.sin(phase)) * p.hopAmp * sp;
      const bounceSq = Math.cos(phase * 2) * p.moveSquash * sp;
      sx *= 1 + bounceSq;
      sy *= 1 - bounceSq;
      const maxTiltRad = p.tiltMaxDeg * DEG_TO_RAD;
      rot += Math.max(-maxTiltRad, Math.min(maxTiltRad, -lateralVel * 0.028));
    }

    // 4. Attack state: sharp windup crouch -> explosive strike stretch + brief vibration
    if (this.windupTimer > 0) {
      const wt = 1 - this.windupTimer / this.windupDuration;
      sx *= 1 + (p.attackWindupSquash[0] - 1) * (0.4 + 0.6 * wt);
      sy *= 1 + (p.attackWindupSquash[1] - 1) * (0.4 + 0.6 * wt);
      rot += this.attackDirX * 0.07 * wt;
      if (wt > 0.55) {
        ox += discreteNoise(this.seed, step, 31) * 0.06;
      }
    } else if (this.attackTimer > 0) {
      const at = this.attackTimer / this.attackDuration;
      sx *= 1 + (p.attackStrikeStretch[0] - 1) * at;
      sy *= 1 + (p.attackStrikeStretch[1] - 1) * at;
      ox += this.attackDirX * 0.14 * at + discreteNoise(this.seed, step, 32) * 0.07 * at;
      rot -= this.attackDirX * 0.15 * at;
    }

    // 5. Rage modifier: aggressive stepped vibration & unstable scale pulse
    if (raging) {
      const ri = p.rageIntensity;
      const pulse = Math.sin(qT * 14) * 0.055 * ri;
      sx *= 1 + pulse;
      sy *= 1 - pulse * 0.85;
      ox += discreteNoise(this.seed, step, 41) * 0.065 * ri;
      oy += discreteNoise(this.seed, step, 42) * 0.045 * ri;
      rot += discreteNoise(this.seed, step, 43) * 0.07 * ri;
    }

    // 6. Damage state: strong shake, recoil kickback, brief flash
    if (this.damageTimer > 0) {
      const dtRatio = this.damageTimer / this.damageDuration;
      ox += this.damageDirX * p.damageKickBack * dtRatio;
      rot -= this.damageDirX * 0.18 * dtRatio;
      out.flashMix = Math.max(out.flashMix, dtRatio * 0.85);
    }

    // 7. Impact shake (additive, crisp short burst)
    if (this.impactTimer > 0) {
      const it = this.impactTimer / this.impactDuration;
      const s = this.impactIntensity * it;
      ox += discreteNoise(this.seed, Math.floor(this.rawTime * 48), 51) * s;
      oy += discreteNoise(this.seed, Math.floor(this.rawTime * 48), 52) * s * 0.7;
    }

    // 8. Manual squash & stretch overlay
    if (this.squashTimer > 0) {
      const t = this.squashTimer / this.squashDuration;
      sx *= 1 + (this.squashX - 1) * t;
      sy *= 1 + (this.squashY - 1) * t;
    }

    // 9. Autonomous weird prop movements
    if (this.weirdTimer > 0) {
      const u = 1 - this.weirdTimer / this.weirdDuration;
      const env = Math.sin(u * Math.PI);
      switch (this.weirdActiveStyle) {
        case 'twitch':
          ox += discreteNoise(this.seed, Math.floor(this.rawTime * 20), 61) * 0.14 * env;
          rot += discreteNoise(this.seed, Math.floor(this.rawTime * 20), 62) * 0.12 * env;
          break;
        case 'nod':
          rot += Math.sin(u * Math.PI * 2) * 0.14 * env;
          sy *= 1 - env * 0.1;
          sx *= 1 + env * 0.08;
          break;
        case 'spinHop':
          oy += Math.abs(Math.sin(u * Math.PI * 2)) * 0.28;
          rot += Math.sin(u * Math.PI * 2) * 0.26;
          sx *= 1 + env * 0.14;
          sy *= 1 - env * 0.1;
          break;
        case 'stretch':
          sy *= 1 + env * 0.26;
          sx *= 1 - env * 0.16;
          oy += env * 0.1;
          break;
        case 'glitch':
          ox += discreteNoise(this.seed, Math.floor(this.rawTime * 28), 63) * 0.22;
          sx *= 1 + discreteNoise(this.seed, Math.floor(this.rawTime * 28), 64) * 0.24;
          out.flashMix = Math.max(out.flashMix, 0.35 * env);
          break;
        case 'peck':
          oy += Math.abs(Math.sin(u * Math.PI * 3)) * 0.16;
          rot += Math.sin(u * Math.PI * 6) * 0.22;
          sy *= 1 - Math.abs(Math.sin(u * Math.PI * 3)) * 0.12;
          break;
        default:
          break;
      }
    }

    out.offsetX = ox;
    out.offsetY = oy;
    out.scaleX = sx;
    out.scaleY = sy;
    out.rotationZ = rot;
    out.headOffsetX = this.cachedHeadOx;
    out.headOffsetY = this.cachedHeadOy;
    out.headScaleX = this.cachedHeadSx;
    out.headScaleY = this.cachedHeadSy;
    out.headRotZ = this.cachedHeadRot;
    out.glitchFlip = this.cachedGlitchFlip;
    out.flashMix = Math.max(out.flashMix, this.cachedGlitchFlash);
    return out;
  }
}

interface AfterimageItem {
  mesh: Mesh;
  mat: StandardMaterial;
  age: number;
  lifetime: number;
  baseAlpha: number;
}

/**
 * Lightweight afterimage trail pool (2-3 copies per dash/heavy attack).
 * Reuses the sprite's existing Texture — never allocates new textures.
 */
export class AfterimageTrail {
  private readonly maxPerEmitter: number;
  private readonly items: AfterimageItem[] = [];

  constructor(maxPerEmitter = 3) {
    this.maxPerEmitter = Math.max(1, Math.min(3, maxPerEmitter));
  }

  spawn(
    scene: Scene,
    texture: Texture,
    worldPos: Vector3,
    width: number,
    height: number,
    scalingX: number,
    scalingY: number,
    rotZ: number,
    tint: Color3,
    lifetime = 0.22,
    billboardMode = Mesh.BILLBOARDMODE_ALL,
    baseAlpha = 0.52,
    uvRect?: AfterimageUvRect,
  ): void {
    if (this.items.length >= this.maxPerEmitter) {
      const oldest = this.items.shift();
      if (oldest) {
        oldest.mesh.dispose();
        oldest.mat.dispose();
        globalActiveAfterimages = Math.max(0, globalActiveAfterimages - 1);
      }
    }
    if (globalActiveAfterimages >= MAX_GLOBAL_AFTERIMAGES) return;

    const mat = new StandardMaterial('afterimage_mat', scene);
    // Reuse source texture directly unless a UV crop is needed (shared texture still not regenerated)
    if (uvRect && (uvRect.uScale !== 1 || uvRect.vScale !== 1)) {
      const cloned = texture.clone();
      cloned.uScale = uvRect.uScale;
      cloned.vScale = uvRect.vScale;
      cloned.uOffset = uvRect.uOffset;
      cloned.vOffset = uvRect.vOffset;
      mat.diffuseTexture = cloned;
      mat.emissiveTexture = cloned;
    } else {
      mat.diffuseTexture = texture;
      mat.emissiveTexture = texture;
    }
    mat.diffuseColor = Color3.Black();
    mat.emissiveColor = tint.clone();
    mat.disableLighting = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.backFaceCulling = false;
    mat.alpha = baseAlpha;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;

    const mesh = MeshBuilder.CreatePlane('afterimage', { width, height }, scene);
    mesh.billboardMode = billboardMode;
    mesh.position.copyFrom(worldPos);
    mesh.scaling.set(scalingX, scalingY, 1);
    mesh.rotation.z = rotZ;
    mesh.material = mat;
    mesh.isPickable = false;

    this.items.push({ mesh, mat, age: 0, lifetime, baseAlpha });
    globalActiveAfterimages += 1;
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += dt;
      if (item.age >= item.lifetime) {
        const tex = item.mat.diffuseTexture;
        const isCloned = tex && tex.name && tex.name.includes('clone');
        item.mesh.dispose();
        item.mat.dispose();
        if (isCloned) tex.dispose();
        this.items.splice(i, 1);
        globalActiveAfterimages = Math.max(0, globalActiveAfterimages - 1);
      } else {
        const t = item.age / item.lifetime;
        item.mat.alpha = item.baseAlpha * (1 - t * t);
      }
    }
  }

  clear(): void {
    for (const item of this.items) {
      const tex = item.mat.diffuseTexture;
      const isCloned = tex && tex.name && tex.name.includes('clone');
      item.mesh.dispose();
      item.mat.dispose();
      if (isCloned) tex.dispose();
      globalActiveAfterimages = Math.max(0, globalActiveAfterimages - 1);
    }
    this.items.length = 0;
  }

  dispose(): void {
    this.clear();
  }
}

export const SPRITE_PROFILES = {
  hero: {
    fps: 10,
    jitterX: 0.03,
    jitterY: 0.02,
    jitterChance: 0.14,
    rotJitterDeg: 1.6,
    breathAmp: 0.018,
    breathSpeed: 2.8,
    hopAmp: 0.18,
    hopSpeed: 11.5,
    moveSquash: 0.08,
    tiltMaxDeg: 12,
    attackWindupSquash: [1.18, 0.84],
    attackStrikeStretch: [1.22, 0.88],
    damageKickBack: 0.24,
    damageShake: 0.2,
    rageIntensity: 0.4,
    afterimageInterval: 0.075,
    afterimageLifetime: 0.2,
    afterimageMax: 3,
  } satisfies SpriteAnimProfile,

  bossDefault: {
    fps: 9,
    jitterX: 0.045,
    jitterY: 0.03,
    jitterChance: 0.2,
    rotJitterDeg: 2.6,
    breathAmp: 0.024,
    breathSpeed: 2.5,
    hopAmp: 0.16,
    hopSpeed: 9.2,
    moveSquash: 0.085,
    tiltMaxDeg: 10,
    attackWindupSquash: [1.26, 0.78],
    attackStrikeStretch: [1.28, 0.84],
    damageKickBack: 0.2,
    damageShake: 0.22,
    rageIntensity: 1.0,
    afterimageInterval: 0.08,
    afterimageLifetime: 0.24,
    afterimageMax: 3,
  } satisfies SpriteAnimProfile,

  dante: {
    fps: 11,
    jitterX: 0.035,
    jitterY: 0.03,
    jitterChance: 0.22,
    rotJitterDeg: 3.0,
    breathAmp: 0.025,
    breathSpeed: 4.0,
    hopAmp: 0.42,
    hopSpeed: 15.5,
    moveSquash: 0.15,
    tiltMaxDeg: 14,
    attackWindupSquash: [1.22, 0.78],
    attackStrikeStretch: [1.26, 0.86],
    damageKickBack: 0.18,
    damageShake: 0.18,
    rageIntensity: 0.6,
    afterimageInterval: 0.09,
    afterimageLifetime: 0.18,
    afterimageMax: 2,
  } satisfies SpriteAnimProfile,

  danteRagnarok: {
    fps: 10,
    jitterX: 0.075,
    jitterY: 0.055,
    jitterChance: 0.46,
    rotJitterDeg: 3.8,
    breathAmp: 0.04,
    breathSpeed: 3.4,
    hopAmp: 0.36,
    hopSpeed: 8.6,
    moveSquash: 0.14,
    tiltMaxDeg: 13,
    attackWindupSquash: [1.32, 0.72],
    attackStrikeStretch: [1.28, 0.82],
    damageKickBack: 0.16,
    damageShake: 0.28,
    rageIntensity: 1.35,
    afterimageInterval: 0.07,
    afterimageLifetime: 0.25,
    afterimageMax: 3,
  } satisfies SpriteAnimProfile,

  nyusya: {
    fps: 12,
    jitterX: 0.03,
    jitterY: 0.035,
    jitterChance: 0.25,
    rotJitterDeg: 3.5,
    breathAmp: 0.035,
    breathSpeed: 5.8,
    hopAmp: 0.72,
    hopSpeed: 19.5,
    moveSquash: 0.28,
    tiltMaxDeg: 18,
    attackWindupSquash: [1.34, 0.68],
    attackStrikeStretch: [0.76, 1.34],
    damageKickBack: 0.22,
    damageShake: 0.18,
    rageIntensity: 0.9,
    afterimageInterval: 0.07,
    afterimageLifetime: 0.18,
    afterimageMax: 2,
  } satisfies SpriteAnimProfile,

  mascot1c: {
    fps: 8,
    jitterX: 0.12,
    jitterY: 0.07,
    jitterChance: 0.62,
    rotJitterDeg: 6.2,
    breathAmp: 0.03,
    breathSpeed: 6.4,
    hopAmp: 0.24,
    hopSpeed: 12.0,
    moveSquash: 0.18,
    tiltMaxDeg: 17,
    attackWindupSquash: [1.28, 0.74],
    attackStrikeStretch: [1.32, 0.78],
    damageKickBack: 0.26,
    damageShake: 0.28,
    rageIntensity: 1.45,
    glitchChance: 0.2,
    glitchAmp: 0.34,
    afterimageInterval: 0.08,
    afterimageLifetime: 0.2,
    afterimageMax: 2,
  } satisfies SpriteAnimProfile,

  gognitog: {
    fps: 9,
    jitterX: 0.06,
    jitterY: 0.045,
    jitterChance: 0.28,
    rotJitterDeg: 3.2,
    breathAmp: 0.025,
    breathSpeed: 2.2,
    hopAmp: 0.08,
    hopSpeed: 6.0,
    moveSquash: 0.06,
    tiltMaxDeg: 9,
    attackWindupSquash: [1.24, 0.8],
    attackStrikeStretch: [1.22, 1.12],
    damageKickBack: 0.2,
    damageShake: 0.26,
    rageIntensity: 1.15,
    levitateAmp: 0.34,
    levitateSpeed: 3.1,
    faceDeformAmp: 0.24,
    faceDeformChance: 0.26,
    afterimageInterval: 0.08,
    afterimageLifetime: 0.24,
    afterimageMax: 3,
  } satisfies SpriteAnimProfile,

  // Lightweight environment presets
  propCultist: {
    fps: 7,
    jitterX: 0.02,
    jitterY: 0.015,
    jitterChance: 0.12,
    rotJitterDeg: 2.2,
    breathAmp: 0.032,
    breathSpeed: 3.2,
    hopAmp: 0,
    hopSpeed: 0,
    moveSquash: 0,
    tiltMaxDeg: 0,
    attackWindupSquash: [1, 1],
    attackStrikeStretch: [1, 1],
    damageKickBack: 0,
    damageShake: 0,
    rageIntensity: 0,
    weirdIntervalMin: 3.5,
    weirdIntervalMax: 8.0,
    weirdStyle: 'stretch',
  } satisfies SpriteAnimProfile,

  propStatue: {
    fps: 6,
    jitterX: 0.012,
    jitterY: 0.01,
    jitterChance: 0.06,
    rotJitterDeg: 1.4,
    breathAmp: 0.008,
    breathSpeed: 1.2,
    hopAmp: 0,
    hopSpeed: 0,
    moveSquash: 0,
    tiltMaxDeg: 0,
    attackWindupSquash: [1, 1],
    attackStrikeStretch: [1, 1],
    damageKickBack: 0,
    damageShake: 0,
    rageIntensity: 0,
    weirdIntervalMin: 5.5,
    weirdIntervalMax: 12.0,
    weirdStyle: 'nod',
  } satisfies SpriteAnimProfile,

  propPortrait: {
    fps: 8,
    jitterX: 0.018,
    jitterY: 0.012,
    jitterChance: 0.1,
    rotJitterDeg: 1.8,
    breathAmp: 0.016,
    breathSpeed: 2.0,
    hopAmp: 0,
    hopSpeed: 0,
    moveSquash: 0,
    tiltMaxDeg: 0,
    attackWindupSquash: [1, 1],
    attackStrikeStretch: [1, 1],
    damageKickBack: 0,
    damageShake: 0,
    rageIntensity: 0,
    glitchChance: 0.04,
    glitchAmp: 0.14,
    weirdIntervalMin: 4.5,
    weirdIntervalMax: 9.5,
    weirdStyle: 'glitch',
  } satisfies SpriteAnimProfile,

  propPigeon: {
    fps: 10,
    jitterX: 0.025,
    jitterY: 0.02,
    jitterChance: 0.28,
    rotJitterDeg: 3.4,
    breathAmp: 0.028,
    breathSpeed: 6.2,
    hopAmp: 0,
    hopSpeed: 0,
    moveSquash: 0,
    tiltMaxDeg: 0,
    attackWindupSquash: [1, 1],
    attackStrikeStretch: [1, 1],
    damageKickBack: 0,
    damageShake: 0,
    rageIntensity: 0,
    weirdIntervalMin: 2.2,
    weirdIntervalMax: 5.2,
    weirdStyle: 'peck',
  } satisfies SpriteAnimProfile,

  propGarland: {
    fps: 7,
    jitterX: 0.012,
    jitterY: 0.01,
    jitterChance: 0.1,
    rotJitterDeg: 2.4,
    breathAmp: 0.022,
    breathSpeed: 3.8,
    hopAmp: 0,
    hopSpeed: 0,
    moveSquash: 0,
    tiltMaxDeg: 0,
    attackWindupSquash: [1, 1],
    attackStrikeStretch: [1, 1],
    damageKickBack: 0,
    damageShake: 0,
    rageIntensity: 0,
    weirdIntervalMin: 4.0,
    weirdIntervalMax: 9.0,
    weirdStyle: 'twitch',
  } satisfies SpriteAnimProfile,

  propRitual: {
    fps: 8,
    jitterX: 0.016,
    jitterY: 0.016,
    jitterChance: 0.12,
    rotJitterDeg: 2.0,
    breathAmp: 0.036,
    breathSpeed: 2.8,
    hopAmp: 0,
    hopSpeed: 0,
    moveSquash: 0,
    tiltMaxDeg: 0,
    attackWindupSquash: [1, 1],
    attackStrikeStretch: [1, 1],
    damageKickBack: 0,
    damageShake: 0,
    rageIntensity: 0,
    weirdIntervalMin: 4.5,
    weirdIntervalMax: 9.5,
    weirdStyle: 'spinHop',
  } satisfies SpriteAnimProfile,

  propSubtle: {
    fps: 6,
    jitterX: 0.008,
    jitterY: 0.006,
    jitterChance: 0.05,
    rotJitterDeg: 1.0,
    breathAmp: 0.008,
    breathSpeed: 1.6,
    hopAmp: 0,
    hopSpeed: 0,
    moveSquash: 0,
    tiltMaxDeg: 0,
    attackWindupSquash: [1, 1],
    attackStrikeStretch: [1, 1],
    damageKickBack: 0,
    damageShake: 0,
    rageIntensity: 0,
    weirdIntervalMin: 7.0,
    weirdIntervalMax: 15.0,
    weirdStyle: 'twitch',
  } satisfies SpriteAnimProfile,
} as const;

export function profileForProp(rawName: string): SpriteAnimProfile {
  const name = rawName.replace(/^props\//, '');
  if (name === 'santa_pigeon') return SPRITE_PROFILES.propPigeon;
  if (name === 'olivier_monk' || name === 'olivier_golem' || name === 'tangerine_hand') {
    return SPRITE_PROFILES.propCultist;
  }
  if (
    name === 'pharaoh' ||
    name === 'gognitog_bust' ||
    name === 'gognitog_monolith' ||
    name === 'gognitog_gargoyle' ||
    name === 'relief' ||
    name === 'obelisk' ||
    name === 'eye_obelisk' ||
    name === 'column' ||
    name === 'pillar'
  ) {
    return SPRITE_PROFILES.propStatue;
  }
  if (
    name === 'gognitog_icon' ||
    name === 'eye_banner' ||
    name === 'banner' ||
    name === 'cursed_tv' ||
    name === 'linux' ||
    name === 'terminal' ||
    name === 'atm' ||
    name === 'solar_eye' ||
    name === 'wallpaper'
  ) {
    return SPRITE_PROFILES.propPortrait;
  }
  if (name === 'lights' || name === 'fir' || name === 'christmas_tree' || name === 'lamp' || name === 'rope') {
    return SPRITE_PROFILES.propGarland;
  }
  if (
    name === 'altar' ||
    name === 'tangerine_altar' ||
    name === 'mayo_chalice' ||
    name === 'salad' ||
    name === 'fruit' ||
    name === 'sacred_potato' ||
    name === 'buff_tangerine' ||
    name === 'crowned_tangerine' ||
    name === 'throne' ||
    name === 'gate'
  ) {
    return SPRITE_PROFILES.propRitual;
  }
  return SPRITE_PROFILES.propSubtle;
}
