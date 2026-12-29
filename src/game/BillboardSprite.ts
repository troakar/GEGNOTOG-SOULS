import {
  Color3,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
} from '@babylonjs/core';
import type { SpriteAssetConfig } from '../config/assets';
import { SpriteAnimator, type SpriteAnimProfile } from './SpriteAnimator';

export interface BillboardSpriteOptions {
  name: string;
  asset: SpriteAssetConfig;
  billboardMode?: number;
  withShadow?: boolean;
  unlit?: boolean;
  shadowRadius?: number;
  emissiveTint?: Color3;
  animProfile?: SpriteAnimProfile;
  preserveAspect?: boolean;
}

/**
 * Billboard sprite rendered inside 3D space with procedural bobbing,
 * tilt/lean, squash-and-stretch, hit flashes, horizontal flip, and texture swap.
 */
export class BillboardSprite {
  readonly root: TransformNode;
  readonly billboard: TransformNode;
  private plane: Mesh;
  private readonly material: StandardMaterial;
  private shadow: Mesh | null = null;
  private readonly scene: Scene;

  animator: SpriteAnimator | null = null;
  private aspectScaleX = 1;
  private aspectScaleY = 1;
  private baseWidth: number;
  private baseHeight: number;
  private baseYOffset: number;
  private extraHeight = 0;

  private facingSign = 1;
  private animTime = Math.random() * 10;

  private squashScaleX = 1;
  private squashScaleY = 1;
  private squashTimer = 0;
  private squashDuration = 0;

  private flashTimer = 0;
  private flashDuration = 0;
  private flashColor = new Color3(1, 1, 1);
  private readonly baseEmissive: Color3;

  private currentAlpha = 1;
  private manualTilt = 0;
  private manualSpin = 0;

  constructor(scene: Scene, options: BillboardSpriteOptions) {
    this.scene = scene;
    this.baseWidth = options.asset.width;
    this.baseHeight = options.asset.height;
    this.baseYOffset = options.asset.yOffset;
    this.baseEmissive = options.emissiveTint ?? new Color3(0.82, 0.82, 0.82);

    this.root = new TransformNode(`${options.name}_root`, scene);
    this.billboard = new TransformNode(`${options.name}_bb`, scene);
    this.billboard.parent = this.root;
    this.billboard.billboardMode = options.billboardMode ?? TransformNode.BILLBOARDMODE_Y;

    this.material = new StandardMaterial(`${options.name}_mat`, scene);
    const tex = new Texture(options.asset.path, scene);
    tex.hasAlpha = true;
    this.material.diffuseTexture = tex;
    this.material.emissiveTexture = tex;
    if (options.unlit) {
      this.material.disableLighting = true;
      this.material.diffuseColor = Color3.Black();
    } else {
      this.material.diffuseColor = new Color3(1, 1, 1);
    }
    this.material.emissiveColor = this.baseEmissive.clone();
    this.material.specularColor = Color3.Black();
    this.material.useAlphaFromDiffuseTexture = true;
    this.material.backFaceCulling = false;
    this.material.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    this.material.alphaCutOff = 0.08;

    this.plane = this.createPlane(options.name);

    if (options.animProfile) {
      this.animator = new SpriteAnimator(options.animProfile);
    }

    if (options.preserveAspect) {
      const initW = this.baseWidth;
      const initH = this.baseHeight;
      tex.onLoadObservable.addOnce(() => {
        if (this.plane.isDisposed()) return;
        const { width: tw, height: th } = tex.getSize();
        if (tw > 0 && th > 0) {
          const aspect = tw / th;
          const targetH = aspect > 1.25 ? initH / Math.sqrt(aspect) : initH;
          const targetW = targetH * aspect;
          this.aspectScaleX = targetW / initW;
          this.aspectScaleY = targetH / initH;
          this.baseWidth = targetW;
          this.baseHeight = targetH;
          this.baseYOffset = targetH * 0.5;
          this.plane.position.y = this.baseYOffset + this.extraHeight;
          this.plane.scaling.set(this.facingSign * this.aspectScaleX, this.aspectScaleY, 1);
          if (this.shadow) {
            const sr = Math.max(0.35, targetW * 0.36) / (options.shadowRadius ?? initW * 0.34);
            this.shadow.scaling.set(sr, sr, 1);
          }
        }
      });
    }

    if (options.withShadow) {
      const shadowMat = new StandardMaterial(`${options.name}_shadow_mat`, scene);
      shadowMat.diffuseColor = Color3.Black();
      shadowMat.emissiveColor = Color3.Black();
      shadowMat.specularColor = Color3.Black();
      shadowMat.alpha = 0.42;
      shadowMat.disableLighting = true;
      shadowMat.backFaceCulling = false;

      this.shadow = MeshBuilder.CreateDisc(
        `${options.name}_shadow`,
        { radius: options.shadowRadius ?? options.asset.width * 0.34, tessellation: 20 },
        scene,
      );
      this.shadow.rotation.x = Math.PI / 2;
      this.shadow.position.y = 0.03;
      this.shadow.material = shadowMat;
      this.shadow.parent = this.root;
    }
  }

  private createPlane(name: string): Mesh {
    const plane = MeshBuilder.CreatePlane(
      `${name}_plane`,
      { width: this.baseWidth, height: this.baseHeight },
      this.scene,
    );
    plane.material = this.material;
    plane.parent = this.billboard;
    plane.position.y = this.baseYOffset + this.extraHeight;
    return plane;
  }

  setPosition(x: number, z: number, y = 0): void {
    this.root.position.set(x, y, z);
  }

  setExtraHeight(h: number): void {
    this.extraHeight = h;
    if (this.shadow) {
      const scale = Math.max(0.55, 1 - h * 0.14);
      this.shadow.scaling.set(scale, scale, 1);
      if (this.shadow.material) {
        this.shadow.material.alpha = Math.max(0.18, 0.42 - h * 0.08);
      }
    }
  }

  setFacing(dirX: number): void {
    if (Math.abs(dirX) > 0.05) {
      this.facingSign = dirX >= 0 ? 1 : -1;
    }
  }

  setAlpha(alpha: number): void {
    this.currentAlpha = Math.max(0, Math.min(1, alpha));
    this.material.alpha = this.currentAlpha;
  }

  setManualTilt(tiltRad: number): void {
    this.manualTilt = tiltRad;
  }

  setManualSpin(spinRad: number): void {
    this.manualSpin = spinRad;
  }

  setWallRotation(yawRad: number): void {
    this.billboard.billboardMode = TransformNode.BILLBOARDMODE_NONE;
    this.billboard.rotation.y = yawRad;
  }

  triggerSquash(sx: number, sy: number, duration: number): void {
    this.squashScaleX = sx;
    this.squashScaleY = sy;
    this.squashTimer = duration;
    this.squashDuration = Math.max(0.01, duration);
  }

  flash(color: Color3, duration: number): void {
    this.flashColor.copyFrom(color);
    this.flashTimer = duration;
    this.flashDuration = Math.max(0.01, duration);
  }

  setAnimProfile(profile: SpriteAnimProfile | null): void {
    if (!profile) {
      this.animator = null;
    } else if (this.animator) {
      this.animator.setProfile(profile);
    } else {
      this.animator = new SpriteAnimator(profile);
    }
  }

  setBaseEmissive(color: Color3): void {
    this.baseEmissive.copyFrom(color);
  }

  setVisible(visible: boolean): void {
    this.root.setEnabled(visible);
  }

  /**
   * Swap texture & dimensions (e.g., boss phase 1 -> floating head phase 2).
   */
  setTexture(asset: SpriteAssetConfig): void {
    const oldTex = this.material.diffuseTexture;
    const newTex = new Texture(asset.path, this.scene);
    newTex.hasAlpha = true;
    this.material.diffuseTexture = newTex;
    this.material.emissiveTexture = newTex;
    oldTex?.dispose();

    const oldName = this.plane.name.replace(/_plane$/, '');
    this.plane.dispose();
    this.baseWidth = asset.width;
    this.baseHeight = asset.height;
    this.baseYOffset = asset.yOffset;
    this.plane = this.createPlane(oldName);
  }

  updateAnimation(
    dt: number,
    moveSpeedRatio: number,
    lateralVel: number,
    hoverBob = false,
  ): void {
    this.animTime += dt;

    // Squash & stretch recovery
    let sx = 1;
    let sy = 1;
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
      const t = this.squashTimer / this.squashDuration;
      sx = 1 + (this.squashScaleX - 1) * t;
      sy = 1 + (this.squashScaleY - 1) * t;
    }

    let animFlash = 0;
    if (this.animator) {
      const out = this.animator.update(dt, moveSpeedRatio, lateralVel, hoverBob);
      const flip = out.glitchFlip ? -1 : 1;
      this.plane.position.x = out.offsetX;
      this.plane.position.y = this.baseYOffset + this.extraHeight + out.offsetY;
      this.plane.scaling.set(
        this.facingSign * flip * sx * out.scaleX * this.aspectScaleX,
        sy * out.scaleY * this.aspectScaleY,
        1,
      );
      this.plane.rotation.z = out.rotationZ + this.manualTilt + this.manualSpin;
      animFlash = out.flashMix;
    } else {
      // Legacy bobbing motion (e.g. projectiles)
      const speedClamped = Math.min(1.4, Math.max(0, moveSpeedRatio));
      const bob = hoverBob
        ? Math.sin(this.animTime * 3.8) * 0.24
        : speedClamped > 0.08
          ? Math.abs(Math.sin(this.animTime * 11.0)) * 0.14 * speedClamped
          : Math.sin(this.animTime * 2.5) * 0.035;

      const breathe = 1 + Math.sin(this.animTime * 2.8) * 0.018;

      this.plane.position.x = 0;
      this.plane.position.y = this.baseYOffset + this.extraHeight + bob;
      this.plane.scaling.set(this.facingSign * sx * this.aspectScaleX, sy * breathe * this.aspectScaleY, 1);

      const moveLean = Math.max(-0.22, Math.min(0.22, -lateralVel * 0.025));
      const sway = hoverBob ? Math.sin(this.animTime * 2.1) * 0.08 : 0;
      this.plane.rotation.z = moveLean + sway + this.manualTilt + this.manualSpin;
    }

    // Hit flash tint (plus animator damage/glitch flash)
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const t = Math.max(animFlash, this.flashTimer / this.flashDuration);
      Color3.LerpToRef(this.baseEmissive, this.flashColor, t, this.material.emissiveColor);
      this.material.emissiveTexture = t > 0.55 ? null : this.material.diffuseTexture;
    } else if (animFlash > 0.01) {
      Color3.LerpToRef(this.baseEmissive, new Color3(1, 0.96, 0.85), Math.min(1, animFlash), this.material.emissiveColor);
      if (!this.material.emissiveTexture) {
        this.material.emissiveTexture = this.material.diffuseTexture;
      }
    } else {
      this.material.emissiveColor.copyFrom(this.baseEmissive);
      if (!this.material.emissiveTexture) {
        this.material.emissiveTexture = this.material.diffuseTexture;
      }
    }
  }

  dispose(): void {
    this.material.diffuseTexture?.dispose();
    this.material.dispose();
    this.plane.dispose();
    this.shadow?.material?.dispose();
    this.shadow?.dispose();
    this.billboard.dispose();
    this.root.dispose();
  }
}
