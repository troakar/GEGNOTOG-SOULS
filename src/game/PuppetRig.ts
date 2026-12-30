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
import { FighterAtlas, costumes, loadFaceTex, loadSheet, selectCell } from './FighterAtlas';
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
  | 'block'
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

/** Atlas body and independent expression sheet in one billboard transform. */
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
  private bodyTex: Texture;
  private walkTex: Texture | null = null;
  private gelyaBody: Texture | null = null;
  private liRig = false;
  private liBlue = false;
  private greetingTalkActive = false;
  private greetingTalkTime = 0;
  private gelyaFrame: number | null = null;
  readonly atlas = new FighterAtlas();

  private readonly headPlane: Mesh;
  private readonly headMat: StandardMaterial;
  private headTex: Texture;
  private rearTex: Texture | null = null;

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
    this.atlas.fullWalk = this.style.outfit === 'nastasya';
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

    this.bodyTex = loadSheet(scene, costumes[this.style.outfit]);
    selectCell(this.bodyTex, this.atlas.frame, 4);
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
    this.rearTex = null;
    this.headTex = this.isHero
      ? loadSheet(scene, 'mask')
      : loadFaceTex(scene, options.faceSheetPath, this.staticFace);
    this.headMat = new StandardMaterial(`${options.name}_head_mat`, scene);
    this.headMat.diffuseTexture = this.headTex;
    this.headMat.emissiveTexture = this.headTex;
    this.headMat.diffuseColor = Color3.Black();
    this.headMat.emissiveColor = this.headBaseEmissive.clone();
    this.headMat.specularColor = Color3.Black();
    this.headMat.disableLighting = true;
    this.headMat.useAlphaFromDiffuseTexture = true;
    this.headMat.backFaceCulling = false;
    this.headMat.transparencyMode = Material.MATERIAL_ALPHATEST;
    this.headMat.alphaCutOff = 0.43;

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
    this.updateAnimation(0, 0, 0);
  }

  setBodyStyle(style: BodyStyleConfig, scale?: number, headSize?: number, headOffsetY?: number): void {
    if (costumes[style.outfit] !== costumes[this.style.outfit]) {
      this.bodyTex = loadSheet(this.scene, costumes[style.outfit]);
      this.walkTex = null; // lazy-loaded from cache on first depth-walk frame
      this.rearTex = null;
      this.bodyMat.diffuseTexture = this.bodyMat.emissiveTexture = this.bodyTex;
    }
    this.style = style;
    this.atlas.fullWalk = style.outfit === 'nastasya';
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
    this.pose = 'idle';
    this.atlas.reset();
    this.bodyMat.diffuseTexture = this.bodyMat.emissiveTexture = this.bodyTex;
    selectCell(this.bodyTex, this.atlas.frame, 4);
  }

  setGelyaRig(path: string | null, li = false): void {
    this.liRig = li; this.liBlue = false;
    this.gelyaBody = path ? loadFaceTex(this.scene,path,false) : null;
    this.gelyaFrame = null;
  }

  setLiBlue(blue: boolean): void { this.liBlue = blue; }

  setGelyaFrame(frame: number | null): void { this.gelyaFrame = frame; }

  setGreetingHeadTalk(active: boolean, time: number): void {
    this.greetingTalkActive = active;
    this.greetingTalkTime = time;
  }

  private get isHero(): boolean { return costumes[this.style.outfit] === 'uninvited'; }

  setFaceSheet(faceSheetPath: string, staticFace = false): void {
    this.staticFace = staticFace;
    const newTex = loadFaceTex(this.scene, faceSheetPath, this.staticFace);
    this.headTex = newTex;
    this.headMat.diffuseTexture = newTex;
    this.headMat.emissiveTexture = newTex;
    this.setExpression(this.currentExpression);
  }

  setExpression(expr: FaceExpression): void {
    this.currentExpression = expr;
    if (this.isHero) {
      selectCell(this.headTex, this.atlas.mask, 3);
      return;
    }
    if (this.staticFace) {
      this.headTex.uOffset = 0;
      this.headTex.vOffset = 0;
      return;
    }
    const [col, row] = FACE_UV_MAP[expr];
    this.headTex.uOffset = col * 0.25;
    this.headTex.vOffset = 1 - (row + 1) * 0.25;
  }

  silhouette(): Texture { return this.bodyMat.diffuseTexture as Texture; }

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
    const tex = isFlying ? this.headTex : this.silhouette();
    const scaleY = Math.abs(this.bodyPlane.scaling.y) * 1.18;
    const w = isFlying ? this.baseHeadSize * 1.62 * 1.18 : this.bodyWidth * scaleY;
    const h = isFlying ? this.baseHeadSize * 1.62 * 1.18 : this.bodyHeight * scaleY;
    const py = isFlying
      ? this.root.position.y + this.extraHeight + this.baseHeadOffsetY * 0.72 * 1.18
      : this.root.position.y + this.extraHeight + h * 0.5;
    const uv = {
      uScale: tex.uScale, vScale: tex.vScale, uOffset: tex.uOffset, vOffset: tex.vOffset,
    };
    this.afterimages.spawn(
      this.scene,
      tex,
      new Vector3(this.root.position.x, py, this.root.position.z),
      w,
      h,
      isFlying ? 1 : Math.sign(this.bodyPlane.scaling.x),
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
      this.bodyMat.diffuseTexture = this.bodyMat.emissiveTexture = this.bodyTex;
      selectCell(this.bodyTex, 15, 4);
    }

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

  setFacing(dirX: number, dirZ = 0): void {
    this.atlas.face(dirX, dirZ);
    if (Math.abs(dirX) > 0.05) {
      this.facingSign = dirX >= 0 ? 1 : -1;
    }
  }

  /** Hand sockets sampled from Esya's actual photographic pose tiles. */
  getEsyaGripPoint(): Vector3 | null {
    if (this.style.outfit !== 'esya') return null;
    const sockets: Record<number, readonly [number, number]> = {
      8: [110, 165], 9: [267, 67], 10: [292, 72], 11: [176, 10],
    };
    const socket = sockets[this.atlas.frame];
    if (!socket) return null;
    const [x, y] = socket;
    return Vector3.TransformCoordinates(
      new Vector3((x / 320 - 0.5) * this.bodyWidth, (0.5 - y / 320) * this.bodyHeight, -0.08),
      this.bodyPlane.computeWorldMatrix(true),
    );
  }

  setAlpha(alpha: number): void {
    this.currentAlpha = Math.max(0, Math.min(1, alpha));
    this.bodyMat.alpha = this.currentAlpha;
    this.headMat.alpha = this.currentAlpha;
    this.headMat.transparencyMode = this.currentAlpha >= 0.99
      ? Material.MATERIAL_ALPHATEST : Material.MATERIAL_ALPHATESTANDBLEND;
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

    const dying = this.animator.getState() === 'death';
    const down = dying && !this.flyingHeadMode && Math.abs(out.rotationZ) >= 0.6;
    this.atlas.update(dt, this.pose, speedClamped, this.animator.takingHit || dying, down);
    const frame = this.atlas.frame;
    const power = !dying && (frame === 14 || (frame === 11 && this.pose === 'attack'));
    const boost = power ? 1.65 : 1;
    this.bodyMat.disableDepthWrite = this.headMat.disableDepthWrite = dying;
    // The last tile is already horizontal. Only retain the animator's landing bounce.
    this.animGroup.position.set(out.offsetX * boost,
      this.extraHeight + (down ? Math.max(0, out.offsetY - 1.15) : out.offsetY), dying ? -0.35 : 0);
    this.animGroup.scaling.set(sx * out.scaleX * 1.18, sy * out.scaleY * 1.18, 1);
    this.animGroup.rotation.z = down ? 0 : (out.rotationZ + this.manualTilt) * boost;
    const depth = this.atlas.depthWalk && !this.flyingHeadMode;
    const walking = this.atlas.walkSheet && !this.flyingHeadMode;
    // The front/back sheets are not mirrored, including asymmetric clothing.
    const sign = depth ? 1 : this.facingSign;
    this.bodyPlane.scaling.x = sign * this.bodyPlane.scaling.y;
    if (walking && !this.walkTex) {
      this.walkTex = loadSheet(this.scene, costumes[this.style.outfit] + '_walk');
    }
    const visibleBody = this.flyingHeadMode ? this.silhouette() : walking && this.walkTex ? this.walkTex : this.bodyTex;
    if (!this.flyingHeadMode) {
      selectCell(visibleBody, walking ? frame - 16 : frame, 4, walking && !this.atlas.fullWalk ? 2 : 4);
      if (this.bodyMat.diffuseTexture !== visibleBody) {
        this.bodyMat.diffuseTexture = this.bodyMat.emissiveTexture = this.gelyaBody ?? visibleBody;
      }
    }
    if (this.isHero) selectCell(this.headTex, this.atlas.mask, 3);

    // Lazy-load shared rear_heads sheet only when a boss first turns away from camera
    if (!this.flyingHeadMode && !this.isHero && !this.rearTex && (frame === 3 || this.atlas.rearWalk || frame === 9)) {
      this.rearTex = loadSheet(this.scene, this.style.outfit === 'esya' || this.style.outfit === 'nastasya' ? this.style.outfit + '_rear' : 'rear_heads');
    }
    const rear = !this.flyingHeadMode && this.rearTex &&
      this.atlas.selectRear(this.rearTex, this.style.outfit, this.facingSign) ? this.rearTex : null;
    const visibleHead = rear ?? this.headTex;
    const matriarch = this.style.outfit === 'matriarch';
    const esya = this.style.outfit === 'esya';
    const nastasya = this.style.outfit === 'nastasya';
    let esyaProfileMirror = false;
    if (esya && !rear) {
      const [col, row] = FACE_UV_MAP[this.currentExpression];
      const expressionCells = [0, 1, 2, 4, 10, 7, 6, 13, 8, 9, 10, 11, 12, 13, 14, 15];
      let cell = expressionCells[row * 4 + col];
      if (this.currentExpression === 'neutral') {
        if (frame === 2 || [4, 5, 6].includes(frame)) {
          // Profile tile is photographed facing left; mirror only for rightward travel.
          cell = 3;
          esyaProfileMirror = sign > 0;
        } else if (frame === 1) {
          cell = sign > 0 ? 2 : 1;
        }
      }
      selectCell(this.headTex, cell, 4);
    }
    if (nastasya && !rear) {
      const [col, row] = FACE_UV_MAP[this.currentExpression];
      const expressionCells = [0, 3, 3, 10, 4, 1, 5, 6, 8, 11, 6, 7, 5, 13, 10, 14];
      let cell = expressionCells[row * 4 + col];
      if (this.currentExpression === 'neutral' || this.currentExpression === 'angry') {
        if (frame === 2 || frame >= 28 || [4,5,6].includes(frame)) { cell = 15; esyaProfileMirror = sign > 0; }
        else if (frame === 1 || (frame >=24 && frame <28)) { cell = 3; esyaProfileMirror = sign > 0; }
      }
      selectCell(this.headTex, cell, 4);
    }
    if (matriarch && !rear) {
      const [col, row] = FACE_UV_MAP[this.currentExpression];
      let cell = row * 4 + col;
      const tracking = this.currentExpression === 'neutral' || this.currentExpression === 'angry';
      if (!this.flyingHeadMode && tracking) {
        if (frame === 1 || frame === 4 || frame === 5) cell = 1;
        if (frame === 2 || frame === 6) cell = 2;
        if (frame === 14) cell = 3;
      }
      selectCell(this.headTex, cell, 4);
    }
    if (this.headMat.diffuseTexture !== visibleHead) {
      this.headMat.diffuseTexture = this.headMat.emissiveTexture = this.gelyaBody ? this.headTex : visibleHead;
    }

    const scale = (this.flyingHeadMode ? 1.62 : this.baseHeadSize / this.initialHeadSize) *
      (this.flyingHeadMode ? 1.25 : 1.16);
    const jitter = Math.sin(this.animTime * 5.2) * (speedClamped > 0.1 ? 0.045 : 0.015);
    let angle = sign * (this.flyingHeadMode ? 0.07 : 0.03) * Math.sin(this.animTime * 2.6)
      + out.headRotZ * boost;
    // Hold each twitch for a few display frames, independently of locomotion.
    const beat = Math.floor(this.animTime * 10);
    const twitch = dying ? 0 : Math.sin(beat * 19.7) * (power ? 0.115 : 0.035);
    angle += twitch;
    let hx = 0;
    let hy = this.baseHeadOffsetY * 0.72;
    if (!this.flyingHeadMode) {
      const [x, y, tilt] = this.atlas.anchor(this.style.outfit);
      const h = this.bodyHeight * this.bodyPlane.scaling.y;
      const w = this.bodyWidth * this.bodyPlane.scaling.y;
      this.bodyPlane.position.y = h * (310 / 320 - 0.5);
      angle += sign * tilt;
      // Rotate around the neck, keeping the jaw slightly over the socket.
      const jaw = this.initialHeadSize * scale * out.headScaleY *
        (esya ? (rear ? 0.21 : 0.17) : (rear ? 0.25 : 0.22));
      hx = sign * (x / 320 - 0.5) * w - Math.sin(angle) * jaw;
      hy = (310 - y) / 320 * h + Math.cos(angle) * jaw;
      if (frame === 15) hy = Math.max(hy, this.baseHeadSize * 0.4);
    }
    this.headPlane.position.set(hx + out.headOffsetX * boost + twitch * 0.32,
      hy + (dying ? 0 : jitter + out.headOffsetY * boost), -0.06);
    this.headPlane.scaling.set(((this.isHero || matriarch) && !rear ? sign : esyaProfileMirror ? -1 : 1) * scale * out.headScaleX * (1 + twitch * 0.35),
      scale * out.headScaleY * (1 - twitch * 0.35), 1);
    this.headPlane.rotation.z = angle;
    if (this.greetingTalkActive && !this.flyingHeadMode && !this.gelyaBody) {
      const gt = this.greetingTalkTime;
      this.headPlane.position.x += Math.sin(gt * 17) * 0.045;
      this.headPlane.position.y += Math.abs(Math.sin(gt * 11)) * 0.055;
      this.headPlane.rotation.z += Math.sin(gt * 13) * 0.085;
    }

    if(this.gelyaBody && this.liRig){
      const f = dying ? 14 : this.animator.takingHit ? 11 : this.gelyaFrame ??
        (this.pose==='walk' ? 2+Math.floor(this.animTime*7)%2 : this.pose==='block' ? 1 :
        this.pose==='windup' ? 1 : this.pose==='attack' ? 4 : this.pose==='cast' ? 10 : this.pose==='hurt' ? 12 : 0);
      selectCell(this.gelyaBody,f,4);
      this.bodyMat.diffuseTexture=this.bodyMat.emissiveTexture=this.gelyaBody;
      const side=this.facingSign;
      const magnitude=Math.abs(this.bodyPlane.scaling.y);
      this.bodyPlane.scaling.x=side*magnitude;
      this.bodyPlane.position.y=this.bodyHeight*magnitude*.5;
      const points=[[.49,.055],[.49,.09],[.54,.12],[.48,.13],[.49,.12],[.53,.1],[.39,.12],[.34,.12],
        [.52,.34],[.51,.055],[.53,.135],[.29,.21],[.59,.23],[.71,.5],[.76,.75],[.49,.17]];
      const [x,y]=points[f];
      let expression = dying || f===11 || f===12 || f===14 ? 6 : f===4 || f===5 || f===6 || f===7 || f===10 ? 5 : 2;
      if(f===0 || f===1)expression=side>0?2:1;
      selectCell(this.headTex,expression+(this.liBlue?8:0),4);
      this.headMat.diffuseTexture=this.headMat.emissiveTexture=this.headTex;
      const size=this.bodyHeight*magnitude*.35;
      // Atlas chin and neck base are approximately 87% down the head cell.
      this.headPlane.position.set(side*(x-.5)*this.bodyWidth*magnitude,(1-y)*this.bodyHeight*magnitude+size*.20,-.08);
      this.headPlane.scaling.set((expression===5 || expression===6 ? -side : 1)*size/this.initialHeadSize,size/this.initialHeadSize,1);
      this.headPlane.rotation.z=f===14? -side*1.1:0;
    } else if(this.gelyaBody){
      const f = dying ? 13 : this.animator.takingHit ? 12 : this.gelyaFrame ??
        (this.pose==='walk' ? 2+Math.floor(this.animTime*7)%2 : this.pose==='block' ? 1 :
        this.pose==='windup' ? 6 : this.pose==='attack' ? 9 : this.pose==='cast' ? 6 : this.pose==='hurt' ? 12 : 0);
      selectCell(this.gelyaBody,f,4);
      this.bodyMat.diffuseTexture=this.bodyMat.emissiveTexture=this.gelyaBody;
      const side=-this.facingSign;
      const magnitude=Math.abs(this.bodyPlane.scaling.y);
      this.bodyPlane.scaling.x=side*magnitude;
      this.bodyPlane.position.y=this.bodyHeight*magnitude*.5;
      const points=[[132,24],[123,34],[106,30],[147,34],[153,39],[165,45],[134,64],[130,55],
        [99,84],[168,29],[110,27],[147,33],[88,52],[190,112],[117,33],[133,20]];
      const [x,y]=points[f];
      // The supplied photographic head atlas uses its own expression ordering.
      const expressions: Record<string,number>={neutral:1,lookLeft:1,lookRight:3,smirk:5,angry:4,fierce:6,roar:7,evilGrin:5,wince:8,shocked:7,confused:10,closedEyes:9,laugh:15,victory:12,smug:12,ko:9};
      let expression = f===6 ? 10 : f===10 ? 4 : f===12 || f===13 ? 8 : expressions[this.currentExpression] ?? 1;
      if(expression===1 && side<0)expression=3;
      selectCell(this.headTex,expression,4);
      this.headMat.diffuseTexture=this.headMat.emissiveTexture=this.headTex;
      const headScale=this.bodyHeight*magnitude*.34/this.initialHeadSize;
      this.headPlane.position.set(side*(x/240-.5)*this.bodyWidth*magnitude,(1-y/240)*this.bodyHeight*magnitude-.16,-.08);
      this.headPlane.scaling.set(headScale,headScale,1);
      this.headPlane.rotation.z= f===13?-.4:0;
    }
    if (out.shouldEmitAfterimage && this.root.isEnabled() && !this.gelyaBody) {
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
      this.bodyMat.emissiveTexture = t > 0.65 ? null : this.gelyaBody ?? visibleBody;
      this.headMat.emissiveTexture = t > 0.75 ? null : this.gelyaBody ? this.headTex : visibleHead;
    } else if (out.flashMix > 0.01) {
      Color3.LerpToRef(this.baseEmissive, new Color3(1, 0.92, 0.78), Math.min(1, out.flashMix * 0.7), this.bodyMat.emissiveColor);
      Color3.LerpToRef(this.headBaseEmissive, new Color3(1, 0.92, 0.78), Math.min(1, out.flashMix * 0.6), this.headMat.emissiveColor);
      if (!this.bodyMat.emissiveTexture) this.bodyMat.emissiveTexture = this.gelyaBody ?? visibleBody;
      if (!this.headMat.emissiveTexture) this.headMat.emissiveTexture = this.gelyaBody ? this.headTex : visibleHead;
    } else {
      this.bodyMat.emissiveColor.copyFrom(this.baseEmissive);
      this.headMat.emissiveColor.copyFrom(this.headBaseEmissive);
      if (!this.bodyMat.emissiveTexture) this.bodyMat.emissiveTexture = this.gelyaBody ?? visibleBody;
      if (!this.headMat.emissiveTexture) this.headMat.emissiveTexture = this.gelyaBody ? this.headTex : visibleHead;
    }
  }

  dispose(): void {
    this.afterimages.dispose();
    // Shared fighter/face textures are cached per-scene in FighterAtlas.ts
    this.bodyMat.dispose();
    this.bodyPlane.dispose();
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
