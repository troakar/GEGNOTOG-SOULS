import {
  Color3,
  DynamicTexture,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
} from '@babylonjs/core';

export type FaceExpression =
  | 'neutral'
  | 'lookLeft'
  | 'lookRight'
  | 'smirk'
  | 'angry'
  | 'fierce'
  | 'roar'
  | 'evilGrin'
  | 'wince'
  | 'shocked'
  | 'confused'
  | 'closedEyes'
  | 'laugh'
  | 'victory'
  | 'smug'
  | 'ko';

const FACE_UV_MAP: Record<FaceExpression, readonly [number, number]> = {
  neutral: [0, 0],
  lookLeft: [1, 0],
  lookRight: [2, 0],
  smirk: [3, 0],
  angry: [0, 1],
  fierce: [1, 1],
  roar: [2, 1],
  evilGrin: [3, 1],
  wince: [0, 2],
  shocked: [1, 2],
  confused: [2, 2],
  closedEyes: [3, 2],
  laugh: [0, 3],
  victory: [1, 3],
  smug: [2, 3],
  ko: [3, 3],
};

export interface CharacterSpriteOptions {
  name: string;
  bodySvgPath: string;
  faceSheetPath: string;
  staticFace?: boolean;
  bodyWidth: number;
  bodyHeight: number;
  headSize: number;
  headOffsetY: number;
  shadowRadius?: number;
  emissiveTint?: Color3;
}

/**
 * Layered billboard character rig combining a crisp SVG vector body
 * (rasterized onto a 512x512 DynamicTexture for universal WebGL compatibility)
 * with a live 4x4 expressive photo head sheet, plus a Phase 2 flying-head halo mode.
 */
export class CharacterSprite {
  readonly root: TransformNode;
  readonly billboard: TransformNode;
  private readonly animGroup: TransformNode;
  private readonly scene: Scene;

  private readonly bodyPlane: Mesh;
  private readonly bodyMat: StandardMaterial;
  private bodyTex: DynamicTexture;

  private readonly headPlane: Mesh;
  private readonly headMat: StandardMaterial;
  private headTex: Texture;

  private haloPlane: Mesh | null = null;
  private haloMat: StandardMaterial | null = null;
  private haloTex: DynamicTexture | null = null;

  private readonly shadow: Mesh;

  private readonly bodyWidth: number;
  private readonly bodyHeight: number;
  private readonly baseHeadSize: number;
  private readonly baseHeadOffsetY: number;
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
  private flyingHeadMode = false;
  private readonly staticFace: boolean;
  private currentExpression: FaceExpression = 'neutral';
  private bodyLoadToken = 0;
  private haloLoadToken = 0;

  constructor(scene: Scene, options: CharacterSpriteOptions) {
    this.scene = scene;
    this.bodyWidth = options.bodyWidth;
    this.bodyHeight = options.bodyHeight;
    this.baseHeadSize = options.headSize;
    this.baseHeadOffsetY = options.headOffsetY;
    this.staticFace = Boolean(options.staticFace);
    this.baseEmissive = options.emissiveTint ?? new Color3(0.92, 0.9, 0.88);

    this.root = new TransformNode(`${options.name}_root`, scene);
    this.billboard = new TransformNode(`${options.name}_bb`, scene);
    this.billboard.parent = this.root;
    this.billboard.billboardMode = TransformNode.BILLBOARDMODE_Y;

    this.animGroup = new TransformNode(`${options.name}_anim`, scene);
    this.animGroup.parent = this.billboard;

    // SVG vector body layer
    this.bodyTex = new DynamicTexture(`${options.name}_body_tex`, { width: 512, height: 512 }, scene, false);
    this.bodyTex.hasAlpha = true;
    this.bodyMat = new StandardMaterial(`${options.name}_body_mat`, scene);
    this.bodyMat.diffuseTexture = this.bodyTex;
    this.bodyMat.emissiveTexture = this.bodyTex;
    this.bodyMat.diffuseColor = Color3.White();
    this.bodyMat.emissiveColor = this.baseEmissive.clone();
    this.bodyMat.specularColor = Color3.Black();
    this.bodyMat.useAlphaFromDiffuseTexture = true;
    this.bodyMat.backFaceCulling = false;
    this.bodyMat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    this.bodyMat.alphaCutOff = 0.08;

    this.bodyPlane = MeshBuilder.CreatePlane(
      `${options.name}_body`,
      { width: this.bodyWidth, height: this.bodyHeight },
      scene,
    );
    this.bodyPlane.parent = this.animGroup;
    this.bodyPlane.position.y = this.bodyHeight * 0.5;
    this.bodyPlane.material = this.bodyMat;

    // Photo head layer (4x4 sheet or static 1x1 mask)
    this.headTex = new Texture(options.faceSheetPath, scene);
    this.headTex.hasAlpha = true;
    this.headTex.uScale = this.staticFace ? 1 : 0.25;
    this.headTex.vScale = this.staticFace ? 1 : 0.25;
    this.headMat = new StandardMaterial(`${options.name}_head_mat`, scene);
    this.headMat.diffuseTexture = this.headTex;
    this.headMat.emissiveTexture = this.headTex;
    this.headMat.diffuseColor = Color3.White();
    this.headMat.emissiveColor = this.baseEmissive.clone();
    this.headMat.specularColor = Color3.Black();
    this.headMat.useAlphaFromDiffuseTexture = true;
    this.headMat.backFaceCulling = false;
    this.headMat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    this.headMat.alphaCutOff = 0.1;

    this.headPlane = MeshBuilder.CreatePlane(
      `${options.name}_head`,
      { width: this.baseHeadSize, height: this.baseHeadSize },
      scene,
    );
    this.headPlane.parent = this.animGroup;
    this.headPlane.position.set(0, this.baseHeadOffsetY, -0.06);
    this.headPlane.material = this.headMat;

    // Ground shadow disc
    const shadowMat = new StandardMaterial(`${options.name}_shadow_mat`, scene);
    shadowMat.diffuseColor = Color3.Black();
    shadowMat.emissiveColor = Color3.Black();
    shadowMat.specularColor = Color3.Black();
    shadowMat.alpha = 0.44;
    shadowMat.disableLighting = true;
    shadowMat.backFaceCulling = false;
    this.shadow = MeshBuilder.CreateDisc(
      `${options.name}_shadow`,
      { radius: options.shadowRadius ?? this.bodyWidth * 0.34, tessellation: 22 },
      scene,
    );
    this.shadow.rotation.x = Math.PI / 2;
    this.shadow.position.y = 0.03;
    this.shadow.material = shadowMat;
    this.shadow.parent = this.root;

    this.setBodySvg(options.bodySvgPath);
    this.setExpression('neutral');
  }

  private drawSvgToTexture(svgPath: string, tex: DynamicTexture, isValid: () => boolean): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!isValid()) return;
      const ctx = tex.getContext();
      ctx.clearRect(0, 0, 512, 512);
      ctx.drawImage(img, 0, 0, 512, 512);
      tex.update(true);
    };
    img.src = svgPath;
  }

  setBodySvg(svgPath: string): void {
    const token = ++this.bodyLoadToken;
    this.drawSvgToTexture(svgPath, this.bodyTex, () => token === this.bodyLoadToken);
  }

  setFaceSheet(faceSheetPath: string): void {
    const oldTex = this.headTex;
    const newTex = new Texture(faceSheetPath, this.scene);
    newTex.hasAlpha = true;
    newTex.uScale = this.staticFace ? 1 : 0.25;
    newTex.vScale = this.staticFace ? 1 : 0.25;
    this.headTex = newTex;
    this.headMat.diffuseTexture = newTex;
    this.headMat.emissiveTexture = newTex;
    oldTex.dispose();
    this.setExpression(this.currentExpression);
  }

  setExpression(expr: FaceExpression): void {
    this.currentExpression = expr;
    if (this.staticFace) {
      this.headTex.uOffset = 0;
      this.headTex.vOffset = 0;
      return;
    }
    const [col, row] = FACE_UV_MAP[expr];
    this.headTex.uOffset = col * 0.25;
    // Babylon's default invertY=true places vOffset=0 at bottom row (row=3)
    this.headTex.vOffset = 1 - (row + 1) * 0.25;
  }

  setFlyingHeadMode(enabled: boolean, haloSvgPath?: string): void {
    this.flyingHeadMode = enabled;
    this.bodyPlane.setEnabled(!enabled);

    if (enabled) {
      if (!this.haloPlane && haloSvgPath) {
        this.haloTex = new DynamicTexture(`${this.root.name}_halo_tex`, { width: 512, height: 512 }, this.scene, false);
        this.haloTex.hasAlpha = true;
        this.haloMat = new StandardMaterial(`${this.root.name}_halo_mat`, this.scene);
        this.haloMat.diffuseTexture = this.haloTex;
        this.haloMat.emissiveTexture = this.haloTex;
        this.haloMat.emissiveColor = new Color3(1.0, 0.92, 0.72);
        this.haloMat.diffuseColor = Color3.White();
        this.haloMat.useAlphaFromDiffuseTexture = true;
        this.haloMat.backFaceCulling = false;
        this.haloMat.disableLighting = true;
        this.haloMat.transparencyMode = Material.MATERIAL_ALPHABLEND;

        this.haloPlane = MeshBuilder.CreatePlane(
          `${this.root.name}_halo`,
          { width: this.baseHeadSize * 2.55, height: this.baseHeadSize * 2.55 },
          this.scene,
        );
        this.haloPlane.parent = this.animGroup;
        this.haloPlane.position.set(0, this.baseHeadOffsetY * 0.72, 0.08);
        this.haloPlane.material = this.haloMat;
      }
      if (haloSvgPath && this.haloTex) {
        const token = ++this.haloLoadToken;
        this.drawSvgToTexture(haloSvgPath, this.haloTex, () => token === this.haloLoadToken);
      }
      this.haloPlane?.setEnabled(true);
      this.headPlane.scaling.set(1.68, 1.68, 1);
      this.headPlane.position.set(0, this.baseHeadOffsetY * 0.72, -0.06);
    } else {
      this.haloPlane?.setEnabled(false);
      this.headPlane.scaling.set(1, 1, 1);
      this.headPlane.position.set(0, this.baseHeadOffsetY, -0.06);
    }
  }

  setPosition(x: number, z: number, y = 0): void {
    this.root.position.set(x, y, z);
  }

  setExtraHeight(h: number): void {
    this.extraHeight = h;
    const scale = Math.max(0.55, 1 - h * 0.14);
    this.shadow.scaling.set(scale, scale, 1);
    if (this.shadow.material) {
      this.shadow.material.alpha = Math.max(0.18, 0.44 - h * 0.08);
    }
  }

  setFacing(dirX: number): void {
    if (Math.abs(dirX) > 0.05) {
      this.facingSign = dirX >= 0 ? 1 : -1;
    }
  }

  setAlpha(alpha: number): void {
    this.currentAlpha = Math.max(0, Math.min(1, alpha));
    this.bodyMat.alpha = this.currentAlpha;
    this.headMat.alpha = this.currentAlpha;
    if (this.haloMat) this.haloMat.alpha = this.currentAlpha;
  }

  setManualTilt(tiltRad: number): void {
    this.manualTilt = tiltRad;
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

  setBaseEmissive(color: Color3): void {
    this.baseEmissive.copyFrom(color);
  }

  setVisible(visible: boolean): void {
    this.root.setEnabled(visible);
  }

  updateAnimation(dt: number, moveSpeedRatio: number, lateralVel: number, hoverBob = false): void {
    this.animTime += dt;

    let sx = 1;
    let sy = 1;
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
      const t = this.squashTimer / this.squashDuration;
      sx = 1 + (this.squashScaleX - 1) * t;
      sy = 1 + (this.squashScaleY - 1) * t;
    }

    const speedClamped = Math.min(1.4, Math.max(0, moveSpeedRatio));
    const bob = hoverBob || this.flyingHeadMode
      ? Math.sin(this.animTime * 3.8) * 0.26
      : speedClamped > 0.08
        ? Math.abs(Math.sin(this.animTime * 11.5)) * 0.14 * speedClamped
        : Math.sin(this.animTime * 2.5) * 0.035;

    const breathe = 1 + Math.sin(this.animTime * 2.8) * 0.016;
    const moveLean = Math.max(-0.22, Math.min(0.22, -lateralVel * 0.024));
    const sway = hoverBob || this.flyingHeadMode ? Math.sin(this.animTime * 2.2) * 0.09 : 0;

    this.animGroup.position.y = this.extraHeight + bob;
    this.animGroup.scaling.set(sx, sy * breathe, 1);
    this.animGroup.rotation.z = moveLean + sway + this.manualTilt;

    // Flip body horizontally, keep face un-mirrored (or subtle turn tilt)
    this.bodyPlane.scaling.x = this.facingSign;
    const headBob = Math.sin(this.animTime * 5.2) * (speedClamped > 0.1 ? 0.045 : 0.015);
    const targetHeadY = this.flyingHeadMode ? this.baseHeadOffsetY * 0.72 : this.baseHeadOffsetY;
    this.headPlane.position.y = targetHeadY + headBob;
    this.headPlane.rotation.z = this.facingSign * (this.flyingHeadMode ? 0.06 : 0.03) * Math.sin(this.animTime * 2.6);

    if (this.haloPlane && this.flyingHeadMode) {
      this.haloPlane.rotation.z += dt * 0.65;
      const haloPulse = 1 + Math.sin(this.animTime * 4.5) * 0.06;
      this.haloPlane.scaling.set(haloPulse, haloPulse, 1);
    }

    // Hit flash tint on both body and head
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const t = this.flashTimer / this.flashDuration;
      Color3.LerpToRef(this.baseEmissive, this.flashColor, t, this.bodyMat.emissiveColor);
      Color3.LerpToRef(this.baseEmissive, this.flashColor, t, this.headMat.emissiveColor);
      this.bodyMat.emissiveTexture = t > 0.55 ? null : this.bodyTex;
      this.headMat.emissiveTexture = t > 0.55 ? null : this.headTex;
    } else {
      this.bodyMat.emissiveColor.copyFrom(this.baseEmissive);
      this.headMat.emissiveColor.copyFrom(this.baseEmissive);
      if (!this.bodyMat.emissiveTexture) this.bodyMat.emissiveTexture = this.bodyTex;
      if (!this.headMat.emissiveTexture) this.headMat.emissiveTexture = this.headTex;
    }
  }

  dispose(): void {
    this.bodyTex.dispose();
    this.bodyMat.dispose();
    this.bodyPlane.dispose();
    this.headTex.dispose();
    this.headMat.dispose();
    this.headPlane.dispose();
    this.haloTex?.dispose();
    this.haloMat?.dispose();
    this.haloPlane?.dispose();
    this.shadow.dispose();
    this.billboard.dispose();
    this.root.dispose();
  }
}
