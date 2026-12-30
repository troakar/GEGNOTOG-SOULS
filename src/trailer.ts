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
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { assetPath, BODIES, CREATURES, FACES } from './config/assets';
import { BOSS_ROSTER, PLAYER_GUNNER_STYLE, PLAYER_KNIGHT_STYLE } from './config/bosses';
import { LEVELS } from './config/levels';
import { drawMakeupBrush, drawPowderOrb, drawStarbucksCup } from './game/AnekimArt';
import { Effects, stepUvFrame } from './game/Effects';
import { PuppetRig } from './game/PuppetRig';
import { Scenery } from './game/Scenery';
import { SPRITE_PROFILES } from './game/SpriteAnimator';
import { GelyaSun } from './game/GelyaSun';
import { ESYA_BAGS, loadEsyaSprite } from './game/FinaleArt';

const TW = 1080;
const TH = 1920;
const LEGACY_DURATION = 21.0;

class TrailerAudio {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  private master: GainNode | null = null;
  private trackBuf: AudioBuffer | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private activeNodes: AudioNode[] = [];
  private loadedTrack = false;

  async unlock(): Promise<MediaStream | null> {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.ratio.value = 10;
      this.master.connect(comp).connect(this.ctx.destination);
      this.dest = this.ctx.createMediaStreamDestination();
      comp.connect(this.dest);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => undefined);
    }
    if (!this.loadedTrack) {
      this.loadedTrack = true;
      for (const path of ['assets/audio/music/track_4.mp3', 'assets/audio/music/deathbyromy.mp3']) {
        try {
          const res = await fetch(assetPath(path));
          if (res.ok) {
            this.trackBuf = await this.ctx.decodeAudioData(await res.arrayBuffer());
            break;
          }
        } catch {
          // try next track
        }
      }
    }
    return this.dest?.stream ?? null;
  }

  stopAll(): void {
    if (this.sourceNode) {
      try {
        this.sourceNode.stop();
      } catch { /* ignore */ }
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    for (const n of this.activeNodes) {
      try {
        n.disconnect();
      } catch { /* ignore */ }
    }
    this.activeNodes.length = 0;
  }

  startMusic(): void {
    if (!this.ctx || !this.master || !this.trackBuf) return;
    this.stopAll();
    const src = this.ctx.createBufferSource();
    src.buffer = this.trackBuf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0.7;
    src.connect(g).connect(this.master);
    src.start();
    this.sourceNode = src;
    this.activeNodes.push(g);
  }

  private noiseHit(dur: number, peak: number, freq: number, type: BiquadFilterType, sweepTo?: number): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  sfxWhoosh(): void {
    this.noiseHit(0.28, 0.24, 1700, 'bandpass', 260);
  }

  sfxSubDrop(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(66, t);
    osc.frequency.exponentialRampToValueAtTime(22, t + 1.1);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.72, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 1.25);
  }

  sfxSlam(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.24);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(lp).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);
    this.noiseHit(0.14, 0.32, 950, 'lowpass', 180);
  }

  sfxGlitch(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(300 + Math.random() * 1400, t);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.09);
  }
}

export function startTrailerMode(
  glCanvas: HTMLCanvasElement,
  hudRoot: HTMLElement,
  controlsRoot: HTMLElement,
  overlayRoot: HTMLElement,
): void {
  // Legacy ?trailer=1 stays intact. The new routes share its 9:16 recorder.
  const rawMode = (new URLSearchParams(location.search).get('trailer') ?? '').trim().toLowerCase();
  const secretMontage = ['secrets', 'secret', 'guests'].includes(rawMode);
  const selected = BOSS_ROSTER.find((b) => b.id === rawMode);
  const heroOnly = ['hero', 'uninvited', 'nameless'].includes(rawMode);
  const showcase = secretMontage || Boolean(selected) || heroOnly;
  const shotLength = secretMontage ? 5 : 7.3;
  const endLength = secretMontage ? 3 : 2.7;
  const chosenAttacks: Record<string, string> = {
    roma: 'ПРЫЖОК ФЕНРИРА', dasha: 'КЛУБКИ ПРЯЖИ', anekim: 'ЭСПРЕССО-ДЭШ · КОНТУРИНГ',
    troakar: 'DIVINE 26', gognitog: 'ТРЕТИЙ ГЛАЗ', esya: 'НЕНАВИЖУ ДАРКВЕЙВ',
    nastasya: 'DOOM DRONE · ЧЁРНЫЙ ПРИЛИВ', gelya: 'ЯРИЛО · TUMBLR ERA', li: 'TURBO DASH · BASS DROP',
  };
  const makeShot = (def: typeof BOSS_ROSTER[number]) => ({
    id: def.id as string, name: def.name, accent: def.accent, quote: def.introQuote,
    attack: chosenAttacks[def.id] ?? def.attacks[0]?.name ?? '',
    idx: BOSS_ROSTER.indexOf(def) as number | null,
    level: Math.max(0, LEVELS.findIndex((lvl) => lvl.defaultBossId === def.id)),
  });
  const guestShots = secretMontage
    ? BOSS_ROSTER.filter((b) => b.secret).map(makeShot)
    : selected ? [makeShot(selected)] : heroOnly ? [{
      id: 'hero', name: 'НЕЗВАНЫЙ', accent: '#e8cc94', quote: '«ВАС В СПИСКЕ НЕТ.»',
      attack: 'РУКОПАШКА · ПУЛЕМЁТ', idx: null, level: LEVELS.findIndex((l) => l.id === 'net_nala_dendur'),
    }] : [];
  const DURATION = showcase ? guestShots.length * shotLength + endLength : LEGACY_DURATION;
  const clipName = showcase ? (secretMontage ? 'secret-guests' : guestShots[0].id) : 'v2-aaa';
  const displayName = showcase ? (secretMontage ? 'СЕКРЕТНЫЕ ГОСТИ' : guestShots[0].name) : 'AAA+ v2';
  hudRoot.style.display = 'none';
  controlsRoot.style.display = 'none';
  overlayRoot.innerHTML = '';
  overlayRoot.style.pointerEvents = 'auto';

  glCanvas.width = TW;
  glCanvas.height = TH;
  glCanvas.style.position = 'fixed';
  glCanvas.style.left = '-9999px';
  glCanvas.style.top = '0';
  glCanvas.style.width = `${TW}px`;
  glCanvas.style.height = `${TH}px`;

  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#070504;padding:12px;font-family:Georgia,serif;';
  const compCanvas = document.createElement('canvas');
  compCanvas.width = TW;
  compCanvas.height = TH;
  compCanvas.style.cssText =
    'max-height:82vh;max-width:92vw;aspect-ratio:9/16;border:1px solid #d5b470;box-shadow:0 12px 48px rgba(0,0,0,.9);background:#000;';

  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;';
  const btnStyle =
    'padding:10px 20px;font-family:Georgia,serif;font-size:14px;letter-spacing:.12em;color:#f5e4be;background:#261810;border:1px solid #d5b470;cursor:pointer;';
  const recBtn = document.createElement('button');
  recBtn.textContent = showcase ? 'ЗАПИСАТЬ И СКАЧАТЬ' : 'START & RECORD (AAA+ v2)';
  recBtn.style.cssText = btnStyle + 'background:#6e1414;border-color:#ff8f70;';
  const prevBtn = document.createElement('button');
  prevBtn.textContent = showcase ? 'ПРОСМОТР' : 'PREVIEW';
  prevBtn.style.cssText = btnStyle;
  const statusEl = document.createElement('span');
  statusEl.style.cssText = 'color:#d5b470;font:12px monospace;';
  statusEl.textContent = 'ГОТОВО · ' + displayName + ' · 1080×1920 · ' + DURATION.toFixed(1) + 's';
  const canRecord = typeof MediaRecorder !== 'undefined' && typeof compCanvas.captureStream === 'function';
  recBtn.disabled = !canRecord;
  if (!canRecord && showcase) recBtn.textContent = 'ЗАПИСЬ НЕДОСТУПНА';

  bar.append(recBtn, prevBtn, statusEl);
  wrap.append(compCanvas, bar);
  overlayRoot.appendChild(wrap);

  const ctx = compCanvas.getContext('2d')!;
  const audio = new TrailerAudio();

  const engine = new Engine(glCanvas, true, { preserveDrawingBuffer: true, stencil: false });
  engine.setHardwareScalingLevel(1);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.03, 0.02, 0.02, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;

  const hemi = new HemisphericLight('tHemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.88;
  const key = new DirectionalLight('tKey', new Vector3(-0.35, -1, 0.45), scene);
  key.intensity = 1.05;

  const floorMat = new StandardMaterial('tFloor', scene);
  const wallMat = new StandardMaterial('tWall', scene);
  const trimMat = new StandardMaterial('tTrim', scene);

  const camera = new FreeCamera('tCam', new Vector3(0, 5.5, -14), scene);
  camera.fov = 0.92;
  camera.minZ = 0.3;
  camera.maxZ = 140;

  const effects = new Effects(scene);
  const bossIdxById = (id: string) => Math.max(0, BOSS_ROSTER.findIndex((b) => b.id === id));

  // HERO RIG (new 96-sprite body atlas + 9-angle hooded mask + 4-frame depth walk!)
  const heroRig = new PuppetRig(scene, {
    name: 'tHero',
    bodyStyle: PLAYER_KNIGHT_STYLE,
    faceSheetPath: FACES.namelessMask,
    staticFace: true,
    bodyWidth: 3.3,
    bodyHeight: 3.3,
    headSize: 1.2,
    headOffsetY: 2.5,
    shadowRadius: 0.85,
    emissiveTint: new Color3(0.92, 0.92, 0.94),
    animProfile: SPRITE_PROFILES.hero,
  });

  // BOSS RIG (all 5 photo-atlas bosses + Gognitog 16-expression sheet!)
  const bossDef0 = BOSS_ROSTER[0];
  const bossRig = new PuppetRig(scene, {
    name: 'tBoss',
    bodyStyle: bossDef0.body,
    faceSheetPath: bossDef0.face,
    staticFace: bossDef0.staticFace,
    bodyWidth: 4.6,
    bodyHeight: 4.6,
    headSize: bossDef0.headSize,
    headOffsetY: bossDef0.headOffsetY,
    shadowRadius: 1.5,
    emissiveTint: new Color3(0.92, 0.9, 0.88),
    animProfile: SPRITE_PROFILES.bossDefault,
  });

  // Billboards for creatures & props
  const makeBillboard = (name: string, tex: Texture, w: number, h: number) => {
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

  const danteMesh = makeBillboard('tDante', new Texture(CREATURES.danteRagnarok, scene), 6.8, 6.8);
  const nyusyaMesh = makeBillboard('tNyusya', new Texture(CREATURES.nyusya, scene), 3.4, 3.3);
  const mascotMesh = makeBillboard('tMascot', new Texture(CREATURES.mascot1c, scene), 6.8, 7.0);
  const cupMesh = makeBillboard('tCup', drawStarbucksCup(scene), 3.2, 3.2);
  const brushMesh = makeBillboard('tBrush', drawMakeupBrush(scene), 3.2, 3.2);
  const orbPropMesh = makeBillboard('tOrbProp', drawPowderOrb(scene), 1.9, 1.9);

  // High-craft 3D parallax Kinetic Yarn Ball for Dasha scene
  const yarnRoot = new TransformNode('tYarnRoot', scene);
  const yarnCoreMat = new StandardMaterial('tYarnCoreM', scene);
  yarnCoreMat.emissiveColor = new Color3(0.85, 0.2, 0.48);
  yarnCoreMat.diffuseColor = new Color3(1.0, 0.45, 0.72);
  const yarnCore = MeshBuilder.CreateSphere('tYarnCore', { diameter: 4.4, segments: 20 }, scene);
  yarnCore.material = yarnCoreMat;
  yarnCore.parent = yarnRoot;
  const yarnRings: Mesh[] = [];
  const ringCols = [new Color3(1, 0.34, 0.62), new Color3(1, 0.82, 0.3), new Color3(0.3, 0.9, 0.72)];
  for (let i = 0; i < 3; i++) {
    const rm = new StandardMaterial('tYarnRM_' + i, scene);
    rm.emissiveColor = ringCols[i];
    const r = MeshBuilder.CreateTorus('tYarnR_' + i, { diameter: 4.7 + i * 0.28, thickness: 0.34, tessellation: 28 }, scene);
    r.rotation.set(0.5 * i, 0.8 * i, 0.4);
    r.material = rm;
    r.parent = yarnRoot;
    yarnRings.push(r);
  }
  yarnRoot.setEnabled(false);

  // Arcane sigil & emerald-gold heal lotus ground rings
  const sigilMat = effects.createAdditiveMaterial('tSigilM', effects.getArcaneSigilTexture(), new Color3(0.35, 0.85, 1.0), 0.92);
  const sigilPlane = MeshBuilder.CreatePlane('tSigil', { size: 7.4 }, scene);
  sigilPlane.rotation.x = Math.PI / 2;
  sigilPlane.position.y = 0.09;
  sigilPlane.material = sigilMat;
  sigilPlane.setEnabled(false);

  const healMat = effects.createAdditiveMaterial('tHealM', effects.getHealLotusTexture(), new Color3(0.42, 1.0, 0.68), 0.98);
  const healPlane = MeshBuilder.CreatePlane('tHeal', { size: 6.8 }, scene);
  healPlane.rotation.x = Math.PI / 2;
  healPlane.position.y = 0.14;
  healPlane.material = healMat;
  healPlane.setEnabled(false);

  // Animated 8-frame LoL plasma beam for Gognitog ascension
  const beamRoot = new TransformNode('tBeamRoot', scene);
  const beamTex = effects.getBeamSheetTexture().clone();
  beamTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  beamTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  stepUvFrame(beamTex, 0, 2, 4);
  const beamMat = effects.createAdditiveMaterial('tBeamM', beamTex, new Color3(1.0, 0.62, 0.22), 1.0);
  const beamH = MeshBuilder.CreatePlane('tBeamH', { width: 22, height: 2.9 }, scene);
  beamH.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  beamH.position.set(0, 3.2, -11);
  beamH.material = beamMat;
  beamH.parent = beamRoot;
  const beamV = MeshBuilder.CreatePlane('tBeamV', { width: 22, height: 2.9 }, scene);
  beamV.rotation.y = Math.PI / 2;
  beamV.position.set(0, 3.2, -11);
  beamV.material = beamMat;
  beamV.parent = beamRoot;
  const beamMuzzleMat = effects.createAdditiveMaterial('tBeamMuz', effects.getFlareTexture(), new Color3(1, 0.88, 0.48), 1.0);
  const beamMuzzle = MeshBuilder.CreatePlane('tBeamMuzP', { size: 5.5 }, scene);
  beamMuzzle.billboardMode = Mesh.BILLBOARDMODE_ALL;
  beamMuzzle.position.set(0, 3.2, -1.0);
  beamMuzzle.material = beamMuzzleMat;
  beamMuzzle.parent = beamRoot;
  beamRoot.setEnabled(false);

  // Animated 8-frame Divine 26 plasma orbs & spectral crescents for Troakar
  const orbTex = effects.getOrbSheetTexture().clone();
  orbTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  orbTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  stepUvFrame(orbTex, 0, 4, 2);
  const orbMat = effects.createAdditiveMaterial('tOrb26M', orbTex, new Color3(0.84, 0.56, 1.0), 0.98);
  const orbs26: Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const o = MeshBuilder.CreatePlane('tOrb26_' + i, { size: 1.2 }, scene);
    o.billboardMode = Mesh.BILLBOARDMODE_ALL;
    o.material = orbMat;
    o.setEnabled(false);
    orbs26.push(o);
  }
  const crescMat = effects.createAdditiveMaterial('tCrescM', effects.getCrescentTexture(), new Color3(0.82, 0.48, 1.0), 0.98);
  const crescPlane = MeshBuilder.CreatePlane('tCresc', { width: 3.4, height: 4.8 }, scene);
  crescPlane.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  crescPlane.material = crescMat;
  crescPlane.setEnabled(false);

  // Glowing machine-gun tracer planes for Anekim duel
  const tracerMat = effects.createAdditiveMaterial('tTracerM', effects.getBeamCoreTexture(), new Color3(1.0, 0.86, 0.35), 1.0);
  const tracers: Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const tr = MeshBuilder.CreatePlane('tTracer_' + i, { width: 3.0, height: 0.72 }, scene);
    tr.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    tr.material = tracerMat;
    tr.setEnabled(false);
    tracers.push(tr);
  }

  const guestExtras = new Map<string, { mesh: Mesh; texture: Texture }>();
  let guestSun: GelyaSun | null = null;
  const guestSprite = (id: string, tex: () => Texture, size: number, x: number, y: number, z: number, frame?: number) => {
    let extra = guestExtras.get(id);
    if (!extra) {
      const texture = tex();
      extra = { mesh: makeBillboard('guest_' + id, texture, size, size), texture };
      guestExtras.set(id, extra);
    }
    if (frame !== undefined) stepUvFrame(extra.texture, frame, 4, 4);
    extra.mesh.setEnabled(true);
    extra.mesh.position.set(x, y, z);
    return extra.mesh;
  };
  const guestTexture = (path: string) => new Texture(assetPath(path), scene);
  let currentScenery: Scenery | null = null;
  let activeStageKey = '';
  const hideExtras = () => {
    danteMesh.setEnabled(false);
    nyusyaMesh.setEnabled(false);
    mascotMesh.setEnabled(false);
    cupMesh.setEnabled(false);
    brushMesh.setEnabled(false);
    orbPropMesh.setEnabled(false);
    yarnRoot.setEnabled(false);
    sigilPlane.setEnabled(false);
    healPlane.setEnabled(false);
    beamRoot.setEnabled(false);
    crescPlane.setEnabled(false);
    for (const o of orbs26) o.setEnabled(false);
    for (const tr of tracers) tr.setEnabled(false);
    for (const extra of guestExtras.values()) extra.mesh.setEnabled(false);
    guestSun?.clear();
  };

  const loadStage = (keyName: string, levelIdx: number, bossIdx: number | null, flyingGog = false) => {
    if (activeStageKey === keyName) return;
    activeStageKey = keyName;
    const lvl = LEVELS[levelIdx];
    const col = Color3.FromHexString;
    scene.fogColor = col(lvl.fog);
    scene.clearColor = Color4.FromColor3(scene.fogColor);
    scene.fogDensity = lvl.density * 0.78;
    floorMat.diffuseColor = col(lvl.floor);
    wallMat.diffuseColor = col(lvl.wall);
    hemi.diffuse = col(lvl.sky);
    key.diffuse = col(lvl.sun);
    trimMat.diffuseColor = col(lvl.glow);
    trimMat.emissiveColor = col(lvl.glow).scale(0.38);

    currentScenery?.dispose();
    floorMat.diffuseTexture?.dispose();
    wallMat.diffuseTexture?.dispose();
    currentScenery = new Scenery(scene, lvl, 2027 + levelIdx * 97, 1, key, floorMat, wallMat, trimMat);
    hideExtras();

    if (bossIdx === null) {
      bossRig.setVisible(false);
      return;
    }
    const def = BOSS_ROSTER[bossIdx];
    bossRig.setVisible(true);
    bossRig.setFaceSheet(def.face, Boolean(def.staticFace));
    bossRig.setBodyStyle(def.body, def.scale, def.headSize, def.headOffsetY);
    bossRig.setGelyaRig(def.id === 'li' ? assetPath('assets/secret/li/body.webp') : def.id === 'gelya' ? assetPath('assets/secret/gel/rig.webp') : null, def.id === 'li');
    bossRig.setGreetingHeadTalk(false, 0);
    bossRig.setAnimProfile(def.id === 'gognitog' ? SPRITE_PROFILES.gognitog : SPRITE_PROFILES.bossDefault);
    bossRig.setFlyingHeadMode(flyingGog, flyingGog ? BODIES.bossHalo : undefined, flyingGog);
    bossRig.setPosition(0, 1.5, 0);
    bossRig.setExpression(def.id === 'gognitog' ? 'roar' : 'evilGrin');
    bossRig.animator.setState('rage');
  };

  if (showcase) {
    const shot = guestShots[0];
    loadStage('guest_' + shot.id, shot.level, shot.idx);
  } else loadStage('cold_open', 5, null);

  let playing = false;
  let recording = false;
  let manualStepping = false;
  let t = 0;
  let lastFrameMs = 0;
  let playStartMs = 0;
  let starting = false;
  let renderedIdle = false;
  let guestHeroGunner = false;
  let flashAlpha = 0;
  let flashColor = '#ffffff';
  let shakeMag = 0;
  const firedEvents = new Set<string>();
  let lastMontageIdx = -1;
  let recorder: MediaRecorder | null = null;
  let recordedChunks: Blob[] = [];

  const embers = Array.from({ length: 46 }, (_, i) => ({
    x: ((i * 197) % TW),
    y: ((i * 313) % TH),
    r: 2 + (i % 5),
    vy: 35 + (i % 7) * 18,
  }));

  const fireOnce = (id: string, fn: () => void) => {
    if (firedEvents.has(id)) return;
    firedEvents.add(id);
    fn();
  };

  const triggerCut = (col = '#ffffff', shake = 28) => {
    flashColor = col;
    flashAlpha = 0.84;
    shakeMag = shake;
  };

  const startPlayback = async (doRecord: boolean) => {
    if (playing || starting || (doRecord && !canRecord)) return;
    starting = true;
    recBtn.disabled = true;
    prevBtn.disabled = true;
    manualStepping = false;
    let audioStream: MediaStream | null = null;
    try { audioStream = await audio.unlock(); } catch { /* Preview remains usable without audio. */ }
    if (showcase) {
      const shot = guestShots[0];
      // Reset even a repeated single-resident preview, e.g. after Gognitog's flying head.
      activeStageKey = '';
      loadStage('guest_' + shot.id, shot.level, shot.idx);
      await Promise.race([scene.whenReadyAsync(), new Promise<void>((resolve) => window.setTimeout(resolve, 3000))]);
    }
    audio.startMusic();
    firedEvents.clear();
    lastMontageIdx = -1;
    t = 0;
    playing = true;
    recording = doRecord;
    lastFrameMs = performance.now();
    playStartMs = lastFrameMs;
    renderedIdle = false;
    recordedChunks = [];
    statusEl.textContent = (doRecord ? 'RECORDING' : 'PREVIEW') + '... 0.0 / ' + DURATION.toFixed(1) + 's';

    if (doRecord && canRecord) {
      try {
      const stream = compCanvas.captureStream(30);
      if (audioStream) {
        for (const tr of audioStream.getAudioTracks()) stream.addTrack(tr);
      }
      const candidates = showcase
        ? ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']
        : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: recorder?.mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        a.download = 'net-nala-' + clipName + '-2027-9x16.' + ext;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
        statusEl.textContent = 'SAVED ' + (blob.size / 1024 / 1024).toFixed(2) + ' MB · ' + a.download;
      };
      recorder.start(200);
      playStartMs = performance.now();
      } catch { recording = false; statusEl.textContent = 'Запись недоступна · просмотр'; }
    }
    starting = false;
  };

  recBtn.onclick = () => void startPlayback(true);
  prevBtn.onclick = () => void startPlayback(false);

  const drawTextShadow = (
    text: string,
    x: number,
    y: number,
    font: string,
    fill: string,
    stroke = '#000',
    lw = 10,
    maxWidth?: number,
  ) => {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (lw > 0) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = stroke;
      ctx.strokeText(text, x, y, maxWidth);
    }
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y, maxWidth);
  };

  const drawStamp = (text: string, y: number, angle = -0.12, color = '#ff2b2b') => {
    ctx.save();
    ctx.translate(TW / 2, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(20, 4, 4, 0.78)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 14;
    ctx.fillRect(-455, -88, 910, 176);
    ctx.strokeRect(-455, -88, 910, 176);
    ctx.lineWidth = 4;
    ctx.strokeRect(-435, -68, 870, 136);
    drawTextShadow(text, 0, 0, '900 54px Georgia, serif', color, '#000', 6, 840);
    ctx.restore();
  };

  const drawSpeedLines = (alpha: number, col = '#ffd98a') => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.translate(TW / 2, TH / 2);
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + t * 1.4;
      const r0 = 360 + ((i * 73) % 180);
      const r1 = 1080;
      ctx.lineWidth = 2 + (i % 4);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  };

  const montageStages = [
    { lvl: 0, boss: 'roma', label: '5 БОССОВ · 6 АРЕН', col: '#42b8ff' },
    { lvl: 1, boss: 'dasha', label: '96 ФОТО-ПОЗ И АНИМАЦИИ', col: '#ff5c8a' },
    { lvl: 2, boss: 'anekim', label: 'РУКОПАШКА И ПУЛЕМЁТ', col: '#46e09e' },
    { lvl: 3, boss: 'troakar', label: '3D ПРЯЖА И ФАМИЛЬЯРЫ', col: '#c98aff' },
    { lvl: 4, boss: 'gognitog', label: 'ПРЕРЫВАЙ ХИЛКИ БОССА', col: '#6eff9c' },
    { lvl: 5, boss: 'gognitog', label: 'ДОСТУП ЗАКРЫТ', col: '#ff3b2f' },
  ];

  const renderFrame = (dt: number) => {
    if (playing && !manualStepping) {
      t = showcase ? (performance.now() - playStartMs) / 1000 : t + dt;
      statusEl.textContent = `${recording ? 'RECORDING' : 'PREVIEW'}... ${Math.min(DURATION, t).toFixed(1)} / ${DURATION.toFixed(1)}s`;
      if (t >= DURATION) {
        t = DURATION;
        playing = false;
        audio.stopAll();
        if (recording && recorder && recorder.state !== 'inactive') recorder.stop();
        else statusEl.textContent = 'PREVIEW DONE · ' + DURATION.toFixed(1) + 's';
        recording = false;
        prevBtn.disabled = false;
        recBtn.disabled = !canRecord;
      }
    }

    flashAlpha = Math.max(0, flashAlpha - dt * 5.2);
    shakeMag = Math.max(0, shakeMag - dt * 88);
    currentScenery?.update(dt);
    effects.update(dt);

    let topBadge = '';
    let mainTitle = '';
    let subTitle = '';
    let quoteText = '';
    let calloutText = '';
    let calloutColor = '#ff3b2f';
    let stampText = '';
    let stampY = TH * 0.48;
    let invert = false;
    let blackScene = false;
    let chromaPx = 0;
    let glitchSlices = 0;
    let speedLineAlpha = 0;
    let cinemaBar = 96;

    // =========================================================================
    // ACT 0: COLD OPEN — HERO DEPTH-WALK & ANIME SWORD SLASH (0.0 – 1.8s)
    // =========================================================================
    if (showcase) {
      const actionEnd = guestShots.length * shotLength;
      if (t >= actionEnd) {
        hideExtras();
        blackScene = true;
        cinemaBar = 0;
        fireOnce('guest_end', () => { audio.sfxSubDrop(); });
      } else {
        const i = Math.min(guestShots.length - 1, Math.floor(t / shotLength));
        const guest = guestShots[i];
        const local = t - i * shotLength;
        const u = local / shotLength;
        const attackAt = secretMontage ? 1.9 : 2.9;
        const attackAge = local - attackAt;
        const attacking = attackAge >= 0;
        const phase = Math.max(0, Math.min(1, attackAge / (shotLength - attackAt)));
        const col = Color3.FromHexString(guest.accent);
        loadStage('guest_' + guest.id, guest.level, guest.idx);
        fireOnce('guest_' + guest.id + '_entry', () => {
          flashColor = guest.accent; flashAlpha = i ? .38 : .12; shakeMag = 8;
          if (i) audio.sfxWhoosh();
        });
        topBadge = (secretMontage ? 'СЕКРЕТНЫЕ ГОСТИ · ' : 'NET NALA · ') + guest.name + ' · ' + LEVELS[guest.level].name;
        quoteText = guest.quote; // keep the same line across the entire shot
        calloutText = attacking ? guest.attack : '';
        calloutColor = guest.accent;
        cinemaBar = 72;

        heroRig.setVisible(guest.id === 'hero' || attacking);
        const gunner = guest.id === 'hero' && attacking && phase > .47;
        if (guestHeroGunner !== gunner) {
          guestHeroGunner = gunner;
          heroRig.setBodyStyle(gunner ? PLAYER_GUNNER_STYLE : PLAYER_KNIGHT_STYLE);
        }
        const hx = guest.id === 'hero' ? Math.sin(u * 3) * .48 : -1.7 - Math.sin(phase * Math.PI) * .8;
        const hz = guest.id === 'hero' ? 1.0 - u * 2.2 : -3.2;
        heroRig.setPosition(hx, hz, 0);
        heroRig.setFacing(guest.id === 'hero' ? .15 : .45, guest.id === 'hero' ? -1 : 1);
        heroRig.setPose(guest.id === 'hero' ? (attacking ? (phase > .47 ? 'fire' : 'attack') : 'walk') : 'roll');
        heroRig.updateAnimation(dt, guest.id === 'hero' && !attacking ? .74 : .9, 0);

        if (guest.idx !== null) {
          const bx = guest.id === 'li' && attacking ? Math.sin(phase * Math.PI * 2) * 2.7 : Math.sin(local * .85) * .26;
          const bz = 2.2 - Math.min(1.2, local * .4) - (attacking ? Math.sin(phase * Math.PI) * .85 : 0);
          bossRig.setVisible(true);
          bossRig.setPosition(bx, bz, 0);
          bossRig.setFacing(guest.id === 'li' && attacking ? Math.cos(phase * Math.PI * 2) : .15, -1);
          bossRig.setGreetingHeadTalk(!attacking, local);
          bossRig.setExpression(attacking ? 'roar' : 'smirk');
          bossRig.setPose(attacking ? (['li','esya','anekim'].includes(guest.id) ? 'attack' : 'cast') : local < .95 ? 'walk' : local > attackAt - .4 ? 'windup' : 'idle');
          bossRig.atlas.strike(2);
          if (guest.id === 'gelya') bossRig.setGelyaFrame(attacking ? (phase < .5 ? 7 : 11) : local > attackAt - .4 ? 6 : null);
          if (guest.id === 'li') {
            bossRig.setLiBlue(attacking && phase > .55);
            bossRig.setGelyaFrame(attacking ? (phase < .55 ? 7 : 10) : null);
          }
          bossRig.updateAnimation(dt, attacking ? .8 : local < .95 ? .65 : 0, 0);
        }

        // Choreograph existing game art and effects without modifying combat AI.
        if (guest.id === 'gelya' && local > attackAt - .65) {
          guestSun ??= new GelyaSun(scene);
          fireOnce('gelya_sun_warn', () => guestSun!.warn(new Vector3(0, 0, -1.2), 2.4));
        }
        if (attacking) {
          fireOnce(guest.id + '_strike', () => {
            audio.sfxSlam();
            triggerCut(guest.accent, 15);
            effects.spawnGroundShockwave(0, -1.0, col, 10.1, .83, guest.id === 'roma' || guest.id === 'li');
            effects.spawnImpactFlare(0, 1.6, -1, col, 3.8, .45);
            effects.spawnBurst(new Vector3(0, 1.7, -1.0), new Color4(col.r,col.g,col.b,1), new Color4(1,.82,.4,.7), 24, 6, .35, .6);
            if (guest.id === 'gelya') guestSun?.fire(new Vector3(0, 0, -1.2));
            if (guest.id === 'gognitog') bossRig.setFlyingHeadMode(true, BODIES.bossHalo, true);
            if (guest.id === 'hero') effects.spawnSlash(new Vector3(0,0,-1), 0, 1, 4, col);
          });
          if (attackAge > .8) fireOnce(guest.id + '_second_strike', () => {
            audio.sfxWhoosh();
            effects.spawnSlash(new Vector3(0,0,-.8), 0, -1, 4.4, col);
            effects.spawnGroundShockwave(0, -1.6, col, 14, .75);
          });
          speedLineAlpha = .14 * Math.sin(phase * Math.PI);
          if (guest.id === 'roma') {
            danteMesh.setEnabled(true);
            danteMesh.position.set(1.8 - phase * 3.6, 2.65 + Math.sin(phase * Math.PI) * 3.5, -.8);
          } else if (guest.id === 'dasha') {
            yarnRoot.setEnabled(true);
            yarnRoot.position.set(Math.sin(phase * 2.8) * 2, 2.2, 1 - phase*5.2);
            yarnRoot.rotation.set(phase * 9, phase * 5, phase * 3);
            nyusyaMesh.setEnabled(true); nyusyaMesh.position.set(2.1, 1.7, 1.1);
          } else if (guest.id === 'troakar') {
            for (let k=0;k<orbs26.length;k++) {
              const orb=orbs26[k]; const a=k/orbs26.length*Math.PI*2+local*2.7;
              orb.setEnabled(true);
              orb.position.set(Math.cos(a)*(2.2+phase*2), 2.7+Math.sin(a*2)*.75, Math.sin(a)*2+1-phase*3.2);
            }
            stepUvFrame(orbTex, Math.floor(local*14), 4, 2);
            mascotMesh.setEnabled(true); mascotMesh.position.set(2.7,3.2,3.5);
          } else if (guest.id === 'anekim') {
            cupMesh.setEnabled(true); cupMesh.position.set(Math.sin(local*4)*2, 2.5, -phase*4);
            brushMesh.setEnabled(true); brushMesh.position.set(2, 2.3+Math.sin(local*6)*.5, .2);
          } else if (guest.id === 'gognitog') {
            beamRoot.setEnabled(true); beamRoot.rotation.y = Math.sin(phase*3)*.2;
            stepUvFrame(beamTex,Math.floor(local*18),2,4);
          } else if (guest.id === 'esya') {
            guestSprite('madp1g', () => guestTexture('assets/creatures/madp1g_idle.webp'),3.6,2.1,1.9+Math.sin(local*6)*.5,.9);
            ESYA_BAGS.forEach((bag,k) => {
              const angle=local*3+k*2.094;
              guestSprite('bag'+k,()=>loadEsyaSprite(scene,bag),1.85,Math.sin(angle)*(2+phase),2.1+Math.cos(angle)*.7,.3-phase*3.2);
            });
          } else if (guest.id === 'nastasya') {
            crescPlane.setEnabled(true); crescPlane.position.set(Math.sin(local*3)*1.25,2.0,-phase*7);
            sigilPlane.setEnabled(true); sigilPlane.position.set(0,.15,-phase*3);
            sigilMat.emissiveColor=col; sigilPlane.rotation.y=local*.8;
          } else if (guest.id === 'gelya') {
            for(let k=0;k<2;k++){
              const x=(k===0?-1:1)*(2.1-Math.sin(phase*Math.PI)*1.4);
              guestSprite('creeper'+k,()=>guestTexture('assets/secret/gel/creeper.webp'),1.8,x,.95+Math.abs(Math.sin(local*8+k))*.3,1-phase*4.2);
            }
          } else if (guest.id === 'li') {
            for(let k=0;k<2;k++){
              const sign=k===0?-1:1;
              const orc=guestSprite('orc'+k,()=>guestTexture('assets/secret/li/orcs.webp'),4.4,sign*(6-phase*12),2.2,-1.2+k*.8,k*8+2+Math.floor(local*12)%2);
              orc.scaling.x=-sign;
            }
          } else if (guest.id === 'hero') {
            for (let k=0;k<tracers.length;k++) {
              tracers[k].setEnabled(phase>.45);
              tracers[k].position.set(.25+k*.2,1.5,2-k*.9+(local*4%1));
            }
          }
        }
        camera.position.set(Math.sin(u*2.1-.6)*1.7,3.45+Math.sin(u*Math.PI)*.85,-10.7+u*1.35+(attacking ? -.85 : 0));
        camera.setTarget(new Vector3(0,2.6,.6));
        camera.rotation.z=attacking ? Math.sin(phase*Math.PI)*.045 : 0;
        camera.fov=.90;
      }
    } else if (t < 1.8) {
      loadStage('cold_open', 5, null);
      const u = t / 1.8;
      heroRig.setVisible(true);
      heroRig.setBodyStyle(PLAYER_KNIGHT_STYLE);
      heroRig.setPosition(0, 2.2 - u * 4.8, 0);
      heroRig.setFacing(0, -1); // Walks straight toward camera (4-frame front depth-walk!)
      if (t >= 1.15) {
        heroRig.setPose('attack');
        heroRig.atlas.strike(2);
        fireOnce('cold_slash', () => {
          audio.sfxWhoosh();
          audio.sfxSlam();
          triggerCut('#ffe49a', 34);
          effects.spawnSlash(new Vector3(0, 0, -1.2), 0.15, -1, 4.2, new Color3(1.0, 0.72, 0.25));
          effects.spawnImpactFlare(0, 1.4, -2.5, new Color3(1.0, 0.88, 0.45), 3.8, 0.32);
          effects.spawnBurst(new Vector3(0, 1.3, -2.2), new Color4(1, 0.9, 0.45, 1), new Color4(1, 0.3, 0.1, 0.9), 28, 9, 0.5, 0.45);
        });
        speedLineAlpha = 0.28;
        chromaPx = 8;
      } else {
        heroRig.setPose('walk');
      }
      heroRig.updateAnimation(dt, 1.0, 0);
      camera.position.set(Math.sin(u * 1.6) * 1.8, 3.0 - u * 0.5, -8.5 + u * 2.2);
      camera.setTarget(new Vector3(0, 2.0, -0.5));
      camera.rotation.z = (u - 0.5) * 0.08;
      camera.fov = 0.9;
      topBadge = 'GOGNITOG HOUSE · NET NALA 2027';
      quoteText = t >= 1.15 ? 'ПРОРВИТЕСЬ СИЛОЙ.' : 'ВАС В СПИСКЕ НЕТ.';

    // =========================================================================
    // ACT 1: HERO VS ROMA STANDOFF + TITLE SLAM (1.8 – 3.4s)
    // =========================================================================
    } else if (t < 3.4) {
      loadStage('standoff', 0, bossIdxById('roma'));
      fireOnce('standoff_cut', () => {
        audio.sfxSubDrop();
        triggerCut('#ffffff', 24);
      });
      const u = (t - 1.8) / 1.6;
      heroRig.setVisible(true);
      heroRig.setBodyStyle(PLAYER_KNIGHT_STYLE);
      heroRig.setPosition(-1.2, -5.0 + u * 2.4, 0);
      heroRig.setFacing(0.1, 1); // Rear 4-frame depth-walk into the fight!
      heroRig.setPose('walk');
      heroRig.updateAnimation(dt, 0.95, 0);

      bossRig.setPosition(0.4, 3.2, 0);
      bossRig.setFacing(0, -1);
      bossRig.setPose('cast');
      bossRig.setExpression('evilGrin');
      bossRig.updateAnimation(dt, 0.3, 0, true);

      sigilPlane.setEnabled(true);
      sigilPlane.position.set(0.4, 0.09, 3.2);
      sigilPlane.rotation.y = t * 1.8;
      sigilMat.emissiveColor = new Color3(0.28, 0.86, 1.0);

      camera.position.set(-2.4 + u * 1.6, 3.8 + u * 1.2, -10.4 + u * 2.2);
      camera.setTarget(new Vector3(0, 2.4, 1.8));
      camera.rotation.z = 0;
      camera.fov = 0.92;
      mainTitle = 'GOGNITOG';
      subTitle = 'THE LAST OLIVIER';

    // =========================================================================
    // ACT 2A: ROMA & DANTE RAGNAROK SEISMIC SLAM (3.4 – 4.7s)
    // =========================================================================
    } else if (t < 4.7) {
      loadStage('roma_act', 0, bossIdxById('roma'));
      fireOnce('roma_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#42b8ff', 30);
      });
      const u = (t - 3.4) / 1.3;
      heroRig.setVisible(true);
      heroRig.setPosition(-2.6 - u * 2.2, -3.2, 0);
      heroRig.setFacing(-1, 0);
      heroRig.setPose('dash');
      heroRig.updateAnimation(dt, 1.2, -8);

      bossRig.setPosition(0.6, 1.8, 0);
      bossRig.setFacing(-0.2, -1);
      bossRig.setPose('attack');
      bossRig.setExpression('roar');
      bossRig.updateAnimation(dt, 0.6, 0, true);

      danteMesh.setEnabled(true);
      const du = Math.min(1, u * 1.55);
      danteMesh.position.set(2.4 - du * 2.4, 5.2 * Math.sin(du * Math.PI) + 2.6, -0.4);
      if (u >= 0.58) {
        fireOnce('dante_slam', () => {
          audio.sfxSlam();
          triggerCut('#5cf2ff', 42);
          effects.spawnGroundShockwave(0, -0.4, new Color3(0.28, 0.94, 1.0), 10.5, 0.65, true);
          effects.spawnImpactFlare(0, 1.4, -0.4, new Color3(0.6, 1.0, 1.0), 5.2, 0.3);
        });
        calloutText = 'DANTE: RAGNAROK';
        calloutColor = '#4de2ff';
        speedLineAlpha = 0.25;
      }
      camera.position.set(Math.sin(u * 2.2) * 2.5, 3.6, -10.8 + u * 3.0);
      camera.setTarget(new Vector3(0, 2.7, 0));
      camera.rotation.z = -0.06;
      topBadge = 'РОМА · СОБСТВЕННИК ПОМЕЩЕНИЯ';
      quoteText = '«РАЗУЙТЕСЬ. ТАПОК НЕТ.»';

    // =========================================================================
    // ACT 2B: DASHA & 3D KINETIC YARN BALL CLASH (4.7 – 6.0s)
    // =========================================================================
    } else if (t < 6.0) {
      loadStage('dasha_act', 1, bossIdxById('dasha'));
      fireOnce('dasha_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#ff5c8a', 28);
      });
      const u = (t - 4.7) / 1.3;
      heroRig.setVisible(true);
      heroRig.setPosition(-2.2 + u * 1.4, -3.4, 0);
      heroRig.setFacing(1, 0.4);
      heroRig.setPose(u > 0.45 ? 'attack' : 'walk');
      heroRig.updateAnimation(dt, 1.0, 5);

      bossRig.setPosition(1.8, 2.2, 0);
      bossRig.setFacing(-0.3, -1);
      bossRig.setPose('cast');
      bossRig.setExpression('evilGrin');
      bossRig.updateAnimation(dt, 0.8, 4, true);

      yarnRoot.setEnabled(true);
      yarnRoot.position.set(-4.2 + u * 8.4, 2.45, -1.6);
      yarnRoot.rotation.set(t * 3.2, t * 2.4, -t * 3.8);
      yarnRings[0].rotation.y = t * 4.5;
      yarnRings[1].rotation.x = -t * 5.2;
      nyusyaMesh.setEnabled(true);
      nyusyaMesh.position.set(3.8 - u * 6.8, 1.8 + Math.abs(Math.sin(u * Math.PI * 3)) * 2.4, -2.8);

      if (u >= 0.48) {
        fireOnce('yarn_clash', () => {
          audio.sfxSlam();
          triggerCut('#ff82c4', 32);
          effects.spawnSlash(new Vector3(-1.0, 0, -2.6), 0.8, 0.5, 4.0, new Color3(1.0, 0.35, 0.68));
          effects.spawnImpactFlare(0.2, 2.0, -1.8, new Color3(1.0, 0.78, 0.32), 4.4, 0.3);
        });
        calloutText = 'КИНЕТИЧЕСКАЯ ПРЯЖА · НЮСЯ';
        calloutColor = '#ff7ab8';
      }
      camera.position.set(-4.8 + u * 9.6, 3.8, -9.8);
      camera.setTarget(new Vector3(0, 2.6, -0.4));
      camera.rotation.z = 0.05;
      topBadge = 'ДАША · ОТДЕЛ ТРИКОТАЖА';
      quoteText = '«СТОЙТЕ СМИРНО. СЕЙЧАС ПОДОШЬЁМ.»';

    // =========================================================================
    // ACT 3A: ANEKIM GUNPLAY TRACERS + RED STAMP SLAM (6.0 – 7.6s)
    // =========================================================================
    } else if (t < 7.6) {
      loadStage('anekim_act', 2, bossIdxById('anekim'));
      fireOnce('anekim_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#46e09e', 30);
      });
      const u = (t - 6.0) / 1.6;
      heroRig.setVisible(true);
      heroRig.setBodyStyle(PLAYER_GUNNER_STYLE);
      heroRig.setPosition(-2.6, -4.6, 0);
      heroRig.setFacing(0.5, 1);
      heroRig.setPose('fire');
      heroRig.updateAnimation(dt, 0.2, 0);

      bossRig.setPosition(0.6, 1.4, 0);
      bossRig.setFacing(-0.3, -1);
      bossRig.setPose('dash');
      bossRig.setExpression('smug');
      bossRig.updateAnimation(dt, 1.1, 6, true);

      // Glowing machine gun tracers flying into Anekim
      for (let i = 0; i < tracers.length; i++) {
        const tr = tracers[i];
        tr.setEnabled(true);
        const p = (u * 3.2 + i * 0.25) % 1;
        tr.position.set(-2.2 + p * 2.8, 1.5 + (i % 2) * 0.35, -3.8 + p * 5.2);
        tr.rotation.y = Math.atan2(2.8, 5.2) - Math.PI / 2;
      }

      cupMesh.setEnabled(true);
      cupMesh.position.set(-2.4 + u * 2.0, 3.6 + Math.sin(u * 10) * 0.3, -1.2);
      cupMesh.rotation.z = t * 1.6;
      brushMesh.setEnabled(true);
      brushMesh.position.set(2.9 - u * 1.6, 3.2, -1.4);
      brushMesh.rotation.z = -t * 1.4;
      orbPropMesh.setEnabled(true);
      orbPropMesh.position.set(Math.cos(t * 6) * 2.6, 2.3, -2.2);

      camera.position.set(Math.sin(u * 2.2) * 2.4, 3.5, -10.2 + u * 2.6);
      camera.setTarget(new Vector3(0, 2.7, 0));
      camera.rotation.z = 0.16; // Stylish Dutch angle
      topBadge = 'АНЕКИМ · SPECIAL GUEST';
      quoteText = '«МАГИЯ НЕ ПОДТВЕРЖДЕНА. ИДИТЕ НАХУЙ.»';

      if (t >= 6.95) {
        fireOnce('anekim_stamp', () => {
          audio.sfxSlam();
          triggerCut('#ff2b2b', 44);
        });
        stampText = 'ОТКАЗАНО: НЕТ АТТЕСТАЦИИ';
        stampY = TH * 0.44;
      }

    // =========================================================================
    // ACT 3B: TROAKAR DIVINE 26 ORBS + GIANT 1C SLAM (7.6 – 9.2s)
    // =========================================================================
    } else if (t < 9.2) {
      loadStage('troakar_act', 3, bossIdxById('troakar'));
      fireOnce('troakar_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#c98aff', 34);
      });
      const u = (t - 7.6) / 1.6;
      heroRig.setVisible(false);
      bossRig.setPosition(0, 1.0, 0);
      bossRig.setFacing(0, -1);
      bossRig.setPose('cast');
      bossRig.setExpression('roar');
      bossRig.updateAnimation(dt, 0.9, Math.sin(t * 11) * 4, true);

      // Animated 8-frame Divine 26 plasma orbs spiraling around Troakar!
      stepUvFrame(orbTex, Math.floor(t * 16), 4, 2);
      for (let i = 0; i < orbs26.length; i++) {
        const o = orbs26[i];
        o.setEnabled(true);
        const a = (i / orbs26.length) * Math.PI * 2 + t * 2.8;
        const rad = 3.2 + Math.sin(t * 4 + i) * 0.4;
        o.position.set(Math.cos(a) * rad, 2.2 + Math.sin(a * 2) * 0.7, 1.0 + Math.sin(a) * rad);
      }
      // Sweeping spectral crescent wave past camera
      crescPlane.setEnabled(true);
      crescPlane.position.set(0, 1.4, 0.5 - u * 9.5);
      crescPlane.scaling.set(1 + u * 0.5, 1 + u * 0.5, 1);

      mascotMesh.setEnabled(true);
      const mu = Math.min(1, u * 1.4);
      mascotMesh.position.set(2.8, 3.4 + Math.abs(Math.sin(mu * Math.PI)) * 2.6, 1.8);
      if (u >= 0.55) {
        fireOnce('1c_slam', () => {
          audio.sfxSlam();
          triggerCut('#ffe052', 40);
          effects.spawnGroundShockwave(2.2, 1.2, new Color3(1.0, 0.76, 0.2), 9.6, 0.65, true);
        });
        calloutText = '1С: ОШИБКА ПРОВЕДЕНИЯ ДОКУМЕНТА';
        calloutColor = '#ffe052';
      }
      const ang = u * 1.5;
      camera.position.set(Math.sin(ang) * 7.8, 3.5 + u * 1.4, -Math.cos(ang) * 8.6);
      camera.setTarget(new Vector3(0.4, 2.8, 1.0));
      camera.rotation.z = 0;
      chromaPx = 7;
      topBadge = 'TROAKAR · DIVINE 26';
      quoteText = '«БАЗА ДАННЫХ ПОВРЕЖДЕНА. ВАМ ПИЗДЕЦ.»';

    // =========================================================================
    // ACT 4: NEW GAMEPLAY HIGHLIGHT — INTERRUPTIBLE BOSS HEAL BREAK! (9.2 – 11.4s)
    // =========================================================================
    } else if (t < 11.4) {
      loadStage('heal_break', 4, bossIdxById('gognitog'), false);
      fireOnce('heal_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#52ff9b', 24);
      });
      const u = (t - 9.2) / 2.2;
      const broken = t >= 10.35;

      bossRig.setPosition(0, 1.2, 0);
      bossRig.setFacing(0, -1);
      bossRig.setPose(broken ? 'hurt' : 'cast');
      bossRig.setExpression(broken ? 'shocked' : 'smug');
      bossRig.updateAnimation(dt, 0.2, 0, true);

      healPlane.setEnabled(!broken);
      healPlane.position.set(0, 0.14, 1.2);
      healPlane.rotation.y = t * 2.2;
      const hpPulse = 0.94 + Math.sin(t * 16) * 0.1;
      healPlane.scaling.set(hpPulse, hpPulse, 1);

      heroRig.setVisible(true);
      heroRig.setBodyStyle(PLAYER_KNIGHT_STYLE);
      const dashP = Math.min(1, u * 1.85);
      heroRig.setPosition(-3.8 + dashP * 3.4, -4.4 + dashP * 4.2, 0);
      heroRig.setFacing(0.6, 1);
      heroRig.setPose(broken ? 'attack' : 'dash');
      heroRig.atlas.strike(2);
      heroRig.updateAnimation(dt, 1.2, 7);

      if (broken) {
        fireOnce('heal_shatter', () => {
          audio.sfxSlam();
          audio.sfxSubDrop();
          triggerCut('#fff1b0', 48);
          effects.spawnSlash(new Vector3(-0.4, 0, -0.4), 0.2, 1, 4.4, new Color3(1.0, 0.85, 0.35));
          effects.spawnImpactFlare(0, 2.2, 1.0, new Color3(1.0, 0.9, 0.35), 5.6, 0.36);
          effects.spawnGroundShockwave(0, 1.2, new Color3(1.0, 0.65, 0.2), 11.2, 0.66, true);
        });
        calloutText = 'ЛЕЧЕНИЕ ПРЕРВАНО! +ОГЛУШЕНИЕ';
        calloutColor = '#ffe066';
        speedLineAlpha = 0.34;
        chromaPx = 10;
      } else {
        calloutText = 'ПРЕРВИ ЛЕЧЕНИЕ! (БЕЙ!)';
        calloutColor = '#5effa2';
      }

      camera.position.set(-2.2 + u * 4.4, 3.6 - u * 0.6, -9.2 + u * 2.2);
      camera.setTarget(new Vector3(0, 2.5, 0.8));
      camera.rotation.z = broken ? -0.08 : 0.04;
      topBadge = 'ДВОРЕЦ ГОГНИТОГ · КОНТРИГРА';

    // =========================================================================
    // ACT 5: GOGNITOG ASCENSION — 16 EXPRESSIONS -> FLYING HEAD + 3-LAYER LASER (11.4 – 14.8s)
    // =========================================================================
    } else if (t < 14.8) {
      const ascended = t >= 12.1;
      loadStage(ascended ? 'gog_p2' : 'gog_p1', 5, bossIdxById('gognitog'), ascended);
      heroRig.setVisible(false);
      bossRig.setPosition(0, 0, 0);
      bossRig.setFacing(0, -1);

      if (!ascended) {
        const exprs = ['smug', 'evilGrin', 'fierce', 'roar'] as const;
        bossRig.setExpression(exprs[Math.min(3, Math.floor((t - 11.4) / 0.18))]);
        bossRig.setPose('cast');
        bossRig.updateAnimation(dt, 0.2, 0, true);
        camera.position.set(0, 3.8, -11.5 + (t - 11.4) * 2.0);
        camera.setTarget(new Vector3(0, 3.8, 0));
        camera.rotation.z = 0;
        quoteText = '«ОСТАВЬТЕ НАЛИЧНОСТЬ.»';
      } else {
        fireOnce('gog_ascend', () => {
          audio.sfxSubDrop();
          audio.sfxSlam();
          triggerCut('#ffd98a', 56);
          effects.spawnGroundShockwave(0, 0, new Color3(1.0, 0.65, 0.2), 14.0, 0.72, true);
          effects.spawnImpactFlare(0, 3.6, -1.2, new Color3(1.0, 0.88, 0.42), 6.2, 0.36);
        });
        const z = Math.pow((t - 12.1) / 2.7, 1.15);
        bossRig.setExpression('roar');
        bossRig.updateAnimation(dt, 0.5, 0, true);

        // 3-layer animated 8-frame plasma laser firing past camera!
        beamRoot.setEnabled(true);
        beamRoot.position.set(0, 0.4, 0);
        beamRoot.rotation.y = Math.sin((t - 12.1) * 2.4) * 0.26;
        stepUvFrame(beamTex, Math.floor(t * 24), 2, 4);
        const mp = 0.92 + Math.sin(t * 36) * 0.22;
        beamMuzzle.scaling.set(mp, mp, 1);
        beamMuzzle.rotation.z = t * 5;

        camera.position.set(Math.sin(t * 5) * 0.8, 3.9 + z * 0.4, -12.8 + z * 8.8);
        camera.setTarget(new Vector3(0, 3.7, 0));
        camera.rotation.z = Math.sin(t * 3) * 0.06;
        camera.fov = 0.98 - z * 0.18;
        chromaPx = 10 + z * 10;
        glitchSlices = 4;
        speedLineAlpha = 0.35;
        quoteText = '«ЕЁ ВСЁ РАВНО НЕТ.»';
      }
      topBadge = 'ГОГНИТОГ · АДМИНИСТРАЦИЯ';

    // =========================================================================
    // ACT 6: HYPER-KINETIC CLIMAX MONTAGE (14.8 – 17.6s, 0.23s beat cuts)
    // =========================================================================
    } else if (t < 17.6) {
      const idx = Math.floor((t - 14.8) / 0.23);
      const st = montageStages[idx % montageStages.length];
      if (idx !== lastMontageIdx) {
        lastMontageIdx = idx;
        loadStage(`m_${idx}`, st.lvl, bossIdxById(st.boss), st.boss === 'gognitog' && idx % 2 === 1);
        audio.sfxGlitch();
        triggerCut(idx % 2 === 0 ? st.col : '#ffffff', 36);
        effects.spawnImpactFlare(0, 2.6, -1.5, Color3.FromHexString(st.col), 4.6, 0.22);
      }
      heroRig.setVisible(idx % 2 === 0);
      heroRig.setPosition(-1.8, -2.5, 0);
      heroRig.setPose('attack');
      heroRig.updateAnimation(dt, 1.1, 6);
      bossRig.setPose(idx % 2 === 0 ? 'attack' : 'cast');
      bossRig.updateAnimation(dt, 1.2, 6, true);
      camera.position.set(Math.sin(idx * 2.1) * 3.2, 3.2 + (idx % 3) * 0.5, -8.4);
      camera.setTarget(new Vector3(0, 3.0, 0));
      camera.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.14;
      invert = idx % 4 === 2;
      chromaPx = 14;
      glitchSlices = 7;
      speedLineAlpha = 0.3;
      stampText = st.label;
      stampY = TH * 0.5;

    // =========================================================================
    // ACT 7: AAA+ ENDCARD & CTA (17.6 – 21.0s)
    // =========================================================================
    } else {
      blackScene = true;
      cinemaBar = 0;
      fireOnce('end_sub', () => audio.sfxSubDrop());
    }

    if (!blackScene) scene.render();

    // 2D COMPOSITE PASS (recorded straight into video!)
    const sx = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const sy = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.save();
    ctx.fillStyle = '#060404';
    ctx.fillRect(0, 0, TW, TH);

    if (!blackScene) {
      if (invert) ctx.filter = 'invert(1) contrast(1.35)';
      ctx.drawImage(glCanvas, sx, sy, TW, TH);
      ctx.filter = 'none';

      if (chromaPx > 0) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.24;
        ctx.drawImage(glCanvas, sx + chromaPx, sy, TW, TH);
        ctx.drawImage(glCanvas, sx - chromaPx, sy, TW, TH);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      for (let i = 0; i < glitchSlices; i++) {
        const gy = ((i * 271 + Math.floor(t * 1000)) % (TH - 80));
        const gh = 18 + (i % 4) * 16;
        const gx = ((i % 2 === 0 ? 1 : -1) * (28 + (i % 3) * 18));
        ctx.drawImage(glCanvas, 0, gy, TW, gh, gx, gy, TW, gh);
      }
      drawSpeedLines(speedLineAlpha);
    } else {
      // Golden rising embers on obsidian AAA+ endcard
      const gBg = ctx.createRadialGradient(TW / 2, TH * 0.42, 40, TW / 2, TH * 0.42, 680);
      gBg.addColorStop(0, 'rgba(213, 152, 64, 0.2)');
      gBg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = gBg;
      ctx.fillRect(0, 0, TW, TH);
      for (const e of embers) {
        const ey = (e.y - (t - (showcase ? guestShots.length * shotLength : 17.6)) * e.vy * 3 + TH * 4) % TH;
        const ex = e.x + Math.sin(t * 2 + e.r) * 18;
        ctx.fillStyle = 'rgba(255, 214, 128, 0.65)';
        ctx.beginPath();
        ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Vignette
    const vig = ctx.createRadialGradient(TW / 2, TH / 2, TH * 0.22, TW / 2, TH / 2, TH * 0.7);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, blackScene ? 'rgba(0,0,0,0.82)' : 'rgba(0,0,0,0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, TW, TH);

    // Cinema bars
    if (cinemaBar > 0) {
      ctx.fillStyle = '#050404';
      ctx.fillRect(0, 0, TW, cinemaBar);
      ctx.fillRect(0, TH - cinemaBar, TW, cinemaBar);
    }

    // Typography
    if (blackScene && showcase) {
      const title = secretMontage ? 'СЕКРЕТНЫЕ ГОСТИ' : guestShots[0].name;
      const accent = secretMontage ? '#e6c373' : guestShots[0].accent;
      drawTextShadow('GOGNITOG HOUSE · NET NALA', TW/2, TH*.25, 'bold 36px Georgia, serif', '#d5b470', '#000', 4, TW-90);
      drawTextShadow(title, TW/2, TH*.40, 'bold 108px Georgia, serif', '#fff5dc', '#000', 10, TW-90);
      drawTextShadow('2027', TW/2, TH*.51, 'bold 148px Georgia, serif', accent, '#000', 8);
      drawStamp('ТУРБОСЛАЙМ ОДОБРЯЕТ', TH*.68, -.09, '#e34b43');
      drawTextShadow('С НОВЫМ ГОДОМ!', TW/2, TH*.85, 'bold 40px Georgia, serif', '#f0d7a1', '#000', 5);
    } else if (blackScene) {
      const z = 1 + Math.min(0.06, (t - 17.6) * 0.018);
      ctx.save();
      ctx.translate(TW / 2, TH * 0.38);
      ctx.scale(z, z);
      drawTextShadow('GOGNITOG', 0, -44, 'bold 124px Georgia, serif', '#fff5dc', '#000', 8);
      drawTextShadow('THE LAST OLIVIER', 0, 52, 'bold 58px Georgia, serif', '#d5b470', '#000', 6);
      ctx.restore();

      ctx.fillStyle = 'rgba(110, 20, 20, 0.92)';
      ctx.strokeStyle = '#e6c373';
      ctx.lineWidth = 4;
      ctx.fillRect(76, TH * 0.54 - 84, TW - 152, 168);
      ctx.strokeRect(76, TH * 0.54 - 84, TW - 152, 168);
      drawTextShadow('ВЫБЕЙ ИМЕННОЙ ПРОПУСК', TW / 2, TH * 0.54 - 28, '900 42px system-ui, sans-serif', '#fff6df', '#000', 0);
      drawTextShadow('NET NALA 2027 · ПК И ТЕЛЕФОН', TW / 2, TH * 0.54 + 32, '900 32px system-ui, sans-serif', '#ffd98a', '#000', 0);

      drawTextShadow('31.12.2026 · ИГРАТЬ В БРАУЗЕРЕ', TW / 2, TH * 0.84, 'bold 34px monospace', '#d5b470', '#000', 0);
      drawTextShadow('ПРИХОДИТЕ, ВСЕХ ЖДЁМ!! (НАДО СОГЛАСОВАТЬ)', TW / 2, TH * 0.89, 'italic 24px Georgia, serif', '#b89f74', '#000', 0);
    } else {
      if (topBadge) {
        ctx.fillStyle = 'rgba(8, 6, 6, 0.8)';
        ctx.fillRect(0, cinemaBar, TW, 78);
        ctx.fillStyle = '#d5b470';
        ctx.fillRect(0, cinemaBar + 78, TW, 3);
        drawTextShadow(topBadge, TW / 2, cinemaBar + 39, '900 34px system-ui, sans-serif', '#f5e4be', '#000', 6, TW - 56);
      }
      if (mainTitle) {
        drawTextShadow(mainTitle, TW / 2, TH * 0.44, 'bold 124px Georgia, serif', '#fff5dc', '#000', 14);
        if (subTitle) drawTextShadow(subTitle, TW / 2, TH * 0.51, 'bold 54px Georgia, serif', '#d5b470', '#000', 10);
      }
      if (calloutText) {
        drawTextShadow(calloutText, TW / 2, cinemaBar + 132, '900 42px Georgia, serif', calloutColor, '#000', 10, TW - 80);
      }
      if (quoteText && showcase) {
        ctx.font = 'bold 46px Georgia, serif';
        const words = quoteText.split(/\s+/);
        const lines: string[] = [];
        let line = '';
        for (const word of words) {
          const next = line ? line + ' ' + word : word;
          if (line && ctx.measureText(next).width > TW-130) { lines.push(line); line = word; }
          else line = next;
        }
        if (line) lines.push(line);
        const lineH = 58;
        const top = TH - cinemaBar - 62 - lines.length * lineH;
        ctx.fillStyle = 'rgba(8, 6, 6, 0.86)';
        ctx.fillRect(0, top, TW, lines.length*lineH+40);
        lines.forEach((txt, i) => drawTextShadow(txt, TW/2, top+20+lineH*(i+.5), 'bold 46px Georgia, serif', '#fff5dc', '#000', 7, TW-108));
      } else if (quoteText) {
        const qy = t >= 11.4 && t < 14.8 ? TH * 0.52 : TH - cinemaBar - 118;
        ctx.fillStyle = 'rgba(8, 6, 6, 0.78)';
        ctx.fillRect(0, qy - 60, TW, 120);
        drawTextShadow(quoteText, TW / 2, qy, '900 42px Georgia, serif', '#fff5dc', '#000', 12, TW - 90);
      }
      if (stampText) drawStamp(stampText, stampY);
    }

    if (flashAlpha > 0.01) {
      ctx.fillStyle = flashColor;
      ctx.globalAlpha = Math.min(1, flashAlpha);
      ctx.fillRect(0, 0, TW, TH);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  };

  (window as unknown as Record<string, unknown>).__trailer = {
    preview: () => void startPlayback(false),
    startRecord: () => void startPlayback(true),
    stepTo: (sec: number, stepDt = 0.05) => {
      manualStepping = true;
      playing = false;
      t = Math.max(0, Math.min(DURATION, sec));
      renderFrame(stepDt);
      return t;
    },
    resetEvents: () => {
      firedEvents.clear();
      lastMontageIdx = -1;
      flashAlpha = 0;
      shakeMag = 0;
    },
    getTime: () => t,
    getDuration: () => DURATION,
    getStatus: () => statusEl.textContent,
  };

  lastFrameMs = performance.now();
  const loop = () => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
    lastFrameMs = now;
    if (!manualStepping && (!showcase || playing || !renderedIdle)) {
      renderFrame(dt);
      if (showcase && !playing && scene.isReady()) renderedIdle = true;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
