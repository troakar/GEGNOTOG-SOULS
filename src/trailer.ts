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
import { assetPath, BODIES, CREATURES } from './config/assets';
import { BOSS_ROSTER } from './config/bosses';
import { LEVELS } from './config/levels';
import { drawMakeupBrush, drawPowderOrb, drawStarbucksCup } from './game/AnekimArt';
import { Effects } from './game/Effects';
import { PuppetRig } from './game/PuppetRig';
import { Scenery } from './game/Scenery';
import { SPRITE_PROFILES } from './game/SpriteAnimator';

const TW = 1080;
const TH = 1920;
const DURATION = 19.5;

interface TrailerStage {
  name: string;
  levelIdx: number;
  bossIdx: number;
  scenery?: Scenery;
}

class TrailerAudio {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  private master: GainNode | null = null;
  private riotBuffer: AudioBuffer | null = null;
  private activeNodes: AudioNode[] = [];
  private sourceNode: AudioBufferSourceNode | null = null;
  private loadedRiot = false;
  private beatIntervalId: number | null = null;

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
    if (!this.loadedRiot) {
      this.loadedRiot = true;
      try {
        const res = await fetch(assetPath('audio/riot.mp3'));
        if (res.ok) {
          const arr = await res.arrayBuffer();
          this.riotBuffer = await this.ctx.decodeAudioData(arr);
        }
      } catch {
        this.riotBuffer = null;
      }
    }
    return this.dest?.stream ?? null;
  }

  stopAll(): void {
    if (this.beatIntervalId !== null) {
      window.clearInterval(this.beatIntervalId);
      this.beatIntervalId = null;
    }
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
    if (!this.ctx || !this.master) return;
    this.stopAll();
    if (this.riotBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.riotBuffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0.65;
      src.connect(g).connect(this.master);
      src.start();
      this.sourceNode = src;
      this.activeNodes.push(g);
      return;
    }
    // Fallback aggressive ~140 BPM WebAudio riot beat
    const stepMs = (60 / 140 / 2) * 1000; // 8th notes
    let step = 0;
    const playStep = () => {
      if (!this.ctx || !this.master) return;
      const t = this.ctx.currentTime;
      const barStep = step % 16;
      const elapsed = step * (stepMs / 1000);
      if (elapsed > 15.85) return; // cut to black at CTA

      // Distorted four-on-the-floor kick after intro (or quiet pulse in intro)
      if (barStep % 2 === 0 && (elapsed >= 4.1 || barStep % 4 === 0)) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = elapsed >= 4.1 ? 'sawtooth' : 'sine';
        kick.frequency.setValueAtTime(elapsed >= 4.1 ? 140 : 95, t);
        kick.frequency.exponentialRampToValueAtTime(34, t + 0.14);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = elapsed >= 4.1 ? 380 : 180;
        kg.gain.setValueAtTime(elapsed >= 4.1 ? 0.5 : 0.18, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        kick.connect(lp).connect(kg).connect(this.master);
        kick.start(t);
        kick.stop(t + 0.18);
      }
      // Aggressive hi-hat & snare after drop
      if (elapsed >= 4.2) {
        if (barStep === 4 || barStep === 12) this.noiseHit(0.11, 0.24, 1800, 'bandpass');
        else this.noiseHit(0.035, 0.09, 6500, 'highpass');
      }
      // Grinding bassline + riot siren stab
      if (elapsed >= 4.2 && elapsed < 15.8) {
        const notes = [55, 55, 65.4, 55, 73.4, 55, 61.7, 49];
        const f = notes[barStep % notes.length] * (elapsed >= 13.5 ? 1.5 : 1);
        const bass = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(f, t);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 520;
        bg.gain.setValueAtTime(0.14, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        bass.connect(lp).connect(bg).connect(this.master);
        bass.start(t);
        bass.stop(t + 0.19);
      }
      if (elapsed >= 11.0 && elapsed < 13.5 && barStep % 8 === 0) {
        const sir = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        sir.type = 'sawtooth';
        sir.frequency.setValueAtTime(620, t);
        sir.frequency.linearRampToValueAtTime(980, t + 0.35);
        sg.gain.setValueAtTime(0.06, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        sir.connect(sg).connect(this.master);
        sir.start(t);
        sir.stop(t + 0.4);
      }
      step += 1;
    };
    playStep();
    this.beatIntervalId = window.setInterval(playStep, stepMs);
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

  sfxRiser(): void {
    this.noiseHit(2.35, 0.22, 180, 'bandpass', 3200);
  }

  sfxWhoosh(): void {
    this.noiseHit(0.32, 0.26, 1600, 'bandpass', 260);
  }

  sfxSubDrop(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62, t);
    osc.frequency.exponentialRampToValueAtTime(22, t + 1.15);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.75, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 1.3);
  }

  sfxStampSlam(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.24);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 440;
    g.gain.setValueAtTime(0.58, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(lp).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);
    this.noiseHit(0.14, 0.34, 900, 'lowpass', 180);
  }

  sfxGlitch(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(280 + Math.random() * 1400, t);
    osc.frequency.setValueAtTime(180 + Math.random() * 900, t + 0.04);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  sfxGlassHit(): void {
    this.noiseHit(0.55, 0.38, 4200, 'highpass', 900);
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    for (const f of [1320, 1760, 2240]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.35);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.4);
    }
  }
}

export function startTrailerMode(
  glCanvas: HTMLCanvasElement,
  hudRoot: HTMLElement,
  controlsRoot: HTMLElement,
  overlayRoot: HTMLElement,
): void {
  // Hide regular game UI completely
  hudRoot.style.display = 'none';
  controlsRoot.style.display = 'none';
  overlayRoot.innerHTML = '';
  overlayRoot.style.pointerEvents = 'auto';

  // Size WebGL canvas offscreen to crisp 1080x1920
  glCanvas.width = TW;
  glCanvas.height = TH;
  glCanvas.style.position = 'fixed';
  glCanvas.style.left = '-9999px';
  glCanvas.style.top = '0';
  glCanvas.style.width = `${TW}px`;
  glCanvas.style.height = `${TH}px`;

  // Visible 2D composite canvas (1080x1920 internal, scaled cleanly to viewport)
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
  recBtn.textContent = 'START & RECORD';
  recBtn.style.cssText = btnStyle + 'background:#6e1414;border-color:#ff8f70;';
  const prevBtn = document.createElement('button');
  prevBtn.textContent = 'PREVIEW (без записи)';
  prevBtn.style.cssText = btnStyle;
  const statusEl = document.createElement('span');
  statusEl.style.cssText = 'color:#d5b470;font:12px monospace;';
  statusEl.textContent = 'READY · 1080×1920 (9:16) · 19s';

  bar.append(recBtn, prevBtn, statusEl);
  wrap.append(compCanvas, bar);
  overlayRoot.appendChild(wrap);

  const ctx = compCanvas.getContext('2d')!;
  const audio = new TrailerAudio();

  // Build lightweight Babylon scene reusing existing assets
  const engine = new Engine(glCanvas, true, { preserveDrawingBuffer: true, stencil: false });
  engine.setHardwareScalingLevel(1);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.03, 0.02, 0.02, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;

  const hemi = new HemisphericLight('tHemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.85;
  const key = new DirectionalLight('tKey', new Vector3(-0.4, -1, 0.4), scene);
  key.intensity = 1.0;

  const floorMat = new StandardMaterial('tFloor', scene);
  const wallMat = new StandardMaterial('tWall', scene);
  const trimMat = new StandardMaterial('tTrim', scene);

  const camera = new FreeCamera('tCam', new Vector3(0, 6, -16), scene);
  camera.fov = 0.95;
  camera.minZ = 0.3;
  camera.maxZ = 140;

  const effects = new Effects(scene);
  const bossIdxById = (id: string) => Math.max(0, BOSS_ROSTER.findIndex((b) => b.id === id));
  const stages: TrailerStage[] = [
    { name: 'roma', levelIdx: 0, bossIdx: bossIdxById('roma') },
    { name: 'dasha', levelIdx: 1, bossIdx: bossIdxById('dasha') },
    { name: 'anekim', levelIdx: 2, bossIdx: bossIdxById('anekim') },
    { name: 'troakar', levelIdx: 3, bossIdx: bossIdxById('troakar') },
    { name: 'gognitog', levelIdx: 5, bossIdx: bossIdxById('gognitog') },
  ];

  // Shared hero/boss rig reused across cuts
  const bossDef0 = BOSS_ROSTER[0];
  const rig = new PuppetRig(scene, {
    name: 'tBoss',
    bodyStyle: bossDef0.body,
    faceSheetPath: bossDef0.face,
    staticFace: bossDef0.staticFace,
    bodyWidth: 4.6,
    bodyHeight: 4.6,
    headSize: bossDef0.headSize,
    headOffsetY: bossDef0.headOffsetY,
    shadowRadius: 1.5,
    emissiveTint: new Color3(0.9, 0.88, 0.86),
    animProfile: SPRITE_PROFILES.bossDefault,
  });

  // Safe cached extra planes for creatures & Anekim props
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

  const danteMesh = makeBillboard('tDante', new Texture(CREATURES.danteRagnarok, scene), 6.2, 6.2);
  const nyusyaMesh = makeBillboard('tNyusya', new Texture(CREATURES.nyusya, scene), 3.4, 3.3);
  const mascotMesh = makeBillboard('tMascot', new Texture(CREATURES.mascot1c, scene), 6.4, 6.6);
  const cupMesh = makeBillboard('tCup', drawStarbucksCup(scene), 3.4, 3.4);
  const brushMesh = makeBillboard('tBrush', drawMakeupBrush(scene), 3.4, 3.4);
  const orbMesh = makeBillboard('tOrb', drawPowderOrb(scene), 2.1, 2.1);

  // Quick 3D yarn sphere for Dasha shot
  const yarnMat = new StandardMaterial('tYarnM', scene);
  yarnMat.emissiveColor = new Color3(1, 0.34, 0.64);
  yarnMat.diffuseColor = new Color3(1, 0.72, 0.3);
  const yarnMesh = MeshBuilder.CreateTorus('tYarn', { diameter: 4.8, thickness: 1.1, tessellation: 28 }, scene);
  yarnMesh.material = yarnMat;
  yarnMesh.setEnabled(false);

  let currentScenery: Scenery | null = null;
  let activeStageKey = '';
  const loadStage = (keyName: string, levelIdx: number, bossIdx: number | null) => {
    if (activeStageKey === keyName) return;
    activeStageKey = keyName;
    const lvl = LEVELS[levelIdx];
    const col = Color3.FromHexString;
    scene.fogColor = col(lvl.fog);
    scene.clearColor = Color4.FromColor3(scene.fogColor);
    scene.fogDensity = lvl.density * 0.85;
    floorMat.diffuseColor = col(lvl.floor);
    wallMat.diffuseColor = col(lvl.wall);
    hemi.diffuse = col(lvl.sky);
    key.diffuse = col(lvl.sun);
    trimMat.diffuseColor = col(lvl.glow);
    trimMat.emissiveColor = col(lvl.glow).scale(0.32);

    currentScenery?.dispose();
    floorMat.diffuseTexture?.dispose();
    wallMat.diffuseTexture?.dispose();
    currentScenery = new Scenery(scene, lvl, 1337 + levelIdx * 77, 1, key, floorMat, wallMat, trimMat);

    danteMesh.setEnabled(false);
    nyusyaMesh.setEnabled(false);
    mascotMesh.setEnabled(false);
    cupMesh.setEnabled(false);
    brushMesh.setEnabled(false);
    orbMesh.setEnabled(false);
    yarnMesh.setEnabled(false);

    if (bossIdx === null) {
      rig.setVisible(false);
      return;
    }
    const def = BOSS_ROSTER[bossIdx];
    rig.setVisible(true);
    rig.setFaceSheet(def.face, Boolean(def.staticFace));
    rig.setBodyStyle(def.body, def.scale, def.headSize, def.headOffsetY);
    rig.setAnimProfile(def.id === 'gognitog' ? SPRITE_PROFILES.gognitog : SPRITE_PROFILES.bossDefault);
    rig.setFlyingHeadMode(def.id === 'gognitog', def.id === 'gognitog' ? BODIES.bossHalo : undefined, false);
    rig.setPosition(0, 0, 0);
    rig.setExpression(def.id === 'gognitog' ? 'roar' : 'evilGrin');
    rig.animator.setState('rage');
  };

  // Start preloaded on NET NALA
  loadStage('atrium', 5, null);

  let playing = false;
  let recording = false;
  let t = 0;
  let lastFrameMs = 0;
  let flashAlpha = 0;
  let flashColor = '#ffffff';
  let shakeMag = 0;
  let firedEvents = new Set<string>();
  let lastStaccatoIdx = -1;
  let recorder: MediaRecorder | null = null;
  let recordedChunks: Blob[] = [];

  const fireOnce = (id: string, fn: () => void) => {
    if (firedEvents.has(id)) return;
    firedEvents.add(id);
    fn();
  };

  const triggerCut = (col = '#ffffff', shake = 28) => {
    flashColor = col;
    flashAlpha = 0.85;
    shakeMag = shake;
  };

  const startPlayback = async (doRecord: boolean) => {
    const audioStream = await audio.unlock();
    audio.startMusic();
    firedEvents.clear();
    lastStaccatoIdx = -1;
    t = 0;
    playing = true;
    recording = doRecord;
    lastFrameMs = performance.now();
    recordedChunks = [];
    statusEl.textContent = doRecord ? 'RECORDING... 0.0 / 19.0s' : 'PREVIEW... 0.0 / 19.0s';

    if (doRecord && typeof MediaRecorder !== 'undefined') {
      const stream = compCanvas.captureStream(30);
      if (audioStream) {
        for (const tr of audioStream.getAudioTracks()) stream.addTrack(tr);
      }
      const candidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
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
        a.download = 'gognitog-trailer-9x16.webm';
        a.click();
        statusEl.textContent = `SAVED ${(blob.size / 1024 / 1024).toFixed(2)} MB · gognitog-trailer-9x16.webm`;
      };
      recorder.start(200);
    }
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

  const drawStamp = (text: string, y: number, angle = -0.14, color = '#ff2b2b') => {
    ctx.save();
    ctx.translate(TW / 2, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(24, 4, 4, 0.72)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 14;
    ctx.fillRect(-430, -96, 860, 192);
    ctx.strokeRect(-430, -96, 860, 192);
    ctx.lineWidth = 4;
    ctx.strokeRect(-410, -76, 820, 152);
    drawTextShadow(text, 0, 0, '900 62px Georgia, serif', color, '#000', 6);
    ctx.restore();
  };

  const drawVignetteAndGrain = (strength = 0.55) => {
    const g = ctx.createRadialGradient(TW / 2, TH / 2, TH * 0.2, TW / 2, TH / 2, TH * 0.68);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, TW, TH);

    // Subtle film grain specks
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 65; i++) {
      ctx.fillRect(Math.random() * TW, Math.random() * TH, 4, 4);
    }
  };

  const renderFrame = (dt: number) => {
    if (playing) {
      t += dt;
      statusEl.textContent = `${recording ? 'RECORDING' : 'PREVIEW'}... ${Math.min(DURATION, t).toFixed(1)} / ${DURATION.toFixed(1)}s`;
      if (t >= DURATION) {
        t = DURATION;
        playing = false;
        audio.stopAll();
        if (recording && recorder && recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          statusEl.textContent = 'PREVIEW DONE · 19.0s';
        }
        recording = false;
      }
    }

    flashAlpha = Math.max(0, flashAlpha - dt * 5.2);
    shakeMag = Math.max(0, shakeMag - dt * 90);
    currentScenery?.update(dt);
    effects.update(dt);

    // Update 3D scene & camera per storyboard timeline
    let topHeader = '';
    let quoteText = '';
    let calloutText = '';
    let calloutColor = '#ff3b2f';
    let invert = false;
    let blackScene = false;
    let chromaPx = 0;
    let glitchSlices = 0;
    let stampText = '';
    let stampY = TH * 0.5;

    if (t < 2.5) {
      blackScene = true;
      fireOnce('riser', () => audio.sfxRiser());
    } else if (t < 4.2) {
      loadStage('atrium', 5, null);
      fireOnce('atrium_w', () => {
        audio.sfxWhoosh();
        triggerCut('#ffd98a', 18);
      });
      const u = (t - 2.5) / 1.7;
      camera.position.set(Math.sin(u * 1.4) * 3.5, 2.2 + u * 10.5, -15.5 + u * 6.5);
      camera.setTarget(new Vector3(0, 4.2 + u * 2.5, 11));
      camera.rotation.z = (u - 0.5) * 0.2;
      camera.fov = 1.05 - u * 0.14;
      if (t >= 3.9) {
        fireOnce('pre_drop_flash', () => triggerCut('#ffffff', 28));
        quoteText = 'ПРОРВИТЕСЬ СИЛОЙ.';
      } else {
        quoteText = 'ВАС В СПИСКЕ НЕТ.';
      }
    } else if (t < 5.8) {
      loadStage('roma', 0, bossIdxById('roma'));
      fireOnce('roma_cut', () => {
        audio.sfxSubDrop();
        audio.sfxWhoosh();
        triggerCut('#ffffff', 42);
      });
      const u = (t - 4.2) / 1.6;
      camera.position.set(Math.sin(u * 2.4) * 2.4, 3.3, -11.8 + u * 4.8);
      camera.setTarget(new Vector3(0, 3.4, 0));
      camera.rotation.z = 0;
      camera.fov = 0.92;
      if (t >= 5.2) {
        danteMesh.setEnabled(true);
        const du = Math.min(1, (t - 5.2) / 0.5);
        danteMesh.position.set(5.2 - du * 3.1, 2.8 + Math.sin(du * Math.PI) * 2.2, -0.8);
      }
      if (t >= 5.3) {
        fireOnce('dante_pop', () => triggerCut('#ff3b2f', 36));
        calloutText = 'DANTE: RAGNAROK';
        calloutColor = '#ff3b2f';
      }
      rig.updateAnimation(dt, 0.8, Math.sin(t * 9) * 4, true);
      topHeader = 'РОМА · СОБСТВЕННИК ПОМЕЩЕНИЯ';
      quoteText = '«РАЗУЙТЕСЬ. ТАПОК НЕТ.»';
    } else if (t < 7.4) {
      loadStage('dasha', 1, bossIdxById('dasha'));
      fireOnce('dasha_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#ff5fa2', 30);
      });
      const u = (t - 5.8) / 1.6;
      camera.position.set(-5.8 + u * 11.6, 3.4, -9.8);
      camera.setTarget(new Vector3(0, 3.1, 0));
      camera.rotation.z = 0;
      camera.fov = 0.9;
      yarnMesh.setEnabled(true);
      yarnMesh.position.set(-3.2 + u * 6.4, 2.4, -2.5);
      yarnMesh.rotation.set(t * 3.5, t * 4.2, t * 2.8);
      nyusyaMesh.setEnabled(true);
      nyusyaMesh.position.set(3.2 - u * 5.2, 1.6 + Math.abs(Math.sin(u * Math.PI * 4)) * 2.2, -1.6);
      rig.updateAnimation(dt, 0.9, 5, true);
      topHeader = 'ДАША · ОТДЕЛ ТРИКОТАЖА';
      quoteText = '«СТОЙТЕ СМИРНО. СЕЙЧАС ПОДОШЬЁМ.»';
      if (t >= 6.6) {
        fireOnce('nyusya_flash', () => triggerCut('#ff82c4', 24));
        calloutText = 'НЮСЯ · НЕ ГЛАДИТЬ';
        calloutColor = '#ff82c4';
      }
    } else if (t < 9.2) {
      loadStage('anekim', 2, bossIdxById('anekim'));
      fireOnce('anekim_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#46e09e', 30);
      });
      const u = (t - 7.4) / 1.8;
      camera.position.set(Math.sin(u * 2) * 2.6, 3.2, -10.5 + u * 3.2);
      camera.setTarget(new Vector3(0, 3.3, 0));
      camera.rotation.z = 0.22; // Dutch angle
      camera.fov = 0.92;
      cupMesh.setEnabled(true);
      cupMesh.position.set(-2.9 + u * 2.2, 3.4 + Math.sin(u * 9) * 0.4, -2.6);
      cupMesh.rotation.z = t * 1.4;
      brushMesh.setEnabled(true);
      brushMesh.position.set(2.9 - u * 1.8, 3.1, -2.4);
      brushMesh.rotation.z = -t * 1.2;
      orbMesh.setEnabled(true);
      orbMesh.position.set(Math.cos(t * 5) * 2.6, 2.2, -3.2);
      rig.updateAnimation(dt, 0.9, 4, true);
      topHeader = 'АНЕКИМ · SPECIAL GUEST';
      quoteText = '«МАГИЯ НЕ ПОДТВЕРЖДЕНА. ИДИТЕ НАХУЙ.»';
      if (t >= 8.5) {
        fireOnce('stamp_slam', () => {
          audio.sfxStampSlam();
          triggerCut('#ff2b2b', 46);
        });
        stampText = 'ОТКАЗАНО: НЕТ АТТЕСТАЦИИ';
        stampY = TH * 0.46;
      }
    } else if (t < 11.0) {
      loadStage('troakar', 3, bossIdxById('troakar'));
      fireOnce('troakar_cut', () => {
        audio.sfxWhoosh();
        triggerCut('#c98aff', 34);
      });
      const u = (t - 9.2) / 1.8;
      const a = u * 1.8;
      camera.position.set(Math.sin(a) * (6.2 + u * 4), 3.1 + u * 1.5, -Math.cos(a) * (6.8 + u * 4));
      camera.setTarget(new Vector3(0, 3.2, 0));
      camera.rotation.z = 0;
      camera.fov = 0.96 + u * 0.16;
      mascotMesh.setEnabled(true);
      mascotMesh.position.set(3.2 * Math.sin(u * 2.5 + 0.5), 3.6 + Math.abs(Math.sin(u * Math.PI * 3)) * 1.6, 1.5);
      rig.updateAnimation(dt, 1.0, Math.sin(t * 12) * 5, true);
      chromaPx = 6;
      topHeader = 'TROAKAR · DIVINE 26';
      quoteText = '«БАЗА ДАННЫХ ПОВРЕЖДЕНА. ВАМ ПИЗДЕЦ.»';
      if (t >= 10.0) {
        calloutText = '1С: ОШИБКА ПРОВЕДЕНИЯ ДОКУМЕНТА';
        calloutColor = '#ffe052';
      }
    } else if (t < 13.5) {
      loadStage('gognitog', 5, bossIdxById('gognitog'));
      if (t >= 11.2) {
        fireOnce('gog_drop', () => {
          audio.sfxSubDrop();
          audio.sfxGlassHit();
          triggerCut('#ffd98a', 55);
          effects.spawnBurst(
            new Vector3(0, 3.5, -2),
            new Color4(1, 0.9, 0.4, 1),
            new Color4(1, 0.25, 0.1, 0.9),
            36,
            10,
            0.7,
            0.7,
          );
        });
      }
      const zoom = t < 11.2 ? 0.02 : Math.pow((t - 11.2) / 2.3, 1.25);
      camera.position.set(0, 3.8 + zoom * 0.5, -13.5 + zoom * 9.8);
      camera.setTarget(new Vector3(0, 3.7, 0));
      camera.rotation.z = 0;
      camera.fov = 0.98 - zoom * 0.2;
      rig.updateAnimation(dt, 0.4, 0, true);
      chromaPx = t >= 11.2 ? 10 + zoom * 10 : 3;
      glitchSlices = t >= 11.2 ? 4 : 0;
      topHeader = 'ГОГНИТОГ · АДМИНИСТРАЦИЯ';
      quoteText = t >= 11.9 ? '«ЕЁ ВСЁ РАВНО НЕТ.»' : '«ОСТАВЬТЕ НАЛИЧНОСТЬ.»';
    } else if (t < 15.8) {
      const idx = Math.floor((t - 13.5) / 0.25);
      const st = stages[idx % stages.length];
      if (idx !== lastStaccatoIdx) {
        lastStaccatoIdx = idx;
        loadStage(`st_${idx}`, st.levelIdx, st.bossIdx);
        audio.sfxGlitch();
        triggerCut(idx % 2 === 0 ? '#ff2424' : '#ffffff', 38);
      }
      camera.position.set((Math.random() - 0.5) * 4, 3.1 + (Math.random() - 0.5) * 2, -8.8);
      camera.setTarget(new Vector3(0, 3.3, 0));
      camera.rotation.z = (Math.random() - 0.5) * 0.35;
      rig.updateAnimation(dt, 1.1, 6, true);
      invert = idx % 3 === 1;
      chromaPx = 14;
      glitchSlices = 8;
      const stamps = [
        'КВАРТИРА НА УДЕЛЬНОЙ',
        'ЧИСТИЛИЩЕ OZON',
        'ЗАЛ ДЕНДУРА',
        'ПРОПИСАН',
        'ОЛИВЬЕ НА БАЛАНСЕ',
        'ДОСТУП ЗАКРЫТ',
      ];
      stampText = stamps[idx % stamps.length];
      stampY = TH * 0.48;
    } else {
      blackScene = true;
      fireOnce('cta_sub', () => audio.sfxSubDrop());
    }

    // Render 3D scene offscreen
    if (!blackScene) {
      scene.render();
    }

    // Draw onto 2D composite canvas (everything recorded into WebM!)
    const sx = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const sy = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.save();
    ctx.fillStyle = '#050404';
    ctx.fillRect(0, 0, TW, TH);

    if (!blackScene) {
      if (invert) ctx.filter = 'invert(1) contrast(1.35)';
      ctx.drawImage(glCanvas, sx, sy, TW, TH);
      ctx.filter = 'none';

      // Chromatic aberration split feel
      if (chromaPx > 0) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.24;
        ctx.drawImage(glCanvas, sx + chromaPx, sy, TW, TH);
        ctx.drawImage(glCanvas, sx - chromaPx, sy, TW, TH);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      // Glitch horizontal slice tears
      for (let i = 0; i < glitchSlices; i++) {
        const gy = Math.random() * TH;
        const gh = 16 + Math.random() * 68;
        const gx = (Math.random() * 2 - 1) * 70;
        ctx.drawImage(glCanvas, 0, gy, TW, gh, gx, gy, TW, gh);
      }
    }

    drawVignetteAndGrain(blackScene ? 0.85 : 0.56);

    // Scene-specific typography
    if (t < 2.5) {
      const z = 1 + t * 0.04;
      ctx.save();
      ctx.translate(TW / 2, TH / 2);
      ctx.scale(z, z);
      drawTextShadow('GOGNITOG HOUSE', 0, -110, 'bold 88px Georgia, serif', '#f5e4be', '#000', 0);
      drawTextShadow('NET NALA 2027', 0, -10, 'bold 104px Georgia, serif', '#d5b470', '#000', 0);
      drawTextShadow(
        'ПРИГЛАШЕНИЯ БЫЛИ РАЗОСЛАНЫ',
        0,
        130,
        'bold 30px system-ui, sans-serif',
        '#c8b48e',
        '#000',
        0,
      );
      drawTextShadow(
        'ДО ВАШЕГО РОЖДЕНИЯ.',
        0,
        175,
        'bold 30px system-ui, sans-serif',
        '#c8b48e',
        '#000',
        0,
      );
      ctx.restore();
    } else if (t >= 15.8) {
      drawTextShadow('GOGNITOG', TW / 2, TH * 0.38, 'bold 116px Georgia, serif', '#fff3d4', '#000', 0);
      drawTextShadow('THE LAST OLIVIER', TW / 2, TH * 0.45, 'bold 62px Georgia, serif', '#d5b470', '#000', 0);
      ctx.fillStyle = '#6e1414';
      ctx.strokeStyle = '#d5b470';
      ctx.lineWidth = 4;
      ctx.fillRect(80, TH * 0.56 - 68, TW - 160, 136);
      ctx.strokeRect(80, TH * 0.56 - 68, TW - 160, 136);
      drawTextShadow('ПРОПУСК ВЫДАЁТСЯ ТОЛЬКО', TW / 2, TH * 0.56 - 22, '900 38px system-ui, sans-serif', '#fff5de', '#000', 0);
      drawTextShadow('ПОСЛЕ ПОЛНОЙ ЗАЧИСТКИ.', TW / 2, TH * 0.56 + 26, '900 38px system-ui, sans-serif', '#fff5de', '#000', 0);
      drawTextShadow(
        '31.12.2026 · ИГРАТЬ В БРАУЗЕРЕ',
        TW / 2,
        TH * 0.88,
        'bold 32px monospace',
        '#c8b082',
        '#000',
        0,
      );
    } else {
      if (topHeader) {
        ctx.fillStyle = 'rgba(10, 8, 6, 0.78)';
        ctx.fillRect(0, TH * 0.08 - 44, TW, 88);
        ctx.fillStyle = '#d5b470';
        ctx.fillRect(0, TH * 0.08 + 44, TW, 3);
        drawTextShadow(topHeader, TW / 2, TH * 0.08, '900 38px system-ui, sans-serif', '#f5e4be', '#000', 6);
      }
      if (calloutText) {
        drawTextShadow(calloutText, TW / 2, TH * 0.16, '900 44px Georgia, serif', calloutColor, '#000', 10);
      }
      if (quoteText) {
        const qy = t >= 11.0 && t < 13.5 ? TH * 0.5 : TH * 0.82;
        ctx.fillStyle = 'rgba(10, 8, 6, 0.76)';
        ctx.fillRect(0, qy - 68, TW, 136);
        drawTextShadow(quoteText, TW / 2, qy, '900 44px Georgia, serif', '#fff5dc', '#000', 12, TW - 96);
      }
      if (stampText) {
        drawStamp(stampText, stampY);
      }
    }

    if (flashAlpha > 0.01) {
      ctx.fillStyle = flashColor;
      ctx.globalAlpha = Math.min(1, flashAlpha);
      ctx.fillRect(0, 0, TW, TH);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  };

  // Expose minimal debug/capture hook for automated inspection
  (window as unknown as Record<string, unknown>).__trailer = {
    preview: () => void startPlayback(false),
    startRecord: () => void startPlayback(true),
    getTime: () => t,
    getStatus: () => statusEl.textContent,
  };

  lastFrameMs = performance.now();
  const loop = () => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
    lastFrameMs = now;
    renderFrame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
