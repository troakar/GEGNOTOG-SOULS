import {
  Color3,
  Color4,
  DirectionalLight,
  Effect,
  Engine,
  FreeCamera,
  HemisphericLight,
  Material,
  Mesh,
  MeshBuilder,
  PostProcess,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { BODIES, CREATURES, FACES } from './config/assets';
import { BOSS_ROSTER, PLAYER_GUNNER_STYLE, PLAYER_KNIGHT_STYLE } from './config/bosses';
import { LEVELS } from './config/levels';
import { drawMakeupBrush, drawPowderOrb, drawStarbucksCup } from './game/AnekimArt';
import { Effects, stepUvFrame } from './game/Effects';
import { PuppetRig } from './game/PuppetRig';
import { Scenery } from './game/Scenery';
import { SPRITE_PROFILES } from './game/SpriteAnimator';

const CW = 1920;
const CH = 1080;
const DURATION = 20.0;

// Custom AAA+ GLSL Post-Process Shader: Reality-Ripple Morph Distortion + Anamorphic Bloom + ACES Filmic + Chromatic Aberration!
Effect.ShadersStore['morphCinematicFragmentShader'] = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 uScreenSize;
uniform float uTime;
uniform float uMorphPulse;
uniform float uChroma;
uniform vec3 uGrade;
uniform vec3 uPulseColor;

vec3 brightPass(vec2 uv) {
  vec3 c = texture2D(textureSampler, clamp(uv, 0.001, 0.999)).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  return c * smoothstep(0.52, 1.05, lum);
}

void main(void) {
  vec2 centered = vUV - 0.5;
  float dist = length(centered);
  vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

  // Expanding radial reality-ripple wave during arena/boss morphs
  float wavePos = uMorphPulse * 0.95;
  float ring = exp(-pow((dist - wavePos) / 0.075, 2.0)) * sin(uMorphPulse * 3.14159);
  vec2 warpUV = vUV + dir * ring * 0.032 * sin(dist * 46.0 - uTime * 14.0);

  // Chromatic aberration split (stronger at edges & during morph/impact)
  float ca = (0.0016 + uChroma * 0.008 + ring * 0.011) * (0.45 + dist * 1.15);
  float r = texture2D(textureSampler, clamp(warpUV + dir * ca, 0.001, 0.999)).r;
  float g = texture2D(textureSampler, clamp(warpUV, 0.001, 0.999)).g;
  float b = texture2D(textureSampler, clamp(warpUV - dir * ca, 0.001, 0.999)).b;
  vec3 col = vec3(r, g, b);

  // Multi-tap anamorphic horizontal + radial bloom
  vec2 px = 1.0 / uScreenSize;
  vec3 bloom = vec3(0.0);
  bloom += brightPass(warpUV + vec2(px.x * 4.0, 0.0)) * 0.24;
  bloom += brightPass(warpUV - vec2(px.x * 4.0, 0.0)) * 0.24;
  bloom += brightPass(warpUV + vec2(px.x * 9.0, 0.0)) * 0.16;
  bloom += brightPass(warpUV - vec2(px.x * 9.0, 0.0)) * 0.16;
  bloom += brightPass(warpUV + vec2(0.0, px.y * 4.0)) * 0.14;
  bloom += brightPass(warpUV - vec2(0.0, px.y * 4.0)) * 0.14;
  bloom += brightPass(warpUV + vec2(px.x * 5.0, px.y * 5.0)) * 0.1;
  bloom += brightPass(warpUV - vec2(px.x * 5.0, px.y * 5.0)) * 0.1;

  col = col * uGrade * 1.12 + bloom * (0.38 + ring * 0.45);
  // Luminous morph wave rim tint
  col += uPulseColor * ring * 0.36;

  // Filmic ACES-like tone mapping
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);

  // Subtle vignette + crisp micro-grain
  float vig = 1.0 - smoothstep(0.32, 0.88, dist) * 0.46;
  float grain = (fract(sin(dot(vUV * uScreenSize + uTime * 37.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.025;
  col = clamp(col * vig + grain, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

interface MorphChapter {
  start: number;
  end: number;
  levelIdx: number;
  bossId: 'roma' | 'dasha' | 'anekim' | 'troakar' | 'gognitog';
  title: string;
  arenaLabel: string;
  accent: string;
  flyingGog?: boolean;
}

const CHAPTERS: MorphChapter[] = [
  { start: 0.0, end: 3.4, levelIdx: 0, bossId: 'roma', title: 'РОМА · ШАМАН LINUX', arenaLabel: 'I · КВАРТИРА НА УДЕЛЬНОЙ', accent: '#42b8ff' },
  { start: 3.4, end: 6.7, levelIdx: 1, bossId: 'dasha', title: 'ДАША · КИНЕТИЧЕСКАЯ ПРЯЖА', arenaLabel: 'II · ЧИСТИЛИЩЕ OZON', accent: '#ff5c8a' },
  { start: 6.7, end: 10.0, levelIdx: 2, bossId: 'anekim', title: 'АНЕКИМ · SPECIAL GUEST', arenaLabel: 'III · ПОЛУНОЧНЫЙ ПАРК', accent: '#46e09e' },
  { start: 10.0, end: 13.4, levelIdx: 3, bossId: 'troakar', title: 'TROAKAR · DIVINE 26', arenaLabel: 'IV · МЁРТВАЯ МАТЕРИЯ', accent: '#c98aff' },
  { start: 13.4, end: 16.6, levelIdx: 4, bossId: 'gognitog', title: 'ГОГНИТОГ · АДМИНИСТРАЦИЯ', arenaLabel: 'V · ДВОРЕЦ ГОГНИТОГ', accent: '#f0b84e' },
  { start: 16.6, end: 20.0, levelIdx: 5, bossId: 'gognitog', title: 'ГОГНИТОГ · АВТОНОМНЫЙ МОДУЛЬ', arenaLabel: 'VI · ЗАЛ ДЕНДУРА / NET NALA', accent: '#ff8a3d', flyingGog: true },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function startMorphCinematic(
  glCanvas: HTMLCanvasElement,
  hudRoot: HTMLElement,
  controlsRoot: HTMLElement,
  overlayRoot: HTMLElement,
): void {
  hudRoot.style.display = 'none';
  controlsRoot.style.display = 'none';
  overlayRoot.innerHTML = '';
  overlayRoot.style.pointerEvents = 'auto';

  glCanvas.width = CW;
  glCanvas.height = CH;
  glCanvas.style.position = 'fixed';
  glCanvas.style.left = '-9999px';
  glCanvas.style.top = '0';
  glCanvas.style.width = `${CW}px`;
  glCanvas.style.height = `${CH}px`;

  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#050404;padding:12px;font-family:Georgia,serif;';
  const compCanvas = document.createElement('canvas');
  compCanvas.width = CW;
  compCanvas.height = CH;
  compCanvas.style.cssText =
    'max-height:84vh;max-width:96vw;aspect-ratio:16/9;border:1px solid #d5b470;box-shadow:0 12px 48px rgba(0,0,0,.92);background:#000;';
  const statusEl = document.createElement('div');
  statusEl.style.cssText = 'color:#d5b470;font:13px monospace;';
  statusEl.textContent = 'MORPH CINEMATIC · 1920×1080 (16:9) · 20.0s';
  wrap.append(compCanvas, statusEl);
  overlayRoot.appendChild(wrap);

  const ctx = compCanvas.getContext('2d')!;
  const engine = new Engine(glCanvas, true, { preserveDrawingBuffer: true, stencil: false });
  engine.setHardwareScalingLevel(1);
  const scene = new Scene(engine);
  scene.fogMode = Scene.FOGMODE_EXP2;

  const hemi = new HemisphericLight('mHemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.9;
  const key = new DirectionalLight('mKey', new Vector3(-0.35, -1, 0.45), scene);
  key.intensity = 1.05;

  const floorMat = new StandardMaterial('mFloor', scene);
  const wallMat = new StandardMaterial('mWall', scene);
  const trimMat = new StandardMaterial('mTrim', scene);

  const camera = new FreeCamera('mCam', new Vector3(0, 9.5, -16), scene);
  camera.fov = 0.84;
  camera.minZ = 0.3;
  camera.maxZ = 160;

  // Attach our custom GLSL reality-morph + anamorphic bloom + ACES shader!
  let uMorphPulse = 0;
  let uChroma = 0.1;
  let uGrade = Color3.White();
  let uPulseColor = Color3.FromHexString('#42b8ff');
  let shaderTime = 0;

  const post = new PostProcess(
    'morphCinematic',
    'morphCinematic',
    ['uScreenSize', 'uTime', 'uMorphPulse', 'uChroma', 'uGrade', 'uPulseColor'],
    null,
    1.0,
    camera,
    Texture.BILINEAR_SAMPLINGMODE,
    engine,
  );
  post.onApply = (eff) => {
    eff.setFloat2('uScreenSize', CW, CH);
    eff.setFloat('uTime', shaderTime);
    eff.setFloat('uMorphPulse', uMorphPulse);
    eff.setFloat('uChroma', uChroma);
    eff.setColor3('uGrade', uGrade);
    eff.setColor3('uPulseColor', uPulseColor);
  };

  const effects = new Effects(scene);
  const bossById = (id: string) => BOSS_ROSTER.find((b) => b.id === id) ?? BOSS_ROSTER[0];

  // Hero rig (actively running, rolling, slashing & firing!)
  const heroRig = new PuppetRig(scene, {
    name: 'mHero',
    bodyStyle: PLAYER_KNIGHT_STYLE,
    faceSheetPath: FACES.namelessMask,
    staticFace: true,
    bodyWidth: 3.15,
    bodyHeight: 3.15,
    headSize: 1.16,
    headOffsetY: 2.4,
    shadowRadius: 0.8,
    emissiveTint: new Color3(0.92, 0.92, 0.94),
    animProfile: SPRITE_PROFILES.hero,
  });

  // Dual Boss rigs for true overlapping cross-dissolve + warp morphing!
  const makeBossRig = (name: string) => {
    const def0 = BOSS_ROSTER[0];
    return new PuppetRig(scene, {
      name,
      bodyStyle: def0.body,
      faceSheetPath: def0.face,
      staticFace: def0.staticFace,
      bodyWidth: 4.6,
      bodyHeight: 4.6,
      headSize: def0.headSize,
      headOffsetY: def0.headOffsetY,
      shadowRadius: 1.55,
      emissiveTint: new Color3(0.92, 0.9, 0.88),
      animProfile: SPRITE_PROFILES.bossDefault,
    });
  };
  const bossCur = makeBossRig('mBossCur');
  const bossPrev = makeBossRig('mBossPrev');
  bossPrev.setVisible(false);

  // Signature arena/boss props & familiars
  const makeBB = (name: string, tex: Texture, w: number, h: number) => {
    tex.hasAlpha = true;
    const mat = new StandardMaterial(name + '_m', scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.diffuseColor = Color3.Black();
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.backFaceCulling = false;
    mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    const m = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    m.billboardMode = Mesh.BILLBOARDMODE_ALL;
    m.material = mat;
    m.setEnabled(false);
    return m;
  };

  const danteMesh = makeBB('mDante', new Texture(CREATURES.danteRagnarok, scene), 6.5, 6.5);
  const nyusyaMesh = makeBB('mNyusya', new Texture(CREATURES.nyusya, scene), 3.1, 3.0);
  const mascotMesh = makeBB('mMascot', new Texture(CREATURES.mascot1c, scene), 6.8, 7.0);
  const cupMesh = makeBB('mCup', drawStarbucksCup(scene), 2.8, 2.8);
  const brushMesh = makeBB('mBrush', drawMakeupBrush(scene), 2.8, 2.8);
  const orbProp = makeBB('mOrbProp', drawPowderOrb(scene), 1.8, 1.8);

  // 3D Parallax Kinetic Yarn Ball
  const yarnRoot = new TransformNode('mYarnRoot', scene);
  const yarnCoreMat = new StandardMaterial('mYarnCM', scene);
  yarnCoreMat.emissiveColor = new Color3(0.88, 0.22, 0.5);
  const yarnCore = MeshBuilder.CreateSphere('mYarnC', { diameter: 4.2, segments: 20 }, scene);
  yarnCore.material = yarnCoreMat;
  yarnCore.parent = yarnRoot;
  const yarnRings: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const rm = new StandardMaterial('mYRM_' + i, scene);
    rm.emissiveColor = [new Color3(1, 0.34, 0.62), new Color3(1, 0.84, 0.3), new Color3(0.3, 0.94, 0.75)][i];
    const r = MeshBuilder.CreateTorus('mYR_' + i, { diameter: 4.5 + i * 0.28, thickness: 0.34, tessellation: 28 }, scene);
    r.rotation.set(0.5 * i, 0.8 * i, 0.4);
    r.material = rm;
    r.parent = yarnRoot;
    yarnRings.push(r);
  }
  yarnRoot.setEnabled(false);

  // Arcane sigil + heal lotus + morph portal vortex
  const sigilMat = effects.createAdditiveMaterial('mSigilM', effects.getArcaneSigilTexture(), new Color3(0.4, 0.88, 1.0), 0.92);
  const sigilPlane = MeshBuilder.CreatePlane('mSigil', { size: 8.6 }, scene);
  sigilPlane.rotation.x = Math.PI / 2;
  sigilPlane.position.y = 0.09;
  sigilPlane.material = sigilMat;
  sigilPlane.setEnabled(false);

  const healMat = effects.createAdditiveMaterial('mHealM', effects.getHealLotusTexture(), new Color3(0.42, 1.0, 0.68), 0.98);
  const healPlane = MeshBuilder.CreatePlane('mHeal', { size: 6.8 }, scene);
  healPlane.rotation.x = Math.PI / 2;
  healPlane.position.y = 0.14;
  healPlane.material = healMat;
  healPlane.setEnabled(false);

  // Animated 8-frame Divine 26 orbs + spectral crescent
  const orbTex = effects.getOrbSheetTexture().clone();
  orbTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  orbTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  stepUvFrame(orbTex, 0, 4, 2);
  const orbMat = effects.createAdditiveMaterial('mOrb26M', orbTex, new Color3(0.84, 0.56, 1.0), 0.98);
  const orbs26: Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const o = MeshBuilder.CreatePlane('mOrb26_' + i, { size: 1.15 }, scene);
    o.billboardMode = Mesh.BILLBOARDMODE_ALL;
    o.material = orbMat;
    o.setEnabled(false);
    orbs26.push(o);
  }
  const crescMat = effects.createAdditiveMaterial('mCrescM', effects.getCrescentTexture(), new Color3(0.85, 0.48, 1.0), 0.98);
  const crescPlane = MeshBuilder.CreatePlane('mCresc', { width: 3.6, height: 5.0 }, scene);
  crescPlane.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  crescPlane.material = crescMat;
  crescPlane.setEnabled(false);

  // Animated 8-frame 3-layer plasma laser for Gognitog finale
  const beamRoot = new TransformNode('mBeamRoot', scene);
  const beamTex = effects.getBeamSheetTexture().clone();
  beamTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  beamTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  stepUvFrame(beamTex, 0, 2, 4);
  const beamMat = effects.createAdditiveMaterial('mBeamM', beamTex, new Color3(1.0, 0.62, 0.22), 1.0);
  const beamH = MeshBuilder.CreatePlane('mBeamH', { width: 24, height: 2.8 }, scene);
  beamH.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  beamH.position.set(0, 2.2, 12);
  beamH.material = beamMat;
  beamH.parent = beamRoot;
  const beamV = MeshBuilder.CreatePlane('mBeamV', { width: 24, height: 2.8 }, scene);
  beamV.rotation.y = Math.PI / 2;
  beamV.position.set(0, 2.2, 12);
  beamV.material = beamMat;
  beamV.parent = beamRoot;
  const beamMuzMat = effects.createAdditiveMaterial('mBeamMuz', effects.getFlareTexture(), new Color3(1, 0.88, 0.48), 1.0);
  const beamMuz = MeshBuilder.CreatePlane('mBeamMuzP', { size: 5.2 }, scene);
  beamMuz.billboardMode = Mesh.BILLBOARDMODE_ALL;
  beamMuz.position.set(0, 2.2, 1.0);
  beamMuz.material = beamMuzMat;
  beamMuz.parent = beamRoot;
  beamRoot.setEnabled(false);

  // Glowing machine-gun tracer planes
  const tracerMat = effects.createAdditiveMaterial('mTracerM', effects.getBeamCoreTexture(), new Color3(1.0, 0.86, 0.35), 1.0);
  const tracers: Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const tr = MeshBuilder.CreatePlane('mTracer_' + i, { width: 2.8, height: 0.62 }, scene);
    tr.rotation.x = Math.PI / 2;
    tr.material = tracerMat;
    tr.setEnabled(false);
    tracers.push(tr);
  }

  let currentScenery: Scenery | null = null;
  let loadedChapterIdx = -1;
  let prevChapterIdx = -1;
  let shakeMag = 0;
  let t = 0;
  let manualStepping = false;
  const fired = new Set<string>();

  const fireOnce = (id: string, fn: () => void) => {
    if (fired.has(id)) return;
    fired.add(id);
    fn();
  };

  const applyBossDef = (rig: PuppetRig, bossId: string, flying: boolean) => {
    const def = bossById(bossId);
    rig.setFaceSheet(def.face, Boolean(def.staticFace));
    rig.setBodyStyle(def.body, def.scale, def.headSize, def.headOffsetY);
    rig.setAnimProfile(def.id === 'gognitog' ? SPRITE_PROFILES.gognitog : SPRITE_PROFILES.bossDefault);
    rig.setFlyingHeadMode(flying, flying ? BODIES.bossHalo : undefined, flying);
    rig.setExpression(flying ? 'roar' : 'evilGrin');
    rig.animator.setState('rage');
  };

  const switchChapter = (idx: number, bossX: number, bossZ: number) => {
    if (idx === loadedChapterIdx) return;
    prevChapterIdx = loadedChapterIdx;
    loadedChapterIdx = idx;
    const ch = CHAPTERS[idx];
    const lvl = LEVELS[ch.levelIdx];

    if (prevChapterIdx >= 0) {
      const prevCh = CHAPTERS[prevChapterIdx];
      applyBossDef(bossPrev, prevCh.bossId, Boolean(prevCh.flyingGog));
      bossPrev.setVisible(true);
      bossPrev.setPosition(bossX, bossZ, 0);
      bossPrev.setAlpha(1);
    }

    applyBossDef(bossCur, ch.bossId, Boolean(ch.flyingGog));
    bossCur.setVisible(true);
    bossCur.setPosition(bossX, bossZ, 0);

    currentScenery?.dispose();
    floorMat.diffuseTexture?.dispose();
    wallMat.diffuseTexture?.dispose();
    currentScenery = new Scenery(scene, lvl, 4096 + idx * 131, 1, key, floorMat, wallMat, trimMat);

    // Burst a massive reality-morph shockwave across the arena!
    if (prevChapterIdx >= 0) {
      const col = Color3.FromHexString(ch.accent);
      effects.spawnGroundShockwave(bossX, bossZ, col, 22.0, 0.85, true);
      effects.spawnImpactFlare(bossX, 2.4, bossZ, col, 6.2, 0.36);
      effects.spawnBurst(
        new Vector3(bossX, 2.2, bossZ),
        new Color4(col.r, col.g, col.b, 1),
        new Color4(1, 0.94, 0.72, 0.9),
        34,
        11.0,
        0.58,
        0.65,
      );
      shakeMag = 0.52;
    }
  };

  // Smoothly blend lighting, fog, floor, walls & shader color grade across ALL 6 arenas!
  const updateMorphAtmosphere = (sec: number) => {
    let idx = 0;
    for (let i = 0; i < CHAPTERS.length; i++) {
      if (sec >= CHAPTERS[i].start) idx = i;
    }
    const ch = CHAPTERS[idx];
    const nextCh = CHAPTERS[Math.min(CHAPTERS.length - 1, idx + 1)];
    const blend = idx < CHAPTERS.length - 1 ? smoothstep(ch.end - 0.85, ch.end + 0.15, sec) : 0;

    const l0 = LEVELS[ch.levelIdx];
    const l1 = LEVELS[nextCh.levelIdx];
    const lerpHex = (a: string, b: string) => Color3.Lerp(Color3.FromHexString(a), Color3.FromHexString(b), blend);

    scene.fogColor = lerpHex(l0.fog, l1.fog);
    scene.clearColor = Color4.FromColor3(scene.fogColor);
    scene.fogDensity = (l0.density * (1 - blend) + l1.density * blend) * 0.72;
    floorMat.diffuseColor = lerpHex(l0.floor, l1.floor);
    wallMat.diffuseColor = lerpHex(l0.wall, l1.wall);
    hemi.diffuse = lerpHex(l0.sky, l1.sky);
    key.diffuse = lerpHex(l0.sun, l1.sun);
    const glowCol = lerpHex(l0.glow, l1.glow);
    trimMat.diffuseColor = glowCol;
    trimMat.emissiveColor = glowCol.scale(0.45);
    uGrade = lerpHex(l0.grade, l1.grade);
    uPulseColor = Color3.FromHexString(ch.accent);

    // Reality-ripple pulse around each chapter boundary
    let pulse = 0;
    for (let i = 1; i < CHAPTERS.length; i++) {
      const dtEdge = sec - CHAPTERS[i].start;
      if (dtEdge >= -0.1 && dtEdge <= 0.85) {
        pulse = Math.max(pulse, (dtEdge + 0.1) / 0.95);
      }
    }
    uMorphPulse = pulse;
    return { idx, ch, localT: sec - ch.start };
  };

  // Smooth hero gameplay path weaving around the boss (feels like real Souls gameplay!)
  const heroPosAt = (sec: number): [number, number] => {
    const orbit = -Math.PI * 0.5 + sec * 0.48 + Math.sin(sec * 1.15) * 0.32;
    const rad = 6.2 + Math.sin(sec * 1.7) * 1.75;
    return [Math.cos(orbit) * rad, Math.sin(orbit) * rad];
  };

  const bossPosAt = (sec: number): [number, number] => {
    return [Math.sin(sec * 0.55) * 2.2, 2.0 + Math.cos(sec * 0.45) * 1.8];
  };

  const camPos = new Vector3(0, 10, -16);
  const camTarget = new Vector3(0, 2.0, 0);

  const renderFrame = (dt: number) => {
    shaderTime = t;
    shakeMag = Math.max(0, shakeMag - dt * 1.8);
    uChroma = Math.max(0.08, shakeMag * 1.4 + (uMorphPulse > 0.01 ? 0.55 : 0));

    const [hx, hz] = heroPosAt(t);
    const [hx2, hz2] = heroPosAt(t + 0.06);
    const hvx = (hx2 - hx) / 0.06;
    const hvz = (hz2 - hz) / 0.06;

    const [bx, bz] = bossPosAt(t);
    const [bx2, bz2] = bossPosAt(t + 0.06);
    const bvx = (bx2 - bx) / 0.06;
    const bvz = (bz2 - bz) / 0.06;

    const { idx, ch, localT } = updateMorphAtmosphere(t);
    switchChapter(idx, bx, bz);

    // Hide chapter-specific props before setting current chapter's active FX
    danteMesh.setEnabled(false);
    nyusyaMesh.setEnabled(false);
    mascotMesh.setEnabled(false);
    cupMesh.setEnabled(false);
    brushMesh.setEnabled(false);
    orbProp.setEnabled(false);
    yarnRoot.setEnabled(false);
    sigilPlane.setEnabled(false);
    healPlane.setEnabled(false);
    beamRoot.setEnabled(false);
    crescPlane.setEnabled(false);
    for (const o of orbs26) o.setEnabled(false);
    for (const tr of tracers) tr.setEnabled(false);

    // Seamless cross-dissolve + warp morph between outgoing & incoming boss (0.65s window)
    const morphWindow = 0.65;
    if (prevChapterIdx >= 0 && localT < morphWindow) {
      const m = smoothstep(0, morphWindow, localT);
      bossPrev.setVisible(true);
      bossPrev.setPosition(bx, bz, 0);
      bossPrev.setExtraHeight(m * 1.6);
      bossPrev.setAlpha(1 - m);
      bossPrev.setManualTilt(m * 0.25);
      bossPrev.updateAnimation(dt, 0.2, 0, true);

      bossCur.setPosition(bx, bz, 0);
      bossCur.setExtraHeight((1 - m) * 1.4);
      bossCur.setAlpha(m);
      bossCur.setManualTilt((1 - m) * -0.2);

      // Swirling reality-morph arcane portal under the transforming boss!
      sigilPlane.setEnabled(true);
      sigilPlane.position.set(bx, 0.1, bz);
      sigilPlane.rotation.y = t * 4.5;
      const sc = 0.7 + Math.sin(m * Math.PI) * 0.6;
      sigilPlane.scaling.set(sc, sc, 1);
      sigilMat.emissiveColor = Color3.FromHexString(ch.accent);
    } else {
      bossPrev.setVisible(false);
      bossCur.setPosition(bx, bz, 0);
      bossCur.setExtraHeight(ch.flyingGog ? 1.55 : 0);
      bossCur.setAlpha(1);
      bossCur.setManualTilt(0);
    }

    // Hero combat choreography synced to each chapter!
    const toBX = bx - hx;
    const toBZ = bz - hz;
    const distHB = Math.hypot(toBX, toBZ) || 1;
    const dirBX = toBX / distHB;
    const dirBZ = toBZ / distHB;

    const isGunner = idx === 2; // Gunner mode vs Anekim!
    heroRig.setBodyStyle(isGunner ? PLAYER_GUNNER_STYLE : PLAYER_KNIGHT_STYLE);
    heroRig.setPosition(hx, hz, 0);

    // Timed dodge-rolls, sword slashes & tracer sprays so it looks like pro Souls gameplay!
    const isRolling = (localT > 0.75 && localT < 1.15) || (localT > 2.35 && localT < 2.7);
    const isSlashing = !isGunner && ((localT > 1.35 && localT < 1.75) || (idx === 4 && localT > 1.85 && localT < 2.3) || (idx === 5 && localT > 2.35 && localT < 2.9));

    if (isRolling) {
      heroRig.setPose('dash');
      heroRig.setFacing(hvx, hvz);
      heroRig.setAlpha(0.58);
      heroRig.animator.setState('move');
      heroRig.animator.enableAfterimages(0.18);
    } else if (isGunner && localT > 0.8 && localT < 2.7) {
      heroRig.setPose('fire');
      heroRig.setFacing(dirBX, dirBZ);
      heroRig.setAlpha(1);
      heroRig.animator.setState('idle');
      for (let i = 0; i < tracers.length; i++) {
        const tr = tracers[i];
        tr.setEnabled(true);
        const p = (localT * 3.4 + i * 0.25) % 1;
        tr.position.set(hx + toBX * p, 1.3 + (i % 2) * 0.25, hz + toBZ * p);
        tr.rotation.y = Math.atan2(dirBX, dirBZ) - Math.PI / 2;
      }
    } else if (isSlashing) {
      heroRig.setPose('attack');
      heroRig.atlas.strike(idx % 3);
      heroRig.setFacing(dirBX, dirBZ);
      heroRig.setAlpha(1);
      heroRig.animator.setState('move');
      fireOnce(`slash_${idx}_${Math.floor(localT)}`, () => {
        effects.spawnSlash(new Vector3(hx, 0, hz), dirBX, dirBZ, 4.0, Color3.FromHexString(ch.accent));
        effects.spawnImpactFlare(bx, 1.8, bz, new Color3(1.0, 0.88, 0.45), 3.6, 0.28);
        shakeMag = Math.max(shakeMag, 0.28);
      });
    } else {
      heroRig.setPose('walk');
      heroRig.setFacing(hvx, hvz); // True 4-frame front/rear/side depth-walk!
      heroRig.setAlpha(1);
      heroRig.animator.setState('move');
    }
    heroRig.updateAnimation(dt, isRolling ? 1.3 : 1.0, hvx);

    // Boss chapter-specific signature abilities & VFX!
    bossCur.setFacing(bvx, bvz);
    bossCur.setPose('walk');
    if (idx === 0) {
      // ROMA + DANTE RAGNAROK leap slam
      danteMesh.setEnabled(true);
      const du = Math.min(1, Math.max(0, (localT - 1.1) / 1.1));
      const dx = bx + 4.8 - du * 4.5;
      const dz = bz - 1.4 - du * 2.2;
      danteMesh.position.set(dx, 2.8 + Math.sin(du * Math.PI) * 3.8, dz);
      if (localT >= 2.1) {
        fireOnce('m_dante_slam', () => {
          effects.spawnGroundShockwave(dx, dz, new Color3(0.28, 0.94, 1.0), 10.5, 0.65, true);
          shakeMag = 0.45;
        });
      }
    } else if (idx === 1) {
      // DASHA + 3D Parallax Kinetic Yarn Ball + Nyusya
      bossCur.setPose('cast');
      yarnRoot.setEnabled(true);
      yarnRoot.position.set(Math.cos(localT * 2.2) * 4.6, 2.35, Math.sin(localT * 2.2) * 4.2);
      yarnRoot.rotation.set(t * 3.2, t * 2.4, -t * 3.6);
      yarnRings[0].rotation.y = t * 4.4;
      yarnRings[1].rotation.x = -t * 5.0;
      nyusyaMesh.setEnabled(true);
      nyusyaMesh.position.set(-4.5 + localT * 3.0, 1.6 + Math.abs(Math.sin(t * 9)) * 2.0, bz - 2.5);
    } else if (idx === 2) {
      // ANEKIM espresso dash + Starbucks cup + brush + orbs
      bossCur.setPose('dash');
      cupMesh.setEnabled(true);
      cupMesh.position.set(bx - 2.8, 3.2 + Math.sin(t * 8) * 0.4, bz - 0.6);
      cupMesh.rotation.z = t * 1.5;
      brushMesh.setEnabled(true);
      brushMesh.position.set(bx + 2.8, 3.0, bz - 0.6);
      brushMesh.rotation.z = -t * 1.4;
      orbProp.setEnabled(true);
      orbProp.position.set(bx + Math.cos(t * 6) * 3.0, 2.2, bz - 2.2);
    } else if (idx === 3) {
      // TROAKAR Divine 26 animated plasma orbs + spectral crescent + Giant 1C slam
      bossCur.setPose('cast');
      stepUvFrame(orbTex, Math.floor(t * 16), 4, 2);
      for (let i = 0; i < orbs26.length; i++) {
        const o = orbs26[i];
        o.setEnabled(true);
        const a = (i / orbs26.length) * Math.PI * 2 + t * 3.0;
        o.position.set(bx + Math.cos(a) * 3.4, 2.0 + Math.sin(a * 2) * 0.6, bz + Math.sin(a) * 3.4);
      }
      crescPlane.setEnabled(true);
      const cu = (localT % 1.4) / 1.4;
      crescPlane.position.set(bx + (hx - bx) * cu, 1.2, bz + (hz - bz) * cu);
      crescPlane.rotation.y = Math.atan2(hx - bx, hz - bz) - Math.PI / 2;

      mascotMesh.setEnabled(true);
      const mu = Math.min(1, Math.max(0, (localT - 1.2) / 1.0));
      mascotMesh.position.set(bx - 3.6, 3.4 + Math.sin(mu * Math.PI) * 3.8, bz + 1.2);
      if (localT >= 2.15) {
        fireOnce('m_1c_slam', () => {
          effects.spawnGroundShockwave(bx - 3.6, bz + 1.2, new Color3(1.0, 0.78, 0.2), 10.2, 0.65, true);
          shakeMag = 0.45;
        });
      }
    } else if (idx === 4) {
      // GOGNITOG P1 — interruptible emerald-gold heal lotus -> SHATTERED by Hero!
      const broken = localT >= 1.95;
      bossCur.setPose(broken ? 'hurt' : 'cast');
      bossCur.setExpression(broken ? 'shocked' : 'smug');
      healPlane.setEnabled(!broken);
      healPlane.position.set(bx, 0.14, bz);
      healPlane.rotation.y = t * 2.4;
      if (broken) {
        fireOnce('m_heal_break', () => {
          effects.spawnGroundShockwave(bx, bz, new Color3(1.0, 0.82, 0.3), 12.0, 0.7, true);
          effects.spawnImpactFlare(bx, 2.4, bz, new Color3(1.0, 0.92, 0.4), 5.8, 0.36);
          shakeMag = 0.55;
        });
      }
    } else {
      // GOGNITOG P2 — Ascended flying roaring head + 3-layer animated plasma laser!
      bossCur.setExpression('roar');
      beamRoot.setEnabled(true);
      beamRoot.position.set(bx, 0.6, bz);
      const aimA = Math.atan2(hx - bx, hz - bz) + Math.sin(localT * 2.6) * 0.35;
      beamRoot.rotation.y = aimA;
      stepUvFrame(beamTex, Math.floor(t * 24), 2, 4);
      const mp = 0.94 + Math.sin(t * 36) * 0.2;
      beamMuz.scaling.set(mp, mp, 1);
      beamMuz.rotation.z = t * 6;
      if (localT >= 2.45) {
        fireOnce('m_final_clash', () => {
          effects.spawnGroundShockwave(0, 0, new Color3(1.0, 0.72, 0.25), 18.0, 0.85, true);
          effects.spawnImpactFlare(bx, 2.8, bz, new Color3(1.0, 0.92, 0.5), 7.0, 0.42);
          shakeMag = 0.6;
        });
      }
    }
    bossCur.updateAnimation(dt, 0.85, bvx, Boolean(ch.flyingGog));
    currentScenery?.update(dt);
    effects.update(dt);

    // Smooth Souls-like gameplay tracking camera framing Hero + Boss!
    const midX = hx * 0.55 + bx * 0.45;
    const midZ = hz * 0.55 + bz * 0.45;
    const desiredCamX = midX + Math.sin(t * 0.36) * 3.8;
    const desiredCamY = 8.4 - Math.sin(t * 0.42) * 1.1 - (idx === 5 ? 1.4 : 0);
    const desiredCamZ = midZ - 14.2 + Math.cos(t * 0.32) * 1.6;
    const smooth = 1 - Math.exp(-dt * 4.5);
    camPos.x += (desiredCamX - camPos.x) * smooth;
    camPos.y += (desiredCamY - camPos.y) * smooth;
    camPos.z += (desiredCamZ - camPos.z) * smooth;
    camTarget.x += (midX - camTarget.x) * smooth;
    camTarget.y += (2.1 - camTarget.y) * smooth;
    camTarget.z += (midZ - camTarget.z) * smooth;

    const sx = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag * 0.65 : 0;
    const sy = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag * 0.65 : 0;
    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
    camera.setTarget(camTarget);
    camera.fov = 0.84 + uMorphPulse * 0.08;

    scene.render();

    // 2D Minimalist AAA Gameplay HUD Overlay onto 1920x1080 composite
    ctx.drawImage(glCanvas, 0, 0, CW, CH);

    // Subtle cinema letterbox bars (46px top & bottom)
    ctx.fillStyle = 'rgba(5, 4, 4, 0.92)';
    ctx.fillRect(0, 0, CW, 46);
    ctx.fillRect(0, CH - 46, CW, 46);

    // Top-center arena badge morphing live
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10, 8, 7, 0.72)';
    ctx.fillRect(CW / 2 - 280, 62, 560, 40);
    ctx.strokeStyle = ch.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(CW / 2 - 280, 62, 560, 40);
    ctx.fillStyle = '#f5e4be';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(ch.arenaLabel, CW / 2, 82);

    // Bottom Souls-like Boss HP bar morphing live with boss name & HP drain!
    const hpRatio = Math.max(0.08, 1 - (t / DURATION) * 0.92);
    const barW = 860;
    const barX = (CW - barW) / 2;
    const barY = CH - 104;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f5e4be';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 10;
    ctx.fillText(ch.title, barX, barY - 14);
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(12, 9, 8, 0.85)';
    ctx.fillRect(barX, barY, barW, 18);
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, '#a81e1c');
    grad.addColorStop(1, ch.accent);
    ctx.fillStyle = grad;
    ctx.fillRect(barX + 2, barY + 2, (barW - 4) * hpRatio, 14);
    ctx.strokeStyle = '#d5b470';
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, barY, barW, 18);

    // Final 1.6s epic golden logo slam fade-out
    if (t >= 18.2) {
      const f = smoothstep(18.2, 19.3, t);
      ctx.fillStyle = `rgba(6, 4, 4, ${f * 0.88})`;
      ctx.fillRect(0, 0, CW, CH);
      ctx.globalAlpha = f;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff5dc';
      ctx.font = 'bold 116px Georgia, serif';
      ctx.fillText('GOGNITOG', CW / 2, CH * 0.44);
      ctx.fillStyle = '#d5b470';
      ctx.font = 'bold 46px Georgia, serif';
      ctx.fillText('THE LAST OLIVIER · NET NALA 2027', CW / 2, CH * 0.54);
      ctx.fillStyle = '#c8b082';
      ctx.font = 'italic 24px Georgia, serif';
      ctx.fillText('ПРИХОДИТЕ, ВСЕХ ЖДЁМ!! (НАДО СОГЛАСОВАТЬ)', CW / 2, CH * 0.63);
      ctx.globalAlpha = 1;
    }
  };

  (window as unknown as Record<string, unknown>).__cinematic = {
    stepTo: (sec: number, stepDt = 1 / 24) => {
      manualStepping = true;
      t = Math.max(0, Math.min(DURATION, sec));
      renderFrame(stepDt);
      statusEl.textContent = `MORPH CINEMATIC · ${t.toFixed(2)} / ${DURATION.toFixed(1)}s`;
      return t;
    },
    reset: () => {
      fired.clear();
      loadedChapterIdx = -1;
      prevChapterIdx = -1;
      shakeMag = 0;
      t = 0;
    },
  };

  let lastMs = performance.now();
  const loop = () => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
    lastMs = now;
    if (!manualStepping) {
      t = (t + dt) % DURATION;
      if (t < dt * 2) fired.clear();
      renderFrame(dt);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
