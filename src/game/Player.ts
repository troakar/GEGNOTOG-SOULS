import {
  Color3,
  Color4,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import { ARENA_CONFIG } from '../config/arena';
import { FACES } from '../config/assets';
import { PLAYER_GUNNER_STYLE, PLAYER_KNIGHT_STYLE } from '../config/bosses';
import { BOSS_CONFIG, MACHINE_GUN_CONFIG, PLAYER_CONFIG } from '../config/entities';
import type { AudioManager } from './AudioManager';
import type { Effects } from './Effects';
import type { MercyKind } from './MuseumPass';
import { PuppetRig } from './PuppetRig';
import { SPRITE_PROFILES } from './SpriteAnimator';
import type { InputState, PlayerWeapon } from './types';

type PlayerAction = 'idle' | 'attack' | 'roll' | 'heal';

interface Bullet {
  mesh: Mesh;
  mat: StandardMaterial;
  x: number;
  z: number;
  vx: number;
  vz: number;
  dist: number;
}

export class Player {
  readonly sprite: PuppetRig;
  readonly pos = new Vector3();

  hp: number = PLAYER_CONFIG.maxHp;
  maxHp: number = PLAYER_CONFIG.maxHp;
  stamina: number = PLAYER_CONFIG.maxStamina;
  healCharges: number = PLAYER_CONFIG.healCharges;
  weapon: PlayerWeapon = 'sword';
  gunAmmo: number = MACHINE_GUN_CONFIG.magSize;
  gunReloadTimer = 0;

  private damageMult = 1;
  private damageTakenMult = 1;
  private maxHealCharges: number = PLAYER_CONFIG.healCharges;
  private deathTriggered = false;

  private action: PlayerAction = 'idle';
  private actionTimer = 0;
  private rollCooldownTimer = 0;
  private rollGraceTimer = 0;
  private staminaRegenDelayTimer = 0;
  private hurtInvulnTimer = 0;
  private slowTimer = 0;
  private slowFactor = 1;
  private comboCount = 0;
  private fireCooldown = 0;

  private rollDirX = 0;
  private rollDirZ = 1;
  private attackDirX = 0;
  private attackDirZ = 1;
  private attackDidSwingFx = false;
  private attackDidHit = false;
  private healApplied = false;

  private knockVx = 0;
  private knockVz = 0;

  private readonly bullets: Bullet[] = [];
  private readonly scene: Scene;
  private readonly effects: Effects;
  private readonly audio: AudioManager;

  constructor(scene: Scene, effects: Effects, audio: AudioManager) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;

    // Nameless Hero with independent 4x4 body and 3x3 hooded mask.
    this.sprite = new PuppetRig(scene, {
      name: 'player',
      bodyStyle: PLAYER_KNIGHT_STYLE,
      faceSheetPath: FACES.namelessMask,
      staticFace: true,
      bodyWidth: 3.15,
      bodyHeight: 3.15,
      headSize: 1.16,
      headOffsetY: 2.4,
      shadowRadius: 0.78,
      emissiveTint: new Color3(0.84, 0.84, 0.84),
      animProfile: SPRITE_PROFILES.hero,
    });
    this.reset();
  }

  getMaxHp(): number {
    return this.maxHp;
  }

  getMaxHealCharges(): number {
    return this.maxHealCharges;
  }

  applyMercyBuff(kind: MercyKind | null): void {
    this.damageMult = 1;
    this.damageTakenMult = 1;
    this.maxHp = PLAYER_CONFIG.maxHp;
    this.maxHealCharges = PLAYER_CONFIG.healCharges;
    if (kind === 'microloan') {
      this.damageMult = 1.6;
      this.maxHealCharges = PLAYER_CONFIG.healCharges + 3;
    } else if (kind === 'olivier') {
      this.maxHp = Math.round(PLAYER_CONFIG.maxHp * 1.6);
      this.maxHealCharges = 9;
      this.damageTakenMult = 0.7;
    } else if (kind === 'tangerine') {
      this.damageMult = 1.15;
    }
    this.hp = this.maxHp;
    this.healCharges = this.maxHealCharges;
  }

  applySlow(factor: number, duration: number): void {
    this.slowFactor = Math.min(this.slowFactor, factor);
    this.slowTimer = Math.max(this.slowTimer, duration);
  }

  setWeapon(weapon: PlayerWeapon): void {
    if (this.weapon === weapon) return;
    this.weapon = weapon;
    this.sprite.setBodyStyle(weapon === 'gun' ? PLAYER_GUNNER_STYLE : PLAYER_KNIGHT_STYLE);
    this.sprite.triggerSquash(1.18, 0.86, 0.14);
    this.audio.play('uiSelect');
  }

  toggleWeapon(): void {
    this.setWeapon(this.weapon === 'sword' ? 'gun' : 'sword');
  }

  clearBullets(): void {
    for (const b of this.bullets) {
      b.mesh.dispose();
      b.mat.dispose();
    }
    this.bullets.length = 0;
  }

  reset(): void {
    this.clearBullets();
    this.pos.set(PLAYER_CONFIG.startPos.x, 0, PLAYER_CONFIG.startPos.z);
    this.hp = this.maxHp;
    this.stamina = PLAYER_CONFIG.maxStamina;
    this.healCharges = this.maxHealCharges;
    this.deathTriggered = false;
    this.action = 'idle';
    this.actionTimer = 0;
    this.rollCooldownTimer = 0;
    this.rollGraceTimer = 0;
    this.staminaRegenDelayTimer = 0;
    this.hurtInvulnTimer = 0;
    this.slowTimer = 0;
    this.slowFactor = 1;
    this.comboCount = 0;
    this.fireCooldown = 0;
    this.gunAmmo = MACHINE_GUN_CONFIG.magSize;
    this.gunReloadTimer = 0;
    this.knockVx = 0;
    this.knockVz = 0;
    this.attackDidSwingFx = false;
    this.attackDidHit = false;
    this.healApplied = false;
    this.sprite.setPosition(this.pos.x, this.pos.z);
    this.sprite.setAlpha(1);
    this.sprite.setManualTilt(0);
    this.sprite.atlas.reset();
    this.sprite.setPose('idle');
    this.sprite.setFacing(1);
    this.sprite.animator.reset();
    this.sprite.clearAfterimages();
  }

  isDead(): boolean {
    return this.hp <= 0;
  }

  isInvulnerable(): boolean {
    if (this.hurtInvulnTimer > 0 || this.rollGraceTimer > 0) return true;
    if (this.action === 'roll') {
      return (
        this.actionTimer >= PLAYER_CONFIG.rollIFrameStart &&
        this.actionTimer <= PLAYER_CONFIG.rollIFrameEnd
      );
    }
    return false;
  }

  isAttackActive(): boolean {
    return (
      this.weapon === 'sword' &&
      this.action === 'attack' &&
      !this.attackDidHit &&
      this.actionTimer >= PLAYER_CONFIG.attackWindup &&
      this.actionTimer <= PLAYER_CONFIG.attackWindup + PLAYER_CONFIG.attackActive
    );
  }

  consumeHitDamage(): { damage: number; isHeavy: boolean } {
    this.attackDidHit = true;
    this.comboCount = (this.comboCount + 1) % 3;
    const isHeavy = this.comboCount === 0;
    return {
      damage: Math.round((PLAYER_CONFIG.attackDamage + (isHeavy ? PLAYER_CONFIG.attackHeavyBonus : 0)) * this.damageMult),
      isHeavy,
    };
  }

  getAttackHitCenter(): { x: number; z: number } {
    return {
      x: this.pos.x + this.attackDirX * (PLAYER_CONFIG.attackRange * 0.55),
      z: this.pos.z + this.attackDirZ * (PLAYER_CONFIG.attackRange * 0.55),
    };
  }

  private spendStamina(cost: number): boolean {
    if (this.stamina < Math.min(cost, 4)) return false;
    this.stamina = Math.max(0, this.stamina - cost);
    this.staminaRegenDelayTimer = PLAYER_CONFIG.staminaRegenDelay;
    return true;
  }

  /**
   * Returns 'hit' if damage applied, 'evaded' if blocked by roll i-frames,
   * or 'ignored' if already dead / post-hit invulnerable.
   */
  takeDamage(
    amount: number,
    fromX: number,
    fromZ: number,
    addShake: (v: number) => void,
    isTick = false,
    knockbackMult = 1,
  ): 'hit' | 'evaded' | 'ignored' {
    if (this.isDead()) return 'ignored';
    if (this.isInvulnerable()) {
      if (this.action === 'roll' || this.rollGraceTimer > 0) {
        if (!isTick) {
          this.sprite.flash(new Color3(0.45, 0.88, 1.0), 0.14);
          this.sprite.atlas.block();
          this.audio.play('block');
        }
        return 'evaded';
      }
      return 'ignored';
    }

    const scaledAmt = Math.max(1, Math.round(amount * this.damageTakenMult));
    this.hp = Math.max(0, this.hp - scaledAmt);
    if (!isTick) {
      this.hurtInvulnTimer = PLAYER_CONFIG.hurtInvulnDuration;
      const dx = this.pos.x - fromX;
      const dz = this.pos.z - fromZ;
      const dist = Math.hypot(dx, dz) || 1;
      const kb = PLAYER_CONFIG.knockbackSpeed * knockbackMult;
      this.knockVx = (dx / dist) * kb;
      this.knockVz = (dz / dist) * kb;
      this.sprite.animator.triggerDamage(dx >= 0 ? 1 : -1, 0.26);
      this.sprite.flash(new Color3(1, 0.18, 0.15), 0.2);
      this.sprite.triggerSquash(1.26, 0.76, 0.18);
      this.effects.spawnImpactFlare(this.pos.x, 1.35, this.pos.z, new Color3(1, 0.35, 0.2), 2.4 * Math.min(1.6, knockbackMult), 0.2);
      this.effects.spawnBurst(
        new Vector3(this.pos.x, 1.2, this.pos.z),
        new Color4(1, 0.22, 0.15, 1),
        new Color4(0.65, 0.05, 0.05, 0.8),
        14,
        7.0,
        0.38,
        0.34,
      );
      this.audio.play('playerHurt');
      addShake(0.32 * Math.min(1.5, knockbackMult));
    } else {
      this.sprite.flash(new Color3(1.0, 0.92, 0.55), 0.12);
    }
    return 'hit';
  }

  private fireBullet(dirToBossX: number, dirToBossZ: number, addShake: (v: number) => void): void {
    const baseAngle = Math.atan2(dirToBossX, dirToBossZ);
    const angle = baseAngle + (Math.random() * 2 - 1) * MACHINE_GUN_CONFIG.spreadRad;
    const vx = Math.sin(angle) * MACHINE_GUN_CONFIG.bulletSpeed;
    const vz = Math.cos(angle) * MACHINE_GUN_CONFIG.bulletSpeed;

    const mat = this.effects.createAdditiveMaterial(
      'tracerMat',
      this.effects.getBeamCoreTexture(),
      new Color3(1.0, 0.86, 0.34),
      1.0,
    );
    const mesh = MeshBuilder.CreatePlane(
      'bulletTracer',
      { width: 2.3, height: 0.56 },
      this.scene,
    );
    mesh.material = mat;
    const sx = this.pos.x + Math.sin(angle) * 1.2;
    const sz = this.pos.z + Math.cos(angle) * 1.2;
    mesh.position.set(sx, 1.25, sz);
    mesh.rotation.x = Math.PI / 2;
    mesh.rotation.y = angle - Math.PI / 2;

    this.bullets.push({ mesh, mat, x: sx, z: sz, vx, vz, dist: 0 });

    // Glowing tracer muzzle flare
    this.effects.spawnImpactFlare(sx, 1.25, sz, new Color3(1.0, 0.88, 0.4), 1.35, 0.14);
    this.effects.spawnBurst(
      new Vector3(sx, 1.25, sz),
      new Color4(1.0, 0.92, 0.45, 1),
      new Color4(1.0, 0.45, 0.1, 0.85),
      5,
      6.0,
      0.32,
      0.1,
      0,
    );

    this.sprite.triggerSquash(1.12, 0.9, 0.08);
    this.audio.play('gunshot');
    addShake(0.06);
  }

  updateBullets(
    dt: number,
    bossPos: Vector3,
    bossAlive: boolean,
    onHitBoss: (damage: number) => void,
    onHitObstacle?: (bx: number, bz: number) => boolean,
  ): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const stepX = b.vx * dt;
      const stepZ = b.vz * dt;
      b.x += stepX;
      b.z += stepZ;
      b.dist += Math.hypot(stepX, stepZ);
      b.mesh.position.set(b.x, 1.25, b.z);

      let remove = b.dist >= MACHINE_GUN_CONFIG.range || Math.hypot(b.x, b.z) > ARENA_CONFIG.radius + 2.5;
      if (!remove && onHitObstacle && onHitObstacle(b.x, b.z)) {
        remove = true;
      }
      if (!remove && bossAlive) {
        const hitDist = Math.hypot(b.x - bossPos.x, b.z - bossPos.z);
        if (hitDist <= BOSS_CONFIG.radius + 0.55) {
          onHitBoss(Math.round(MACHINE_GUN_CONFIG.damage * this.damageMult));
          this.effects.spawnBurst(
            new Vector3(b.x, 1.35, b.z),
            new Color4(1.0, 0.9, 0.45, 1),
            new Color4(1.0, 0.35, 0.1, 0.85),
            6,
            6.5,
            0.28,
            0.18,
          );
          remove = true;
        }
      }
      if (remove) {
        b.mesh.dispose();
        b.mat.dispose();
        this.bullets.splice(i, 1);
      }
    }
  }

  update(
    dt: number,
    input: InputState,
    bossPos: Vector3,
    addShake: (v: number) => void,
  ): void {
    if (this.isDead()) {
      if (!this.deathTriggered) {
        this.deathTriggered = true;
        this.sprite.animator.triggerDeath(1);
      }
      this.sprite.updateAnimation(dt, 0, 0);
      return;
    }

    this.rollCooldownTimer = Math.max(0, this.rollCooldownTimer - dt);
    this.rollGraceTimer = Math.max(0, this.rollGraceTimer - dt);
    this.hurtInvulnTimer = Math.max(0, this.hurtInvulnTimer - dt);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.gunReloadTimer > 0) {
      this.gunReloadTimer = Math.max(0, this.gunReloadTimer - dt);
      if (this.gunReloadTimer <= 0) {
        this.gunAmmo = MACHINE_GUN_CONFIG.magSize;
        this.audio.play('uiSelect');
      }
    }
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer <= 0) this.slowFactor = 1;
    }

    // Weapon switching anytime
    if (input.selectWeapon) {
      this.setWeapon(input.selectWeapon);
    } else if (input.weaponSwitchQueued) {
      this.toggleWeapon();
    }

    if (this.staminaRegenDelayTimer > 0) {
      this.staminaRegenDelayTimer -= dt;
    } else if (this.action !== 'roll') {
      this.stamina = Math.min(PLAYER_CONFIG.maxStamina, this.stamina + PLAYER_CONFIG.staminaRegen * dt);
    }

    const toBossX = bossPos.x - this.pos.x;
    const toBossZ = bossPos.z - this.pos.z;
    const toBossLen = Math.hypot(toBossX, toBossZ) || 1;
    const dirToBossX = toBossX / toBossLen;
    const dirToBossZ = toBossZ / toBossLen;

    // INSTANT ROLL-CANCEL: dodge roll works out of idle, attack, or heal!
    if (
      this.action !== 'roll' &&
      input.rollQueued &&
      this.rollCooldownTimer <= 0 &&
      this.spendStamina(PLAYER_CONFIG.rollStaminaCost)
    ) {
      this.action = 'roll';
      this.actionTimer = 0;
      const mLen = Math.hypot(input.moveX, input.moveZ);
      if (mLen > 0.15) {
        this.rollDirX = input.moveX / mLen;
        this.rollDirZ = input.moveZ / mLen;
      } else {
        this.rollDirX = dirToBossX;
        this.rollDirZ = dirToBossZ;
      }
      this.sprite.setAfterimageTint(new Color3(0.55, 0.88, 1.0));
      this.sprite.animator.setState('move');
      this.sprite.animator.enableAfterimages(PLAYER_CONFIG.rollDuration);
      this.sprite.emitAfterimage(new Color3(0.55, 0.88, 1.0), 0.2);
      this.sprite.triggerSquash(1.32, 0.72, PLAYER_CONFIG.rollDuration * 0.7);
      this.audio.play('roll');
    } else if (this.action === 'idle') {
      if (
        this.weapon === 'sword' &&
        input.attackQueued &&
        this.spendStamina(PLAYER_CONFIG.attackStaminaCost)
      ) {
        this.action = 'attack';
        this.actionTimer = 0;
        this.attackDirX = dirToBossX;
        this.attackDirZ = dirToBossZ;
        this.attackDidSwingFx = false;
        this.attackDidHit = false;
        this.sprite.atlas.strike(this.comboCount);
        this.sprite.setFacing(dirToBossX, dirToBossZ);
        this.sprite.animator.triggerWindup(PLAYER_CONFIG.attackWindup);
        this.sprite.triggerSquash(0.84, 1.22, PLAYER_CONFIG.attackWindup + 0.08);
      } else if (input.healQueued && this.healCharges > 0 && this.hp < this.maxHp) {
        this.action = 'heal';
        this.actionTimer = 0;
        this.healApplied = false;
        this.healCharges -= 1;
        this.sprite.triggerSquash(1.12, 0.9, 0.25);
        this.audio.play('heal');
      }
    }

    let vx = this.knockVx;
    let vz = this.knockVz;
    const knockDecay = Math.exp(-10 * dt);
    this.knockVx *= knockDecay;
    this.knockVz *= knockDecay;

    let moveRatio = 0;
    let lateralVel = 0;

    if (this.action === 'idle') {
      // Heavy Machine Gun full-auto spray while idle
      const firing =
        this.weapon === 'gun' && (input.attackHeld || input.attackQueued);
      const speedMult = (firing ? MACHINE_GUN_CONFIG.moveSpeedFactor : 1.0) * this.slowFactor;

      const mLen = Math.hypot(input.moveX, input.moveZ);
      if (mLen > 0.05) {
        vx += input.moveX * PLAYER_CONFIG.moveSpeed * speedMult;
        vz += input.moveZ * PLAYER_CONFIG.moveSpeed * speedMult;
        moveRatio = mLen * speedMult;
        lateralVel = input.moveX * PLAYER_CONFIG.moveSpeed * speedMult;
        if (!firing) this.sprite.setFacing(input.moveX, input.moveZ);
      }
      if (firing || mLen <= 0.05) {
        this.sprite.setFacing(dirToBossX, dirToBossZ);
      }

      if (firing && this.gunReloadTimer <= 0) {
        if (this.gunAmmo <= 0) {
          this.gunReloadTimer = MACHINE_GUN_CONFIG.reloadDuration;
          this.audio.play('uiClick');
        } else if (this.fireCooldown <= 0 && this.spendStamina(MACHINE_GUN_CONFIG.staminaCost)) {
          this.fireCooldown = MACHINE_GUN_CONFIG.fireInterval;
          this.gunAmmo -= 1;
          this.fireBullet(dirToBossX, dirToBossZ, addShake);
          // Gentle recoil pushback
          this.pos.x -= dirToBossX * 0.055;
          this.pos.z -= dirToBossZ * 0.055;
          if (this.gunAmmo <= 0) {
            this.gunReloadTimer = MACHINE_GUN_CONFIG.reloadDuration;
            this.audio.play('uiClick');
          }
        }
      }

      this.sprite.setPose(firing ? 'fire' : mLen > 0.1 ? 'walk' : 'idle');
      this.sprite.animator.setState(mLen > 0.1 ? 'move' : 'idle');
      this.sprite.setAlpha(1);
      this.sprite.setManualTilt(firing ? (dirToBossX >= 0 ? 0.06 : -0.06) : 0);
    } else if (this.action === 'roll') {
      this.sprite.setPose('dash');
      this.actionTimer += dt;
      vx += this.rollDirX * PLAYER_CONFIG.rollSpeed;
      vz += this.rollDirZ * PLAYER_CONFIG.rollSpeed;
      lateralVel = this.rollDirX * PLAYER_CONFIG.rollSpeed * 0.9;
      moveRatio = 1.25;
      this.sprite.setFacing(this.rollDirX);
      const t = this.actionTimer / PLAYER_CONFIG.rollDuration;
      this.sprite.setAlpha(0.5);
      this.sprite.setManualTilt(Math.sin(t * Math.PI) * 0.6 * (this.rollDirX >= 0 ? -1 : 1));
      if (this.actionTimer >= PLAYER_CONFIG.rollDuration) {
        this.action = 'idle';
        this.rollCooldownTimer = PLAYER_CONFIG.rollCooldown;
        this.rollGraceTimer = PLAYER_CONFIG.rollGrace;
        this.sprite.setAlpha(1);
        this.sprite.setManualTilt(0);
      }
    } else if (this.action === 'attack') {
      this.actionTimer += dt;
      this.sprite.setPose(this.actionTimer < PLAYER_CONFIG.attackWindup ? 'windup' : 'attack');
      if (this.actionTimer >= PLAYER_CONFIG.attackWindup && !this.attackDidSwingFx) {
        this.attackDidSwingFx = true;
        const isFinisher = this.comboCount === 2;
        const slashTint = isFinisher
          ? new Color3(1.0, 0.34, 0.18)
          : this.comboCount === 1
            ? new Color3(1.0, 0.66, 0.28)
            : new Color3(1.0, 0.88, 0.46);
        this.sprite.setAfterimageTint(slashTint);
        this.sprite.animator.triggerAttack(this.attackDirX, isFinisher ? 0.28 : 0.22);
        if (isFinisher) {
          this.sprite.emitAfterimage(new Color3(1.0, 0.62, 0.22), 0.28);
          addShake(0.14);
        }
        this.effects.spawnSlash(
          this.pos,
          this.attackDirX,
          this.attackDirZ,
          PLAYER_CONFIG.attackRange * (isFinisher ? 1.18 : 1.0),
          slashTint,
        );
        this.sprite.triggerSquash(isFinisher ? 1.34 : 1.24, isFinisher ? 0.78 : 0.85, 0.16);
      }
      if (this.actionTimer <= PLAYER_CONFIG.attackWindup + PLAYER_CONFIG.attackActive) {
        const lungeMult = this.comboCount === 2 ? 1.32 : 1.0;
        vx += this.attackDirX * PLAYER_CONFIG.attackLungeSpeed * lungeMult;
        vz += this.attackDirZ * PLAYER_CONFIG.attackLungeSpeed * lungeMult;
        this.sprite.setManualTilt(this.attackDirX >= 0 ? -0.24 : 0.24);
      } else {
        this.sprite.setManualTilt(0);
      }
      const total = PLAYER_CONFIG.attackWindup + PLAYER_CONFIG.attackActive + PLAYER_CONFIG.attackRecovery;
      if (this.actionTimer >= total) {
        if (!this.attackDidHit) {
          this.audio.play('miss');
        }
        this.action = 'idle';
        this.sprite.setManualTilt(0);
      }
    } else if (this.action === 'heal') {
      this.sprite.setPose('cast');
      this.actionTimer += dt;
      vx += input.moveX * PLAYER_CONFIG.moveSpeed * PLAYER_CONFIG.healMoveFactor;
      vz += input.moveZ * PLAYER_CONFIG.moveSpeed * PLAYER_CONFIG.healMoveFactor;
      moveRatio = Math.hypot(input.moveX, input.moveZ) * 0.4;
      if (!this.healApplied && this.actionTimer >= PLAYER_CONFIG.healDuration * 0.5) {
        this.healApplied = true;
        this.hp = Math.min(this.maxHp, this.hp + PLAYER_CONFIG.healAmount);
        this.sprite.flash(new Color3(1.0, 0.9, 0.35), 0.26);
        this.sprite.triggerSquash(0.88, 1.18, 0.22);
        this.effects.spawnBurst(
          new Vector3(this.pos.x, 1.1, this.pos.z),
          new Color4(1.0, 0.88, 0.35, 1),
          new Color4(0.48, 0.95, 0.42, 0.9),
          22,
          5.2,
          0.42,
          0.55,
          2.5,
        );
      }
      if (this.actionTimer >= PLAYER_CONFIG.healDuration) {
        this.action = 'idle';
      }
    }

    this.pos.x += vx * dt;
    this.pos.z += vz * dt;

    const maxR = ARENA_CONFIG.radius - PLAYER_CONFIG.radius;
    const distFromCenter = Math.hypot(this.pos.x, this.pos.z);
    if (distFromCenter > maxR) {
      this.pos.x = (this.pos.x / distFromCenter) * maxR;
      this.pos.z = (this.pos.z / distFromCenter) * maxR;
    }

    this.sprite.setPosition(this.pos.x, this.pos.z);
    this.sprite.updateAnimation(dt, moveRatio, lateralVel);
  }

  dispose(): void {
    this.clearBullets();
    this.sprite.dispose();
  }
}
