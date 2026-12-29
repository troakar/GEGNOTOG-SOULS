import {
  Color3,
  Color4,
  Engine,
  Material,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from '@babylonjs/core';
import { ASSETS } from '../config/assets';

interface ActiveFX {
  mesh: Mesh;
  mat: StandardMaterial;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  spinSpeed: number;
  alphaStart: number;
  pow: number;
  // Optional flipbook sprite-sheet animation
  tex?: Texture;
  cols?: number;
  rows?: number;
  totalFrames?: number;
}

/** Step a shared-buffer cloned Texture's UV window to a cell in a cols x rows flipbook. */
export function stepUvFrame(tex: Texture, frameIdx: number, cols: number, rows: number): void {
  const total = cols * rows;
  const f = ((frameIdx % total) + total) % total;
  const col = f % cols;
  const row = Math.floor(f / cols);
  tex.uScale = 1 / cols;
  tex.vScale = 1 / rows;
  tex.uOffset = col / cols;
  // Babylon V=0 is bottom; PNG row 0 is top
  tex.vOffset = 1 - (row + 1) / rows;
}

/**
 * High-craft League-of-Legends-style animated VFX manager.
 * All static textures and animated 8-frame flipbook sheets are pre-baked offline
 * into public/assets/vfx/ (zero runtime CPU/shader cost — flies on iPhone Safari!).
 */
export class Effects {
  readonly scene: Scene;
  private readonly particleTex: Texture;
  private readonly slashTex: Texture;
  private readonly crescentTex: Texture;
  private readonly shockwaveTex: Texture;
  private readonly arcaneSigilTex: Texture;
  private readonly healLotusTex: Texture;
  private readonly flareTex: Texture;
  private readonly beamCoreTex: Texture;
  private readonly groundCrackTex: Texture;
  private readonly orbTex: Texture;
  private readonly slashSheetTex: Texture;
  private readonly explosionSheetTex: Texture;
  private readonly shockwaveSheetTex: Texture;
  private readonly orbSheetTex: Texture;
  private readonly beamSheetTex: Texture;
  private readonly mayoPuddleTex: Texture;
  private readonly activeFX: ActiveFX[] = [];

  constructor(scene: Scene) {
    this.scene = scene;
    const loadAlpha = (url: string) => {
      const t = new Texture(url, scene);
      t.hasAlpha = true;
      return t;
    };
    this.particleTex = loadAlpha(ASSETS.vfx.spark);
    this.slashTex = loadAlpha(ASSETS.vfx.slash);
    this.crescentTex = loadAlpha(ASSETS.vfx.crescent);
    this.shockwaveTex = loadAlpha(ASSETS.vfx.shockwave);
    this.arcaneSigilTex = loadAlpha(ASSETS.vfx.arcaneSigil);
    this.healLotusTex = loadAlpha(ASSETS.vfx.healLotus);
    this.flareTex = loadAlpha(ASSETS.vfx.flare);
    this.beamCoreTex = loadAlpha(ASSETS.vfx.beamCore);
    this.groundCrackTex = loadAlpha(ASSETS.vfx.groundCrack);
    this.orbTex = loadAlpha(ASSETS.vfx.orb);
    this.slashSheetTex = loadAlpha(ASSETS.vfx.slashSheet);
    this.explosionSheetTex = loadAlpha(ASSETS.vfx.explosionSheet);
    this.shockwaveSheetTex = loadAlpha(ASSETS.vfx.shockwaveSheet);
    this.orbSheetTex = loadAlpha(ASSETS.vfx.orbSheet);
    this.beamSheetTex = loadAlpha(ASSETS.vfx.beamSheet);
    this.mayoPuddleTex = loadAlpha(ASSETS.mayoPuddle);
  }

  getMayoPuddleTexture(): Texture { return this.mayoPuddleTex; }
  getCrescentTexture(): Texture { return this.crescentTex; }
  getShockwaveTexture(): Texture { return this.shockwaveTex; }
  getArcaneSigilTexture(): Texture { return this.arcaneSigilTex; }
  getHealLotusTexture(): Texture { return this.healLotusTex; }
  getFlareTexture(): Texture { return this.flareTex; }
  getBeamCoreTexture(): Texture { return this.beamCoreTex; }
  getGroundCrackTexture(): Texture { return this.groundCrackTex; }
  getOrbTexture(): Texture { return this.orbTex; }
  getOrbSheetTexture(): Texture { return this.orbSheetTex; }
  getBeamSheetTexture(): Texture { return this.beamSheetTex; }

  createAdditiveMaterial(name: string, tex: Texture, color: Color3, alpha = 0.92): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.diffuseColor = Color3.Black();
    mat.emissiveColor = color.clone();
    mat.specularColor = Color3.Black();
    mat.disableLighting = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    mat.alpha = alpha;
    mat.alphaMode = Engine.ALPHA_ADD;
    return mat;
  }

  spawnBurst(
    position: Vector3,
    color1: Color4,
    color2: Color4,
    count = 20,
    speed = 6,
    size = 0.45,
    lifetime = 0.45,
    gravityY = -6,
  ): void {
    const ps = new ParticleSystem('burst', count, this.scene);
    ps.particleTexture = this.particleTex;
    ps.emitter = position.clone();
    ps.minEmitBox = new Vector3(-0.2, 0, -0.2);
    ps.maxEmitBox = new Vector3(0.2, 0.25, 0.2);
    ps.color1 = color1;
    ps.color2 = color2;
    ps.colorDead = new Color4(color2.r, color2.g, color2.b, 0);
    ps.minSize = size * 0.55;
    ps.maxSize = size * 1.35;
    ps.minLifeTime = lifetime * 0.52;
    ps.maxLifeTime = lifetime;
    ps.emitRate = 0;
    ps.manualEmitCount = count;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.gravity = new Vector3(0, gravityY, 0);
    ps.direction1 = new Vector3(-1, 0.3, -1);
    ps.direction2 = new Vector3(1, 1.45, 1);
    ps.minEmitPower = speed * 0.5;
    ps.maxEmitPower = speed;
    ps.updateSpeed = 0.016;
    ps.disposeOnStop = true;
    ps.targetStopDuration = lifetime + 0.1;
    ps.start();
  }

  /** Play any cols x rows pre-baked VFX flipbook sheet once with smooth additive blending. */
  private spawnFlipbook(
    baseTex: Texture,
    cols: number,
    rows: number,
    x: number,
    y: number,
    z: number,
    color: Color3,
    size: number,
    duration: number,
    billboard: boolean,
    rotY = 0,
    startScale = 0.88,
    endScale = 1.18,
  ): void {
    const tex = baseTex.clone();
    tex.wrapU = Texture.CLAMP_ADDRESSMODE;
    tex.wrapV = Texture.CLAMP_ADDRESSMODE;
    stepUvFrame(tex, 0, cols, rows);

    const mat = this.createAdditiveMaterial('flipFXMat', tex, color, 1.0);
    const mesh = MeshBuilder.CreatePlane('flipFX', { size }, this.scene);
    if (billboard) {
      mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
      mesh.rotation.z = Math.random() * Math.PI * 2;
    } else {
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.y = rotY;
    }
    mesh.position.set(x, y, z);
    mesh.material = mat;
    mesh.isPickable = false;

    this.activeFX.push({
      mesh,
      mat,
      age: 0,
      duration,
      startScale,
      endScale,
      spinSpeed: billboard ? 0.8 : 0.4,
      alphaStart: 1.0,
      pow: 3.2,
      tex,
      cols,
      rows,
      totalFrames: cols * rows,
    });
  }

  /** Animated League-of-Legends impact explosion flipbook + crisp incandescent star flare. */
  spawnImpactFlare(
    x: number,
    y: number,
    z: number,
    color: Color3,
    size = 2.6,
    duration = 0.28,
  ): void {
    this.spawnFlipbook(
      this.explosionSheetTex,
      4,
      2,
      x,
      y,
      z,
      Color3.Lerp(color, Color3.White(), 0.25),
      size * 1.15,
      Math.max(0.24, duration),
      true,
      0,
      0.85,
      1.24,
    );
  }

  /** Animated crackling shockwave flipbook ring + optional glowing crater crack decal. */
  spawnGroundShockwave(
    x: number,
    z: number,
    color: Color3,
    maxDiameter = 6.5,
    duration = 0.52,
    withCrack = false,
  ): void {
    this.spawnFlipbook(
      this.shockwaveSheetTex,
      4,
      2,
      x,
      0.14,
      z,
      color,
      maxDiameter,
      duration,
      false,
      Math.random() * Math.PI * 2,
      0.92,
      1.12,
    );

    if (withCrack) {
      const cMat = this.createAdditiveMaterial('crackMat', this.groundCrackTex, color.scale(0.95), 0.92);
      const cMesh = MeshBuilder.CreatePlane('crackDecal', { size: maxDiameter * 0.78 }, this.scene);
      cMesh.rotation.x = Math.PI / 2;
      cMesh.rotation.y = Math.random() * Math.PI * 2;
      cMesh.position.set(x, 0.08, z);
      cMesh.material = cMat;
      cMesh.isPickable = false;
      this.activeFX.push({
        mesh: cMesh,
        mat: cMat,
        age: 0,
        duration: 1.9,
        startScale: 0.9,
        endScale: 1.0,
        spinSpeed: 0,
        alphaStart: 0.92,
        pow: 2.2,
      });
    }
  }

  /** Dual-layered animated sweeping anime/LoL crescent sword slash flipbook! */
  spawnSlash(origin: Vector3, dirX: number, dirZ: number, range = 2.8, tint = new Color3(1.0, 0.84, 0.42)): void {
    const angle = Math.atan2(dirX, dirZ);
    const sx = origin.x + dirX * (range * 0.42);
    const sz = origin.z + dirZ * (range * 0.42);

    this.spawnFlipbook(
      this.slashSheetTex,
      4,
      2,
      sx,
      1.22,
      sz,
      new Color3(1.0, 0.97, 0.88),
      range * 1.48,
      0.24,
      false,
      angle - Math.PI / 2,
      0.9,
      1.18,
    );
    this.spawnFlipbook(
      this.slashSheetTex,
      4,
      2,
      sx - dirX * 0.25,
      1.1,
      sz - dirZ * 0.25,
      tint,
      range * 1.72,
      0.3,
      false,
      angle - Math.PI / 2 - 0.14,
      0.94,
      1.28,
    );
  }

  createEmissiveMaterial(name: string, color: Color3, alpha = 0.6): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.emissiveColor = color.clone();
    mat.diffuseColor = color.clone();
    mat.specularColor = Color3.Black();
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.alpha = alpha;
    return mat;
  }

  update(dt: number): void {
    for (let i = this.activeFX.length - 1; i >= 0; i--) {
      const fx = this.activeFX[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.duration);
      const easeOut = 1 - (1 - t) * (1 - t);
      const scale = fx.startScale + (fx.endScale - fx.startScale) * easeOut;
      fx.mesh.scaling.set(scale, scale, 1);

      if (fx.tex && fx.cols && fx.rows && fx.totalFrames) {
        const frame = Math.min(fx.totalFrames - 1, Math.floor(t * fx.totalFrames));
        stepUvFrame(fx.tex, frame, fx.cols, fx.rows);
      }
      if (fx.spinSpeed !== 0) {
        if (fx.mesh.billboardMode === Mesh.BILLBOARDMODE_ALL) {
          fx.mesh.rotation.z += fx.spinSpeed * dt;
        } else {
          fx.mesh.rotation.y += fx.spinSpeed * dt;
        }
      }
      fx.mat.alpha = Math.max(0, fx.alphaStart * (1 - Math.pow(t, fx.pow)));
      if (fx.age >= fx.duration) {
        fx.mesh.dispose();
        fx.mat.dispose();
        fx.tex?.dispose();
        this.activeFX.splice(i, 1);
      }
    }
  }

  dispose(): void {
    for (const fx of this.activeFX) {
      fx.mesh.dispose();
      fx.mat.dispose();
      fx.tex?.dispose();
    }
    this.activeFX.length = 0;
    this.particleTex.dispose();
    this.slashTex.dispose();
    this.crescentTex.dispose();
    this.shockwaveTex.dispose();
    this.arcaneSigilTex.dispose();
    this.healLotusTex.dispose();
    this.flareTex.dispose();
    this.beamCoreTex.dispose();
    this.groundCrackTex.dispose();
    this.orbTex.dispose();
    this.slashSheetTex.dispose();
    this.explosionSheetTex.dispose();
    this.shockwaveSheetTex.dispose();
    this.orbSheetTex.dispose();
    this.beamSheetTex.dispose();
    this.mayoPuddleTex.dispose();
  }
}
