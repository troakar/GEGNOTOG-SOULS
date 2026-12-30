import { AUDIO_CONFIG, type MusicKey, type SfxEvent, type VoiceCue } from '../config/audio';
import { SoundFX } from './sound';

const STORAGE_SFX_KEY = 'gognitog_sfx_vol';
const STORAGE_MUSIC_KEY = 'gognitog_music_vol';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function readStoredNumber(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? clamp01(n) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Centralized Web Audio manager:
 * - Curated Kenney CC0 SFX with pitch/volume jitter & no immediate repeat
 * - Mobile browser gesture unlock + concurrency cap
 * - Separate SFX & Music volume buses persisted in localStorage
 * - Streaming pre-baked music element with zero runtime DSP overhead (mobile-friendly!)
 * - Fallback to procedural SoundFX synth if an audio file cannot be decoded
 * - Extensible hooks for custom music tracks and character voice lines
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;

  private sfxVolume: number;
  private musicVolume: number;
  private muted = false;

  private readonly buffers = new Map<string, AudioBuffer | null>();
  private readonly loadingPromises = new Map<string, Promise<AudioBuffer | null>>();
  private readonly lastPlayedAt = new Map<SfxEvent, number>();
  private readonly lastVariantIdx = new Map<SfxEvent, number>();
  private activeSfxCount = 0;

  private readonly fallback = new SoundFX();

  // Streaming music element (direct HTMLAudioElement for bulletproof iOS Safari playback — EQ is pre-baked offline!)
  private musicEl: HTMLAudioElement | null = null;
  private musicCurrentUrl: string | null = null;
  private musicPendingUrl: string | null = null;
  private musicBag: string[] = [];
  private musicPriorityQueue: string[] = [];
  private lastMusicUrl: string | null = null;

  // Dedicated element for post-victory personal New Year voice greetings from Troakar
  private greetingEl: HTMLAudioElement | null = null;
  private greetingUrl: string | null = null;
  private greetingPlaying = false;
  private greetingBlocked = false;

  constructor() {
    this.sfxVolume = readStoredNumber(STORAGE_SFX_KEY, AUDIO_CONFIG.defaultSfxVolume);
    this.musicVolume = readStoredNumber(STORAGE_MUSIC_KEY, AUDIO_CONFIG.defaultMusicVolume);
  }

  unlock(): void {
    this.fallback.unlock();
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.voiceGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.voiceGain.connect(this.masterGain);
        const limiter=this.ctx.createDynamicsCompressor();
        limiter.threshold.value=-4;
        limiter.knee.value=5;
        limiter.ratio.value=12;
        limiter.attack.value=.003;
        limiter.release.value=.15;
        this.masterGain.connect(limiter).connect(this.ctx.destination);

        this.applyGains();
        this.preloadAllSfx();
        this.setupMusicElement();
      } catch {
        this.ctx = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }

    this.setupMusicElement();
    if (this.musicPendingUrl) {
      const url = this.musicPendingUrl;
      this.musicPendingUrl = null;
      this.playMusicUrl(url);
    } else if (this.musicEl && this.musicCurrentUrl && this.musicEl.paused && this.musicVolume > 0 && !this.muted) {
      void this.musicEl.play().catch(() => undefined);
    }
  }

  private setupMusicElement(): void {
    if (this.musicEl) return;
    const el = new Audio();
    el.loop = false;
    el.preload = 'metadata';
    el.addEventListener('ended', () => {
      this.playNextShuffled();
    });
    el.volume = this.muted ? 0 : this.musicVolume;
    this.musicEl = el;
  }

  private applyGains(): void {
    const m = this.muted ? 0 : 1;
    if (this.masterGain) this.masterGain.gain.value = m;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime,.015);
    if (this.musicEl) this.musicEl.volume = m * this.musicVolume;
    if (this.greetingEl) this.greetingEl.volume = m * Math.max(0.92, this.sfxVolume);
    if (this.voiceGain) this.voiceGain.gain.value = Math.min(1, this.sfxVolume * 1.1);
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = clamp01(v);
    try {
      localStorage.setItem(STORAGE_SFX_KEY, String(this.sfxVolume));
    } catch {
      // ignore storage errors
    }
    this.applyGains();
  }

  setMusicVolume(v: number): void {
    this.musicVolume = clamp01(v);
    try {
      localStorage.setItem(STORAGE_MUSIC_KEY, String(this.musicVolume));
    } catch {
      // ignore storage errors
    }
    this.applyGains();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.fallback.setMuted(muted);
    this.applyGains();
  }

  isMuted(): boolean {
    return this.muted;
  }

  private preloadAllSfx(): void {
    for (const key of Object.keys(AUDIO_CONFIG.sfx) as SfxEvent[]) {
      for (const file of AUDIO_CONFIG.sfx[key].files) {
        void this.loadBuffer(file);
      }
    }
  }

  private loadBuffer(url: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(url)) {
      return Promise.resolve(this.buffers.get(url) ?? null);
    }
    const existing = this.loadingPromises.get(url);
    if (existing) return existing;
    if (!this.ctx) return Promise.resolve(null);

    const p = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => this.ctx!.decodeAudioData(arr))
      .then((buf) => {
        this.buffers.set(url, buf);
        return buf;
      })
      .catch(() => {
        this.buffers.set(url, null);
        return null;
      })
      .finally(() => {
        this.loadingPromises.delete(url);
      });
    this.loadingPromises.set(url, p);
    return p;
  }

  play(event: SfxEvent): void {
    if (this.muted || this.sfxVolume <= 0.001) return;

    const cfg = AUDIO_CONFIG.sfx[event];
    const now = performance.now();
    const last = this.lastPlayedAt.get(event) ?? 0;
    if (now - last < cfg.cooldownMs) return;
    this.lastPlayedAt.set(event, now);

    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      this.playFallback(event);
      return;
    }

    if (this.activeSfxCount >= AUDIO_CONFIG.maxConcurrentSfx) {
      return;
    }

    // Pick variant avoiding immediate repeat when possible
    let idx = 0;
    if (cfg.files.length > 1) {
      const prev = this.lastVariantIdx.get(event) ?? -1;
      idx = Math.floor(Math.random() * cfg.files.length);
      if (idx === prev) idx = (idx + 1) % cfg.files.length;
      this.lastVariantIdx.set(event, idx);
    }
    const url = cfg.files[idx];
    const cached = this.buffers.get(url);
    if (!cached) {
      // Trigger lazy load and use procedural fallback immediately so there's zero silence
      void this.loadBuffer(url);
      this.playFallback(event);
      return;
    }

    if (event === 'heavyHit') {
      this.playPunchyHit(true);
    } else if (event === 'lightHit') {
      this.playPunchyHit(false);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = cached;
    src.playbackRate.value = cfg.pitchMin + Math.random() * (cfg.pitchMax - cfg.pitchMin);

    const g = this.ctx.createGain();
    const jitter = (Math.random() * 2 - 1) * cfg.volJitter;
    g.gain.value = Math.max(0.05, cfg.volume + jitter);

    src.connect(g);
    g.connect(this.sfxGain);

    this.activeSfxCount += 1;
    src.onended = () => {
      this.activeSfxCount = Math.max(0, this.activeSfxCount - 1);
      src.disconnect();
      g.disconnect();
    };
    try {
      src.start(0);
    } catch {
      this.activeSfxCount = Math.max(0, this.activeSfxCount - 1);
      this.playFallback(event);
    }
  }

  private playFallback(event: SfxEvent): void {
    switch (event) {
      case 'lightHit':
      case 'heavyHit':
        this.fallback.hit();
        break;
      case 'miss':
        this.fallback.slash();
        break;
      case 'block':
        this.fallback.tangerineThrow();
        break;
      case 'roll':
        this.fallback.roll();
        break;
      case 'playerHurt':
        this.fallback.playerHurt();
        break;
      case 'magicAttack':
        this.fallback.telegraph();
        break;
      case 'beam':
        this.fallback.beam();
        break;
      case 'tangerineShot':
      case 'gunshot':
        this.fallback.tangerineThrow();
        break;
      case 'shockwave':
        this.fallback.shockwave();
        break;
      case 'phase2':
        this.fallback.phase2();
        break;
      case 'victory':
        this.fallback.victory();
        break;
      case 'defeat':
        this.fallback.defeat();
        break;
      case 'heal':
      case 'roundStart':
        this.fallback.heal();
        break;
      case 'uiClick':
      case 'uiSelect':
        break;
    }
  }

  private pickNextShuffledUrl(): string | null {
    const list = AUDIO_CONFIG.musicPlaylist;
    if (this.musicBag.length === 0) {
      this.musicBag = [...list];
      for (let i = this.musicBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = this.musicBag[i];
        this.musicBag[i] = this.musicBag[j];
        this.musicBag[j] = tmp;
      }
      if (this.lastMusicUrl && this.musicBag.length > 1 && this.musicBag[0] === this.lastMusicUrl) {
        const swap = this.musicBag[0];
        this.musicBag[0] = this.musicBag[this.musicBag.length - 1];
        this.musicBag[this.musicBag.length - 1] = swap;
      }
    }
    const next = this.musicBag.shift()!;
    this.lastMusicUrl = next;
    return next;
  }

  private playMusicUrl(url: string): void {
    this.musicCurrentUrl = url;
    this.musicBag = this.musicBag.filter(track => track !== url);
    this.musicPendingUrl = null;
    this.lastMusicUrl = url;
    if (!this.musicEl) {
      this.musicPendingUrl = url;
      return;
    }

    const absTarget = new URL(url, window.location.href).href;
    if (this.musicEl.src !== absTarget) {
      this.musicEl.src = url;
      this.musicEl.load();
      this.musicEl.currentTime = 0;
    }
    this.applyGains();
    void this.musicEl.play().catch(() => {
      if (this.musicCurrentUrl === url) this.musicPendingUrl = url;
    });
  }

  hasMusic(): boolean { return !!this.musicCurrentUrl; }

  playNextShuffled(): void {
    if (this.musicPriorityQueue.length > 0) {
      const nextPriority = this.musicPriorityQueue.shift()!;
      this.playMusicUrl(nextPriority);
      return;
    }
    const next = this.pickNextShuffledUrl();
    if (next) this.playMusicUrl(next);
  }

  playBossMusic(bossId: string): void {
    this.musicPriorityQueue = [];
    const signature = AUDIO_CONFIG.bossMusic[bossId];
    if (Array.isArray(signature)) {
      const [first, ...rest] = signature;
      this.musicPriorityQueue = [...rest];
      if (first) this.playMusicUrl(first);
      else this.playNextShuffled();
    } else if (typeof signature === 'string') {
      this.playMusicUrl(signature);
    } else {
      this.playNextShuffled();
    }
  }

  playMusic(key: MusicKey): void {
    this.musicPriorityQueue = [];
    const url = AUDIO_CONFIG.music[key];
    if (!url) return;
    if (this.musicCurrentUrl === url && this.musicEl && !this.musicEl.paused) return;
    this.playMusicUrl(url);
  }

  stopMusic(): void {
    this.musicPriorityQueue = [];
    this.musicCurrentUrl = null;
    this.musicPendingUrl = null;
    if (this.musicEl) {
      this.musicEl.pause();
      this.musicEl.currentTime = 0;
    }
  }

  private ensureGreetingElement(): HTMLAudioElement {
    if (!this.greetingEl) {
      const el = new Audio();
      el.loop = false;
      el.preload = 'auto';
      el.addEventListener('play', () => {
        this.greetingPlaying = true;
        this.greetingBlocked = false;
      });
      el.addEventListener('pause', () => {
        this.greetingPlaying = false;
      });
      el.addEventListener('ended', () => {
        this.greetingPlaying = false;
      });
      this.greetingEl = el;
    }
    return this.greetingEl;
  }

  playGreeting(url: string): void {
    this.musicEl?.pause();
    this.greetingUrl = url;
    this.greetingPlaying = false;
    this.greetingBlocked = false;
    const el = this.ensureGreetingElement();
    const absTarget = new URL(url, window.location.href).href;
    if (el.src !== absTarget) {
      el.src = url;
    }
    el.currentTime = 0;
    el.volume = this.muted ? 0 : Math.max(0.92, this.sfxVolume);
    void el.play()
      .then(() => {
        this.greetingPlaying = true;
        this.greetingBlocked = false;
      })
      .catch(() => {
        this.greetingPlaying = false;
        this.greetingBlocked = true;
      });
  }

  replayGreeting(): void {
    if (!this.greetingUrl) return;
    const el = this.ensureGreetingElement();
    el.currentTime = 0;
    el.volume = this.muted ? 0 : Math.max(0.92, this.sfxVolume);
    this.greetingBlocked = false;
    void el.play()
      .then(() => {
        this.greetingPlaying = true;
        this.greetingBlocked = false;
      })
      .catch(() => {
        this.greetingPlaying = false;
        this.greetingBlocked = true;
      });
  }

  stopGreeting(): void {
    this.greetingPlaying = false;
    this.greetingBlocked = false;
    if (this.greetingEl) {
      this.greetingEl.pause();
      this.greetingEl.currentTime = 0;
    }
  }

  isGreetingPlaying(): boolean {
    return this.greetingPlaying;
  }

  isGreetingBlocked(): boolean {
    return this.greetingBlocked;
  }

  getGreetingProgress(): number {
    if (!this.greetingEl || !Number.isFinite(this.greetingEl.duration) || this.greetingEl.duration <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(1, this.greetingEl.currentTime / this.greetingEl.duration));
  }

  /**
   * Dramatic 3-stage procedural boss death sound:
   * 0.00s killing blow sub-bass boom -> 0.46s sideways body thud -> 0.72-1.85s soul dissolve.
   */
  playBossDeath(): void {
    if (this.muted || this.sfxVolume <= 0.001) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      this.fallback.bossDeath();
      return;
    }
    const ctx = this.ctx;
    const out = this.sfxGain;
    const t0 = ctx.currentTime;

    const addTone = (
      type: OscillatorType,
      fStart: number,
      fEnd: number,
      dur: number,
      peak: number,
      delay: number,
      lpFreq?: number,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, fStart), t0 + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t0 + delay + dur);
      gain.gain.setValueAtTime(0.0001, t0 + delay);
      gain.gain.linearRampToValueAtTime(peak, t0 + delay + Math.min(0.03, dur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
      if (lpFreq) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = lpFreq;
        osc.connect(lp).connect(gain).connect(out);
      } else {
        osc.connect(gain).connect(out);
      }
      osc.start(t0 + delay);
      osc.stop(t0 + delay + dur + 0.04);
    };

    const addNoise = (
      dur: number,
      peak: number,
      delay: number,
      filterType: BiquadFilterType,
      fStart: number,
      fEnd: number,
      q = 1.0,
    ) => {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = filterType;
      filt.Q.value = q;
      filt.frequency.setValueAtTime(fStart, t0 + delay);
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t0 + delay + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0 + delay);
      gain.gain.linearRampToValueAtTime(peak, t0 + delay + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
      src.connect(filt).connect(gain).connect(out);
      src.start(t0 + delay);
      src.stop(t0 + delay + dur + 0.04);
    };

    // 1. Killing blow boom
    addTone('sine', 115, 26, 0.95, 0.42, 0);
    addTone('sawtooth', 170, 38, 0.75, 0.24, 0, 420);
    addNoise(0.24, 0.22, 0, 'lowpass', 900, 180, 0.9);

    // 2. Heavy sideways body thud on floor
    addTone('triangle', 82, 28, 0.38, 0.34, 0.46);
    addNoise(0.22, 0.2, 0.46, 'lowpass', 320, 120, 1.1);

    // 3. Soul dissolve shimmer & fading triad
    addNoise(1.1, 0.18, 0.72, 'bandpass', 280, 1750, 1.4);
    addTone('triangle', 146.83, 146.83, 1.15, 0.09, 0.74);
    addTone('triangle', 220.0, 220.0, 1.15, 0.085, 0.8);
    addTone('triangle', 277.18, 277.18, 1.2, 0.08, 0.86);
  }

  /**
   * Powerful punchy boss-hit synth layered with OGG hit samples.
   */
  playPunchyHit(heavy: boolean): void {
    if (this.muted || this.sfxVolume <= 0.001) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      this.fallback.hit();
      return;
    }
    const ctx = this.ctx;
    const out = this.sfxGain;
    const t0 = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 220, t0);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 54, t0 + (heavy ? 0.24 : 0.12));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(heavy ? 0.42 : 0.24, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (heavy ? 0.26 : 0.13));
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = heavy ? 680 : 920;
    osc.connect(lp).connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + (heavy ? 0.28 : 0.15));
  }

  /**
   * Massive earth-shaking slam for giant Fenrir Dante & giant 1C Mascot landings!
   */
  playGiantSlam(): void {
    if (this.muted || this.sfxVolume <= 0.001) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      this.fallback.shockwave();
      return;
    }
    const ctx = this.ctx;
    const out = this.sfxGain;
    const t0 = ctx.currentTime;

    // Deep sub-bass drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, t0);
    sub.frequency.exponentialRampToValueAtTime(24, t0 + 0.62);
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.linearRampToValueAtTime(0.55, t0 + 0.012);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.66);
    sub.connect(sg).connect(out);
    sub.start(t0);
    sub.stop(t0 + 0.7);

    // Gritty seismic crunch
    const crunch = ctx.createOscillator();
    const cg = ctx.createGain();
    const clp = ctx.createBiquadFilter();
    crunch.type = 'sawtooth';
    crunch.frequency.setValueAtTime(92, t0);
    crunch.frequency.exponentialRampToValueAtTime(28, t0 + 0.42);
    clp.type = 'lowpass';
    clp.frequency.value = 340;
    cg.gain.setValueAtTime(0.0001, t0);
    cg.gain.linearRampToValueAtTime(0.32, t0 + 0.01);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.44);
    crunch.connect(clp).connect(cg).connect(out);
    crunch.start(t0);
    crunch.stop(t0 + 0.48);

    // Floor rubble noise burst
    const dur = 0.46;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = ctx.createBufferSource();
    ns.buffer = buf;
    const nf = ctx.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.setValueAtTime(640, t0);
    nf.frequency.exponentialRampToValueAtTime(110, t0 + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t0);
    ng.gain.linearRampToValueAtTime(0.34, t0 + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    ns.connect(nf).connect(ng).connect(out);
    ns.start(t0);
    ns.stop(t0 + dur + 0.04);
  }

  /**
   * Crisp ringing steel + arcane parry chime when sword deflects a boss projectile or yarn ball!
   */
  playParryDeflect(): void {
    if (this.muted || this.sfxVolume <= 0.001) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      this.fallback.hit();
      return;
    }
    const ctx = this.ctx;
    const out = this.sfxGain;
    const t0 = ctx.currentTime;
    for (const [f0, f1, peak] of [
      [980, 1520, 0.22],
      [1480, 2260, 0.14],
    ] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f1, t0 + 0.14);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o.connect(g).connect(out);
      o.start(t0);
      o.stop(t0 + 0.2);
    }
    this.playPunchyHit(false);
  }

  /**
   * Dramatic glass-shatter + sub-bass boom when interrupting a boss's heal cast!
   */
  playHealBreak(): void {
    if (this.muted || this.sfxVolume <= 0.001) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      this.fallback.shockwave();
      return;
    }
    const ctx = this.ctx;
    const out = this.sfxGain;
    const t0 = ctx.currentTime;
    // Sub drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t0);
    sub.frequency.exponentialRampToValueAtTime(28, t0 + 0.48);
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.linearRampToValueAtTime(0.5, t0 + 0.01);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.52);
    sub.connect(sg).connect(out);
    sub.start(t0);
    sub.stop(t0 + 0.55);
    // Crystalline shatter triad
    for (const f of [1320, 1760, 2349]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * 0.42, t0 + 0.3);
      g.gain.setValueAtTime(0.14, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
      o.connect(g).connect(out);
      o.start(t0);
      o.stop(t0 + 0.34);
    }
  }

  /**
   * Sea wave crash SFX for DockSurge (Nastasya & Gelya phase 2).
   */
  playSeaBreak(direction = 0): void {
    if (this.muted || this.sfxVolume <= 0.001) return;
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      this.fallback.shockwave();
      return;
    }
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const dur = 1.15;
    const sampleCount = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t0);
    filter.frequency.exponentialRampToValueAtTime(220, t0 + dur);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.36, t0 + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter).connect(gain);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.75, Math.min(0.75, -direction * 0.5));
      gain.connect(panner).connect(this.sfxGain);
    } else {
      gain.connect(this.sfxGain);
    }
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /**
   * Ready hook for future custom character voice lines configured in AUDIO_CONFIG.voices.
   */
  playVoice(charId: string, cue: VoiceCue): void {
    if (this.muted || !this.ctx || !this.voiceGain || this.ctx.state !== 'running') return;
    const files = AUDIO_CONFIG.voices[charId]?.[cue];
    if (!files || files.length === 0) return;
    const url = files[Math.floor(Math.random() * files.length)];
    void this.loadBuffer(url).then((buf) => {
      if (!buf || !this.ctx || !this.voiceGain) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.voiceGain);
      src.start(0);
    });
  }
}
