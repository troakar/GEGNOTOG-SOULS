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
  Vector3,
} from '@babylonjs/core';
import type { BodyStyleConfig } from '../config/bosses';
import type { FaceExpression } from './CharacterSprite';
import {
  AfterimageTrail,
  SPRITE_PROFILES,
  SpriteAnimator,
  type SpriteAnimProfile,
  type SpriteAnimState,
} from './SpriteAnimator';

export type PuppetPose =
  | 'idle'
  | 'walk'
  | 'windup'
  | 'attack'
  | 'cast'
  | 'dash'
  | 'roll'
  | 'hurt'
  | 'fire'
  | 'collapsed';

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

export interface PuppetRigOptions {
  name: string;
  bodyStyle: BodyStyleConfig;
  faceSheetPath: string;
  staticFace?: boolean;
  bodyWidth: number;
  bodyHeight: number;
  headSize: number;
  headOffsetY: number;
  shadowRadius?: number;
  emissiveTint?: Color3;
  animProfile?: SpriteAnimProfile;
}

/**
 * Shared articulated vector puppet rig drawn onto a crisp DynamicTexture
 * (torso, shoulders, forearms, hands, thighs, shins, outfit & signature weapon)
 * paired with a separate photographic head billboard (`disableLighting = true`
 * so faces are NEVER blown out by scene lights or the PS1/PSP shader!).
 */
export class PuppetRig {
  readonly root: TransformNode;
  readonly billboard: TransformNode;
  readonly animator: SpriteAnimator;
  private readonly afterimages = new AfterimageTrail(3);
  private afterimageTint = new Color3(0.85, 0.9, 1.0);
  private readonly animGroup: TransformNode;
  private readonly scene: Scene;

  private readonly bodyPlane: Mesh;
  private readonly bodyMat: StandardMaterial;
  private readonly bodyTex: DynamicTexture;

  private readonly headPlane: Mesh;
  private readonly headMat: StandardMaterial;
  private headTex: Texture;

  private haloPlane: Mesh | null = null;
  private haloMat: StandardMaterial | null = null;
  private haloTex: DynamicTexture | null = null;

  private collapsedBodyPlane: Mesh | null = null;
  private readonly shadow: Mesh;

  private style: BodyStyleConfig;
  private readonly bodyWidth: number;
  private readonly bodyHeight: number;
  private readonly initialHeadSize: number;
  private baseHeadSize: number;
  private baseHeadOffsetY: number;
  private staticFace: boolean;
  private extraHeight = 0;

  private facingSign = 1;
  private animTime = Math.random() * 10;
  private redrawAccum = 1;
  private pose: PuppetPose = 'idle';

  private squashScaleX = 1;
  private squashScaleY = 1;
  private squashTimer = 0;
  private squashDuration = 0;

  private flashTimer = 0;
  private flashDuration = 0;
  private flashColor = new Color3(1, 1, 1);
  private readonly baseEmissive: Color3;
  private readonly headBaseEmissive: Color3;

  private currentAlpha = 1;
  private manualTilt = 0;
  private flyingHeadMode = false;
  private currentExpression: FaceExpression = 'neutral';
  private haloLoadToken = 0;

  constructor(scene: Scene, options: PuppetRigOptions) {
    this.scene = scene;
    this.style = options.bodyStyle;
    this.animator = new SpriteAnimator(options.animProfile ?? SPRITE_PROFILES.bossDefault);
    this.bodyWidth = options.bodyWidth;
    this.bodyHeight = options.bodyHeight;
    this.initialHeadSize = options.headSize;
    this.baseHeadSize = options.headSize;
    this.baseHeadOffsetY = options.headOffsetY;
    this.staticFace = Boolean(options.staticFace);

    // Balanced unlit emissive so skin tones & white mask stay crisp and NEVER clip
    this.baseEmissive = options.emissiveTint ?? new Color3(0.84, 0.82, 0.8);
    this.headBaseEmissive = new Color3(
      Math.min(0.86, this.baseEmissive.r),
      Math.min(0.84, this.baseEmissive.g),
      Math.min(0.82, this.baseEmissive.b),
    );

    this.root = new TransformNode(`${options.name}_root`, scene);
    this.billboard = new TransformNode(`${options.name}_bb`, scene);
    this.billboard.parent = this.root;
    this.billboard.billboardMode = TransformNode.BILLBOARDMODE_ALL;

    this.animGroup = new TransformNode(`${options.name}_anim`, scene);
    this.animGroup.parent = this.billboard;

    // Articulated vector body canvas
    this.bodyTex = new DynamicTexture(`${options.name}_puppet_tex`, { width: 320, height: 320 }, scene, false);
    this.bodyTex.hasAlpha = true;
    this.bodyMat = new StandardMaterial(`${options.name}_body_mat`, scene);
    this.bodyMat.diffuseTexture = this.bodyTex;
    this.bodyMat.emissiveTexture = this.bodyTex;
    this.bodyMat.diffuseColor = Color3.Black();
    this.bodyMat.emissiveColor = this.baseEmissive.clone();
    this.bodyMat.specularColor = Color3.Black();
    this.bodyMat.disableLighting = true;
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

    // Photographic head billboard (unlit = zero double-lighting blowout!)
    this.headTex = new Texture(options.faceSheetPath, scene);
    this.headTex.hasAlpha = true;
    this.headTex.uScale = this.staticFace ? 1 : 0.25;
    this.headTex.vScale = this.staticFace ? 1 : 0.25;
    this.headMat = new StandardMaterial(`${options.name}_head_mat`, scene);
    this.headMat.diffuseTexture = this.headTex;
    this.headMat.emissiveTexture = this.headTex;
    this.headMat.diffuseColor = Color3.Black();
    this.headMat.emissiveColor = this.headBaseEmissive.clone();
    this.headMat.specularColor = Color3.Black();
    this.headMat.disableLighting = true;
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

    // Ground shadow
    const shadowMat = new StandardMaterial(`${options.name}_shadow_mat`, scene);
    shadowMat.diffuseColor = Color3.Black();
    shadowMat.emissiveColor = Color3.Black();
    shadowMat.specularColor = Color3.Black();
    shadowMat.alpha = 0.42;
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

    this.setExpression('neutral');
    this.drawPuppet();
  }

  setBodyStyle(style: BodyStyleConfig, scale?: number, headSize?: number, headOffsetY?: number): void {
    this.style = style;
    if (scale !== undefined) {
      this.bodyPlane.scaling.set(this.facingSign * scale, scale, 1);
      this.bodyPlane.position.y = this.bodyHeight * 0.5 * scale;
    }
    if (headSize !== undefined) {
      this.baseHeadSize = headSize;

      const ratio = (headSize / this.initialHeadSize) * 1.25;
      this.headPlane.scaling.set(ratio, ratio, 1);
    }
    if (headOffsetY !== undefined) {
      this.baseHeadOffsetY = headOffsetY;
    }
    this.redrawAccum = 1;
    this.drawPuppet();
  }

  setFaceSheet(faceSheetPath: string, staticFace = false): void {
    this.staticFace = staticFace;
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
    this.headTex.vOffset = 1 - (row + 1) * 0.25;
  }

  silhouette(): DynamicTexture { return this.bodyTex; }

  setAnimProfile(profile: SpriteAnimProfile): void {
    this.animator.setProfile(profile);
  }

  setAnimState(state: SpriteAnimState): void {
    this.animator.setState(state);
  }

  setAfterimageTint(color: Color3): void {
    this.afterimageTint.copyFrom(color);
  }

  clearAfterimages(): void {
    this.afterimages.clear();
  }

  emitAfterimage(tint?: Color3, lifetime = 0.22): void {
    const col = tint ?? this.afterimageTint;
    const isFlying = this.flyingHeadMode;
    const tex = isFlying ? this.headTex : this.bodyTex;
    const scaleY = Math.abs(this.bodyPlane.scaling.y) * 1.18;
    const w = isFlying ? this.baseHeadSize * 1.62 * 1.18 : this.bodyWidth * scaleY;
    const h = isFlying ? this.baseHeadSize * 1.62 * 1.18 : this.bodyHeight * scaleY;
    const py = isFlying
      ? this.root.position.y + this.extraHeight + this.baseHeadOffsetY * 0.72 * 1.18
      : this.root.position.y + this.extraHeight + h * 0.5;
    const uv =
      isFlying && !this.staticFace
        ? {
            uScale: this.headTex.uScale,
            vScale: this.headTex.vScale,
            uOffset: this.headTex.uOffset,
            vOffset: this.headTex.vOffset,
          }
        : undefined;
    this.afterimages.spawn(
      this.scene,
      tex,
      new Vector3(this.root.position.x, py, this.root.position.z),
      w,
      h,
      isFlying ? 1 : this.facingSign,
      1,
      this.animGroup.rotation.z,
      col,
      lifetime,
      Mesh.BILLBOARDMODE_ALL,
      0.46,
      uv,
    );
  }

  setPose(pose: PuppetPose): void {
    this.pose = pose;
  }

  setFlyingHeadMode(enabled: boolean, haloSvgPath?: string, collapseBody = false): void {
    this.flyingHeadMode = enabled;
    this.bodyPlane.setEnabled(!enabled);

    if (enabled && collapseBody) {
      if (!this.collapsedBodyPlane) {
        this.collapsedBodyPlane = MeshBuilder.CreatePlane(
          `${this.root.name}_collapsed_body`,
          { width: this.bodyWidth * 0.9, height: this.bodyHeight * 0.9 },
          this.scene,
        );
        this.collapsedBodyPlane.rotation.x = Math.PI / 2;
        this.collapsedBodyPlane.rotation.y = 0.35;
        this.collapsedBodyPlane.material = this.bodyMat;
      }
      const cScale = Math.abs(this.bodyPlane.scaling.y) * 1.18;
      this.collapsedBodyPlane.scaling.set(cScale, cScale, 1);
      this.collapsedBodyPlane.position.set(this.root.position.x, 0.08, this.root.position.z);
      this.collapsedBodyPlane.setEnabled(true);
    } else if (this.collapsedBodyPlane) {
      this.collapsedBodyPlane.setEnabled(false);
    }

    if (enabled) {
      if (!this.haloPlane && haloSvgPath) {
        this.haloTex = new DynamicTexture(`${this.root.name}_halo_tex`, { width: 256, height: 256 }, this.scene, false);
        this.haloTex.hasAlpha = true;
        this.haloMat = new StandardMaterial(`${this.root.name}_halo_mat`, this.scene);
        this.haloMat.diffuseTexture = this.haloTex;
        this.haloMat.emissiveTexture = this.haloTex;
        this.haloMat.emissiveColor = new Color3(0.86, 0.72, 0.48);
        this.haloMat.diffuseColor = Color3.Black();
        this.haloMat.useAlphaFromDiffuseTexture = true;
        this.haloMat.backFaceCulling = false;
        this.haloMat.disableLighting = true;
        this.haloMat.transparencyMode = Material.MATERIAL_ALPHABLEND;

        this.haloPlane = MeshBuilder.CreatePlane(
          `${this.root.name}_halo`,
          { width: this.baseHeadSize * 2.4, height: this.baseHeadSize * 2.4 },
          this.scene,
        );
        this.haloPlane.parent = this.animGroup;
        this.haloPlane.position.set(0, this.baseHeadOffsetY * 0.72, 0.08);
        this.haloPlane.material = this.haloMat;
      }
      if (haloSvgPath && this.haloTex) {
        const token = ++this.haloLoadToken;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (token !== this.haloLoadToken || !this.haloTex) return;
          const ctx = this.haloTex.getContext();
          ctx.clearRect(0, 0, 256, 256);
          ctx.drawImage(img, 0, 0, 256, 256);
          this.haloTex.update(true);
        };
        img.src = haloSvgPath;
      }
      this.haloPlane?.setEnabled(true);
      this.headPlane.scaling.set(1.62 * 1.25, 1.62 * 1.25, 1);
      this.headPlane.position.set(0, this.baseHeadOffsetY * 0.72, -0.06);
    } else {
      this.haloPlane?.setEnabled(false);
      const ratio = (this.baseHeadSize / this.initialHeadSize) * 1.25;
      this.headPlane.scaling.set(ratio, ratio, 1);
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
      this.shadow.material.alpha = Math.max(0.18, 0.42 - h * 0.08);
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

  setVisible(visible: boolean): void {
    this.root.setEnabled(visible);
    if (!visible && this.collapsedBodyPlane) {
      this.collapsedBodyPlane.setEnabled(false);
    }
  }

  updateAnimation(dt: number, moveSpeedRatio: number, lateralVel: number, hoverBob = false): void {
    this.animTime += dt;
    this.redrawAccum += dt;

    // Redraw articulated limbs at ~15fps: crisp stop-motion look & 2x lighter GPU upload
    if (!this.flyingHeadMode && this.redrawAccum >= 0.066) {
      this.redrawAccum = 0;
      this.drawPuppet();
    }

    let sx = 1;
    let sy = 1;
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
      const t = this.squashTimer / this.squashDuration;
      sx = 1 + (this.squashScaleX - 1) * t;
      sy = 1 + (this.squashScaleY - 1) * t;
    }

    const speedClamped = Math.min(1.4, Math.max(0, moveSpeedRatio));
    const isRaging = hoverBob || this.animator.getState() === 'rage';
    const out = this.animator.update(dt, speedClamped, lateralVel, isRaging);

    if (this.animator.getState() === 'death') {
      this.bodyMat.disableDepthWrite = true;
      this.headMat.disableDepthWrite = true;
      this.animGroup.position.z = -0.35;
    } else {
      this.bodyMat.disableDepthWrite = false;
      this.headMat.disableDepthWrite = false;
      this.animGroup.position.z = 0;
    }

    this.animGroup.position.x = out.offsetX;
    this.animGroup.position.y = this.extraHeight + out.offsetY;
    this.animGroup.scaling.set(sx * out.scaleX * 1.18, sy * out.scaleY * 1.18, 1);
    this.animGroup.rotation.z = out.rotationZ + this.manualTilt;

    this.bodyPlane.scaling.x = this.facingSign * this.bodyPlane.scaling.y;
    const headBob =
      this.animator.getState() === 'death'
        ? 0
        : Math.sin(this.animTime * 5.2) * (speedClamped > 0.1 ? 0.045 : 0.015);
    const targetHeadY = this.flyingHeadMode
      ? this.baseHeadOffsetY * 0.72
      : this.baseHeadOffsetY + 0.14;
    const baseHeadScale =
      (this.flyingHeadMode ? 1.62 : this.baseHeadSize / this.initialHeadSize) * 1.25;
    this.headPlane.position.set(out.headOffsetX, targetHeadY + headBob + out.headOffsetY, -0.06);
    this.headPlane.scaling.set(baseHeadScale * out.headScaleX, baseHeadScale * out.headScaleY, 1);
    this.headPlane.rotation.z =
      this.facingSign * (this.flyingHeadMode ? 0.07 : 0.03) * Math.sin(this.animTime * 2.6) + out.headRotZ;

    if (out.shouldEmitAfterimage && this.root.isEnabled()) {
      this.emitAfterimage(this.afterimageTint, this.animator.getProfile().afterimageLifetime ?? 0.22);
    }
    this.afterimages.update(dt);

    if (this.haloPlane && this.flyingHeadMode) {
      this.haloPlane.rotation.z += dt * 0.75;
      const haloPulse = (1 + Math.sin(this.animTime * 4.5) * 0.06) * 1.22;
      this.haloPlane.scaling.set(haloPulse, haloPulse, 1);
    }

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const t = Math.max(out.flashMix, this.flashTimer / this.flashDuration);
      Color3.LerpToRef(this.baseEmissive, this.flashColor, t * 0.78, this.bodyMat.emissiveColor);
      Color3.LerpToRef(this.headBaseEmissive, this.flashColor, t * 0.65, this.headMat.emissiveColor);
      this.bodyMat.emissiveTexture = t > 0.65 ? null : this.bodyTex;
      this.headMat.emissiveTexture = t > 0.75 ? null : this.headTex;
    } else if (out.flashMix > 0.01) {
      Color3.LerpToRef(this.baseEmissive, new Color3(1, 0.92, 0.78), Math.min(1, out.flashMix * 0.7), this.bodyMat.emissiveColor);
      Color3.LerpToRef(this.headBaseEmissive, new Color3(1, 0.92, 0.78), Math.min(1, out.flashMix * 0.6), this.headMat.emissiveColor);
      if (!this.bodyMat.emissiveTexture) this.bodyMat.emissiveTexture = this.bodyTex;
      if (!this.headMat.emissiveTexture) this.headMat.emissiveTexture = this.headTex;
    } else {
      this.bodyMat.emissiveColor.copyFrom(this.baseEmissive);
      this.headMat.emissiveColor.copyFrom(this.headBaseEmissive);
      if (!this.bodyMat.emissiveTexture) this.bodyMat.emissiveTexture = this.bodyTex;
      if (!this.headMat.emissiveTexture) this.headMat.emissiveTexture = this.headTex;
    }
  }

  /**
   * Articulated procedural vector renderer:
   * Draws torso, shoulders, upper arms, forearms, hands, thighs, shins,
   * individual outfits, accessories, and weapons with animated joint angles!
   */
  private drawPuppet(): void {
    const ctx = this.bodyTex.getContext() as CanvasRenderingContext2D;
    const W = 320;
    const H = 320;
    ctx.clearRect(0, 0, W, H);

    const s = this.style;
    const t = this.animTime;
    const cx = 160;
    const hipY = 204;
    const shY = hipY - s.torsoHeight + 12;
    const halfW = s.torsoWidth * 0.5;
    const lw = s.limbWidth;
    const seg = s.limbLength * .69;
    const royal=s.outfit==='matriarch', street=s.outfit==='street';
    const armor=s.outfit==='knight'||s.outfit==='gunner';
    const poly=(fill:string,points:number[],stroke='#10101a',width=3)=>{
      ctx.beginPath();ctx.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
      ctx.closePath();ctx.fillStyle=fill;ctx.fill();
      if(width){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
    };
    const metal=(x:number,y:number,r:number)=>{
      poly(s.trim,[x-r,y,x,y-r,x+r,y,x,y+r],'#261a14',2);
      poly(s.accent,[x-r,y,x+r,y,x,y+r],'',0);
    };

    // Pose joint angles
    let lLegA = -.2;
    let rLegA = .21;
    let lArmA = 0.45;
    let rArmA = -0.4;
    let lForeA = 0.45;
    let rForeA = -0.5;
    let torsoTilt = 0;

    if (this.pose === 'walk') {
      const w = Math.sin(t * 10);
      lLegA = w * 0.55;
      rLegA = -w * 0.55;
      lArmA = -w * .38 - .44;
      rArmA = w * .38 + .47;
      lForeA = -.2;
      rForeA = .38;
      torsoTilt = Math.sin(t * 10) * 0.04;
    } else if (this.pose === 'windup' || this.pose === 'cast') {
      lArmA = -0.9;
      rArmA = -1.65;
      lForeA = -0.25;
      rForeA = -0.3;
      torsoTilt = -0.09;
    } else if (this.pose === 'attack') {
      lArmA = 0.9;
      rArmA = 1.25;
      lForeA = 0.25;
      rForeA = 0.15;
      lLegA = -0.4;
      rLegA = 0.45;
      torsoTilt = 0.14;
    } else if (this.pose === 'dash') {
      lLegA = -0.65;
      rLegA = 0.7;
      lArmA = -0.9;
      rArmA = 1.1;
      torsoTilt = 0.28;
    } else if (this.pose === 'fire') {
      const rec = Math.sin(t * 48) * 0.05;
      lArmA = 1.15 + rec;
      rArmA = 1.38 + rec;
      lForeA = -0.35;
      rForeA = 0.05;
      torsoTilt = -0.08 + rec;
    } else if (this.pose === 'hurt') {
      lArmA = -0.6;
      rArmA = 0.8;
      torsoTilt = -0.18;
    } else {
      // subtle idle breathing sway
      const b = Math.sin(t * 2.8);
      lArmA = -.42 + b * .1;
      rArmA = .48 + b * .12;
      lForeA = -.2;
      rForeA = street ? 1.65 : .46;
    }

    const drawSegment = (
      x: number,
      y: number,
      angle: number,
      len: number,
      width: number,
      fill: string,
      outline = '#0d0c10',
    ): [number, number] => {
      const ex = x + Math.sin(angle) * len;
      const ey = y + Math.cos(angle) * len;
      ctx.save();
      ctx.translate(x,y);ctx.rotate(-angle);
      const r=width*(street?.94:armor||royal?.82:.68);
      poly(fill,[-r,-4,r*.8,-6,r*1.14,len*.52,r*.7,len+3,-r*.66,len+3,-r*1.18,len*.6]);
      poly('#ffffff36',[-r,-3,-r*.32,1,-r*.56,len*.74,-r,len*.56],'',0);
      poly('#09081866',[r*.35,0,r*.85,2,r,len*.52,r*.6,len,r*.18,len],'',0);
      poly(armor||royal?s.trim:s.accent,[-r*.87,len-9,r*.86,len-12,r*.8,len-5,-r*.75,len-2],outline,1.5);
      ctx.restore();
      return [ex, ey];
    };

    ctx.save();
    ctx.translate(cx, hipY);
    ctx.rotate(torsoTilt);
    ctx.translate(-cx, -hipY);

    if(armor||s.outfit==='shaman'||s.outfit==='heretic'){
      const flutter=Math.sin(t*5)*10;
      poly(s.accent,[cx,shY,cx-45,shY+9,48,shY+44+flutter,73,shY+16+flutter,29,shY+18+flutter,cx-42,shY-10]);
    }
    if(street)poly('#374456',[110,shY+12,119,shY-14,193,shY-18,212,shY+13,190,shY+34,137,shY+30]);
    // Back cape/mantle for specific outfits
    if (s.outfit === 'knight' || s.outfit === 'gunner' || s.outfit === 'matriarch' || s.outfit === 'heretic') {
      ctx.fillStyle = s.outfit === 'matriarch' ? '#4d0a12' : '#1b1d26';
      ctx.strokeStyle = '#09090d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - halfW - 6, shY + 6);
      ctx.lineTo(cx + halfW + 6, shY + 6);
      const flare = s.outfit === 'matriarch' ? 54 : 30;
      if(armor){
        const wind=12*Math.sin(t*4);
        ctx.lineTo(cx+halfW+9,244);
        ctx.lineTo(cx+6,234);
        ctx.lineTo(cx-halfW-15+wind,267);
        ctx.lineTo(cx-halfW-32+wind,241);
      }else{
        ctx.lineTo(cx + halfW + flare, 294);
        ctx.lineTo(cx - halfW - flare, 294);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (s.outfit === 'matriarch') {
        ctx.strokeStyle = s.accent;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx - halfW - 46, 286);
        ctx.quadraticCurveTo(cx, 300, cx + halfW + 46, 286);
        ctx.stroke();
      }
    }

    // Articulated Legs (thigh -> shin -> boot)
    const drawLeg = (hipX: number, a1: number, kneeBend: number) => {
      const [kx, ky] = drawSegment(hipX, hipY, a1, seg, lw, s.secondary);
      const [fx, fy] = drawSegment(kx, ky, a1 + kneeBend, seg * 0.96, lw - 2, s.primary);
      ctx.fillStyle = '#18151a';
      ctx.strokeStyle = '#0a090c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(fx + 5, fy + 4, lw * 0.85, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };
    drawLeg(cx - halfW * 0.45, lLegA, -Math.max(0, lLegA) * 0.35);
    drawLeg(cx + halfW * 0.45, rLegA, -Math.max(0, rLegA) * 0.35);

    // Skirt / Robe overlays
    if (s.outfit === 'tailor') {
      // Plaid skirt
      ctx.save();
      ctx.fillStyle = '#381c2b';
      ctx.strokeStyle = '#120a10';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - halfW - 2, hipY - 6);
      ctx.lineTo(cx + halfW + 2, hipY - 6);
      ctx.lineTo(cx + halfW + 26, hipY + 48);
      ctx.lineTo(cx - halfW - 26, hipY + 48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.clip();
      ctx.strokeStyle = '#ff5c8a';
      ctx.lineWidth = 3;
      for (let x = cx - 60; x <= cx + 60; x += 14) {
        ctx.beginPath();
        ctx.moveTo(x, hipY - 10);
        ctx.lineTo(x + 8, hipY + 52);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffcf4d';
      ctx.lineWidth = 2;
      for (let y = hipY; y <= hipY + 46; y += 13) {
        ctx.beginPath();
        ctx.moveTo(cx - 70, y);
        ctx.lineTo(cx + 70, y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (s.outfit === 'matriarch') {
      ctx.fillStyle = s.primary;
      ctx.strokeStyle = '#1e0508';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - halfW - 4, hipY - 10);
      ctx.lineTo(cx + halfW + 4, hipY - 10);
      ctx.lineTo(cx + halfW + 38, 294);
      ctx.lineTo(cx - halfW - 38, 294);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, hipY - 10);
      ctx.lineTo(cx, 292);
      ctx.stroke();
    }

    if(royal||s.outfit==='heretic'){
      for(const d of [-1,1]){
        const end=cx+d*(halfW+(royal?38:29));
        poly(royal?'#9d283c':'#35244c',[cx+d*12,201,cx+d*halfW,199,end,291,cx+d*25,275],s.accent,4);
        metal(cx+d*(halfW+6),257,9);
      }
    }
    // Back arm (left)
    const [lex, ley] = drawSegment(cx - halfW - 2, shY + 12, lArmA, seg, lw - 2, s.primary);
    const [lhx, lhy] = drawSegment(lex, ley, lArmA + lForeA, seg * 0.9, lw - 4, s.secondary);
    ctx.fillStyle = s.skin;
    ctx.beginPath();
    ctx.arc(lhx, lhy, lw * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Torso
    ctx.fillStyle = s.primary;
    ctx.strokeStyle = '#0d0c10';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx-halfW-8,shY+7);ctx.lineTo(cx,shY-10);ctx.lineTo(cx+halfW+8,shY+7);
    ctx.lineTo(cx+halfW-5,hipY-14);ctx.lineTo(cx+halfW+7,hipY+9);
    ctx.lineTo(cx,hipY+17);ctx.lineTo(cx-halfW-6,hipY+7);ctx.lineTo(cx-halfW+4,hipY-13);ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Outfit-specific torso details
    if (s.outfit === 'tailor') {
      // Asymmetric rainbow cardigan stripe on right side
      const stripes = ['#ff5c8a', '#ffcf4d', '#4de0b2', '#5cb8ff', '#b26bff'];
      stripes.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(cx + 2 + i * 5, shY + 6, 5, s.torsoHeight - 10);
      });
    } else if (s.outfit === 'shaman') {
      // Soundwave equalizer bars on shirt + headphones around neck
      ctx.fillStyle = s.accent;
      for (let i = 0; i < 5; i++) {
        const bh = 10 + Math.abs(Math.sin(t * 7 + i * 1.1)) * 22;
        ctx.fillRect(cx - 16 + i * 7, shY + 48 - bh * 0.5, 4, bh);
      }
      ctx.strokeStyle = '#9aa6b8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, shY + 2, 18, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#42b8ff';
      ctx.beginPath();
      ctx.arc(cx - 17, shY + 8, 7, 0, Math.PI * 2);
      ctx.arc(cx + 17, shY + 8, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.outfit === 'heretic') {
      // Geometric ritual diamond & "26"
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, shY + 14);
      ctx.lineTo(cx + 18, shY + 42);
      ctx.lineTo(cx, shY + 70);
      ctx.lineTo(cx - 18, shY + 42);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = s.trim;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('26', cx, shY + 47);
    } else if (s.outfit === 'street') {
      // Loose hoodie drawstrings + diagonal neon stripe
      ctx.fillStyle = s.accent;
      ctx.beginPath();
      ctx.moveTo(cx - halfW + 4, shY + 16);
      ctx.lineTo(cx + halfW - 4, shY + 58);
      ctx.lineTo(cx + halfW - 4, shY + 70);
      ctx.lineTo(cx - halfW + 4, shY + 28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = s.trim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 8, shY + 4);
      ctx.lineTo(cx - 10, shY + 34);
      ctx.moveTo(cx + 8, shY + 4);
      ctx.lineTo(cx + 10, shY + 34);
      ctx.stroke();
    } else if (s.outfit === 'matriarch') {
      // Ceremonial gold collar & Olivier bowl crest
      ctx.fillStyle = s.accent;
      ctx.beginPath();
      ctx.ellipse(cx, shY + 8, halfW + 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, shY + 52, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#efe5c8';
      ctx.beginPath();
      ctx.ellipse(cx, shY + 46, 17, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.outfit === 'knight' || s.outfit === 'gunner') {
      // Crimson scarf collar + belt / ammo bandolier
      ctx.fillStyle = s.accent;
      ctx.beginPath();
      ctx.ellipse(cx, shY + 4, halfW + 4, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      if (s.outfit === 'gunner') {
        ctx.strokeStyle = '#f0c858';
        ctx.lineWidth = 6;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(cx - halfW + 6, shY + 14);
        ctx.lineTo(cx + halfW - 6, hipY - 10);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = s.trim;
        ctx.fillRect(cx - 8, hipY - 18, 16, 16);
      }
    }

    poly('#16151f',[cx-halfW,199,cx+halfW,195,cx+halfW,207,cx-halfW,212]);
    metal(cx,203,8);
    if(armor){
      for(let i=0;i<3;i++){
        const y=shY+10+19*i;
        poly(i===0?'#8896ab':'#556779',[cx-29,y,cx,y+8,cx+29,y,cx+24,y+16,cx,y+25,cx-24,y+16]);
      }
    }
    if(street)poly('#151b25',[137,173,169,174,184,190,138,197],s.trim,2);
    // Front arm (right) + signature weapon attached to hand!
    const [rex, rey] = drawSegment(cx + halfW + 2, shY + 12, rArmA, seg, lw - 2, s.primary);
    const [rhx, rhy] = drawSegment(rex, rey, rArmA + rForeA, seg * 0.9, lw - 4, s.secondary);
    ctx.fillStyle = s.skin;
    ctx.beginPath();
    ctx.arc(rhx, rhy, lw * 0.45, 0, Math.PI * 2);
    ctx.fill();

    for(const d of [-1,1]){
      const x=cx+d*(halfW+6);
      if(royal||armor||s.outfit==='heretic'){
        poly(royal?'#ae641f':armor?'#697994':'#362247',
          [x-d*16,shY+4,x+d*21,shY-(royal?20:9),x+d*30,shY+22,x+d*8,shY+34,x-d*13,shY+23],s.trim,3);
        metal(x+d*9,shY+12,9);
      }else if(s.outfit==='tailor'){
        for(let i=0;i<4;i++){
          ctx.fillStyle=['#fb5595','#ffc650','#5ee9ba','#8b79ee'][i];
          ctx.fillRect(x-11,shY+8+i*6,22,6);
        }
      }else if(street){
        poly('#475463',[x-16,shY+2,x+16,shY+1,x+20,shY+29,x-17,shY+33]);
        ctx.fillStyle=s.accent;ctx.fillRect(x-15,shY+18,31,5);
      }
    }
    // Signature Weapons
    ctx.save();
    ctx.translate(rhx, rhy);
    ctx.rotate(s.outfit==='gunner' ? (this.pose==='fire'?-.08:.28) :
      this.pose==='attack'||this.pose==='dash'?1.43:this.pose==='windup'?-.6:.34+Math.sin(t*3)*.07);

    if (s.outfit === 'knight') {
      // Greatsword
      ctx.fillStyle = '#d4deea';
      ctx.strokeStyle = '#141920';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -108);
      ctx.lineTo(10, -90);
      ctx.lineTo(8, 0);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-10, -90);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      poly('#778da7',[0,-106,9,-89,7,-5,0,-5],'',0);
      ctx.fillStyle = '#e4be6a';
      ctx.fillRect(-20, -4, 40, 9);
    } else if (s.outfit === 'gunner') {
      // Heavy Rotary Machine Gun!
      ctx.fillStyle = '#2d323b';
      ctx.strokeStyle = '#0d0f14';
      ctx.lineWidth = 3;
      ctx.fillRect(-14, -18, 46, 32);
      ctx.strokeRect(-14, -18, 46, 32);
      // 4 visible barrels pointing forward
      ctx.fillStyle = '#6f7987';
      ctx.fillRect(32, -15, 58, 6);
      ctx.fillRect(32, -6, 62, 6);
      ctx.fillRect(32, 3, 62, 6);
      ctx.fillRect(32, 11, 58, 5);
      // Gold clamps
      ctx.fillStyle = '#f0c858';
      ctx.fillRect(54, -17, 7, 34);
      ctx.fillRect(80, -17, 7, 34);
      // Ammo box
      ctx.fillStyle = '#3f4a3a';
      ctx.fillRect(-8, 14, 24, 20);
      if (this.pose === 'fire') {
        ctx.fillStyle = '#ffe478';
        ctx.beginPath();
        ctx.arc(98, 0, 10 + Math.random() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.outfit === 'shaman') {
      // Giant wooden ladle!
      ctx.fillStyle = '#8b5e34';
      ctx.strokeStyle = '#2c1808';
      ctx.lineWidth = 3;
      ctx.fillRect(-4, -92, 8, 96);
      ctx.strokeRect(-4, -92, 8, 96);
      ctx.beginPath();
      ctx.ellipse(0, -96, 17, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (s.outfit === 'tailor') {
      // Giant scissors / knitting needles
      ctx.strokeStyle = '#cfd8e4';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(-14, -98);
      ctx.moveTo(0, 6);
      ctx.lineTo(14, -98);
      ctx.stroke();
      ctx.strokeStyle = '#ff5c8a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(-8, 12, 8, 0, Math.PI * 2);
      ctx.arc(8, 12, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.outfit === 'heretic') {
      // Ceremonial geometric tuning fork staff
      ctx.strokeStyle = '#e4e8f0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(0, -70);
      ctx.moveTo(-12, -70);
      ctx.lineTo(-12, -108);
      ctx.moveTo(12, -70);
      ctx.lineTo(12, -108);
      ctx.moveTo(-12, -70);
      ctx.lineTo(12, -70);
      ctx.stroke();
      ctx.fillStyle = s.accent;
      ctx.beginPath();
      ctx.arc(0, -92, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.outfit === 'matriarch') {
      // Golden ceremonial fork-halberd
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(-4, -106, 8, 120);
      ctx.fillStyle = s.accent;
      ctx.fillRect(-18, -108, 36, 8);
      ctx.fillStyle = '#f2f5fa';
      ctx.fillRect(-15, -134, 5, 28);
      ctx.fillRect(-2, -142, 5, 36);
      ctx.fillRect(10, -134, 5, 28);
    }

    ctx.restore();
    ctx.restore();

    this.bodyTex.update(true);
  }

  dispose(): void {
    this.afterimages.dispose();
    this.bodyTex.dispose();
    this.bodyMat.dispose();
    this.bodyPlane.dispose();
    this.headTex.dispose();
    this.headMat.dispose();
    this.headPlane.dispose();
    this.haloTex?.dispose();
    this.haloMat?.dispose();
    this.haloPlane?.dispose();
    this.collapsedBodyPlane?.dispose();
    this.shadow.dispose();
    this.billboard.dispose();
    this.root.dispose();
  }
}
