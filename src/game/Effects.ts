import {
  Color3,
  Color4,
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

interface SlashFX {
  mesh: Mesh;
  mat: StandardMaterial;
  age: number;
  duration: number;
  startScale: number;
}

/**
 * Shared VFX helpers: particle bursts via Babylon ParticleSystem,
 * melee slash arcs, and ground telegraph primitives.
 */
export class Effects {
  readonly scene: Scene;
  private readonly particleTex: Texture;
  private readonly slashTex: Texture;
  private readonly mayoPuddleTex: Texture;
  private readonly activeSlashes: SlashFX[] = [];

  constructor(scene: Scene) {
    this.scene = scene;
    this.particleTex = new Texture(ASSETS.particle, scene);
    this.slashTex = new Texture(ASSETS.slash.path, scene);
    this.slashTex.hasAlpha = true;
    this.mayoPuddleTex = new Texture(ASSETS.mayoPuddle, scene);
    this.mayoPuddleTex.hasAlpha = true;
  }

  getMayoPuddleTexture(): Texture {
    return this.mayoPuddleTex;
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
    ps.maxSize = size * 1.3;
    ps.minLifeTime = lifetime * 0.55;
    ps.maxLifeTime = lifetime;
    ps.emitRate = 0;
    ps.manualEmitCount = count;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.gravity = new Vector3(0, gravityY, 0);
    ps.direction1 = new Vector3(-1, 0.3, -1);
    ps.direction2 = new Vector3(1, 1.4, 1);
    ps.minEmitPower = speed * 0.5;
    ps.maxEmitPower = speed;
    ps.updateSpeed = 0.016;
    ps.disposeOnStop = true;
    ps.targetStopDuration = lifetime + 0.1;
    ps.start();
  }

  spawnSlash(origin: Vector3, dirX: number, dirZ: number, range = 2.8): void {
    const angle = Math.atan2(dirX, dirZ);
    const mat = new StandardMaterial('slashMat', this.scene);
    mat.diffuseTexture = this.slashTex;
    mat.emissiveTexture = this.slashTex;
    mat.emissiveColor = new Color3(1.0, 0.9, 0.65);
    mat.diffuseColor = Color3.White();
    mat.useAlphaFromDiffuseTexture = true;
    mat.backFaceCulling = false;
    mat.disableLighting = true;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    mat.alpha = 0.95;

    const plane = MeshBuilder.CreatePlane('slashArc', { size: range * 1.15 }, this.scene);
    plane.material = mat;
    plane.rotation.x = Math.PI / 2;
    // Rotate so slash texture (+X arc) aligns with facing direction
    plane.rotation.y = angle - Math.PI / 2;
    plane.position.set(
      origin.x + dirX * (range * 0.42),
      1.15,
      origin.z + dirZ * (range * 0.42),
    );
    plane.scaling.setAll(0.75);

    this.activeSlashes.push({
      mesh: plane,
      mat,
      age: 0,
      duration: 0.2,
      startScale: 0.78,
    });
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
    for (let i = this.activeSlashes.length - 1; i >= 0; i--) {
      const fx = this.activeSlashes[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.duration);
      const scale = fx.startScale + t * 0.45;
      fx.mesh.scaling.set(scale, scale, 1);
      fx.mat.alpha = Math.max(0, 1 - t * t);
      if (fx.age >= fx.duration) {
        fx.mesh.dispose();
        fx.mat.dispose();
        this.activeSlashes.splice(i, 1);
      }
    }
  }

  dispose(): void {
    for (const fx of this.activeSlashes) {
      fx.mesh.dispose();
      fx.mat.dispose();
    }
    this.activeSlashes.length = 0;
    this.particleTex.dispose();
    this.slashTex.dispose();
    this.mayoPuddleTex.dispose();
  }
}
