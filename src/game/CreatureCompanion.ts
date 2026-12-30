import {
  Color3,
  Color4,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from '@babylonjs/core';
import { ARENA_CONFIG } from '../config/arena';
import { CREATURES, assetPath } from '../config/assets';
import type { BossAttackDef, BossDefinition } from '../config/bosses';
import type { Effects } from './Effects';
import type { Player } from './Player';
import { AfterimageTrail, SPRITE_PROFILES, SpriteAnimator } from './SpriteAnimator';

type CompanionKind = 'none' | 'dante' | 'nyusya' | 'mascot1c' | 'madp1g';
type PigPose = 'idle' | 'crouch' | 'jump' | 'land';
const PIG_POSES: readonly PigPose[] = ['idle', 'crouch', 'jump', 'land'];

/**
 * Manages the static-PNG creature companions attached to bosses:
 * - ROMA: Данте (Phase 1 bouncy husky) -> Данте Рагнарёк (Phase 2 Fenrir werewolf)
 * - DASHA: Нюся (ultra-fast springy hopping chinchilla)
 * - TROAKAR: Маскот 1С (unnatural convulsive glitching mascot)
 *
 * Uses cached Textures and SpriteAnimator — zero per-frame texture creation.
 */
export class CreatureCompanion {
  private readonly scene: Scene;
  private readonly effects: Effects;
  private readonly mesh: Mesh;
  private readonly mat: StandardMaterial;
  private readonly animator: SpriteAnimator;
  private readonly afterimages: AfterimageTrail;

  private texDante: Texture | null = null;
  private texRagnarok: Texture | null = null;
  private texNyusya: Texture | null = null;
  private texMascot1c: Texture | null = null;
  private readonly pigTextures = new Map<PigPose, Texture>();
  private pigState: 'idle' | 'windup' | 'airborne' | 'land' = 'idle';
  private pigTimer = 0;
  private pigFrom = new Vector3();
  private pigTarget = new Vector3();
  private pigRing?: Mesh;
  private pigRingMat?: StandardMaterial;
  private pigShadow?: Mesh;
  private pigShadowMat?: StandardMaterial;

  private kind: CompanionKind = 'none';
  private baseWidth = 2.6;
  private baseHeight = 2.3;
  private currentTex: Texture | null = null;
  private afterimageTint = new Color3(0.4, 0.9, 1.0);

  private x = 0;
  private z = 0;
  private vx = 0;
  private vz = 0;
  private active = false;
  private cooldown = 5.0;
  private phase2Active = false;
  private facing = 1;
  private runTime = 0;
  private baseY = 0;
  private leapLanded = false;
  private mascotBurstsLeft = 0;
  private mascotPauseTimer = 0;
  private mascotLungeTimer = 0;
  private contactCooldown = 0;
  private summonAnnounced = false;
  private farewellActive = false;
  private farewellTimer = 0;
  private farewellStartScale = 1;
  private mascotLeapTimer = 0;
  private mascotLeapCooldown = 2.6;
  private mascotLeapFromX = 0;
  private mascotLeapFromZ = 0;
  private mascotLeapToX = 0;
  private mascotLeapToZ = 0;
  onSummon?: () => void;
  onGiantSlam?: () => void;

  private readonly posOut = new Vector3();

  constructor(scene: Scene, effects: Effects) {
    this.scene = scene;
    this.effects = effects;

    this.mat = new StandardMaterial('companion_mat', scene);
    this.mat.diffuseColor = Color3.Black();
    this.mat.emissiveColor = new Color3(0.92, 0.92, 0.94);
    this.mat.specularColor = Color3.Black();
    this.mat.disableLighting = true;
    this.mat.useAlphaFromDiffuseTexture = true;
    this.mat.backFaceCulling = false;
    this.mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    this.mat.alphaCutOff = 0.08;

    this.mesh = MeshBuilder.CreatePlane('creatureCompanion', { width: 1, height: 1 }, scene);
    this.mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
    this.mesh.material = this.mat;
    this.mesh.isPickable = false;
    this.mesh.setEnabled(false);

    this.animator = new SpriteAnimator(SPRITE_PROFILES.dante);
    this.afterimages = new AfterimageTrail(3);
  }

  private getTex(which: 'dante' | 'ragnarok' | 'nyusya' | 'mascot1c'): Texture {
    if (which === 'dante') {
      if (!this.texDante) {
        this.texDante = new Texture(CREATURES.dante, this.scene);
        this.texDante.hasAlpha = true;
      }
      return this.texDante;
    }
    if (which === 'ragnarok') {
      if (!this.texRagnarok) {
        this.texRagnarok = new Texture(CREATURES.danteRagnarok, this.scene);
        this.texRagnarok.hasAlpha = true;
      }
      return this.texRagnarok;
    }
    if (which === 'nyusya') {
      if (!this.texNyusya) {
        this.texNyusya = new Texture(CREATURES.nyusya, this.scene);
        this.texNyusya.hasAlpha = true;
      }
      return this.texNyusya;
    }
    if (!this.texMascot1c) {
      this.texMascot1c = new Texture(CREATURES.mascot1c, this.scene);
      this.texMascot1c.hasAlpha = true;
    }
    return this.texMascot1c;
  }

  private getPigTex(pose: PigPose): Texture {
    let tex = this.pigTextures.get(pose);
    if (!tex) {
      tex = new Texture(assetPath('assets/creatures/madp1g_' + pose + '.webp'), this.scene,
        true, true, Texture.BILINEAR_SAMPLINGMODE);
      tex.hasAlpha = true;
      tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
      this.pigTextures.set(pose, tex);
    }
    return tex;
  }

  private initPigMarkers(): void {
    if (this.pigRing) return;
    this.pigRingMat = new StandardMaterial('madp1g_warning_mat', this.scene);
    this.pigRingMat.diffuseColor = Color3.Black();
    this.pigRingMat.emissiveColor = Color3.FromHexString('#ff52b8');
    this.pigRingMat.disableLighting = true;
    this.pigRingMat.alpha = 0.9;
    this.pigRing = MeshBuilder.CreateTorus('madp1g_landing_warning', { diameter: 2, thickness: .065, tessellation: 64 }, this.scene);
    this.pigRing.material = this.pigRingMat;
    this.pigRing.isPickable = false;
    this.pigRing.setEnabled(false);
    this.pigShadowMat = new StandardMaterial('madp1g_shadow_mat', this.scene);
    this.pigShadowMat.diffuseColor = Color3.Black();
    this.pigShadowMat.disableLighting = true;
    this.pigShadowMat.alpha = .44;
    this.pigShadow = MeshBuilder.CreateDisc('madp1g_shadow', { radius: 1.0, tessellation: 32 }, this.scene);
    this.pigShadow.material = this.pigShadowMat;
    this.pigShadow.rotation.x = Math.PI / 2;
    this.pigShadow.isPickable = false;
    this.pigShadow.setEnabled(false);
  }

  private hidePigMarkers(): void {
    this.pigRing?.setEnabled(false);
    this.pigShadow?.setEnabled(false);
  }

  private setTexture(tex: Texture, width: number, height: number): void {
    this.currentTex = tex;
    this.mat.diffuseTexture = tex;
    this.mat.emissiveTexture = tex;
    this.baseWidth = width;
    this.baseHeight = height;
  }

  configure(bossDef: BossDefinition): void {
    if (bossDef.hasDante) {
      this.kind = 'dante';
      this.setTexture(this.getTex('dante'), 3.9, 3.43);
      this.animator.setProfile(SPRITE_PROFILES.dante);
      this.afterimageTint = new Color3(0.32, 0.9, 1.0);
    } else if (bossDef.hasNyusya) {
      this.kind = 'nyusya';
      this.setTexture(this.getTex('nyusya'), 2.95, 2.84);
      this.animator.setProfile(SPRITE_PROFILES.nyusya);
      this.afterimageTint = new Color3(1.0, 0.56, 0.8);
    } else if (bossDef.hasMadp1g) {
      this.kind = 'madp1g';
      for (const pose of PIG_POSES) this.getPigTex(pose);
      this.initPigMarkers();
      this.setTexture(this.getPigTex('idle'), 3.8, 3.8);
      this.animator.setProfile(SPRITE_PROFILES.danteRagnarok);
      this.afterimageTint = new Color3(1.0, .30, .75);
    } else if (bossDef.hasMascot1c) {
      this.kind = 'mascot1c';
      this.setTexture(this.getTex('mascot1c'), 3.65, 3.8);
      this.animator.setProfile(SPRITE_PROFILES.mascot1c);
      this.afterimageTint = new Color3(1.0, 0.88, 0.25);
    } else {
      this.kind = 'none';
    }
    this.reset();
  }

  reset(): void {
    this.afterimages.clear();
    this.hidePigMarkers();
    this.pigState = 'idle';
    this.pigTimer = 0;
    this.animator.reset();
    this.mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
    this.active = false;
    this.phase2Active = false;
    this.leapLanded = false;
    this.contactCooldown = 0;
    this.runTime = 0;
    this.baseY = 0;
    this.facing = 1;
    this.mascotBurstsLeft = 0;
    this.mascotPauseTimer = 0;
    this.mascotLungeTimer = 0;
    this.mascotLeapTimer = 0;
    this.mascotLeapCooldown = 2.6;
    this.summonAnnounced = false;
    this.farewellActive = false;
    this.farewellTimer = 0;
    this.mesh.setEnabled(false);
    this.mat.emissiveColor = new Color3(0.92, 0.92, 0.94);

    if (this.kind === 'dante') {
      this.setTexture(this.getTex('dante'), 3.9, 3.43);
      this.animator.setProfile(SPRITE_PROFILES.dante);
      this.mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
      this.cooldown = 3.2;
    } else if (this.kind === 'nyusya') {
      this.cooldown = 2.8;
    } else if (this.kind === 'madp1g') {
      this.setTexture(this.getPigTex('idle'), 3.8, 3.8);
      this.cooldown = 2.4;
    } else if (this.kind === 'mascot1c') {
      this.cooldown = 3.0;
    } else {
      this.cooldown = 999;
    }
  }

  enterPhase2(bossX: number, bossZ: number): void {
    if (this.kind === 'madp1g') {
      this.phase2Active = true;
      this.active = true;
      this.pigState = 'idle';
      this.pigTimer = 0;
      this.cooldown = 2.1;
      this.baseY = 0;
      this.hidePigMarkers();
      this.afterimages.clear();
      [this.x, this.z] = this.clampToArena(bossX + (bossX > 0 ? -3.4 : 3.4), bossZ + 1.0, 2.2);
      this.setTexture(this.getPigTex('idle'), 3.8, 3.8);
      this.animator.reset();
      this.animator.setState('rage');
      this.animator.triggerImpactShake(.26, .35);
      this.mesh.setEnabled(true);
      return;
    }
    if (this.kind === 'mascot1c') {
      this.phase2Active = true;
      this.active = true;
      this.mascotLeapTimer = 0;
      this.mascotLeapCooldown = 2.0;
      this.x = bossX + 3.2;
      this.z = bossZ + 1.0;
      this.animator.setState('rage');
      this.animator.triggerImpactShake(0.32, 0.45);
      this.mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
      this.mesh.setEnabled(true);
      return;
    }
    if (this.kind !== 'dante') return;
    this.phase2Active = true;
    this.active = true;
    this.setTexture(this.getTex('ragnarok'), 3.5, 3.55);
    this.animator.setProfile(SPRITE_PROFILES.danteRagnarok);
    this.animator.reset();
    this.animator.setState('rage');
    this.animator.triggerImpactShake(0.26, 0.45);
    this.mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.mesh.setEnabled(true);
    this.x = bossX;
    this.z = bossZ;
    this.leapLanded = false;
  }

  getPosition(): Vector3 {
    this.posOut.set(this.x, this.baseY, this.z);
    return this.posOut;
  }

  setVisible(visible: boolean): void {
    this.mesh.setEnabled(visible);
    if (!visible) { this.afterimages.clear(); this.hidePigMarkers(); }
  }

  startFarewell(): boolean {
    if (this.kind !== 'dante') {
      this.setVisible(false);
      return false;
    }
    this.afterimages.clear();
    this.farewellActive = true;
    this.farewellTimer = 0;
    this.farewellStartScale = this.phase2Active ? 1.85 : 1.0;
    this.setTexture(this.getTex('dante'), 3.9, 3.43);
    this.animator.setProfile(SPRITE_PROFILES.dante);
    this.animator.reset();
    this.animator.setState('move');
    this.mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
    this.mesh.setEnabled(true);
    this.facing = 1;
    return true;
  }

  updateFarewell(dt: number): void {
    if (!this.farewellActive) return;
    this.afterimages.update(dt);
    this.farewellTimer += dt;
    const t = Math.min(1, this.farewellTimer / 1.0);
    const scale = this.farewellStartScale + (0.62 - this.farewellStartScale) * t;
    this.x += 7.2 * dt;
    this.z += 2.2 * dt;
    this.applyVisual(dt, 0.9, 6, false, 0, Math.max(0.45, scale));
    if (this.farewellTimer >= 2.1 || Math.abs(this.x) > 17) {
      this.farewellActive = false;
      this.mesh.setEnabled(false);
    }
  }

  private clampToArena(px: number, pz: number, margin = 1.55): [number, number] {
    const maxR = ARENA_CONFIG.radius - margin;
    const d = Math.hypot(px, pz);
    if (d > maxR && d > 0.001) {
      return [(px / d) * maxR, (pz / d) * maxR];
    }
    return [px, pz];
  }

  private applyVisual(
    dt: number,
    moveRatio: number,
    lateralVel: number,
    raging: boolean,
    extraHeight = 0,
    scaleMult = 1,
  ): void {
    const out = this.animator.update(dt, moveRatio, lateralVel, raging);
    const flip = out.glitchFlip ? -1 : 1;
    const sx = this.baseWidth * scaleMult * out.scaleX * this.facing * flip;
    const sy = this.baseHeight * scaleMult * out.scaleY;
    const centerY = this.baseHeight * scaleMult * 0.5 + extraHeight + out.offsetY;

    this.mesh.scaling.set(sx, sy, 1);
    this.mesh.position.set(this.x + out.offsetX, centerY, this.z);
    this.mesh.rotation.z = out.rotationZ;

    if (out.flashMix > 0.01) {
      Color3.LerpToRef(
        new Color3(0.92, 0.92, 0.94),
        new Color3(1.0, 0.98, 0.72),
        Math.min(1, out.flashMix),
        this.mat.emissiveColor,
      );
    } else {
      this.mat.emissiveColor.set(0.92, 0.92, 0.94);
    }

    if (out.shouldEmitAfterimage && this.mesh.isEnabled() && this.currentTex) {
      this.afterimages.spawn(
        this.scene,
        this.currentTex,
        this.mesh.position,
        this.baseWidth * scaleMult,
        this.baseHeight * scaleMult,
        out.scaleX * this.facing * flip,
        out.scaleY,
        out.rotationZ,
        this.afterimageTint,
        this.animator.getProfile().afterimageLifetime ?? 0.2,
        this.mesh.billboardMode,
        0.46,
      );
    }
  }

  update(
    dt: number,
    player: Player,
    bossPos: Vector3,
    bossPhase: 1 | 2,
    bossState: string,
    bossStateTimer: number,
    currentAttack: BossAttackDef,
    leapFrom: Vector3,
    landing: Vector3,
    addShake: (v: number) => void,
  ): void {
    this.afterimages.update(dt);
    this.contactCooldown = Math.max(0, this.contactCooldown - dt);
    if (this.kind === 'none') return;

    this.runTime += dt;

    if (this.kind === 'dante') {
      this.updateDante(
        dt,
        player,
        bossPos,
        bossPhase,
        bossState,
        bossStateTimer,
        currentAttack,
        leapFrom,
        landing,
        addShake,
      );
    } else if (this.kind === 'nyusya') {
      this.updateNyusya(dt, player, bossPhase, addShake);
    } else if (this.kind === 'mascot1c') {
      this.updateMascot1c(dt, player, bossPos, bossPhase, addShake);
    } else if (this.kind === 'madp1g') {
      this.updateMadp1g(dt, player, bossPos, bossPhase, bossState, addShake);
    }
  }

  private updateDante(
    dt: number,
    player: Player,
    bossPos: Vector3,
    bossPhase: 1 | 2,
    bossState: string,
    bossStateTimer: number,
    currentAttack: BossAttackDef,
    leapFrom: Vector3,
    landing: Vector3,
    addShake: (v: number) => void,
  ): void {
    if (bossPhase === 2 && this.phase2Active) {
      const growth = bossState === 'phaseTransition' ? Math.min(1, bossStateTimer / 1.35) : 1;
      const scale = 1 + 1.05 * growth;
      const leap = currentAttack.type === 'radialWave' && Boolean(currentAttack.fenrir);
      let extraHeight = 0;

      if (leap && bossState === 'attack') {
        if (bossStateTimer <= dt * 2 && !this.leapLanded) {
          this.animator.triggerAttack(landing.x - leapFrom.x >= 0 ? 1 : -1, 0.58);
          this.animator.enableAfterimages(0.54);
        }
        const t = Math.min(1, (bossStateTimer + dt) / 0.58);
        this.x = leapFrom.x + (landing.x - leapFrom.x) * t;
        this.z = leapFrom.z + (landing.z - leapFrom.z) * t;
        extraHeight = Math.sin(Math.PI * t) * 3.4;
        if (t >= 1 && !this.leapLanded) {
          this.leapLanded = true;
          this.animator.triggerSquash(1.36, 0.7, 0.24);
          this.animator.triggerImpactShake(0.32, 0.26);
          this.effects.spawnGroundShockwave(this.x, this.z, new Color3(0.28, 0.94, 1.0), 8.2, 0.56, true);
          this.effects.spawnImpactFlare(this.x, 1.4, this.z, new Color3(0.55, 1.0, 1.0), 4.6, 0.26);
          this.effects.spawnBurst(
            new Vector3(this.x, 0.6, this.z),
            new Color4(0.55, 1, 1, 1),
            new Color4(0.1, 0.6, 1, 0.7),
            26,
            8.5,
            0.48,
            0.34,
          );
          if (Math.hypot(player.pos.x - this.x, player.pos.z - this.z) < 2.45) {
            player.takeDamage(22, this.x, this.z, addShake, false, 2.3);
          }
          this.onGiantSlam?.();
          addShake(0.42);
        }
      } else {
        this.leapLanded = false;
        if (!(leap && bossState === 'telegraph')) {
          const follow = 1 - Math.exp(-dt * 4);
          const rawTx = (bossPos.x > 0 ? -3.8 : 3.8) + bossPos.x;
          const rawTz = bossPos.z + 1.2;
          const [tx, tz] = this.clampToArena(rawTx, rawTz, 1.8);
          this.x += (tx - this.x) * follow;
          this.z += (tz - this.z) * follow;
        }
      }

      const lookX = leap && bossState === 'attack' ? landing.x - leapFrom.x : player.pos.x - this.x;
      this.facing = lookX >= 0 ? 1 : -1;
      this.animator.setState('rage');
      this.applyVisual(dt, leap && bossState === 'attack' ? 1.1 : 0.35, this.facing * 5, true, extraHeight, scale);
      return;
    }

    // Phase 1 Dante: energetic bouncy husky run across the arena
    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.active = true;
        const fromLeft = Math.random() > 0.5;
        this.x = fromLeft ? -14.2 : 14.2;
        this.z = Math.max(-8.5, Math.min(8.5, player.pos.z + (Math.random() - 0.5) * 3.8));
        this.vx = fromLeft ? 13.0 : -13.0;
        this.vz = 0;
        this.facing = fromLeft ? 1 : -1;
        this.animator.setState('move');
        this.animator.enableAfterimages(0.5);
        this.mesh.setEnabled(true);
        if (!this.summonAnnounced) {
          this.summonAnnounced = true;
          this.onSummon?.();
        }
      }
      return;
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    if (this.contactCooldown <= 0 && Math.hypot(player.pos.x - this.x, player.pos.z - this.z) < 1.55) {
      const res = player.takeDamage(10, this.x, this.z, addShake);
      if (res !== 'ignored') this.contactCooldown = 0.9;
    }
    this.applyVisual(dt, 1.0, this.vx, false, 0, 1);

    if (Math.abs(this.x) > 16.0) {
      this.active = false;
      this.cooldown = 5.6;
      this.mesh.setEnabled(false);
    }
  }

  private updateNyusya(
    dt: number,
    player: Player,
    bossPhase: 1 | 2,
    addShake: (v: number) => void,
  ): void {
    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.active = true;
        const fromLeft = Math.random() > 0.5;
        this.x = fromLeft ? -14.2 : 14.2;
        this.z = Math.max(-8.2, Math.min(8.2, player.pos.z + (Math.random() - 0.5) * 4.2));
        const spd = bossPhase === 2 ? 19.0 : 15.5;
        this.vx = fromLeft ? spd : -spd;
        this.vz = 0;
        this.facing = fromLeft ? 1 : -1;
        this.animator.setState(bossPhase === 2 ? 'rage' : 'move');
        this.animator.enableAfterimages(0.45);
        this.mesh.setEnabled(true);
        if (!this.summonAnnounced) {
          this.summonAnnounced = true;
          this.onSummon?.();
        }
      }
      return;
    }

    this.x += this.vx * dt;
    this.z += Math.sin(this.runTime * 11) * (bossPhase === 2 ? 5.2 : 3.2) * dt;
    if (this.contactCooldown <= 0 && Math.hypot(player.pos.x - this.x, player.pos.z - this.z) < 1.35) {
      const res = player.takeDamage(9, this.x, this.z, addShake);
      if (res !== 'ignored') this.contactCooldown = 0.8;
    }
    this.applyVisual(dt, 1.35, this.vx, bossPhase === 2, 0, 1);

    if (Math.abs(this.x) > 16.0) {
      this.active = false;
      this.cooldown = bossPhase === 2 ? 3.5 : 4.8;
      this.mesh.setEnabled(false);
    }
  }

  private updateMadp1g(
    dt: number, player: Player, bossPos: Vector3, phase: 1 | 2, bossState: string,
    addShake: (v: number) => void,
  ): void {
    const giant = phase === 2;
    const scale = giant ? 1.75 : 1.0;
    const radius = giant ? 2.9 : 2.05;
    const windup = giant ? .66 : .76;
    const flight = giant ? .78 : .70;
    const peak = giant ? 5.9 : 3.6;
    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown > 0) return;
      this.active = true;
      [this.x, this.z] = this.clampToArena(bossPos.x + (bossPos.x > 0 ? -3.9 : 3.9), bossPos.z + 1.1, 2.2);
      this.cooldown = 1.25;
      this.pigState = 'idle';
      this.animator.setState('idle');
      this.mesh.setEnabled(true);
      if (!this.summonAnnounced) {
        this.summonAnnounced = true;
        this.onSummon?.();
      }
    }

    let pose: PigPose = 'idle';
    let height = 0;
    let speed = .12;
    this.pigTimer += dt;
    if (bossState === 'phaseTransition') {
      this.pigState = 'idle';
      this.pigTimer = 0;
      this.cooldown = 2.1;
      this.pigRing?.setEnabled(false);
    } else if (this.pigState === 'idle') {
      const [tx, tz] = this.clampToArena(bossPos.x + (bossPos.x > 0 ? -3.8 : 3.8), bossPos.z + 1.8, 2.0);
      const follow = 1 - Math.exp(-dt * 3);
      this.x += (tx - this.x) * follow;
      this.z += (tz - this.z) * follow;
      this.cooldown -= dt;
      // Do not start a new leap during a boss's active attack. A previous leap completes normally.
      if (this.cooldown <= 0 && (bossState === 'chase' || bossState === 'recovery')) {
        this.pigFrom.set(this.x, 0, this.z);
        const [lx, lz] = this.clampToArena(player.pos.x, player.pos.z, 1.8);
        this.pigTarget.set(lx, 0, lz);
        this.pigState = 'windup';
        this.pigTimer = 0;
        pose = 'crouch';
        this.animator.setState('idle');
        this.animator.triggerSquash(1.18, .83, windup);
      }
    } else if (this.pigState === 'windup') {
      pose = 'crouch';
      if (this.pigTimer >= windup) {
        this.pigState = 'airborne';
        this.pigTimer = 0;
        this.animator.triggerAttack(this.pigTarget.x - this.x >= 0 ? 1 : -1, flight);
        this.animator.enableAfterimages(flight);
        pose = 'jump';
      }
    } else if (this.pigState === 'airborne') {
      const t = Math.min(1, this.pigTimer / flight);
      this.x = this.pigFrom.x + (this.pigTarget.x - this.pigFrom.x) * t;
      this.z = this.pigFrom.z + (this.pigTarget.z - this.pigFrom.z) * t;
      height = Math.sin(Math.PI * t) * peak;
      pose = 'jump';
      speed = 1.2;
      if (t >= 1) {
        this.pigState = 'land';
        this.pigTimer = 0;
        pose = 'land';
        height = 0;
        this.pigRing?.setEnabled(false);
        this.animator.triggerSquash(1.4, .67, .3);
        this.animator.triggerImpactShake(.35, .29);
        this.effects.spawnGroundShockwave(this.x, this.z, new Color3(1, .24, .69), giant ? 9.5 : 6.4, .62, true);
        this.effects.spawnImpactFlare(this.x, 1.1, this.z, new Color3(1, .61, .86), giant ? 5.6 : 3.4, .28);
        this.effects.spawnBurst(new Vector3(this.x, .6, this.z),
          new Color4(1, .4, .82, 1), new Color4(.42, .24, 1, .8), giant ? 34 : 18, 8.5, .52, .35);
        if (Math.hypot(player.pos.x - this.x, player.pos.z - this.z) <= radius) {
          player.takeDamage(giant ? 23 : 14, this.x, this.z, addShake, false, giant ? 2.4 : 1.8);
        }
        this.onGiantSlam?.();
        addShake(giant ? .48 : .30);
      }
    } else {
      pose = 'land';
      if (this.pigTimer >= .36) {
        this.pigState = 'idle';
        this.pigTimer = 0;
        this.cooldown = giant ? 2.7 : 4.2;
        this.animator.setState(giant ? 'rage' : 'idle');
        pose = 'idle';
      }
    }

    // The source photograph faces screen-left. Flip only when traveling to the right.
    const look = this.pigState === 'airborne' || this.pigState === 'windup'
      ? this.pigTarget.x - this.pigFrom.x : player.pos.x - this.x;
    this.facing = look >= 0 ? -1 : 1;
    this.setTexture(this.getPigTex(pose), 3.8, 3.8);
    this.baseY = height;
    this.applyVisual(dt, speed, look, giant, height, scale);
    // All four atlases have the same baseline; landing marker and shadow stay on the floor.
    if (this.pigRing && this.pigRingMat) {
      const warned = this.pigState === 'windup' || this.pigState === 'airborne';
      this.pigRing.setEnabled(warned);
      if (warned) {
        this.pigRing.position.set(this.pigTarget.x, .085, this.pigTarget.z);
        this.pigRing.scaling.set(radius, .8, radius);
        this.pigRingMat.alpha = .58 + Math.sin(this.runTime * 6) * .22;
      }
    }
    if (this.pigShadow && this.pigShadowMat) {
      this.pigShadow.setEnabled(true);
      this.pigShadow.position.set(this.x, .04, this.z);
      const shadowScale = scale * (1.05 - .40 * Math.min(1, height / peak));
      this.pigShadow.scaling.set(shadowScale, shadowScale * .65, 1);
      this.pigShadowMat.alpha = .39 - .18 * Math.min(1, height / peak);
    }
  }

  private updateMascot1c(
    dt: number,
    player: Player,
    bossPos: Vector3,
    bossPhase: 1 | 2,
    addShake: (v: number) => void,
  ): void {
    // Phase 2: GIANT "1С: ПРЕДПРИЯТИЕ (ПРОБУЖДЁННЫЙ)" with heavy Fenrir-style leaps!
    if (bossPhase === 2 && this.phase2Active) {
      const scale = 2.05;
      let extraHeight = 0;
      if (this.mascotLeapTimer > 0) {
        this.mascotLeapTimer = Math.max(0, this.mascotLeapTimer - dt);
        const t = 1 - this.mascotLeapTimer / 0.62;
        this.x = this.mascotLeapFromX + (this.mascotLeapToX - this.mascotLeapFromX) * t;
        this.z = this.mascotLeapFromZ + (this.mascotLeapToZ - this.mascotLeapFromZ) * t;
        extraHeight = Math.sin(Math.PI * t) * 4.2;
        this.facing = this.mascotLeapToX - this.mascotLeapFromX >= 0 ? 1 : -1;
        this.applyVisual(dt, 1.2, this.facing * 7, true, extraHeight, scale);
        if (this.mascotLeapTimer <= 0) {
          this.animator.triggerSquash(1.42, 0.64, 0.28);
          this.animator.triggerImpactShake(0.36, 0.3);
          this.effects.spawnGroundShockwave(this.x, this.z, new Color3(1.0, 0.72, 0.18), 9.4, 0.62, true);
          this.effects.spawnImpactFlare(this.x, 1.6, this.z, new Color3(1.0, 0.9, 0.35), 5.2, 0.28);
          this.effects.spawnBurst(
            new Vector3(this.x, 0.7, this.z),
            new Color4(1, 0.88, 0.2, 1),
            new Color4(0.95, 0.22, 0.14, 0.85),
            30,
            9.2,
            0.54,
            0.42,
          );
          if (Math.hypot(player.pos.x - this.x, player.pos.z - this.z) < 2.85) {
            player.takeDamage(24, this.x, this.z, addShake, false, 2.4);
          }
          this.onGiantSlam?.();
          addShake(0.46);
          this.mascotLeapCooldown = 2.75;
        }
        return;
      }

      const follow = 1 - Math.exp(-dt * 3.6);
      const rawTx = (bossPos.x > 0 ? -4.0 : 4.0) + bossPos.x;
      const rawTz = bossPos.z + 1.1;
      const [tx, tz] = this.clampToArena(rawTx, rawTz, 2.0);
      this.x += (tx - this.x) * follow;
      this.z += (tz - this.z) * follow;
      this.facing = player.pos.x - this.x >= 0 ? 1 : -1;

      this.mascotLeapCooldown -= dt;
      if (this.mascotLeapCooldown <= 0) {
        this.mascotLeapFromX = this.x;
        this.mascotLeapFromZ = this.z;
        const [lx, lz] = this.clampToArena(player.pos.x, player.pos.z, 1.8);
        this.mascotLeapToX = lx;
        this.mascotLeapToZ = lz;
        this.mascotLeapTimer = 0.62;
        this.animator.triggerAttack(this.facing, 0.6);
        this.animator.enableAfterimages(0.56);
      }

      this.applyVisual(dt, 0.4, this.facing * 4, true, 0, scale);
      return;
    }

    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.active = true;
        const side = Math.random() > 0.5 ? 1 : -1;
        const [sx, sz] = this.clampToArena(bossPos.x + side * 6.5, bossPos.z - 2.0, 2.2);
        this.x = sx;
        this.z = sz;
        this.vx = 0;
        this.vz = 0;
        this.mascotBurstsLeft = bossPhase === 2 ? 4 : 3;
        this.mascotPauseTimer = bossPhase === 2 ? 0.55 : 0.8;
        this.mascotLungeTimer = 0;
        this.animator.setState('rage');
        this.mesh.setEnabled(true);
        if (!this.summonAnnounced) {
          this.summonAnnounced = true;
          this.onSummon?.();
        }
      }
      return;
    }

    if (this.mascotPauseTimer > 0) {
      this.mascotPauseTimer -= dt;
      this.facing = player.pos.x - this.x >= 0 ? 1 : -1;
      this.applyVisual(dt, 0.05, 0, true, 0, bossPhase === 2 ? 1.12 : 1.0);
      if (this.mascotPauseTimer <= 0) {
        if (this.mascotBurstsLeft <= 0) {
          this.active = false;
          this.cooldown = bossPhase === 2 ? 3.4 : 4.6;
          this.mesh.setEnabled(false);
          return;
        }
        this.mascotBurstsLeft -= 1;
        const dx = player.pos.x - this.x;
        const dz = player.pos.z - this.z;
        const len = Math.hypot(dx, dz) || 1;
        const spd = bossPhase === 2 ? 16.5 : 13.0;
        this.vx = (dx / len) * spd;
        this.vz = (dz / len) * spd;
        this.facing = this.vx >= 0 ? 1 : -1;
        this.mascotLungeTimer = 0.34;
        this.animator.triggerAttack(this.facing, 0.34);
        this.animator.enableAfterimages(0.32);
      }
    } else {
      this.mascotLungeTimer -= dt;
      const [nx, nz] = this.clampToArena(this.x + this.vx * dt, this.z + this.vz * dt, 1.5);
      this.x = nx;
      this.z = nz;
      this.applyVisual(dt, 1.1, this.vx, true, 0, bossPhase === 2 ? 1.12 : 1.0);
      if (this.mascotLungeTimer <= 0) {
        this.mascotPauseTimer = bossPhase === 2 ? 0.5 : 0.72;
        this.vx = 0;
        this.vz = 0;
      }
    }

    if (this.contactCooldown <= 0 && Math.hypot(player.pos.x - this.x, player.pos.z - this.z) < 1.5) {
      const res = player.takeDamage(11, this.x, this.z, addShake);
      if (res !== 'ignored') this.contactCooldown = 0.85;
    }
  }

  dispose(): void {
    this.afterimages.dispose();
    this.texDante?.dispose();
    this.texRagnarok?.dispose();
    this.texNyusya?.dispose();
    this.texMascot1c?.dispose();
    for (const tex of this.pigTextures.values()) tex.dispose();
    this.pigTextures.clear();
    this.pigRing?.dispose(); this.pigRingMat?.dispose();
    this.pigShadow?.dispose(); this.pigShadowMat?.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}
