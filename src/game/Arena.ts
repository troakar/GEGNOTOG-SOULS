import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  FreeCamera,
  HemisphericLight,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from '@babylonjs/core';
import { ARENA_CONFIG } from '../config/arena';
import { ASSETS } from '../config/assets';

import type { LevelConfig } from '../config/levels';
import { Scenery } from './Scenery';

export class Arena {
  readonly scene: Scene;
  readonly camera: FreeCamera;
  readonly lockOnRing: Mesh;

  private readonly camBaseOffset: Vector3;
  private readonly targetBase: Vector3;
  private readonly currentTarget: Vector3;
  private shakeTrauma = 0;
  private punchX = 0;
  private punchZ = 0;
  private zoomKick = 0;
  private time = 0;
  private zoom = 1;
  private museum = false;
  private greetingMode = false;
  private isMobileViewport = false;

  private readonly hemiLight: HemisphericLight;
  private readonly keyLight: DirectionalLight;
  private scenery?: Scenery;
  private floorMat!: StandardMaterial;
  private accentMat!: StandardMaterial;
  private wallMat!: StandardMaterial;
  private lockOnMat!: StandardMaterial;

  constructor(scene: Scene) {
    this.scene = scene;

    // Atmosphere
    const [cr, cg, cb, ca] = ARENA_CONFIG.atmosphere.clearColor;
    scene.clearColor = new Color4(cr, cg, cb, ca);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = ARENA_CONFIG.atmosphere.fogDensity;
    const [fr, fg, fb] = ARENA_CONFIG.atmosphere.fogColor;
    scene.fogColor = new Color3(fr, fg, fb);

    // Camera
    this.camBaseOffset = new Vector3(
      ARENA_CONFIG.camera.offset.x,
      ARENA_CONFIG.camera.offset.y,
      ARENA_CONFIG.camera.offset.z,
    );
    this.targetBase = new Vector3(
      ARENA_CONFIG.camera.targetBase.x,
      ARENA_CONFIG.camera.targetBase.y,
      ARENA_CONFIG.camera.targetBase.z,
    );
    this.currentTarget = this.targetBase.clone();

    this.camera = new FreeCamera(
      'mainCamera',
      this.targetBase.add(this.camBaseOffset),
      scene,
    );
    this.camera.fov = ARENA_CONFIG.camera.fov;
    this.camera.setTarget(this.targetBase);
    this.camera.minZ = 0.5;
    this.camera.maxZ = 120;

    // Lighting
    this.hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), scene);
    this.hemiLight.intensity = 0.72;
    this.hemiLight.diffuse = new Color3(0.75, 0.72, 0.78);
    this.hemiLight.groundColor = new Color3(0.18, 0.12, 0.1);

    this.keyLight = new DirectionalLight('keyLight', new Vector3(-0.35, -1, 0.45), scene);
    this.keyLight.intensity = 0.9;
    this.keyLight.diffuse = new Color3(1.0, 0.86, 0.68);
    this.keyLight.position = new Vector3(10, 22, -12);

    this.buildGeometry();
    this.lockOnRing = this.buildLockOnRing();
    this.refreshMobileFlag();
    window.addEventListener('resize', () => this.refreshMobileFlag());
  }

  private refreshMobileFlag(): void {
    this.isMobileViewport =
      window.matchMedia('(pointer: coarse)').matches ||
      Math.min(window.innerWidth, window.innerHeight) <= 680;
  }

  private buildGeometry(): void {
    this.floorMat = new StandardMaterial('floor', this.scene);
    this.wallMat = new StandardMaterial('wall', this.scene);
    this.wallMat.specularColor = Color3.Black();
    this.accentMat = new StandardMaterial('trim', this.scene);
    const ring = MeshBuilder.CreateTorus('limit', {diameter:30, thickness:.13,tessellation:80},this.scene);
    ring.scaling.y=.25;
    ring.position.y=.018;
    ring.material=this.accentMat;
  }

  private buildLockOnRing(): Mesh {
    const tex = new Texture(ASSETS.vfx.arcaneSigil, this.scene);
    tex.hasAlpha = true;
    this.lockOnMat = new StandardMaterial('lockOnMat', this.scene);
    const [lr, lg, lb] = ARENA_CONFIG.colors.lockOnRing;
    this.lockOnMat.diffuseTexture = tex;
    this.lockOnMat.emissiveTexture = tex;
    this.lockOnMat.emissiveColor = new Color3(lr, lg, lb);
    this.lockOnMat.diffuseColor = Color3.Black();
    this.lockOnMat.disableLighting = true;
    this.lockOnMat.useAlphaFromDiffuseTexture = true;
    this.lockOnMat.backFaceCulling = false;
    this.lockOnMat.disableDepthWrite = true;
    this.lockOnMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.lockOnMat.alphaMode = Engine.ALPHA_ADD;
    this.lockOnMat.alpha = 0.52;

    const ring = MeshBuilder.CreatePlane('lockOnRing', { size: 4.1 }, this.scene);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    ring.material = this.lockOnMat;
    return ring;
  }

  loadLevel(level: LevelConfig, seed=1, quality=1): void {
    this.museum=level.id==='net_nala_dendur';
    const offset=ARENA_CONFIG.camera.offset;
    const isOnegaOrLi = level.id === 'onega_solar' || level.id === 'li_punk_club';
    this.camBaseOffset.set(
      offset.x,
      isOnegaOrLi ? 11.4 : level.pattern === 'dock' ? 13.4 : level.pattern === 'club' ? 14.4 : offset.y,
      isOnegaOrLi ? -25.0 : level.pattern === 'dock' ? -24.5 : level.pattern === 'club' ? -23.8 : offset.z,
    );
    const color = Color3.FromHexString;
    this.scene.fogColor = color(level.fog);
    this.scene.clearColor = Color4.FromColor3(this.scene.fogColor);
    this.scene.fogDensity = level.density;
    this.floorMat.diffuseColor = color(level.floor);
    this.wallMat.diffuseColor = color(level.wall);
    this.hemiLight.diffuse = color(level.sky);
    this.keyLight.diffuse = color(level.sun);
    this.accentMat.diffuseColor = color(level.glow);
    this.accentMat.emissiveColor = color(level.glow).scale(.26);
    this.scenery?.dispose();
    this.floorMat.diffuseTexture?.dispose();
    this.wallMat.diffuseTexture?.dispose();
    this.scenery = new Scenery(this.scene,level,seed,quality,this.keyLight,this.floorMat,this.wallMat,this.accentMat);
  }

  getRetroMaterials(): StandardMaterial[] {
    return [this.floorMat, this.accentMat, this.wallMat];
  }

  addShake(amount: number): void {
    this.shakeTrauma = Math.min(0.78, this.shakeTrauma + amount);
  }

  /** Directional kinetic impact kick + micro-zoom pulse on heavy hits, parries & heal breaks. */
  addImpactKick(dirX: number, dirZ: number, strength: number, zoomBoost = 0.05): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.punchX += (dirX / len) * strength;
    this.punchZ += (dirZ / len) * strength;
    this.zoomKick = Math.min(0.14, this.zoomKick + zoomBoost);
  }

  setGreetingMode(enabled: boolean): void {
    this.greetingMode = enabled;
    if (enabled) {
      this.lockOnRing.setEnabled(false);
    }
  }

  update(dt: number, playerPos: Vector3, bossPos: Vector3, lockVisible: boolean): void {
    this.time += dt;

    this.scenery?.update(dt);
    const aspect = Math.max(0.35, this.scene.getEngine().getAspectRatio(this.camera) || 1);
    if (this.greetingMode) {
      this.lockOnRing.setEnabled(false);
      this.camera.position.set(
        Math.sin(this.time * 0.18) * 0.28,
        2.75 + Math.sin(this.time * 0.25) * 0.04,
        1.5 - 7.8 * (aspect < 1 ? Math.min(1.7, 1 / aspect) : 1),
      );
      this.camera.setTarget(new Vector3(0, 2.35, 1.5));
      return;
    }
    this.lockOnRing.setEnabled(lockVisible);
    if (lockVisible) {
      this.lockOnRing.position.set(bossPos.x, 0.06, bossPos.z);
      const pulse = 1 + Math.sin(this.time * 5.2) * 0.06;
      this.lockOnRing.scaling.set(pulse, pulse, 1);
      this.lockOnRing.rotation.y += dt * 0.9;
    }

    const cfg=ARENA_CONFIG.camera;
    const dx=bossPos.x-playerPos.x, dz=bossPos.z-playerPos.z;
    // Keep both fighters in frame on a narrow portrait viewport.
    // Landscape retains the existing camera tuning.
    const mobileZoomMult = aspect < 1
      ? Math.max(0.52, Math.min(1, aspect * 1.3))
      : this.isMobileViewport ? 1.45 : 1.0;
    const span=Math.max(Math.abs(dx)/Math.max(0.45,aspect),Math.abs(dz)*.8);
    const spread=Math.min(1,Math.max(0,(span-9)/11));
    const weight=cfg.followFactor-.29*spread;
    const desiredZoom=(lockVisible ? cfg.zoom-.54*spread : 1) * mobileZoomMult;
    const lerp=1-Math.exp(-dt*6.8);
    this.zoom+=(desiredZoom-this.zoom)*(1-Math.exp(-dt*3.6));
    const x=lockVisible?playerPos.x+dx*(1-weight):0;
    const z=lockVisible?playerPos.z+dz*(1-weight):this.targetBase.z;
    this.currentTarget.x+=(Math.max(-cfg.maxOffsetX,Math.min(cfg.maxOffsetX,x))-this.currentTarget.x)*lerp;
    this.currentTarget.z+=(Math.max(-cfg.maxOffsetZ,Math.min(cfg.maxOffsetZ,z))-this.currentTarget.z)*lerp;

    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * ARENA_CONFIG.camera.shakeDecay);
    const punchDecay = Math.exp(-16 * dt);
    this.punchX *= punchDecay;
    this.punchZ *= punchDecay;
    this.zoomKick *= Math.exp(-12 * dt);
    const effZoom = this.zoom + this.zoomKick;

    const shakeMag = this.shakeTrauma * this.shakeTrauma * ARENA_CONFIG.camera.shakeMaxPos;
    const sx = (Math.random() * 2 - 1) * shakeMag + this.punchX;
    const sy = (Math.random() * 2 - 1) * shakeMag;
    const sz = (Math.random() * 2 - 1) * shakeMag * 0.5 + this.punchZ;

    const lowAngle=this.museum?Math.max(0,effZoom-1)*2:0;
    this.camera.position.set(
      this.currentTarget.x + this.camBaseOffset.x / effZoom + sx,
      this.currentTarget.y + (this.camBaseOffset.y-4.9*lowAngle) / effZoom + sy,
      this.currentTarget.z + (this.camBaseOffset.z-3*lowAngle) / effZoom + sz,
    );
    this.camera.setTarget(
      new Vector3(this.currentTarget.x + sx * 0.35, this.currentTarget.y, this.currentTarget.z + sz * 0.35),
    );
  }
}
