import {
  Color3,
  Color4,
  DynamicTexture,
  Engine,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { ARENA_CONFIG } from '../config/arena';
import { ASSETS, BODIES, assetPath } from '../config/assets';
import { LiOrcs } from './LiOrcs';
import { GelyaSun } from './GelyaSun';
import { BOSS_ROSTER, type BossAttackDef, type BossDefinition } from '../config/bosses';
import { BOSS_CONFIG } from '../config/entities';
import type { LevelConfig } from '../config/levels';
import {
  ANEKIM_SPRITES, MIRROR_ART, TAROT_ART, loadAnekimSprite, glamourFrameUrl, type AnekimSprite,
} from './AnekimArt';
import type { AudioManager } from './AudioManager';
import { BillboardSprite } from './BillboardSprite';
import { CreatureCompanion } from './CreatureCompanion';
import { DockSurge, DOCK_SURGE_ATTACK_END } from './DockSurge';
import { KineticYarnBall } from './KineticYarnBall';
import { stepUvFrame, type Effects } from './Effects';
import type { Player } from './Player';
import { makeMissile, type Special, ESYA_BAGS, loadEsyaSprite, type EsyaSprite } from './FinaleArt';
import { PuppetRig } from './PuppetRig';
import { SPRITE_PROFILES } from './SpriteAnimator';

type BossState = 'chase' | 'telegraph' | 'attack' | 'recovery' | 'phaseTransition' | 'heal';

interface Projectile {
  kind?: Special | 'powderOrb' | 'creeper';
  returns?: boolean;
  sprite: BillboardSprite | null;
  mesh: Mesh | null;
  mat: StandardMaterial | null;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  age: number;
  spin: number;
  color: Color3;
}

interface CrescentWave {
  mesh: Mesh;
  mat: StandardMaterial;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  speed: number;
  width: number;
  damage: number;
  dist: number;
  hasHitPlayer: boolean;
}

interface RadialWave {
  ring: Mesh;
  mat: StandardMaterial;
  ox: number;
  oz: number;
  radius: number;
  maxRadius: number;
  speed: number;
  damage: number;
  hasHitPlayer: boolean;
}

interface HazardZone {
  mesh: Mesh;
  mat: StandardMaterial;
  x: number;
  z: number;
  radius: number;
  length: number;
  angle: number;
  shape: 'circle' | 'strip' | 'mayo' | 'thread';
  damage: number;
  slowFactor?: number;
  remaining: number;
  warmup: number;
  tickTimer: number;
}

interface Orbital {
  mesh: Mesh;
  mat: StandardMaterial;
  angle: number;
  launched: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  damage: number;
  age: number;
}

interface GhostFX {
  mesh: Mesh;
  mat: StandardMaterial;
  age: number;
  duration?: number;
  alpha?: number;
  grow?: boolean;
}

function drawYarnTex(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('yarn_tex', { width: 64, height: 64 }, scene, false);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#ff5c8a';
  ctx.strokeStyle = '#6e1934';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(32, 32, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#ffcf4d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0.2, Math.PI * 1.4);
  ctx.stroke();
  ctx.strokeStyle = '#4de0b2';
  ctx.beginPath();
  ctx.arc(30, 34, 10, 1.5, Math.PI * 2.1);
  ctx.stroke();
  tex.update(true);
  return tex;
}

/**
 * Shared universal Boss controller powering all 5 unique bosses:
 * ROMA, DASHA, TROAKAR, ANEKIM, and GOGNITOG using reusable attack primitives.
 */
export class Boss {
  readonly sprite: PuppetRig;
  readonly pos = new Vector3();

  def: BossDefinition = BOSS_ROSTER[0];
  maxHp: number = BOSS_CONFIG.maxHp;
  hp: number = BOSS_CONFIG.maxHp;
  phase: 1 | 2 = 1;
  recentDamage = 0;
  recentDamageTimer = 0;

  private readonly scene: Scene;
  private readonly effects: Effects;
  private readonly audio: AudioManager;
  private readonly crescentTex: Texture;
  private readonly specialTextures=new Map<string,Texture>();
  private readonly landing=Vector3.Zero();
  private readonly leapFrom=Vector3.Zero();
  private readonly yarnTex: DynamicTexture;
  private readonly anekimTextures = new Map<AnekimSprite, Texture>();
  private readonly flourishMesh: Mesh;
  private readonly flourishMat: StandardMaterial;
  private flourishTimer = 0;
  onGlamourHit?: () => void;

  private state: BossState = 'chase';
  private stateTimer = 0;
  private attackCooldown = 1.4;
  private contactCooldown = 0;
  private winceTimer = 0;
  private jetParticleTimer = 0;

  private currentAttack: BossAttackDef;
  private attackBag: BossAttackDef[] = [];
  private telegraphDuration = 0.8;
  private attackDuration = 0.4;
  private recoveryDuration = 0.65;

  private hoverHeight = 0;
  private time = 0;
  private phaseSwapped = false;
  private dockSurge: DockSurge | null = null;
  private dockSurgeCooldown = 6.5;
  private gelyaSurgeIdx = 0;
  private aimAngle = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private dashFeintSwitched = false;
  private ghostTimer = 0;
  private comboHitsDone = 0;
  private comboTickTimer = 0;
  private orbitalLaunchTimer = 0;
  private orbitalLaunched = 0;
  private ringsSpawned = 0;
  private ringTimer = 0;

  private readonly projectiles: Projectile[] = [];
  private readonly crescents: CrescentWave[] = [];
  private readonly radials: RadialWave[] = [];
  private readonly hazards: HazardZone[] = [];
  private readonly orbitals: Orbital[] = [];
  private readonly ghosts: GhostFX[] = [];
  private readonly telegraphs: { mesh: Mesh; mat: StandardMaterial }[] = [];

  private readonly beamRoot: TransformNode;
  private readonly beamMesh: Mesh;
  private readonly beamMat: StandardMaterial;
  private readonly beamTelMesh: Mesh;
  private readonly beamTelMat: StandardMaterial;
  private beamAngle = 0;
  private gelyaSun: GelyaSun | null = null;
  private liOrcs: LiOrcs | null = null;
  private beamStartAngle = 0;
  private beamTickTimer = 0;

  private readonly companion: CreatureCompanion;
  private readonly yarnBall: KineticYarnBall;
  private bannerText = '';
  private bannerTimer = 0;
  private deathTimer = 0;
  private deathThudDone = false;
  private deathBurstStage = 0;
  private knockVx = 0;
  private knockVz = 0;
  private healsUsed = 0;
  private healDamageTaken = 0;
  private healSparkleTimer = 0;
  private readonly healRing: Mesh;
  private readonly healRingMat: StandardMaterial;
  private readonly beamRibbonH: Mesh;
  private readonly beamRibbonV: Mesh;
  private readonly beamRibbonMat: StandardMaterial;
  private readonly beamRibbonTex: Texture;
  private readonly beamTelTex: Texture;
  private readonly orbSheetTex: Texture;
  private readonly beamMuzzle: Mesh;
  private readonly beamMuzzleMat: StandardMaterial;

  constructor(scene: Scene, effects: Effects, audio: AudioManager) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;

    this.crescentTex = effects.getCrescentTexture();
    this.yarnTex = drawYarnTex(scene);
    this.flourishMat = new StandardMaterial('flourishMat', scene);
    this.flourishMat.diffuseColor = Color3.Black();
    this.flourishMat.emissiveColor = Color3.White();
    this.flourishMat.disableLighting = true;
    this.flourishMat.useAlphaFromDiffuseTexture = true;
    this.flourishMat.backFaceCulling = false;
    this.flourishMat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    this.flourishMesh = MeshBuilder.CreatePlane('anekimFlourish', { width: 2.9, height: 2.9 }, scene);
    this.flourishMesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.flourishMesh.material = this.flourishMat;
    this.flourishMesh.setEnabled(false);

    this.currentAttack = this.def.attacks[0];

    this.sprite = new PuppetRig(scene, {
      name: 'boss',
      bodyStyle: this.def.body,
      faceSheetPath: this.def.face,
      staticFace: this.def.staticFace,
      bodyWidth: 4.6,
      bodyHeight: 4.6,
      headSize: this.def.headSize,
      headOffsetY: this.def.headOffsetY,
      shadowRadius: 1.65,
      emissiveTint: new Color3(0.84, 0.82, 0.8),
    });

    // Beam rig (3-layer LoL laser: outer cylinder + crossed animated 8-frame plasma ribbons + muzzle flare)
    this.beamRoot = new TransformNode('beamRoot', scene);
    this.beamMat = effects.createEmissiveMaterial('beamMat', new Color3(1, 0.42, 0.14), 0.34);
    this.beamMat.alphaMode = Engine.ALPHA_ADD;
    this.beamMesh = MeshBuilder.CreateCylinder(
      'energyBeam',
      { diameter: 1.55, height: 24, tessellation: 12 },
      scene,
    );
    this.beamMesh.rotation.x = Math.PI / 2;
    this.beamMesh.position.z = 12;
    this.beamMesh.position.y = 1.3;
    this.beamMat.backFaceCulling=true;
    this.beamMesh.material = this.beamMat;
    this.beamMesh.parent = this.beamRoot;
    this.beamMesh.setEnabled(false);

    this.beamRibbonTex = effects.getBeamSheetTexture().clone();
    this.beamRibbonTex.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.beamRibbonTex.wrapV = Texture.CLAMP_ADDRESSMODE;
    stepUvFrame(this.beamRibbonTex, 0, 2, 4);
    this.beamRibbonMat = effects.createAdditiveMaterial(
      'beamRibbonMat',
      this.beamRibbonTex,
      new Color3(1, 0.72, 0.32),
      1.0,
    );
    this.beamRibbonH = MeshBuilder.CreatePlane('beamRibbonH', { width: 24, height: 2.35 }, scene);
    this.beamRibbonH.rotation.y = Math.PI / 2;
    this.beamRibbonH.rotation.x = Math.PI / 2;
    this.beamRibbonH.position.set(0, 1.3, 12);
    this.beamRibbonH.material = this.beamRibbonMat;
    this.beamRibbonH.parent = this.beamRoot;
    this.beamRibbonH.setEnabled(false);

    this.beamRibbonV = MeshBuilder.CreatePlane('beamRibbonV', { width: 24, height: 2.35 }, scene);
    this.beamRibbonV.rotation.y = Math.PI / 2;
    this.beamRibbonV.position.set(0, 1.3, 12);
    this.beamRibbonV.material = this.beamRibbonMat;
    this.beamRibbonV.parent = this.beamRoot;
    this.beamRibbonV.setEnabled(false);

    this.beamMuzzleMat = effects.createAdditiveMaterial(
      'beamMuzzleMat',
      effects.getFlareTexture(),
      new Color3(1, 0.85, 0.48),
      1.0,
    );
    this.beamMuzzle = MeshBuilder.CreatePlane('beamMuzzle', { size: 4.2 }, scene);
    this.beamMuzzle.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.beamMuzzle.position.set(0, 1.3, 1.2);
    this.beamMuzzle.material = this.beamMuzzleMat;
    this.beamMuzzle.parent = this.beamRoot;
    this.beamMuzzle.setEnabled(false);

    this.beamTelTex = effects.getBeamCoreTexture().clone();
    this.beamTelTex.wrapU = Texture.WRAP_ADDRESSMODE;
    this.beamTelTex.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.beamTelTex.uScale = 2.8;
    this.beamTelMat = effects.createAdditiveMaterial(
      'beamTelMat',
      this.beamTelTex,
      new Color3(1, 0.28, 0.16),
      0.75,
    );
    this.beamTelMesh = MeshBuilder.CreatePlane('beamTel', { width: 24, height: 1.55 }, scene);
    this.beamTelMesh.rotation.x = Math.PI / 2;
    this.beamTelMesh.rotation.y = Math.PI / 2;
    this.beamTelMesh.position.z = 12;
    this.beamTelMesh.position.y = 0.08;
    this.beamTelMesh.material = this.beamTelMat;
    this.beamTelMesh.parent = this.beamRoot;
    this.beamTelMesh.setEnabled(false);

    this.orbSheetTex = effects.getOrbSheetTexture().clone();
    this.orbSheetTex.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.orbSheetTex.wrapV = Texture.CLAMP_ADDRESSMODE;
    stepUvFrame(this.orbSheetTex, 0, 4, 2);

    // Interruptible boss heal aura ring (ornate emerald-gold lotus mandala)
    this.healRingMat = effects.createAdditiveMaterial(
      'bossHealRingMat',
      effects.getHealLotusTexture(),
      new Color3(0.42, 1.0, 0.68),
      0.95,
    );
    this.healRing = MeshBuilder.CreatePlane('bossHealRing', { size: 5.6 }, scene);
    this.healRing.rotation.x = Math.PI / 2;
    this.healRing.material = this.healRingMat;
    this.healRing.isPickable = false;
    this.healRing.setEnabled(false);

    // Creature companions (Данте / Рагнарёк, Нюся, Маскот 1С)
    this.companion = new CreatureCompanion(scene, effects);
    this.companion.onSummon = () => {
      if (this.def.summonBanner && this.phase === 1) {
        this.showBanner(this.def.summonBanner, 3.0);
      }
    };
    this.companion.onGiantSlam = () => {
      this.audio.playGiantSlam();
    };
    this.yarnBall = new KineticYarnBall(scene, effects, audio);

    this.configure(BOSS_ROSTER[0], 1.0);
  }

  private anekimTexture(name: AnekimSprite): Texture {
    let tex = this.anekimTextures.get(name);
    if (!tex) {
      tex = loadAnekimSprite(this.scene, name);
      this.anekimTextures.set(name, tex);
    }
    return tex;
  }

  private esyaTexture(name: EsyaSprite): Texture {
    let tex = this.specialTextures.get(name);
    if (!tex) { tex = loadEsyaSprite(this.scene, name); this.specialTextures.set(name, tex); }
    return tex;
  }

  private showFlourish(name: AnekimSprite, duration: number): void {
    this.showProp(this.anekimTexture(name), duration);
  }

  private showProp(tex: Texture, duration: number): void {
    this.flourishMat.diffuseTexture = this.flourishMat.emissiveTexture = tex;
    const side = Math.sin(this.aimAngle) >= 0 ? 1 : -1;
    this.flourishMesh.position.set(this.pos.x + side * 2.1, 2.5, this.pos.z - 0.15);
    this.flourishMesh.setEnabled(true);
    this.flourishTimer = duration;
  }

  private spawnMirrorStrike(dirX: number, dirZ: number, range: number, hit: number): void {
    const tex = this.def.id === 'esya' ? this.esyaTexture('juicy_slash') : this.anekimTexture(MIRROR_ART[Math.min(hit - 1, 2)]);
    const mat = new StandardMaterial('mirrorStrikeMat', this.scene);
    mat.diffuseTexture = mat.emissiveTexture = tex;
    mat.diffuseColor = Color3.Black();
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    const mesh = MeshBuilder.CreatePlane('mirrorStrike' + hit, { size: range * 1.65 }, this.scene);
    mesh.rotation.x = Math.PI / 2;
    mesh.rotation.y = Math.atan2(dirX, dirZ) - Math.PI / 2 + (hit === 1 ? -0.3 : hit === 2 ? 0.3 : 0);
    mesh.position.set(this.pos.x + dirX * (range * 0.36), 1.1, this.pos.z + dirZ * (range * 0.36));
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.scaling.set(0.82, 0.82, 1);
    this.ghosts.push({ mesh, mat, age: 0, duration: 0.28, alpha: 1, grow: true });
  }

  private showBanner(text: string, duration = 2.9): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  getEventBanner(): string {
    return this.bannerTimer > 0 ? this.bannerText : '';
  }

  private surgeBanner(): string {
    if (this.def.id === 'gelya') {
      const names = ['ОНЕЖСКИЙ ПРИБОЙ', 'ЛАСКОВАЯ ВОЛНА', 'СОЛНЕЧНЫЙ ПЛЕСК'];
      return names[this.gelyaSurgeIdx++ % names.length];
    }
    return 'МЁРТВЫЙ ПРИЛИВ';
  }

  configureForLevel(level: LevelConfig, bossDef: BossDefinition): void {
    if ((bossDef.id === 'nastasya' && level.id === 'doom_dock') || (bossDef.id === 'gelya' && level.id === 'onega_solar')) {
      this.dockSurge ??= new DockSurge(this.scene, this.audio);
    } else {
      this.dockSurge?.dispose();
      this.dockSurge = null;
    }
    this.configure(bossDef, level.hpMult);
  }

  configure(bossDef: BossDefinition, hpMult = 1): void {
    this.def = bossDef;
    if (bossDef.id === 'esya') { for (const name of [...ESYA_BAGS, 'juicy_slash'] as const) this.esyaTexture(name); }
    this.flourishMesh.scaling.setAll(bossDef.id === 'esya' ? 0.77 : 1);
    if (bossDef.id === 'anekim') {
      // Only fetch the new art upon entering Anekim's fight, before the intro ends.
      for (const name of ANEKIM_SPRITES) this.anekimTexture(name);
      const frame = new Image();
      frame.src = glamourFrameUrl();
    }
    this.maxHp = Math.round(bossDef.maxHp * hpMult);
    this.sprite.setFaceSheet(bossDef.face, Boolean(bossDef.staticFace));
    this.sprite.setBodyStyle(bossDef.body, bossDef.scale, bossDef.headSize, bossDef.headOffsetY);
    this.sprite.setGelyaRig(bossDef.id==='li' ? assetPath('assets/secret/li/body.webp') : bossDef.id==='gelya' ? assetPath('assets/secret/gel/rig.webp') : null, bossDef.id==='li');
    this.liOrcs?.dispose(); this.liOrcs = bossDef.id==='li' ? new LiOrcs(this.scene) : null;
    this.gelyaSun?.dispose(); this.gelyaSun = bossDef.id==='gelya' ? new GelyaSun(this.scene) : null;
    this.sprite.setAnimProfile(bossDef.id === 'gognitog' ? SPRITE_PROFILES.gognitog : SPRITE_PROFILES.bossDefault);
    this.sprite.setAfterimageTint(Color3.FromHexString(bossDef.accent));
    this.companion.configure(bossDef);
    this.reset();
  }

  applyPhaseSkipMercy(): void {
    this.hp = Math.round(this.maxHp * 0.55);
    this.healsUsed = (this.def.healCharges ?? 0) > 1 ? 1 : 0;
  }

  getDisplayName(): string {
    return this.phase === 2 ? this.def.phase2Title : this.def.title;
  }

  isDead(): boolean {
    return this.hp <= 0;
  }

  isTransitioning(): boolean {
    return this.state === 'phaseTransition';
  }

  reset(): void {
    this.clearHazards();
    this.hp = this.maxHp;
    this.phase = 1;
    this.phaseSwapped = false;
    this.hoverHeight = 0;
    this.recentDamage = 0;
    this.recentDamageTimer = 0;
    this.winceTimer = 0;
    this.pos.set(BOSS_CONFIG.startPos.x, 0, BOSS_CONFIG.startPos.z);

    this.sprite.setFlyingHeadMode(false);
    this.sprite.setExtraHeight(0);
    this.sprite.setManualTilt(0);
    this.sprite.setAlpha(1);
    this.sprite.setVisible(true);
    this.sprite.setPosition(this.pos.x, this.pos.z);
    this.sprite.setPose('idle');
    this.sprite.setExpression((this.def.id === 'esya' || this.def.id === 'nastasya') ? 'neutral' : 'angry');

    this.state = 'chase';
    this.stateTimer = 0;
    this.attackCooldown = 1.4;
    this.contactCooldown = 0;
    this.attackBag = [];
    this.currentAttack = this.def.attacks[0];
    this.bannerText = '';
    this.bannerTimer = 0;
    this.deathTimer = 0;
    this.deathThudDone = false;
    this.deathBurstStage = 0;
    this.knockVx = 0;
    this.knockVz = 0;
    this.healsUsed = 0;
    this.healDamageTaken = 0;
    this.healSparkleTimer = 0;
    this.healRing.setEnabled(false);
    this.sprite.animator.reset();
    this.sprite.clearAfterimages();
    this.companion.reset();
    this.sprite.setLiBlue(false);
    this.liOrcs?.reset();
    this.yarnBall.reset();
  }

  private clearTelegraphs(): void {
    for (const t of this.telegraphs) {
      t.mesh.dispose();
      t.mat.dispose();
    }
    this.telegraphs.length = 0;
  }

  clearHazards(): void {
    this.dockSurge?.clear();
    this.dockSurgeCooldown = 6.5;
    this.gelyaSun?.clear();
    this.clearTelegraphs();
    for (const p of this.projectiles) {
      p.sprite?.dispose();
      p.mesh?.dispose();
      p.mat?.dispose();
    }
    this.projectiles.length = 0;
    for (const c of this.crescents) {
      c.mesh.dispose();
      c.mat.dispose();
    }
    this.crescents.length = 0;
    for (const r of this.radials) {
      r.ring.dispose();
      r.mat.dispose();
    }
    this.radials.length = 0;
    for (const h of this.hazards) {
      h.mesh.dispose();
      h.mat.dispose();
    }
    this.hazards.length = 0;
    for (const o of this.orbitals) {
      o.mesh.dispose();
      o.mat.dispose();
    }
    this.orbitals.length = 0;
    for (const g of this.ghosts) {
      g.mesh.dispose();
      g.mat.dispose();
    }
    this.ghosts.length = 0;
    this.beamMesh.setEnabled(false);
    this.beamRibbonH.setEnabled(false);
    this.beamRibbonV.setEnabled(false);
    this.beamMuzzle.setEnabled(false);
    this.beamTelMesh.setEnabled(false);
    this.flourishMesh.setEnabled(false);
    this.flourishTimer = 0;
    this.healRing.setEnabled(false);
    this.yarnBall.reset();
  }

  canHitLiOrc(x:number,z:number,r:number):boolean { return this.liOrcs?.canHit(x,z,r) ?? false; }
  hitLiOrc(x:number,z:number,r:number,damage:number,shake:(v:number)=>void):boolean {
    if(!this.liOrcs?.hit(x,z,r))return false;
    this.takeDamage(Math.max(1,Math.round(damage*.35)),shake,false,true);
    return true;
  }

  takeDamage(amount: number, addShake: (v: number) => void, isHeavy = false, quiet = false): boolean {
    if (this.isDead()) return false;
    if (this.state === 'phaseTransition') {
      this.sprite.atlas.block();
      this.audio.play('block');
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.recentDamage = this.recentDamageTimer > 0 ? this.recentDamage + amount : amount;
    this.recentDamageTimer = 1.1;
    this.winceTimer = 0.24;

    this.sprite.flash(new Color3(1, 0.92, 0.78), isHeavy ? 0.16 : 0.1);
    this.sprite.animator.triggerDamage(-1, isHeavy ? 0.28 : 0.2);
    this.sprite.animator.triggerImpactShake(isHeavy ? 0.24 : 0.14, isHeavy ? 0.2 : 0.14);
    this.sprite.triggerSquash(isHeavy ? 1.24 : 1.12, isHeavy ? 0.82 : 0.92, isHeavy ? 0.18 : 0.1);
    this.sprite.setExpression('wince');

    if (!quiet) {
      this.effects.spawnImpactFlare(
        this.pos.x,
        1.9 + this.hoverHeight * 0.6,
        this.pos.z,
        new Color3(1.0, 0.88, 0.42),
        isHeavy ? 4.2 : 2.6,
        isHeavy ? 0.26 : 0.18,
      );
      this.effects.spawnBurst(
        new Vector3(this.pos.x, 1.8 + this.hoverHeight, this.pos.z),
        new Color4(1, 0.84, 0.35, 1),
        new Color4(1, 0.32, 0.12, 0.9),
        isHeavy ? 24 : 14,
        isHeavy ? 8 : 6.4,
        isHeavy ? 0.48 : 0.36,
        0.36,
      );
      this.audio.play(isHeavy ? 'heavyHit' : 'lightHit');
      addShake(isHeavy ? 0.3 : 0.16);
    } else {
      this.audio.play('lightHit');
    }

    // Counterplay: hitting boss for >=55 dmg during its heal cast interrupts it & staggers!
    if (this.state === 'heal' && this.hp > 0) {
      this.healDamageTaken += amount;
      if (this.healDamageTaken >= 55) {
        this.healRing.setEnabled(false);
        if (this.def.id === 'anekim') { this.flourishMesh.setEnabled(false); this.flourishTimer = 0; }
        this.state = 'recovery';
        this.stateTimer = 0;
        this.recoveryDuration = 0.85;
        this.showBanner('ЛЕЧЕНИЕ ПРЕРВАНО! +ОГЛУШЕНИЕ', 2.0);
        this.sprite.setExpression('shocked');
        this.sprite.flash(new Color3(1.0, 0.42, 0.18), 0.32);
        this.sprite.triggerSquash(1.36, 0.68, 0.3);
        this.sprite.animator.triggerImpactShake(0.34, 0.36);
        this.effects.spawnGroundShockwave(this.pos.x, this.pos.z, new Color3(1.0, 0.78, 0.28), 11.0, 0.65, true);
        this.effects.spawnImpactFlare(this.pos.x, 2.0 + this.hoverHeight, this.pos.z, new Color3(1.0, 0.92, 0.42), 5.2, 0.32);
        this.effects.spawnBurst(
          new Vector3(this.pos.x, 2.0 + this.hoverHeight, this.pos.z),
          new Color4(1.0, 0.9, 0.3, 1),
          new Color4(1.0, 0.28, 0.1, 0.9),
          32,
          9.5,
          0.56,
          0.5,
        );
        this.audio.playHealBreak();
        addShake(0.46);
      }
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * BOSS_CONFIG.phase2Threshold) {
      this.startPhaseTransition(addShake);
    }
    return true;
  }

  /** Apply directional knockback impulse to the boss from sword swings or gun hits. */
  applyKnockback(fromX: number, fromZ: number, force: number): void {
    if (this.isDead() || this.state === 'phaseTransition') return;
    const dx = this.pos.x - fromX;
    const dz = this.pos.z - fromZ;
    const dist = Math.hypot(dx, dz) || 1;
    this.knockVx += (dx / dist) * force;
    this.knockVz += (dz / dist) * force;
    const maxKb = 14;
    const len = Math.hypot(this.knockVx, this.knockVz);
    if (len > maxKb) {
      this.knockVx = (this.knockVx / len) * maxKb;
      this.knockVz = (this.knockVz / len) * maxKb;
    }
  }

  /**
   * Player projectile / melee collision with boss projectiles:
   * - Sword swings cleave & bounce boss projectiles away with spark flares!
   * - Bullets shatter/knock back boss projectiles mid-flight!
   */
  deflectProjectiles(
    hitX: number,
    hitZ: number,
    hitRadius: number,
    fromX: number,
    fromZ: number,
    isMelee: boolean,
    addShake: (v: number) => void,
  ): boolean {
    let hitAny = false;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.age < 0) continue;
      if (Math.hypot(p.x - hitX, p.z - hitZ) <= p.radius + hitRadius) {
        hitAny = true;
        this.effects.spawnImpactFlare(p.x, 1.0, p.z, p.color, isMelee ? 2.4 : 1.5, 0.18);
        this.effects.spawnBurst(
          new Vector3(p.x, 0.9, p.z),
          new Color4(p.color.r, p.color.g, p.color.b, 1),
          new Color4(1, 0.95, 0.72, 0.9),
          isMelee ? 10 : 6,
          7.0,
          0.32,
          0.24,
        );
        if (isMelee && p.kind !== 'statue') {
          const dx = p.x - fromX;
          const dz = p.z - fromZ;
          const d = Math.hypot(dx, dz) || 1;
          const spd = Math.hypot(p.vx, p.vz) * 1.15;
          p.vx = (dx / d) * spd;
          p.vz = (dz / d) * spd;
          p.age = Math.max(p.age, 1.2);
          this.effects.spawnGroundShockwave(p.x, p.z, new Color3(0.45, 0.94, 1.0), 3.6, 0.28, false);
          this.audio.playParryDeflect();
          addShake(0.14);
        } else {
          p.sprite?.dispose();
          p.mesh?.dispose();
          p.mat?.dispose();
          this.projectiles.splice(i, 1);
          this.audio.play('lightHit');
        }
        if (!isMelee) break;
      }
    }
    return hitAny;
  }

  private startPhaseTransition(addShake: (v: number) => void): void {
    this.phase = 2;
    this.state = 'phaseTransition';
    this.stateTimer = 0;
    this.clearHazards();
    this.attackBag = [];
    if (this.def.phase2Banner) {
      this.showBanner(this.def.phase2Banner, 3.2);
    }
    if (this.dockSurge) {
      this.dockSurge.start();
      this.dockSurgeCooldown = 6.5;
      this.showBanner(this.surgeBanner(), 3.2);
    }
    this.companion.enterPhase2(this.pos.x, this.pos.z);
    if (this.def.id === 'dasha') {
      this.yarnBall.activate(this.pos.x, this.pos.z, 0, -6);
    }
    this.sprite.animator.setState('rage');
    this.sprite.animator.triggerImpactShake(0.28, 0.4);
    this.sprite.setExpression('shocked');
    this.sprite.triggerSquash(1.38, 0.7, 0.45);
    this.audio.play('phase2');
    addShake(0.6);
    this.effects.spawnGroundShockwave(this.pos.x, this.pos.z, Color3.FromHexString(this.def.accent), 12.0, 0.72, true);
    this.effects.spawnImpactFlare(this.pos.x, 2.2, this.pos.z, new Color3(1.0, 0.9, 0.48), 5.8, 0.34);
    this.effects.spawnBurst(
      new Vector3(this.pos.x, 2.2, this.pos.z),
      new Color4(1, 0.72, 0.18, 1),
      new Color4(0.95, 0.18, 0.1, 0.9),
      38,
      10,
      0.65,
      0.8,
      -2,
    );
  }

  private pickNextAttack(): BossAttackDef {
    if (this.attackBag.length === 0) {
      const finale=this.phase===2 && this.def.finale;
      this.attackBag = finale
        ? [...finale,this.def.attacks[Math.floor(Math.random()*this.def.attacks.length)]]
        : [...this.def.attacks].sort(() => Math.random() - 0.5);
    }
    return this.attackBag.shift()!;
  }

  warning():string {
    if (this.state === 'heal') return 'ПРЕРВИ ЛЕЧЕНИЕ! (БЕЙ!)';
    return this.state==='telegraph' ? this.currentAttack.name : '';
  }

  private tryStartHeal(): boolean {
    const maxHeals = this.def.healCharges ?? 0;
    if (maxHeals <= 0 || this.healsUsed >= maxHeals) return false;
    const ratio = this.hp / this.maxHp;
    const shouldHeal =
      maxHeals === 1
        ? this.phase === 2 && ratio <= 0.34
        : (this.healsUsed === 0 && ratio <= 0.68) ||
          (this.healsUsed === 1 && this.phase === 2 && ratio <= 0.3);
    if (!shouldHeal) return false;

    this.healsUsed += 1;
    this.healDamageTaken = 0;
    this.healSparkleTimer = 0;
    this.state = 'heal';
    this.stateTimer = 0;
    this.clearTelegraphs();
    this.healRing.position.set(this.pos.x, 0.16, this.pos.z);
    this.healRing.scaling.set(1, 0.35, 1);
    this.healRing.setEnabled(true);
    this.sprite.setPose('windup');
    this.sprite.setExpression('smug');
    this.sprite.flash(new Color3(0.32, 1.0, 0.58), 0.35);
    this.sprite.triggerSquash(0.88, 1.2, 0.3);
    this.showBanner(this.def.healLabel ?? `${this.def.name}: ЛЕЧЕНИЕ (+HP)`, 2.2);
    if (this.def.id === 'anekim') this.showFlourish('cup', 1.45);
    this.audio.play('heal');
    return true;
  }

  private beginTelegraph(playerPos: Vector3): void {
    this.currentAttack = this.pickNextAttack();
    this.state = 'telegraph';
    this.stateTimer = 0;
    this.clearTelegraphs();
    this.sprite.setPose('windup');
    this.sprite.setExpression('evilGrin');
    this.sprite.animator.triggerWindup(0.75);
    this.audio.play('magicAttack');

    const atk = this.currentAttack;
    const col = new Color3(atk.color[0], atk.color[1], atk.color[2]);
    this.aimAngle = Math.atan2(playerPos.x - this.pos.x, playerPos.z - this.pos.z);

    if (atk.type === 'beam') {
      this.telegraphDuration = atk.telegraphTrack + atk.telegraphLock;
      this.attackDuration = atk.duration;
      this.recoveryDuration = atk.recovery;
      this.beamAngle = this.aimAngle;
      this.beamRoot.position.set(this.pos.x, this.hoverHeight * 0.4, this.pos.z);
      this.beamTelMesh.setEnabled(true);
      this.beamMesh.setEnabled(false);
    } else {
      this.telegraphDuration = this.phase === 2 ? atk.telegraph * 0.85 : atk.telegraph;
      this.recoveryDuration = atk.recovery;
    }

    if (atk.type==='solarStrike') {
      this.landing.copyFrom(playerPos);
      this.gelyaSun?.warn(this.landing,atk.radius);
      this.showBanner('ЯРИЛО ЯВЛЯЕТСЯ НАД БЕЛЫМ МОРЕМ',this.telegraphDuration+atk.duration);
    } else if (atk.type === 'crescentWave' || atk.type === 'dash') {
      const isEspresso = atk.type === 'dash' && atk.aesthetic === 'espresso';
      const len = atk.type === 'dash' ? 9.5 : 11;
      const w = atk.type === 'crescentWave' ? atk.width : isEspresso ? 2.6 : 1.7;
      let lane: Mesh;
      let mat: StandardMaterial;
      if (isEspresso) {
        mat = new StandardMaterial('telArrowMat', this.scene);
        mat.diffuseTexture = mat.emissiveTexture = this.anekimTexture('dash_arrow');
        mat.diffuseColor = Color3.Black();
        mat.emissiveColor = Color3.White();
        mat.disableLighting = true;
        mat.useAlphaFromDiffuseTexture = true;
        mat.backFaceCulling = false;
        mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
        lane = MeshBuilder.CreatePlane('telArrow', { width: len, height: w }, this.scene);
        lane.rotation.x = Math.PI / 2;
        lane.rotation.y = this.aimAngle - Math.PI / 2;
      } else {
        mat = this.effects.createAdditiveMaterial('telLane', this.effects.getBeamCoreTexture(), col, 0.85);
        lane = MeshBuilder.CreatePlane('telLane', { width: len, height: w * 1.15 }, this.scene);
        lane.rotation.x = Math.PI / 2;
        lane.rotation.y = this.aimAngle - Math.PI / 2;
      }
      lane.position.set(
        this.pos.x + Math.sin(this.aimAngle) * (len * 0.5),
        0.07,
        this.pos.z + Math.cos(this.aimAngle) * (len * 0.5),
      );
      lane.material = mat;
      this.telegraphs.push({ mesh: lane, mat });
    } else if (atk.type === 'radialWave') {
      this.landing.copyFrom(atk.fenrir?playerPos:this.pos);
      if(atk.fenrir){
        const cp = this.companion.getPosition();
        this.leapFrom.set(cp.x, 0, cp.z);
        const dx=this.landing.x-cp.x,dz=this.landing.z-cp.z;
        const lane=MeshBuilder.CreatePlane('leap',{width:Math.max(.5,Math.hypot(dx,dz)),height:1.1},this.scene);
        lane.position.set(cp.x+dx/2,.08,cp.z+dz/2);
        lane.rotation.x = Math.PI / 2;
        lane.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
        const line=this.effects.createAdditiveMaterial('leap',this.effects.getBeamCoreTexture(),col,.9);
        lane.material=line;this.telegraphs.push({mesh:lane,mat:line});
      }
      const mat = this.effects.createAdditiveMaterial('telRing', this.effects.getArcaneSigilTexture(), col, 0.88);
      const ring = MeshBuilder.CreatePlane('telRing', { size: atk.fenrir ? 6.4 : 5.4 }, this.scene);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(this.landing.x, 0.08, this.landing.z);
      ring.material = mat;
      this.telegraphs.push({ mesh: ring, mat });
      // Inner expanding hitbox fill indicator (reaches 100% on exact impact frame!)
      const fillMat = this.effects.createEmissiveMaterial('telFill', col, 0.26);
      const fillDisc = MeshBuilder.CreateDisc('telFill', { radius: (atk.fenrir ? 3.1 : 2.6), tessellation: 32 }, this.scene);
      fillDisc.rotation.x = Math.PI / 2;
      fillDisc.position.set(this.landing.x, 0.06, this.landing.z);
      fillDisc.scaling.set(0.08, 0.08, 1);
      fillDisc.material = fillMat;
      this.telegraphs.push({ mesh: fillDisc, mat: fillMat });
    } else if (atk.type === 'volley') {
      const cnt = this.phase === 2 ? atk.countP2 : atk.count;
      for (let i = 0; i < cnt; i++) {
        const a = this.aimAngle + (i - (cnt - 1) * 0.5) * atk.spreadRad;
        const mat = this.effects.createAdditiveMaterial('telRay', this.effects.getBeamCoreTexture(), col, 0.78);
        const ray = MeshBuilder.CreatePlane('telRay', { width: 8.4, height: 0.78 }, this.scene);
        ray.rotation.x = Math.PI / 2;
        ray.rotation.y = a - Math.PI / 2;
        ray.position.set(this.pos.x + Math.sin(a) * 4.2, 0.07, this.pos.z + Math.cos(a) * 4.2);
        ray.material = mat;
        this.telegraphs.push({ mesh: ray, mat });
      }
    } else if (atk.type === 'meleeCombo') {
      const mat = this.effects.createAdditiveMaterial('telArc', this.effects.getArcaneSigilTexture(), col, 0.78);
      const disc = MeshBuilder.CreatePlane('telArc', { size: atk.range * 1.9 }, this.scene);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(this.pos.x, 0.07, this.pos.z);
      disc.material = mat;
      this.telegraphs.push({ mesh: disc, mat });
      const fillMat = this.effects.createEmissiveMaterial('telFill', col, 0.24);
      const fillDisc = MeshBuilder.CreateDisc('telFill', { radius: atk.range * 0.92, tessellation: 32 }, this.scene);
      fillDisc.rotation.x = Math.PI / 2;
      fillDisc.position.set(this.pos.x, 0.05, this.pos.z);
      fillDisc.scaling.set(0.08, 0.08, 1);
      fillDisc.material = fillMat;
      this.telegraphs.push({ mesh: fillDisc, mat: fillMat });
    }
    if (this.def.id === 'anekim') {
      if (atk.type === 'dash' && atk.aesthetic === 'espresso') this.showFlourish('cup', this.telegraphDuration);
      else if (atk.type === 'volley' && atk.spriteKind === 'powderOrb') this.showFlourish('brush', this.telegraphDuration);
      else if (atk.type === 'meleeCombo') this.showFlourish('compact', this.telegraphDuration);
    }
    if (this.def.id === 'esya') this.showProp(this.esyaTexture(ESYA_BAGS[this.phase - 1]), this.telegraphDuration);
    this.sprite.flash(col, 0.32);
  }

  private executeAttack(playerPos: Vector3, addShake: (v: number) => void): void {
    this.clearTelegraphs();
    this.state = 'attack';
    this.stateTimer = 0;
    this.sprite.setExpression('roar');
    const atk = this.currentAttack;
    if (this.def.id === 'esya') {
      this.showBanner(atk.type === 'volley' ? 'ЕСЯ: «Ненавижу дарквейв!»' : 'ЕСЯ: «Гламурно поебать люксово насрано!»', 2.4);
      this.showProp(this.esyaTexture(ESYA_BAGS[0]), 0.35);
    }
    const ritual = atk.type === 'radialWave' || atk.type === 'hazardZones' || atk.type === 'orbitals';
    this.sprite.atlas.strike(atk.type === 'beam' ? 2 : (this.def.attacks.indexOf(atk) & 1));
    this.sprite.setPose(ritual ? 'cast' : 'attack');
    this.sprite.animator.triggerAttack(Math.sin(this.aimAngle), 0.36);
    if (atk.type === 'dash' || atk.type === 'meleeCombo' || (atk.type === 'volley' && atk.spriteKind === 'statue')) {
      this.sprite.animator.enableAfterimages(0.38);
    }
    const col = new Color3(atk.color[0], atk.color[1], atk.color[2]);

    if(atk.type==='solarStrike'){
      this.gelyaSun?.fire(this.landing);this.attackDuration=atk.duration;this.beamTickTimer=0;
      this.audio.play('beam');addShake(.26);
    } else if (atk.type === 'volley') {
      const count = this.phase === 2 ? atk.countP2 : atk.count;
      for (let i = 0; i < count; i++) {
        const a = this.aimAngle + (i - (count - 1) * 0.5) * atk.spreadRad;
        let sprite: BillboardSprite | null = null;
        let mesh: Mesh | null = null;
        let mat: StandardMaterial | null = null;
        const kind =
          atk.spriteKind === 'tangerine' || atk.spriteKind === 'yarn'
            ? undefined
            : atk.spriteKind;
        if(kind==='creeper'){
          mat=new StandardMaterial('creeperMat',this.scene);
          let tex=this.specialTextures.get('creeper');
          if(!tex){tex=new Texture(assetPath('assets/secret/gel/creeper.webp'),this.scene);tex.hasAlpha=true;this.specialTextures.set('creeper',tex);}
          mat.diffuseTexture=mat.emissiveTexture=tex;
          mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.White();mat.disableLighting=true;mat.useAlphaFromDiffuseTexture=true;mat.backFaceCulling=false;
          mat.transparencyMode=Material.MATERIAL_ALPHATESTANDBLEND;
          mesh=MeshBuilder.CreatePlane('creeper',{width:1.55,height:1.3},this.scene);mesh.billboardMode=Mesh.BILLBOARDMODE_ALL;mesh.material=mat;mesh.setEnabled(false);
        } else if (kind === 'powderOrb') {
          if (i === 0) {
            this.showFlourish('brush', 0.85);
          }
          mat = new StandardMaterial('powderOrbMat', this.scene);
          mat.diffuseTexture = mat.emissiveTexture = this.anekimTexture('powder_orb');
          mat.diffuseColor = Color3.Black();
          mat.emissiveColor = Color3.White();
          mat.disableLighting = true;
          mat.useAlphaFromDiffuseTexture = true;
          mat.backFaceCulling = false;
          mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
          mesh = MeshBuilder.CreatePlane('powderOrb', { width: 1.55, height: 1.55 }, this.scene);
          mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
          mesh.material = mat;
          mesh.setEnabled(false);
        } else if (kind) {
          const index=kind==='tarot'||kind==='juicyBag'?i%3:0;
          const key=kind+index;
          let tex = kind === 'tarot' ? this.anekimTexture(TAROT_ART[index]) : kind === 'juicyBag' ? this.esyaTexture(ESYA_BAGS[index]) : this.specialTextures.get(key);
          if (!tex) { tex = makeMissile(this.scene, kind, index); this.specialTextures.set(key, tex); }
          mat=new StandardMaterial(key,this.scene);
          mat.diffuseTexture=mat.emissiveTexture=tex;
          mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.White();
          mat.disableLighting=true;mat.useAlphaFromDiffuseTexture=true;mat.backFaceCulling=false;
          mat.transparencyMode=Material.MATERIAL_ALPHATESTANDBLEND;
          const size=kind==='statue'?2.9:kind==='pill'?1.32:kind==='needle'?2.7:kind==='juicyBag'?2.1:1.75;
          mesh=MeshBuilder.CreatePlane(key,{width:kind==='needle'?1.16:size,height:size},this.scene);
          if(kind==='needle'){mesh.rotation.x=Math.PI/2;mesh.rotation.y=a;}
          else mesh.billboardMode=Mesh.BILLBOARDMODE_ALL;
          mesh.material=mat;mesh.setEnabled(false);
        } else if (atk.spriteKind === 'tangerine') {
          sprite = new BillboardSprite(this.scene, {
            name: `proj_${Math.random().toString(36).slice(2, 6)}`,
            asset: ASSETS.tangerine,
            withShadow: true,
            shadowRadius: 0.34,
            emissiveTint: new Color3(0.92, 0.88, 0.82),
          });
        } else {
          mat = new StandardMaterial('yarnMat', this.scene);
          mat.diffuseTexture = this.yarnTex;
          mat.emissiveTexture = this.yarnTex;
          mat.emissiveColor = new Color3(0.9, 0.86, 0.88);
          mat.diffuseColor = Color3.Black();
          mat.disableLighting = true;
          mat.useAlphaFromDiffuseTexture = true;
          mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
          mesh = MeshBuilder.CreatePlane('yarn', { size: 1.05 }, this.scene);
          mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
          mesh.material = mat;
        }
        const sx = this.pos.x + Math.sin(a) * 1.1;
        const sz = this.pos.z + Math.cos(a) * 1.1;
        sprite?.setPosition(sx, sz, 0.7);
        mesh?.position.set(sx, 0.7, sz);
        this.projectiles.push({
          sprite,
          mesh,
          mat,
          x: sx,
          z: sz,
          vx: Math.sin(a) * atk.speed,
          vz: Math.cos(a) * atk.speed,
          kind,returns:atk.returns,
          radius: kind==='statue'?1.05:kind==='needle'?.32:kind==='juicyBag'?.7:.58,
          damage: atk.damage,
          age: -(atk.stagger??0)*i,
          spin: 0,
          color: col,
        });
      }
      this.audio.play(atk.spriteKind==='statue'?'heavyHit':atk.spriteKind==='needle'?'miss':atk.spriteKind==='tarot'||atk.spriteKind==='juicyBag'?'magicAttack':'tangerineShot');
      this.attackDuration = .25+(atk.stagger??0)*(count-1);
      addShake(0.14);
    } else if (atk.type === 'crescentWave') {
      for (let i = 0; i < atk.waves; i++) {
        const a = this.aimAngle + (i - (atk.waves - 1) * 0.5) * atk.spreadRad;
        const dirX = Math.sin(a);
        const dirZ = Math.cos(a);
        const mat = this.effects.createAdditiveMaterial('crescMat', this.crescentTex, col, 0.96);
        const mesh = MeshBuilder.CreatePlane('cresc', { width: 2.8, height: atk.width * 1.25 }, this.scene);
        mesh.material = mat;
        mesh.rotation.x = Math.PI / 2;
        mesh.rotation.y = a - Math.PI / 2;
        const sx = this.pos.x + dirX * 1.2;
        const sz = this.pos.z + dirZ * 1.2;
        mesh.position.set(sx, 0.62, sz);
        this.crescents.push({
          mesh,
          mat,
          x: sx,
          z: sz,
          dirX,
          dirZ,
          speed: atk.speed,
          width: atk.width,
          damage: atk.damage,
          dist: 0,
          hasHitPlayer: false,
        });
      }
      this.audio.play('shockwave');
      this.attackDuration = 0.3;
      addShake(0.24);
    } else if (atk.type === 'radialWave') {
      this.ringsSpawned = 0;
      this.ringTimer = atk.fenrir?.58:0;
      this.attackDuration = this.ringTimer + atk.rings * 0.48 + 0.15;
    } else if (atk.type === 'beam') {
      this.beamStartAngle = this.beamAngle - (this.phase === 2 ? atk.sweepRad * 0.5 : 0);
      this.beamTickTimer = 0;
      this.beamTelMesh.setEnabled(false);
      this.beamMesh.setEnabled(true);
      this.beamRibbonH.setEnabled(true);
      this.beamRibbonV.setEnabled(true);
      this.beamMuzzle.setEnabled(true);
      this.beamMat.emissiveColor = col;
      this.beamRibbonMat.emissiveColor = Color3.Lerp(col, Color3.White(), 0.35);
      this.beamMuzzleMat.emissiveColor = Color3.Lerp(col, Color3.White(), 0.45);
      this.audio.play('beam');
      addShake(0.26);
    } else if (atk.type === 'hazardZones') {
      for (let i = 0; i < atk.count; i++) {
        let hx = playerPos.x;
        let hz = playerPos.z;
        let angle = 0;
        if (atk.shape === 'strip') {
          angle = this.aimAngle + (i - 1) * 0.35;
          hx = this.pos.x + Math.sin(angle) * 7.5;
          hz = this.pos.z + Math.cos(angle) * 7.5;
        } else if (i > 0) {
          const ang = (i / atk.count) * Math.PI * 2 + Math.random();
          hx += Math.cos(ang) * (2.6 + Math.random() * 2.8);
          hz += Math.sin(ang) * (2.6 + Math.random() * 2.8);
        }
        const rm = ARENA_CONFIG.radius - 2.2;
        const d = Math.hypot(hx, hz);
        if (d > rm) {
          hx = (hx / d) * rm;
          hz = (hz / d) * rm;
        }

        const mat = new StandardMaterial('hazMat', this.scene);
        if (atk.shape === 'mayo') {
          const tex = this.effects.getMayoPuddleTexture();
          mat.diffuseTexture = tex;
          mat.emissiveTexture = tex;
          mat.emissiveColor = new Color3(0.88, 0.84, 0.68);
          mat.useAlphaFromDiffuseTexture = true;
          mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
        } else {
          mat.emissiveColor = col;
          mat.alpha = 0.38;
        }
        mat.diffuseColor = Color3.Black();
        mat.disableLighting = true;
        mat.backFaceCulling = false;

        let mesh: Mesh;
        if (atk.shape === 'strip') {
          const stripMat = this.effects.createAdditiveMaterial(
            'hazStripMat',
            this.effects.getBeamCoreTexture(),
            col,
            0.88,
          );
          mesh = MeshBuilder.CreatePlane('hazStrip', { width: 15, height: atk.radius * 1.45 }, this.scene);
          mesh.rotation.x = Math.PI / 2;
          mesh.rotation.y = angle - Math.PI / 2;
          mesh.position.set(hx, 0.08, hz);
          mesh.material = stripMat;
          this.hazards.push({
            mesh,
            mat: stripMat,
            x: hx,
            z: hz,
            radius: atk.radius,
            length: 15,
            angle,
            shape: atk.shape,
            damage: atk.damage,
            slowFactor: atk.slowFactor,
            remaining: atk.duration + i * 0.24,
            warmup: 0.45 + i * 0.24,
            tickTimer: 0,
          });
          mat.dispose();
          continue;
        } else if (atk.shape === 'mayo') {
          mesh = MeshBuilder.CreatePlane('hazPlane', { size: atk.radius * 2 }, this.scene);
          mesh.rotation.x = Math.PI / 2;
          mesh.position.set(hx, 0.05, hz);
        } else {
          const sigilMat = this.effects.createAdditiveMaterial(
            'hazSigilMat',
            this.effects.getArcaneSigilTexture(),
            col,
            0.85,
          );
          mesh = MeshBuilder.CreatePlane('hazSigil', { size: atk.radius * 2.35 }, this.scene);
          mesh.rotation.x = Math.PI / 2;
          mesh.position.set(hx, 0.07, hz);
          mesh.material = sigilMat;
          this.hazards.push({
            mesh,
            mat: sigilMat,
            x: hx,
            z: hz,
            radius: atk.radius,
            length: 15,
            angle,
            shape: atk.shape,
            damage: atk.damage,
            slowFactor: atk.slowFactor,
            remaining: atk.duration,
            warmup: 0.45,
            tickTimer: 0,
          });
          mat.dispose();
          continue;
        }
        mesh.material = mat;
        this.hazards.push({
          mesh,
          mat,
          x: hx,
          z: hz,
          radius: atk.radius,
          length: 15,
          angle,
          shape: atk.shape,
          damage: atk.damage,
          slowFactor: atk.slowFactor,
          remaining: atk.duration,
          warmup: 0.45,
          tickTimer: 0,
        });
      }
      this.audio.play('magicAttack');
      this.attackDuration = 0.35;
    } else if (atk.type === 'dash') {
      this.sprite.setPose('dash');
      this.dashDirX = Math.sin(this.aimAngle);
      this.dashDirZ = Math.cos(this.aimAngle);
      this.dashFeintSwitched = false;
      this.ghostTimer = 0;
      this.attackDuration = atk.duration + (atk.feint ? 0.22 : 0);
      if (atk.aesthetic === 'espresso') {
        this.showFlourish('cup', atk.duration + 0.35);
      }
      this.audio.play('roll');
    } else if (atk.type === 'meleeCombo') {
      this.comboHitsDone = 0;
      this.comboTickTimer = 0;
      this.attackDuration = atk.hits * 0.28;
      if (this.def.id === 'anekim') this.showFlourish('compact', this.attackDuration);
    } else if (atk.type === 'orbitals') {
      // Divine 26: spawn 26 orbiting animated 8-frame LoL plasma orbs around TROAKAR!
      for (let i = 0; i < atk.orbCount; i++) {
        const a = (i / atk.orbCount) * Math.PI * 2;
        const mat = this.effects.createAdditiveMaterial('orbMat', this.orbSheetTex, col, 0.96);
        const mesh = MeshBuilder.CreatePlane('orb26', { size: 1.05 }, this.scene);
        mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
        mesh.material = mat;
        const ox = this.pos.x + Math.cos(a) * 3.1;
        const oz = this.pos.z + Math.sin(a) * 3.1;
        mesh.position.set(ox, 1.8, oz);
        this.orbitals.push({
          mesh,
          mat,
          angle: a,
          launched: false,
          x: ox,
          z: oz,
          vx: 0,
          vz: 0,
          speed: atk.speed,
          damage: atk.damage,
          age: 0,
        });
      }
      this.orbitalLaunchTimer = 0.35;
      this.orbitalLaunched = 0;
      this.attackDuration = 1.6;
      this.audio.play('magicAttack');
    }
  }

  private spawnRadialRing(col: Color3, speed: number, maxRadius: number, damage: number, addShake: (v: number) => void): void {
    const mat = this.effects.createAdditiveMaterial('radMat', this.effects.getShockwaveTexture(), col, 0.96);
    const ring = MeshBuilder.CreatePlane('radRing', { size: 2 }, this.scene);
    const center=this.currentAttack.type==='radialWave' && this.currentAttack.fenrir && this.ringsSpawned===1 ? this.landing : this.pos;
    ring.rotation.x = Math.PI / 2;
    ring.position.set(center.x, 0.14, center.z);
    ring.scaling.set(1, 1, 1);
    ring.material = mat;
    this.radials.push({
      ring,
      mat,
      ox: center.x,
      oz: center.z,
      radius: 1,
      maxRadius,
      speed,
      damage,
      hasHitPlayer: false,
    });
    if (this.currentAttack.type === 'radialWave' && this.currentAttack.fenrir) {
      this.effects.spawnGroundShockwave(center.x, center.z, col, maxRadius * 1.15, 0.56, true);
    }
    this.effects.spawnImpactFlare(center.x, 0.65, center.z, col, 3.8, 0.24);
    this.audio.play('shockwave');
    addShake(0.28);
  }

  startDeathSequence(addShake: (v: number) => void): void {
    this.liOrcs?.reset();
    this.clearHazards();
    if (!this.companion.startFarewell()) {
      this.companion.setVisible(false);
    }
    this.yarnBall.reset();
    this.deathTimer = 0;
    this.deathThudDone = false;
    this.deathBurstStage = 0;
    this.healRing.setEnabled(false);
    this.sprite.setPose('hurt');
    this.sprite.setExpression('ko');
    this.sprite.flash(new Color3(1, 0.92, 0.65), 0.36);
    this.sprite.animator.triggerImpactShake(0.34, 0.44);
    this.effects.spawnBurst(
      new Vector3(this.pos.x, 1.9 + this.hoverHeight * 0.5, this.pos.z),
      new Color4(1, 0.85, 0.4, 1),
      new Color4(1, 0.22, 0.1, 0.9),
      34,
      9.2,
      0.56,
      0.65,
      -3,
    );
    addShake(0.46);
  }

  updateDeathSequence(dt: number, addShake: (v: number) => void): boolean {
    this.deathTimer += dt;
    this.companion.updateFarewell(dt);
    if (!this.deathThudDone && this.deathTimer >= 0.44) {
      this.deathThudDone = true;
      this.sprite.animator.triggerDeath(1);
      this.effects.spawnBurst(
        new Vector3(this.pos.x + 0.5, 0.5, this.pos.z),
        new Color4(0.95, 0.78, 0.45, 0.9),
        new Color4(0.35, 0.22, 0.16, 0.6),
        22,
        6.5,
        0.44,
        0.52,
        -5,
      );
      addShake(0.38);
    }
    if (this.deathBurstStage === 0 && this.deathTimer >= 0.95) {
      this.deathBurstStage = 1;
      this.effects.spawnBurst(
        new Vector3(this.pos.x, 1.0, this.pos.z),
        new Color4(1, 0.9, 0.55, 0.9),
        new Color4(0.95, 0.3, 0.18, 0.7),
        26,
        5.5,
        0.42,
        0.8,
        3.5,
      );
    } else if (this.deathBurstStage === 1 && this.deathTimer >= 1.42) {
      this.deathBurstStage = 2;
      this.effects.spawnBurst(
        new Vector3(this.pos.x, 1.3, this.pos.z),
        new Color4(1, 0.95, 0.72, 0.85),
        new Color4(0.85, 0.65, 0.3, 0.5),
        24,
        4.8,
        0.38,
        0.75,
        4.2,
      );
    }
    if (this.deathTimer > 1.1) {
      this.sprite.setAlpha(Math.max(0, 1 - (this.deathTimer - 1.1) / 0.85));
    }
    this.sprite.updateAnimation(dt, 0, 0, false);
    if (this.deathTimer >= 2.05) {
      this.sprite.setVisible(false);
      return true;
    }
    return false;
  }

  update(dt: number, player: Player, addShake: (v: number) => void): void {
    this.time += dt;
    this.recentDamageTimer = Math.max(0, this.recentDamageTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.contactCooldown = Math.max(0, this.contactCooldown - dt);
    this.winceTimer = Math.max(0, this.winceTimer - dt);
    if (this.flourishTimer > 0) {
      this.flourishTimer = Math.max(0, this.flourishTimer - dt);
      const side = Math.sin(this.aimAngle) >= 0 ? 1 : -1;
      this.flourishMesh.position.set(
        this.pos.x + side * 2.1,
        2.5 + Math.sin(this.time * 12) * 0.22,
        this.pos.z - 0.15,
      );
      this.flourishMesh.rotation.z = side * (0.28 + Math.sin(this.time * 16) * 0.18);
      if (this.flourishTimer <= 0) this.flourishMesh.setEnabled(false);
    }

    this.updateProjectiles(dt, player, addShake);
    this.yarnBall.update(dt, player, addShake);
    if(this.state!=='phaseTransition' && !this.isDead())this.liOrcs?.update(dt,player,this.phase,addShake);
    this.companion.update(
      dt,
      player,
      this.pos,
      this.phase,
      this.state,
      this.stateTimer,
      this.currentAttack,
      this.leapFrom,
      this.landing,
      addShake,
    );

    if (this.isDead()) {
      return;
    }
    this.dockSurge?.update(dt, player, addShake);
    if (this.phase === 2 && this.dockSurge && this.state !== 'phaseTransition' && !this.dockSurge.isActive()) {
      this.dockSurgeCooldown -= dt;
      if (this.dockSurgeCooldown <= 0) {
        this.dockSurge.start();
        this.showBanner(this.surgeBanner(), 2.4);
        this.dockSurgeCooldown = 6.5;
      }
    }

    // Jet propulsion flame particles beneath GOGNITOG's flying head in Phase 2!
    if (this.phase === 2 && this.def.jetHeadInP2 && this.state !== 'phaseTransition') {
      this.jetParticleTimer -= dt;
      if (this.jetParticleTimer <= 0) {
        this.jetParticleTimer = 0.08;
        this.effects.spawnBurst(
          new Vector3(this.pos.x, 2.0 + this.hoverHeight * 0.45, this.pos.z),
          new Color4(1.0, 0.88, 0.32, 1),
          new Color4(1.0, 0.28, 0.08, 0.85),
          4,
          3.8,
          0.38,
          0.22,
          -9,
        );
      }
    }

    const toPX = player.pos.x - this.pos.x;
    const toPZ = player.pos.z - this.pos.z;
    const distToPlayer = Math.hypot(toPX, toPZ) || 1;
    const dirToPX = toPX / distToPlayer;
    const dirToPZ = toPZ / distToPlayer;
    this.sprite.setFacing(dirToPX, dirToPZ);

    let moveRatio = 0;
    let lateralVel = 0;

    if (this.state === 'phaseTransition') {
      this.stateTimer += dt;
      const t = Math.min(1, this.stateTimer / BOSS_CONFIG.phaseTransitionDuration);
      this.hoverHeight = this.def.jetHeadInP2 ? BOSS_CONFIG.phase2HoverHeight * Math.min(1, t * 1.4) : Math.sin(t*Math.PI)*.42;
      this.sprite.setExtraHeight(this.hoverHeight);
      this.sprite.setManualTilt(Math.sin(t * 28) * 0.14);

      if (!this.phaseSwapped && t >= 0.4) {
        this.phaseSwapped = true;
        if(this.def.jetHeadInP2)this.sprite.setFlyingHeadMode(true, BODIES.bossHalo, Boolean(this.def.collapseBodyInP2));
        this.sprite.setExpression('roar');
        this.sprite.triggerSquash(1.42, 1.42, 0.4);
        addShake(0.5);
      }
      if (this.stateTimer >= (this.dockSurge ? DOCK_SURGE_ATTACK_END : BOSS_CONFIG.phaseTransitionDuration)) {
        this.sprite.setManualTilt(0);
        if(!this.def.jetHeadInP2)this.sprite.setExtraHeight(0);
        this.state = 'chase';
        this.attackCooldown = 0.85;
      }
    } else if (this.state === 'chase') {
      const speed = this.phase === 2 ? this.def.moveSpeedP2 : this.def.moveSpeed;
      let vx = 0;
      let vz = 0;
      if (distToPlayer > BOSS_CONFIG.preferredRange) {
        vx = dirToPX * speed;
        vz = dirToPZ * speed;
      } else {
        const sSign = Math.sin(this.time * 0.9) >= 0 ? 1 : -1;
        vx = -dirToPZ * speed * 0.6 * sSign;
        vz = dirToPX * speed * 0.6 * sSign;
      }
      this.pos.x += vx * dt;
      this.pos.z += vz * dt;
      moveRatio = Math.hypot(vx, vz) / speed;
      lateralVel = vx;
      if (moveRatio > 0.1) this.sprite.setFacing(vx, vz);
      this.sprite.setPose(moveRatio > 0.1 ? 'walk' : 'idle');
      this.sprite.animator.setState(this.phase === 2 ? 'rage' : moveRatio > 0.1 ? 'move' : 'idle');
      if (this.winceTimer <= 0) {
        this.sprite.setExpression(this.phase === 2 ? 'laugh' : (this.def.id === 'esya' || this.def.id === 'nastasya') ? 'neutral' : 'angry');
      }
      this.attackCooldown -= dt;
      if (this.attackCooldown <= 0) {
        this.sprite.setFacing(dirToPX, dirToPZ);
        if (!this.tryStartHeal()) this.beginTelegraph(player.pos);
      }
    } else if (this.state === 'heal') {
      this.sprite.setFacing(dirToPX, dirToPZ);
      this.sprite.setPose('cast');
      this.stateTimer += dt;
      const t = Math.min(1, this.stateTimer / 1.45);
      const pulse = 0.92 + Math.sin(this.time * 18) * 0.1;
      this.healRing.position.set(this.pos.x, 0.16, this.pos.z);
      this.healRing.rotation.y += dt * 1.9;
      this.healRing.scaling.set(pulse * (1.22 - t * 0.22), pulse * (1.22 - t * 0.22), 1);
      this.healRingMat.alpha = 0.65 + Math.sin(this.time * 20) * 0.28;
      this.healSparkleTimer -= dt;
      if (this.healSparkleTimer <= 0) {
        this.healSparkleTimer = 0.12;
        this.effects.spawnBurst(
          new Vector3(this.pos.x, 0.8 + this.hoverHeight * 0.4, this.pos.z),
          new Color4(0.35, 1.0, 0.62, 1),
          new Color4(1.0, 0.9, 0.35, 0.85),
          6,
          4.2,
          0.32,
          0.48,
          3.4,
        );
      }
      if (this.stateTimer >= 1.45) {
        const healAmt = Math.round(this.maxHp * (this.def.healPercent ?? 0.18));
        this.hp = Math.min(this.maxHp, this.hp + healAmt);
        this.healRing.setEnabled(false);
        this.sprite.flash(new Color3(0.4, 1.0, 0.6), 0.35);
        this.sprite.triggerSquash(1.24, 0.84, 0.24);
        this.showBanner(`+${healAmt} HP — ${this.def.name} ПОДЛЕЧИЛСЯ(АСЬ)!`, 2.0);
        this.effects.spawnBurst(
          new Vector3(this.pos.x, 1.8 + this.hoverHeight * 0.4, this.pos.z),
          new Color4(0.42, 1.0, 0.58, 1),
          new Color4(1.0, 0.92, 0.4, 0.9),
          28,
          7.2,
          0.46,
          0.62,
          3.2,
        );
        this.sprite.setPose('idle');
        this.audio.play('heal');
        this.state = 'recovery';
        this.stateTimer = 0;
        this.recoveryDuration = 0.45;
      }
    } else if (this.state === 'telegraph') {
      this.stateTimer += dt;
      this.beamTelTex.uOffset -= dt * 3.2;
      const prog = Math.min(1, this.stateTimer / Math.max(0.05, this.telegraphDuration));
      const lockHot = prog > 0.76;
      for (const tm of this.telegraphs) {
        if (tm.mesh.name === 'telFill') {
          const s = 0.1 + prog * 0.9;
          tm.mesh.scaling.set(s, s, 1);
          tm.mat.alpha = 0.14 + prog * 0.34 + (lockHot ? 0.14 : 0);
        } else {
          tm.mat.alpha = (lockHot ? 0.65 : 0.36) + Math.abs(Math.sin(this.time * (lockHot ? 32 : 18))) * 0.35;
          if (tm.mesh.name === 'telRing' || tm.mesh.name === 'telArc') {
            tm.mesh.rotation.y += dt * (lockHot ? 4.2 : 1.9);
          }
        }
      }
      if (this.currentAttack.type === 'beam') {
        const atk = this.currentAttack;
        this.beamRoot.position.set(this.pos.x, this.hoverHeight * 0.4, this.pos.z);
        if (this.stateTimer < atk.telegraphTrack) {
          this.beamAngle = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
          this.beamTelMat.alpha = 0.45;
        } else {
          this.beamTelMat.alpha = 0.72 + Math.sin(this.time * 36) * 0.22;
        }
        this.beamRoot.rotation.y = this.beamAngle;
      }
      if (this.stateTimer >= this.telegraphDuration) {
        this.executeAttack(player.pos, addShake);
      }
    } else if (this.state === 'attack') {
      this.stateTimer += dt;
      const atk = this.currentAttack;

      if(atk.type==='solarStrike'){
        this.beamTickTimer-=dt;
        if(this.beamTickTimer<=0){this.beamTickTimer=.38;
          if(Math.hypot(player.pos.x-this.landing.x,player.pos.z-this.landing.z)<atk.radius)
            player.takeDamage(atk.damage,this.landing.x,this.landing.z,addShake,false,1.3);
        }
      } else if (atk.type === 'radialWave') {
        this.ringTimer -= dt;
        if (this.ringsSpawned < atk.rings && this.ringTimer <= 0) {
          this.ringsSpawned += 1;
          this.ringTimer = 0.48;
          this.spawnRadialRing(new Color3(atk.color[0], atk.color[1], atk.color[2]), atk.speed, atk.maxRadius, atk.damage, addShake);
        }
      } else if (atk.type === 'beam') {
        const t = Math.min(1, this.stateTimer / this.attackDuration);
        this.beamAngle = this.beamStartAngle + t * (this.phase === 2 ? atk.sweepRad : 0);
        this.beamRoot.position.set(this.pos.x, this.hoverHeight * 0.4, this.pos.z);
        this.beamRoot.rotation.y = this.beamAngle;
        stepUvFrame(this.beamRibbonTex, Math.floor(this.time * 24), 2, 4);
        const mPulse = 0.92 + Math.sin(this.time * 36) * 0.22;
        this.beamMuzzle.scaling.set(mPulse, mPulse, 1);
        this.beamMuzzle.rotation.z += dt * 6;
        this.beamTickTimer -= dt;
        if (this.beamTickTimer <= 0) {
          this.beamTickTimer = 0.34;
          const bx = Math.sin(this.beamAngle);
          const bz = Math.cos(this.beamAngle);
          const rx = player.pos.x - this.pos.x;
          const rz = player.pos.z - this.pos.z;
          const proj = rx * bx + rz * bz;
          if (proj > 0 && proj < 24 && Math.abs(rx * bz - rz * bx) < atk.width * 0.5 + 0.5) {
            player.takeDamage(atk.damage, this.pos.x, this.pos.z, addShake, false, 1.85);
          }
        }
      } else if (atk.type === 'dash') {
        if (atk.feint && !this.dashFeintSwitched && this.stateTimer >= 0.16) {
          this.dashFeintSwitched = true;
          const a = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
          this.dashDirX = Math.sin(a);
          this.dashDirZ = Math.cos(a);
          this.audio.play('miss');
        }
        this.pos.x += this.dashDirX * atk.speed * dt;
        this.pos.z += this.dashDirZ * atk.speed * dt;
        this.sprite.setFacing(this.dashDirX, this.dashDirZ);
        if (atk.leaveGhosts) {
          this.ghostTimer -= dt;
          if (this.ghostTimer <= 0 && this.ghosts.length < 3) {
            this.ghostTimer = 0.09;
            if (atk.aesthetic === 'espresso') {
              const gm = new StandardMaterial('splashMat', this.scene);
              gm.diffuseTexture = gm.emissiveTexture = this.anekimTexture('espresso_splash');
              gm.diffuseColor = Color3.Black();
              gm.emissiveColor = Color3.White();
              gm.disableLighting = true;
              gm.useAlphaFromDiffuseTexture = true;
              gm.backFaceCulling = false;
              gm.transparencyMode = Material.MATERIAL_ALPHABLEND;
              const gp = MeshBuilder.CreatePlane('espressoSplash', { width: 4.4, height: 2.2 }, this.scene);
              gp.rotation.x = Math.PI / 2;
              gp.rotation.y = Math.atan2(this.dashDirX, this.dashDirZ) - Math.PI / 2;
              gp.position.set(this.pos.x, 0.55, this.pos.z);
              gp.material = gm;
              this.ghosts.push({ mesh: gp, mat: gm, age: 0, alpha: 0.9 });
            } else {
              const gm = this.effects.createEmissiveMaterial('ghostMat', new Color3(atk.color[0], atk.color[1], atk.color[2]), 0.46);
              gm.diffuseTexture=this.sprite.silhouette();
              gm.useAlphaFromDiffuseTexture=true;
              gm.transparencyMode=Material.MATERIAL_ALPHABLEND;
              const ghostSize = 4.6 * this.def.scale * 1.18;
              const gp = MeshBuilder.CreatePlane('ghost', { width: ghostSize, height: ghostSize }, this.scene);
              gp.billboardMode = Mesh.BILLBOARDMODE_Y;
              gp.scaling.x = this.dashDirX >= 0 ? 1 : -1;
              gp.position.set(this.pos.x, ghostSize * 0.5, this.pos.z);
              gp.material = gm;
              this.ghosts.push({ mesh: gp, mat: gm, age: 0 });
            }
          }
        }
        if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < 2.2) {
          player.takeDamage(atk.damage, this.pos.x, this.pos.z, addShake, false, 1.9);
        }
      } else if (atk.type === 'meleeCombo') {
        this.comboTickTimer -= dt;
        if (this.comboHitsDone < atk.hits && this.comboTickTimer <= 0) {
          this.comboHitsDone += 1;
          this.comboTickTimer = 0.28;
          if (this.def.id === 'anekim' || this.def.id === 'esya' || this.def.id === 'nastasya') {
            if (this.def.id === 'esya') this.showProp(this.esyaTexture(ESYA_BAGS[(this.comboHitsDone - 1) % 3]), 0.28);
            this.sprite.atlas.strike(this.comboHitsDone - 1);
            this.sprite.animator.triggerAttack(dirToPX, 0.24);
            if (this.def.id === 'nastasya') this.effects.spawnSlash(this.pos, dirToPX, dirToPZ, atk.range, new Color3(...atk.color));
            else this.spawnMirrorStrike(dirToPX, dirToPZ, atk.range, this.comboHitsDone);
          } else {
            this.effects.spawnSlash(this.pos, dirToPX, dirToPZ, atk.range, new Color3(atk.color[0], atk.color[1], atk.color[2]));
          }
          this.audio.play('miss');
          if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < atk.range) {
            player.takeDamage(atk.damage, this.pos.x, this.pos.z, addShake, false, 1.55);
          }
        }
      } else if (atk.type === 'orbitals') {
        this.orbitalLaunchTimer -= dt;
        if (this.orbitalLaunched < atk.launchCount && this.orbitalLaunchTimer <= 0) {
          this.orbitalLaunchTimer = 0.16;
          const orb = this.orbitals.find((o) => !o.launched);
          if (orb) {
            orb.launched = true;
            this.orbitalLaunched += 1;
            const a = Math.atan2(player.pos.x - orb.x, player.pos.z - orb.z);
            orb.vx = Math.sin(a) * orb.speed;
            orb.vz = Math.cos(a) * orb.speed;
            this.audio.play('tangerineShot');
          }
        }
      }

      if (this.stateTimer >= this.attackDuration) {
        this.gelyaSun?.clear();
        if (this.currentAttack.type === 'beam') {
          this.beamMesh.setEnabled(false);
          this.beamRibbonH.setEnabled(false);
          this.beamRibbonV.setEnabled(false);
          this.beamMuzzle.setEnabled(false);
          this.beamTelMesh.setEnabled(false);
        }
        this.state = 'recovery';
        this.stateTimer = 0;
        this.sprite.setExpression('smug');
        this.sprite.setPose('idle');
      }
    } else if (this.state === 'recovery') {
      this.stateTimer += dt;
      if (this.stateTimer >= this.recoveryDuration) {
        this.state = 'chase';
        this.attackCooldown = this.phase === 2 ? BOSS_CONFIG.attackCooldownPhase2 : BOSS_CONFIG.attackCooldownPhase1;
      }
    }

    // Apply decaying directional knockback impulse from player weapons
    if (Math.abs(this.knockVx) > 0.05 || Math.abs(this.knockVz) > 0.05) {
      this.pos.x += this.knockVx * dt;
      this.pos.z += this.knockVz * dt;
      const kbDecay = Math.exp(-9.5 * dt);
      this.knockVx *= kbDecay;
      this.knockVz *= kbDecay;
    }

    const maxR = ARENA_CONFIG.radius - BOSS_CONFIG.radius;
    const dCenter = Math.hypot(this.pos.x, this.pos.z);
    if (dCenter > maxR) {
      this.pos.x = (this.pos.x / dCenter) * maxR;
      this.pos.z = (this.pos.z / dCenter) * maxR;
    }

    if (this.state !== 'phaseTransition' && this.contactCooldown <= 0) {
      if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < BOSS_CONFIG.radius + 0.55) {
        const res = player.takeDamage(BOSS_CONFIG.contactDamage, this.pos.x, this.pos.z, addShake);
        if (res !== 'ignored') this.contactCooldown = BOSS_CONFIG.contactCooldown;
      }
    }
    if (player.isDead()) this.dockSurge?.clear();

    if(this.def.id==='li'){
      this.sprite.setLiBlue(this.phase===2);
      const atk=this.currentAttack;
      const f=this.state==='telegraph' ? 1 : this.state==='attack' ? (atk.type==='dash'?7:atk.type==='meleeCombo'?4:10) : null;
      this.sprite.setGelyaFrame(f);
    }
    if(this.def.id==='gelya'){
      const atk=this.currentAttack;
      const shoe=atk.type==='volley'&&atk.spriteKind==='creeper';
      let f:number|null=null;
      if(this.state==='telegraph') f=shoe?10:atk.type==='beam'?4:6;
      else if(this.state==='attack') f=shoe?11:atk.type==='beam'?5:atk.type==='solarStrike'?7:6;
      else if(this.state==='recovery'&&shoe)f=15;
      this.sprite.setGelyaFrame(f);
    }
    this.sprite.setPosition(this.pos.x, this.pos.z);
    this.sprite.updateAnimation(dt, moveRatio, lateralVel, this.phase === 2 && !!this.def.jetHeadInP2);
    if (this.def.id === 'esya' && this.flourishTimer > 0) {
      const grip = this.sprite.getEsyaGripPoint();
      if (grip) {
        this.flourishMesh.position.copyFrom(grip);
        // Keep the handbag handle in the fist; the rest of the purse hangs below.
        const overhead = this.sprite.atlas.frame === 11;
        this.flourishMesh.position.y += overhead ? 0.94 : -0.94;
        this.flourishMesh.rotation.z = overhead ? Math.PI : 0;
      } else {
        this.flourishMesh.setEnabled(false);
        this.flourishTimer = 0;
      }
    }
  }

  private updateProjectiles(dt: number, player: Player, addShake: (v: number) => void): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if(p.age<0)continue;
      if(p.kind && p.mesh && !p.mesh.isEnabled())p.mesh.setEnabled(true);
      if(p.returns && p.age>=1 && p.age-dt<1){
        p.vx*=-1;p.vz*=-1;
        if(p.kind==='needle' && p.mesh)p.mesh.rotation.y+=Math.PI;
      }
      if(p.kind==='creeper'){
        const speed=Math.hypot(p.vx,p.vz)||5.7;
        const theta=Math.atan2(p.vx,p.vz), target=Math.atan2(player.pos.x-p.x,player.pos.z-p.z);
        const delta=Math.atan2(Math.sin(target-theta),Math.cos(target-theta));
        const angle=theta+Math.max(-2.2*dt,Math.min(2.2*dt,delta));
        p.vx=Math.sin(angle)*speed;p.vz=Math.cos(angle)*speed;
        if(Math.floor(p.age*20)!==Math.floor((p.age-dt)*20)){
          const rgb=[[1,.15,.25],[1,.55,.13],[1,1,.2],[.24,1,.45],[.18,.75,1],[.72,.24,1]][Math.floor(p.age*24)%6];
          this.effects.spawnBurst(new Vector3(p.x,.32,p.z),new Color4(rgb[0],rgb[1],rgb[2],.85),new Color4(rgb[0],rgb[1],rgb[2],.25),3,1.8,.46,.32,0);
        }
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.spin += dt * 10;
      p.sprite?.setPosition(p.x, p.z, 0.65);
      p.sprite?.setManualSpin(p.spin);
      p.sprite?.updateAnimation(dt, 0, 0);
      const height=p.kind==='creeper'?.35+Math.abs(Math.sin(p.age*13))*.3:p.kind==='statue'?1.42+Math.sin(Math.min(1,p.age)*Math.PI)*1.5:p.kind==='tarot'?1.1:p.kind==='juicyBag'?1.0+Math.sin(p.age*5)*.24:.7;
      p.mesh?.position.set(p.x,height,p.z);
      if(p.kind==='creeper' && p.mesh)p.mesh.scaling.x=p.vx>0?-1:1;
      if(p.mesh && p.kind!=='needle')p.mesh.rotation.z=p.kind==='creeper'?Math.sin(p.age*13)*.24:p.kind==='statue'?Math.sin(p.spin*.44)*.31:p.kind==='tarot'?p.spin*.36:p.spin;

      const hit = Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < p.radius + 0.5;
      const out = p.returns ? p.age>2 : p.age>(p.kind==='creeper'?5.0:3) || Math.hypot(p.x,p.z)>ARENA_CONFIG.radius+1.5;
      if (hit) {
        const kbMult = p.kind === 'statue' ? 2.25 : p.kind === 'tarot' || p.kind === 'needle' ? 1.4 : 1.25;
        const res = player.takeDamage(p.damage, p.x, p.z, addShake, false, kbMult);
        if (res === 'hit') {
          this.effects.spawnImpactFlare(p.x, 1.0, p.z, p.color, p.kind === 'statue' ? 3.8 : 2.3, 0.22);
          if (p.kind === 'powderOrb') this.onGlamourHit?.();
          p.sprite?.dispose();
          p.mesh?.dispose();
          p.mat?.dispose();
          this.projectiles.splice(i, 1);
          continue;
        }
      }
      if (out) {
        p.sprite?.dispose();
        p.mesh?.dispose();
        p.mat?.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.crescents.length - 1; i >= 0; i--) {
      const c = this.crescents[i];
      const step = c.speed * dt;
      c.x += c.dirX * step;
      c.z += c.dirZ * step;
      c.dist += step;
      c.mesh.position.set(c.x, 0.55, c.z);
      c.mat.alpha = Math.max(0, 0.94 * (1 - (c.dist / 18) ** 2));
      if (!c.hasHitPlayer) {
        const rx = player.pos.x - c.x;
        const rz = player.pos.z - c.z;
        const fwd = rx * c.dirX + rz * c.dirZ;
        const lat = Math.abs(rx * -c.dirZ + rz * c.dirX);
        if (Math.abs(fwd) <= 1.0 && lat <= c.width * 0.5) {
          const res = player.takeDamage(c.damage, c.x, c.z, addShake, false, 1.85);
          if (res === 'hit' || res === 'evaded') c.hasHitPlayer = true;
        }
      }
      if (c.dist >= 18) {
        c.mesh.dispose();
        c.mat.dispose();
        this.crescents.splice(i, 1);
      }
    }

    for (let i = this.radials.length - 1; i >= 0; i--) {
      const r = this.radials[i];
      r.radius += r.speed * dt;
      r.ring.scaling.set(r.radius, r.radius, 1);
      r.ring.rotation.y += dt * 1.4;
      r.mat.alpha = Math.max(0, 0.96 * (1 - (r.radius / r.maxRadius) ** 1.8));
      if (!r.hasHitPlayer) {
        const d = Math.hypot(player.pos.x - r.ox, player.pos.z - r.oz);
        if (Math.abs(d - r.radius * 0.8) < 0.6) {
          const res = player.takeDamage(r.damage, r.ox, r.oz, addShake, false, 2.0);
          if (res === 'hit' || res === 'evaded') r.hasHitPlayer = true;
        }
      }
      if (r.radius >= r.maxRadius) {
        r.ring.dispose();
        r.mat.dispose();
        this.radials.splice(i, 1);
      }
    }

    // Animate shared 8-frame plasma orb flipbook smoothly while orbitals exist
    if (this.orbitals.length > 0) {
      stepUvFrame(this.orbSheetTex, Math.floor(this.time * 16), 4, 2);
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.remaining -= dt;
      if(h.shape==='mayo' && h.warmup>0)h.mesh.scaling.setAll(.27+(1-h.warmup/.45)*.34);
      if (h.warmup > 0) {
        h.warmup -= dt;
        h.mat.alpha = 0.28 + Math.abs(Math.sin(this.time * 22)) * 0.42;
      } else {
        if (h.shape === 'mayo') {
          h.mesh.scaling.setAll(Math.min(1, h.mesh.scaling.x + dt * 0.48));
        } else if (h.shape === 'circle' || h.shape === 'thread') {
          h.mesh.rotation.y += dt * 1.3;
        }
        h.mat.alpha = h.shape === 'mayo' ? Math.min(0.86, h.remaining) : Math.min(0.92, h.remaining * 1.15);
        let inside = false;
        if (h.shape === 'strip') {
          const dx = player.pos.x - h.x;
          const dz = player.pos.z - h.z;
          const sx = Math.sin(h.angle);
          const sz = Math.cos(h.angle);
          const proj = Math.abs(dx * sx + dz * sz);
          const perp = Math.abs(dx * sz - dz * sx);
          inside = proj < h.length * 0.5 && perp < h.radius * 0.5;
        } else {
          inside = Math.hypot(player.pos.x - h.x, player.pos.z - h.z) < h.radius * h.mesh.scaling.x * 0.86;
        }
        if (inside) {
          if (h.slowFactor) player.applySlow(h.slowFactor, 0.3);
          h.tickTimer -= dt;
          if (h.tickTimer <= 0) {
            h.tickTimer = 0.55;
            player.takeDamage(h.damage, h.x, h.z, addShake, true);
          }
        }
      }
      if (h.remaining <= 0) {
        h.mesh.dispose();
        h.mat.dispose();
        this.hazards.splice(i, 1);
      }
    }

    for (let i = this.orbitals.length - 1; i >= 0; i--) {
      const o = this.orbitals[i];
      o.age += dt;
      if (!o.launched) {
        o.angle += dt * 2.4;
        o.x = this.pos.x + Math.cos(o.angle) * 3.1;
        o.z = this.pos.z + Math.sin(o.angle) * 3.1;
        o.mesh.position.set(o.x, 1.8 + Math.sin(this.time * 5 + i) * 0.25, o.z);
        if (o.age > 3.2) {
          o.mesh.dispose();
          o.mat.dispose();
          this.orbitals.splice(i, 1);
        }
      } else {
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        o.mesh.position.set(o.x, 1.2, o.z);
        if (Math.hypot(player.pos.x - o.x, player.pos.z - o.z) < 0.72) {
          player.takeDamage(o.damage, o.x, o.z, addShake, false, 1.35);
          this.effects.spawnImpactFlare(o.x, 1.2, o.z, new Color3(0.92, 0.72, 1.0), 2.4, 0.2);
          o.mesh.dispose();
          o.mat.dispose();
          this.orbitals.splice(i, 1);
          continue;
        }
        if (Math.hypot(o.x, o.z) > ARENA_CONFIG.radius + 2.5) {
          o.mesh.dispose();
          o.mat.dispose();
          this.orbitals.splice(i, 1);
        }
      }
    }

    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.age += dt;
      const duration = g.duration ?? 0.35;
      const progress = Math.min(1, g.age / duration);
      g.mat.alpha = (g.alpha ?? 0.48) * (1 - (g.grow ? progress ** 2 : progress));
      if (g.grow) {
        const scale = 0.82 + 0.38 * progress;
        g.mesh.scaling.set(scale, scale, 1);
      }
      if (g.age >= duration) {
        g.mesh.dispose();
        g.mat.dispose();
        this.ghosts.splice(i, 1);
      }
    }
  }

  tryDeflectYarnBall(
    hitX: number,
    hitZ: number,
    hitRadius: number,
    fromX: number,
    fromZ: number,
    isMelee: boolean,
    addShake: (v: number) => void,
  ): boolean {
    if (!this.yarnBall.isActive()) return false;
    const yp = this.yarnBall.getPosition();
    if (Math.hypot(hitX - yp.x, hitZ - yp.z) <= yp.radius + hitRadius) {
      return this.yarnBall.deflect(fromX, fromZ, isMelee ? 13.5 : 9.8, isMelee, addShake);
    }
    return false;
  }

  dispose(): void {
    this.clearHazards();
    this.dockSurge?.dispose();
    this.yarnBall.dispose();
    this.gelyaSun?.dispose();
    this.liOrcs?.dispose();
    this.yarnTex.dispose();
    for (const tex of this.anekimTextures.values()) tex.dispose();
    this.anekimTextures.clear();
    this.flourishMesh.dispose();
    this.flourishMat.dispose();
    for(const tex of this.specialTextures.values())tex.dispose();
    this.beamMesh.dispose();
    this.beamMat.dispose();
    this.beamRibbonH.dispose();
    this.beamRibbonV.dispose();
    this.beamRibbonMat.dispose();
    this.beamRibbonTex.dispose();
    this.beamTelTex.dispose();
    this.orbSheetTex.dispose();
    this.beamMuzzle.dispose();
    this.beamMuzzleMat.dispose();
    this.beamTelMesh.dispose();
    this.beamTelMat.dispose();
    this.beamRoot.dispose();
    this.healRing.dispose();
    this.healRingMat.dispose();
    this.companion.dispose();
    this.sprite.dispose();
  }
}
